/**
 * Landed-cost allocation, ported from the legacy warehouse system
 * (lib/import-shipment-types.ts and lib/parts-inventory/landed-cost.ts).
 *
 * A shipment's fees (customs, freight, brokerage...) are spread across its
 * items by VALUE (share of FOB value), QUANTITY (share of units), or WEIGHT
 * (share of total weight). unit landed cost = unit FOB + allocated fees/unit.
 */

export type AllocationMethod = "VALUE" | "QUANTITY" | "WEIGHT"

export interface AllocationInput {
  fobValue: number
  quantity: number
  weight: number | null
}

export interface AllocationResult {
  allocatedFees: number
  percentage: number
}

export function roundCents(value: number): number {
  return Math.round(value * 100) / 100
}

export function allocateByValue(
  items: { fobValue: number }[],
  totalFees: number
): AllocationResult[] {
  const totalFOB = items.reduce((sum, item) => sum + item.fobValue, 0)

  if (totalFOB === 0) {
    // Equal distribution if no value (legacy behavior)
    const equalShare = totalFees / (items.length || 1)
    return items.map(() => ({
      allocatedFees: equalShare,
      percentage: 100 / (items.length || 1),
    }))
  }

  return items.map((item) => ({
    allocatedFees: (item.fobValue / totalFOB) * totalFees,
    percentage: (item.fobValue / totalFOB) * 100,
  }))
}

export function allocateByQuantity(
  items: { quantity: number }[],
  totalFees: number
): AllocationResult[] {
  const totalQty = items.reduce((sum, item) => sum + item.quantity, 0)

  if (totalQty === 0) {
    return items.map(() => ({ allocatedFees: 0, percentage: 0 }))
  }

  return items.map((item) => ({
    allocatedFees: (item.quantity / totalQty) * totalFees,
    percentage: (item.quantity / totalQty) * 100,
  }))
}

export function allocateByWeight(
  items: { weight: number | null }[],
  totalFees: number
): AllocationResult[] {
  const totalWeight = items.reduce((sum, item) => sum + (item.weight || 0), 0)

  if (totalWeight === 0) {
    // Fall back to equal distribution (legacy behavior)
    const equalShare = totalFees / (items.length || 1)
    return items.map(() => ({
      allocatedFees: equalShare,
      percentage: 100 / (items.length || 1),
    }))
  }

  return items.map((item) => ({
    allocatedFees: ((item.weight || 0) / totalWeight) * totalFees,
    percentage: ((item.weight || 0) / totalWeight) * 100,
  }))
}

export function allocate(
  method: AllocationMethod,
  items: AllocationInput[],
  totalFees: number
): AllocationResult[] {
  switch (method) {
    case "QUANTITY":
      return allocateByQuantity(items, totalFees)
    case "WEIGHT":
      return allocateByWeight(
        items.map((i) => ({ weight: i.weight })),
        totalFees
      )
    case "VALUE":
    default:
      return allocateByValue(items, totalFees)
  }
}

/**
 * Weighted-average landed cost for a part across shipment lines.
 * Weight = receivedQty when > 0, else orderedQty; lines with
 * unitLandedCost <= 0 are ignored. Returns null when nothing qualifies.
 * Ported from computeEffectiveLandedCostForPart.
 */
export function weightedAverageLandedCost(
  lines: { unitLandedCost: number; receivedQty: number; orderedQty: number }[]
): number | null {
  let weightedSum = 0
  let totalQty = 0

  for (const row of lines) {
    if (row.unitLandedCost <= 0) {
      continue
    }
    const qty = row.receivedQty > 0 ? row.receivedQty : row.orderedQty
    if (qty <= 0) {
      continue
    }
    weightedSum += row.unitLandedCost * qty
    totalQty += qty
  }

  if (totalQty <= 0) {
    return null
  }
  return roundCents(weightedSum / totalQty)
}
