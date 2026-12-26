import * as fs from "fs"
import * as path from "path"
import Papa from "papaparse"
import { ExecArgs } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  Modules,
} from "@medusajs/framework/utils"
import { PARTS_CATALOG_MODULE } from "../../modules/parts-catalog"
import PartsCatalogModuleService from "../../modules/parts-catalog/service"
import { WAREHOUSE_MODULE } from "../../modules/warehouse"
import WarehouseModuleService from "../../modules/warehouse/service"

/**
 * Fitment CSV importer: which trucks each part fits.
 *
 * Usage:
 *   pnpm exec medusa exec ./src/scripts/migrate/import-fitment.ts <file.csv> [execute]
 *
 * Expected columns:
 *   Part Number — our SKU
 *   Make — FREIGHTLINER / VOLVO / ...
 *   Model — VNL, Cascadia, ...
 *   Year Start, Year End (optional) — e.g. 2018, 2026
 *   Engine (optional) — D13, DD15, ...
 *   Notes (optional)
 *
 * Duplicate (SKU, make, model, years) rows are skipped on re-run.
 */
export default async function importFitment({ container, args }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const partsCatalog = container.resolve<PartsCatalogModuleService>(
    PARTS_CATALOG_MODULE
  )
  const warehouse = container.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

  const fileArg = (args || []).find((a) => !a.startsWith("--") && a.toLowerCase() !== "execute")
  const execute = (args || []).some((a) => a === "--execute" || a.toLowerCase() === "execute")

  if (!fileArg) {
    logger.error(
      "Usage: medusa exec ./src/scripts/migrate/import-fitment.ts <file.csv> [execute]"
    )
    return
  }

  const filePath = path.resolve(fileArg)
  if (!fs.existsSync(filePath)) {
    logger.error(`File not found: ${filePath}`)
    return
  }

  const csvText = fs.readFileSync(filePath, "utf8")
  const parsed = Papa.parse<Record<string, string>>(csvText, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim().toLowerCase(),
  })

  const col = (row: Record<string, string>, ...names: string[]) => {
    for (const n of names) {
      const v = row[n]
      if (v && String(v).trim()) {
        return String(v).trim()
      }
    }
    return ""
  }

  interface Row {
    partSku: string
    make: string
    truckModel: string
    yearStart: number | null
    yearEnd: number | null
    engine: string | null
    notes: string | null
  }

  const rows: Row[] = []
  const errors: string[] = []

  parsed.data.forEach((raw, idx) => {
    const rowNumber = idx + 2
    const partSku = col(raw, "part number", "part #", "sku").toUpperCase()
    const make = col(raw, "make").toUpperCase()
    const truckModel = col(raw, "model", "truck model")
    if (!partSku || !make || !truckModel) {
      errors.push(`Row ${rowNumber}: missing part number, make, or model`)
      return
    }
    const ys = parseInt(col(raw, "year start", "from", "year from"), 10)
    const ye = parseInt(col(raw, "year end", "to", "year to"), 10)
    rows.push({
      partSku,
      make,
      truckModel,
      yearStart: isNaN(ys) ? null : ys,
      yearEnd: isNaN(ye) ? null : ye,
      engine: col(raw, "engine") || null,
      notes: col(raw, "notes") || null,
    })
  })

  const skus = [...new Set(rows.map((r) => r.partSku))]
  const { data: variants } = await query.graph({
    entity: "product_variant",
    fields: ["sku", "product_id"],
    filters: { sku: skus },
  })
  const productBySku = new Map(variants.map((v) => [v.sku!, v.product_id!]))
  const unknownSkus = skus.filter((s) => !productBySku.has(s))
  unknownSkus.forEach((s) => errors.push(`SKU not found in catalog: ${s}`))
  const validRows = rows.filter((r) => productBySku.has(r.partSku))

  logger.info("==========================================")
  logger.info(`Fitment import ${execute ? "EXECUTE" : "DRY RUN"}: ${filePath}`)
  logger.info(`Rows in file:        ${parsed.data.length}`)
  logger.info(`Valid rows:          ${validRows.length}`)
  logger.info(`Errors:              ${errors.length}`)
  logger.info("==========================================")
  errors.slice(0, 20).forEach((e) => logger.error(`  ${e}`))

  if (!execute) {
    logger.info(`Dry run complete. Re-run with "execute" appended to apply.`)
    return
  }

  const existing = await partsCatalog.listFitments(
    { part_sku: skus },
    {
      select: ["part_sku", "make", "truck_model", "year_start", "year_end"],
      take: 100000,
    }
  )
  const keyOf = (r: {
    part_sku: string
    make: string
    truck_model: string
    year_start: number | null
    year_end: number | null
  }) =>
    `${r.part_sku}::${r.make.toUpperCase()}::${r.truck_model.toUpperCase()}::${r.year_start ?? ""}::${r.year_end ?? ""}`
  const existingKeys = new Set(existing.map(keyOf))

  let created = 0
  let skipped = 0
  for (const row of validRows) {
    const key = keyOf({
      part_sku: row.partSku,
      make: row.make,
      truck_model: row.truckModel,
      year_start: row.yearStart,
      year_end: row.yearEnd,
    })
    if (existingKeys.has(key)) {
      skipped++
      continue
    }
    existingKeys.add(key)

    const fit = await partsCatalog.createFitments({
      part_sku: row.partSku,
      make: row.make,
      truck_model: row.truckModel,
      year_start: row.yearStart,
      year_end: row.yearEnd,
      engine: row.engine,
      notes: row.notes,
    })
    await link.create({
      [Modules.PRODUCT]: { product_id: productBySku.get(row.partSku)! },
      [PARTS_CATALOG_MODULE]: { fitment_id: fit.id },
    })
    created++
  }

  const batchNumber = await warehouse.nextBatchNumber("FITMENT")
  await warehouse.createImportBatches({
    batch_number: batchNumber,
    batch_type: "FITMENT",
    file_name: path.basename(filePath),
    created_count: created,
    skipped_count: skipped,
    error_count: errors.length,
    status: "COMPLETED",
    imported_by: "migration-script",
  })

  logger.info(
    `Done (${batchNumber}): ${created} created, ${skipped} duplicates skipped, ${errors.length} errors.`
  )
}
