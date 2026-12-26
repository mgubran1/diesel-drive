import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
  Modules,
} from "@medusajs/framework/utils"
import { COMPANY_MODULE } from "../../../modules/company"
import CompanyModuleService from "../../../modules/company/service"

/**
 * GET /store/wholesale — the signed-in customer's wholesale application
 * status (or null).
 *
 * POST /store/wholesale — submit a wholesale application.
 * Body: company_name (required), ein, contact_name, phone, address, city,
 * state, zip_code, requested_tier (DEALER | DISTRIBUTOR),
 * resale_cert_number, notes.
 *
 * Both require a logged-in customer (enforced in middlewares.ts).
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const customerId = req.auth_context.actor_id
  const company = req.scope.resolve<CompanyModuleService>(COMPANY_MODULE)

  const profiles = await company.listCompanyProfiles(
    { customer_id: customerId },
    { take: 1 }
  )

  res.json({ application: profiles[0] ?? null })
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const customerId = req.auth_context.actor_id
  const company = req.scope.resolve<CompanyModuleService>(COMPANY_MODULE)
  const link = req.scope.resolve(ContainerRegistrationKeys.LINK)
  const customerModule = req.scope.resolve(Modules.CUSTOMER)

  const body = (req.body ?? {}) as Record<string, string>
  const companyName = (body.company_name || "").trim()
  if (!companyName) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Company name is required"
    )
  }

  const existing = await company.listCompanyProfiles(
    { customer_id: customerId },
    { take: 1 }
  )
  if (existing.length) {
    if (existing[0].status === "REJECTED") {
      // Allow re-application after rejection
      const updated = await company.updateCompanyProfiles({
        id: existing[0].id,
        company_name: companyName,
        ein: body.ein?.trim() || null,
        contact_name: body.contact_name?.trim() || null,
        phone: body.phone?.trim() || null,
        address: body.address?.trim() || null,
        city: body.city?.trim() || null,
        state: body.state?.trim() || null,
        zip_code: body.zip_code?.trim() || null,
        requested_tier:
          body.requested_tier === "DISTRIBUTOR" ? "DISTRIBUTOR" : "DEALER",
        resale_cert_number: body.resale_cert_number?.trim() || null,
        notes: body.notes?.trim() || null,
        status: "PENDING",
        rejection_reason: null,
      })
      res.json({ application: updated })
      return
    }
    res.json({ application: existing[0] })
    return
  }

  const customer = await customerModule.retrieveCustomer(customerId)

  const created = await company.createCompanyProfiles({
    customer_id: customerId,
    customer_email: customer.email,
    company_name: companyName,
    ein: body.ein?.trim() || null,
    contact_name: body.contact_name?.trim() || null,
    phone: body.phone?.trim() || null,
    address: body.address?.trim() || null,
    city: body.city?.trim() || null,
    state: body.state?.trim() || null,
    zip_code: body.zip_code?.trim() || null,
    requested_tier:
      body.requested_tier === "DISTRIBUTOR" ? "DISTRIBUTOR" : "DEALER",
    resale_cert_number: body.resale_cert_number?.trim() || null,
    notes: body.notes?.trim() || null,
  })

  await link.create({
    [Modules.CUSTOMER]: { customer_id: customerId },
    [COMPANY_MODULE]: { company_profile_id: created.id },
  })

  res.status(201).json({ application: created })
}
