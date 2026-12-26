import { MedusaContainer } from "@medusajs/framework/types"
import { StepResponse } from "@medusajs/framework/workflows-sdk"
import {
  updateOrderTaxLinesWorkflow,
  updateTaxLinesWorkflow,
  upsertTaxLinesWorkflow,
} from "@medusajs/medusa/core-flows"
import { COMPANY_MODULE } from "../../modules/company"
import CompanyModuleService from "../../modules/company/service"

/**
 * Tell the tax provider whether the buyer is sales-tax exempt.
 *
 * The answer comes from the company profile, which only staff can change
 * (Wholesale screen in admin). Customer metadata is not used because
 * customers can edit their own metadata through the store.
 */
async function taxExemptContext(
  container: MedusaContainer,
  customerId?: string | null
) {
  if (!customerId) {
    return new StepResponse({ tax_exempt: false })
  }
  const company = container.resolve<CompanyModuleService>(COMPANY_MODULE)
  const [profile] = await company.listCompanyProfiles(
    { customer_id: customerId, status: "APPROVED", is_tax_exempt: true },
    { select: ["id"], take: 1 }
  )
  return new StepResponse({ tax_exempt: !!profile })
}

updateTaxLinesWorkflow.hooks.setTaxLineContext(
  async ({ cart }, { container }) =>
    taxExemptContext(
      container,
      (cart as { customer_id?: string | null; customer?: { id?: string } })
        .customer?.id ?? (cart as { customer_id?: string | null }).customer_id
    )
)

upsertTaxLinesWorkflow.hooks.setTaxLineContext(
  async ({ cart }, { container }) =>
    taxExemptContext(
      container,
      (cart as { customer_id?: string | null; customer?: { id?: string } })
        .customer?.id ?? (cart as { customer_id?: string | null }).customer_id
    )
)

updateOrderTaxLinesWorkflow.hooks.setTaxLineContext(
  async ({ order }, { container }) =>
    taxExemptContext(
      container,
      (order as { customer_id?: string | null; customer?: { id?: string } })
        .customer?.id ?? (order as { customer_id?: string | null }).customer_id
    )
)
