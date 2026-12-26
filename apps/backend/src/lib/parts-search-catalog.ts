import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { MedusaContainer } from "@medusajs/framework/types"
import { WAREHOUSE_MODULE } from "../modules/warehouse"
import WarehouseModuleService from "../modules/warehouse/service"

type CatalogVariant = { sku: string; product_id: string }
type CatalogProfile = { part_sku: string; supplier_part_no: string | null }

type CatalogSnapshot = {
  loadedAt: number
  variants: CatalogVariant[]
  profiles: CatalogProfile[]
}

const TTL_MS = 30_000

let snapshot: CatalogSnapshot | null = null
let inflight: Promise<CatalogSnapshot> | null = null

/**
 * SKU and manufacturer-number lookup tables for store search.
 * Reloading every variant on each keystroke is the slow path, so the
 * snapshot is reused for a short window.
 */
export async function getPartsSearchCatalog(
  container: MedusaContainer
): Promise<Pick<CatalogSnapshot, "variants" | "profiles">> {
  if (snapshot && Date.now() - snapshot.loadedAt < TTL_MS) {
    return snapshot
  }

  if (!inflight) {
    inflight = loadCatalog(container).finally(() => {
      inflight = null
    })
  }

  return inflight
}

async function loadCatalog(
  container: MedusaContainer
): Promise<CatalogSnapshot> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const warehouse = container.resolve(
    WAREHOUSE_MODULE
  ) as WarehouseModuleService

  const [{ data: variants }, profiles] = await Promise.all([
    query.graph({
      entity: "product_variant",
      fields: ["product_id", "sku"],
      pagination: { take: 10000, skip: 0 },
    }),
    warehouse.listPartProfiles(
      {},
      { select: ["part_sku", "supplier_part_no"], take: 10000 }
    ),
  ])

  snapshot = {
    loadedAt: Date.now(),
    variants: (variants ?? [])
      .filter((variant) => variant.sku && variant.product_id)
      .map((variant) => ({
        sku: variant.sku as string,
        product_id: variant.product_id as string,
      })),
    profiles: (profiles ?? []).map((profile) => ({
      part_sku: profile.part_sku,
      supplier_part_no: profile.supplier_part_no ?? null,
    })),
  }

  return snapshot
}
