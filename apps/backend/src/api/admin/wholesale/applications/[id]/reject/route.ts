import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { COMPANY_MODULE } from "../../../../../../modules/company"
import CompanyModuleService from "../../../../../../modules/company/service"
import { ensureWholesaleGroups } from "../../../../../../lib/wholesale"

/**
 * POST /admin/wholesale/applications/:id/reject
 * Body: { reason?: string }
 * Rejects the application and removes the customer from wholesale groups.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const company = req.scope.resolve<CompanyModuleService>(COMPANY_MODULE)
  const customerModule = req.scope.resolve(Modules.CUSTOMER)

  const profile = await company.retrieveCompanyProfile(req.params.id)
  if (!profile) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Application not found")
  }

  const { dealerGroupId, distributorGroupId } = await ensureWholesaleGroups(
    req.scope
  )
  for (const groupId of [dealerGroupId, distributorGroupId]) {
    try {
      await customerModule.removeCustomerFromGroup({
        customer_id: profile.customer_id,
        customer_group_id: groupId,
      })
    } catch {
      // not in group
    }
  }

  const body = (req.body ?? {}) as { reason?: string }
  const updated = await company.updateCompanyProfiles({
    id: profile.id,
    status: "REJECTED",
    tier: null,
    allow_pay_on_invoice: false,
    decided_by: req.auth_context.actor_id,
    decided_at: new Date(),
    rejection_reason: body.reason?.trim() || null,
  })

  res.json({ application: updated })
}
