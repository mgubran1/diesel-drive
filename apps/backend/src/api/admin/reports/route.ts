import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { INVOICING_MODULE } from "../../../modules/invoicing"
import InvoicingModuleService from "../../../modules/invoicing/service"
import { loadInventoryRows } from "../../../lib/inventory-snapshot"
import { buildReports, dayKey, ReportInvoice } from "../../../lib/reports"

const DAY = /^\d{4}-\d{2}-\d{2}$/
const DAY_MS = 86400000
const PAGE = 500

/**
 * GET /admin/reports?from=YYYY-MM-DD&to=YYYY-MM-DD
 *
 * Sales trend, top parts, margin, inventory velocity, stock health, top
 * customers, sales tax by state, and the inventory valuation. Dates are
 * Detroit calendar days; the default range is the last 30 days.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const today = dayKey(new Date())
  const to = String(req.query.to ?? today)
  const from = String(
    req.query.from ?? dayKey(new Date(Date.now() - 29 * DAY_MS))
  )
  if (!DAY.test(from) || !DAY.test(to) || from > to) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "from and to must be dates (YYYY-MM-DD) with from on or before to"
    )
  }

  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)

  // A day of slack on each side covers the Detroit/UTC offset; the report
  // trims to exact Detroit days.
  const filters = {
    created_at: {
      $gte: new Date(Date.parse(`${from}T00:00:00Z`) - DAY_MS),
      $lte: new Date(Date.parse(`${to}T00:00:00Z`) + 2 * DAY_MS),
    },
  }
  const invoices: ReportInvoice[] = []
  for (let skip = 0; ; skip += PAGE) {
    const page = await invoicing.listInvoices(filters, {
      take: PAGE,
      skip,
      order: { created_at: "ASC" },
    })
    invoices.push(...(page as unknown as ReportInvoice[]))
    if (page.length < PAGE) {
      break
    }
  }

  const inventory = await loadInventoryRows(req.scope)

  res.json({
    reports: buildReports({ range: { from, to }, invoices, inventory }),
  })
}
