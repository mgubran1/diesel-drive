import { model } from "@medusajs/framework/utils"

/**
 * A parts supplier (overseas factory or domestic wholesaler).
 * Ported from the legacy PartSupplier model; bank details are kept as a
 * JSON blob since they are reference data, not queried.
 */
const Supplier = model
  .define("supplier", {
    id: model.id({ prefix: "sup" }).primaryKey(),
    name: model.text().searchable(),
    contact_person: model.text().nullable(),
    email: model.text().nullable(),
    phone: model.text().nullable(),
    address: model.text().nullable(),
    city: model.text().nullable(),
    state: model.text().nullable(),
    country: model.text().default("China"),
    website: model.text().nullable(),
    payment_terms: model.text().nullable(),
    default_lead_time_days: model.number().nullable(),
    currency: model.text().default("USD"),
    bank_info: model.json().nullable(),
    is_active: model.boolean().default(true),
    notes: model.text().nullable(),
  })
  .indexes([{ on: ["name"], unique: true }])

export default Supplier
