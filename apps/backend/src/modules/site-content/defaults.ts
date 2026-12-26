/**
 * Starting content for the Site content screen. These values are only used
 * to fill a field that has never been set; once staff save the screen, their
 * text is kept. The shipping and returns wording follows what the store
 * already does. Terms and privacy are drafts for the owner to review.
 */

export interface BusinessDetails {
  business_name: string
  tagline: string
  address: string
  city: string
  state: string
  zip: string
  phone: string
  email: string
  /** Blank hides the hours on the site. */
  hours: string
  /** Short line at the bottom of the footer. */
  footer_note: string
}

export interface HomeSettings {
  /** Off shows styled make names; on shows uploaded make logos. */
  show_make_logos: boolean
}

export interface PageDefault {
  slug: string
  title: string
  body: string
}

export const BUSINESS_DETAILS_KEY = "site_business_details"
export const HOME_SETTINGS_KEY = "site_home_settings"

export const DEFAULT_BUSINESS_DETAILS: BusinessDetails = {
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
}

export const DEFAULT_HOME_SETTINGS: HomeSettings = {
  show_make_logos: false,
}

export const PAGE_SLUGS = [
  "shipping",
  "returns",
  "terms",
  "privacy",
  "contact",
  "customer-service",
] as const

export type PageSlug = (typeof PAGE_SLUGS)[number]

export const DEFAULT_PAGES: PageDefault[] = [
  {
    slug: "shipping",
    title: "Shipping information",
    body: `## How your order ships

**Parcel parts.** Small and medium parts ship by ground for a flat $14.99 per order, usually delivered in 3 to 5 business days after the order leaves our warehouse.

**Oversized parts.** Bumpers, hoods, grilles, and other large body parts ship by freight truck. Freight is not charged at checkout. After you place the order we call you with the freight quote, and the freight charge is added to your invoice before the order ships.

**Local pickup.** Pickup at 530 S. Rouge St., Detroit, MI 48217 is free. We let you know when the order is ready.

## Where we ship

We ship within the United States. Orders normally leave the warehouse within 1 business day.

## Questions

Call (313) 936-7479 or email sales@dieseldrive.co and include your order number.`,
  },
  {
    slug: "returns",
    title: "Return policy",
    body: `## Returning a part

You can return most parts within 30 days of delivery. Parts must be unused, undamaged, and in their original packaging.

## How to start a return

Call (313) 936-7479 or email sales@dieseldrive.co with your order or invoice number and the part number. We will tell you where to send the part.

## Return shipping

Return shipping is paid by the customer, unless the part arrived damaged or we shipped the wrong part. If that happens, contact us within 48 hours of delivery with photos and we will arrange the return at no cost to you.

## Refunds

Refunds go back to the original payment method after we receive and inspect the returned part.`,
  },
  {
    slug: "terms",
    title: "Terms of service",
    body: `*Draft terms. The owner should review this text before relying on it.*

## Orders

By placing an order with Diesel Drive you agree to these terms. Prices, availability, and delivery options are shown on each product page and at checkout and can change without notice. An order is accepted when we confirm it.

## Prices and payment

Retail prices are shown to everyone. Approved dealer and distributor accounts see their own prices after signing in. Payment is taken by card at checkout, and approved wholesale accounts may pay on invoice under their agreed terms. Freight for oversized parts is quoted after the order and added to the invoice.

## Fitment

Fitment tables and cross-reference numbers are a guide. Check the part number on your old part before ordering, and call us with your VIN if you are not sure.

## Returns

Returns follow our [return policy](/us/returns).

## Liability

Diesel Drive is not responsible for installation labor or for damage caused by incorrect installation. Install parts according to the truck manufacturer's instructions.

## Contact

Diesel Drive, 530 S. Rouge St., Detroit, MI 48217. Phone (313) 936-7479, email sales@dieseldrive.co.`,
  },
  {
    slug: "privacy",
    title: "Privacy policy",
    body: `*Draft policy. The owner should review this text before relying on it.*

## Information we collect

When you order or create an account we collect the details you enter: name, company, email address, phone number, and billing and shipping addresses. Saved trucks and order history are kept on your account.

## Payments

Card payments are processed by Stripe. Diesel Drive does not see or store your full card number.

## How we use it

We use your information to process orders, arrange shipping or pickup, answer questions, and keep your account working. We do not sell your information.

## Cookies

Cookies keep your cart and sign-in session.

## Your choices

To see, correct, or delete your account information, email sales@dieseldrive.co or call (313) 936-7479.

Diesel Drive, 530 S. Rouge St., Detroit, MI 48217.`,
  },
  {
    slug: "contact",
    title: "Contact",
    body: `Questions about a part, an order, shipping, or returns? Call or email us and include your order number if you have one.

Use the details at the bottom of this page to reach us.`,
  },
  {
    slug: "customer-service",
    title: "Customer service",
    body: `We are happy to help with part numbers, fitment, orders, freight quotes, and returns.

Before you contact us, have your order or invoice number and the part number ready. For fitment questions, your truck's VIN helps us match the right part.

Answers to common questions are on the [shipping](/us/shipping) and [returns](/us/returns) pages.`,
  },
]
