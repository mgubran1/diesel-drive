/**
 * Report maths for the admin Reports screen. Pure functions over invoice
 * and inventory snapshots, so the numbers can be unit tested.
 *
 * Sales figures come from invoices (one per fulfilled order or counter
 * sale). Voided invoices are left out; returns are already netted out of
 * each invoice's lines and totals.
 */

export interface ReportInvoice {
  id: string
  invoice_number: string
  created_at: string | Date
  customer_id?: string | null
  customer_email?: string | null
  customer_name?: string | null
  company_name?: string | null
  subtotal: number
  shipping_total: number
  tax_total: number
  total: number
  paid_amount: number
  payment_status: string
  lines?: unknown
  ship_to?: unknown
}

export interface ReportInventoryRow {
  sku: string
  title: string
  stocked_quantity: number
  cost_price: number
  avg_landed_cost: number | null
  min_stock_level: number
  reorder_point: number | null
  make: string | null
}

interface Line {
  sku: string | null
  title: string
  quantity: number
  unit_price: number
  returned_quantity?: number
}

const round = (v: number) => Math.round(v * 100) / 100
const pct = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0

export const REPORT_TIME_ZONE = "America/Detroit"

const dayFormatter = new Intl.DateTimeFormat("en-CA", {
  timeZone: REPORT_TIME_ZONE,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
})

/** Calendar day in Detroit time, as YYYY-MM-DD. */
export const dayKey = (date: string | Date) => dayFormatter.format(new Date(date))

const STATE_CODES: Record<string, string> = {
  ALABAMA: "AL", ALASKA: "AK", ARIZONA: "AZ", ARKANSAS: "AR", CALIFORNIA: "CA",
  COLORADO: "CO", CONNECTICUT: "CT", DELAWARE: "DE", FLORIDA: "FL", GEORGIA: "GA",
  HAWAII: "HI", IDAHO: "ID", ILLINOIS: "IL", INDIANA: "IN", IOWA: "IA",
  KANSAS: "KS", KENTUCKY: "KY", LOUISIANA: "LA", MAINE: "ME", MARYLAND: "MD",
  MASSACHUSETTS: "MA", MICHIGAN: "MI", MINNESOTA: "MN", MISSISSIPPI: "MS",
  MISSOURI: "MO", MONTANA: "MT", NEBRASKA: "NE", NEVADA: "NV",
  "NEW HAMPSHIRE": "NH", "NEW JERSEY": "NJ", "NEW MEXICO": "NM", "NEW YORK": "NY",
  "NORTH CAROLINA": "NC", "NORTH DAKOTA": "ND", OHIO: "OH", OKLAHOMA: "OK",
  OREGON: "OR", PENNSYLVANIA: "PA", "RHODE ISLAND": "RI", "SOUTH CAROLINA": "SC",
  "SOUTH DAKOTA": "SD", TENNESSEE: "TN", TEXAS: "TX", UTAH: "UT", VERMONT: "VT",
  VIRGINIA: "VA", WASHINGTON: "WA", "WEST VIRGINIA": "WV", WISCONSIN: "WI",
  WYOMING: "WY", "DISTRICT OF COLUMBIA": "DC",
}

/** "Michigan", "mi", "us-mi" -> "MI". Unknown values come back uppercased. */
export function stateCode(province: unknown): string {
  const raw = String(province ?? "").trim().toUpperCase()
  if (!raw) {
    return "UNKNOWN"
  }
  const short = raw.startsWith("US-") ? raw.slice(3) : raw
  return STATE_CODES[short] ?? short
}

const linesOf = (invoice: ReportInvoice): Line[] =>
  Array.isArray(invoice.lines) ? (invoice.lines as Line[]) : []

const netQuantity = (line: Line) =>
  Math.max(0, Number(line.quantity || 0) - Number(line.returned_quantity ?? 0))

const unitCost = (row?: ReportInventoryRow) =>
  row ? Number(row.avg_landed_cost ?? row.cost_price ?? 0) : 0

export interface ReportRange {
  /** Inclusive start, YYYY-MM-DD in Detroit time. */
  from: string
  /** Inclusive end, YYYY-MM-DD in Detroit time. */
  to: string
}

const daysBetween = (range: ReportRange) =>
  Math.max(
    1,
    Math.round(
      (Date.parse(`${range.to}T00:00:00Z`) -
        Date.parse(`${range.from}T00:00:00Z`)) /
        86400000
    ) + 1
  )

/** Every period key in the range, so quiet days still show on the trend. */
function periodKeys(range: ReportRange, byMonth: boolean): string[] {
  const keys: string[] = []
  const end = Date.parse(`${range.to}T00:00:00Z`)
  for (
    let t = Date.parse(`${range.from}T00:00:00Z`);
    t <= end;
    t += 86400000
  ) {
    const day = new Date(t).toISOString().slice(0, 10)
    const key = byMonth ? day.slice(0, 7) : day
    if (keys[keys.length - 1] !== key) {
      keys.push(key)
    }
  }
  return keys
}

