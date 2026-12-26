import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import { freightOnlySkus } from "../../../lib/freight"

/**
 * GET /store/freight-check?cart_id=cart_123
 *
 * Tells checkout whether the cart holds an oversized part, so it can offer
 * Freight and Local Pickup instead of parcel shipping.
 */
export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const cartId = String(req.query.cart_id ?? "").trim()
  if (!cartId) {
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "cart_id is required")
  }

  const query = req.scope.resolve(ContainerRegistrationKeys.QUERY)
  const { data: carts } = await query.graph({
    entity: "cart",
    fields: ["id", "items.variant_sku"],
    filters: { id: cartId },
  })
  if (!carts[0]) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "Cart not found")
  }

  const skus = await freightOnlySkus(
    req.scope,
    (carts[0].items ?? []).map((item) => item?.variant_sku)
  )

  res.json({ freight_required: skus.length > 0, freight_skus: skus })
}
