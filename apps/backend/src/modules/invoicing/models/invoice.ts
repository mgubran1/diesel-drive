import { model } from "@medusajs/framework/utils"
import InvoicePayment from "./invoice-payment"

/**
 * An invoice, created automatically when an order is fulfilled.
 * Numbers are sequential per year (INV-2026-000123). Payment tracking
 * supports partial payments and mirrors the legacy system's
 * PENDING / PARTIAL / PAID / REFUNDED statuses.
 */
const Invoice = model
  .define("invoice", {
    id: model.id({ prefix: "ddinv" }).primaryKey(),
    invoice_number: model.text().searchable(),
    order_id: model.text(),
    order_display_id: model.number().nullable(),
    fulfillment_id: model.text().nullable(),
    customer_id: model.text().nullable(),
    customer_email: model.text().nullable(),
    customer_name: model.text().nullable(),
    company_name: model.text().nullable(),
    // Money snapshot (USD)
    subtotal: model.float().default(0),
    shipping_total: model.float().default(0),
    tax_total: model.float().default(0),
    total: model.float().default(0),
    paid_amount: model.float().default(0),
    payment_status: model
      .enum(["PENDING", "PARTIAL", "PAID", "REFUNDED", "VOID"])
      .default("PENDING"),
    payment_method: model.text().nullable(),
    due_date: model.dateTime().nullable(),
    // Line snapshot: [{ sku, title, quantity, unit_price, total }]
    lines: model.json(),
    // Address snapshot
    bill_to: model.json().nullable(),
    ship_to: model.json().nullable(),
    notes: model.text().nullable(),
    voided_at: model.dateTime().nullable(),
    payments: model.hasMany(() => InvoicePayment, { mappedBy: "invoice" }),
  })
  .indexes([
    { on: ["invoice_number"], unique: true },
    { on: ["order_id"] },
    { on: ["payment_status"] },
    { on: ["customer_id"] },
  ])
  .cascades({ delete: ["payments"] })

export default Invoice
