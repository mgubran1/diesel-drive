import { Metadata } from "next"

import ContentPage from "@modules/policies/templates/content-page"

export const revalidate = 60

export const metadata: Metadata = {
  title: "Terms of service",
  description: "Terms that apply to purchases from Diesel Drive.",
}

export default function TermsPage() {
  return <ContentPage slug="terms" />
}
