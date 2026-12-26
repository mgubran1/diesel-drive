import { defineRouteConfig } from "@medusajs/admin-sdk"
import { ChartBar } from "@medusajs/icons"
import {
  Button,
  Container,
  Heading,
  Input,
  Select,
  Table,
  Tabs,
  Text,
} from "@medusajs/ui"
import { useQuery } from "@tanstack/react-query"
import { ReactNode, useState } from "react"

interface Reports {
  range: { from: string; to: string; days: number; grouped_by: string }
  totals: {
    invoices: number
    sales: number
    shipping: number
    tax: number
    total: number
    paid: number
    outstanding: number
    units: number
    cost: number
    margin: number
    margin_pct: number
    average_invoice: number
  }
  trend: {
    period: string
    invoices: number
    sales: number
    tax: number
    total: number
  }[]
  top_parts: {
    sku: string
    title: string
    units: number
    sales: number
    cost: number
    margin: number
    margin_pct: number
  }[]
  top_customers: {
    name: string
    email: string | null
    invoices: number
    total: number
    paid: number
    balance: number
  }[]
  tax_by_state: {
    state: string
    invoices: number
    taxable_sales: number
    untaxed_sales: number
    tax: number
  }[]
  velocity: {
    sku: string
    title: string
    units_sold: number
    per_day: number
    on_hand: number
    days_of_cover: number | null
  }[]
  stock_health: {
    in_stock: number
    low_stock: number
    out_of_stock: number
    dead_stock_count: number
    dead_stock_value: number
    dead_stock: {
      sku: string
      title: string
      on_hand: number
      cost_value: number
    }[]
    reorder: {
      sku: string
      title: string
      on_hand: number
      reorder_point: number
    }[]
  }
  valuation: {
    parts: number
    units: number
    cost_value: number
    landed_value: number
    by_make: {
      make: string
      parts: number
      units: number
      cost_value: number
      landed_value: number
    }[]
  }
}

const money = (v: number) =>
  `$${(v ?? 0).toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`

