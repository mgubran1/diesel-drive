import { model } from "@medusajs/framework/utils"

/**
 * Wholesale company profile, linked one-to-one to a customer.
 * Created by the storefront wholesale application; staff approve it in
 * admin and assign the Dealer or Distributor tier, which adds the customer
 * to the matching customer group (activating their prices).
 * Ported from the legacy PartsCustomer model.
 */
const CompanyProfile = model
  .define("company_profile", {
    id: model.id({ prefix: "comp" }).primaryKey(),
    customer_id: model.text(),
    customer_email: model.text().nullable(),
    company_name: model.text().searchable(),
    ein: model.text().nullable(),
    contact_name: model.text().nullable(),
    phone: model.text().nullable(),
    address: model.text().nullable(),
    city: model.text().nullable(),
    state: model.text().nullable(),
    zip_code: model.text().nullable(),
    country: model.text().default("USA"),
    // Wholesale
    requested_tier: model.enum(["DEALER", "DISTRIBUTOR"]).default("DEALER"),
    tier: model.enum(["DEALER", "DISTRIBUTOR"]).nullable(),
    status: model
      .enum(["PENDING", "APPROVED", "REJECTED"])
      .default("PENDING"),
    // Tax exemption (resale)
    is_tax_exempt: model.boolean().default(false),
    tax_exempt_reason: model
      .enum(["RESALE", "NONPROFIT", "GOVERNMENT", "OTHER"])
      .nullable(),
    resale_cert_number: model.text().nullable(),
    // Payment terms
    allow_pay_on_invoice: model.boolean().default(false),
    // Review trail
    notes: model.text().nullable(),
    decided_by: model.text().nullable(),
    decided_at: model.dateTime().nullable(),
    rejection_reason: model.text().nullable(),
  })
  .indexes([
    { on: ["customer_id"], unique: true },
    { on: ["status"] },
  ])

export default CompanyProfile
