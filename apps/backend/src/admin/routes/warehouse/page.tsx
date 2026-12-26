import { defineRouteConfig } from "@medusajs/admin-sdk"
import { Buildings } from "@medusajs/icons"
import {
  Badge,
  Button,
  Container,
  Heading,
  Input,
  Prompt,
  Select,
  Switch,
  Table,
  Text,
  toast,
} from "@medusajs/ui"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useRef, useState } from "react"
import Papa from "papaparse"

interface InventoryRow {
  sku: string
  title: string
  stocked_quantity: number
  reserved_quantity: number
  available_quantity: number
  bin_location: string | null
  cost_price: number
  avg_landed_cost: number | null
  min_stock_level: number
  make: string | null
  status: "IN_STOCK" | "LOW_STOCK" | "OUT_OF_STOCK"
}

interface ImportBatch {
  id: string
  batch_number: string
  batch_type: string
  file_name: string | null
  created_count: number
  updated_count: number
  skipped_count: number
  error_count: number
  status: string
  created_at: string
}

const money = (v: number | null) =>
  v === null || v === undefined ? "—" : `$${v.toFixed(2)}`

const statusBadge = (s: InventoryRow["status"]) =>
  s === "IN_STOCK" ? (
    <Badge size="2xsmall" color="green">
      In stock
    </Badge>
  ) : s === "LOW_STOCK" ? (
    <Badge size="2xsmall" color="orange">
      Low stock
    </Badge>
  ) : (
    <Badge size="2xsmall" color="red">
      Out of stock
    </Badge>
  )

const AdjustStockPrompt = ({
  row,
  onDone,
}: {
  row: InventoryRow
  onDone: () => void
}) => {
  const [open, setOpen] = useState(false)
  const [qty, setQty] = useState(String(row.stocked_quantity))
  const [type, setType] = useState("COUNT")
  const [reason, setReason] = useState("")
  const [busy, setBusy] = useState(false)

  const submit = async () => {
    setBusy(true)
    try {
      const res = await fetch(`/admin/warehouse/inventory/adjust`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          sku: row.sku,
          new_quantity: parseInt(qty, 10),
          type,
          reason: reason || undefined,
        }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || "Adjustment failed")
      }
      toast.success(`${row.sku} set to ${qty}`)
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
        <Button size="small" variant="transparent">
          Adjust
        </Button>
      </Prompt.Trigger>
      <Prompt.Content>
        <Prompt.Header>
          <Prompt.Title>Adjust stock — {row.sku}</Prompt.Title>
          <Prompt.Description>
            Current: {row.stocked_quantity} on hand
            {row.reserved_quantity ? ` (${row.reserved_quantity} reserved)` : ""}
          </Prompt.Description>
        </Prompt.Header>
        <div className="flex flex-col gap-3 px-6 py-2">
          <Input
            type="number"
            min="0"
            value={qty}
            onChange={(e) => setQty(e.target.value)}
            placeholder="New quantity"
          />
          <Select value={type} onValueChange={setType}>
            <Select.Trigger>
              <Select.Value />
            </Select.Trigger>
            <Select.Content>
              <Select.Item value="COUNT">Physical count</Select.Item>
              <Select.Item value="DAMAGE">Damage / write-off</Select.Item>
              <Select.Item value="RECEIVE">Manual receive</Select.Item>
              <Select.Item value="TRANSFER">Transfer</Select.Item>
            </Select.Content>
          </Select>
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason (optional)"
          />
        </div>
        <Prompt.Footer>
          <Prompt.Cancel>Cancel</Prompt.Cancel>
          <Button isLoading={busy} onClick={submit}>
            Save
          </Button>
        </Prompt.Footer>
      </Prompt.Content>
    </Prompt>
  )
}

