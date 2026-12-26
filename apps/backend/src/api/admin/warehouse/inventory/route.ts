import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { loadInventoryRows } from "../../../../lib/inventory-snapshot"

/**
 * GET /admin/warehouse/inventory?q=&low_stock=true&limit=&offset=
 *
 * The parts-counter inventory view: SKU, name, on-hand / reserved stock,
 * bin, cost, landed cost, thresholds. Joins product variants, inventory
 * levels, and part profiles.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const q = String(req.query.q ?? "").trim()
  const lowStockOnly = req.query.low_stock === "true"
  const limit = Math.min(Number(req.query.limit ?? 50), 200)
  const offset = Number(req.query.offset ?? 0)

  let rows = await loadInventoryRows(req.scope, q || undefined)

  if (lowStockOnly) {
    rows = rows.filter((r) => r.status !== "IN_STOCK")
  }

  const summary = {
    total_parts: rows.length,
    total_units: rows.reduce((s, r) => s + r.stocked_quantity, 0),
    total_cost_value:
      Math.round(
        rows.reduce((s, r) => s + r.stocked_quantity * (r.cost_price || 0), 0) *
          100
      ) / 100,
    low_stock: rows.filter((r) => r.status === "LOW_STOCK").length,
    out_of_stock: rows.filter((r) => r.status === "OUT_OF_STOCK").length,
  }

  res.json({
    inventory: rows.slice(offset, offset + limit),
    count: rows.length,
    summary,
  })
}
