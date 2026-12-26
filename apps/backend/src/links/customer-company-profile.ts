import { defineLink } from "@medusajs/framework/utils"
import CustomerModule from "@medusajs/medusa/customer"
import CompanyModule from "../modules/company"

/**
 * One-to-one: a customer has one wholesale company profile.
 */
export default defineLink(
  CustomerModule.linkable.customer,
  CompanyModule.linkable.companyProfile
)
