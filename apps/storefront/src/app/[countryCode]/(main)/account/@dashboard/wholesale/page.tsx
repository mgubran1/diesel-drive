import { Metadata } from "next"
import { notFound } from "next/navigation"
import { retrieveCustomer } from "@lib/data/customer"
import { getWholesaleApplication } from "@lib/data/wholesale"
import WholesaleForm from "@modules/account/components/wholesale-form"

export const metadata: Metadata = {
  title: "Wholesale Account",
  description:
    "Apply for Diesel Drive dealer or distributor pricing with your EIN and resale certificate.",
}

export default async function WholesalePage() {
  const customer = await retrieveCustomer()
  if (!customer) {
    notFound()
  }

  const application = await getWholesaleApplication()

  return (
    <div className="w-full flex flex-col gap-y-6" data-testid="wholesale-page">
      <div>
        <h1 className="text-2xl-semi">Wholesale account</h1>
        <p className="text-base-regular text-ui-fg-subtle">
          Repair shops, fleets, and resellers get dealer or distributor
          pricing. Apply with your business details — approval usually takes
          one business day.
        </p>
      </div>
      <WholesaleForm application={application} />
    </div>
  )
}
