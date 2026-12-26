import type {
  SubscriberArgs,
  SubscriberConfig,
} from "@medusajs/framework"
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils"
import { WAREHOUSE_MODULE } from "../modules/warehouse"
import WarehouseModuleService from "../modules/warehouse/service"
import { INVOICING_MODULE } from "../modules/invoicing"
import InvoicingModuleService from "../modules/invoicing/service"

const round = (v: number) => Math.round(v * 100) / 100

/**
 * When staff fulfill an order (pick, pack, ship):
 *   1. Medusa itself deducts the fulfilled stock from the Detroit location.
 *   2. This subscriber writes a SALE row into the warehouse stock-movement
 *      ledger for each fulfilled item (audit parity with the legacy system).
 *   3. An invoice is created automatically with a sequential number and a
 *      full money/line/address snapshot of the order.
 */
export default async function fulfillmentCreatedHandler({
  event: { data },
  container,
}: SubscriberArgs<{ order_id: string; fulfillment_id: string }>) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const warehouse = container.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const invoicing = container.resolve<InvoicingModuleService>(INVOICING_MODULE)

  const { data: orders } = await query.graph({
    entity: "order",
    fields: [
      "id",
      "display_id",
      "email",
      "customer_id",
      "currency_code",
      "item_total",
      "item_subtotal",
      "shipping_total",
      "tax_total",
      "total",
      "items.id",
      "items.title",
      "items.variant_sku",
      "items.quantity",
      "items.unit_price",
      "items.total",
      "shipping_address.first_name",
      "shipping_address.last_name",
      "shipping_address.company",
      "shipping_address.address_1",
      "shipping_address.address_2",
      "shipping_address.city",
      "shipping_address.province",
      "shipping_address.postal_code",
      "shipping_address.phone",
      "billing_address.first_name",
      "billing_address.last_name",
      "billing_address.company",
      "billing_address.address_1",
      "billing_address.address_2",
      "billing_address.city",
      "billing_address.province",
      "billing_address.postal_code",
      "payment_collections.status",
      "payment_collections.amount",
    ],
    filters: { id: data.order_id },
  })
  const order = orders[0]
  if (!order) {
    logger.warn(`fulfillment-created: order ${data.order_id} not found`)
    return
  }

  const { data: fulfillments } = await query.graph({
    entity: "fulfillment",
    fields: ["id", "items.quantity", "items.line_item_id", "items.title"],
    filters: { id: data.fulfillment_id },
  })
  const fulfillment = fulfillments[0]

  // ---- 1) Stock movement ledger rows -------------------------------------
  const orderItemById = new Map(
    (order.items ?? []).filter(Boolean).map((i) => [i!.id, i!])
  )

  for (const fItem of fulfillment?.items ?? []) {
    const orderItem = fItem.line_item_id
      ? orderItemById.get(fItem.line_item_id)
      : undefined
    const sku = orderItem?.variant_sku
    if (!sku) {
      continue
    }

    // Read the remaining stocked quantity for before/after bookkeeping
    let before = 0
    let after = 0
    try {
      const { data: variants } = await query.graph({
        entity: "product_variant",
        fields: ["sku", "inventory_items.inventory_item_id"],
        filters: { sku },
      })
      const invItemId = variants[0]?.inventory_items?.[0]?.inventory_item_id
      if (invItemId) {
        const { data: levels } = await query.graph({
          entity: "inventory_level",
          fields: ["stocked_quantity"],
          filters: { inventory_item_id: invItemId },
        })
        after = Number(levels[0]?.stocked_quantity ?? 0)
        before = after + Number(fItem.quantity)
      }
    } catch {
      // ledger row still gets written with zeros
    }

    await warehouse.createStockMovements({
      part_sku: sku,
      movement_type: "SALE",
      quantity_change: -Number(fItem.quantity),
      quantity_before: before,
      quantity_after: after,
      reference_type: "ORDER",
      reference_id: order.id,
      notes: `Order #${order.display_id}, fulfillment ${data.fulfillment_id}`,
    })
  }

  // ---- 2) Invoice ----------------------------------------------------------
  const existing = await invoicing.listInvoices(
    { order_id: order.id, fulfillment_id: data.fulfillment_id },
    { take: 1 }
  )
  if (existing.length) {
    logger.info(
      `Invoice ${existing[0].invoice_number} already exists for fulfillment ${data.fulfillment_id}`
    )
    return
  }

  const ship = order.shipping_address
  const bill = order.billing_address ?? ship
  const customerName = [ship?.first_name, ship?.last_name]
    .filter(Boolean)
    .join(" ")

  // Orders paid online (captured payment collections) start PAID; manual
  // (pay-on-invoice) orders start PENDING.
  const captured = (order.payment_collections ?? []).some(
    (pc) => pc?.status === "completed"
  )

  const invoice = await invoicing.createInvoiceWithNumber({
    order_id: order.id,
    order_display_id: order.display_id,
    fulfillment_id: data.fulfillment_id,
    customer_id: order.customer_id,
    customer_email: order.email,
    customer_name: customerName || null,
    company_name: ship?.company || bill?.company || null,
    subtotal: round(Number(order.item_total ?? 0)),
    shipping_total: round(Number(order.shipping_total ?? 0)),
    tax_total: round(Number(order.tax_total ?? 0)),
    total: round(Number(order.total ?? 0)),
    paid_amount: captured ? round(Number(order.total ?? 0)) : 0,
    payment_status: captured ? "PAID" : "PENDING",
    due_date: captured
      ? null
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    lines: (order.items ?? []).filter(Boolean).map((i) => ({
      sku: i!.variant_sku ?? null,
      title: i!.title,
      quantity: i!.quantity,
      unit_price: round(Number(i!.unit_price ?? 0)),
      total: round(Number(i!.total ?? 0)),
    })),
    bill_to: bill
      ? {
          name: [bill.first_name, bill.last_name].filter(Boolean).join(" "),
          company: bill.company ?? null,
          address_1: bill.address_1 ?? null,
          address_2: bill.address_2 ?? null,
          city: bill.city ?? null,
          province: bill.province ?? null,
          postal_code: bill.postal_code ?? null,
        }
      : null,
    ship_to: ship
      ? {
          name: customerName,
          company: ship.company ?? null,
          address_1: ship.address_1 ?? null,
          address_2: ship.address_2 ?? null,
          city: ship.city ?? null,
          province: ship.province ?? null,
          postal_code: ship.postal_code ?? null,
          phone: ship.phone ?? null,
        }
      : null,
  })

  logger.info(
    `Invoice ${invoice.invoice_number} created for order #${order.display_id} (fulfillment ${data.fulfillment_id})`
  )
}

export const config: SubscriberConfig = {
  event: "order.fulfillment_created",
}
