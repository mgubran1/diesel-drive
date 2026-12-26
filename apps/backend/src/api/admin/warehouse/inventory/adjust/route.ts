import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { updateInventoryLevelsWorkflow } from "@medusajs/medusa/core-flows"
import { WAREHOUSE_MODULE } from "../../../../../modules/warehouse"
import WarehouseModuleService from "../../../../../modules/warehouse/service"

/**
 * POST /admin/warehouse/inventory/adjust
 * Body: { sku, new_quantity, type: "COUNT" | "DAMAGE" | "RECEIVE" | "TRANSFER", reason? }
 *
 * Sets the Detroit stock level for a part and writes the audit ledger row.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

  const body = (req.body ?? {}) as {
    sku?: string
    new_quantity?: number
    type?: "COUNT" | "DAMAGE" | "RECEIVE" | "TRANSFER"
    reason?: string
  }
  const sku = (body.sku ?? "").toUpperCase().trim()
  const newQuantity = Number(body.new_quantity)
  const type = body.type ?? "COUNT"

  if (!sku || isNaN(newQuantity) || newQuantity < 0) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "sku and a non-negative new_quantity are required"
    )
  }

  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: ["sku", "inventory_items.inventory_item_id"],
    filters: { sku },
  })
  const inventoryItemId = variants[0]?.inventory_items?.[0]?.inventory_item_id
  if (!inventoryItemId) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `No inventory item for SKU ${sku}`
    )
  }

  const { data: levels } = await query.graph({
    entity: "inventory_level",
    fields: ["id", "location_id", "stocked_quantity"],
    filters: { inventory_item_id: inventoryItemId },
  })
  const level = levels[0]
  if (!level) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `No stock level for SKU ${sku}`
    )
  }

  const before = Number(level.stocked_quantity ?? 0)
  await updateInventoryLevelsWorkflow(req.scope).run({
    input: {
      updates: [
        {
          inventory_item_id: inventoryItemId,
          location_id: level.location_id,
          stocked_quantity: newQuantity,
        },
      ],
    },
  })

  const movement = await warehouse.createStockMovements({
    part_sku: sku,
    movement_type: type,
    quantity_change: newQuantity - before,
    quantity_before: before,
    quantity_after: newQuantity,
    reference_type: "MANUAL",
    reason: body.reason ?? null,
    created_by: req.auth_context.actor_id,
  })

  res.json({ movement, stocked_quantity: newQuantity })
}
