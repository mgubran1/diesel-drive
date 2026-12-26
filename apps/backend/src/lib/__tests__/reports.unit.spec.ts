import {
  buildReports,
  dayKey,
  ReportInventoryRow,
  ReportInvoice,
  stateCode,
} from "../reports"

const inventory: ReportInventoryRow[] = [
  {
    sku: "BMP-100",
    title: "Bumper",
    stocked_quantity: 4,
    cost_price: 300,
    avg_landed_cost: 350,
    min_stock_level: 1,
    reorder_point: 5,
    make: "VOLVO",
  },
  {
    sku: "FLT-200",
    title: "Filter",
    stocked_quantity: 40,
    cost_price: 5,
    avg_landed_cost: null,
    min_stock_level: 10,
    reorder_point: 20,
    make: null,
  },
  {
    sku: "MIR-300",
    title: "Mirror",
    stocked_quantity: 0,
    cost_price: 80,
    avg_landed_cost: 90,
    min_stock_level: 2,
    reorder_point: 4,
    make: "VOLVO",
  },
  {
    sku: "HOD-400",
    title: "Hood",
    stocked_quantity: 2,
    cost_price: 900,
    avg_landed_cost: 1000,
    min_stock_level: 0,
    reorder_point: null,
    make: "KENWORTH",
  },
]

const invoice = (over: Partial<ReportInvoice>): ReportInvoice => ({
  id: "inv",
  invoice_number: "INV-2026-000001",
  created_at: "2026-12-10T17:00:00Z",
  customer_id: null,
  customer_email: null,
  customer_name: null,
  company_name: null,
  subtotal: 0,
  shipping_total: 0,
  tax_total: 0,
  total: 0,
  paid_amount: 0,
  payment_status: "PENDING",
  lines: [],
  ship_to: null,
  ...over,
})

const invoices: ReportInvoice[] = [
  invoice({
    id: "a",
    created_at: "2026-12-10T17:00:00Z",
    customer_id: "cus_1",
    company_name: "Acme Trucking",
    subtotal: 1000,
    tax_total: 60,
    total: 1060,
    paid_amount: 1060,
    payment_status: "PAID",
    lines: [{ sku: "BMP-100", title: "Bumper", quantity: 2, unit_price: 500 }],
    ship_to: { province: "Michigan" },
  }),
  invoice({
    id: "b",
    created_at: "2026-12-11T15:00:00Z",
    customer_id: "cus_1",
    company_name: "Acme Trucking",
    subtotal: 30,
    shipping_total: 14.99,
    total: 44.99,
    paid_amount: 20,
    payment_status: "PARTIAL",
    // 4 filters sold, 1 returned: invoice subtotal already shows 3 x $10
    lines: [
      {
        sku: "FLT-200",
        title: "Filter",
        quantity: 4,
        unit_price: 10,
        returned_quantity: 1,
      },
    ],
    ship_to: { province: "oh" },
  }),
  invoice({
    id: "void",
    created_at: "2026-12-11T15:00:00Z",
    subtotal: 5000,
    total: 5000,
    payment_status: "VOID",
    lines: [{ sku: "HOD-400", title: "Hood", quantity: 5, unit_price: 1000 }],
  }),
  invoice({
    id: "old",
    created_at: "2026-10-01T15:00:00Z",
    subtotal: 999,
    total: 999,
    payment_status: "PAID",
    lines: [{ sku: "MIR-300", title: "Mirror", quantity: 9, unit_price: 111 }],
  }),
]

