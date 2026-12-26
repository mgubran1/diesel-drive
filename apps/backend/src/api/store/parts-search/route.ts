import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { PARTS_CATALOG_MODULE } from "../../../modules/parts-catalog"
import PartsCatalogModuleService from "../../../modules/parts-catalog/service"
import { normalizePartNumber } from "../../../modules/parts-catalog/lib/normalize"
import { decodeVin, isValidVin, DecodedVin } from "../../../lib/vin"

/**
 * GET /store/parts-search?q=...
 *
 * Parts-counter search resolution, ranked:
 *   1. VIN (17 chars): decode via NHTSA, match fitment records.
 *   2. Exact part number: our SKU, normalized (dashes/spaces ignored).
 *   3. Cross-reference: OEM / aftermarket interchange numbers, normalized.
 *   4. SKU prefix match for partially typed numbers.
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
    // Preserve sku order
    const byId = new Map(variants.map((v) => [v.sku!, v.product_id!]))
    return skus.map((s) => byId.get(s)).filter(Boolean) as string[]
  }

  // 1) VIN search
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

  // 2) Exact SKU (raw, case-insensitive)
  if (normalized.length >= 3) {
    const { data: exact } = await query.graph({
      entity: "product_variant",
      fields: ["product_id", "sku"],
      filters: { sku: { $ilike: q } },
    })
    push(exact.map((v) => v.product_id!))

    // 3) Cross-reference normalized match (also matches our own numbers
    //    when imported as refs)
    const xrefSkus = await partsCatalog.findSkusByCrossReference(q)
    push(await productIdsBySku(xrefSkus))

    // 4) SKU prefix match for partial numbers (GS-V, DD-FR-09...)
    if (ranked.length < 12 && q.length >= 4) {
      const { data: prefix } = await query.graph({
        entity: "product_variant",
        fields: ["product_id", "sku"],
        filters: { sku: { $ilike: `${q}%` } },
      })
      push(prefix.map((v) => v.product_id!))
    }
  }

  res.json({
    product_ids: ranked.slice(0, 24),
    matched_by: ranked.length ? "part_number" : null,
    vehicle: null,
  })
}
