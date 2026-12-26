import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { COMPANY_MODULE } from "../../../../modules/company"
import CompanyModuleService from "../../../../modules/company/service"

/**
 * GET /admin/wholesale/applications?status=PENDING
 * List wholesale applications for review.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const company = req.scope.resolve<CompanyModuleService>(COMPANY_MODULE)
  const status = req.query.status as string | undefined

  const [applications, count] = await company.listAndCountCompanyProfiles(
    status ? { status: status as "PENDING" | "APPROVED" | "REJECTED" } : {},
    {
      take: Number(req.query.limit ?? 50),
      skip: Number(req.query.offset ?? 0),
      order: { created_at: "DESC" },
    }
  )

  res.json({ applications, count })
}
