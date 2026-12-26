import StripeTaxProvider from "../service"

type Call = { url: string; body: URLSearchParams; auth: string }

const logger = {
  warn: jest.fn(),
  error: jest.fn(),
  info: jest.fn(),
} as never

const itemLines = [
  {
    line_item: {
      id: "item_1",
      product_id: "prod_1",
      quantity: 2,
      unit_price: 300,
      currency_code: "usd",
    },
    rates: [],
  },
] as never
const shippingLines = [
  {
    shipping_line: {
      id: "sm_1",
      shipping_option_id: "so_1",
      unit_price: 14.99,
      currency_code: "usd",
    },
    rates: [],
  },
] as never

const ohio = {
  address: {
    country_code: "us",
    province_code: "us-oh",
    address_1: "100 Test Ave",
    city: "Toledo",
    postal_code: "43604",
  },
}

describe("Stripe Tax provider", () => {
  const realFetch = global.fetch
  let calls: Call[]

  const stubStripe = (response: unknown, ok = true) => {
    calls = []
    global.fetch = jest.fn(async (url: string, init: RequestInit) => {
      calls.push({
        url,
        body: new URLSearchParams(String(init.body)),
        auth: (init.headers as Record<string, string>).authorization,
      })
      return { ok, status: ok ? 200 : 400, json: async () => response }
    }) as never
  }

  afterEach(() => {
    global.fetch = realFetch
    jest.clearAllMocks()
  })

  it("charges the rate Stripe returns for the ship-to address", async () => {
    stubStripe({
      line_items: {
        data: [{ reference: "item_1", amount: 60000, amount_tax: 4350 }],
      },
      shipping_cost: { amount: 1499, amount_tax: 0 },
    })
    const provider = new StripeTaxProvider({ logger }, { apiKey: "sk_test_x" })

    const lines = await provider.getTaxLines(itemLines, shippingLines, ohio)

    expect(calls).toHaveLength(1)
    expect(calls[0].url).toBe("https://api.stripe.com/v1/tax/calculations")
    expect(calls[0].auth).toBe("Bearer sk_test_x")
    expect(calls[0].body.get("line_items[0][amount]")).toBe("60000")
    expect(calls[0].body.get("shipping_cost[amount]")).toBe("1499")
    expect(calls[0].body.get("customer_details[address][state]")).toBe("OH")
    expect(calls[0].body.get("customer_details[address][postal_code]")).toBe(
      "43604"
    )

    expect(lines).toHaveLength(2)
    expect(lines[0]).toMatchObject({
      line_item_id: "item_1",
      rate: 7.25,
      name: "Sales tax (OH)",
      provider_id: "stripe-tax",
    })
    expect(lines[1]).toMatchObject({ shipping_line_id: "sm_1", rate: 0 })
  })

  it("taxes local pickup at the Detroit warehouse", async () => {
    stubStripe({
      line_items: {
        data: [{ reference: "item_1", amount: 60000, amount_tax: 3600 }],
      },
    })
    const provider = new StripeTaxProvider({ logger }, { apiKey: "sk_test_x" })

    const lines = await provider.getTaxLines(itemLines, [] as never, {
      ...ohio,
      shipping_methods: [
        {
          id: "sm_1",
          name: "Local Pickup (Detroit, MI)",
          shipping_option_id: "so_2",
          amount: 0,
        },
      ],
    })

    expect(calls[0].body.get("customer_details[address][state]")).toBe("MI")
    expect(calls[0].body.get("customer_details[address][postal_code]")).toBe(
      "48217"
    )
    expect(lines[0]).toMatchObject({ rate: 6, name: "Sales tax (MI)" })
  })

  it("charges nothing to a tax-exempt account and does not call Stripe", async () => {
    stubStripe({})
    const provider = new StripeTaxProvider({ logger }, { apiKey: "sk_test_x" })

    const lines = await provider.getTaxLines(itemLines, shippingLines, {
      ...ohio,
      additional_context: { tax_exempt: true },
    })

    expect(calls).toHaveLength(0)
    expect(lines.map((l) => [l.name, l.rate])).toEqual([
      ["Tax exempt", 0],
      ["Tax exempt", 0],
    ])
  })

  it("ignores a tax_exempt flag in customer metadata", async () => {
    stubStripe({
      line_items: {
        data: [{ reference: "item_1", amount: 60000, amount_tax: 4350 }],
      },
    })
    const provider = new StripeTaxProvider({ logger }, { apiKey: "sk_test_x" })

    const lines = await provider.getTaxLines(itemLines, [] as never, {
      ...ohio,
      customer: {
        id: "cus_1",
        email: "x@example.com",
        customer_groups: [],
        metadata: { tax_exempt: true },
      },
    })

    expect(calls).toHaveLength(1)
    expect(lines[0].rate).toBe(7.25)
  })

  it("waits for a postal code before asking Stripe", async () => {
    stubStripe({})
    const provider = new StripeTaxProvider({ logger }, { apiKey: "sk_test_x" })

    const lines = await provider.getTaxLines(itemLines, [] as never, {
      address: { country_code: "us" },
    })

    expect(calls).toHaveLength(0)
    expect(lines[0]).toMatchObject({ rate: 0, name: "Sales tax" })
  })

  it("charges no tax and warns once when no Stripe key is set", async () => {
    stubStripe({})
    const provider = new StripeTaxProvider({ logger }, {})

    await provider.getTaxLines(itemLines, [] as never, ohio)
    const lines = await provider.getTaxLines(itemLines, [] as never, ohio)

    expect(calls).toHaveLength(0)
    expect(lines[0].rate).toBe(0)
    expect((logger as { warn: jest.Mock }).warn).toHaveBeenCalledTimes(1)
  })

  it("keeps checkout working when Stripe fails, and logs it", async () => {
    stubStripe({ error: { message: "Tax is not activated" } }, false)
    const provider = new StripeTaxProvider({ logger }, { apiKey: "sk_test_x" })

    const lines = await provider.getTaxLines(itemLines, shippingLines, ohio)

    expect(lines.every((l) => l.rate === 0)).toBe(true)
    expect((logger as { error: jest.Mock }).error).toHaveBeenCalledWith(
      expect.stringContaining("Tax is not activated")
    )
  })
})