const isoDay = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate()
  ).padStart(2, "0")}`

const daysAgo = (n: number) => {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return d
}

const PRESETS: Record<string, { label: string; from: () => Date }> = {
  "7": { label: "Last 7 days", from: () => daysAgo(6) },
  "30": { label: "Last 30 days", from: () => daysAgo(29) },
  "90": { label: "Last 90 days", from: () => daysAgo(89) },
  "365": { label: "Last 12 months", from: () => daysAgo(364) },
  ytd: {
    label: "This year",
    from: () => new Date(new Date().getFullYear(), 0, 1),
  },
}

/** Download rows as a CSV file that opens in Excel. */
const downloadCsv = (name: string, rows: Record<string, unknown>[]) => {
  if (!rows.length) {
    return
  }
  const headers = Object.keys(rows[0])
  const cell = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value)
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
  }
  const csv = [
    headers.join(","),
    ...rows.map((row) => headers.map((h) => cell(row[h])).join(",")),
  ].join("\n")
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }))
  const link = document.createElement("a")
  link.href = url
  link.download = name
  link.click()
  URL.revokeObjectURL(url)
}

const Card = ({
  label,
  value,
  note,
}: {
  label: string
  value: string
  note?: string
}) => (
  <div className="rounded-lg border border-ui-border-base bg-ui-bg-base px-4 py-3">
    <Text size="xsmall" className="text-ui-fg-subtle">
      {label}
    </Text>
    <Text size="xlarge" weight="plus">
      {value}
    </Text>
    {note && (
      <Text size="xsmall" className="text-ui-fg-subtle">
        {note}
      </Text>
    )}
  </div>
)

const Section = ({
  title,
  note,
  onExport,
  children,
}: {
  title: string
  note?: string
  onExport?: () => void
  children: ReactNode
}) => (
  <div className="flex flex-col gap-2">
    <div className="flex items-end justify-between gap-4">
      <div>
        <Heading level="h2">{title}</Heading>
        {note && (
          <Text size="small" className="text-ui-fg-subtle">
            {note}
          </Text>
        )}
      </div>
      {onExport && (
        <Button size="small" variant="secondary" onClick={onExport}>
          Export CSV
        </Button>
      )}
    </div>
    {children}
  </div>
)

const Empty = ({ children }: { children: ReactNode }) => (
  <Text size="small" className="text-ui-fg-subtle py-4">
    {children}
  </Text>
)

/** Bar per period, scaled to the busiest period in the range. */
const TrendChart = ({ trend }: { trend: Reports["trend"] }) => {
  const peak = Math.max(...trend.map((row) => row.total), 0)
  if (!peak) {
    return <Empty>No sales in this date range.</Empty>
  }
  return (
    <div
      className="flex h-40 items-end gap-px rounded-lg border border-ui-border-base bg-ui-bg-subtle px-3 pt-3"
      data-testid="sales-trend-chart"
    >
      {trend.map((row) => (
        <div
          key={row.period}
          className="flex h-full flex-1 items-end"
          title={`${row.period}: ${money(row.total)} on ${row.invoices} invoice${row.invoices === 1 ? "" : "s"}`}
        >
          <div
            className="w-full rounded-t bg-ui-fg-interactive"
            style={{
              height: `${Math.max(row.total > 0 ? 2 : 0, (row.total / peak) * 100)}%`,
            }}
          />
        </div>
      ))}
    </div>
  )
}

const ReportsPage = () => {
  const [preset, setPreset] = useState("30")
  const [from, setFrom] = useState(isoDay(PRESETS["30"].from()))
  const [to, setTo] = useState(isoDay(new Date()))

  const choosePreset = (key: string) => {
    setPreset(key)
    if (PRESETS[key]) {
      setFrom(isoDay(PRESETS[key].from()))
      setTo(isoDay(new Date()))
    }
  }

  const { data, isLoading, error } = useQuery({
    queryKey: ["dd-reports", from, to],
    enabled: !!from && !!to && from <= to,
    queryFn: async () => {
      const res = await fetch(`/admin/reports?from=${from}&to=${to}`, {
        credentials: "include",
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.message || "Failed to load reports")
      }
      return body.reports as Reports
    },
  })

  const r = data
  const stamp = `${from}_to_${to}`

  return (
    <Container className="divide-y p-0">
      <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4">
        <div>
          <Heading level="h1">Reports</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Sales come from invoices (online orders and counter sales).
            Voided invoices are left out and returns are subtracted.
          </Text>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={preset} onValueChange={choosePreset}>
            <Select.Trigger className="w-40">
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {Object.entries(PRESETS).map(([key, p]) => (
                <Select.Item key={key} value={key}>
                  {p.label}
                </Select.Item>
              ))}
              <Select.Item value="custom">Custom dates</Select.Item>
            </Select.Content>
          </Select>
          <Input
            type="date"
            value={from}
            max={to}
            onChange={(e) => {
              setPreset("custom")
              setFrom(e.target.value)
            }}
            className="w-40"
            aria-label="From date"
          />
          <Input
            type="date"
            value={to}
            min={from}
            onChange={(e) => {
              setPreset("custom")
              setTo(e.target.value)
            }}
            className="w-40"
            aria-label="To date"
          />
        </div>
      </div>

      {isLoading || !r ? (
        <div className="px-6 py-6">
          <Text className={error ? "text-ui-fg-error" : undefined}>
            {error ? (error as Error).message : "Loading…"}
          </Text>
        </div>
      ) : (
        <div className="px-6 py-4">
          <div
            className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4"
            data-testid="report-cards"
          >
            <Card
              label="Parts sales"
              value={money(r.totals.sales)}
              note={`${r.totals.invoices} invoices · ${r.totals.units} units`}
            />
            <Card
              label="Gross margin"
              value={money(r.totals.margin)}
              note={`${r.totals.margin_pct}% of parts sales`}
            />
            <Card
              label="Sales tax collected"
              value={money(r.totals.tax)}
              note={`Shipping billed ${money(r.totals.shipping)}`}
            />
            <Card
              label="Unpaid balance"
              value={money(r.totals.outstanding)}
              note={`Average invoice ${money(r.totals.average_invoice)}`}
            />
          </div>

          <Tabs defaultValue="sales">
            <Tabs.List>
              <Tabs.Trigger value="sales">Sales</Tabs.Trigger>
              <Tabs.Trigger value="parts">Parts and margin</Tabs.Trigger>
              <Tabs.Trigger value="customers">Customers</Tabs.Trigger>
              <Tabs.Trigger value="inventory">Inventory</Tabs.Trigger>
              <Tabs.Trigger value="tax">Sales tax</Tabs.Trigger>
            </Tabs.List>

            <Tabs.Content value="sales" className="flex flex-col gap-6 pt-4">
              <Section
                title="Sales trend"
                note={`Invoice totals per ${r.range.grouped_by}, ${r.range.from} to ${r.range.to}.`}
                onExport={() => downloadCsv(`sales-trend_${stamp}.csv`, r.trend)}
              >
                <TrendChart trend={r.trend} />
                <Table>
                  <Table.Header>
                    <Table.Row>
                      <Table.HeaderCell>
                        {r.range.grouped_by === "month" ? "Month" : "Day"}
                      </Table.HeaderCell>
                      <Table.HeaderCell>Invoices</Table.HeaderCell>
                      <Table.HeaderCell>Parts sales</Table.HeaderCell>
                      <Table.HeaderCell>Tax</Table.HeaderCell>
                      <Table.HeaderCell>Total</Table.HeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {r.trend
                      .filter((row) => row.invoices > 0)
                      .reverse()
                      .map((row) => (
                        <Table.Row key={row.period}>
                          <Table.Cell>{row.period}</Table.Cell>
                          <Table.Cell>{row.invoices}</Table.Cell>
                          <Table.Cell>{money(row.sales)}</Table.Cell>
                          <Table.Cell>{money(row.tax)}</Table.Cell>
                          <Table.Cell>{money(row.total)}</Table.Cell>
                        </Table.Row>
                      ))}
                  </Table.Body>
                </Table>
              </Section>
            </Tabs.Content>

            <Tabs.Content value="parts" className="flex flex-col gap-6 pt-4">
              <Section
                title="Top parts"
                note="Margin uses average landed cost, or purchase cost when no shipment has been received."
                onExport={() =>
                  downloadCsv(`top-parts_${stamp}.csv`, r.top_parts)
                }
              >
                {r.top_parts.length === 0 ? (
                  <Empty>No parts sold in this date range.</Empty>
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.HeaderCell>Part #</Table.HeaderCell>
                        <Table.HeaderCell>Name</Table.HeaderCell>
                        <Table.HeaderCell>Units</Table.HeaderCell>
                        <Table.HeaderCell>Sales</Table.HeaderCell>
                        <Table.HeaderCell>Cost</Table.HeaderCell>
                        <Table.HeaderCell>Margin</Table.HeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {r.top_parts.map((part) => (
                        <Table.Row key={part.sku}>
                          <Table.Cell>
                            <Text size="small" weight="plus" className="font-mono">
                              {part.sku}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Text size="small" className="max-w-72 truncate">
                              {part.title}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>{part.units}</Table.Cell>
                          <Table.Cell>{money(part.sales)}</Table.Cell>
                          <Table.Cell>{money(part.cost)}</Table.Cell>
                          <Table.Cell>
                            {money(part.margin)} ({part.margin_pct}%)
                          </Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </Section>
            </Tabs.Content>

            <Tabs.Content value="customers" className="flex flex-col gap-6 pt-4">
              <Section
                title="Top customers"
                onExport={() =>
                  downloadCsv(`top-customers_${stamp}.csv`, r.top_customers)
                }
              >
                {r.top_customers.length === 0 ? (
                  <Empty>No customers invoiced in this date range.</Empty>
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.HeaderCell>Customer</Table.HeaderCell>
                        <Table.HeaderCell>Invoices</Table.HeaderCell>
                        <Table.HeaderCell>Billed</Table.HeaderCell>
                        <Table.HeaderCell>Paid</Table.HeaderCell>
                        <Table.HeaderCell>Balance</Table.HeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {r.top_customers.map((customer) => (
                        <Table.Row key={`${customer.name}-${customer.email}`}>
                          <Table.Cell>
                            <Text size="small" weight="plus">
                              {customer.name}
                            </Text>
                            {customer.email && customer.email !== customer.name && (
                              <Text size="xsmall" className="text-ui-fg-subtle">
                                {customer.email}
                              </Text>
                            )}
                          </Table.Cell>
                          <Table.Cell>{customer.invoices}</Table.Cell>
                          <Table.Cell>{money(customer.total)}</Table.Cell>
                          <Table.Cell>{money(customer.paid)}</Table.Cell>
                          <Table.Cell>{money(customer.balance)}</Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </Section>
            </Tabs.Content>

            <Tabs.Content value="inventory" className="flex flex-col gap-6 pt-4">
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <Card
                  label="Inventory at cost"
                  value={money(r.valuation.cost_value)}
                  note={`${r.valuation.parts} parts · ${r.valuation.units} units`}
                />
                <Card
                  label="Inventory at landed cost"
                  value={money(r.valuation.landed_value)}
                  note="Includes freight, customs, and fees"
                />
                <Card
                  label="Stock health"
                  value={`${r.stock_health.in_stock} in stock`}
                  note={`${r.stock_health.low_stock} low · ${r.stock_health.out_of_stock} out`}
                />
                <Card
                  label="Not selling"
                  value={money(r.stock_health.dead_stock_value)}
                  note={`${r.stock_health.dead_stock_count} parts with stock and no sales in range`}
                />
              </div>

              <Section
                title="Valuation by make"
                note="Stock on hand today."
                onExport={() =>
                  downloadCsv(`valuation-by-make_${to}.csv`, r.valuation.by_make)
                }
              >
                <Table>
                  <Table.Header>
                    <Table.Row>
                      <Table.HeaderCell>Make</Table.HeaderCell>
                      <Table.HeaderCell>Parts</Table.HeaderCell>
                      <Table.HeaderCell>Units</Table.HeaderCell>
                      <Table.HeaderCell>At cost</Table.HeaderCell>
                      <Table.HeaderCell>At landed cost</Table.HeaderCell>
                    </Table.Row>
                  </Table.Header>
                  <Table.Body>
                    {r.valuation.by_make.map((row) => (
                      <Table.Row key={row.make}>
                        <Table.Cell>{row.make}</Table.Cell>
                        <Table.Cell>{row.parts}</Table.Cell>
                        <Table.Cell>{row.units}</Table.Cell>
                        <Table.Cell>{money(row.cost_value)}</Table.Cell>
                        <Table.Cell>{money(row.landed_value)}</Table.Cell>
                      </Table.Row>
                    ))}
                  </Table.Body>
                </Table>
              </Section>

              <Section
                title="Inventory velocity"
                note="Units sold in the date range and how long the stock on hand lasts at that pace."
                onExport={() =>
                  downloadCsv(`inventory-velocity_${stamp}.csv`, r.velocity)
                }
              >
                {r.velocity.length === 0 ? (
                  <Empty>No parts sold in this date range.</Empty>
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.HeaderCell>Part #</Table.HeaderCell>
                        <Table.HeaderCell>Name</Table.HeaderCell>
                        <Table.HeaderCell>Sold</Table.HeaderCell>
                        <Table.HeaderCell>Per day</Table.HeaderCell>
                        <Table.HeaderCell>On hand</Table.HeaderCell>
                        <Table.HeaderCell>Days of stock</Table.HeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {r.velocity.map((row) => (
                        <Table.Row key={row.sku}>
                          <Table.Cell>
                            <Text size="small" weight="plus" className="font-mono">
                              {row.sku}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Text size="small" className="max-w-72 truncate">
                              {row.title}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>{row.units_sold}</Table.Cell>
                          <Table.Cell>{row.per_day}</Table.Cell>
                          <Table.Cell>{row.on_hand}</Table.Cell>
                          <Table.Cell>{row.days_of_cover ?? "—"}</Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </Section>

              <Section
                title="Reorder list"
                note="Parts at or below their reorder point."
                onExport={() =>
                  downloadCsv(`reorder-list_${to}.csv`, r.stock_health.reorder)
                }
              >
                {r.stock_health.reorder.length === 0 ? (
                  <Empty>Nothing is at its reorder point.</Empty>
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.HeaderCell>Part #</Table.HeaderCell>
                        <Table.HeaderCell>Name</Table.HeaderCell>
                        <Table.HeaderCell>On hand</Table.HeaderCell>
                        <Table.HeaderCell>Reorder point</Table.HeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {r.stock_health.reorder.map((row) => (
                        <Table.Row key={row.sku}>
                          <Table.Cell>
                            <Text size="small" weight="plus" className="font-mono">
                              {row.sku}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Text size="small" className="max-w-72 truncate">
                              {row.title}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>{row.on_hand}</Table.Cell>
                          <Table.Cell>{row.reorder_point}</Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </Section>

              <Section
                title="Stock that is not selling"
                note="Parts with stock on hand and no sales in the date range."
                onExport={() =>
                  downloadCsv(
                    `not-selling_${stamp}.csv`,
                    r.stock_health.dead_stock
                  )
                }
              >
                {r.stock_health.dead_stock.length === 0 ? (
                  <Empty>Every stocked part sold in this date range.</Empty>
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.HeaderCell>Part #</Table.HeaderCell>
                        <Table.HeaderCell>Name</Table.HeaderCell>
                        <Table.HeaderCell>On hand</Table.HeaderCell>
                        <Table.HeaderCell>Value</Table.HeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {r.stock_health.dead_stock.map((row) => (
                        <Table.Row key={row.sku}>
                          <Table.Cell>
                            <Text size="small" weight="plus" className="font-mono">
                              {row.sku}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>
                            <Text size="small" className="max-w-72 truncate">
                              {row.title}
                            </Text>
                          </Table.Cell>
                          <Table.Cell>{row.on_hand}</Table.Cell>
                          <Table.Cell>{money(row.cost_value)}</Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </Section>
            </Tabs.Content>

            <Tabs.Content value="tax" className="flex flex-col gap-6 pt-4">
              <Section
                title="Sales tax by state"
                note="Tax collected on invoices, by ship-to state. Rates and filing are handled in Stripe Tax; use this to check Stripe's figures against your invoices."
                onExport={() =>
                  downloadCsv(`sales-tax-by-state_${stamp}.csv`, r.tax_by_state)
                }
              >
                {r.tax_by_state.length === 0 ? (
                  <Empty>No invoices in this date range.</Empty>
                ) : (
                  <Table>
                    <Table.Header>
                      <Table.Row>
                        <Table.HeaderCell>State</Table.HeaderCell>
                        <Table.HeaderCell>Invoices</Table.HeaderCell>
                        <Table.HeaderCell>Taxed sales</Table.HeaderCell>
                        <Table.HeaderCell>Untaxed sales</Table.HeaderCell>
                        <Table.HeaderCell>Tax collected</Table.HeaderCell>
                      </Table.Row>
                    </Table.Header>
                    <Table.Body>
                      {r.tax_by_state.map((row) => (
                        <Table.Row key={row.state}>
                          <Table.Cell>{row.state}</Table.Cell>
                          <Table.Cell>{row.invoices}</Table.Cell>
                          <Table.Cell>{money(row.taxable_sales)}</Table.Cell>
                          <Table.Cell>{money(row.untaxed_sales)}</Table.Cell>
                          <Table.Cell>{money(row.tax)}</Table.Cell>
                        </Table.Row>
                      ))}
                    </Table.Body>
                  </Table>
                )}
              </Section>
            </Tabs.Content>
          </Tabs>
        </div>
      )}
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Reports",
  icon: ChartBar,
})

export default ReportsPage
