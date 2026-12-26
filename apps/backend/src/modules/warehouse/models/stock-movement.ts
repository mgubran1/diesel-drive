import { model } from "@medusajs/framework/utils"

/**
 * Immutable audit ledger of every stock change.
 * Ported from the legacy InventoryAdjustment model: RECEIVE (shipments),
 * SALE (fulfillments), RETURN, DAMAGE, COUNT (physical counts), TRANSFER.
 */
const StockMovement = model
  .define("stock_movement", {
    id: model.id({ prefix: "smov" }).primaryKey(),
    part_sku: model.text().searchable(),
    movement_type: model.enum([
      "RECEIVE",
      "SALE",
      "RETURN",
      "DAMAGE",
      "COUNT",
      "TRANSFER",
    ]),
    quantity_change: model.number(),
    quantity_before: model.number(),
    quantity_after: model.number(),
    reference_type: model.text().nullable(),
    reference_id: model.text().nullable(),
    reason: model.text().nullable(),
    notes: model.text().nullable(),
    created_by: model.text().nullable(),
  })
  .indexes([
    { on: ["part_sku"] },
    { on: ["movement_type"] },
    { on: ["reference_type", "reference_id"] },
  ])

export default StockMovement
