import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { WAREHOUSE_MODULE } from "../../../../modules/warehouse"
import WarehouseModuleService from "../../../../modules/warehouse/service"

/**
 * GET /admin/warehouse/shipments?type=IMPORT|DOMESTIC&status=&q=
 * POST /admin/warehouse/shipments — create a shipment.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

  const filters: Record<string, unknown> = {}
  if (req.query.type) {
    filters.shipment_type = req.query.type
  }
  if (req.query.status) {
    filters.status = req.query.status
  }
  if (req.query.q) {
    filters.shipment_number = { $ilike: `%${req.query.q}%` }
  }

  const [shipments, count] = await warehouse.listAndCountShipments(filters, {
    take: Number(req.query.limit ?? 50),
    skip: Number(req.query.offset ?? 0),
    order: { created_at: "DESC" },
    relations: ["fees", "items"],
  })

  res.json({ shipments, count })
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const body = (req.body ?? {}) as Record<string, unknown>

  const type = body.shipment_type === "DOMESTIC" ? "DOMESTIC" : "IMPORT"
  if (!body.shipment_number) {
    body.shipment_number = await warehouse.nextShipmentNumber(type)
  }

  try {
    const shipment = await warehouse.createShipments({
      ...body,
      shipment_type: type,
    } as never)
    res.status(201).json({ shipment })
  } catch (e) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      `Could not create shipment: ${(e as Error).message}`
    )
  }
}
