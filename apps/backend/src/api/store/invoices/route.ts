import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { INVOICING_MODULE } from "../../../modules/invoicing"
import InvoicingModuleService from "../../../modules/invoicing/service"

/**
 * GET /store/invoices — the signed-in customer's invoices.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)

  const [invoices, count] = await invoicing.listAndCountInvoices(
    { customer_id: req.auth_context.actor_id },
    {
      take: Number(req.query.limit ?? 50),
      skip: Number(req.query.offset ?? 0),
      order: { created_at: "DESC" },
      select: [
        "id",
        "invoice_number",
        "order_id",
        "order_display_id",
        "total",
        "paid_amount",
        "payment_status",
        "due_date",
        "created_at",
      ],
    }
  )

  res.json({ invoices, count })
}
