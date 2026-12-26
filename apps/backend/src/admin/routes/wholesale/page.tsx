import { defineRouteConfig } from "@medusajs/admin-sdk"
import { BuildingStorefront } from "@medusajs/icons"
import {
  Badge,
  Button,
  Container,
  Heading,
  Select,
  Table,
  Text,
  toast,
} from "@medusajs/ui"
import { useQuery, useQueryClient } from "@tanstack/react-query"
import { useState } from "react"

interface Application {
  id: string
  company_name: string
  customer_email: string | null
  ein: string | null
  contact_name: string | null
  phone: string | null
  city: string | null
  state: string | null
  requested_tier: "DEALER" | "DISTRIBUTOR"
  tier: "DEALER" | "DISTRIBUTOR" | null
  status: "PENDING" | "APPROVED" | "REJECTED"
  resale_cert_number: string | null
  is_tax_exempt: boolean
  created_at: string
}

const statusColor = (
  status: Application["status"]
): "orange" | "green" | "red" => {
  if (status === "PENDING") {
    return "orange"
  }
  if (status === "APPROVED") {
    return "green"
  }
  return "red"
}

const ApplicationRow = ({
  app,
  onDone,
}: {
  app: Application
  onDone: () => void
}) => {
  const [tier, setTier] = useState<"DEALER" | "DISTRIBUTOR">(
    app.tier ?? app.requested_tier
  )
  const [busy, setBusy] = useState(false)
  // A resale certificate on the application suggests tax exemption; staff
  // confirm it before approving.
  const [taxExempt, setTaxExempt] = useState(
    app.is_tax_exempt || !!app.resale_cert_number
  )

  const toggleTaxExempt = async () => {
    const exempt = !app.is_tax_exempt
    if (
      !window.confirm(
        exempt
          ? `Stop charging sales tax to ${app.company_name}? Keep their resale certificate on file.`
          : `Start charging sales tax to ${app.company_name}?`
      )
    ) {
      return
    }
    setBusy(true)
    try {
      const res = await fetch(
        `/admin/wholesale/applications/${app.id}/tax-exempt`,
        {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ exempt }),
        }
      )
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || `Request failed (${res.status})`)
      }
      toast.success(
        exempt
          ? `${app.company_name} is now tax exempt`
          : `${app.company_name} is now charged sales tax`
      )
      onDone()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const act = async (action: "approve" | "reject") => {
    setBusy(true)
    try {
      const body =
        action === "approve"
          ? { tier, allow_pay_on_invoice: true, tax_exempt: taxExempt }
          : { reason: window.prompt("Reason for rejection (optional)") ?? "" }
      const res = await fetch(
        `/admin/wholesale/applications/${app.id}/${action}`,
        {
          method: "POST",
          credentials: "include",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(body),
        }
      )
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || `Request failed (${res.status})`)
      }
      toast.success(
        action === "approve"
          ? `${app.company_name} approved as ${tier.toLowerCase()}`
          : `${app.company_name} rejected`
      )
      onDone()
    } catch (e) {
      toast.error((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <Table.Row>
      <Table.Cell>
        <div className="flex flex-col">
          <Text weight="plus" size="small">
            {app.company_name}
          </Text>
          <Text size="xsmall" className="text-ui-fg-subtle">
            {app.customer_email ?? ""}
          </Text>
        </div>
      </Table.Cell>
      <Table.Cell>
        <Text size="small">{app.ein ?? "—"}</Text>
        <Text size="xsmall" className="text-ui-fg-subtle">
          {app.resale_cert_number
            ? `Cert ${app.resale_cert_number}`
            : "No resale cert"}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Text size="small">
          {[app.city, app.state].filter(Boolean).join(", ") || "—"}
        </Text>
        <Text size="xsmall" className="text-ui-fg-subtle">
          {app.phone ?? ""}
        </Text>
      </Table.Cell>
      <Table.Cell>
        <Badge size="2xsmall" color={statusColor(app.status)}>
          {app.status}
        </Badge>
      </Table.Cell>
      <Table.Cell>
        {app.status === "PENDING" ? (
          <div className="flex items-center gap-2">
            <Select
              size="small"
              value={tier}
              onValueChange={(v) => setTier(v as "DEALER" | "DISTRIBUTOR")}
            >
              <Select.Trigger className="w-36">
                <Select.Value />
              </Select.Trigger>
              <Select.Content>
                <Select.Item value="DEALER">Dealer</Select.Item>
                <Select.Item value="DISTRIBUTOR">Distributor</Select.Item>
              </Select.Content>
            </Select>
            <label className="flex items-center gap-1 text-xs whitespace-nowrap">
              <input
                type="checkbox"
                checked={taxExempt}
                onChange={(e) => setTaxExempt(e.target.checked)}
              />
              Tax exempt
            </label>
            <Button
              size="small"
              isLoading={busy}
              onClick={() => act("approve")}
            >
              Approve
            </Button>
            <Button
              size="small"
              variant="secondary"
              isLoading={busy}
              onClick={() => act("reject")}
            >
              Reject
            </Button>
          </div>
        ) : app.status === "APPROVED" ? (
          <div className="flex items-center gap-2">
            <Text size="small" className="text-ui-fg-subtle">
              {app.tier ? `Tier: ${app.tier}` : "—"}
            </Text>
            <Badge size="2xsmall" color={app.is_tax_exempt ? "blue" : "grey"}>
              {app.is_tax_exempt ? "Tax exempt" : "Taxed"}
            </Badge>
            <Button
              size="small"
              variant="transparent"
              isLoading={busy}
              onClick={toggleTaxExempt}
            >
              {app.is_tax_exempt ? "Charge tax" : "Make exempt"}
            </Button>
          </div>
        ) : (
          <Text size="small" className="text-ui-fg-subtle">
            {app.tier ? `Tier: ${app.tier}` : "—"}
          </Text>
        )}
      </Table.Cell>
    </Table.Row>
  )
}

const WholesalePage = () => {
  const queryClient = useQueryClient()
  const { data, isLoading } = useQuery({
    queryKey: ["wholesale-applications"],
    queryFn: async () => {
      const res = await fetch(`/admin/wholesale/applications`, {
        credentials: "include",
      })
      if (!res.ok) {
        throw new Error("Failed to load applications")
      }
      return (await res.json()) as { applications: Application[]; count: number }
    },
  })

  const refresh = () =>
    queryClient.invalidateQueries({ queryKey: ["wholesale-applications"] })

  const apps = data?.applications ?? []
  const pending = apps.filter((a) => a.status === "PENDING")
  const decided = apps.filter((a) => a.status !== "PENDING")

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <div>
          <Heading level="h1">Wholesale applications</Heading>
          <Text size="small" className="text-ui-fg-subtle">
            Approving assigns the Dealer or Distributor customer group, which
            activates that tier&apos;s prices and pay-on-invoice at checkout.
          </Text>
        </div>
        <Badge size="small" color={pending.length ? "orange" : "green"}>
          {pending.length} pending
        </Badge>
      </div>
      <div className="px-6 py-4">
        {isLoading ? (
          <Text>Loading…</Text>
        ) : apps.length === 0 ? (
          <Text className="text-ui-fg-subtle">No applications yet.</Text>
        ) : (
          <Table>
            <Table.Header>
              <Table.Row>
                <Table.HeaderCell>Company</Table.HeaderCell>
                <Table.HeaderCell>EIN / Cert</Table.HeaderCell>
                <Table.HeaderCell>Location</Table.HeaderCell>
                <Table.HeaderCell>Status</Table.HeaderCell>
                <Table.HeaderCell>Actions</Table.HeaderCell>
              </Table.Row>
            </Table.Header>
            <Table.Body>
              {[...pending, ...decided].map((app) => (
                <ApplicationRow key={app.id} app={app} onDone={refresh} />
              ))}
            </Table.Body>
          </Table>
        )}
      </div>
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Wholesale",
  icon: BuildingStorefront,
})

export default WholesalePage
