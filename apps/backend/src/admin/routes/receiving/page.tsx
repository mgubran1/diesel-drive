import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Truck } from "@medusajs/icons"
import {
  Badge,
  Button,
  Container,
  Drawer,
  Heading,
  Input,
  Select,
  Table,
  Text,
  toast,
} from "@medusajs/ui"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

interface ShipmentFee {
  id: string
  fee_type: string
  fee_name: string
  amount: number
}

interface ShipmentItem {
  id: string
  part_sku: string
  item_name: string
  ordered_qty: number
  received_qty: number
  damaged_qty: number
  unit_fob_price: number
  total_fob_value: number
  allocated_fees: number
  unit_landed_cost: number
  status: string
}

interface Shipment {
  id: string
  shipment_type: "IMPORT" | "DOMESTIC"
  shipment_number: string
  container_number: string | null
  supplier_name: string | null
  carrier_name: string | null
  status: string
  currency: string
  total_fob_value: number
  total_fees: number
  total_landed_cost: number
  created_at: string
  fees?: ShipmentFee[]
  items?: ShipmentItem[]
}

const money = (v: number | null | undefined) =>
  v === null || v === undefined ? "—" : `$${Number(v).toFixed(2)}`

const STATUSES = [
  "DRAFT",
  "PENDING",
  "PICKED_UP",
  "IN_TRANSIT",
  "AT_PORT",
  "CUSTOMS",
  "OUT_FOR_DELIVERY",
  "DELIVERED",
  "CLOSED",
]

const FEE_TYPES = [
  "CUSTOMS",
  "FREIGHT",
  "DELIVERY",
  "BROKERAGE",
  "WIRE",
  "DEMURRAGE",
  "STORAGE",
  "INSURANCE",
  "INSPECTION",
  "OTHER",
]

