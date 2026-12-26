import { defineRouteConfig } from "@medusajs/admin-sdk"
import { DocumentText } from "@medusajs/icons"
import {
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Prompt,
  Select,
  Table,
  Text,
  toast,
} from "@medusajs/ui"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

interface InvoiceLine {
  sku: string | null
  title: string
  quantity: number
  unit_price: number
  total: number
  returned_quantity?: number
}

interface Invoice {
  id: string
  invoice_number: string
  order_id: string
  order_display_id: number | null
  customer_email: string | null
  company_name: string | null
  shipping_total?: number
  total: number
  paid_amount: number
  payment_status: "PENDING" | "PARTIAL" | "PAID" | "REFUNDED" | "VOID"
  due_date: string | null
  created_at: string
  lines?: InvoiceLine[]
}

const statusColor = (
  s: Invoice["payment_status"]
): "green" | "orange" | "blue" | "grey" | "red" => {
  switch (s) {
    case "PAID":
      return "green"
    case "PARTIAL":
      return "blue"
    case "PENDING":
      return "orange"
    default:
      return "grey"
  }
}

const money = (v: number) =>
  `$${(v ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}`

const RecordPaymentPrompt = ({
  invoice,
  onDone,
}: {
  invoice: Invoice
  onDone: () => void
}) => {
  const balance = Math.round((invoice.total - invoice.paid_amount) * 100) / 100
  const [amount, setAmount] = useState(String(balance))
  const [method, setMethod] = useState("CHECK")
  const [reference, setReference] = useState("")
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    try {
      const res = await fetch(`/admin/invoices/${invoice.id}/payments`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          amount: parseFloat(amount),
          method,
          reference: reference || undefined,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || "Failed to record payment")
      }
      toast.success(`Payment recorded on ${invoice.invoice_number}`)
      setOpen(false)
      onDone()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Prompt open={open} onOpenChange={setOpen}>
      <Prompt.Trigger asChild>
        <Button size="small" variant="secondary">
          Record payment
        </Button>
      </Prompt.Trigger>
      <Prompt.Content>
        <Prompt.Header>
          <Prompt.Title>
            Record payment — {invoice.invoice_number}
          </Prompt.Title>
          <Prompt.Description>
            Balance due: {money(balance)}
          </Prompt.Description>
        </Prompt.Header>
        <div className="flex flex-col gap-3 px-6 py-2">
          <Input
            type="number"
            step="0.01"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount"
          />
          <Select value={method} onValueChange={setMethod}>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {["CASH", "CHECK", "CARD", "WIRE", "STRIPE", "OTHER"].map(
                (m) => (
                  <Select.Item key={m} value={m}>
                    {m}
                  </Select.Item>
                )
              )}
            </Select.Content>
          </Select>
          <Input
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="Reference (check #, transaction id...)"
          />
        </div>
        <Prompt.Footer>
          <Prompt.Cancel>Cancel</Prompt.Cancel>
          <Button isLoading={busy} onClick={submit}>
            Record
          </Button>
        </Prompt.Footer>
      </Prompt.Content>
    </Prompt>
  )
}

