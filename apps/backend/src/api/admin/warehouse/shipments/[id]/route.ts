import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { WAREHOUSE_MODULE } from "../../../../../modules/warehouse"
import WarehouseModuleService from "../../../../../modules/warehouse/service"

/**
 * GET / POST (update) / DELETE a shipment.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const shipment = await warehouse.retrieveShipment(req.params.id, {
    relations: ["fees", "items"],
  })
  res.json({ shipment })
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const body = (req.body ?? {}) as Record<string, unknown>
  const shipment = await warehouse.updateShipments({
    id: req.params.id,
    ...body,
  } as never)
  res.json({ shipment })
}

export const DELETE = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  await warehouse.deleteShipments(req.params.id)
  res.json({ id: req.params.id, deleted: true })
}
