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
import { normalizePartNumber } from "../../modules/parts-catalog/lib/normalize"
import { WAREHOUSE_MODULE } from "../../modules/warehouse"
import WarehouseModuleService from "../../modules/warehouse/service"

/**
 * Cross-reference CSV importer.
 *
 * Usage:
 *   pnpm exec medusa exec ./src/scripts/migrate/import-cross-references.ts <file.csv> [execute]
 *
 * Expected columns (case-insensitive, extra columns ignored):
 *   Part Number — our SKU
 *   Ref Number (or OEM Number / Cross Reference / Interchange) — the other number
 *   Brand (optional) — whose number it is (Volvo, Fleetguard...)
 *   Type (optional) — OEM | AFTERMARKET | SUPERSEDED (default OEM)
 *   Notes (optional)
 *
 * Duplicate (SKU, normalized ref) pairs are skipped, so re-runs are safe.
 */
export default async function importCrossReferences({
  container,
  args,
}: ExecArgs) {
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
      "Usage: medusa exec ./src/scripts/migrate/import-cross-references.ts <file.csv> [execute]"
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
    rowNumber: number
    partSku: string
    refNumber: string
    refBrand: string | null
    refType: "OEM" | "AFTERMARKET" | "SUPERSEDED"
    notes: string | null
  }

  const rows: Row[] = []
  const errors: string[] = []

  parsed.data.forEach((raw, idx) => {
    const rowNumber = idx + 2
    const partSku = col(raw, "part number", "part #", "sku", "partnumber")
      .toUpperCase()
    const refNumber = col(
      raw,
      "ref number",
      "oem number",
      "cross reference",
      "interchange",
      "ref",
      "oem"
    )
    if (!partSku || !refNumber) {
      errors.push(`Row ${rowNumber}: missing part number or ref number`)
      return
    }
    const typeRaw = col(raw, "type", "ref type").toUpperCase()
    rows.push({
      rowNumber,
      partSku,
      refNumber,
      refBrand: col(raw, "brand", "ref brand", "manufacturer") || null,
      refType: ["OEM", "AFTERMARKET", "SUPERSEDED"].includes(typeRaw)
        ? (typeRaw as Row["refType"])
        : "OEM",
      notes: col(raw, "notes") || null,
    })
  })

  // Resolve SKUs to products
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
  logger.info(
    `Cross-reference import ${execute ? "EXECUTE" : "DRY RUN"}: ${filePath}`
  )
  logger.info(`Rows in file:        ${parsed.data.length}`)
  logger.info(`Valid rows:          ${validRows.length}`)
  logger.info(`Unknown SKUs:        ${unknownSkus.length}`)
  logger.info(`Errors:              ${errors.length}`)
  logger.info("==========================================")
  errors.slice(0, 20).forEach((e) => logger.error(`  ${e}`))

  if (!execute) {
    logger.info(`Dry run complete. Re-run with "execute" appended to apply.`)
    return
  }

  // Existing refs for dedupe
  const existing = await partsCatalog.listCrossReferences(
    { part_sku: skus },
    { select: ["part_sku", "ref_number_normalized"], take: 100000 }
  )
  const existingKeys = new Set(
    existing.map((r) => `${r.part_sku}::${r.ref_number_normalized}`)
  )

  let created = 0
  let skipped = 0
  for (const row of validRows) {
    const key = `${row.partSku}::${normalizePartNumber(row.refNumber)}`
    if (existingKeys.has(key)) {
      skipped++
      continue
    }
    existingKeys.add(key)

    const ref = await partsCatalog.addCrossReference({
      part_sku: row.partSku,
      ref_number: row.refNumber,
      ref_brand: row.refBrand,
      ref_type: row.refType,
      notes: row.notes,
    })
    await link.create({
      [Modules.PRODUCT]: { product_id: productBySku.get(row.partSku)! },
      [PARTS_CATALOG_MODULE]: { cross_reference_id: ref.id },
    })
    created++
  }

  const batchNumber = await warehouse.nextBatchNumber("CROSS_REFERENCES")
  await warehouse.createImportBatches({
    batch_number: batchNumber,
    batch_type: "CROSS_REFERENCES",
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
