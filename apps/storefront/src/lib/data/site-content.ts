import { sdk } from "@lib/config"

export type BusinessDetails = {
  business_name: string
  tagline: string
  address: string
  city: string
  state: string
  zip: string
  phone: string
  email: string
  hours: string
  footer_note: string
}

export type SitePage = {
  title: string
  body: string
  updated_at?: string | null
}

export type SiteContent = {
  business: BusinessDetails
  home: { show_make_logos: boolean }
  pages: Record<string, SitePage>
}

/** Built-in copy so the store still renders if the backend is unreachable. */
export const DEFAULT_SITE_CONTENT: SiteContent = {
  business: {
    business_name: "Diesel Drive",
    tagline:
      "Heavy-duty truck parts distributor. Body and mechanical parts for all major semi-truck makes.",
    address: "530 S. Rouge St.",
    city: "Detroit",
    state: "MI",
    zip: "48217",
    phone: "(313) 936-7479",
    email: "sales@dieseldrive.co",
    hours: "",
    footer_note: "Local pickup in Detroit · Freight quotes by phone",
  },
  home: { show_make_logos: false },
  pages: {
    shipping: {
      title: "Shipping information",
      body: "Parcel parts ship by ground for a flat $14.99. Oversized parts ship by freight, quoted by phone after the order. Local pickup in Detroit is free.",
    },
    returns: {
      title: "Return policy",
      body: "You can return most unused parts within 30 days of delivery. Call or email us with your order number to start a return.",
    },
    terms: {
      title: "Terms of service",
      body: "By placing an order with Diesel Drive you agree to the terms published on this page.",
    },
    privacy: {
      title: "Privacy policy",
      body: "We use the details you provide to process orders and answer questions. We do not sell your information.",
    },
    contact: {
      title: "Contact",
      body: "Questions about a part, an order, shipping, or returns? Call or email us.",
    },
    "customer-service": {
      title: "Customer service",
      body: "We are happy to help with part numbers, fitment, orders, freight quotes, and returns.",
    },
  },
}

export function formatAddress(business: BusinessDetails) {
  const cityLine = [business.city, business.state].filter(Boolean).join(", ")
  return [business.address, [cityLine, business.zip].filter(Boolean).join(" ")]
    .filter(Boolean)
    .join(", ")
}

export function phoneHref(phone: string) {
  const digits = phone.replace(/\D/g, "")
  return digits ? `tel:+${digits.length === 10 ? "1" : ""}${digits}` : undefined
}

/**
 * Site text edited in the admin. Cached for about a minute, and falls back to
 * the built-in defaults when the backend cannot be reached.
 */
export const getSiteContent = async (): Promise<SiteContent> => {
  try {
    const data = await sdk.client.fetch<SiteContent>("/store/site-content", {
      next: { revalidate: 60 },
      cache: "force-cache",
    })
    return {
      business: { ...DEFAULT_SITE_CONTENT.business, ...data.business },
      home: { ...DEFAULT_SITE_CONTENT.home, ...data.home },
      pages: { ...DEFAULT_SITE_CONTENT.pages, ...data.pages },
    }
  } catch {
    return DEFAULT_SITE_CONTENT
  }
}

export function pageOf(content: SiteContent, slug: string): SitePage {
  return content.pages[slug] ?? DEFAULT_SITE_CONTENT.pages[slug]
}
