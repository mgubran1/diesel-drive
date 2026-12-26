import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { PARTS_CATALOG_MODULE } from "../../../modules/parts-catalog"
import PartsCatalogModuleService from "../../../modules/parts-catalog/service"

/**
 * POST /store/quick-order
 * Body: { items: [{ sku: string, quantity: number }] }
 *
 * Resolves pasted part numbers (ours or cross-referenced OEM numbers) to
 * variant ids for bulk add-to-cart. Returns resolved items and misses.
 */
export const POST = async (req: MedusaRequest, res: MedusaResponse) => {
  const body = (req.body ?? {}) as {
    items?: { sku?: string; quantity?: number }[]
  }
  const items = (body.items ?? [])
    .map((i) => ({
      sku: String(i.sku ?? "").trim().toUpperCase(),
      quantity: Math.max(1, Math.min(999, Number(i.quantity) || 1)),
    }))
    .filter((i) => i.sku)
    .slice(0, 100)

  if (!items.length) {
    res.json({ resolved: [], missing: [] })
    return
  }

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const partsCatalog = req.scope.resolve<PartsCatalogModuleService>(
    PARTS_CATALOG_MODULE
  )

  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: ["id", "sku"],
    filters: { sku: items.map((i) => i.sku) },
  })
  const variantBySku = new Map(
    variants.map((v) => [v.sku!.toUpperCase(), v.id])
  )

  const resolved: { sku: string; variant_id: string; quantity: number }[] = []
  const missing: string[] = []

  for (const item of items) {
    let variantId = variantBySku.get(item.sku)

    if (!variantId) {
      // Try cross-reference match (customer pasted an OEM number)
      const skus = await partsCatalog.findSkusByCrossReference(item.sku)
      if (skus.length) {
        const { data: xrefVariants } = await query.graph({
          entity: "product_variant",
          fields: ["id", "sku"],
          filters: { sku: skus[0] },
        })
        variantId = xrefVariants[0]?.id
      }
    }

    if (variantId) {
      resolved.push({ sku: item.sku, variant_id: variantId, quantity: item.quantity })
    } else {
      missing.push(item.sku)
    }
  }

  res.json({ resolved, missing })
}
