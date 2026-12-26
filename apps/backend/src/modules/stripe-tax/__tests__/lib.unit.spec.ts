import {
  buildCalculationParams,
  effectiveRate,
  isAddressUsable,
  isPickup,
  mapCalculationToTaxLines,
  toCents,
  zeroTaxLines,
} from "../lib"

describe("stripe tax helpers", () => {
  it("converts dollars to whole cents without float drift", () => {
    expect(toCents(14.99)).toBe(1499)
    expect(toCents(0.1 + 0.2)).toBe(30)
    expect(toCents(1234.565)).toBe(123457)
  })

  it("works out the effective rate as a percentage", () => {
    expect(effectiveRate(10000, 600)).toBe(6)
    expect(effectiveRate(1499, 90)).toBeCloseTo(6.004, 3)
    expect(effectiveRate(0, 0)).toBe(0)
  })

  it("recognises local pickup by the delivery option name", () => {
    expect(isPickup(["Local Pickup (Detroit, MI)"])).toBe(true)
    expect(isPickup(["Pick-up at counter"])).toBe(true)
    expect(isPickup(["Standard Ground", null, undefined])).toBe(false)
  })

  it("needs a postal code before asking Stripe", () => {
    expect(isAddressUsable({ country: "US", postal_code: "48217" })).toBe(true)
    expect(isAddressUsable({ country: "US", postal_code: " " })).toBe(false)
    expect(isAddressUsable({ country: "US" })).toBe(false)
    expect(isAddressUsable(null)).toBe(false)
  })

  it("builds the Stripe calculation request", () => {
    const params = buildCalculationParams({
      currency: "USD",
      address: {
        line1: "1 Main St",
        city: "Toledo",
        state: "OH",
        postal_code: "43604",
        country: "us",
      },
      items: [
        { id: "item_1", amount: 599.99, quantity: 1 },
        { id: "item_2", amount: 29.98, quantity: 2 },
      ],
      shippingAmount: 14.99,
    })

    expect(params.get("currency")).toBe("usd")
    expect(params.get("customer_details[address][country]")).toBe("US")
    expect(params.get("customer_details[address][state]")).toBe("OH")
    expect(params.get("customer_details[address][postal_code]")).toBe("43604")
    expect(params.get("customer_details[address][line2]")).toBeNull()
    expect(params.get("line_items[0][amount]")).toBe("59999")
    expect(params.get("line_items[0][reference]")).toBe("item_1")
    expect(params.get("line_items[0][tax_behavior]")).toBe("exclusive")
    expect(params.get("line_items[1][amount]")).toBe("2998")
    expect(params.get("line_items[1][quantity]")).toBe("2")
    expect(params.get("shipping_cost[amount]")).toBe("1499")
    expect(params.get("line_items[0][tax_code]")).toBeNull()
  })

  it("leaves shipping out when it is free", () => {
    const params = buildCalculationParams({
      currency: "usd",
      address: { country: "US", postal_code: "48217" },
      items: [{ id: "item_1", amount: 10 }],
      shippingAmount: 0,
    })
    expect(params.get("shipping_cost[amount]")).toBeNull()
  })

  it("maps Stripe's answer onto cart lines", () => {
    const lines = mapCalculationToTaxLines({
      calculation: {
        line_items: {
          data: [
            { reference: "item_1", amount: 59999, amount_tax: 3600 },
            { reference: "item_2", amount: 2998, amount_tax: 0 },
          ],
        },
        shipping_cost: { amount: 1499, amount_tax: 90 },
      },
      items: [
        { id: "item_1", amount: 599.99 },
        { id: "item_2", amount: 29.98 },
        { id: "item_free", amount: 0 },
      ],
      shippingLineIds: ["sm_1"],
      providerId: "stripe-tax",
      label: "Sales tax (MI)",
    })

    expect(lines).toHaveLength(4)
    expect(lines[0]).toMatchObject({
      line_item_id: "item_1",
      name: "Sales tax (MI)",
      code: "SALES_TAX_MI_",
      provider_id: "stripe-tax",
    })
    expect(lines[0].rate).toBeCloseTo(6, 2)
    expect(lines[1].rate).toBe(0)
    // A line Stripe was not asked about carries no tax
    expect(lines[2]).toMatchObject({ line_item_id: "item_free", rate: 0 })
    expect(lines[3].shipping_line_id).toBe("sm_1")
    expect(lines[3].rate).toBeCloseTo(6, 1)

    // Medusa multiplies the line amount by the rate: the result must land
    // on the cents Stripe charged.
    expect(Math.round(599.99 * lines[0].rate) / 100).toBeCloseTo(36, 2)
  })

  it("returns zero-rate lines for exempt customers", () => {
    const lines = zeroTaxLines({
      itemIds: ["item_1", "item_2"],
      shippingLineIds: ["sm_1"],
      providerId: "stripe-tax",
      label: "Tax exempt",
    })
    expect(lines).toHaveLength(3)
    expect(lines.every((line) => line.rate === 0)).toBe(true)
    expect(lines[2].shipping_line_id).toBe("sm_1")
  })
})
