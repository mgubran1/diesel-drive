import { model } from "@medusajs/framework/utils"
import Invoice from "./invoice"

/**
 * A payment recorded against an invoice (supports partial payments).
 */
const InvoicePayment = model.define("invoice_payment", {
  id: model.id({ prefix: "ddpay" }).primaryKey(),
  invoice: model.belongsTo(() => Invoice, { mappedBy: "payments" }),
  amount: model.float(),
  method: model
    .enum(["CASH", "CHECK", "CARD", "WIRE", "STRIPE", "OTHER"])
    .default("OTHER"),
  reference: model.text().nullable(),
  received_at: model.dateTime().nullable(),
  recorded_by: model.text().nullable(),
  notes: model.text().nullable(),
})

export default InvoicePayment
