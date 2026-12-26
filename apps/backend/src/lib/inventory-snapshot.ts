import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { WAREHOUSE_MODULE } from "../modules/warehouse"
import WarehouseModuleService from "../modules/warehouse/service"

export type StockStatus = "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK"

export interface InventoryRow {
  variant_id: string
  product_id: string | null
  sku: string
  title: string
  product_status: string | null
  stocked_quantity: number
  reserved_quantity: number
  available_quantity: number
  bin_location: string | null
  cost_price: number
  avg_landed_cost: number | null
  last_landed_cost: number | null
  min_stock_level: number
  reorder_point: number | null
  make: string | null
  status: StockStatus
}

export const stockStatus = (stocked: number, minStock: number): StockStatus =>
  stocked <= 0 ? "OUT_OF_STOCK" : stocked <= minStock ? "LOW_STOCK" : "IN_STOCK"

/**
 * Every part with its on-hand stock, bin, and cost: product variants joined
 * to inventory levels and warehouse part profiles. Sorted by SKU.
 */
export async function loadInventoryRows(
  container: MedusaContainer,
  skuSearch?: string
): Promise<InventoryRow[]> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const warehouse = container.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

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
    filters: skuSearch ? { sku: { $ilike: `%${skuSearch}%` } } : {},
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

  return variants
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
        product_id: v.product_id ?? null,
        sku: v.sku!,
        title: v.product?.title ?? v.title ?? v.sku!,
        product_status: v.product?.status ?? null,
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
        status: stockStatus(stocked, minStock),
      }
    })
    .sort((a, b) => a.sku.localeCompare(b.sku))
}
