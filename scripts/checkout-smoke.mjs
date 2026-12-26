/**
 * End-to-end checkout smoke test against the local backend.
 * Creates a cart, adds a part, sets addresses, picks shipping,
 * initializes the system payment session, and completes the order.
 *
 * Run: node scripts/checkout-smoke.mjs
 */
const BASE = "http://localhost:9000"
const PK =
  process.env.MEDUSA_PUBLISHABLE_KEY ||
  "pk_b20923c3c8e786d4f70e93cdeab5a7657c448da6c8b86d61bfc357683eb88be8"

const api = async (path, init = {}) => {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      "x-publishable-api-key": PK,
      ...(init.headers || {}),
    },
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(`${init.method || "GET"} ${path} -> ${res.status}: ${JSON.stringify(body).slice(0, 400)}`)
  }
  return body
}

const main = async () => {
  const { regions } = await api("/store/regions")
  const region = regions.find((r) => r.currency_code === "usd") || regions[0]
  console.log(`region: ${region.name} (${region.id})`)

  const { products } = await api(
    `/store/products?handle=dd-v-22480372&fields=*variants&region_id=${region.id}`
  )
  const variant = products[0].variants[0]
  console.log(`variant: ${variant.sku} (${variant.id})`)

  const { cart } = await api("/store/carts", {
    method: "POST",
    body: JSON.stringify({
      region_id: region.id,
      email: "smoke-test@dieseldrive.co",
    }),
  })
  console.log(`cart: ${cart.id}`)

  await api(`/store/carts/${cart.id}/line-items`, {
    method: "POST",
    body: JSON.stringify({ variant_id: variant.id, quantity: 2 }),
  })
  console.log("added 2x to cart")

  const address = {
    first_name: "Smoke",
    last_name: "Test",
    address_1: "1200 Fort St",
    city: "Detroit",
    province: "MI",
    postal_code: "48217",
    country_code: "us",
    phone: "3135551234",
  }
  await api(`/store/carts/${cart.id}`, {
    method: "POST",
    body: JSON.stringify({
      shipping_address: address,
      billing_address: address,
    }),
  })
  console.log("addresses set")

  const { shipping_options } = await api(
    `/store/shipping-options?cart_id=${cart.id}`
  )
  console.log(
    `shipping options: ${shipping_options.map((o) => `${o.name} ($${o.amount})`).join(", ")}`
  )
  const ground = shipping_options.find((o) => o.name.includes("Ground"))
  await api(`/store/carts/${cart.id}/shipping-methods`, {
    method: "POST",
    body: JSON.stringify({ option_id: ground.id }),
  })
  console.log(`selected: ${ground.name}`)

  const { payment_collection } = await api("/store/payment-collections", {
    method: "POST",
    body: JSON.stringify({ cart_id: cart.id }),
  })
  await api(
    `/store/payment-collections/${payment_collection.id}/payment-sessions`,
    {
      method: "POST",
      body: JSON.stringify({ provider_id: "pp_system_default" }),
    }
  )
  console.log("payment session (system) initialized")

  const completed = await api(`/store/carts/${cart.id}/complete`, {
    method: "POST",
  })
  if (completed.type !== "order") {
    throw new Error(`cart completion failed: ${JSON.stringify(completed).slice(0, 400)}`)
  }
  const order = completed.order
  console.log(
    `ORDER PLACED: ${order.display_id} (${order.id}) total $${order.total} — items: ${order.items.map((i) => `${i.quantity}x ${i.variant_sku ?? i.title}`).join(", ")}`
  )
}

main().catch((e) => {
  console.error("SMOKE TEST FAILED:", e.message)
  process.exit(1)
})
