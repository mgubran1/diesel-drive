import { ExecArgs } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  Modules,
} from "@medusajs/framework/utils"
import { PARTS_CATALOG_MODULE } from "../modules/parts-catalog"
import { WAREHOUSE_MODULE } from "../modules/warehouse"
import PartsCatalogModuleService from "../modules/parts-catalog/service"
import WarehouseModuleService from "../modules/warehouse/service"

/**
 * Seeds warehouse profiles, cross-references, and fitment for the two sample
 * parts created by the initial data seed, and links them to the products.
 * Also acts as the Phase 1 smoke test for the custom modules and links.
 *
 * Run: pnpm exec medusa exec ./src/scripts/seed-sample-part-data.ts
 */
export default async function seedSamplePartData({ container }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const partsCatalog = container.resolve<PartsCatalogModuleService>(
    PARTS_CATALOG_MODULE
  )
  const warehouse = container.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

  const { data: products } = await query.graph({
    entity: "product",
    fields: ["id", "handle", "variants.sku"],
  })

  const bySku = new Map<string, string>()
  for (const p of products) {
    for (const v of p.variants ?? []) {
      if (v?.sku) {
        bySku.set(v.sku, p.id)
      }
    }
  }

  const samples = [
    {
      sku: "DD-V-22480372",
      profile: {
        cost_price: 6.5,
        bin_location: "A-03-2",
        min_stock_level: 10,
        reorder_point: 20,
        brand: "Diesel Drive",
        make: "VOLVO",
        weight_lbs: 2,
      },
      crossRefs: [
        { ref_number: "22480372", ref_brand: "Volvo", ref_type: "OEM" as const },
        { ref_number: "23920469", ref_brand: "Volvo", ref_type: "SUPERSEDED" as const },
        { ref_number: "FS19551", ref_brand: "Fleetguard", ref_type: "AFTERMARKET" as const },
      ],
      fitments: [
        { make: "VOLVO", truck_model: "VNL", year_start: 2016, year_end: 2026, engine: "D13" },
        { make: "VOLVO", truck_model: "VNR", year_start: 2018, year_end: 2026, engine: "D11" },
      ],
    },
    {
      sku: "GS-V-079",
      profile: {
        cost_price: 63,
        bin_location: "F-12-1",
        min_stock_level: 3,
        reorder_point: 5,
        brand: "GS",
        make: "VOLVO",
        weight_lbs: 40,
        freight_only: true,
      },
      crossRefs: [
        { ref_number: "84719339", ref_brand: "Volvo", ref_type: "OEM" as const },
      ],
      fitments: [
        { make: "VOLVO", truck_model: "VNL", year_start: 2018, year_end: 2026, notes: "New-generation VNL" },
      ],
    },
  ]

  for (const sample of samples) {
    const productId = bySku.get(sample.sku)
    if (!productId) {
      logger.warn(`No product found for SKU ${sample.sku}, skipping`)
      continue
    }

    // Part profile (skip if exists)
    const existing = await warehouse.listPartProfiles(
      { part_sku: sample.sku },
      { take: 1 }
    )
    if (!existing.length) {
      const profile = await warehouse.createPartProfiles({
        part_sku: sample.sku,
        ...sample.profile,
      })
      await link.create({
        [Modules.PRODUCT]: { product_id: productId },
        [WAREHOUSE_MODULE]: { part_profile_id: profile.id },
      })
      logger.info(`Created part profile for ${sample.sku}`)
    }

    // Cross references
    const existingRefs = await partsCatalog.listCrossReferences(
      { part_sku: sample.sku },
      { take: 1 }
    )
    if (!existingRefs.length) {
      for (const ref of sample.crossRefs) {
        const created = await partsCatalog.addCrossReference({
          part_sku: sample.sku,
          ...ref,
        })
        await link.create({
          [Modules.PRODUCT]: { product_id: productId },
          [PARTS_CATALOG_MODULE]: { cross_reference_id: created.id },
        })
      }
      logger.info(
        `Created ${sample.crossRefs.length} cross-references for ${sample.sku}`
      )
    }

    // Fitments
    const existingFits = await partsCatalog.listFitments(
      { part_sku: sample.sku },
      { take: 1 }
    )
    if (!existingFits.length) {
      for (const fit of sample.fitments) {
        const created = await partsCatalog.createFitments({
          part_sku: sample.sku,
          ...fit,
        })
        await link.create({
          [Modules.PRODUCT]: { product_id: productId },
          [PARTS_CATALOG_MODULE]: { fitment_id: created.id },
        })
      }
      logger.info(`Created ${sample.fitments.length} fitments for ${sample.sku}`)
    }
  }

  // Smoke test: cross-reference search and graph traversal
  const skus = await partsCatalog.findSkusByCrossReference("fs 19551")
  logger.info(`Cross-ref search "fs 19551" -> ${JSON.stringify(skus)}`)

  const vinSkus = await partsCatalog.findSkusByVehicle({
    make: "VOLVO",
    model: "VNL",
    year: 2020,
  })
  logger.info(`Vehicle VOLVO VNL 2020 -> ${JSON.stringify(vinSkus)}`)

  const { data: enriched } = await query.graph({
    entity: "product",
    fields: [
      "handle",
      "part_profile.bin_location",
      "part_profile.cost_price",
      "cross_references.ref_number",
      "fitments.make",
      "fitments.truck_model",
    ],
    filters: { handle: "dd-v-22480372" },
  })
  logger.info(`Graph check: ${JSON.stringify(enriched[0], null, 2)}`)
}
