import { model } from "@medusajs/framework/utils"
import Shipment from "./shipment"

/**
 * A line on an inbound shipment: one part, its FOB price, quantities
 * ordered / received / damaged, and the landed-cost allocation results.
 */
const ShipmentItem = model
  .define("shipment_item", {
    id: model.id({ prefix: "shpitm" }).primaryKey(),
    shipment: model.belongsTo(() => Shipment, { mappedBy: "items" }),
    part_sku: model.text().searchable(),
    item_name: model.text(),
    ordered_qty: model.number().default(0),
    received_qty: model.number().default(0),
    damaged_qty: model.number().default(0),
    unit_fob_price: model.float().default(0),
    total_fob_value: model.float().default(0),
    allocated_fees: model.float().default(0),
    unit_landed_cost: model.float().default(0),
    total_landed_cost: model.float().default(0),
    unit_weight: model.float().nullable(),
    status: model
      .enum(["PENDING", "PARTIAL", "RECEIVED", "DAMAGED"])
      .default("PENDING"),
    notes: model.text().nullable(),
  })
  .indexes([{ on: ["part_sku"] }])

export default ShipmentItem
