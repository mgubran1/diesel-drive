import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { INVOICING_MODULE } from "../../../../../modules/invoicing"
import InvoicingModuleService from "../../../../../modules/invoicing/service"

/**
 * POST /admin/invoices/:id/void — mark an invoice void (order cancelled,
 * re-billed, etc.). The order itself is managed in Medusa's order screens.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)
  const body = (req.body ?? {}) as { reason?: string }
  const invoice = await invoicing.voidInvoice(req.params.id, body.reason)
  res.json({ invoice })
}
