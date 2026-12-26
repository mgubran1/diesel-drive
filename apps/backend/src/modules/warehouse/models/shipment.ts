import { model } from "@medusajs/framework/utils"
import ShipmentFee from "./shipment-fee"
import ShipmentItem from "./shipment-item"

/**
 * An inbound shipment of parts: a sea container from an overseas supplier
 * (IMPORT) or a domestic purchase (DOMESTIC). Unifies the legacy
 * ImportShipment and DomesticShipment models with a type discriminator.
 */
const Shipment = model
  .define("shipment", {
    id: model.id({ prefix: "shp" }).primaryKey(),
    shipment_type: model.enum(["IMPORT", "DOMESTIC"]),
    shipment_number: model.text().searchable(),
    container_number: model.text().nullable(),
    reference_number: model.text().nullable(),
    tracking_number: model.text().nullable(),
    supplier_id: model.text().nullable(),
    supplier_name: model.text().nullable(),
    origin_country: model.text().nullable(),
    origin_port: model.text().nullable(),
    origin_address: model.text().nullable(),
    destination_port: model.text().nullable(),
    delivery_address: model.text().nullable(),
    carrier_name: model.text().nullable(),
    carrier_service: model.text().nullable(),
    order_date: model.dateTime().nullable(),
    ship_date: model.dateTime().nullable(),
    arrival_date: model.dateTime().nullable(),
    delivery_date: model.dateTime().nullable(),
    currency: model.text().default("USD"),
    exchange_rate: model.float().default(1),
    total_fob_value: model.float().default(0),
    total_fees: model.float().default(0),
    total_landed_cost: model.float().default(0),
    status: model
      .enum([
        "DRAFT",
        "PENDING",
        "PICKED_UP",
        "IN_TRANSIT",
        "AT_PORT",
        "CUSTOMS",
        "OUT_FOR_DELIVERY",
        "DELIVERED",
        "CLOSED",
      ])
      .default("DRAFT"),
    notes: model.text().nullable(),
    fees: model.hasMany(() => ShipmentFee, { mappedBy: "shipment" }),
    items: model.hasMany(() => ShipmentItem, { mappedBy: "shipment" }),
  })
  .indexes([
    { on: ["shipment_number"], unique: true },
    { on: ["shipment_type", "status"] },
    { on: ["supplier_id"] },
  ])
  .cascades({
    delete: ["fees", "items"],
  })

export default Shipment
