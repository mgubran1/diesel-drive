/**
 * Part-number normalization shared by search and cross-reference matching.
 *
 * Buyers type numbers with dashes, dots, and spaces in any casing
 * ("1K0-407-271 e", "22480372", "gs-v-079"). We store a normalized copy of
 * every number (uppercase, alphanumerics only) and match on that, so
 * "GS-V-079" and "gsv 079" resolve to the same part.
 */
export function normalizePartNumber(input: string | null | undefined): string {
  if (!input) {
    return ""
  }

  return String(input)
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
}

/**
 * Derive the truck make from a Diesel Drive style part number.
 * Ported from the legacy warehouse system's deriveCategoryFromPartNumber
 * (lib/parts-inventory-types.ts): supports DD-/GS-prefixed numbers
 * (DD-FR-091A, GS-V-079) and bare category prefixes (V-079, FR-126).
 */
const MAKE_CODES: Record<string, string> = {
  FR: "FREIGHTLINER",
  V: "VOLVO",
  VNL: "VOLVO",
  VNR: "VOLVO",
  KW: "KENWORTH",
  PB: "PETERBILT",
  INT: "INTERNATIONAL",
  INTL: "INTERNATIONAL",
  MACK: "MACK",
  WEST: "WESTERN_STAR",
  WS: "WESTERN_STAR",
  HINO: "HINO",
  ISU: "ISUZU",
}

export function deriveMakeFromPartNumber(partNumber: string): string {
  if (!partNumber) {
    return "OTHER"
  }

  const upper = partNumber.toUpperCase()

  // Pattern 1: PREFIX-CATEGORY-NUMBER (GS-V-079, DD-FR-091A)
  const prefixMatch = upper.match(/^[A-Z]{2,4}-([A-Z]{1,4})-\d/)
  if (prefixMatch) {
    const code = prefixMatch[1]
    return MAKE_CODES[code] || code
  }

  // Pattern 2: CATEGORY-NUMBER (V-079, FR-126)
  const directMatch = upper.match(/^([A-Z]{1,4})-\d/)
  if (directMatch && MAKE_CODES[directMatch[1]]) {
    return MAKE_CODES[directMatch[1]]
  }

  // Pattern 3: keyword contained in the number
  for (const [code, make] of Object.entries(MAKE_CODES)) {
    if (upper.includes(`-${code}-`) || upper.startsWith(`${code}-`)) {
      return make
    }
  }

  return "OTHER"
}

/**
 * Extract a leading part number from a combined "number + description" string,
 * e.g. "GS-V-079 Aftermarket Replacement Central Bumper For 18+ Volvo VNL".
 * Ported from the legacy parsePartNumberFromDescription.
 */
const PART_NUMBER_PATTERNS = {
  GS_PATTERN:
    /^(GS-[A-Z]{1,2}-\d{2,3}(?:[A-Z])?(?:-\d)?(?:[A-Z])?(?:-[LR])?(?:-\d)?)/i,
  GENERIC_PATTERN: /^([A-Z]{2,4}-[A-Z]{1,3}-\d{2,4}[A-Z0-9\-]*)/i,
  FALLBACK_PATTERN: /^([A-Z0-9][A-Z0-9\-]{3,20}?)(?:\s|$)/i,
} as const

export function parsePartNumberFromDescription(
  combinedText: string
): { partNumber: string; description: string } | null {
  if (!combinedText || typeof combinedText !== "string") {
    return null
  }

  const text = combinedText.trim()

  let match = text.match(PART_NUMBER_PATTERNS.GS_PATTERN)
  if (match) {
    const partNumber = match[1].toUpperCase()
    const description = text.slice(match[0].length).trim()
    return { partNumber, description: description || partNumber }
  }

  match = text.match(PART_NUMBER_PATTERNS.GENERIC_PATTERN)
  if (match) {
    const partNumber = match[1].toUpperCase()
    const description = text.slice(match[0].length).trim()
    return { partNumber, description: description || partNumber }
  }

  match = text.match(PART_NUMBER_PATTERNS.FALLBACK_PATTERN)
  if (match && match[1].includes("-")) {
    const partNumber = match[1].toUpperCase()
    const description = text.slice(match[0].length).trim()
    return { partNumber, description: description || partNumber }
  }

  return null
}