const ImportCsvPrompt = ({ onDone }: { onDone: () => void }) => {
  const [open, setOpen] = useState(false)
  const [rows, setRows] = useState<Record<string, unknown>[]>([])
  const [fileName, setFileName] = useState("")
  const [report, setReport] = useState<Record<string, unknown> | null>(null)
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const onFile = (file: File | undefined) => {
    if (!file) {
      return
    }
    setFileName(file.name)
    Papa.parse<Record<string, unknown>>(file, {
      header: true,
      skipEmptyLines: "greedy",
      transformHeader: (h) => h.trim(),
      complete: (result) => {
        setRows(result.data)
        setReport(null)
      },
    })
  }

  const run = async (execute: boolean) => {
    setBusy(true)
    try {
      const res = await fetch(`/admin/warehouse/import-parts`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ rows, file_name: fileName, execute }),
      })
      const body = await res.json()
      if (!res.ok) {
        throw new Error(body.message || "Import failed")
      }
      setReport(body.report)
      if (execute) {
        toast.success(`Import ${body.report.batch_number} complete`)
        onDone()
      }
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const r = report as {
    valid_parts?: number
    errors?: string[]
    warnings?: string[]
    total_units?: number
    total_cost_value?: number
    executed?: boolean
    created?: number
    updated?: number
    reconciliation?: {
      parts_match: boolean
      units_match: boolean
      cost_match: boolean
    }
  } | null

  return (
    <Prompt open={open} onOpenChange={setOpen}>
      <Prompt.Trigger asChild>
        <Button size="small" variant="secondary">
          Import CSV
        </Button>
      </Prompt.Trigger>
      <Prompt.Content className="max-w-xl">
        <Prompt.Header>
          <Prompt.Title>Import parts from CSV</Prompt.Title>
          <Prompt.Description>
            Accepts legacy warehouse exports (Part Number, Description, Qty,
            Rate, Retail $, Dealer $, Distribution $, Category, Brand, MPN,
            Location, Notes). Dry-run first, then execute.
          </Prompt.Description>
        </Prompt.Header>
        <div className="flex flex-col gap-3 px-6 py-2">
          <input
            ref={fileRef}
            type="file"
            accept=".csv"
            onChange={(e) => onFile(e.target.files?.[0])}
            className="text-sm"
          />
          {rows.length > 0 && (
            <Text size="small">
              {fileName}: {rows.length} rows parsed
            </Text>
          )}
          {r && (
            <div className="rounded-md border p-3 text-sm flex flex-col gap-1">
              <Text size="small">
                Valid parts: {r.valid_parts} · Units: {r.total_units} · Cost
                value: {money(r.total_cost_value ?? 0)}
              </Text>
              {(r.errors?.length ?? 0) > 0 && (
                <Text size="small" className="text-ui-fg-error">
                  {r.errors!.length} errors: {r.errors!.slice(0, 3).join("; ")}
                </Text>
              )}
              {(r.warnings?.length ?? 0) > 0 && (
                <Text size="small" className="text-ui-tag-orange-text">
                  {r.warnings!.length} warnings
                </Text>
              )}
              {r.executed && (
                <Text size="small" weight="plus">
                  Created {r.created}, updated {r.updated}.{" "}
                  {r.reconciliation?.parts_match &&
                  r.reconciliation?.units_match &&
                  r.reconciliation?.cost_match
                    ? "Reconciliation: all totals match."
                    : "Reconciliation mismatch — check the import history."}
                </Text>
              )}
            </div>
          )}
        </div>
        <Prompt.Footer>
          <Prompt.Cancel>Close</Prompt.Cancel>
          <Button
            variant="secondary"
            disabled={!rows.length}
            isLoading={busy}
            onClick={() => run(false)}
          >
            Dry run
          </Button>
          <Button
            disabled={!rows.length || !r || (r.errors?.length ?? 0) > 0}
            isLoading={busy}
            onClick={() => run(true)}
          >
            Execute import
          </Button>
        </Prompt.Footer>
      </Prompt.Content>
    </Prompt>
  )
}

