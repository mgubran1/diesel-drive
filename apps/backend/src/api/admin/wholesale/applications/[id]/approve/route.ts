import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError, Modules } from "@medusajs/framework/utils"
import { COMPANY_MODULE } from "../../../../../../modules/company"
import CompanyModuleService from "../../../../../../modules/company/service"
import {
  ensureWholesaleGroups,
} from "../../../../../../lib/wholesale"

/**
 * POST /admin/wholesale/applications/:id/approve
 * Body: { tier?: "DEALER" | "DISTRIBUTOR", allow_pay_on_invoice?: boolean }
 *
 * Approves the application, assigns the tier, and adds the customer to the
 * matching customer group so group-ruled prices activate on sign-in.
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

  const body = (req.body ?? {}) as {
    tier?: "DEALER" | "DISTRIBUTOR"
    allow_pay_on_invoice?: boolean
  }
  const tier = body.tier ?? profile.requested_tier

  const { dealerGroupId, distributorGroupId } = await ensureWholesaleGroups(
    req.scope
  )
  const groupId = tier === "DISTRIBUTOR" ? distributorGroupId : dealerGroupId
  const otherGroupId =
    tier === "DISTRIBUTOR" ? dealerGroupId : distributorGroupId

  // Move the customer into the right group (and out of the other)
  await customerModule.addCustomerToGroup({
    customer_id: profile.customer_id,
    customer_group_id: groupId,
  })
  try {
    await customerModule.removeCustomerFromGroup({
      customer_id: profile.customer_id,
      customer_group_id: otherGroupId,
    })
  } catch {
    // not in the other group — fine
  }

  const updated = await company.updateCompanyProfiles({
    id: profile.id,
    status: "APPROVED",
    tier,
    allow_pay_on_invoice: body.allow_pay_on_invoice ?? true,
    decided_by: req.auth_context.actor_id,
    decided_at: new Date(),
    rejection_reason: null,
  })

  res.json({ application: updated })
}