const AddLinePrompt = ({
  invoice,
  onDone,
}: {
  invoice: Invoice
  onDone: () => void
}) => {
  const [open, setOpen] = useState(false)
  const [sku, setSku] = useState("")
  const [quantity, setQuantity] = useState("1")
  const [tier, setTier] = useState("RETAIL")
  const [quote, setQuote] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const lookup = async () => {
    setBusy(true)
    try {
      const res = await fetch(
        `/admin/warehouse/counter-sale?sku=${encodeURIComponent(sku.trim())}`,
        { credentials: "include" }
      )
      const body = await res.json()
      if (!res.ok) {
        throw new Error(body.message || "Part not found")
      }
      const part = body.part as {
        title: string
        available: number
        prices: Record<string, number>
      }
      setQuote(
        `${part.title} · ${part.available} available · Retail ${money(part.prices.RETAIL)} · Dealer ${money(part.prices.DEALER)} · Distributor ${money(part.prices.DISTRIBUTOR)}`
      )
    } catch (e) {
      setQuote(null)
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const submit = async () => {
    setBusy(true)
    try {
      const res = await fetch(`/admin/invoices/${invoice.id}/lines`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sku: sku.trim(),
          quantity: parseInt(quantity, 10),
          tier,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.message || "Failed to add line")
      }
      toast.success(`Line added to ${invoice.invoice_number}`)
      setOpen(false)
      setSku("")
      setQuote(null)
      onDone()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Prompt open={open} onOpenChange={setOpen}>
      <Prompt.Trigger asChild>
        <Button size="small" variant="secondary">
          Add line
        </Button>
      </Prompt.Trigger>
      <Prompt.Content>
        <Prompt.Header>
          <Prompt.Title>Add line — {invoice.invoice_number}</Prompt.Title>
          <Prompt.Description>
            Deducts stock and adds the part to this invoice.
          </Prompt.Description>
        </Prompt.Header>
        <div className="flex flex-col gap-3 px-6 py-2">
          <div className="flex items-end gap-2">
            <Input
              value={sku}
              onChange={(e) => setSku(e.target.value.toUpperCase())}
              placeholder="Part number"
            />
            <Button
              size="small"
              variant="secondary"
              isLoading={busy}
              disabled={!sku.trim()}
              onClick={lookup}
            >
              Look up
            </Button>
          </div>
          {quote && (
            <Text size="small" className="text-ui-fg-subtle">
              {quote}
            </Text>
          )}
          <Input
            type="number"
            min="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="Quantity"
          />
          <Select value={tier} onValueChange={setTier}>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="RETAIL">Retail</Select.Item>
              <Select.Item value="DEALER">Dealer</Select.Item>
              <Select.Item value="DISTRIBUTOR">Distributor</Select.Item>
            </Select.Content>
          </Select>
        </div>
        <Prompt.Footer>
          <Prompt.Cancel>Cancel</Prompt.Cancel>
          <Button isLoading={busy} disabled={!sku.trim()} onClick={submit}>
            Add line
          </Button>
        </Prompt.Footer>
      </Prompt.Content>
    </Prompt>
  )
}

const FreightChargePrompt = ({
  invoice,
  onDone,
}: {
  invoice: Invoice
  onDone: () => void
}) => {
  const [open, setOpen] = useState(false)
  const [amount, setAmount] = useState(String(invoice.shipping_total ?? 0))
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    try {
      const res = await fetch(`/admin/invoices/${invoice.id}/shipping`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ amount: parseFloat(amount) }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.message || "Failed to set the freight charge")
      }
      toast.success(
        `Shipping on ${invoice.invoice_number} set to ${money(parseFloat(amount))}`
      )
      setOpen(false)
      onDone()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Prompt open={open} onOpenChange={setOpen}>
      <Prompt.Trigger asChild>
        <Button size="small" variant="secondary">
          Freight
        </Button>
      </Prompt.Trigger>
      <Prompt.Content>
        <Prompt.Header>
          <Prompt.Title>
            Freight charge — {invoice.invoice_number}
          </Prompt.Title>
          <Prompt.Description>
            Enter the freight or shipping amount agreed with the customer.
            The invoice total and balance update to match.
          </Prompt.Description>
        </Prompt.Header>
        <div className="flex flex-col gap-3 px-6 py-2">
          <Input
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Shipping amount"
          />
        </div>
        <Prompt.Footer>
          <Prompt.Cancel>Cancel</Prompt.Cancel>
          <Button
            isLoading={busy}
            disabled={amount === "" || Number(amount) < 0}
            onClick={submit}
          >
            Save
          </Button>
        </Prompt.Footer>
      </Prompt.Content>
    </Prompt>
  )
}