const api = async (path: string, init?: RequestInit) => {
  const res = await fetch(path, {
    credentials: "include",
    headers: { "content-type": "application/json" },
    ...init,
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(body.message || `Request failed (${res.status})`)
  }
  return body
}

const ShipmentDetail = ({
  shipmentId,
  onChanged,
}: {
  shipmentId: string
  onChanged: () => void
}) => {
  const queryClient = useQueryClient()
  const { data } = useQuery({
    queryKey: ["shipment", shipmentId],
    queryFn: async () =>
      (await api(`/admin/warehouse/shipments/${shipmentId}`)) as {
        shipment: Shipment
      },
  })
  const [feeName, setFeeName] = useState("")
  const [feeType, setFeeType] = useState("FREIGHT")
  const [feeAmount, setFeeAmount] = useState("")
  const [itemSku, setItemSku] = useState("")
  const [itemQty, setItemQty] = useState("")
  const [itemFob, setItemFob] = useState("")
  const [allocMethod, setAllocMethod] = useState("VALUE")
  const [receiveQty, setReceiveQty] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)

  const shipment = data?.shipment
  if (!shipment) {
    return <Text>Loading…</Text>
  }

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["shipment", shipmentId] })
    onChanged()
  }

  const guard = async (fn: () => Promise<void>) => {
    setBusy(true)
    try {
      await fn()
      refresh()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="flex items-center gap-3">
        <Badge size="2xsmall">{shipment.shipment_type}</Badge>
        <Select
          size="small"
          value={shipment.status}
          onValueChange={(status) =>
            guard(async () => {
              await api(`/admin/warehouse/shipments/${shipmentId}`, {
                method: "POST",
                body: JSON.stringify({ status }),
              })
              toast.success(`Status: ${status}`)
            })
          }
        >
          <Select.Trigger className="w-44">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            {STATUSES.map((s) => (
              <Select.Item key={s} value={s}>
                {s}
              </Select.Item>
            ))}
          </Select.Content>
        </Select>
        <Text size="small" className="text-ui-fg-subtle">
          FOB {money(shipment.total_fob_value)} · Fees{" "}
          {money(shipment.total_fees)} · Landed{" "}
          {money(shipment.total_landed_cost)}
        </Text>
      </div>

      {/* Items */}
      <div>
        <Heading level="h3" className="mb-2">
          Items
        </Heading>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Part #</Table.HeaderCell>
              <Table.HeaderCell>Ordered</Table.HeaderCell>
              <Table.HeaderCell>Received</Table.HeaderCell>
              <Table.HeaderCell>FOB/unit</Table.HeaderCell>
              <Table.HeaderCell>Landed/unit</Table.HeaderCell>
              <Table.HeaderCell>Receive now</Table.HeaderCell>
              <Table.HeaderCell></Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {(shipment.items ?? []).map((item) => (
              <Table.Row key={item.id}>
                <Table.Cell>
                  <Text size="small" className="font-mono">
                    {item.part_sku}
                  </Text>
                </Table.Cell>
                <Table.Cell>{item.ordered_qty}</Table.Cell>
                <Table.Cell>
                  {item.received_qty}
                  {item.damaged_qty ? ` (${item.damaged_qty} dmg)` : ""}
                </Table.Cell>
                <Table.Cell>{money(item.unit_fob_price)}</Table.Cell>
                <Table.Cell>{money(item.unit_landed_cost)}</Table.Cell>
                <Table.Cell>
                  <Input
                    type="number"
                    min="0"
                    className="w-20"
                    value={receiveQty[item.id] ?? ""}
                    onChange={(e) =>
                      setReceiveQty((m) => ({ ...m, [item.id]: e.target.value }))
                    }
                    placeholder="0"
                  />
                </Table.Cell>
                <Table.Cell>
                  <Button
                    size="small"
                    variant="transparent"
                    onClick={() =>
                      guard(async () => {
                        await api(
                          `/admin/warehouse/shipments/${shipmentId}/items?item_id=${item.id}`,
                          { method: "DELETE" }
                        )
                      })
                    }
                  >
                    Remove
                  </Button>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
        <div className="mt-2 flex items-end gap-2">
          <Input
            placeholder="Part # (SKU)"
            className="w-40 font-mono"
            value={itemSku}
            onChange={(e) => setItemSku(e.target.value.toUpperCase())}
          />
          <Input
            placeholder="Qty"
            type="number"
            className="w-24"
            value={itemQty}
            onChange={(e) => setItemQty(e.target.value)}
          />
          <Input
            placeholder="FOB $/unit"
            type="number"
            step="0.01"
            className="w-28"
            value={itemFob}
            onChange={(e) => setItemFob(e.target.value)}
          />
          <Button
            size="small"
            variant="secondary"
            isLoading={busy}
            disabled={!itemSku || !itemQty}
            onClick={() =>
              guard(async () => {
                await api(`/admin/warehouse/shipments/${shipmentId}/items`, {
                  method: "POST",
                  body: JSON.stringify({
                    part_sku: itemSku,
                    ordered_qty: parseInt(itemQty, 10),
                    unit_fob_price: parseFloat(itemFob || "0"),
                  }),
                })
                setItemSku("")
                setItemQty("")
                setItemFob("")
              })
            }
          >
            Add item
          </Button>
          <Button
            size="small"
            isLoading={busy}
            onClick={() =>
              guard(async () => {
                const items = Object.entries(receiveQty)
                  .filter(([, v]) => parseInt(v, 10) > 0)
                  .map(([item_id, v]) => ({
                    item_id,
                    quantity: parseInt(v, 10),
                  }))
                if (!items.length) {
                  throw new Error("Enter a quantity to receive")
                }
                const out = await api(
                  `/admin/warehouse/shipments/${shipmentId}/receive`,
                  { method: "POST", body: JSON.stringify({ items }) }
                )
                setReceiveQty({})
                toast.success(
                  `Received: ${out.received.map((r: { sku: string; received: number }) => `${r.received}x ${r.sku}`).join(", ")}`
                )
              })
            }
          >
            Receive into stock
          </Button>
        </div>
      </div>

      {/* Fees */}
      <div>
        <Heading level="h3" className="mb-2">
          Fees
        </Heading>
        <Table>
          <Table.Header>
            <Table.Row>
              <Table.HeaderCell>Type</Table.HeaderCell>
              <Table.HeaderCell>Name</Table.HeaderCell>
              <Table.HeaderCell>Amount</Table.HeaderCell>
              <Table.HeaderCell></Table.HeaderCell>
            </Table.Row>
          </Table.Header>
          <Table.Body>
            {(shipment.fees ?? []).map((fee) => (
              <Table.Row key={fee.id}>
                <Table.Cell>{fee.fee_type}</Table.Cell>
                <Table.Cell>{fee.fee_name}</Table.Cell>
                <Table.Cell>{money(fee.amount)}</Table.Cell>
                <Table.Cell>
                  <Button
                    size="small"
                    variant="transparent"
                    onClick={() =>
                      guard(async () => {
                        await api(
                          `/admin/warehouse/shipments/${shipmentId}/fees?fee_id=${fee.id}`,
                          { method: "DELETE" }
                        )
                      })
                    }
                  >
                    Remove
                  </Button>
                </Table.Cell>
              </Table.Row>
            ))}
          </Table.Body>
        </Table>
        <div className="mt-2 flex items-end gap-2">
          <Select value={feeType} onValueChange={setFeeType}>
            <Select.Trigger className="w-36">
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              {FEE_TYPES.map((t) => (
                <Select.Item key={t} value={t}>
                  {t}
                </Select.Item>
              ))}
            </Select.Content>
          </Select>
          <Input
            placeholder="Fee name"
            className="w-48"
            value={feeName}
            onChange={(e) => setFeeName(e.target.value)}
          />
          <Input
            placeholder="Amount"
            type="number"
            step="0.01"
            className="w-28"
            value={feeAmount}
            onChange={(e) => setFeeAmount(e.target.value)}
          />
          <Button
            size="small"
            variant="secondary"
            isLoading={busy}
            disabled={!feeName || !feeAmount}
            onClick={() =>
              guard(async () => {
                await api(`/admin/warehouse/shipments/${shipmentId}/fees`, {
                  method: "POST",
                  body: JSON.stringify({
                    fee_type: feeType,
                    fee_name: feeName,
                    amount: parseFloat(feeAmount),
                  }),
                })
                setFeeName("")
                setFeeAmount("")
              })
            }
          >
            Add fee
          </Button>
        </div>
      </div>

      {/* Landed cost */}
      <div className="flex items-center gap-2">
        <Select value={allocMethod} onValueChange={setAllocMethod}>
          <Select.Trigger className="w-44">
            <Select.Value />
          </Select.Trigger>
          <Select.Content>
            <Select.Item value="VALUE">Allocate by value</Select.Item>
            <Select.Item value="QUANTITY">Allocate by quantity</Select.Item>
            <Select.Item value="WEIGHT">Allocate by weight</Select.Item>
          </Select.Content>
        </Select>
        <Button
          size="small"
          isLoading={busy}
          onClick={() =>
            guard(async () => {
              const out = await api(
                `/admin/warehouse/shipments/${shipmentId}/calculate`,
                {
                  method: "POST",
                  body: JSON.stringify({
                    method: allocMethod,
                    apply_to_inventory: true,
                  }),
                }
              )
              toast.success(
                `Landed cost ${money(out.calculation.totalLandedCost)} — ${out.parts_updated} part profiles updated`
              )
            })
          }
        >
          Calculate landed cost + apply
        </Button>
      </div>
    </div>
  )
}

const ReceivingPage = () => {
  const queryClient = useQueryClient()
  const [openId, setOpenId] = useState<string | null>(null)
  const [creating, setCreating] = useState(false)
  const [newType, setNewType] = useState<"IMPORT" | "DOMESTIC">("IMPORT")
  const [newSupplier, setNewSupplier] = useState("")
  const [newRef, setNewRef] = useState("")

  const { data, isLoading } = useQuery({
    queryKey: ["warehouse-shipments"],
    queryFn: async () =>
      (await api(`/admin/warehouse/shipments`)) as {
        shipments: Shipment[]
        count: number
      },
  })

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["warehouse-shipments"] })

  const create = async () => {
    setCreating(true)
    try {
      const out = await api(`/admin/warehouse/shipments`, {
        method: "POST",
        body: JSON.stringify({
          shipment_type: newType,
          supplier_name: newSupplier || undefined,
          reference_number: newRef || undefined,
        }),
      })
      toast.success(`Created ${out.shipment.shipment_number}`)
      setNewSupplier("")
      setNewRef("")
      refresh()
      setOpenId(out.shipment.id)
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setCreating(false)
    }
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h1">Receiving</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Inbound container (import) and domestic shipments: fees, receiving
            into stock, landed cost.
          </Text>
        </div>
        <div className="flex items-end gap-2">
          <Select
            value={newType}
            onValueChange={(v) => setNewType(v as "IMPORT" | "DOMESTIC")}
          >
            <Select.Trigger className="w-32">
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="IMPORT">Import</Select.Item>
              <Select.Item value="DOMESTIC">Domestic</Select.Item>
            </Select.Content>
          </Select>
          <Input
            placeholder="Supplier"
            className="w-40"
            value={newSupplier}
            onChange={(e) => setNewSupplier(e.target.value)}
          />
          <Input
            placeholder="Reference / PO #"
            className="w-36"
            value={newRef}
            onChange={(e) => setNewRef(e.target.value)}
          />
          <Button size="small" isLoading={creating} onClick={create}>
            New shipment
          </Button>
        </div>
      </div>

      <div className="px-6 py-4">
        {isLoading ? (
          <Text>Loading…</Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Shipment</Table.HeaderCell>
                <Table.HeaderCell>Type</Table.HeaderCell>
                <Table.HeaderCell>Supplier</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell>FOB</Table.HeaderCell>
                <Table.HeaderCell>Fees</Table.HeaderCell>
                <Table.HeaderCell>Landed</Table.HeaderCell>
                <Table.HeaderCell></Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {(data?.shipments ?? []).map((s) => (
                <Table.Row key={s.id}>
                  <Table.Cell>
                    <Text size="small" weight="plus" className="font-mono">
                      {s.shipment_number}
                    </Text>
                    <Text size="xsmall" className="text-ui-fg-subtle">
                      {new Date(s.created_at).toLocaleDateString()}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Badge size="2xsmall">{s.shipment_type}</Badge>
                  </Table.Cell>
                  <Table.Cell>{s.supplier_name ?? "—"}</Table.Cell>
                  <Table.Cell>
                    <Badge
                      size="2xsmall"
                      color={
                        ["DELIVERED", "CLOSED"].includes(s.status)
                          ? "green"
                          : "blue"
                      }
                    >
                      {s.status}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>{money(s.total_fob_value)}</Table.Cell>
                  <Table.Cell>{money(s.total_fees)}</Table.Cell>
                  <Table.Cell>{money(s.total_landed_cost)}</Table.Cell>
                  <Table.Cell>
                    <Button
                      size="small"
                      variant="secondary"
                      onClick={() => setOpenId(s.id)}
                    >
                      Open
                    </Button>
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        )}
      </div>

      <Drawer open={!!openId} onOpenChange={(o) => !o && setOpenId(null)}>
        <Drawer.Content className="max-w-3xl">
          <Drawer.Header>
            <Drawer.Title>Shipment details</Drawer.Title>
          </Drawer.Header>
          <Drawer.Body className="overflow-y-auto">
            {openId && (
              <ShipmentDetail shipmentId={openId} onChanged={refresh} />
            )}
          </Drawer.Body>
        </Drawer.Content>
      </Drawer>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Receiving",
  icon: Truck,
})

export default ReceivingPage
