import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { COMPANY_MODULE } from "../../../../../../modules/company"
import CompanyModuleService from "../../../../../../modules/company/service"

/**
 * POST /admin/wholesale/applications/:id/tax-exempt
 * Body: { exempt: boolean, resale_cert_number?: string }
 *
 * Turns sales-tax exemption on or off for an approved wholesale account.
 * The tax provider reads the flag from this profile on every cart.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const company = req.scope.resolve<CompanyModuleService>(COMPANY_MODULE)
  const body = (req.body ?? {}) as {
    exempt?: boolean
    resale_cert_number?: string
  }
  if (typeof body.exempt !== "boolean") {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "exempt must be true or false"
    )
  }

  const profile = await company.retrieveCompanyProfile(req.params.id)
  if (profile.status !== "APPROVED") {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "Approve the account before changing its tax status"
    )
  }

  const certNumber = body.resale_cert_number?.trim()
  const updated = await company.updateCompanyProfiles({
    id: profile.id,
    is_tax_exempt: body.exempt,
    tax_exempt_reason: body.exempt
      ? (profile.tax_exempt_reason ?? "RESALE")
      : null,
    ...(certNumber ? { resale_cert_number: certNumber } : {}),
  })

  res.json({ application: updated })
}
