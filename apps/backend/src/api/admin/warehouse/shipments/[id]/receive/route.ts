import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import {
  createInventoryLevelsWorkflow,
  updateInventoryLevelsWorkflow,
} from "@medusajs/medusa/core-flows"
import { WAREHOUSE_MODULE } from "../../../../../../modules/warehouse"
import WarehouseModuleService from "../../../../../../modules/warehouse/service"

/**
 * POST /admin/warehouse/shipments/:id/receive
 * Body: { items: [{ item_id, quantity, damaged_quantity? }] }
 *
 * Receives shipment lines into the warehouse: adds the quantity to the
 * Detroit stock level, writes RECEIVE ledger rows, updates the line's
 * received/damaged quantities and status, and stamps the shipment DELIVERED
 * when everything is in.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

  const body = (req.body ?? {}) as {
    items?: { item_id?: string; quantity?: number; damaged_quantity?: number }[]
  }
  const receipts = (body.items ?? []).filter(
    (i) => i.item_id && Number(i.quantity) > 0
  )
  if (!receipts.length) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "items with item_id and positive quantity are required"
    )
  }

  const shipment = await warehouse.retrieveShipment(req.params.id, {
    relations: ["items"],
  })
  const itemById = new Map((shipment.items ?? []).map((i) => [i.id, i]))

  const results: {
    sku: string
    received: number
    new_stock: number | null
  }[] = []

  for (const receipt of receipts) {
    const item = itemById.get(receipt.item_id!)
    if (!item) {
      continue
    }
    const qty = Number(receipt.quantity)
    const damaged = Math.max(0, Number(receipt.damaged_quantity ?? 0))

    // Find the inventory item for the SKU
    const { data: variants } = await query.graph({
      entity: "product_variant",
      fields: ["sku", "inventory_items.inventory_item_id"],
      filters: { sku: item.part_sku },
    })
    const inventoryItemId =
      variants[0]?.inventory_items?.[0]?.inventory_item_id

    let newStock: number | null = null
    if (inventoryItemId) {
      const { data: levels } = await query.graph({
        entity: "inventory_level",
        fields: ["id", "location_id", "stocked_quantity"],
        filters: { inventory_item_id: inventoryItemId },
      })
      const level = levels[0]
      const usable = qty - damaged
      if (level) {
        const before = Number(level.stocked_quantity ?? 0)
        newStock = before + usable
        await updateInventoryLevelsWorkflow(req.scope).run({
          input: {
            updates: [
              {
                inventory_item_id: inventoryItemId,
                location_id: level.location_id,
                stocked_quantity: newStock,
              },
            ],
          },
        })
        await warehouse.createStockMovements({
          part_sku: item.part_sku,
          movement_type: "RECEIVE",
          quantity_change: usable,
          quantity_before: before,
          quantity_after: newStock,
          reference_type: "SHIPMENT",
          reference_id: shipment.id,
          notes: `${shipment.shipment_number}${damaged ? ` (${damaged} damaged)` : ""}`,
          created_by: req.auth_context.actor_id,
        })
      } else {
        const { data: locations } = await query.graph({
          entity: "stock_location",
          fields: ["id"],
        })
        newStock = qty - damaged
        await createInventoryLevelsWorkflow(req.scope).run({
          input: {
            inventory_levels: [
              {
                inventory_item_id: inventoryItemId,
                location_id: locations[0].id,
                stocked_quantity: newStock,
              },
            ],
          },
        })
        await warehouse.createStockMovements({
          part_sku: item.part_sku,
          movement_type: "RECEIVE",
          quantity_change: newStock,
          quantity_before: 0,
          quantity_after: newStock,
          reference_type: "SHIPMENT",
          reference_id: shipment.id,
          created_by: req.auth_context.actor_id,
        })
      }
    }

    const receivedTotal = (item.received_qty || 0) + qty
    await warehouse.updateShipmentItems({
      id: item.id,
      received_qty: receivedTotal,
      damaged_qty: (item.damaged_qty || 0) + damaged,
      status:
        damaged > 0 && receivedTotal >= item.ordered_qty
          ? "DAMAGED"
          : receivedTotal >= item.ordered_qty
            ? "RECEIVED"
            : "PARTIAL",
    })

    results.push({ sku: item.part_sku, received: qty, new_stock: newStock })
  }

  // Mark the shipment delivered when every line is fully received
  const refreshed = await warehouse.retrieveShipment(req.params.id, {
    relations: ["items"],
  })
  const allReceived = (refreshed.items ?? []).every(
    (i) => (i.received_qty || 0) >= (i.ordered_qty || 0)
  )
  if (allReceived && !["DELIVERED", "CLOSED"].includes(refreshed.status)) {
    await warehouse.updateShipments({
      id: refreshed.id,
      status: "DELIVERED",
      delivery_date: new Date(),
    })
  }

  res.json({ received: results, shipment_status: allReceived ? "DELIVERED" : refreshed.status })
}
