import { Metadata } from "next"

import { getSiteContent, phoneHref } from "@lib/data/site-content"
import ContentPage from "@modules/policies/templates/content-page"

export const revalidate = 60

export const metadata: Metadata = {
  title: "Customer service",
  description: "Help with parts, orders, freight quotes, and returns.",
}

export default async function CustomerServicePage() {
  const { business } = await getSiteContent()
  const tel = phoneHref(business.phone)

  return (
    <ContentPage slug="customer-service">
      <div className="flex flex-wrap gap-3">
        {business.email && (
          <a
            href={`mailto:${business.email}`}
            className="inline-flex h-11 items-center rounded-md border border-amber-500 bg-amber-400 px-5 text-sm font-semibold text-gunmetal-900 shadow-sm hover:bg-amber-500"
          >
            Email {business.email}
          </a>
        )}
        {business.phone && tel && (
          <a
            href={tel}
            className="inline-flex h-11 items-center rounded-md border border-gunmetal-300 bg-white px-5 text-sm font-semibold text-gunmetal-800 shadow-sm hover:border-gunmetal-500 hover:bg-gunmetal-50"
          >
            Call {business.phone}
          </a>
        )}
      </div>
    </ContentPage>
  )
}