export function buildReports(input: {
  range: ReportRange
  invoices: ReportInvoice[]
  inventory: ReportInventoryRow[]
}) {
  const { range, inventory } = input
  const days = daysBetween(range)
  const byMonth = days > 62

  const invoices = input.invoices.filter((invoice) => {
    if (invoice.payment_status === "VOID") {
      return false
    }
    const day = dayKey(invoice.created_at)
    return day >= range.from && day <= range.to
  })

  const inventoryBySku = new Map(
    inventory.map((row) => [row.sku.toUpperCase(), row])
  )

  // ---- Sales trend ---------------------------------------------------------
  const trend = new Map(
    periodKeys(range, byMonth).map((period) => [
      period,
      { period, invoices: 0, sales: 0, tax: 0, total: 0 },
    ])
  )

  // ---- Parts, customers, tax ----------------------------------------------
  const parts = new Map<
    string,
    { sku: string; title: string; units: number; sales: number; cost: number }
  >()
  const customers = new Map<
    string,
    {
      name: string
      email: string | null
      invoices: number
      total: number
      paid: number
    }
  >()
  const states = new Map<
    string,
    {
      state: string
      invoices: number
      taxable_sales: number
      untaxed_sales: number
      tax: number
    }
  >()

  let sales = 0
  let shipping = 0
  let tax = 0
  let total = 0
  let paid = 0
  let units = 0
  let cost = 0

  for (const invoice of invoices) {
    const invoiceSales = Number(invoice.subtotal || 0)
    const invoiceShipping = Number(invoice.shipping_total || 0)
    const invoiceTax = Number(invoice.tax_total || 0)
    const invoiceTotal = Number(invoice.total || 0)
    const invoicePaid = Number(invoice.paid_amount || 0)

    sales += invoiceSales
    shipping += invoiceShipping
    tax += invoiceTax
    total += invoiceTotal
    paid += invoicePaid

    const day = dayKey(invoice.created_at)
    const bucket = trend.get(byMonth ? day.slice(0, 7) : day)
    if (bucket) {
      bucket.invoices += 1
      bucket.sales += invoiceSales
      bucket.tax += invoiceTax
      bucket.total += invoiceTotal
    }

    for (const line of linesOf(invoice)) {
      const quantity = netQuantity(line)
      if (!quantity) {
        continue
      }
      const sku = (line.sku ?? line.title ?? "UNKNOWN").toUpperCase()
      const lineSales = quantity * Number(line.unit_price || 0)
      const lineCost = quantity * unitCost(inventoryBySku.get(sku))
      const entry = parts.get(sku) ?? {
        sku,
        title: line.title,
        units: 0,
        sales: 0,
        cost: 0,
      }
      entry.units += quantity
      entry.sales += lineSales
      entry.cost += lineCost
      parts.set(sku, entry)
      units += quantity
      cost += lineCost
    }

    const customerKey = (
      invoice.customer_id ||
      invoice.customer_email ||
      invoice.company_name ||
      invoice.customer_name ||
      "walk-in"
    ).toLowerCase()
    const customer = customers.get(customerKey) ?? {
      name:
        invoice.company_name ||
        invoice.customer_name ||
        invoice.customer_email ||
        "Walk-in customer",
      email: invoice.customer_email ?? null,
      invoices: 0,
      total: 0,
      paid: 0,
    }
    customer.invoices += 1
    customer.total += invoiceTotal
    customer.paid += invoicePaid
    customers.set(customerKey, customer)

    const state = stateCode(
      (invoice.ship_to as { province?: unknown } | null)?.province
    )
    const stateRow = states.get(state) ?? {
      state,
      invoices: 0,
      taxable_sales: 0,
      untaxed_sales: 0,
      tax: 0,
    }
    stateRow.invoices += 1
    if (invoiceTax > 0) {
      stateRow.taxable_sales += invoiceSales + invoiceShipping
    } else {
      stateRow.untaxed_sales += invoiceSales + invoiceShipping
    }
    stateRow.tax += invoiceTax
    states.set(state, stateRow)
  }

  const topParts = [...parts.values()]
    .map((part) => ({
      sku: part.sku,
      title: part.title,
      units: part.units,
      sales: round(part.sales),
      cost: round(part.cost),
      margin: round(part.sales - part.cost),
      margin_pct: pct(part.sales - part.cost, part.sales),
    }))
    .sort((a, b) => b.sales - a.sales)

  // ---- Inventory velocity and stock health ---------------------------------
  const velocity = inventory
    .map((row) => {
      const sold = parts.get(row.sku.toUpperCase())?.units ?? 0
      const perDay = sold / days
      return {
        sku: row.sku,
        title: row.title,
        units_sold: sold,
        per_day: Math.round(perDay * 100) / 100,
        on_hand: row.stocked_quantity,
        days_of_cover:
          perDay > 0 ? Math.round(row.stocked_quantity / perDay) : null,
      }
    })
    .filter((row) => row.units_sold > 0)
    .sort((a, b) => b.units_sold - a.units_sold)

  const deadStock = inventory
    .filter(
      (row) =>
        row.stocked_quantity > 0 && !parts.has(row.sku.toUpperCase())
    )
    .map((row) => ({
      sku: row.sku,
      title: row.title,
      on_hand: row.stocked_quantity,
      cost_value: round(row.stocked_quantity * unitCost(row)),
    }))
    .sort((a, b) => b.cost_value - a.cost_value)

  const reorder = inventory
    .filter(
      (row) =>
        row.reorder_point !== null &&
        row.stocked_quantity <= Number(row.reorder_point)
    )
    .map((row) => ({
      sku: row.sku,
      title: row.title,
      on_hand: row.stocked_quantity,
      reorder_point: Number(row.reorder_point),
    }))
    .sort((a, b) => a.on_hand - b.on_hand)

  // ---- Valuation -----------------------------------------------------------
  const byMake = new Map<
    string,
    {
      make: string
      parts: number
      units: number
      cost_value: number
      landed_value: number
    }
  >()
  let costValue = 0
  let landedValue = 0
  let totalUnits = 0
  for (const row of inventory) {
    const rowCost = row.stocked_quantity * Number(row.cost_price || 0)
    const rowLanded = row.stocked_quantity * unitCost(row)
    costValue += rowCost
    landedValue += rowLanded
    totalUnits += row.stocked_quantity
    const make = row.make || "Unassigned"
    const entry = byMake.get(make) ?? {
      make,
      parts: 0,
      units: 0,
      cost_value: 0,
      landed_value: 0,
    }
    entry.parts += 1
    entry.units += row.stocked_quantity
    entry.cost_value += rowCost
    entry.landed_value += rowLanded
    byMake.set(make, entry)
  }

  return {
    range: { ...range, days, grouped_by: byMonth ? "month" : "day" },
    totals: {
      invoices: invoices.length,
      sales: round(sales),
      shipping: round(shipping),
      tax: round(tax),
      total: round(total),
      paid: round(paid),
      outstanding: round(total - paid),
      units,
      cost: round(cost),
      margin: round(sales - cost),
      margin_pct: pct(sales - cost, sales),
      average_invoice: invoices.length ? round(total / invoices.length) : 0,
    },
    trend: [...trend.values()].map((row) => ({
      period: row.period,
      invoices: row.invoices,
      sales: round(row.sales),
      tax: round(row.tax),
      total: round(row.total),
    })),
    top_parts: topParts.slice(0, 25),
    top_customers: [...customers.values()]
      .map((customer) => ({
        name: customer.name,
        email: customer.email,
        invoices: customer.invoices,
        total: round(customer.total),
        paid: round(customer.paid),
        balance: round(customer.total - customer.paid),
      }))
      .sort((a, b) => b.total - a.total)
      .slice(0, 25),
    tax_by_state: [...states.values()]
      .map((row) => ({
        state: row.state,
        invoices: row.invoices,
        taxable_sales: round(row.taxable_sales),
        untaxed_sales: round(row.untaxed_sales),
        tax: round(row.tax),
      }))
      .sort((a, b) => b.tax - a.tax || b.taxable_sales - a.taxable_sales),
    velocity: velocity.slice(0, 50),
    stock_health: {
      in_stock: inventory.filter(
        (row) => row.stocked_quantity > row.min_stock_level
      ).length,
      low_stock: inventory.filter(
        (row) =>
          row.stocked_quantity > 0 &&
          row.stocked_quantity <= row.min_stock_level
      ).length,
      out_of_stock: inventory.filter((row) => row.stocked_quantity <= 0).length,
      dead_stock_count: deadStock.length,
      dead_stock_value: round(
        deadStock.reduce((sum, row) => sum + row.cost_value, 0)
      ),
      dead_stock: deadStock.slice(0, 50),
      reorder: reorder.slice(0, 50),
    },
    valuation: {
      parts: inventory.length,
      units: totalUnits,
      cost_value: round(costValue),
      landed_value: round(landedValue),
      by_make: [...byMake.values()]
        .map((row) => ({
          ...row,
          cost_value: round(row.cost_value),
          landed_value: round(row.landed_value),
        }))
        .sort((a, b) => b.landed_value - a.landed_value),
    },
  }
}

export type Reports = ReturnType<typeof buildReports>
