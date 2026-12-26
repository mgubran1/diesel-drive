import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { PARTS_CATALOG_MODULE } from "../../../../modules/parts-catalog"
import PartsCatalogModuleService from "../../../../modules/parts-catalog/service"
import { WAREHOUSE_MODULE } from "../../../../modules/warehouse"
import WarehouseModuleService from "../../../../modules/warehouse/service"

/**
 * GET /store/parts/:sku
 *
 * Public part details for the product page: cross-reference (interchange)
 * numbers, fitment (make / model / years / engine), and shipping hints.
 * Never exposes cost or landed cost.
 */
export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const sku = decodeURIComponent(req.params.sku || "").toUpperCase()
  if (!sku) {
    res.status(400).json({ message: "Missing SKU" })
    return
  }

  const partsCatalog = req.scope.resolve<PartsCatalogModuleService>(
    PARTS_CATALOG_MODULE
  )
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

  const [crossReferences, fitments, profiles] = await Promise.all([
    partsCatalog.listCrossReferences(
      { part_sku: sku },
      {
        select: ["ref_number", "ref_brand", "ref_type"],
        take: 100,
      }
    ),
    partsCatalog.listFitments(
      { part_sku: sku },
      {
        select: [
          "make",
          "truck_model",
          "year_start",
          "year_end",
          "engine",
          "notes",
        ],
        take: 100,
        order: { make: "ASC", truck_model: "ASC" },
      }
    ),
    warehouse.listPartProfiles(
      { part_sku: sku },
      {
        select: [
          "freight_only",
          "weight_lbs",
          "brand",
          "make",
          "supplier_part_no",
        ],
        take: 1,
      }
    ),
  ])

  const profile = profiles[0]

  res.json({
    part: {
      sku,
      mpn: profile?.supplier_part_no ?? null,
      brand: profile?.brand ?? null,
      make: profile?.make ?? null,
      freight_only: profile?.freight_only ?? false,
      weight_lbs: profile?.weight_lbs ?? null,
      cross_references: crossReferences.map((r) => ({
        ref_number: r.ref_number,
        ref_brand: r.ref_brand,
        ref_type: r.ref_type,
      })),
      fitments: fitments.map((f) => ({
        make: f.make,
        model: f.truck_model,
        year_start: f.year_start,
        year_end: f.year_end,
        engine: f.engine,
        notes: f.notes,
      })),
    },
  })
}
