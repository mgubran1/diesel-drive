import { MedusaService } from "@medusajs/framework/utils"
import CompanyProfile from "./models/company-profile"

class CompanyModuleService extends MedusaService({
  CompanyProfile,
}) {}

export default CompanyModuleService
