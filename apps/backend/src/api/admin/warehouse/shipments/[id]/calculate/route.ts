import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { WAREHOUSE_MODULE } from "../../../../../../modules/warehouse"
import WarehouseModuleService from "../../../../../../modules/warehouse/service"
import { AllocationMethod } from "../../../../../../modules/warehouse/lib/landed-cost"

/**
 * POST /admin/warehouse/shipments/:id/calculate
 * Body: { method?: "VALUE" | "QUANTITY" | "WEIGHT", apply_to_inventory?: boolean }
 *
 * Allocates the shipment's fees across its items (landed cost) and
 * optionally writes the per-part last / weighted-average landed cost to the
 * part profiles.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const body = (req.body ?? {}) as {
    method?: AllocationMethod
    apply_to_inventory?: boolean
  }

  const calculation = await warehouse.recalculateLandedCost(
    req.params.id,
    body.method ?? "VALUE"
  )

  let partsUpdated = 0
  if (body.apply_to_inventory) {
    partsUpdated = await warehouse.applyLandedCostToParts(req.params.id)
  }

  res.json({ calculation, parts_updated: partsUpdated })
}
