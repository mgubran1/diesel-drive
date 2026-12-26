import type { ITaxProvider, Logger, TaxTypes } from "@medusajs/framework/types"
import { MathBN } from "@medusajs/framework/utils"
import {
  buildCalculationParams,
  DEFAULT_ORIGIN,
  isAddressUsable,
  isPickup,
  mapCalculationToTaxLines,
  StripeCalculation,
  TaxAddress,
  TaxableLine,
  zeroTaxLines,
} from "./lib"

type InjectedDependencies = {
  logger: Logger
}

export interface StripeTaxOptions {
  /** Stripe secret key. Without it the provider charges no tax. */
  apiKey?: string
  /** Optional Stripe product tax code applied to every part. */
  taxCode?: string
  /** Warehouse address, used as the tax location for local pickup. */
  origin?: Partial<TaxAddress>
}

const STRIPE_TAX_URL = "https://api.stripe.com/v1/tax/calculations"
const REQUEST_TIMEOUT_MS = 8000

/**
 * Sales tax through Stripe Tax.
 *
 * Stripe decides the rate from the ship-to address and the states the
 * business is registered in (Stripe Dashboard > Tax > Registrations).
 * Rules applied here before asking Stripe:
 *   - customers flagged tax exempt (approved resale certificate) pay no tax
 *   - local pickup is taxed at the Detroit warehouse address
 *   - a cart without a postal code shows no tax until the address is entered
 */
class StripeTaxProvider implements ITaxProvider {
  static identifier = "stripe-tax"

  protected logger_: Logger
  protected options_: StripeTaxOptions
  protected warnedNoKey_ = false

  constructor({ logger }: InjectedDependencies, options: StripeTaxOptions) {
    this.logger_ = logger
    this.options_ = options ?? {}
  }

  getIdentifier(): string {
    return StripeTaxProvider.identifier
  }

  async getTaxLines(
    itemLines: TaxTypes.ItemTaxCalculationLine[],
    shippingLines: TaxTypes.ShippingTaxCalculationLine[],
    context: TaxTypes.TaxCalculationContext
  ): Promise<(TaxTypes.ItemTaxLineDTO | TaxTypes.ShippingTaxLineDTO)[]> {
    const providerId = this.getIdentifier()
    const itemIds = itemLines.map((l) => l.line_item.id)
    const shippingLineIds = shippingLines.map((l) => l.shipping_line.id)
    const zero = (label: string) =>
      zeroTaxLines({ itemIds, shippingLineIds, providerId, label }) as (
        | TaxTypes.ItemTaxLineDTO
        | TaxTypes.ShippingTaxLineDTO
      )[]

    if (!itemIds.length && !shippingLineIds.length) {
      return []
    }

    // Set by the setTaxLineContext workflow hook from the staff-approved
    // company profile.
    if (context.additional_context?.tax_exempt === true) {
      return zero("Tax exempt")
    }

    if (!this.options_.apiKey) {
      if (!this.warnedNoKey_) {
        this.warnedNoKey_ = true
        this.logger_.warn(
          "Stripe Tax: STRIPE_API_KEY is not set, so no sales tax is being charged."
        )
      }
      return zero("Sales tax")
    }

    const pickup = isPickup(
      (context.shipping_methods ?? []).map((method) => method.name)
    )
    const address: TaxAddress = pickup
      ? { ...DEFAULT_ORIGIN, ...this.options_.origin, country: "US" }
      : {
          line1: context.address.address_1,
          line2: context.address.address_2,
          city: context.address.city,
          state: this.stateOf_(context.address.province_code),
          postal_code: context.address.postal_code,
          country: context.address.country_code,
        }

    if (!isAddressUsable(address)) {
      return zero("Sales tax")
    }

    const items: TaxableLine[] = itemLines.map((l) => ({
      id: l.line_item.id,
      quantity: MathBN.convert(l.line_item.quantity ?? 1).toNumber(),
      amount: MathBN.mult(
        l.line_item.unit_price ?? 0,
        l.line_item.quantity ?? 1
      ).toNumber(),
    }))
    const taxable = items.filter((item) => item.amount > 0)
    const shippingAmount = shippingLines.reduce(
      (sum, l) =>
        sum + MathBN.convert(l.shipping_line.unit_price ?? 0).toNumber(),
      0
    )

    if (!taxable.length) {
      return zero("Sales tax")
    }

    const currency =
      itemLines[0]?.line_item.currency_code ??
      shippingLines[0]?.shipping_line.currency_code ??
      "usd"

    try {
      const calculation = await this.calculate_(
        buildCalculationParams({
          currency,
          address,
          items: taxable,
          shippingAmount,
          taxCode: this.options_.taxCode,
        })
      )
      const state = (address.state ?? "").toUpperCase()
      return mapCalculationToTaxLines({
        calculation,
        items,
        shippingLineIds,
        providerId,
        label: state ? `Sales tax (${state})` : "Sales tax",
      }) as (TaxTypes.ItemTaxLineDTO | TaxTypes.ShippingTaxLineDTO)[]
    } catch (e) {
      // Checkout keeps working if Stripe is unreachable; the order is
      // logged so the tax can be reviewed and billed on the invoice.
      this.logger_.error(
        `Stripe Tax calculation failed, no tax applied: ${(e as Error).message}`
      )
      return zero("Sales tax")
    }
  }

  /** "us-mi" or "mi" -> "MI"; full state names are passed through. */
  protected stateOf_(provinceCode?: string | null): string | null {
    if (!provinceCode) {
      return null
    }
    const value = provinceCode.trim()
    const short = value.includes("-") ? value.split("-").pop()! : value
    return short.length <= 3 ? short.toUpperCase() : short
  }

  protected async calculate_(
    params: URLSearchParams
  ): Promise<StripeCalculation> {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS)
    try {
      const res = await fetch(STRIPE_TAX_URL, {
        method: "POST",
        headers: {
          authorization: `Bearer ${this.options_.apiKey}`,
          "content-type": "application/x-www-form-urlencoded",
        },
        body: params.toString(),
        signal: controller.signal,
      })
      const body = (await res.json().catch(() => ({}))) as StripeCalculation & {
        error?: { message?: string }
      }
      if (!res.ok) {
        throw new Error(body.error?.message || `Stripe returned ${res.status}`)
      }
      return body
    } finally {
      clearTimeout(timer)
    }
  }
}

export default StripeTaxProvider
