import { model } from "@medusajs/framework/utils"

/**
 * A cross-reference (interchange) number for a part.
 *
 * Each row says "our part <part_sku> replaces / matches <ref_number>".
 * ref_number_normalized holds the uppercase, alphanumeric-only copy used
 * for matching, so searches ignore dashes, dots, and spaces.
 */
const CrossReference = model
  .define("cross_reference", {
    id: model.id({ prefix: "xref" }).primaryKey(),
    part_sku: model.text().searchable(),
    ref_number: model.text().searchable(),
    ref_number_normalized: model.text(),
    ref_brand: model.text().nullable(),
    ref_type: model
      .enum(["OEM", "AFTERMARKET", "SUPERSEDED"])
      .default("OEM"),
    notes: model.text().nullable(),
  })
  .indexes([
    { on: ["ref_number_normalized"] },
    { on: ["part_sku"] },
  ])

export default CrossReference
