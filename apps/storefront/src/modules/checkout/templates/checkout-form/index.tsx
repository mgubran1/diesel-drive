import {
  getCartFreightSkus,
  listCartShippingMethods,
} from "@lib/data/fulfillment"
import { listCartPaymentMethods } from "@lib/data/payment"
import { getWholesaleApplication } from "@lib/data/wholesale"
import { isManual } from "@lib/constants"
import { HttpTypes } from "@medusajs/types"
import Addresses from "@modules/checkout/components/addresses"
import Payment from "@modules/checkout/components/payment"
import Review from "@modules/checkout/components/review"
import Shipping from "@modules/checkout/components/shipping"

export default async function CheckoutForm({
  cart,
  customer,
}: {
  cart: HttpTypes.StoreCart | null
  customer: HttpTypes.StoreCustomer | null
}) {
  if (!cart) {
    return null
  }

  const [shippingMethods, freightSkus, loadedPaymentMethods] = await Promise.all([
    listCartShippingMethods(cart.id),
    getCartFreightSkus(cart.id),
    listCartPaymentMethods(cart.region?.id ?? ""),
  ])
  let paymentMethods = loadedPaymentMethods

  if (!shippingMethods || !paymentMethods) {
    return null
  }

  // Pay-on-invoice (the system/manual provider) is reserved for approved
  // wholesale accounts. Everyone else pays by card. If filtering would leave
  // no provider (e.g. Stripe not configured in dev), keep the original list
  // so checkout still works.
  const wholesale = customer ? await getWholesaleApplication() : null
  const payOnInvoiceAllowed =
    wholesale?.status === "APPROVED" && wholesale.allow_pay_on_invoice
  if (!payOnInvoiceAllowed) {
    const withoutManual = paymentMethods.filter((m) => !isManual(m.id))
    if (withoutManual.length > 0) {
      paymentMethods = withoutManual
    }
  }

  return (
    <div className="w-full grid grid-cols-1 gap-y-8">
      <Addresses cart={cart} customer={customer} />

      <Shipping
        cart={cart}
        availableShippingMethods={shippingMethods}
        freightSkus={freightSkus}
      />

      <Payment cart={cart} availablePaymentMethods={paymentMethods} />

      <Review cart={cart} />
    </div>
  )
}
