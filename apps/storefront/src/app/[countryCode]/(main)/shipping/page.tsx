import { Metadata } from "next"

import ContentPage from "@modules/policies/templates/content-page"

export const revalidate = 60

export const metadata: Metadata = {
  title: "Shipping information",
  description: "Shipping rates, freight, and local pickup.",
}

export default function ShippingPage() {
  return <ContentPage slug="shipping" />
}
