import { ModuleProvider, Modules } from "@medusajs/framework/utils"
import StripeTaxProvider from "./service"

export const STRIPE_TAX_PROVIDER_ID = "tp_stripe-tax_dd"

export default ModuleProvider(Modules.TAX, {
  services: [StripeTaxProvider],
})
