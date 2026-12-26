import { MedusaContainer } from "@medusajs/framework/types"
import { WAREHOUSE_MODULE } from "../modules/warehouse"
import WarehouseModuleService from "../modules/warehouse/service"

export const FREIGHT_OPTION_NAME = "Freight (we call with a quote)"
export const FREIGHT_TYPE_CODE = "freight"
export const GROUND_TYPE_CODE = "ground"

export type DeliveryKind = "freight" | "ground" | "pickup" | "other"

/** Classify a delivery option by its type code, falling back to its name. */
export function deliveryKind(option: {
  name?: string | null
  type_code?: string | null
}): DeliveryKind {
  const code = (option.type_code ?? "").toLowerCase()
  const name = option.name ?? ""
  if (code === FREIGHT_TYPE_CODE || /freight/i.test(name)) {
    return "freight"
  }
  if (code === "pickup" || /pick\s*-?up/i.test(name)) {
    return "pickup"
  }
  if (code === GROUND_TYPE_CODE || /ground|parcel|standard/i.test(name)) {
    return "ground"
  }
  return "other"
}

/**
 * The rule for oversized parts:
 *   - a cart with a freight-only part ships by freight or is picked up
 *   - a cart without one cannot use the freight option
 * Returns a customer-facing message when the choice is not allowed.
 */
export function deliveryRuleViolation(
  kind: DeliveryKind,
  freightSkus: string[]
): string | null {
  if (freightSkus.length && kind !== "freight" && kind !== "pickup") {
    return `${freightSkus.join(", ")} ${
      freightSkus.length === 1 ? "is an oversized part that ships" : "are oversized parts that ship"
    } by freight. Choose Freight or Local Pickup.`
  }
  if (!freightSkus.length && kind === "freight") {
    return "Freight is only for oversized parts. Choose Standard Ground or Local Pickup."
  }
  return null
}

/** SKUs from the list that are flagged freight-only in the warehouse. */
export async function freightOnlySkus(
  container: MedusaContainer,
  skus: (string | null | undefined)[]
): Promise<string[]> {
  const wanted = [...new Set(skus.filter(Boolean) as string[])]
  if (!wanted.length) {
    return []
  }
  const warehouse = container.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const profiles = await warehouse.listPartProfiles(
    { part_sku: wanted, freight_only: true },
    { select: ["part_sku"], take: wanted.length }
  )
  return profiles.map((p) => p.part_sku)
}
