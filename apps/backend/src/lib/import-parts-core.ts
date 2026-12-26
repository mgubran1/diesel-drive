import {
  ContainerRegistrationKeys,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils"
import { MedusaContainer } from "@medusajs/framework/types"
import {
  createInventoryLevelsWorkflow,
  createProductsWorkflow,
  updateInventoryLevelsWorkflow,
  updateProductsWorkflow,
  updateProductVariantsWorkflow,
} from "@medusajs/medusa/core-flows"
import {
  detectPartType,
  MAKE_CATEGORY_NAMES,
  mapRow,
  parseCurrency,
  parseIntSafe,
} from "../scripts/migrate/lib/csv-mapping"
import {
  deriveMakeFromPartNumber,
  normalizePartNumber,
  parsePartNumberFromDescription,
} from "../modules/parts-catalog/lib/normalize"
import { ensureWholesaleGroups } from "./wholesale"
import { WAREHOUSE_MODULE } from "../modules/warehouse"
import WarehouseModuleService from "../modules/warehouse/service"
import { PARTS_CATALOG_MODULE } from "../modules/parts-catalog"
import PartsCatalogModuleService from "../modules/parts-catalog/service"
import { roundCents } from "../modules/warehouse/lib/landed-cost"

async function ensureMpnCrossReference(
  partsCatalog: PartsCatalogModuleService,
  sku: string,
  mpn: string | null | undefined
) {
  const ref = mpn?.trim()
  if (!ref) {
    return
  }
  const normalized = normalizePartNumber(ref)
  if (!normalized) {
    return
  }
  const existing = await partsCatalog.listCrossReferences(
    { part_sku: sku, ref_number_normalized: normalized },
    { take: 1 }
  )
  if (existing.length) {
    return
  }
  await partsCatalog.addCrossReference({
    part_sku: sku,
    ref_number: ref,
    ref_type: "OEM",
    notes: "Manufacturer part number",
  })
}

/**
 * Shared parts-import engine used by the CLI migration script and the admin
 * "Import CSV" screen. Takes raw header-keyed rows (already parsed from CSV),
 * validates them, and - when execute is set - upserts products, prices
 * (retail + Dealer / Distributor group rules), part profiles, and Detroit
 * inventory levels, then writes an ImportBatch record for undo and returns a
 * reconciliation report.
 */

export interface ParsedPart {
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

export interface ImportReport {
  executed: boolean
  file_rows: number
  valid_parts: number
  errors: string[]
  warnings: string[]
  total_units: number
  total_cost_value: number
  batch_number: string | null
  created: number
  updated: number
  errored: number
  reconciliation: {
    parts_in_db: number
    units_in_db: number
    cost_value_in_db: number
    parts_match: boolean
    units_match: boolean
    cost_match: boolean
  } | null
}

const CATEGORY_MAKE_ALIASES: Record<string, string> = {
  VNL: "VOLVO",
  VNR: "VOLVO",
  VOLVO: "VOLVO",
  FR: "FREIGHTLINER",
  FREIGHTLINER: "FREIGHTLINER",
}

function makeFromCategoryOrPartNumber(
  category: string | undefined,
  partNumber: string
): string {
  const key = (category || "").toUpperCase().trim()
  if (key in MAKE_CATEGORY_NAMES) {
    return key
  }
  if (CATEGORY_MAKE_ALIASES[key]) {
    return CATEGORY_MAKE_ALIASES[key]
  }
  return deriveMakeFromPartNumber(partNumber)
}

export function parsePartsRows(rawRows: Record<string, unknown>[]): {
  parts: ParsedPart[]
  errors: string[]
  warnings: string[]
} {
  const parts: ParsedPart[] = []
  const errors: string[] = []
  const warnings: string[] = []
  const seenSkus = new Set<string>()

  rawRows.forEach((raw, idx) => {
    const rowNumber = idx + 2
    const row = mapRow(raw)

    let partNumber = (row.partNumber || "").toUpperCase().trim()
    let itemName = row.itemName || ""
    if (/\s/.test(partNumber)) {
      const cleaned = partNumber.replace(/\s+/g, "")
      warnings.push(
        `Row ${rowNumber}: removed spaces from part number ${cleaned}`
      )
      partNumber = cleaned
    }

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
      make: makeFromCategoryOrPartNumber(row.category, partNumber),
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

  return { parts, errors, warnings }
}

export async function importPartsRows(
  container: MedusaContainer,
  rawRows: Record<string, unknown>[],
  options: { execute: boolean; fileName?: string | null; importedBy?: string }
): Promise<ImportReport> {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const link = container.resolve(ContainerRegistrationKeys.LINK)
  const warehouse = container.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const partsCatalog = container.resolve<PartsCatalogModuleService>(
    PARTS_CATALOG_MODULE
  )

  const { parts, errors, warnings } = parsePartsRows(rawRows)
  const totalUnits = parts.reduce((s, p) => s + p.quantity, 0)
  const totalCostValue = roundCents(
    parts.reduce((s, p) => s + p.quantity * p.costPrice, 0)
  )

  const report: ImportReport = {
    executed: false,
    file_rows: rawRows.length,
    valid_parts: parts.length,
    errors,
    warnings,
    total_units: totalUnits,
    total_cost_value: totalCostValue,
    batch_number: null,
    created: 0,
    updated: 0,
    errored: 0,
    reconciliation: null,
  }

  if (!options.execute || errors.length) {
    return report
  }

  const { dealerGroupId, distributorGroupId } =
    await ensureWholesaleGroups(container)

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

  const { data: categories } = await query.graph({
    entity: "product_category",
    fields: ["id", "name"],
  })
  const categoryByName = new Map(categories.map((c) => [c.name, c.id]))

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
    const retail = p.retailPrice ?? p.basePrice ?? roundCents(p.costPrice * 1.3)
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
        await ensureMpnCrossReference(
          partsCatalog,
          part.partNumber,
          part.supplierPartNo
        )
        createdSkus.push(part.partNumber)
        if (part.quantity > 0) {
          quantityChanges.push({ sku: part.partNumber, delta: part.quantity })
        }
      }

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
    } catch (e) {
      errorCount += chunk.length
      errors.push(`Create chunk failed: ${(e as Error).message}`)
    }
  }

  for (const part of toUpdate) {
    const existing = existingBySku.get(part.partNumber)!
    try {
      await updateProductsWorkflow(container).run({
        input: {
          products: [
            {
              id: existing.productId,
              title: part.itemName,
              description: part.itemName,
            },
          ],
        },
      })
      await updateProductVariantsWorkflow(container).run({
        input: {
          product_variants: [
            { id: existing.variantId, prices: buildPrices(part) as never },
          ],
        },
      })

      if (existing.inventoryItemId) {
        const { data: levels } = await query.graph({
          entity: "inventory_level",
          fields: [
            "id",
            "stocked_quantity",
            "inventory_item_id",
            "location_id",
          ],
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

      await ensureMpnCrossReference(
        partsCatalog,
        part.partNumber,
        part.supplierPartNo
      )

      updatedSkus.push(part.partNumber)
    } catch (e) {
      errorCount++
      errors.push(`Update ${part.partNumber} failed: ${(e as Error).message}`)
    }
  }

  const batchNumber = await warehouse.nextBatchNumber("PARTS")
  await warehouse.createImportBatches({
    batch_number: batchNumber,
    batch_type: "PARTS",
    file_name: options.fileName ?? null,
    created_count: createdSkus.length,
    updated_count: updatedSkus.length,
    skipped_count: rawRows.length - parts.length,
    error_count: errorCount,
    status: errorCount > 0 ? "PARTIAL" : "COMPLETED",
    changes: {
      created_skus: createdSkus,
      updated_skus: updatedSkus,
      quantity_changes: quantityChanges,
    },
    error_messages: errors.length ? { messages: errors } : null,
    imported_by: options.importedBy ?? "migration-script",
  })

  // Reconciliation against the database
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

  report.executed = true
  report.batch_number = batchNumber
  report.created = createdSkus.length
  report.updated = updatedSkus.length
  report.errored = errorCount
  report.reconciliation = {
    parts_in_db: dbVariants.length,
    units_in_db: dbUnits,
    cost_value_in_db: dbCostValue,
    parts_match: dbVariants.length === parts.length,
    units_match: dbUnits === totalUnits,
    cost_match: Math.abs(dbCostValue - totalCostValue) < 0.01,
  }

  return report
}
