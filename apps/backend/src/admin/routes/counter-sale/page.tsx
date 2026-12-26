import { defineRouteConfig } from "@medusajs/admin-sdk"
import { ShoppingCart } from "@medusajs/icons"
import {
  Button,
  Container,
  Heading,
  Input,
  Label,
  Select,
  Text,
  toast,
} from "@medusajs/ui"
import { useRef, useState } from "react"

type Tier = "RETAIL" | "DEALER" | "DISTRIBUTOR"
type PayMethod = "CASH" | "CHECK" | "CARD" | "INVOICE"

interface PartQuote {
  sku: string
  title: string
  available: number
  prices: Record<Tier, number>
}

interface Receipt {
  sku: string
  title: string
  quantity: number
  tier: Tier
  unit_price: number
  payment_method: PayMethod
  display_id: number | null
  order_id: string
  invoice_id: string | null
  invoice_number: string | null
  payment_status: string | null
  duplicate: boolean
}

interface RepeatWarning {
  message: string
}

const money = (value: number) =>
  `$${value.toLocaleString("en-US", { minimumFractionDigits: 2 })}`

const newSaleKey = () =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `${Date.now()}-${Math.random().toString(36).slice(2)}`

const CounterSalePage = () => {
  const [sku, setSku] = useState("")
  const [part, setPart] = useState<PartQuote | null>(null)
  const [quantity, setQuantity] = useState("1")
  const [tier, setTier] = useState<Tier>("RETAIL")
  const [payment, setPayment] = useState<PayMethod>("CASH")
  const [customerName, setCustomerName] = useState("")
  const [customerEmail, setCustomerEmail] = useState("")
  const [reference, setReference] = useState("")
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState<Receipt | null>(null)
  const [repeat, setRepeat] = useState<RepeatWarning | null>(null)
  // One key per sale attempt. The server returns the existing sale when the
  // same key arrives twice, so a double click cannot create two invoices.
  const saleKey = useRef<string>(newSaleKey())
  // Blocks a second click before React has re-rendered the disabled button.
  const submitting = useRef(false)

  const startNewSale = () => {
    saleKey.current = newSaleKey()
    setSku("")
    setPart(null)
    setQuantity("1")
    setTier("RETAIL")
    setPayment("CASH")
    setCustomerName("")
    setCustomerEmail("")
    setReference("")
    setReceipt(null)
    setRepeat(null)
  }

  const lookup = async () => {
    setBusy(true)
    setRepeat(null)
    try {
      const res = await fetch(
        `/admin/warehouse/counter-sale?sku=${encodeURIComponent(sku.trim())}`,
        { credentials: "include" }
      )
      const body = await res.json()
      if (!res.ok) {
        throw new Error(body.message || "Part not found")
      }
      setPart(body.part)
    } catch (e) {
      setPart(null)
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const sell = async (allowRepeat: boolean) => {
    if (!part || submitting.current) {
      return
    }
    submitting.current = true
    setBusy(true)
    try {
      const res = await fetch(`/admin/warehouse/counter-sale`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sku: part.sku,
          quantity: parseInt(quantity, 10),
          tier,
          payment_method: payment,
          customer_name: customerName || undefined,
          customer_email: customerEmail || undefined,
          reference: reference || undefined,
          sale_key: saleKey.current,
          allow_repeat: allowRepeat,
        }),
      })
      const body = await res.json()
      if (res.status === 409 && body.type === "possible_duplicate") {
        setRepeat({ message: body.message })
        return
      }
      if (!res.ok) {
        throw new Error(body.message || "Sale failed")
      }
      setRepeat(null)
      setReceipt({
        sku: body.sku,
        title: part.title,
        quantity: body.quantity,
        tier: body.tier,
        unit_price: body.unit_price,
        payment_method: body.payment_method,
        display_id: body.display_id ?? null,
        order_id: body.order_id,
        invoice_id: body.invoice?.id ?? null,
        invoice_number: body.invoice?.invoice_number ?? null,
        payment_status: body.invoice?.payment_status ?? null,
        duplicate: body.duplicate === true,
      })
      if (body.duplicate) {
        toast.info("This sale was already recorded. No new invoice was made.")
      } else {
        toast.success("Counter sale recorded")
      }
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      submitting.current = false
      setBusy(false)
    }
  }

  const unit = part?.prices[tier] ?? 0
  const qty = parseInt(quantity, 10) || 0

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h1">Counter sale</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          Walk-in and phone sales. Choose retail, dealer, or distributor
          pricing, then take cash, check, card, or invoice.
        </Text>
      </div>

      {receipt ? (
        <div
          className="flex flex-col gap-4 px-6 py-4 max-w-xl"
          data-testid="counter-sale-receipt"
        >
          <div>
            <Heading level="h2">Sale complete</Heading>
            <Text size="small" className="text-ui-fg-subtle">
              {receipt.duplicate
                ? "This sale had already been recorded, so no second invoice was created."
                : "One order and one invoice were created for this sale."}
            </Text>
          </div>
          <div className="flex flex-col gap-1">
            <Text weight="plus">{receipt.title}</Text>
            <Text size="small">
              {receipt.quantity} × {receipt.sku} at {money(receipt.unit_price)}{" "}
              ({receipt.tier.toLowerCase()}) · Total{" "}
              {money(receipt.unit_price * receipt.quantity)}
            </Text>
            <Text size="small">
              Order #{receipt.display_id ?? "—"}
              {receipt.invoice_number
                ? ` · Invoice ${receipt.invoice_number}`
                : " · Invoice is still being created"}
              {receipt.payment_status ? ` · ${receipt.payment_status}` : ""}
            </Text>
          </div>
          <div className="flex items-center gap-2">
            <Button onClick={startNewSale}>New sale</Button>
            {receipt.invoice_id && (
              <a
                href={`/admin/invoices/${receipt.invoice_id}/pdf`}
                target="_blank"
                rel="noreferrer"
              >
                <Button variant="secondary">Invoice PDF</Button>
              </a>
            )}
            <a href={`/app/orders/${receipt.order_id}`}>
              <Button variant="transparent">View order</Button>
            </a>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 px-6 py-4 max-w-xl">
          <div className="flex items-end gap-2">
            <div className="flex-1">
              <Label>Part number</Label>
              <Input
                value={sku}
                onChange={(e) => setSku(e.target.value.toUpperCase())}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && sku.trim() && !busy) {
                    lookup()
                  }
                }}
                placeholder="DD-V-22488372"
              />
            </div>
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

          {part && (
            <>
              <div>
                <Text weight="plus">{part.title}</Text>
                <Text size="small" className="text-ui-fg-subtle">
                  {part.sku} · {part.available} available · Retail{" "}
                  {money(part.prices.RETAIL)} · Dealer{" "}
                  {money(part.prices.DEALER)} · Distributor{" "}
                  {money(part.prices.DISTRIBUTOR)}
                </Text>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <Label>Quantity</Label>
                  <Input
                    type="number"
                    min="1"
                    value={quantity}
                    onChange={(e) => {
                      setQuantity(e.target.value)
                      setRepeat(null)
                    }}
                  />
                </div>
                <div>
                  <Label>Price tier</Label>
                  <Select
                    value={tier}
                    onValueChange={(value) => setTier(value as Tier)}
                  >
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
                <div>
                  <Label>Payment</Label>
                  <Select
                    value={payment}
                    onValueChange={(value) => setPayment(value as PayMethod)}
                  >
                    <Select.Trigger>
                      <Select.Value />
                    </Select.Trigger>
                    <Select.Content>
                      <Select.Item value="CASH">Cash</Select.Item>
                      <Select.Item value="CHECK">Check</Select.Item>
                      <Select.Item value="CARD">Card</Select.Item>
                      <Select.Item value="INVOICE">Invoice</Select.Item>
                    </Select.Content>
                  </Select>
                </div>
                <div>
                  <Label>Reference</Label>
                  <Input
                    value={reference}
                    onChange={(e) => setReference(e.target.value)}
                    placeholder="Check # or card last 4"
                  />
                </div>
              </div>
              <div>
                <Label>Customer name</Label>
                <Input
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Walk-in customer"
                />
              </div>
              <div>
                <Label>Customer email</Label>
                <Input
                  value={customerEmail}
                  onChange={(e) => {
                    setCustomerEmail(e.target.value)
                    setRepeat(null)
                  }}
                  placeholder="Optional"
                />
              </div>
              <Text weight="plus">
                Total {money(unit * qty)} · pickup at the Detroit counter
              </Text>

              {repeat ? (
                <div
                  className="flex flex-col gap-3 rounded-md border border-ui-border-error bg-ui-bg-subtle p-4"
                  data-testid="counter-sale-repeat-warning"
                >
                  <Text weight="plus">This looks like a repeat sale</Text>
                  <Text size="small">
                    {repeat.message} Only continue if the customer is buying
                    it again.
                  </Text>
                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      disabled={busy}
                      onClick={() => setRepeat(null)}
                    >
                      Cancel
                    </Button>
                    <Button
                      variant="danger"
                      isLoading={busy}
                      onClick={() => sell(true)}
                    >
                      Sell again
                    </Button>
                  </div>
                </div>
              ) : (
                <Button
                  isLoading={busy}
                  disabled={busy || qty <= 0 || qty > part.available}
                  onClick={() => sell(false)}
                >
                  Complete sale
                </Button>
              )}
            </>
          )}
        </div>
      )}
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Counter sale",
  icon: ShoppingCart,
})

export default CounterSalePage
