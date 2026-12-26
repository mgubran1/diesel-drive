import { model } from "@medusajs/framework/utils"
import Shipment from "./shipment"

/**
 * A cost attached to a shipment: customs duty, ocean freight, brokerage,
 * wire fees, demurrage... These are allocated across the shipment's items
 * to compute per-unit landed cost.
 */
const ShipmentFee = model
  .define("shipment_fee", {
    id: model.id({ prefix: "shpfee" }).primaryKey(),
    shipment: model.belongsTo(() => Shipment, { mappedBy: "fees" }),
    fee_type: model.enum([
      "CUSTOMS",
      "FREIGHT",
      "DELIVERY",
      "BROKERAGE",
      "WIRE",
      "DEMURRAGE",
      "STORAGE",
      "INSURANCE",
      "INSPECTION",
      "OTHER",
    ]),
    fee_name: model.text(),
    description: model.text().nullable(),
    amount: model.float().default(0),
    currency: model.text().default("USD"),
    invoice_number: model.text().nullable(),
    vendor_name: model.text().nullable(),
    paid_date: model.dateTime().nullable(),
    payment_method: model.text().nullable(),
  })

export default ShipmentFee
