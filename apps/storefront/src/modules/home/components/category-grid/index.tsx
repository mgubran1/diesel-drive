import { listCategories } from "@lib/data/categories"
import { Heading } from "@modules/common/components/ui"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

/**
 * "Shop by Make" and "Shop by Part Type" grids, driven by the two seeded
 * parent categories (handles: makes, part-types).
 */
export default async function CategoryGrid() {
  const categories = await listCategories({
    fields:
      "id,name,handle,parent_category_id,parent_category.handle,category_children.id",
    limit: 100,
  })

  if (!categories?.length) {
    return null
  }

  const childrenOf = (parentHandle: string) =>
    categories.filter(
      (c) =>
        (c as { parent_category?: { handle?: string } }).parent_category
          ?.handle === parentHandle
    )

  const makes = childrenOf("makes")
  const partTypes = childrenOf("part-types")

  return (
    <div className="content-container flex flex-col gap-12 py-12">
      {makes.length > 0 && (
        <section aria-labelledby="shop-by-make">
          <Heading
            id="shop-by-make"
            level="h2"
            className="text-2xl-semi mb-6 uppercase tracking-wide"
          >
            Shop by make
          </Heading>
          <ul className="grid grid-cols-2 small:grid-cols-3 medium:grid-cols-6 gap-4">
            {makes.map((make) => (
              <li key={make.id}>
                <LocalizedClientLink
                  href={`/categories/${make.handle}`}
                  className="flex h-24 items-center justify-center rounded-rounded border border-ui-border-base bg-white text-large-semi uppercase tracking-wide hover:border-neutral-900 hover:shadow-md transition-all"
                >
                  {make.name}
                </LocalizedClientLink>
              </li>
            ))}
          </ul>
        </section>
      )}

      {partTypes.length > 0 && (
        <section aria-labelledby="shop-by-part-type">
          <Heading
            id="shop-by-part-type"
            level="h2"
            className="text-2xl-semi mb-6 uppercase tracking-wide"
          >
            Shop by part type
          </Heading>
          <ul className="flex flex-wrap gap-3">
            {partTypes.map((type) => (
              <li key={type.id}>
                <LocalizedClientLink
                  href={`/categories/${type.handle}`}
                  className="inline-flex items-center rounded-circle border border-ui-border-base bg-white px-5 py-2.5 text-base-regular hover:border-neutral-900 hover:bg-neutral-900 hover:text-white transition-colors"
                >
                  {type.name}
                </LocalizedClientLink>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  )
}
