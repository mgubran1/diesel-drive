import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import {
  convertDraftOrderWorkflow,
  createOrderFulfillmentWorkflow,
} from "@medusajs/medusa/core-flows"
import { ensureWholesaleGroups } from "../../../../lib/wholesale"
import { INVOICING_MODULE } from "../../../../modules/invoicing"
import InvoicingModuleService from "../../../../modules/invoicing/service"

type Tier = "RETAIL" | "DEALER" | "DISTRIBUTOR"
type PayMethod = "CASH" | "CHECK" | "CARD" | "INVOICE"

const money = (value: number) => Math.round(value * 100) / 100

async function loadPart(req: AuthenticatedMedusaRequest, sku: string) {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { dealerGroupId, distributorGroupId } = await ensureWholesaleGroups(
    req.scope
  )
  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: [
      "id",
      "sku",
      "title",
      "product.title",
      "prices.amount",
      "prices.currency_code",
      "prices.price_rules.attribute",
      "prices.price_rules.value",
      "inventory_items.inventory_item_id",
    ],
    filters: { sku },
  })
  const variant = variants[0] as
    | {
        id?: string
        sku?: string
        title?: string
        product?: { title?: string }
        prices?: {
          amount?: number
          currency_code?: string
          price_rules?: { attribute?: string; value?: string }[]
        }[]
        inventory_items?: { inventory_item_id?: string }[]
      }
    | undefined
  if (!variant?.id) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `No part for SKU ${sku}`)
  }

  const prices = variant.prices ?? []
  const usd = prices.filter(
    (price) => !price.currency_code || price.currency_code === "usd"
  )
  const retail =
    usd.find((price) => !(price.price_rules ?? []).length)?.amount ??
    usd[0]?.amount ??
    0
  const dealer =
    usd.find((price) =>
      (price.price_rules ?? []).some((rule) => rule.value === dealerGroupId)
    )?.amount ?? retail
  const distributor =
    usd.find((price) =>
      (price.price_rules ?? []).some(
        (rule) => rule.value === distributorGroupId
      )
    )?.amount ?? dealer

  const inventoryItemId = variant.inventory_items?.[0]?.inventory_item_id
  let available = 0
  if (inventoryItemId) {
    const { data: levels } = await query.graph({
      entity: "inventory_level",
      fields: ["stocked_quantity", "reserved_quantity"],
      filters: { inventory_item_id: inventoryItemId },
    })
    const level = levels[0]
    available =
      Number(level?.stocked_quantity ?? 0) -
      Number(level?.reserved_quantity ?? 0)
  }

  return {
    variant_id: variant.id as string,
    sku: variant.sku as string,
    title: (variant.product?.title ?? variant.title ?? sku) as string,
    available,
    prices: {
      RETAIL: money(Number(retail)),
      DEALER: money(Number(dealer)),
      DISTRIBUTOR: money(Number(distributor)),
    },
  }
}

async function adminCall(
  req: AuthenticatedMedusaRequest,
  path: string,
  body: unknown
) {
  // Always the local server, so the call does not depend on public DNS.
  const base = `http://127.0.0.1:${process.env.PORT || 9000}`
  const headers: Record<string, string> = {
    "content-type": "application/json",
  }
  if (req.headers.authorization) {
    headers.authorization = String(req.headers.authorization)
  }
  if (req.headers.cookie) {
    headers.cookie = String(req.headers.cookie)
  }
  const res = await fetch(`${base}${path}`, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
  })
  const json = (await res.json().catch(() => ({}))) as {
    message?: string
    draft_order?: { id: string }
  }
  if (!res.ok) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      json.message || `Draft order request failed (${res.status})`
    )
  }
  return json
}

const REPEAT_WINDOW_MS = 10 * 60 * 1000

// Sale keys that are being processed right now, so a double click that lands
// while the first request is still running cannot start a second order.
const inFlightSaleKeys = new Set<string>()

type RecentSale = {
  id: string
  display_id?: number | null
  email?: string | null
  created_at?: string | Date
  metadata?: Record<string, unknown> | null
  items?: ({ variant_sku?: string | null; quantity?: number } | null)[]
}