describe("reports", () => {
  const reports = buildReports({
    range: { from: "2026-12-01", to: "2026-12-30" },
    invoices,
    inventory,
  })

  it("groups by Detroit calendar day", () => {
    // 03:30 UTC on the 11th is still the evening of the 10th in Detroit
    expect(dayKey("2026-12-11T03:30:00Z")).toBe("2026-12-10")
    expect(dayKey("2026-12-11T15:00:00Z")).toBe("2026-12-11")
  })

  it("normalises states", () => {
    expect(stateCode("Michigan")).toBe("MI")
    expect(stateCode("us-oh")).toBe("OH")
    expect(stateCode(" tx ")).toBe("TX")
    expect(stateCode(null)).toBe("UNKNOWN")
  })

  it("totals only live invoices inside the range", () => {
    expect(reports.totals).toMatchObject({
      invoices: 2,
      sales: 1030,
      shipping: 14.99,
      tax: 60,
      total: 1104.99,
      paid: 1080,
      outstanding: 24.99,
      units: 5,
    })
  })

  it("uses landed cost for margin and falls back to purchase cost", () => {
    // 2 bumpers at 350 landed + 3 filters at 5 cost
    expect(reports.totals.cost).toBe(715)
    expect(reports.totals.margin).toBe(315)
    expect(reports.totals.margin_pct).toBe(30.6)

    const bumper = reports.top_parts[0]
    expect(bumper).toMatchObject({
      sku: "BMP-100",
      units: 2,
      sales: 1000,
      cost: 700,
      margin: 300,
      margin_pct: 30,
    })
    expect(reports.top_parts[1]).toMatchObject({
      sku: "FLT-200",
      units: 3,
      sales: 30,
      cost: 15,
    })
  })

  it("fills quiet days in the trend", () => {
    expect(reports.range.grouped_by).toBe("day")
    expect(reports.trend).toHaveLength(30)
    expect(reports.trend.find((r) => r.period === "2026-12-10")).toMatchObject({
      invoices: 1,
      total: 1060,
    })
    expect(reports.trend.find((r) => r.period === "2026-12-12")).toMatchObject({
      invoices: 0,
      total: 0,
    })
  })

  it("groups long ranges by month", () => {
    const year = buildReports({
      range: { from: "2026-01-01", to: "2026-12-31" },
      invoices,
      inventory,
    })
    expect(year.range.grouped_by).toBe("month")
    expect(year.trend).toHaveLength(12)
    expect(year.trend.find((r) => r.period === "2026-10")?.total).toBe(999)
    expect(year.trend.find((r) => r.period === "2026-12")?.total).toBe(1104.99)
  })

  it("rolls invoices up by customer with the balance owed", () => {
    expect(reports.top_customers).toEqual([
      {
        name: "Acme Trucking",
        email: null,
        invoices: 2,
        total: 1104.99,
        paid: 1080,
        balance: 24.99,
      },
    ])
  })

  it("splits taxed and untaxed sales by state", () => {
    expect(reports.tax_by_state).toEqual([
      { state: "MI", invoices: 1, taxable_sales: 1000, untaxed_sales: 0, tax: 60 },
      {
        state: "OH",
        invoices: 1,
        taxable_sales: 0,
        untaxed_sales: 44.99,
        tax: 0,
      },
    ])
  })

  it("measures how long stock lasts at the current pace", () => {
    const bumper = reports.velocity.find((r) => r.sku === "BMP-100")
    // 2 sold over 30 days = 0.07 per day; 4 on hand lasts 60 days
    expect(bumper).toMatchObject({
      units_sold: 2,
      per_day: 0.07,
      on_hand: 4,
      days_of_cover: 60,
    })
  })

  it("reports stock health, reorder list, and unsold stock", () => {
    expect(reports.stock_health).toMatchObject({
      in_stock: 3,
      low_stock: 0,
      out_of_stock: 1,
      dead_stock_count: 1,
      dead_stock_value: 2000,
    })
    expect(reports.stock_health.dead_stock[0].sku).toBe("HOD-400")
    expect(reports.stock_health.reorder.map((r) => r.sku)).toEqual([
      "MIR-300",
      "BMP-100",
    ])
  })

  it("values inventory at cost and at landed cost", () => {
    expect(reports.valuation).toMatchObject({
      parts: 4,
      units: 46,
      // 4x300 + 40x5 + 0 + 2x900
      cost_value: 3200,
      // 4x350 + 40x5 + 0 + 2x1000
      landed_value: 3600,
    })
    expect(reports.valuation.by_make[0]).toMatchObject({
      make: "KENWORTH",
      landed_value: 2000,
    })
    expect(
      reports.valuation.by_make.find((r) => r.make === "Unassigned")
    ).toMatchObject({ parts: 1, units: 40, cost_value: 200 })
  })
})
