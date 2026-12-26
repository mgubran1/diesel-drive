import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { WAREHOUSE_MODULE } from "../../../../../../modules/warehouse"
import WarehouseModuleService from "../../../../../../modules/warehouse/service"
import { roundCents } from "../../../../../../modules/warehouse/lib/landed-cost"

/**
 * POST /admin/warehouse/shipments/:id/items — add a line to a shipment.
 * Body: { part_sku, item_name?, ordered_qty, unit_fob_price, unit_weight? }
 * DELETE /admin/warehouse/shipments/:id/items?item_id=
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const body = (req.body ?? {}) as {
    part_sku?: string
    item_name?: string
    ordered_qty?: number
    unit_fob_price?: number
    unit_weight?: number
    notes?: string
  }

  const sku = (body.part_sku ?? "").toUpperCase().trim()
  const qty = Number(body.ordered_qty ?? 0)
  const fob = Number(body.unit_fob_price ?? 0)
  if (!sku || qty <= 0) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "part_sku and a positive ordered_qty are required"
    )
  }

  const item = await warehouse.createShipmentItems({
    shipment_id: req.params.id,
    part_sku: sku,
    item_name: body.item_name ?? sku,
    ordered_qty: qty,
    unit_fob_price: roundCents(fob),
    total_fob_value: roundCents(fob * qty),
    unit_weight: body.unit_weight ?? null,
    notes: body.notes ?? null,
  } as never)

  res.status(201).json({ item })
}

export const DELETE = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const itemId = String(req.query.item_id ?? "")
  await warehouse.deleteShipmentItems(itemId)
  res.json({ id: itemId, deleted: true })
}
