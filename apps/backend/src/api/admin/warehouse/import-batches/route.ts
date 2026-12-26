import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { WAREHOUSE_MODULE } from "../../../../modules/warehouse"
import WarehouseModuleService from "../../../../modules/warehouse/service"

/**
 * GET /admin/warehouse/import-batches — CSV import history.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

  const [batches, count] = await warehouse.listAndCountImportBatches(
    {},
    {
      take: Number(req.query.limit ?? 50),
      skip: Number(req.query.offset ?? 0),
      order: { created_at: "DESC" },
    }
  )

  res.json({ batches, count })
}
