import { Metadata } from "next"
import { notFound } from "next/navigation"

import AddressBook from "@modules/account/components/address-book"

import { getRegion } from "@lib/data/regions"
import { retrieveCustomer } from "@lib/data/customer"
import { listMyInvoices } from "@lib/data/invoices"

export const metadata: Metadata = {
  title: "Addresses",
  description: "View your addresses",
}

export default async function Addresses(props: {
  params: Promise<{ countryCode: string }>
}) {
  const params = await props.params
  const { countryCode } = params
  const customer = await retrieveCustomer()
  const region = await getRegion(countryCode)

  if (!customer || !region) {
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
    <div className="w-full" data-testid="addresses-page-wrapper">
      <div className="mb-8 flex flex-col gap-y-4">
        <h1 className="text-2xl-semi">Shipping Addresses</h1>
        <p className="text-base-regular">
          View and update your shipping addresses, you can add as many as you
          like. Saving your addresses will make them available during checkout.
        </p>
        <p className="text-base-regular" data-testid="account-balance">
          Account balance due: ${balance.toFixed(2)}
        </p>
      </div>
      <AddressBook customer={customer} region={region} />
    </div>
  )
}