const ReturnPrompt = ({
  invoice,
  onDone,
}: {
  invoice: Invoice
  onDone: () => void
}) => {
  const lines = (invoice.lines ?? []).filter(
    (line) =>
      line.sku &&
      Number(line.quantity) - Number(line.returned_quantity ?? 0) > 0
  )
  const [open, setOpen] = useState(false)
  const [sku, setSku] = useState(lines[0]?.sku ?? "")
  const [quantity, setQuantity] = useState("1")
  const [reason, setReason] = useState("Customer return")
  const [condition, setCondition] = useState("RESELLABLE")
  const [restock, setRestock] = useState(true)
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    try {
      const res = await fetch(`/admin/invoices/${invoice.id}/returns`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sku,
          quantity: parseInt(quantity, 10),
          reason,
          item_condition: condition,
          restock,
        }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(body.message || "Failed to record return")
      }
      toast.success(
        `${body.return?.return_number ?? "Return"} recorded on ${invoice.invoice_number}`
      )
      setOpen(false)
      onDone()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  if (!lines.length) {
    return null
  }

  return (
    <Prompt open={open} onOpenChange={setOpen}>
      <Prompt.Trigger asChild>
        <Button size="small" variant="secondary">
          Return
        </Button>
      </Prompt.Trigger>
      <Prompt.Content>
        <Prompt.Header>
          <Prompt.Title>Return — {invoice.invoice_number}</Prompt.Title>
          <Prompt.Description>
            Restock resellable or damaged units and reduce the invoice total.
          </Prompt.Description>
        </Prompt.Header>
        <div className="flex flex-col gap-3 px-6 py-2">
          <Select value={sku} onValueChange={setSku}>
            <Select.Trigger>
              <Select.Value placeholder="Part" />
            </Select.Trigger>
            <Select.Content>
              {lines.map((line, index) => (
                <Select.Item key={`${line.sku}-${index}`} value={line.sku!}>
                  {line.sku} · {line.quantity - (line.returned_quantity ?? 0)}{" "}
                  returnable
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
          <Input
            type="number"
            min="1"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="Quantity"
          />
          <Select value={condition} onValueChange={setCondition}>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="RESELLABLE">Resellable</Select.Item>
              <Select.Item value="DAMAGED">Damaged</Select.Item>
              <Select.Item value="DEFECTIVE">Defective</Select.Item>
            </Select.Content>
          </Select>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={restock}
              onChange={(e) => setRestock(e.target.checked)}
            />
            Add returned items back to inventory
          </label>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason"
          />
        </div>
        <Prompt.Footer>
          <Prompt.Cancel>Cancel</Prompt.Cancel>
          <Button
            isLoading={busy}
            disabled={!sku || !reason.trim()}
            onClick={submit}
          >
            Record return
          </Button>
        </Prompt.Footer>
      </Prompt.Content>
    </Prompt>
  )
}

const InvoicesPage = () => {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<string>("ALL")

  const { data, isLoading } = useQuery({
    queryKey: ["dd-invoices", status],
    queryFn: async () => {
      const qs = status !== "ALL" ? `?status=${status}` : ""
      const res = await fetch(`/admin/invoices${qs}`, {
        credentials: "include",
      })
      if (!res.ok) {
        throw new Error("Failed to load invoices")
      }
      return (await res.json()) as { invoices: Invoice[]; count: number }
    },
  })

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["dd-invoices"] })

  const voidInvoice = async (inv: Invoice) => {
    if (!window.confirm(`Void ${inv.invoice_number}?`)) {
      return
    }
    const res = await fetch(`/admin/invoices/${inv.id}/void`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({}),
    })
    if (res.ok) {
      toast.success(`${inv.invoice_number} voided`)
      refresh()
    } else {
      toast.error("Failed to void invoice")
    }
  }

  const invoices = data?.invoices ?? []
  const outstanding = invoices
    .filter((i) => i.payment_status === "PENDING" || i.payment_status === "PARTIAL")
    .reduce((s, i) => s + (i.total - i.paid_amount), 0)

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h1">Invoices</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Created automatically when an order is fulfilled. Balance
            outstanding: {money(outstanding)}
          </Text>
        </div>
        <Select value={status} onValueChange={setStatus}>
          <Select.Trigger className="w-36">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {["ALL", "PENDING", "PARTIAL", "PAID", "VOID"].map((s) => (
              <Select.Item key={s} value={s}>
                {s === "ALL" ? "All statuses" : s}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
      </div>
      <div className="px-6 py-4">
        {isLoading ? (
          <Text>Loading…</Text>
        ) : invoices.length === 0 ? (
          <Text className="text-ui-fg-subtle">No invoices.</Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Invoice</Table.HeaderCell>
                <Table.HeaderCell>Order</Table.HeaderCell>
                <Table.HeaderCell>Customer</Table.HeaderCell>
                <Table.HeaderCell>Total</Table.HeaderCell>
                <Table.HeaderCell>Paid</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell>Actions</Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {invoices.map((inv) => (
                <Table.Row key={inv.id}>
                  <Table.Cell>
                    <Text size="small" weight="plus">
                      {inv.invoice_number}
                    </Text>
                    <Text size="xsmall" className="text-ui-fg-subtle">
                      {new Date(inv.created_at).toLocaleDateString()}
                      {(inv.lines ?? []).length
                        ? ` · ${(inv.lines ?? [])
                              .map((line) => {
                                const returned = Number(
                                  line.returned_quantity ?? 0
                                )
                                const label = `${line.sku ?? line.title} × ${line.quantity}`
                                return returned
                                  ? `${label} (${returned} returned)`
                                  : label
                              })
                            .join(", ")}`
                        : ""}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <a
                      href={`/app/orders/${inv.order_id}`}
                      className="text-ui-fg-interactive hover:underline"
                    >
                      #{inv.order_display_id ?? "—"}
                    </a>
                  </Table.Cell>
                  <Table.Cell>
                    <Text size="small">
                      {inv.company_name || inv.customer_email || "—"}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>{money(inv.total)}</Table.Cell>
                  <Table.Cell>{money(inv.paid_amount)}</Table.Cell>
                  <Table.Cell>
                    <Badge size="2xsmall" color={statusColor(inv.payment_status)}>
                      {inv.payment_status}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    <div className="flex items-center gap-2">
                      <a
                        href={`/admin/invoices/${inv.id}/pdf`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Button size="small" variant="transparent">
                          PDF
                        </Button>
                      </a>
                      {(inv.payment_status === "PENDING" ||
                        inv.payment_status === "PARTIAL") && (
                        <RecordPaymentPrompt invoice={inv} onDone={refresh} />
                      )}
                      {inv.payment_status !== "VOID" &&
                        inv.payment_status !== "REFUNDED" && (
                          <AddLinePrompt invoice={inv} onDone={refresh} />
                        )}
                      {inv.payment_status !== "VOID" &&
                        inv.payment_status !== "REFUNDED" && (
                          <FreightChargePrompt invoice={inv} onDone={refresh} />
                        )}
                      {inv.payment_status !== "VOID" && (
                        <ReturnPrompt invoice={inv} onDone={refresh} />
                      )}
                      {inv.payment_status !== "VOID" && (
                        <Button
                          size="small"
                          variant="transparent"
                          onClick={() => voidInvoice(inv)}
                        >
                          Void
                        </Button>
                      )}
                    </div>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </div>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Invoices",
  icon: DocumentText,
})

export default InvoicesPage
