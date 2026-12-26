import { model } from "@medusajs/framework/utils"

/**
 * A customer return against an invoice line. Restocking writes a RETURN
 * row on the warehouse stock ledger.
 */
const InvoiceReturn = model
  .define("invoice_return", {
    id: model.id({ prefix: "ddret" }).primaryKey(),
    return_number: model.text().searchable(),
    invoice_id: model.text(),
    order_id: model.text().nullable(),
    sku: model.text(),
    title: model.text().nullable(),
    quantity: model.number(),
    unit_price: model.float().default(0),
    refund_amount: model.float().default(0),
    reason: model.text(),
    item_condition: model
      .enum(["RESELLABLE", "DAMAGED", "DEFECTIVE"])
      .default("RESELLABLE"),
    restock: model.boolean().default(true),
    refund_method: model.text().nullable(),
    notes: model.text().nullable(),
    processed_by: model.text().nullable(),
  })
  .indexes([
    { on: ["return_number"], unique: true },
    { on: ["invoice_id"] },
    { on: ["sku"] },
  ])

export default InvoiceReturn
