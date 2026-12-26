import * as fs from "fs"
import * as path from "path"
import Papa from "papaparse"
import { ExecArgs } from "@medusajs/framework/types"
import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils"
import {
  createInventoryLevelsWorkflow,
  createProductsWorkflow,
  updateInventoryLevelsWorkflow,
  updateProductVariantsWorkflow,
} from "@medusajs/medusa/core-flows"
import {
  detectPartType,
  MAKE_CATEGORY_NAMES,
  mapRow,
  parseCurrency,
  parseIntSafe,
} from "./lib/csv-mapping"
import {
  deriveMakeFromPartNumber,
  parsePartNumberFromDescription,
} from "../../modules/parts-catalog/lib/normalize"
import { ensureWholesaleGroups } from "../../lib/wholesale"
import { WAREHOUSE_MODULE } from "../../modules/warehouse"
import WarehouseModuleService from "../../modules/warehouse/service"
import { roundCents } from "../../modules/warehouse/lib/landed-cost"

/**
 * Parts CSV importer with dry-run and reconciliation report.
 *
 * Usage:
 *   pnpm exec medusa exec ./src/scripts/migrate/import-parts.ts <file.csv>            # dry run
 *   pnpm exec medusa exec ./src/scripts/migrate/import-parts.ts <file.csv> execute  # apply
 *
 * Accepts exports from the legacy warehouse system (headers mapped via
 * PARTS_CSV_FIELD_MAPPING). Each row becomes:
 *   - a Product + single Variant (SKU = part number) with USD retail price
 *     plus Dealer / Distributor prices as customer-group price rules
 *   - a PartProfile (cost, bin, thresholds) linked to the product
 *   - an inventory level at the Detroit warehouse
 * Re-running with --execute updates quantity, prices, and profile in place.
 */

interface ParsedPart {
  rowNumber: number
  partNumber: string
  itemName: string
  quantity: number
  costPrice: number
  basePrice: number | null
  dealerPrice: number | null
  distPrice: number | null
  retailPrice: number | null
  make: string
  partType: string | null
  brand: string | null
  supplierPartNo: string | null
  location: string | null
  minStockLevel: number
  reorderPoint: number
  weightLbs: number | null
  notes: string | null
  freightOnly: boolean
}

