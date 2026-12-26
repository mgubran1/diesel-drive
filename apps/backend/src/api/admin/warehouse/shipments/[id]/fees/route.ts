import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { WAREHOUSE_MODULE } from "../../../../../../modules/warehouse"
import WarehouseModuleService from "../../../../../../modules/warehouse/service"

/**
 * POST /admin/warehouse/shipments/:id/fees — add a fee.
 * DELETE /admin/warehouse/shipments/:id/fees?fee_id= — remove a fee.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const body = (req.body ?? {}) as Record<string, unknown>

  const fee = await warehouse.createShipmentFees({
    ...body,
    shipment_id: req.params.id,
  } as never)

  res.status(201).json({ fee })
}

export const DELETE = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const feeId = String(req.query.fee_id ?? "")
  await warehouse.deleteShipmentFees(feeId)
  res.json({ id: feeId, deleted: true })
}
