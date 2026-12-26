"use server"

import { sdk } from "@lib/config"
import { addToCart } from "@lib/data/cart"

export interface QuickOrderResult {
  error: string | null
  added: number
  missing: string[]
}

/**
 * Parse pasted "SKU, qty" lines, resolve them (including OEM cross
 * references) through /store/quick-order, and add everything to the cart.
 * Line formats accepted: "GS-V-079, 2" | "GS-V-079 2" | "GS-V-079" (qty 1).
 */
export async function quickOrderAdd(
  _state: QuickOrderResult,
  formData: FormData
): Promise<QuickOrderResult> {
  const countryCode = String(formData.get("country_code") ?? "us")
  const raw = String(formData.get("lines") ?? "")

  const items = raw
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^(.+?)[\s,;]+(\d+)$/)
      if (m) {
        return { sku: m[1].trim(), quantity: parseInt(m[2], 10) || 1 }
      }
      return { sku: line.replace(/[,;]+$/, "").trim(), quantity: 1 }
    })
    .filter((i) => i.sku)

  if (!items.length) {
    return { error: "Paste at least one part number.", added: 0, missing: [] }
  }

  try {
    const { resolved, missing } = await sdk.client.fetch<{
      resolved: { sku: string; variant_id: string; quantity: number }[]
      missing: string[]
    }>(`/store/quick-order`, {
      method: "POST",
      body: { items },
      cache: "no-store",
    })

    let added = 0
    for (const item of resolved) {
      await addToCart({
        variantId: item.variant_id,
        quantity: item.quantity,
        countryCode,
      })
      added += item.quantity
    }

    return {
      error:
        added === 0 && missing.length
          ? "None of those part numbers matched our catalog."
          : null,
      added,
      missing,
    }
  } catch (e) {
    return { error: (e as Error).message, added: 0, missing: [] }
  }
}
