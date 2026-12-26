import { listProducts } from "@lib/data/products"
import { HttpTypes } from "@medusajs/types"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { Heading } from "@modules/common/components/ui"
import ProductPreview from "@modules/products/components/product-preview"

const LIMIT = 10

/** The newest parts in the catalog, shown on the home page. */
export default async function LatestProducts({
  region,
}: {
  region: HttpTypes.StoreRegion
}) {
  const {
    response: { products },
  } = await listProducts({
    regionId: region.id,
    queryParams: { limit: LIMIT, order: "-created_at" },
  }).catch(() => ({ response: { products: [] as HttpTypes.StoreProduct[] } }))

  if (!products.length) {
    return null
  }

  return (
    <section
      className="content-container pb-10"
      aria-labelledby="latest-parts"
      data-testid="latest-products"
    >
      <div className="mb-3 flex items-baseline justify-between gap-4">
        <Heading
          id="latest-parts"
          level="h2"
          className="text-base font-semibold uppercase tracking-wide text-gunmetal-900"
        >
          New arrivals
        </Heading>
        <LocalizedClientLink
          href="/store"
          className="text-sm font-medium text-gunmetal-600 underline-offset-2 hover:text-gunmetal-900 hover:underline"
        >
          View all parts
        </LocalizedClientLink>
      </div>
      <ul className="grid grid-cols-2 gap-3 small:grid-cols-4 small:gap-4 medium:grid-cols-5">
        {products.map((product) => (
          <li key={product.id}>
            <ProductPreview product={product} region={region} />
          </li>
        ))}
      </ul>
    </section>
  )
}
