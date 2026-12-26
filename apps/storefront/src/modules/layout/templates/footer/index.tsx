import { listCategories } from "@lib/data/categories";
import { listCollections } from "@lib/data/collections";
import {
  formatAddress,
  getSiteContent,
  phoneHref,
} from "@lib/data/site-content";
import { ChevronDownMini } from "@medusajs/icons";
import { Text } from "@modules/common/components/ui";

import LocalizedClientLink from "@modules/common/components/localized-client-link";

const linkClass =
  "text-gunmetal-600 underline-offset-2 hover:text-gunmetal-900 hover:underline";
const headingClass = "txt-small-plus text-gunmetal-900 uppercase tracking-wide";

const serviceLinks = [
  { href: "/shipping", label: "Shipping information" },
  { href: "/returns", label: "Return policy" },
  { href: "/terms", label: "Terms of service" },
  { href: "/privacy", label: "Privacy policy" },
  { href: "/contact", label: "Contact" },
  { href: "/customer-service", label: "Customer service" },
];

const accountLinks = [
  { href: "/account", label: "Log in / Account" },
  { href: "/account/orders", label: "Orders" },
  { href: "/account/invoices", label: "Invoices" },
  { href: "/account/trucks", label: "My trucks" },
  { href: "/account/wholesale", label: "Wholesale pricing" },
];

export default async function Footer() {
  const [{ collections }, productCategories, content] = await Promise.all([
    listCollections({ fields: "id,handle,title" }),
    listCategories({
      fields:
        "id,name,handle,parent_category_id,category_children.id,category_children.name,category_children.handle",
    }),
    getSiteContent(),
  ]);

  const { business } = content;
  const tel = phoneHref(business.phone);

  const topCategories = (productCategories ?? []).filter(
    (category) => !category.parent_category_id
  );

  return (
    <footer className="w-full border-t border-gunmetal-200 bg-white text-gunmetal-700">
      <div className="content-container flex flex-col w-full">
        <div className="grid grid-cols-1 gap-10 py-10 small:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] small:gap-16 small:py-14">
          <div className="flex flex-col gap-y-4 max-w-xs">
            <LocalizedClientLink
              href="/"
              className="flex w-fit items-center gap-3 txt-compact-xlarge-plus text-gunmetal-900 uppercase font-bold tracking-wide"
              data-testid="footer-logo-link"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src="/logo.webp"
                alt={`${business.business_name} logo`}
                className="h-16 w-auto"
                loading="lazy"
              />
              <span>{business.business_name}</span>
            </LocalizedClientLink>
            {business.tagline && (
              <Text className="txt-small text-gunmetal-600">{business.tagline}</Text>
            )}
            <address className="not-italic txt-small text-gunmetal-600 flex flex-col gap-y-1">
              <span>{formatAddress(business)}</span>
              {business.phone && tel && (
                <a href={tel} className={linkClass}>
                  {business.phone}
                </a>
              )}
              {business.email && (
                <a href={`mailto:${business.email}`} className={linkClass}>
                  {business.email}
                </a>
              )}
              {business.hours && <span>{business.hours}</span>}
            </address>
          </div>

          <div className="grid grid-cols-1 gap-8 xsmall:grid-cols-3 txt-small text-gunmetal-600">
            <div className="flex flex-col gap-y-3">
              <span className={headingClass}>Shop</span>
              <ul className="flex flex-col gap-y-2" data-testid="footer-categories">
                <li>
                  <LocalizedClientLink className={linkClass} href="/store">
                    All parts
                  </LocalizedClientLink>
                </li>
                {topCategories.map((category) => {
                  const children = category.category_children ?? [];

                  if (!children.length) {
                    return (
                      <li key={category.id}>
                        <LocalizedClientLink
                          className={linkClass}
                          href={`/categories/${category.handle}`}
                          data-testid="category-link"
                        >
                          {category.name}
                        </LocalizedClientLink>
                      </li>
                    );
                  }

                  return (
                    <li key={category.id}>
                      <details className="group">
                        <summary className="flex cursor-pointer list-none items-center justify-between gap-x-2 hover:text-gunmetal-900 [&::-webkit-details-marker]:hidden">
                          <span>{category.name}</span>
                          <ChevronDownMini className="shrink-0 transition-transform duration-150 group-open:rotate-180" />
                        </summary>
                        <ul className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 border-l border-gunmetal-200 pl-3 xsmall:grid-cols-1">
                          {children.map((child) => (
                            <li key={child.id}>
                              <LocalizedClientLink
                                className={linkClass}
                                href={`/categories/${child.handle}`}
                                data-testid="category-link"
                              >
                                {child.name}
                              </LocalizedClientLink>
                            </li>
                          ))}
                        </ul>
                      </details>
                    </li>
                  );
                })}
                {collections?.slice(0, 4).map((collection) => (
                  <li key={collection.id}>
                    <LocalizedClientLink
                      className={linkClass}
                      href={`/collections/${collection.handle}`}
                    >
                      {collection.title}
                    </LocalizedClientLink>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-y-3">
              <span className={headingClass}>Customer service</span>
              <ul className="flex flex-col gap-y-2">
                {serviceLinks.map((link) => (
                  <li key={link.href}>
                    <LocalizedClientLink className={linkClass} href={link.href}>
                      {link.label}
                    </LocalizedClientLink>
                  </li>
                ))}
              </ul>
            </div>

            <div className="flex flex-col gap-y-3">
              <span className={headingClass}>Account</span>
              <ul className="flex flex-col gap-y-2">
                {accountLinks.map((link) => (
                  <li key={link.href}>
                    <LocalizedClientLink className={linkClass} href={link.href}>
                      {link.label}
                    </LocalizedClientLink>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center gap-y-2 border-t border-gunmetal-200 py-6 text-gunmetal-500 xsmall:flex-row xsmall:justify-between">
          <Text className="txt-compact-small">
            © {new Date().getFullYear()} {business.business_name}. All rights reserved.
          </Text>
          {business.footer_note && (
            <Text className="txt-compact-small">{business.footer_note}</Text>
          )}
        </div>
      </div>
    </footer>
  );
}
