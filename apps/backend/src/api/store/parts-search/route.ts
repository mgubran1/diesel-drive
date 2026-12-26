import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { PARTS_CATALOG_MODULE } from "../../../modules/parts-catalog"
import PartsCatalogModuleService from "../../../modules/parts-catalog/service"
import { normalizePartNumber } from "../../../modules/parts-catalog/lib/normalize"
import { decodeVin, isValidVin, DecodedVin } from "../../../lib/vin"
import { getPartsSearchCatalog } from "../../../lib/parts-search-catalog"

/**
 * GET /store/parts-search?q=...
 *
 * Parts-counter search resolution, ranked:
 *   1. VIN (17 chars): decode via NHTSA, match fitment records.
 *   2. Exact part number: our SKU, normalized (dashes/spaces ignored).
 *   3. Manufacturer number: stored MPN and cross-references, normalized.
 *   4. SKU or MPN prefix match for partially typed numbers.
 *
 * Returns ranked product ids; the storefront fetches priced products and
 * appends its regular text-search results after these.
 */
export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const q = String(req.query.q ?? "").trim()
  if (!q || q.length > 200) {
    res.json({ product_ids: [], matched_by: null, vehicle: null })
    return
  }

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const partsCatalog = req.scope.resolve<PartsCatalogModuleService>(
    PARTS_CATALOG_MODULE
  )

  const productIdsBySku = async (skus: string[]): Promise<string[]> => {
    if (!skus.length) {
      return []
    }
    const { data: variants } = await query.graph({
      entity: "product_variant",
      fields: ["sku", "product_id"],
      filters: { sku: skus },
    })
    const byId = new Map(variants.map((v) => [v.sku!, v.product_id!]))
    return skus.map((s) => byId.get(s)).filter(Boolean) as string[]
  }

  let vehicle: DecodedVin | null = null
  if (isValidVin(q)) {
    vehicle = await decodeVin(q)
    if (vehicle.make) {
      const skus = await partsCatalog.findSkusByVehicle({
        make: vehicle.make,
        model: vehicle.model ?? undefined,
        year: vehicle.year ?? undefined,
      })
      const ids = await productIdsBySku(skus)
      res.json({ product_ids: ids, matched_by: "vin", vehicle })
      return
    }
    res.json({ product_ids: [], matched_by: "vin", vehicle })
    return
  }

  const normalized = normalizePartNumber(q)
  const ranked: string[] = []
  const seen = new Set<string>()
  const push = (ids: string[]) => {
    for (const id of ids) {
      if (!seen.has(id)) {
        seen.add(id)
        ranked.push(id)
      }
    }
  }

  if (normalized.length >= 3) {
    const { variants: catalog, profiles } = await getPartsSearchCatalog(
      req.scope
    )

    push(
      catalog
        .filter((v) => normalizePartNumber(v.sku) === normalized)
        .map((v) => v.product_id)
    )

    const mpnSkus = profiles
      .filter(
        (profile) =>
          profile.supplier_part_no &&
          normalizePartNumber(profile.supplier_part_no) === normalized
      )
      .map((profile) => profile.part_sku)
    push(await productIdsBySku(mpnSkus))

    const xrefSkus = await partsCatalog.findSkusByCrossReference(q)
    push(await productIdsBySku(xrefSkus))

    if (ranked.length < 12 && normalized.length >= 4) {
      push(
        catalog
          .filter((v) => normalizePartNumber(v.sku).startsWith(normalized))
          .map((v) => v.product_id!)
      )
      const mpnPrefixSkus = profiles
        .filter(
          (profile) =>
            profile.supplier_part_no &&
            normalizePartNumber(profile.supplier_part_no).startsWith(normalized)
        )
        .map((profile) => profile.part_sku)
      push(await productIdsBySku(mpnPrefixSkus))
    }
  }

  const published = new Set<string>()
  if (ranked.length) {
    const { data: products } = await query.graph({
      entity: "product",
      fields: ["id", "status"],
      filters: { id: ranked },
    })
    for (const product of products ?? []) {
      if (product.status === "published") {
        published.add(product.id)
      }
    }
  }
  const publishedIds = ranked.filter((id) => published.has(id))

  res.json({
    product_ids: publishedIds.slice(0, 24),
    matched_by: publishedIds.length ? "part_number" : null,
    vehicle: null,
  })
}
