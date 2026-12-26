import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { WAREHOUSE_MODULE } from "../../../../modules/warehouse"
import WarehouseModuleService from "../../../../modules/warehouse/service"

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
  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

  const q = String(req.query.q ?? "").trim()
  const lowStockOnly = req.query.low_stock === "true"
  const limit = Math.min(Number(req.query.limit ?? 50), 200)
  const offset = Number(req.query.offset ?? 0)

  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: [
      "id",
      "sku",
      "title",
      "product_id",
      "product.title",
      "product.status",
      "product.thumbnail",
      "inventory_items.inventory_item_id",
    ],
    filters: q ? { sku: { $ilike: `%${q}%` } } : {},
  })

  const skus = variants.map((v) => v.sku).filter(Boolean) as string[]
  const inventoryItemIds = variants
    .map((v) => v.inventory_items?.[0]?.inventory_item_id)
    .filter(Boolean) as string[]

  const [{ data: levels }, profiles] = await Promise.all([
    query.graph({
      entity: "inventory_level",
      fields: [
        "inventory_item_id",
        "location_id",
        "stocked_quantity",
        "reserved_quantity",
      ],
      filters: { inventory_item_id: inventoryItemIds },
    }),
    warehouse.listPartProfiles({ part_sku: skus }, { take: skus.length || 1 }),
  ])

  const levelByItem = new Map(levels.map((l) => [l.inventory_item_id, l]))
  const profileBySku = new Map(profiles.map((p) => [p.part_sku, p]))

  let rows = variants
    .filter((v) => v.sku)
    .map((v) => {
      const level = levelByItem.get(
        v.inventory_items?.[0]?.inventory_item_id ?? ""
      )
      const profile = profileBySku.get(v.sku!)
      const stocked = Number(level?.stocked_quantity ?? 0)
      const reserved = Number(level?.reserved_quantity ?? 0)
      const minStock = profile?.min_stock_level ?? 0
      return {
        variant_id: v.id,
        product_id: v.product_id,
        sku: v.sku!,
        title: v.product?.title ?? v.title,
        product_status: v.product?.status,
        stocked_quantity: stocked,
        reserved_quantity: reserved,
        available_quantity: stocked - reserved,
        bin_location: profile?.bin_location ?? null,
        cost_price: profile?.cost_price ?? 0,
        avg_landed_cost: profile?.avg_landed_cost ?? null,
        last_landed_cost: profile?.last_landed_cost ?? null,
        min_stock_level: minStock,
        reorder_point: profile?.reorder_point ?? null,
        make: profile?.make ?? null,
        status:
          stocked <= 0
            ? "OUT_OF_STOCK"
            : stocked <= minStock
              ? "LOW_STOCK"
              : "IN_STOCK",
      }
    })

  if (lowStockOnly) {
    rows = rows.filter((r) => r.status !== "IN_STOCK")
  }

  rows.sort((a, b) => a.sku.localeCompare(b.sku))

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
