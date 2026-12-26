import { MedusaContainer } from "@medusajs/framework/types"
import { ContainerRegistrationKeys, MedusaError } from "@medusajs/framework/utils"
import {
  addShippingMethodToCartWorkflow,
  completeCartWorkflow,
} from "@medusajs/medusa/core-flows"
import {
  deliveryKind,
  deliveryRuleViolation,
  freightOnlySkus,
} from "../../lib/freight"

/**
 * Oversized parts cannot be sent by parcel. Reject Standard Ground for
 * carts holding a freight-only part and reject Freight for carts that do
 * not need it. Checked when a delivery option is chosen and again when the
 * order is placed, because the cart can change in between.
 */
async function assertDeliveryAllowed(
  container: MedusaContainer,
  cartId: string,
  optionIds: string[]
) {
  if (!optionIds.length) {
    return
  }
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const [{ data: options }, { data: carts }] = await Promise.all([
    query.graph({
      entity: "shipping_option",
      fields: ["id", "name", "type.code"],
      filters: { id: optionIds },
    }),
    query.graph({
      entity: "cart",
      fields: ["id", "items.variant_sku"],
      filters: { id: cartId },
    }),
  ])

  const freightSkus = await freightOnlySkus(
    container,
    (carts[0]?.items ?? []).map((item) => item?.variant_sku)
  )

  for (const option of options) {
    const violation = deliveryRuleViolation(
      deliveryKind({ name: option.name, type_code: option.type?.code }),
      freightSkus
    )
    if (violation) {
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, violation)
    }
  }
}

addShippingMethodToCartWorkflow.hooks.validate(
  async ({ input }, { container }) => {
    await assertDeliveryAllowed(
      container,
      input.cart_id,
      (input.options ?? []).map((o) => o.id)
    )
  }
)

completeCartWorkflow.hooks.validate(async ({ input }, { container }) => {
  const query = container.resolve(ContainerRegistrationKeys.QUERY)
  const { data: carts } = await query.graph({
    entity: "cart",
    fields: ["id", "shipping_methods.shipping_option_id"],
    filters: { id: input.id },
  })
  const optionIds = (carts[0]?.shipping_methods ?? [])
    .map((method) => method?.shipping_option_id)
    .filter(Boolean) as string[]
  await assertDeliveryAllowed(container, input.id, optionIds)
})