export default async function importParts({ container, args }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const warehouse = container.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)

  const fileArg = (args || []).find((a) => !a.startsWith("--") && a.toLowerCase() !== "execute")
  const execute = (args || []).some((a) => a === "--execute" || a.toLowerCase() === "execute")

  if (!fileArg) {
    logger.error(
      "Usage: medusa exec ./src/scripts/migrate/import-parts.ts <file.csv> [execute]"
    )
    return
  }

  const filePath = path.resolve(fileArg)
  if (!fs.existsSync(filePath)) {
    logger.error(`File not found: ${filePath}`)
    return
  }

  const csvText = fs.readFileSync(filePath, "utf8")
  const parsed = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  })

  // ---- Parse + validate ----------------------------------------------------
  const parts: ParsedPart[] = []
  const errors: string[] = []
  const warnings: string[] = []
  const seenSkus = new Set<string>()

  parsed.data.forEach((raw, idx) => {
    const rowNumber = idx + 2 // header is row 1
    const row = mapRow(raw)

    let partNumber = (row.partNumber || "").toUpperCase().trim()
    let itemName = row.itemName || ""

    // Combined "GS-V-079 Aftermarket bumper..." description support
    if (!partNumber && itemName) {
      const split = parsePartNumberFromDescription(itemName)
      if (split) {
        partNumber = split.partNumber
        itemName = split.description
        warnings.push(
          `Row ${rowNumber}: part number ${partNumber} parsed out of description`
        )
      }
    }

    if (!partNumber) {
      errors.push(`Row ${rowNumber}: missing part number`)
      return
    }
    if (!/^[A-Za-z0-9\-_]+$/.test(partNumber)) {
      errors.push(
        `Row ${rowNumber}: part number "${partNumber}" has invalid characters`
      )
      return
    }
    if (!itemName) {
      errors.push(`Row ${rowNumber} (${partNumber}): missing item name`)
      return
    }
    if (seenSkus.has(partNumber)) {
      warnings.push(`Row ${rowNumber}: duplicate SKU ${partNumber}, skipped`)
      return
    }
    seenSkus.add(partNumber)

    const quantity = parseIntSafe(row.quantity)
    const costPrice = roundCents(parseCurrency(row.costPrice))
    if (quantity < 0 || costPrice < 0) {
      errors.push(`Row ${rowNumber} (${partNumber}): negative quantity or cost`)
      return
    }

    const basePrice = row.basePrice
      ? roundCents(parseCurrency(row.basePrice))
      : null
    const retailPrice = row.retailPrice
      ? roundCents(parseCurrency(row.retailPrice))
      : null

    if (!retailPrice && !basePrice) {
      warnings.push(
        `Row ${rowNumber} (${partNumber}): no retail or base price, will use cost * 1.3`
      )
    }

    parts.push({
      rowNumber,
      partNumber,
      itemName,
      quantity,
      costPrice,
      basePrice,
      dealerPrice: row.dealerPrice
        ? roundCents(parseCurrency(row.dealerPrice))
        : null,
      distPrice: row.distPrice
        ? roundCents(parseCurrency(row.distPrice))
        : null,
      retailPrice,
      make:
        (row.category || "").toUpperCase() in MAKE_CATEGORY_NAMES
          ? (row.category || "").toUpperCase()
          : deriveMakeFromPartNumber(partNumber),
      partType: row.partType || detectPartType(itemName),
      brand: row.brand || null,
      supplierPartNo: row.supplierPartNo || null,
      location: row.location || null,
      minStockLevel: parseIntSafe(row.minStockLevel),
      reorderPoint: row.reorderPoint ? parseIntSafe(row.reorderPoint) : 5,
      weightLbs: row.weightLbs ? parseCurrency(row.weightLbs) : null,
      notes: row.notes || null,
      freightOnly:
        /freight/i.test(row.notes || "") ||
        (row.weightLbs ? parseCurrency(row.weightLbs) >= 70 : false),
    })
  })

  // ---- Reconciliation report (from file) -----------------------------------
  const totalUnits = parts.reduce((s, p) => s + p.quantity, 0)
  const totalCostValue = roundCents(
    parts.reduce((s, p) => s + p.quantity * p.costPrice, 0)
  )

  logger.info("==========================================")
  logger.info(`Parts import ${execute ? "EXECUTE" : "DRY RUN"}: ${filePath}`)
  logger.info(`Rows in file:        ${parsed.data.length}`)
  logger.info(`Valid parts:         ${parts.length}`)
  logger.info(`Errors:              ${errors.length}`)
  logger.info(`Warnings:            ${warnings.length}`)
  logger.info(`Total units:         ${totalUnits}`)
  logger.info(`Total cost value:    $${totalCostValue.toFixed(2)}`)
  logger.info("==========================================")
  errors.slice(0, 20).forEach((e) => logger.error(`  ${e}`))
  warnings.slice(0, 20).forEach((w) => logger.warn(`  ${w}`))

  if (!execute) {
    logger.info(`Dry run complete. Re-run with "execute" appended to apply.`)
    return
  }
  if (errors.length) {
    logger.error("Fix the errors above before importing with execute.")
    return
  }

  // ---- Execute --------------------------------------------------------------
  const { dealerGroupId, distributorGroupId } = await ensureWholesaleGroups(
    container
  )

  // Stock location, sales channel, shipping profile
  const { data: locations } = await query.graph({
    entity: "stock_location",
    fields: ["id", "name"],
  })
  const detroit =
    locations.find((l) => l.name === "Detroit Warehouse") ?? locations[0]

  const { data: channels } = await query.graph({
    entity: "sales_channel",
    fields: ["id", "name"],
  })
  const channel = channels.find((c) => c.name === "Webstore") ?? channels[0]

  const { data: shippingProfiles } = await query.graph({
    entity: "shipping_profile",
    fields: ["id"],
  })
  const shippingProfile = shippingProfiles[0]

  // Categories by name
  const { data: categories } = await query.graph({
    entity: "product_category",
    fields: ["id", "name"],
  })
  const categoryByName = new Map(categories.map((c) => [c.name, c.id]))

  // Existing variants by SKU
  const { data: existingProducts } = await query.graph({
    entity: "product",
    fields: [
      "id",
      "variants.id",
      "variants.sku",
      "variants.inventory_items.inventory_item_id",
    ],
  })
  const existingBySku = new Map<
    string,
    { productId: string; variantId: string; inventoryItemId?: string }
  >()
  for (const p of existingProducts) {
    for (const v of p.variants ?? []) {
      if (v?.sku) {
        existingBySku.set(v.sku, {
          productId: p.id,
          variantId: v.id,
          inventoryItemId: v.inventory_items?.[0]?.inventory_item_id,
        })
      }
    }
  }

  const buildPrices = (p: ParsedPart) => {
    const retail =
      p.retailPrice ?? p.basePrice ?? roundCents(p.costPrice * 1.3)
    const prices: Record<string, unknown>[] = [
      { amount: retail, currency_code: "usd" },
    ]
    if (p.dealerPrice) {
      prices.push({
        amount: p.dealerPrice,
        currency_code: "usd",
        rules: { "customer.groups.id": dealerGroupId },
      })
    }
    if (p.distPrice) {
      prices.push({
        amount: p.distPrice,
        currency_code: "usd",
        rules: { "customer.groups.id": distributorGroupId },
      })
    }
    return prices
  }

  const buildCategoryIds = (p: ParsedPart) => {
    const ids: string[] = []
    const makeName = MAKE_CATEGORY_NAMES[p.make]
    if (makeName && categoryByName.has(makeName)) {
      ids.push(categoryByName.get(makeName)!)
    }
    if (p.partType && categoryByName.has(p.partType)) {
      ids.push(categoryByName.get(p.partType)!)
    }
    return ids
  }

  const createdSkus: string[] = []
  const updatedSkus: string[] = []
  const quantityChanges: { sku: string; delta: number }[] = []
  let errorCount = 0

  const toCreate = parts.filter((p) => !existingBySku.has(p.partNumber))
  const toUpdate = parts.filter((p) => existingBySku.has(p.partNumber))

  // --- Create new products in chunks ---
  const CHUNK = 50
  for (let i = 0; i < toCreate.length; i += CHUNK) {
    const chunk = toCreate.slice(i, i + CHUNK)
    try {
      const { result: created } = await createProductsWorkflow(container).run({
        input: {
          products: chunk.map((p) => ({
            title: p.itemName,
            handle: p.partNumber.toLowerCase(),
            description: p.itemName,
            status: ProductStatus.PUBLISHED,
            shipping_profile_id: shippingProfile.id,
            category_ids: buildCategoryIds(p),
            weight: p.weightLbs ? Math.round(p.weightLbs * 453.592) : undefined,
            options: [{ title: "Default", values: ["Default"] }],
            variants: [
              {
                title: "Default",
                sku: p.partNumber,
                options: { Default: "Default" },
                prices: buildPrices(p) as never,
              },
            ],
            sales_channels: [{ id: channel.id }],
          })),
        },
      })

      // Part profiles + links + inventory levels
      for (const product of created) {
        const part = chunk.find(
          (p) => p.partNumber.toLowerCase() === product.handle
        )!
        const profile = await warehouse.createPartProfiles({
          part_sku: part.partNumber,
          cost_price: part.costPrice,
          bin_location: part.location,
          min_stock_level: part.minStockLevel,
          reorder_point: part.reorderPoint,
          supplier_part_no: part.supplierPartNo,
          brand: part.brand,
          make: part.make,
          weight_lbs: part.weightLbs,
          freight_only: part.freightOnly,
          notes: part.notes,
        })
        await link.create({
          [Modules.PRODUCT]: { product_id: product.id },
          [WAREHOUSE_MODULE]: { part_profile_id: profile.id },
        })
        createdSkus.push(part.partNumber)
        if (part.quantity > 0) {
          quantityChanges.push({ sku: part.partNumber, delta: part.quantity })
        }
      }

      // Inventory levels for the new variants
      const { data: newVariants } = await query.graph({
        entity: "product_variant",
        fields: ["sku", "inventory_items.inventory_item_id"],
        filters: { sku: chunk.map((p) => p.partNumber) },
      })
      const levels = newVariants
        .filter((v) => v.inventory_items?.[0]?.inventory_item_id)
        .map((v) => ({
          location_id: detroit.id,
          inventory_item_id: v.inventory_items![0]!.inventory_item_id,
          stocked_quantity:
            chunk.find((p) => p.partNumber === v.sku)?.quantity ?? 0,
        }))
      if (levels.length) {
        await createInventoryLevelsWorkflow(container).run({
          input: { inventory_levels: levels },
        })
      }

      logger.info(
        `Created ${Math.min(i + CHUNK, toCreate.length)}/${toCreate.length} new parts...`
      )
    } catch (e) {
      errorCount += chunk.length
      logger.error(`Create chunk failed: ${(e as Error).message}`)
    }
  }

  // --- Update existing products ---
  for (const part of toUpdate) {
    const existing = existingBySku.get(part.partNumber)!
    try {
      // Prices (full replace keeps re-imports idempotent)
      await updateProductVariantsWorkflow(container).run({
        input: {
          product_variants: [
            {
              id: existing.variantId,
              prices: buildPrices(part) as never,
            },
          ],
        },
      })

      // Inventory level
      if (existing.inventoryItemId) {
        const { data: levels } = await query.graph({
          entity: "inventory_level",
          fields: ["id", "stocked_quantity", "inventory_item_id", "location_id"],
          filters: {
            inventory_item_id: existing.inventoryItemId,
            location_id: detroit.id,
          },
        })
        const current = levels[0]
        if (current) {
          const delta = part.quantity - (current.stocked_quantity ?? 0)
          if (delta !== 0) {
            await updateInventoryLevelsWorkflow(container).run({
              input: {
                updates: [
                  {
                    inventory_item_id: existing.inventoryItemId,
                    location_id: detroit.id,
                    stocked_quantity: part.quantity,
                  },
                ],
              },
            })
            quantityChanges.push({ sku: part.partNumber, delta })
          }
        } else {
          await createInventoryLevelsWorkflow(container).run({
            input: {
              inventory_levels: [
                {
                  location_id: detroit.id,
                  inventory_item_id: existing.inventoryItemId,
                  stocked_quantity: part.quantity,
                },
              ],
            },
          })
          quantityChanges.push({ sku: part.partNumber, delta: part.quantity })
        }
      }

      // Part profile upsert
      const profiles = await warehouse.listPartProfiles(
        { part_sku: part.partNumber },
        { take: 1 }
      )
      if (profiles.length) {
        await warehouse.updatePartProfiles({
          id: profiles[0].id,
          cost_price: part.costPrice,
          bin_location: part.location ?? profiles[0].bin_location,
          min_stock_level: part.minStockLevel,
          reorder_point: part.reorderPoint,
          supplier_part_no: part.supplierPartNo ?? profiles[0].supplier_part_no,
          brand: part.brand ?? profiles[0].brand,
          make: part.make,
          weight_lbs: part.weightLbs ?? profiles[0].weight_lbs,
          freight_only: part.freightOnly || profiles[0].freight_only,
        })
      } else {
        const profile = await warehouse.createPartProfiles({
          part_sku: part.partNumber,
          cost_price: part.costPrice,
          bin_location: part.location,
          min_stock_level: part.minStockLevel,
          reorder_point: part.reorderPoint,
          supplier_part_no: part.supplierPartNo,
          brand: part.brand,
          make: part.make,
          weight_lbs: part.weightLbs,
          freight_only: part.freightOnly,
          notes: part.notes,
        })
        await link.create({
          [Modules.PRODUCT]: { product_id: existing.productId },
          [WAREHOUSE_MODULE]: { part_profile_id: profile.id },
        })
      }

      updatedSkus.push(part.partNumber)
    } catch (e) {
      errorCount++
      logger.error(`Update ${part.partNumber} failed: ${(e as Error).message}`)
    }
  }

  // --- Batch record ---
  const batchNumber = await warehouse.nextBatchNumber("PARTS")
  await warehouse.createImportBatches({
    batch_number: batchNumber,
    batch_type: "PARTS",
    file_name: path.basename(filePath),
    created_count: createdSkus.length,
    updated_count: updatedSkus.length,
    skipped_count: parsed.data.length - parts.length,
    error_count: errorCount,
    status: errorCount > 0 ? "PARTIAL" : "COMPLETED",
    changes: {
      created_skus: createdSkus,
      updated_skus: updatedSkus,
      quantity_changes: quantityChanges,
    },
    error_messages: errors.length ? errors : null,
    imported_by: "migration-script",
  })

  // --- Post-import reconciliation against the database ---
  const { data: dbVariants } = await query.graph({
    entity: "product_variant",
    fields: ["sku", "inventory_items.inventory_item_id"],
    filters: { sku: parts.map((p) => p.partNumber) },
  })
  const inventoryItemIds = dbVariants
    .map((v) => v.inventory_items?.[0]?.inventory_item_id)
    .filter(Boolean) as string[]
  const { data: dbLevels } = await query.graph({
    entity: "inventory_level",
    fields: ["inventory_item_id", "stocked_quantity"],
    filters: { inventory_item_id: inventoryItemIds, location_id: detroit.id },
  })
  const dbUnits = dbLevels.reduce(
    (s, l) => s + Number(l.stocked_quantity ?? 0),
    0
  )

  const profiles = await warehouse.listPartProfiles(
    { part_sku: parts.map((p) => p.partNumber) },
    { select: ["part_sku", "cost_price"], take: 100000 }
  )
  const skuCost = new Map(profiles.map((p) => [p.part_sku, p.cost_price || 0]))
  const levelBySku = new Map<string, number>()
  for (const v of dbVariants) {
    const itemId = v.inventory_items?.[0]?.inventory_item_id
    const level = dbLevels.find((l) => l.inventory_item_id === itemId)
    levelBySku.set(v.sku!, Number(level?.stocked_quantity ?? 0))
  }
  const dbCostValue = roundCents(
    [...levelBySku.entries()].reduce(
      (s, [sku, qty]) => s + qty * (skuCost.get(sku) ?? 0),
      0
    )
  )

  logger.info("========== RECONCILIATION ==========")
  logger.info(`Batch:                ${batchNumber}`)
  logger.info(`Created:              ${createdSkus.length}`)
  logger.info(`Updated:              ${updatedSkus.length}`)
  logger.info(`Errored:              ${errorCount}`)
  logger.info(
    `Parts in DB:          ${dbVariants.length} (file: ${parts.length}) ${dbVariants.length === parts.length ? "MATCH" : "MISMATCH"}`
  )
  logger.info(
    `Units in DB:          ${dbUnits} (file: ${totalUnits}) ${dbUnits === totalUnits ? "MATCH" : "MISMATCH"}`
  )
  logger.info(
    `Cost value in DB:     $${dbCostValue.toFixed(2)} (file: $${totalCostValue.toFixed(2)}) ${Math.abs(dbCostValue - totalCostValue) < 0.01 ? "MATCH" : "MISMATCH"}`
  )
  logger.info("====================================")
}
