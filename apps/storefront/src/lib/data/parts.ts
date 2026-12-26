"use server"

import { sdk } from "@lib/config"

export interface PartCrossReference {
  ref_number: string
  ref_brand: string | null
  ref_type: "OEM" | "AFTERMARKET" | "SUPERSEDED"
}

export interface PartFitment {
  make: string
  model: string
  year_start: number | null
  year_end: number | null
  engine: string | null
  notes: string | null
}

export interface PartDetails {
  sku: string
  mpn: string | null
  brand: string | null
  make: string | null
  freight_only: boolean
  weight_lbs: number | null
  cross_references: PartCrossReference[]
  fitments: PartFitment[]
}

/**
 * Fetch part details (cross-references, fitment, freight flag) for a SKU
 * from the custom /store/parts/:sku endpoint. Returns null when the part has
 * no extra data or the request fails, so the product page degrades cleanly.
 */
export async function getPartDetails(sku: string): Promise<PartDetails | null> {
  if (!sku) {
    return null
  }
  try {
    const { part } = await sdk.client.fetch<{ part: PartDetails }>(
      `/store/parts/${encodeURIComponent(sku)}`,
      { method: "GET", next: { revalidate: 60 }, cache: "force-cache" }
    )
    return part
  } catch {
    return null
  }
}
