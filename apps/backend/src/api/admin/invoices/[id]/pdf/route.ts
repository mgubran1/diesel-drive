import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { INVOICING_MODULE } from "../../../../../modules/invoicing"
import InvoicingModuleService from "../../../../../modules/invoicing/service"
import { renderInvoicePdf, InvoiceForPdf } from "../../../../../lib/invoice-pdf"

/**
 * GET /admin/invoices/:id/pdf — stream the invoice PDF.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)
  const invoice = await invoicing.retrieveInvoice(req.params.id)

  const pdf = await renderInvoicePdf(invoice as unknown as InvoiceForPdf)

  res.setHeader("content-type", "application/pdf")
  res.setHeader(
    "content-disposition",
    `inline; filename="${invoice.invoice_number}.pdf"`
  )
  res.send(pdf)
}