async function recentCounterSales(
  req: AuthenticatedMedusaRequest
): Promise<RecentSale[]> {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data } = await query.graph({
    entity: "order",
    fields: [
      "id",
      "display_id",
      "email",
      "created_at",
      "metadata",
      "items.variant_sku",
      "items.quantity",
    ],
    filters: {
      created_at: { $gte: new Date(Date.now() - REPEAT_WINDOW_MS) },
    },
  })
  return (data as unknown as RecentSale[]).filter(
    (order) => order.metadata?.counter_sale === true
  )
}

/**
 * GET /admin/warehouse/counter-sale?sku=
 * POST /admin/warehouse/counter-sale
 * Body: { sku, quantity, tier, customer_email?, customer_name?, payment_method,
 *         reference?, sale_key?, allow_repeat? }
 *
 * Counter and quick sale: price the part at the chosen tier, place a pickup
 * order, fulfill it so stock and the invoice subscriber run, then record
 * cash / check / card payment. Invoice sales stay unpaid.
 *
 * Duplicate protection: `sale_key` identifies one sale attempt. Sending the
 * same key again returns the sale that already exists instead of creating a
 * new invoice. The same part, quantity, and customer within ten minutes is
 * refused with 409 unless `allow_repeat` is true.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const sku = String(req.query.sku ?? "")
    .trim()
    .toUpperCase()
  if (!sku) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "sku is required")
  }
  res.json({ part: await loadPart(req, sku) })
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const body = (req.body ?? {}) as {
    sku?: string
    quantity?: number
    tier?: Tier
    customer_email?: string
    customer_name?: string
    payment_method?: PayMethod
    reference?: string
    sale_key?: string
    allow_repeat?: boolean
  }
  const sku = (body.sku ?? "").trim().toUpperCase()
  const quantity = Number(body.quantity ?? 0)
  const tier: Tier = body.tier ?? "RETAIL"
  const paymentMethod: PayMethod = body.payment_method ?? "CASH"
  const saleKey = (body.sale_key ?? "").trim()
  if (!sku || !Number.isInteger(quantity) || quantity <= 0) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "sku and a positive whole quantity are required"
    )
  }
  if (!saleKey) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "sale_key is required so a sale cannot be recorded twice"
    )
  }

  if (inFlightSaleKeys.has(saleKey)) {
    throw new MedusaError(
      MedusaError.Types.CONFLICT,
      "This sale is already being recorded"
    )
  }
  inFlightSaleKeys.add(saleKey)
  try {
    await completeCounterSale(req, res, {
      sku,
      quantity,
      tier,
      paymentMethod,
      saleKey,
      allowRepeat: body.allow_repeat === true,
      customerName: body.customer_name,
      customerEmail: body.customer_email,
      reference: body.reference,
    })
  } finally {
    inFlightSaleKeys.delete(saleKey)
  }
}

async function completeCounterSale(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
  input: {
    sku: string
    quantity: number
    tier: Tier
    paymentMethod: PayMethod
    saleKey: string
    allowRepeat: boolean
    customerName?: string
    customerEmail?: string
    reference?: string
  }
) {
  const { sku, quantity, tier, paymentMethod, saleKey } = input
  const body = {
    customer_name: input.customerName,
    customer_email: input.customerEmail,
    reference: input.reference,
  }
  const invoicingForLookup =
    req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)
  const emailForSale =
    (body.customer_email ?? "").trim() || "counter@dieseldrive.co"

  const recent = await recentCounterSales(req)
  const sameKey = recent.find(
    (order) => order.metadata?.counter_sale_key === saleKey
  )
  if (sameKey) {
    const [existingInvoice] = await invoicingForLookup.listInvoices(
      { order_id: sameKey.id },
      { take: 1 }
    )
    res.status(200).json({
      duplicate: true,
      order_id: sameKey.id,
      display_id: sameKey.display_id,
      sku,
      quantity,
      tier: (sameKey.metadata?.pricing_tier as Tier) ?? tier,
      unit_price: Number(sameKey.metadata?.unit_price ?? 0),
      payment_method:
        (sameKey.metadata?.payment_method as PayMethod) ?? paymentMethod,
      invoice: existingInvoice ?? null,
    })
    return
  }

  if (!input.allowRepeat) {
    const repeat = recent.find(
      (order) =>
        (order.email ?? "").toLowerCase() === emailForSale.toLowerCase() &&
        (order.items ?? []).some(
          (item) =>
            (item?.variant_sku ?? "").toUpperCase() === sku &&
            Number(item?.quantity ?? 0) === quantity
        )
    )
    if (repeat) {
      const minutes = Math.max(
        1,
        Math.round(
          (Date.now() - new Date(repeat.created_at ?? Date.now()).getTime()) /
            60000
        )
      )
      res.status(409).json({
        type: "possible_duplicate",
        message: `Order #${repeat.display_id} already sold ${quantity} × ${sku} to this customer ${minutes} minute${minutes === 1 ? "" : "s"} ago.`,
        existing_display_id: repeat.display_id,
        existing_order_id: repeat.id,
      })
      return
    }
  }

  const part = await loadPart(req, sku)
  if (part.available < quantity) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      `${sku} has only ${part.available} available`
    )
  }
  const unitPrice = part.prices[tier] ?? part.prices.RETAIL
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)

  const { data: regions } = await query.graph({
    entity: "region",
    fields: ["id"],
  })
  const { data: channels } = await query.graph({
    entity: "sales_channel",
    fields: ["id", "name"],
  })
  const channel =
    channels.find((row) => row.name === "Webstore") ?? channels[0]
  const { data: shippingOptions } = await query.graph({
    entity: "shipping_option",
    fields: ["id", "name", "amount"],
  })
  const pickup = (shippingOptions.find((row) =>
    String(row.name ?? "").toLowerCase().includes("pickup")
  ) ?? shippingOptions[0]) as
    | { id?: string; name?: string; amount?: number }
    | undefined
  if (!regions[0]?.id || !channel?.id || !pickup?.id) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Region, sales channel, or pickup shipping option is missing"
    )
  }

  const customerName = (body.customer_name ?? "Counter sale").trim()
  const [firstName, ...rest] = customerName.split(/\s+/)
  const email = emailForSale

  const created = await adminCall(req, "/admin/draft-orders", {
    email,
    region_id: regions[0].id,
    sales_channel_id: channel.id,
    items: [
      {
        variant_id: part.variant_id,
        quantity,
        unit_price: unitPrice,
        title: part.title,
      },
    ],
    shipping_methods: [
      {
        shipping_option_id: pickup.id,
        name: pickup.name ?? "Local Pickup",
        amount: Number(pickup.amount ?? 0),
      },
    ],
    shipping_address: {
      first_name: firstName || "Counter",
      last_name: rest.join(" ") || "Sale",
      address_1: "530 S. Rouge St.",
      city: "Detroit",
      province: "MI",
      postal_code: "48217",
      country_code: "us",
    },
    metadata: {
      counter_sale: true,
      counter_sale_key: saleKey,
      pricing_tier: tier,
      unit_price: unitPrice,
      payment_method: paymentMethod,
    },
  })
  const draftId = created.draft_order?.id
  if (!draftId) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Draft order was not created"
    )
  }

  const { result: order } = await convertDraftOrderWorkflow(req.scope).run({
    input: { id: draftId },
  })

  const { data: orders } = await query.graph({
    entity: "order",
    fields: ["id", "display_id", "items.id", "items.quantity", "total"],
    filters: { id: order.id },
  })
  const placed = orders[0]
  const line = placed?.items?.[0]
  if (!placed?.id || !line?.id) {
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Converted order is missing its line item"
    )
  }

  await createOrderFulfillmentWorkflow(req.scope).run({
    input: {
      order_id: placed.id,
      items: [{ id: line.id, quantity }],
    },
  })

  const invoicing = invoicingForLookup
  let invoice = null
  for (let attempt = 0; attempt < 8; attempt++) {
    const [found] = await invoicing.listInvoices(
      { order_id: placed.id },
      { take: 1 }
    )
    if (found) {
      invoice = found
      break
    }
    await new Promise((resolve) => setTimeout(resolve, 250))
  }

  if (invoice && paymentMethod !== "INVOICE") {
    invoice = await invoicing.recordPayment({
      invoice_id: invoice.id,
      amount: Number(invoice.total ?? unitPrice * quantity),
      method: paymentMethod,
      reference: body.reference ?? null,
      recorded_by: req.auth_context.actor_id,
    })
  }

  res.status(201).json({
    duplicate: false,
    order_id: placed.id,
    display_id: placed.display_id,
    sku,
    quantity,
    tier,
    unit_price: unitPrice,
    payment_method: paymentMethod,
    invoice,
  })
}
