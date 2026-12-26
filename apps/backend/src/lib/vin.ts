/**
 * VIN decoding through the free NHTSA vPIC API, with an in-memory cache.
 * vPIC covers Class 8 trucks (Freightliner 1FU/1FV/3AK/3AL, Volvo 4V4/4V5,
 * Kenworth, Peterbilt, International, Mack) and needs no API key.
 *
 * The VIN identifies the truck; matching to parts happens against our own
 * fitment data (make / model / year).
 */

export interface DecodedVin {
  vin: string
  make: string | null
  model: string | null
  year: number | null
  engine_model: string | null
  engine_manufacturer: string | null
  gvwr_class: string | null
  error: string | null
}

const VIN_PATTERN = /^[A-HJ-NPR-Z0-9]{17}$/

export function isValidVin(input: string): boolean {
  return VIN_PATTERN.test(input.toUpperCase().trim())
}

/** Normalize vPIC makes to our category makes. */
const MAKE_ALIASES: Record<string, string> = {
  FREIGHTLINER: "FREIGHTLINER",
  VOLVO: "VOLVO",
  "VOLVO TRUCK": "VOLVO",
  KENWORTH: "KENWORTH",
  PETERBILT: "PETERBILT",
  INTERNATIONAL: "INTERNATIONAL",
  IC: "INTERNATIONAL",
  NAVISTAR: "INTERNATIONAL",
  MACK: "MACK",
  "WESTERN STAR": "WESTERN_STAR",
}

export function normalizeMake(vpicMake: string | null): string | null {
  if (!vpicMake) {
    return null
  }
  const upper = vpicMake.toUpperCase().trim()
  for (const [alias, make] of Object.entries(MAKE_ALIASES)) {
    if (upper.includes(alias)) {
      return make
    }
  }
  return upper
}

const cache = new Map<string, { value: DecodedVin; at: number }>()
const CACHE_TTL_MS = 24 * 60 * 60 * 1000
const CACHE_MAX = 5000

export async function decodeVin(vinInput: string): Promise<DecodedVin> {
  const vin = vinInput.toUpperCase().trim()

  const cached = cache.get(vin)
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
    return cached.value
  }

  const url = `https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/${encodeURIComponent(vin)}?format=json`
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 8000)

  let decoded: DecodedVin
  try {
    const res = await fetch(url, { signal: controller.signal })
    if (!res.ok) {
      throw new Error(`vPIC responded ${res.status}`)
    }
    const body = (await res.json()) as {
      Results?: Record<string, string | null>[]
    }
    const r = body.Results?.[0] ?? {}
    const year = parseInt(r.ModelYear || "", 10)
    decoded = {
      vin,
      make: normalizeMake(r.Make ?? null),
      model: r.Model?.trim() || null,
      year: isNaN(year) ? null : year,
      engine_model: r.EngineModel?.trim() || null,
      engine_manufacturer: r.EngineManufacturer?.trim() || null,
      gvwr_class: r.GVWR?.trim() || null,
      error:
        r.ErrorCode && r.ErrorCode !== "0"
          ? r.ErrorText?.split(";")[0]?.trim() || null
          : null,
    }
  } catch (e) {
    decoded = {
      vin,
      make: null,
      model: null,
      year: null,
      engine_model: null,
      engine_manufacturer: null,
      gvwr_class: null,
      error: `VIN service unavailable: ${(e as Error).message}`,
    }
  } finally {
    clearTimeout(timeout)
  }

  // Don't cache availability errors
  if (!decoded.error?.startsWith("VIN service unavailable")) {
    if (cache.size >= CACHE_MAX) {
      const firstKey = cache.keys().next().value
      if (firstKey) {
        cache.delete(firstKey)
      }
    }
    cache.set(vin, { value: decoded, at: Date.now() })
  }

  return decoded
}
