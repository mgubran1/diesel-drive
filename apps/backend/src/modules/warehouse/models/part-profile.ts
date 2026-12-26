import { model } from "@medusajs/framework/utils"

/**
 * Warehouse-side profile of a part, linked one-to-one to a product.
 *
 * Holds everything the storefront must never show: cost, landed cost, bin
 * location, reorder thresholds, and supplier references. Selling prices
 * (retail / dealer / distribution) live in Medusa pricing; the mirror fields
 * here are for the inventory valuation report only.
 */
const PartProfile = model
  .define("part_profile", {
    id: model.id({ prefix: "part" }).primaryKey(),
    part_sku: model.text().searchable(),
    // Costs (per unit, USD). Floats for parity with the legacy system,
    // rounded to cents at every write.
    cost_price: model.float().default(0),
    last_landed_cost: model.float().nullable(),
    avg_landed_cost: model.float().nullable(),
    // Stock management
    bin_location: model.text().nullable(),
    min_stock_level: model.number().default(0),
    reorder_point: model.number().default(5),
    // Supplier
    supplier_id: model.text().nullable(),
    supplier_part_no: model.text().nullable(),
    lead_time_days: model.number().nullable(),
    // Classification
    brand: model.text().nullable(),
    make: model.text().nullable(),
    status: model
      .enum(["ACTIVE", "DISCONTINUED"])
      .default("ACTIVE"),
    // Shipping data
    weight_lbs: model.float().nullable(),
    dimensions: model.text().nullable(),
    freight_only: model.boolean().default(false),
    notes: model.text().nullable(),
  })
  .indexes([
    { on: ["part_sku"], unique: true },
    { on: ["supplier_id"] },
    { on: ["make"] },
  ])

export default PartProfile
