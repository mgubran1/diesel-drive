import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { INVOICING_MODULE } from "../../../modules/invoicing"
import InvoicingModuleService from "../../../modules/invoicing/service"

/**
 * GET /admin/invoices?status=PENDING&q=INV-2026&limit=&offset=
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)

  const filters: Record<string, unknown> = {}
  if (req.query.status) {
    filters.payment_status = req.query.status
  }
  if (req.query.q) {
    filters.invoice_number = { $ilike: `%${req.query.q}%` }
  }

  const [invoices, count] = await invoicing.listAndCountInvoices(filters, {
    take: Number(req.query.limit ?? 50),
    skip: Number(req.query.offset ?? 0),
    order: { created_at: "DESC" },
    relations: ["payments"],
  })

  res.json({ invoices, count })
}
