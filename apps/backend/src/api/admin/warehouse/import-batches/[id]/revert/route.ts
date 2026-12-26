import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils"
import { updateInventoryLevelsWorkflow } from "@medusajs/medusa/core-flows"
import { WAREHOUSE_MODULE } from "../../../../../../modules/warehouse"
import WarehouseModuleService from "../../../../../../modules/warehouse/service"

interface BatchChanges {
  created_skus?: string[]
  updated_skus?: string[]
  quantity_changes?: { sku: string; delta: number }[]
}

/**
 * POST /admin/warehouse/import-batches/:id/revert
 * Body: { reason?: string }
 *
 * Undo a parts CSV import: subtract the quantities the batch added and
 * write COUNT ledger rows. SKUs that have SALE movements since the import
 * are skipped (stock already moved; a blind subtract would corrupt counts).
 * Products created by the batch are left in the catalog (safe; staff can
 * delete them from the product list if truly unwanted).
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

  const batch = await warehouse.retrieveImportBatch(req.params.id)
  if (!batch) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Batch not found")
  }
  if (batch.status === "REVERTED") {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "Batch is already reverted"
    )
  }
  if (batch.batch_type !== "PARTS") {
    throw new MedusaError(
      MedusaError.Types.NOT_ALLOWED,
      "Only parts imports support quantity revert"
    )
  }

  const changes = (batch.changes ?? {}) as BatchChanges
  const quantityChanges = changes.quantity_changes ?? []

  const reverted: string[] = []
  const skipped: { sku: string; reason: string }[] = []

  for (const change of quantityChanges) {
    if (!change.delta) {
      continue
    }

    // Block revert when the part has sold since this import
    const sales = await warehouse.listStockMovements(
      {
        part_sku: change.sku,
        movement_type: "SALE",
        created_at: { $gt: batch.created_at },
      } as never,
      { take: 1 }
    )
    if (sales.length) {
      skipped.push({ sku: change.sku, reason: "has sales since import" })
      continue
    }

    const { data: variants } = await query.graph({
      entity: "product_variant",
      fields: ["sku", "inventory_items.inventory_item_id"],
      filters: { sku: change.sku },
    })
    const inventoryItemId =
      variants[0]?.inventory_items?.[0]?.inventory_item_id
    if (!inventoryItemId) {
      skipped.push({ sku: change.sku, reason: "no inventory item" })
      continue
    }

    const { data: levels } = await query.graph({
      entity: "inventory_level",
      fields: ["location_id", "stocked_quantity"],
      filters: { inventory_item_id: inventoryItemId },
    })
    const level = levels[0]
    if (!level) {
      skipped.push({ sku: change.sku, reason: "no stock level" })
      continue
    }

    const before = Number(level.stocked_quantity ?? 0)
    const after = Math.max(0, before - change.delta)
    await updateInventoryLevelsWorkflow(req.scope).run({
      input: {
        updates: [
          {
            inventory_item_id: inventoryItemId,
            location_id: level.location_id,
            stocked_quantity: after,
          },
        ],
      },
    })
    await warehouse.createStockMovements({
      part_sku: change.sku,
      movement_type: "COUNT",
      quantity_change: after - before,
      quantity_before: before,
      quantity_after: after,
      reference_type: "IMPORT_REVERT",
      reference_id: batch.id,
      reason: `Revert of ${batch.batch_number}`,
      created_by: req.auth_context.actor_id,
    })
    reverted.push(change.sku)
  }

  const body = (req.body ?? {}) as { reason?: string }
  const updated = await warehouse.updateImportBatches({
    id: batch.id,
    status: "REVERTED",
    reverted_at: new Date(),
    reverted_by: req.auth_context.actor_id,
    revert_reason: body.reason ?? null,
  })

  res.json({
    batch: updated,
    quantity_reverted: reverted.length,
    reverted_skus: reverted,
    skipped,
  })
}
