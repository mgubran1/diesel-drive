import { Metadata } from "next"

import ContentPage from "@modules/policies/templates/content-page"

export const revalidate = 60

export const metadata: Metadata = {
  title: "Return policy",
  description: "How to return items and get a refund.",
}

export default function ReturnsPage() {
  return <ContentPage slug="returns" />
}
