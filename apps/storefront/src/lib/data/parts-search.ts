"use server"

import { sdk } from "@lib/config"

export interface DecodedVehicle {
  vin: string
  make: string | null
  model: string | null
  year: number | null
  engine_model: string | null
  engine_manufacturer: string | null
  gvwr_class: string | null
  error: string | null
}

export interface PartsSearchResult {
  product_ids: string[]
  matched_by: "vin" | "part_number" | null
  vehicle: DecodedVehicle | null
}

/**
 * Resolve a search term against part numbers, cross-references, and VINs.
 * Returns ranked product ids to show before plain text-search results.
 */
export async function searchParts(q: string): Promise<PartsSearchResult> {
  if (!q) {
    return { product_ids: [], matched_by: null, vehicle: null }
  }
  try {
    return await sdk.client.fetch<PartsSearchResult>(`/store/parts-search`, {
      method: "GET",
      query: { q },
      cache: "no-store",
    })
  } catch {
    return { product_ids: [], matched_by: null, vehicle: null }
  }
}

/** Decode a VIN for the My Trucks page. Throws with a friendly message. */
export async function decodeVinAction(vin: string): Promise<DecodedVehicle> {
  const { vehicle } = await sdk.client.fetch<{ vehicle: DecodedVehicle }>(
    `/store/vin/${encodeURIComponent(vin.trim().toUpperCase())}`,
    { method: "GET", cache: "no-store" }
  )
  return vehicle
}
