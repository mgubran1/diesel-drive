import { Metadata } from "next"

import ContentPage from "@modules/policies/templates/content-page"

export const revalidate = 60

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "How Diesel Drive collects and uses personal data.",
}

export default function PrivacyPage() {
  return <ContentPage slug="privacy" />
}
