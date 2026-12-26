import { MedusaContainer } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { updateInventoryLevelsWorkflow } from "@medusajs/medusa/core-flows"

export interface StockLevel {
  inventory_item_id: string
  location_id: string
  stocked_quantity: number
  reserved_quantity: number
}

/**
 * Detroit stock level for a part SKU.
 */
export async function getStockLevel(
  container: MedusaContainer,
  sku: string
): Promise<StockLevel> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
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
    fields: [
      "location_id",
      "stocked_quantity",
      "reserved_quantity",
    ],
    filters: { inventory_item_id: inventoryItemId },
  })
  const level = levels[0]
  if (!level?.location_id) {
    throw new MedusaError(
      MedusaError.Types.NOT_FOUND,
      `No stock level for SKU ${sku}`
    )
  }

  return {
    inventory_item_id: inventoryItemId,
    location_id: level.location_id,
    stocked_quantity: Number(level.stocked_quantity ?? 0),
    reserved_quantity: Number(level.reserved_quantity ?? 0),
  }
}

/**
 * Set the stocked quantity for a part and return before/after counts.
 */
export async function setStockedQuantity(
  container: MedusaContainer,
  sku: string,
  newQuantity: number
): Promise<{ before: number; after: number; level: StockLevel }> {
  if (newQuantity < 0) {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      `Stock for ${sku} cannot go below zero`
    )
  }
  const level = await getStockLevel(container, sku)
  const before = level.stocked_quantity
  await updateInventoryLevelsWorkflow(container).run({
    input: {
      updates: [
        {
          inventory_item_id: level.inventory_item_id,
          location_id: level.location_id,
          stocked_quantity: newQuantity,
        },
      ],
    },
  })
  return { before, after: newQuantity, level }
}
