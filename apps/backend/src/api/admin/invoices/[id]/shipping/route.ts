import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { INVOICING_MODULE } from "../../../../../modules/invoicing"
import InvoicingModuleService from "../../../../../modules/invoicing/service"

/**
 * POST /admin/invoices/:id/shipping
 * Body: { amount: number }
 *
 * Sets the shipping charge on an invoice. Used for freight orders, which
 * are placed at $0 shipping and billed once the quote is agreed by phone.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)
  const body = (req.body ?? {}) as { amount?: number | string }
  const amount = Number(body.amount)
  if (body.amount === undefined || body.amount === "" || Number.isNaN(amount)) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "amount is required")
  }
  const invoice = await invoicing.setShippingCharge(req.params.id, amount)
  res.json({ invoice })
}
