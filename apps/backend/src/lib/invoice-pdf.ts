import PDFDocument from "pdfkit"

/**
 * Invoice PDF renderer. Streams a simple, professional A4 invoice:
 * Diesel Drive header, bill-to / ship-to, line table, totals, payment state.
 */

export interface InvoiceForPdf {
  invoice_number: string
  order_display_id: number | null
  created_at: string | Date
  due_date: string | Date | null
  payment_status: string
  paid_amount: number
  subtotal: number
  shipping_total: number
  tax_total: number
  total: number
  customer_email: string | null
  customer_name: string | null
  company_name: string | null
  lines: {
    sku: string | null
    title: string
    quantity: number
    unit_price: number
    total: number
  }[]
  bill_to: Record<string, string | null> | null
  ship_to: Record<string, string | null> | null
  notes: string | null
}

const money = (v: number) =>
  `$${(v ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`

const fmtDate = (d: string | Date | null) =>
  d
    ? new Date(d).toLocaleDateString("en-US", {
        year: "numeric",
        month: "short",
        day: "numeric",
      })
    : "—"

const addressBlock = (a: Record<string, string | null> | null): string[] => {
  if (!a) {
    return ["—"]
  }
  return [
    a.name,
    a.company,
    a.address_1,
    a.address_2,
    [a.city, a.province, a.postal_code].filter(Boolean).join(", "),
    a.phone,
  ].filter(Boolean) as string[]
}

export function renderInvoicePdf(invoice: InvoiceForPdf): Promise<Buffer> {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: 50 })
    const chunks: Buffer[] = []
    doc.on("data", (c: Buffer) => chunks.push(c))
    doc.on("end", () => resolve(Buffer.concat(chunks)))
    doc.on("error", reject)

    const pageWidth = doc.page.width - 100

    // Header
    doc.fontSize(20).font("Helvetica-Bold").text("DIESEL DRIVE", 50, 50)
    doc
      .fontSize(9)
      .font("Helvetica")
      .fillColor("#555555")
      .text("530 S. Rouge St., Detroit MI 48217", 50, 74)
      .text("(313) 936-7479  ·  sales@dieseldrive.co", 50, 86)

    doc
      .fillColor("#000000")
      .fontSize(16)
      .font("Helvetica-Bold")
      .text("INVOICE", 50, 50, { align: "right", width: pageWidth })
      .fontSize(10)
      .font("Helvetica")
      .text(invoice.invoice_number, { align: "right", width: pageWidth })
      .fillColor("#555555")
      .text(`Order #${invoice.order_display_id ?? "—"}`, {
        align: "right",
        width: pageWidth,
      })
      .text(`Date: ${fmtDate(invoice.created_at)}`, {
        align: "right",
        width: pageWidth,
      })

    if (invoice.due_date) {
      doc.text(`Due: ${fmtDate(invoice.due_date)}`, {
        align: "right",
        width: pageWidth,
      })
    }

    // Status stamp
    doc
      .fontSize(12)
      .font("Helvetica-Bold")
      .fillColor(
        invoice.payment_status === "PAID"
          ? "#0a7d33"
          : invoice.payment_status === "VOID"
            ? "#999999"
            : "#b45309"
      )
      .text(invoice.payment_status, { align: "right", width: pageWidth })
      .fillColor("#000000")

    // Addresses
    const addrY = 130
    doc.fontSize(9).font("Helvetica-Bold").text("BILL TO", 50, addrY)
    doc.font("Helvetica").fontSize(9)
    addressBlock(invoice.bill_to).forEach((line, i) =>
      doc.text(line, 50, addrY + 14 + i * 12)
    )
    doc.font("Helvetica-Bold").text("SHIP TO", 300, addrY)
    doc.font("Helvetica")
    addressBlock(invoice.ship_to).forEach((line, i) =>
      doc.text(line, 300, addrY + 14 + i * 12)
    )

    // Line table
    let y = addrY + 110
    const cols = { sku: 50, title: 150, qty: 360, unit: 410, total: 480 }
    doc
      .rect(50, y - 4, pageWidth, 18)
      .fill("#111111")
      .fillColor("#ffffff")
      .fontSize(8)
      .font("Helvetica-Bold")
      .text("PART #", cols.sku, y)
      .text("DESCRIPTION", cols.title, y)
      .text("QTY", cols.qty, y)
      .text("UNIT", cols.unit, y)
      .text("TOTAL", cols.total, y)
      .fillColor("#000000")
    y += 20

    doc.font("Helvetica").fontSize(9)
    for (const line of invoice.lines ?? []) {
      if (y > doc.page.height - 160) {
        doc.addPage()
        y = 50
      }
      doc
        .text(line.sku ?? "—", cols.sku, y, { width: 95 })
        .text(line.title, cols.title, y, { width: 200 })
        .text(String(line.quantity), cols.qty, y)
        .text(money(line.unit_price), cols.unit, y)
        .text(money(line.total), cols.total, y)
      y += Math.max(
        14,
        doc.heightOfString(line.title, { width: 200 }) + 4
      )
      doc
        .moveTo(50, y - 3)
        .lineTo(50 + pageWidth, y - 3)
        .strokeColor("#e5e5e5")
        .stroke()
    }

    // Totals
    y += 10
    const totalsX = 380
    const totalRow = (label: string, value: string, bold = false) => {
      doc
        .font(bold ? "Helvetica-Bold" : "Helvetica")
        .fontSize(bold ? 11 : 9)
        .text(label, totalsX, y)
        .text(value, totalsX + 100, y, { align: "right", width: 65 })
      y += bold ? 18 : 14
    }
    totalRow("Subtotal", money(invoice.subtotal))
    totalRow("Shipping", money(invoice.shipping_total))
    totalRow("Tax", money(invoice.tax_total))
    totalRow("Total", money(invoice.total), true)
    if (invoice.paid_amount > 0 && invoice.payment_status !== "PAID") {
      totalRow("Paid", money(invoice.paid_amount))
      totalRow("Balance due", money(invoice.total - invoice.paid_amount), true)
    }

    // Footer
    if (invoice.notes) {
      doc
        .fontSize(8)
        .font("Helvetica")
        .fillColor("#555555")
        .text(`Notes: ${invoice.notes}`, 50, y + 10, { width: pageWidth })
    }
    doc
      .fontSize(8)
      .fillColor("#999999")
      .text(
        "Thank you for your business. Returns accepted within 30 days on uninstalled parts.",
        50,
        doc.page.height - 70,
        { width: pageWidth, align: "center" }
      )

    doc.end()
  })
}
