import { Metadata } from "next"
import QuickOrderForm from "@modules/common/components/quick-order-form"

export const metadata: Metadata = {
  title: "Quick Order | Diesel Drive",
  description:
    "Paste part numbers and quantities to fill your cart in one step. Accepts Diesel Drive and OEM cross-reference numbers.",
}

export default async function QuickOrderPage(props: {
  params: Promise<{ countryCode: string }>
}) {
  const { countryCode } = await props.params

  return (
    <div className="content-container py-10 max-w-3xl">
      <h1 className="text-2xl-semi mb-2">Quick order</h1>
      <p className="text-base-regular text-ui-fg-subtle mb-8">
        One part per line: part number, then quantity. Our numbers and OEM
        cross references both work.
      </p>
      <QuickOrderForm countryCode={countryCode} />
    </div>
  )
}
