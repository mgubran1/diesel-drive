import { MedusaError, MedusaService } from "@medusajs/framework/utils"
import Invoice from "./models/invoice"
import InvoicePayment from "./models/invoice-payment"

const round = (v: number) => Math.round(v * 100) / 100

class InvoicingModuleService extends MedusaService({
  Invoice,
  InvoicePayment,
}) {
  /**
   * Next sequential invoice number for the current year: INV-2026-000123.
   * Race-safe through the unique index: on collision the caller's create
   * fails and createInvoiceWithNumber retries with the next number.
   */
  async nextInvoiceNumber(): Promise<string> {
    const year = new Date().getFullYear()
    const [, count] = await this.listAndCountInvoices(
      { invoice_number: { $like: `INV-${year}-%` } },
      { select: ["id"], take: 1 }
    )
    return `INV-${year}-${String(count + 1).padStart(6, "0")}`
  }

  /**
   * Create an invoice with a sequential number, retrying on collisions.
   */
  async createInvoiceWithNumber(data: Record<string, unknown>) {
    for (let attempt = 0; attempt < 5; attempt++) {
      const invoice_number = await this.nextInvoiceNumber()
      try {
        return await this.createInvoices({ ...data, invoice_number } as never)
      } catch (e) {
        const msg = (e as Error).message || ""
        if (!/unique|duplicate/i.test(msg) || attempt === 4) {
          throw e
        }
      }
    }
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "Could not allocate an invoice number"
    )
  }

  /**
   * Record a payment and roll the invoice's paid amount / status forward.
   */
  async recordPayment(input: {
    invoice_id: string
    amount: number
    method?: "CASH" | "CHECK" | "CARD" | "WIRE" | "STRIPE" | "OTHER"
    reference?: string | null
    recorded_by?: string | null
    notes?: string | null
  }) {
    const invoice = await this.retrieveInvoice(input.invoice_id)
    if (invoice.payment_status === "VOID") {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Cannot record a payment on a voided invoice"
      )
    }
    if (input.amount <= 0) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Payment amount must be positive"
      )
    }

    await this.createInvoicePayments({
      invoice_id: input.invoice_id,
      amount: round(input.amount),
      method: input.method ?? "OTHER",
      reference: input.reference ?? null,
      received_at: new Date(),
      recorded_by: input.recorded_by ?? null,
      notes: input.notes ?? null,
    })

    const paid = round((invoice.paid_amount || 0) + input.amount)
    const status =
      paid >= invoice.total - 0.005
        ? "PAID"
        : paid > 0
          ? "PARTIAL"
          : "PENDING"

    return await this.updateInvoices({
      id: invoice.id,
      paid_amount: paid,
      payment_status: status,
    })
  }

  async voidInvoice(invoiceId: string, _reason?: string | null) {
    return await this.updateInvoices({
      id: invoiceId,
      payment_status: "VOID",
      voided_at: new Date(),
    })
  }
}

export default InvoicingModuleService
