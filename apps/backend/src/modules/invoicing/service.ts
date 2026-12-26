import { MedusaError, MedusaService } from "@medusajs/framework/utils"
import Invoice from "./models/invoice"
import InvoicePayment from "./models/invoice-payment"
import InvoiceReturn from "./models/invoice-return"

const round = (v: number) => Math.round(v * 100) / 100

export interface InvoiceLine {
  sku: string | null
  title: string
  quantity: number
  unit_price: number
  total: number
  returned_quantity?: number
}

export function paymentStatusFor(
  paid: number,
  total: number
): "PENDING" | "PARTIAL" | "PAID" | "REFUNDED" {
  if (total <= 0.005) {
    return "REFUNDED"
  }
  if (paid >= total - 0.005) {
    return "PAID"
  }
  if (paid > 0) {
    return "PARTIAL"
  }
  return "PENDING"
}

function linesOf(invoice: { lines?: unknown }): InvoiceLine[] {
  return Array.isArray(invoice.lines) ? (invoice.lines as InvoiceLine[]) : []
}

class InvoicingModuleService extends MedusaService({
  Invoice,
  InvoicePayment,
  InvoiceReturn,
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
    const status = paymentStatusFor(paid, Number(invoice.total || 0))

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

  /**
   * Append a sold part to an open invoice and roll the totals forward.
   * Stock is deducted by the caller before this snapshot is saved.
   */
  async addLine(
    invoiceId: string,
    line: {
      sku: string
      title: string
      quantity: number
      unit_price: number
    }
  ) {
    const invoice = await this.retrieveInvoice(invoiceId)
    if (invoice.payment_status === "VOID") {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Cannot add a line to a voided invoice"
      )
    }
    if (line.quantity <= 0 || line.unit_price < 0) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Quantity must be positive and the price cannot be negative"
      )
    }

    const lineTotal = round(line.quantity * line.unit_price)
    const lines = [
      ...linesOf(invoice),
      {
        sku: line.sku,
        title: line.title,
        quantity: line.quantity,
        unit_price: round(line.unit_price),
        total: lineTotal,
        returned_quantity: 0,
      },
    ]
    const subtotal = round(Number(invoice.subtotal || 0) + lineTotal)
    const total = round(Number(invoice.total || 0) + lineTotal)
    const paid = round(Number(invoice.paid_amount || 0))

    return await this.updateInvoices({
      id: invoice.id,
      lines: lines as unknown as Record<string, unknown>,
      subtotal,
      total,
      payment_status: paymentStatusFor(paid, total),
    })
  }

  /**
   * Set the shipping charge on an invoice, used when a freight quote is
   * agreed by phone after the order was placed at $0 shipping.
   */
  async setShippingCharge(invoiceId: string, amount: number) {
    const invoice = await this.retrieveInvoice(invoiceId)
    if (invoice.payment_status === "VOID") {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Cannot change shipping on a voided invoice"
      )
    }
    if (!Number.isFinite(amount) || amount < 0) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Shipping amount must be zero or more"
      )
    }

    const shipping = round(amount)
    const total = round(
      Number(invoice.total || 0) -
        Number(invoice.shipping_total || 0) +
        shipping
    )
    const paid = round(Number(invoice.paid_amount || 0))
    if (paid > total + 0.005) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `$${paid.toFixed(2)} is already paid, so the total cannot drop to $${total.toFixed(2)}`
      )
    }

    return await this.updateInvoices({
      id: invoice.id,
      shipping_total: shipping,
      total,
      payment_status: paymentStatusFor(paid, total),
    })
  }

  async nextReturnNumber(): Promise<string> {
    const year = new Date().getFullYear()
    const [, count] = await this.listAndCountInvoiceReturns(
      { return_number: { $like: `RET-${year}-%` } },
      { select: ["id"], take: 1 }
    )
    return `RET-${year}-${String(count + 1).padStart(6, "0")}`
  }

  /**
   * Record a return against an invoice line, reduce the invoice total,
   * and mark the refunded amount as settled on the invoice.
   */
  async recordReturn(input: {
    invoice_id: string
    sku: string
    quantity: number
    reason: string
    item_condition?: "RESELLABLE" | "DAMAGED" | "DEFECTIVE"
    restock?: boolean
    refund_method?: string | null
    notes?: string | null
    processed_by?: string | null
  }) {
    const invoice = await this.retrieveInvoice(input.invoice_id)
    if (invoice.payment_status === "VOID") {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        "Cannot return items on a voided invoice"
      )
    }
    const sku = input.sku.toUpperCase().trim()
    const quantity = Number(input.quantity)
    if (!sku || quantity <= 0 || !input.reason?.trim()) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "sku, a positive quantity, and a reason are required"
      )
    }

    const lines = linesOf(invoice)
    const index = lines.findIndex((line) => {
      const sameSku = (line.sku ?? "").toUpperCase() === sku
      const remaining =
        Number(line.quantity) - Number(line.returned_quantity ?? 0)
      return sameSku && remaining > 0
    })
    if (index < 0) {
      const onInvoice = lines.some(
        (line) => (line.sku ?? "").toUpperCase() === sku
      )
      throw new MedusaError(
        onInvoice ? MedusaError.Types.NOT_ALLOWED : MedusaError.Types.NOT_FOUND,
        onInvoice
          ? `${sku} on invoice ${invoice.invoice_number} has already been fully returned`
          : `${sku} is not on invoice ${invoice.invoice_number}`
      )
    }
    const line = lines[index]
    const already = Number(line.returned_quantity ?? 0)
    const remaining = Number(line.quantity) - already
    if (quantity > remaining) {
      throw new MedusaError(
        MedusaError.Types.NOT_ALLOWED,
        `Only ${remaining} of ${sku} can still be returned`
      )
    }

    const refund = round(quantity * Number(line.unit_price || 0))
    lines[index] = {
      ...line,
      returned_quantity: already + quantity,
    }

    const subtotal = round(Math.max(0, Number(invoice.subtotal || 0) - refund))
    const total = round(Math.max(0, Number(invoice.total || 0) - refund))
    const paidBefore = round(Number(invoice.paid_amount || 0))
    const paid = round(Math.min(paidBefore, total))

    let created = null
    for (let attempt = 0; attempt < 5; attempt++) {
      const return_number = await this.nextReturnNumber()
      try {
        created = await this.createInvoiceReturns({
          return_number,
          invoice_id: invoice.id,
          order_id: invoice.order_id,
          sku,
          title: line.title,
          quantity,
          unit_price: round(Number(line.unit_price || 0)),
          refund_amount: refund,
          reason: input.reason.trim(),
          item_condition: input.item_condition ?? "RESELLABLE",
          restock: input.restock !== false,
          refund_method: input.refund_method ?? null,
          notes: input.notes ?? null,
          processed_by: input.processed_by ?? null,
        })
        break
      } catch (e) {
        const msg = (e as Error).message || ""
        if (!/unique|duplicate/i.test(msg) || attempt === 4) {
          throw e
        }
      }
    }
    if (!created) {
      throw new MedusaError(
        MedusaError.Types.UNEXPECTED_STATE,
        "Could not allocate a return number"
      )
    }

    const updated = await this.updateInvoices({
      id: invoice.id,
      lines: lines as unknown as Record<string, unknown>,
      subtotal,
      total,
      paid_amount: paid,
      payment_status: paymentStatusFor(paid, total),
    })

    return { invoice: updated, return: created, refund_amount: refund }
  }
}

export default InvoicingModuleService
