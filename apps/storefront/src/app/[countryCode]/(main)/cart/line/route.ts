import { sdk } from "@lib/config"
import { getCartId } from "@lib/data/cookies"
import { getRegion } from "@lib/data/regions"
import { activateCart, MAX_LINE_ITEM_QUANTITY } from "@lib/util/server-cart"
import { NextRequest, NextResponse } from "next/server"

const errorMessage = (error: unknown) =>
  error instanceof Error ? error.message : "Could not add item to cart"

const addLineItem = async (
  cartId: string | undefined,
  regionId: string,
  variantId: string,
  quantity: number
) => {
  const id =
    cartId ?? (await sdk.store.cart.create({ region_id: regionId })).cart.id
  await sdk.store.cart.createLineItem(id, { variant_id: variantId, quantity })
  return id
}

/**
 * Add to cart without refreshing the product page.
 * The no-JavaScript form still posts to /cart/add.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ countryCode: string }> }
) {
  const { countryCode } = await params
  const region = await getRegion(countryCode)
  if (!region) {
    return NextResponse.json({ message: "Unknown country code" }, { status: 404 })
  }

  const body = (await request.json().catch(() => null)) as {
    variant_id?: string
    quantity?: number
  } | null
  const variantId = body?.variant_id?.trim()
  const quantity = Math.min(
    Math.max(Number(body?.quantity ?? 1) || 1, 1),
    MAX_LINE_ITEM_QUANTITY
  )

  if (!variantId) {
    return NextResponse.json({ message: "Missing variant" }, { status: 400 })
  }

  const existingCartId = await getCartId()
  let cartId: string
  try {
    cartId = await addLineItem(existingCartId, region.id, variantId, quantity)
  } catch (error) {
    if (!existingCartId) {
      return NextResponse.json(
        { message: errorMessage(error) },
        { status: 400 }
      )
    }
    try {
      cartId = await addLineItem(undefined, region.id, variantId, quantity)
    } catch (retryError) {
      return NextResponse.json(
        { message: errorMessage(retryError) },
        { status: 400 }
      )
    }
  }

  await activateCart(cartId)
  return NextResponse.json({ ok: true })
}