const WarehousePage = () => {
  const queryClient = useQueryClient()
  const [q, setQ] = useState("")
  const [lowOnly, setLowOnly] = useState(false)
  const [showHistory, setShowHistory] = useState(false)

  const { data, isLoading } = useQuery({
    queryKey: ["warehouse-inventory", q, lowOnly],
    queryFn: async () => {
      const params = new URLSearchParams()
      if (q) {
        params.set("q", q)
      }
      if (lowOnly) {
        params.set("low_stock", "true")
      }
      params.set("limit", "100")
      const res = await fetch(`/admin/warehouse/inventory?${params}`, {
        credentials: "include",
      })
      if (!res.ok) {
        throw new Error("Failed to load inventory")
      }
      return (await res.json()) as {
        inventory: InventoryRow[]
        count: number
        summary: {
          total_parts: number
          total_units: number
          total_cost_value: number
          low_stock: number
          out_of_stock: number
        }
      }
    },
  })

  const { data: historyData } = useQuery({
    queryKey: ["warehouse-import-batches"],
    enabled: showHistory,
    queryFn: async () => {
      const res = await fetch(`/admin/warehouse/import-batches`, {
        credentials: "include",
      })
      return (await res.json()) as { batches: ImportBatch[] }
    },
  })

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: ["warehouse-inventory"] })
    queryClient.invalidateQueries({ queryKey: ["warehouse-import-batches"] })
  }

  const revertBatch = async (batch: ImportBatch) => {
    if (
      !window.confirm(
        `Revert ${batch.batch_number}? Quantities added by this import will be subtracted (SKUs with sales since then are skipped).`
      )
    ) {
      return
    }
    const res = await fetch(
      `/admin/warehouse/import-batches/${batch.id}/revert`,
      {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({}),
      }
    )
    const body = await res.json()
    if (res.ok) {
      toast.success(
        `Reverted ${body.quantity_reverted} SKUs` +
          (body.skipped?.length ? `, skipped ${body.skipped.length}` : "")
      )
      refresh()
    } else {
      toast.error(body.message || "Revert failed")
    }
  }

  const summary = data?.summary

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h1">Warehouse inventory</Heading>
          {summary && (
            <Text size="small" className="text-ui-fg-subtle">
              {summary.total_parts} parts · {summary.total_units} units · cost
              value {money(summary.total_cost_value)} · {summary.low_stock} low
              · {summary.out_of_stock} out
            </Text>
          )}
        </div>
        <div className="flex items-center gap-2">
          <ImportCsvPrompt onDone={refresh} />
          <Button
            size="small"
            variant="transparent"
            onClick={() => setShowHistory((s) => !s)}
          >
            {showHistory ? "Hide history" : "Import history"}
          </Button>
        </div>
      </div>

      {showHistory && (
        <div className="px-6 py-4">
          <Heading level="h2" className="mb-2">
            Import history
          </Heading>
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Batch</Table.HeaderCell>
                <Table.HeaderCell>Type</Table.HeaderCell>
                <Table.HeaderCell>File</Table.HeaderCell>
                <Table.HeaderCell>Result</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell></Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {(historyData?.batches ?? []).map((b) => (
                <Table.Row key={b.id}>
                  <Table.Cell>
                    <Text size="small" weight="plus">
                      {b.batch_number}
                    </Text>
                    <Text size="xsmall" className="text-ui-fg-subtle">
                      {new Date(b.created_at).toLocaleString()}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>{b.batch_type}</Table.Cell>
                  <Table.Cell>{b.file_name ?? "—"}</Table.Cell>
                  <Table.Cell>
                    <Text size="small">
                      +{b.created_count} / ~{b.updated_count} / skip{" "}
                      {b.skipped_count}
                      {b.error_count ? ` / err ${b.error_count}` : ""}
                    </Text>
                  </Table.Cell>
                  <Table.Cell>
                    <Badge
                      size="2xsmall"
                      color={b.status === "REVERTED" ? "grey" : "green"}
                    >
                      {b.status}
                    </Badge>
                  </Table.Cell>
                  <Table.Cell>
                    {b.batch_type === "PARTS" && b.status !== "REVERTED" && (
                      <Button
                        size="small"
                        variant="transparent"
                        onClick={() => revertBatch(b)}
                      >
                        Revert
                      </Button>
                    )}
                  </Table.Cell>
                </Table.Row>
              ))}
            </Table.Body>
          </Table>
        </div>
      )}

      <div className="flex items-center gap-4 px-6 py-3">
        <Input
          placeholder="Search SKU…"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="w-64"
        />
        <div className="flex items-center gap-2">
          <Switch checked={lowOnly} onCheckedChange={setLowOnly} />
          <Text size="small">Low / out of stock only</Text>
        </div>
      </div>

      <div className="px-6 py-4">
        {isLoading ? (
          <Text>Loading…</Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Part #</Table.HeaderCell>
                <Table.HeaderCell>Name</Table.HeaderCell>
                <Table.HeaderCell>Bin</Table.HeaderCell>
                <Table.HeaderCell>On hand</Table.HeaderCell>
                <Table.HeaderCell>Available</Table.HeaderCell>
                <Table.HeaderCell>Cost</Table.HeaderCell>
                <Table.HeaderCell>Landed</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell></Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {(data?.inventory ?? []).map((row) => (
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
                  <Table.Cell>{row.bin_location ?? "—"}</Table.Cell>
                  <Table.Cell>{row.stocked_quantity}</Table.Cell>
                  <Table.Cell>{row.available_quantity}</Table.Cell>
                  <Table.Cell>{money(row.cost_price)}</Table.Cell>
                  <Table.Cell>{money(row.avg_landed_cost)}</Table.Cell>
                  <Table.Cell>{statusBadge(row.status)}</Table.Cell>
                  <Table.Cell>
                    <AdjustStockPrompt row={row} onDone={refresh} />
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
  label: "Warehouse",
  icon: Buildings,
})

export default WarehousePage
