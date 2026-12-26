/**
 * CSV header mapping and value parsing for the migration importers.
 * Ported from the legacy PARTS_CSV_FIELD_MAPPING (lib/constants/parts-constants.ts)
 * so exports from the old warehouse system import without manual remapping.
 */

export const PARTS_CSV_FIELD_MAPPING: Record<string, string> = {
  // Part Number (required)
  "Part Number": "partNumber",
  PartNumber: "partNumber",
  "Part #": "partNumber",
  "Part#": "partNumber",
  SKU: "partNumber",
  "Item Number": "partNumber",
  "Item #": "partNumber",
  // Item Name (required)
  "Item Name": "itemName",
  ItemName: "itemName",
  Description: "itemName",
  "Part Name": "itemName",
  Name: "itemName",
  "Product Name": "itemName",
  // Quantity
  Qty: "quantity",
  Quantity: "quantity",
  QTY: "quantity",
  Stock: "quantity",
  "In Stock": "quantity",
  "On Hand": "quantity",
  // Cost
  "Cost Price": "costPrice",
  Cost: "costPrice",
  "Unit Cost": "costPrice",
  "Purchase Price": "costPrice",
  Rate: "costPrice",
  "FOB Price": "costPrice",
  "FOB  PRICE": "costPrice",
  "Unit Price": "costPrice",
  // Base / selling price
  Price: "basePrice",
  "Base Price": "basePrice",
  "Selling Price": "basePrice",
  "Sale Price": "basePrice",
  // Dealer
  "DD $": "dealerPrice",
  "DD Price": "dealerPrice",
  DD: "dealerPrice",
  "Dealer $": "dealerPrice",
  "Dealer Price": "dealerPrice",
  Dealer: "dealerPrice",
  // Distribution
  "Distrubtion $": "distPrice",
  "Distribution $": "distPrice",
  "Distribution Price": "distPrice",
  "Dist Price": "distPrice",
  Wholesale: "distPrice",
  "Wholesale Price": "distPrice",
  // Retail
  "Retail $": "retailPrice",
  "Retail Price": "retailPrice",
  Retail: "retailPrice",
  MSRP: "retailPrice",
  // Category / type
  Type: "partType",
  Category: "category",
  "Product Type": "partType",
  // Supplier / MPN
  "Supplier Part No": "supplierPartNo",
  "Vendor Part #": "supplierPartNo",
  "MFG Part #": "supplierPartNo",
  "OEM Number": "supplierPartNo",
  "REF NO.": "supplierPartNo",
  Reference: "supplierPartNo",
  MPN: "supplierPartNo",
  "Manufacturer Part": "supplierPartNo",
  "Mfr Part No": "supplierPartNo",
  // Brand
  Brand: "brand",
  Make: "brand",
  Manufacturer: "brand",
  Mfr: "brand",
  // Location
  Location: "location",
  Bin: "location",
  Warehouse: "location",
  // Stock thresholds
  "Min Stock": "minStockLevel",
  "Min Stock Level": "minStockLevel",
  "Reorder Point": "reorderPoint",
  // Weight
  Weight: "weightLbs",
  "Weight (lbs)": "weightLbs",
  // Notes
  Notes: "notes",
  Remarks: "notes",
  Comment: "notes",
  Remark: "notes",
}

/**
 * Parse "$ 84.00", "$1,525.00", "(100.00)" into a number.
 * Ported from the legacy parseCurrency.
 */
export function parseCurrency(
  value: string | number | null | undefined
): number {
  if (value === null || value === undefined) {
    return 0
  }
  if (typeof value === "number") {
    return value
  }

  const cleaned = String(value)
    .replace(/[$,\s]/g, "")
    .replace(/^\((.+)\)$/, "-$1")
    .trim()

  const num = parseFloat(cleaned)
  return isNaN(num) ? 0 : num
}

export function parseIntSafe(
  value: string | number | null | undefined
): number {
  if (value === null || value === undefined || value === "") {
    return 0
  }
  const num = parseInt(String(value).replace(/[,\s]/g, ""), 10)
  return isNaN(num) ? 0 : num
}

/**
 * Map raw CSV rows (header: value) onto system fields using the mapping
 * table. Unknown headers are ignored; the first matching header per field
 * wins.
 */
export function mapRow(raw: Record<string, unknown>): Record<string, string> {
  const out: Record<string, string> = {}
  for (const [header, value] of Object.entries(raw)) {
    const field = PARTS_CSV_FIELD_MAPPING[header.trim()]
    if (!field || out[field] !== undefined) {
      continue
    }
    if (value === null || value === undefined) {
      continue
    }
    const str = String(value).trim()
    if (str) {
      out[field] = str
    }
  }
  return out
}

/** Detect the part-type category from the item name. */
const PART_TYPE_KEYWORDS: [RegExp, string][] = [
  [/deer\s*guard|moose|grill(e)?\s*guard/i, "Deer Guards"],
  [/bumper/i, "Bumpers"],
  [/hood/i, "Hoods"],
  [/fender/i, "Fenders"],
  [/grill(e)?/i, "Grilles"],
  [/head\s*(light|lamp)/i, "Headlights"],
  [/mirror/i, "Mirrors"],
  [/filter|cartridge|separator/i, "Filters"],
  [/sensor|nox/i, "Sensors"],
  [/air\s*line|air\s*dryer/i, "Air Lines"],
]

export function detectPartType(itemName: string): string | null {
  for (const [pattern, category] of PART_TYPE_KEYWORDS) {
    if (pattern.test(itemName)) {
      return category
    }
  }
  return null
}

/** Map a derived make code (FREIGHTLINER) to the seeded category name. */
export const MAKE_CATEGORY_NAMES: Record<string, string> = {
  FREIGHTLINER: "Freightliner",
  VOLVO: "Volvo",
  KENWORTH: "Kenworth",
  PETERBILT: "Peterbilt",
  INTERNATIONAL: "International",
  MACK: "Mack",
}
