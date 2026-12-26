/**
 * Pure helpers for the Stripe Tax provider: build the calculation request
 * and turn Stripe's answer into Medusa tax lines. Kept free of I/O so the
 * tax maths can be unit tested.
 */

export interface TaxAddress {
  line1?: string | null
  line2?: string | null
  city?: string | null
  state?: string | null
  postal_code?: string | null
  country: string
}

export interface TaxableLine {
  /** Medusa line item or shipping method id. */
  id: string
  /** Line amount before tax, in dollars (unit price x quantity). */
  amount: number
  quantity?: number
}

export interface StripeLineItem {
  reference?: string | null
  amount: number
  amount_tax: number
}

export interface StripeCalculation {
  id?: string
  line_items?: { data?: StripeLineItem[] } | null
  shipping_cost?: { amount: number; amount_tax: number } | null
  tax_breakdown?: {
    amount: number
    tax_rate_details?: { state?: string | null; tax_type?: string | null }
    taxability_reason?: string | null
  }[]
}

export interface ProviderTaxLine {
  rate: number
  name: string
  code: string
  provider_id: string
  line_item_id?: string
  shipping_line_id?: string
}

/** Default Detroit warehouse address, used for local pickup orders. */
export const DEFAULT_ORIGIN: TaxAddress = {
  line1: "530 S. Rouge St.",
  city: "Detroit",
  state: "MI",
  postal_code: "48217",
  country: "US",
}

export const toCents = (dollars: number) => Math.round(dollars * 100)

/** Percentage with four decimals, e.g. 6 for Michigan's 6% rate. */
export const effectiveRate = (amount: number, tax: number) =>
  amount > 0 ? Math.round((tax / amount) * 1000000) / 10000 : 0

export const isPickup = (methodNames: (string | null | undefined)[]) =>
  methodNames.some((name) => /pick\s*-?up/i.test(name ?? ""))

/** Stripe needs at least a US postal code to resolve a jurisdiction. */
export const isAddressUsable = (address: TaxAddress | null | undefined) =>
  !!address?.country && !!address.postal_code?.trim()

/**
 * Form-encoded body for POST /v1/tax/calculations.
 * Amounts are integer cents and exclude tax.
 */
export function buildCalculationParams(input: {
  currency: string
  address: TaxAddress
  items: TaxableLine[]
  shippingAmount: number
  taxCode?: string
}): URLSearchParams {
  const params = new URLSearchParams()
  params.set("currency", input.currency.toLowerCase())
  params.set("customer_details[address_source]", "shipping")
  params.set(
    "customer_details[address][country]",
    input.address.country.toUpperCase()
  )
  const optional: [string, string | null | undefined][] = [
    ["line1", input.address.line1],
    ["line2", input.address.line2],
    ["city", input.address.city],
    ["state", input.address.state],
    ["postal_code", input.address.postal_code],
  ]
  for (const [key, value] of optional) {
    if (value && value.trim()) {
      params.set(`customer_details[address][${key}]`, value.trim())
    }
  }

  input.items.forEach((item, index) => {
    params.set(`line_items[${index}][amount]`, String(toCents(item.amount)))
    params.set(`line_items[${index}][reference]`, item.id)
    params.set(`line_items[${index}][tax_behavior]`, "exclusive")
    if (item.quantity && item.quantity > 0) {
      params.set(
        `line_items[${index}][quantity]`,
        String(Math.round(item.quantity))
      )
    }
    if (input.taxCode) {
      params.set(`line_items[${index}][tax_code]`, input.taxCode)
    }
  })

  if (input.shippingAmount > 0) {
    params.set("shipping_cost[amount]", String(toCents(input.shippingAmount)))
    params.set("shipping_cost[tax_behavior]", "exclusive")
  }

  params.set("expand[0]", "line_items")
  return params
}

/**
 * One Medusa tax line per cart line, using the effective rate Stripe
 * charged on that line so Medusa's total matches Stripe's.
 */
export function mapCalculationToTaxLines(input: {
  calculation: StripeCalculation
  items: TaxableLine[]
  shippingLineIds: string[]
  providerId: string
  label: string
}): ProviderTaxLine[] {
  const byReference = new Map(
    (input.calculation.line_items?.data ?? []).map((line) => [
      line.reference ?? "",
      line,
    ])
  )
  const code = input.label.toUpperCase().replace(/[^A-Z0-9]+/g, "_")

  const lines: ProviderTaxLine[] = input.items.map((item) => {
    const stripeLine = byReference.get(item.id)
    return {
      rate: stripeLine
        ? effectiveRate(stripeLine.amount, stripeLine.amount_tax)
        : 0,
      name: input.label,
      code,
      provider_id: input.providerId,
      line_item_id: item.id,
    }
  })

  const shipping = input.calculation.shipping_cost
  const shippingRate = shipping
    ? effectiveRate(shipping.amount, shipping.amount_tax)
    : 0
  for (const id of input.shippingLineIds) {
    lines.push({
      rate: shippingRate,
      name: input.label,
      code,
      provider_id: input.providerId,
      shipping_line_id: id,
    })
  }

  return lines
}

/** Zero-rate lines, used for exempt customers and incomplete addresses. */
export function zeroTaxLines(input: {
  itemIds: string[]
  shippingLineIds: string[]
  providerId: string
  label: string
}): ProviderTaxLine[] {
  const code = input.label.toUpperCase().replace(/[^A-Z0-9]+/g, "_")
  return [
    ...input.itemIds.map((id) => ({
      rate: 0,
      name: input.label,
      code,
      provider_id: input.providerId,
      line_item_id: id,
    })),
    ...input.shippingLineIds.map((id) => ({
      rate: 0,
      name: input.label,
      code,
      provider_id: input.providerId,
      shipping_line_id: id,
    })),
  ]
}
