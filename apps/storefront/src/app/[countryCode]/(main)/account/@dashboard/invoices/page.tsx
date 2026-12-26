import { Metadata } from "next"
import { notFound } from "next/navigation"
import { retrieveCustomer } from "@lib/data/customer"
import { listMyInvoices } from "@lib/data/invoices"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

export const metadata: Metadata = {
  title: "Invoices",
  description: "Download invoices for your orders.",
}

const statusCls: Record<string, string> = {
  PAID: "bg-emerald-50 text-emerald-700",
  PARTIAL: "bg-blue-50 text-blue-700",
  PENDING: "bg-amber-50 text-amber-800",
  REFUNDED: "bg-gray-100 text-gray-600",
  VOID: "bg-gray-100 text-gray-500 line-through",
}

export default async function InvoicesPage() {
  const customer = await retrieveCustomer()
  if (!customer) {
    notFound()
  }

  const invoices = await listMyInvoices()
  const balance = invoices
    .filter(
      (inv) =>
        inv.payment_status === "PENDING" || inv.payment_status === "PARTIAL"
    )
    .reduce((sum, inv) => sum + (inv.total - inv.paid_amount), 0)

  return (
    <div className="w-full flex flex-col gap-y-6" data-testid="invoices-page">
      <div>
        <h1 className="text-2xl-semi">Invoices</h1>
        <p className="text-base-regular text-ui-fg-subtle">
          An invoice is issued automatically when your order ships. Balance
          due: ${balance.toFixed(2)}
        </p>
      </div>

      {invoices.length === 0 ? (
        <p className="text-ui-fg-subtle text-base-regular">No invoices yet.</p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-small-regular">
            <thead>
              <tr className="border-b border-ui-border-base text-left text-ui-fg-subtle">
                <th className="py-2 pr-4 font-medium">Invoice</th>
                <th className="py-2 pr-4 font-medium">Order</th>
                <th className="py-2 pr-4 font-medium">Date</th>
                <th className="py-2 pr-4 font-medium text-right">Total</th>
                <th className="py-2 pr-4 font-medium text-right">Balance</th>
                <th className="py-2 pr-4 font-medium">Status</th>
                <th className="py-2 font-medium"></th>
              </tr>
            </thead>
            <tbody>
              {invoices.map((inv) => (
                <tr
                  key={inv.id}
                  className="border-b border-ui-border-base last:border-0"
                >
                  <td className="py-3 pr-4 font-mono">{inv.invoice_number}</td>
                  <td className="py-3 pr-4">
                    <LocalizedClientLink
                      href={`/account/orders/details/${inv.order_id}`}
                      className="underline"
                    >
                      #{inv.order_display_id ?? "—"}
                    </LocalizedClientLink>
                  </td>
                  <td className="py-3 pr-4">
                    {new Date(inv.created_at).toLocaleDateString("en-US", {
                      month: "short",
                      day: "numeric",
                      year: "numeric",
                    })}
                  </td>
                  <td className="py-3 pr-4 text-right">
                    ${inv.total.toFixed(2)}
                  </td>
                  <td className="py-3 pr-4 text-right">
                    $
                    {Math.max(0, inv.total - inv.paid_amount).toFixed(2)}
                  </td>
                  <td className="py-3 pr-4">
                    <span
                      className={`inline-flex rounded-base px-2 py-0.5 text-xsmall-regular font-semibold ${statusCls[inv.payment_status] ?? ""}`}
                    >
                      {inv.payment_status}
                    </span>
                  </td>
                  <td className="py-3">
                    <a
                      href={`/api/invoices/${inv.id}/pdf`}
                      className="underline hover:text-ui-fg-base"
                    >
                      Download PDF
                    </a>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
