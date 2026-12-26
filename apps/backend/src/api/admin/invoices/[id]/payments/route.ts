import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { INVOICING_MODULE } from "../../../../../modules/invoicing"
import InvoicingModuleService from "../../../../../modules/invoicing/service"

/**
 * POST /admin/invoices/:id/payments
 * Body: { amount, method?, reference?, notes? }
 * Records a (possibly partial) payment against the invoice.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)
  const body = (req.body ?? {}) as {
    amount?: number
    method?: "CASH" | "CHECK" | "CARD" | "WIRE" | "STRIPE" | "OTHER"
    reference?: string
    notes?: string
  }

  const invoice = await invoicing.recordPayment({
    invoice_id: req.params.id,
    amount: Number(body.amount ?? 0),
    method: body.method,
    reference: body.reference ?? null,
    recorded_by: req.auth_context.actor_id,
    notes: body.notes ?? null,
  })

  res.json({ invoice })
}
