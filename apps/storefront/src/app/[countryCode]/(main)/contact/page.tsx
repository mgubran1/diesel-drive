import { Metadata } from "next"

import {
  formatAddress,
  getSiteContent,
  phoneHref,
} from "@lib/data/site-content"
import ContentPage from "@modules/policies/templates/content-page"

export const revalidate = 60

export const metadata: Metadata = {
  title: "Contact",
  description: "How to contact Diesel Drive.",
}

export default async function ContactPage() {
  const { business } = await getSiteContent()
  const tel = phoneHref(business.phone)

  return (
    <ContentPage slug="contact">
      <address className="not-italic flex flex-col gap-1 rounded-rounded border border-ui-border-base bg-white px-4 py-4">
        <span className="text-base-semi">{business.business_name}</span>
        <span>{formatAddress(business)}</span>
        {business.phone && tel && (
          <a href={tel} className="underline underline-offset-2">
            {business.phone}
          </a>
        )}
        {business.email && (
          <a
            href={`mailto:${business.email}`}
            className="underline underline-offset-2"
          >
            {business.email}
          </a>
        )}
        {business.hours && <span>{business.hours}</span>}
      </address>
    </ContentPage>
  )
}
