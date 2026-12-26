import { listCategories } from "@lib/data/categories"
import { getSiteContent } from "@lib/data/site-content"
import { Heading } from "@modules/common/components/ui"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { HttpTypes } from "@medusajs/types"

type Category = HttpTypes.StoreProductCategory & {
  rank?: number | null
  metadata?: Record<string, unknown> | null
}

const logoOf = (category: Category) => {
  const value = category.metadata?.logo_url
  return typeof value === "string" && value.trim() ? value : null
}

const byRank = (a: Category, b: Category) =>
  (a.rank ?? 0) - (b.rank ?? 0) || a.name.localeCompare(b.name)

/**
 * One shop section per top-level category, in the order set in the admin.
 * Make sections use tiles; other sections use chips. Logos appear only when
 * the admin switch is on and that category has an uploaded logo.
 */
export default async function CategoryGrid() {
  const [categories, content] = await Promise.all([
    listCategories({
      fields:
        "id,name,handle,rank,metadata,parent_category_id,category_children.id,category_children.name,category_children.handle,category_children.rank,category_children.metadata",
      limit: 100,
    }),
    getSiteContent(),
  ])

  const parents = ((categories ?? []) as Category[])
    .filter((category) => !category.parent_category_id)
    .sort(byRank)

  if (!parents.length) {
    return null
  }

  const showLogos = content.home.show_make_logos

  return (
    <div className="content-container flex flex-col gap-8 py-8">
      {parents.map((parent) => {
        const children = ((parent.category_children ?? []) as Category[])
          .slice()
          .sort(byRank)
        if (!children.length) {
          return null
        }
        // Makes (and any section whose items have logos) show as tiles;
        // everything else shows as compact chips.
        const useTiles =
          parent.handle === "makes" ||
          (showLogos && children.some((child) => logoOf(child)))

        return (
          <section key={parent.id} aria-labelledby={`shop-${parent.handle}`}>
            <div className="mb-3 flex items-baseline justify-between gap-4">
              <Heading
                id={`shop-${parent.handle}`}
                level="h2"
                className="text-base font-semibold uppercase tracking-wide text-gunmetal-900"
              >
                {parent.name}
              </Heading>
              <LocalizedClientLink
                href={`/categories/${parent.handle}`}
                className="text-sm font-medium text-gunmetal-600 underline-offset-2 hover:text-gunmetal-900 hover:underline"
              >
                View all
              </LocalizedClientLink>
            </div>
            {useTiles ? (
              <ul className="grid grid-cols-2 gap-2 xsmall:grid-cols-3 small:grid-cols-6">
                {children.map((make) => {
                  const logo = showLogos ? logoOf(make) : null
                  return (
                    <li key={make.id}>
                      <LocalizedClientLink
                        href={`/categories/${make.handle}`}
                        className="flex h-14 items-center justify-center rounded-md border border-gunmetal-300 bg-white px-2 text-center text-sm font-semibold uppercase tracking-wide text-gunmetal-800 shadow-sm transition-colors hover:border-amber-500 hover:bg-amber-50 hover:text-gunmetal-900"
                      >
                        {logo ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img
                            src={logo}
                            alt={make.name}
                            className="max-h-10 max-w-full object-contain"
                          />
                        ) : (
                          make.name
                        )}
                      </LocalizedClientLink>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <ul className="flex flex-wrap gap-2">
                {children.map((type) => (
                  <li key={type.id}>
                    <LocalizedClientLink
                      href={`/categories/${type.handle}`}
                      className="inline-flex items-center rounded-md border border-gunmetal-300 bg-white px-3 py-1.5 text-sm font-medium text-gunmetal-800 shadow-sm transition-colors hover:border-amber-500 hover:bg-amber-50 hover:text-gunmetal-900"
                    >
                      {type.name}
                    </LocalizedClientLink>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )
      })}
    </div>
  )
}
