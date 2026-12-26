import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { ensureWholesaleGroups } from "../../../../../lib/wholesale"
import {
  getStockLevel,
  setStockedQuantity,
} from "../../../../../lib/inventory-stock"
import { INVOICING_MODULE } from "../../../../../modules/invoicing"
import InvoicingModuleService from "../../../../../modules/invoicing/service"
import { WAREHOUSE_MODULE } from "../../../../../modules/warehouse"
import WarehouseModuleService from "../../../../../modules/warehouse/service"

type Tier = "RETAIL" | "DEALER" | "DISTRIBUTOR"

const money = (value: number) => Math.round(value * 100) / 100

async function quotePart(
  req: AuthenticatedMedusaRequest,
  sku: string
) {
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
      "prices.price_rules.value",
    ],
    filters: { sku },
  })
  const variant = variants[0] as
    | {
        sku?: string
        title?: string
        product?: { title?: string }
        prices?: {
          amount?: number
          currency_code?: string
          price_rules?: { value?: string }[]
        }[]
      }
    | undefined
  if (!variant?.sku) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `No part for SKU ${sku}`)
  }
  const prices = (variant.prices ?? []).filter(
    (price) => !price.currency_code || price.currency_code === "usd"
  )
  const retail =
    prices.find((price) => !(price.price_rules ?? []).length)?.amount ??
    prices[0]?.amount ??
    0
  const dealer =
    prices.find((price) =>
      (price.price_rules ?? []).some((rule) => rule.value === dealerGroupId)
    )?.amount ?? retail
  const distributor =
    prices.find((price) =>
      (price.price_rules ?? []).some(
        (rule) => rule.value === distributorGroupId
      )
    )?.amount ?? dealer

  return {
    sku: variant.sku,
    title: (variant.product?.title ?? variant.title ?? sku) as string,
    prices: {
      RETAIL: money(Number(retail)),
      DEALER: money(Number(dealer)),
      DISTRIBUTOR: money(Number(distributor)),
    },
  }
}

/**
 * POST /admin/invoices/:id/lines
 * Body: { sku, quantity, tier?, unit_price? }
 *
 * Adds a part to an existing invoice, deducts Detroit stock, and writes a
 * SALE ledger row. Used for counter add-ons after the original sale.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const body = (req.body ?? {}) as {
    sku?: string
    quantity?: number
    tier?: Tier
    unit_price?: number
  }
  const sku = (body.sku ?? "").trim().toUpperCase()
  const quantity = Number(body.quantity ?? 0)
  const tier: Tier = body.tier ?? "RETAIL"
  if (!sku || quantity <= 0) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "sku and a positive quantity are required"
    )
  }

  const invoice = await invoicing.retrieveInvoice(req.params.id)
  if (invoice.payment_status === "VOID") {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "Cannot add a line to a voided invoice"
    )
  }

  const part = await quotePart(req, sku)
  const unitPrice =
    body.unit_price != null && Number(body.unit_price) >= 0
      ? money(Number(body.unit_price))
      : part.prices[tier] ?? part.prices.RETAIL

  const level = await getStockLevel(req.scope, sku)
  const available = level.stocked_quantity - level.reserved_quantity
  if (available < quantity) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      `${sku} has only ${available} available`
    )
  }

  const stock = await setStockedQuantity(
    req.scope,
    sku,
    level.stocked_quantity - quantity
  )
  await warehouse.createStockMovements({
    part_sku: sku,
    movement_type: "SALE",
    quantity_change: -quantity,
    quantity_before: stock.before,
    quantity_after: stock.after,
    reference_type: "INVOICE",
    reference_id: invoice.id,
    notes: `Added to ${invoice.invoice_number}`,
    created_by: req.auth_context.actor_id,
  })

  try {
    const updated = await invoicing.addLine(invoice.id, {
      sku: part.sku,
      title: part.title,
      quantity,
      unit_price: unitPrice,
    })
    res.status(201).json({ invoice: updated, stocked_quantity: stock.after })
  } catch (error) {
    await setStockedQuantity(req.scope, sku, stock.before)
    throw error
  }
}
