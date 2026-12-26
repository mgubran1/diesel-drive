import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { INVOICING_MODULE } from "../../../../../modules/invoicing"
import InvoicingModuleService from "../../../../../modules/invoicing/service"
import {
  renderInvoicePdf,
  InvoiceForPdf,
} from "../../../../../lib/invoice-pdf"

/**
 * GET /store/invoices/:id/pdf — the signed-in customer downloads their own
 * invoice. Ownership is enforced.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)
  const invoice = await invoicing.retrieveInvoice(req.params.id)

  if (!invoice || invoice.customer_id !== req.auth_context.actor_id) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Invoice not found")
  }

  const pdf = await renderInvoicePdf(invoice as unknown as InvoiceForPdf)

  res.setHeader("content-type", "application/pdf")
  res.setHeader(
    "content-disposition",
    `attachment; filename="${invoice.invoice_number}.pdf"`
  )
  res.send(pdf)
}
