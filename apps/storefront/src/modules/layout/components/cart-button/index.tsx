import { retrieveCart } from "@lib/data/cart"
import CartDropdown from "../cart-dropdown"

const NAV_CART_FIELDS =
  "id,currency_code,subtotal,*items,+items.total,*items.variant,*items.product.images,*items.thumbnail"

export default async function CartButton() {
  const cart = await retrieveCart(undefined, NAV_CART_FIELDS).catch(() => null)

  return <CartDropdown cart={cart} />
}
