import { Metadata } from "next"
import { notFound } from "next/navigation"

import { listProducts } from "@lib/data/products"
import { searchParts } from "@lib/data/parts-search"
import { getRegion } from "@lib/data/regions"
import { HttpTypes } from "@medusajs/types"
import ProductPreview from "@modules/products/components/product-preview"
import SearchForm from "@modules/search/components/search-form"

const RESULT_LIMIT = 24

type Props = {
  params: Promise<{ countryCode: string }>
  searchParams: Promise<{ q?: string | string[] }>
}

const getQuery = (q?: string | string[]) =>
  (Array.isArray(q) ? q[0] : q)?.trim().slice(0, 200) ?? ""

export async function generateMetadata(props: Props): Promise<Metadata> {
  const query = getQuery((await props.searchParams).q)
  return {
    title: query ? `Search results for "${query}"` : "Search",
    robots: { index: false, follow: true },
  }
}

export default async function SearchPage(props: Props) {
  const { countryCode } = await props.params
  const query = getQuery((await props.searchParams).q)

  const region = await getRegion(countryCode)
  if (!region) {
    notFound()
  }

  // 1) Part-number / cross-reference / VIN resolution (ranked ids)
  const partMatch = query
    ? await searchParts(query)
    : { product_ids: [], matched_by: null, vehicle: null }

  let exactProducts: HttpTypes.StoreProduct[] = []
  if (partMatch.product_ids.length) {
    const { response } = await listProducts({
      countryCode,
      queryParams: {
        id: partMatch.product_ids,
        limit: partMatch.product_ids.length,
      } as HttpTypes.StoreProductListParams,
    })
    const byId = new Map(response.products.map((p) => [p.id, p]))
    exactProducts = partMatch.product_ids
      .map((id) => byId.get(id))
      .filter(Boolean) as HttpTypes.StoreProduct[]
  }

  // 2) Plain text search, minus the exact matches
  const { response } =
    query && partMatch.matched_by !== "vin"
      ? await listProducts({
          countryCode,
          queryParams: { q: query, limit: RESULT_LIMIT },
        })
      : { response: { products: [] as HttpTypes.StoreProduct[], count: 0 } }

  const exactIds = new Set(exactProducts.map((p) => p.id))
  const textProducts = response.products.filter((p) => !exactIds.has(p.id))
  const allProducts = [...exactProducts, ...textProducts]
  const vehicle = partMatch.vehicle

  return (
    <div className="content-container py-6" data-testid="search-container">
      <h1 className="text-2xl-semi mb-6">
        {query ? `Search results for "${query}"` : "Search"}
      </h1>
      <SearchForm
        countryCode={countryCode}
        defaultValue={query}
        className="mb-8 w-full max-w-2xl"
        placeholder="Part number, cross reference, VIN, or keyword"
      />

      {vehicle && !vehicle.error && vehicle.make && (
        <div className="mb-6 rounded-rounded border border-ui-border-base bg-ui-bg-subtle px-4 py-3">
          <p className="text-base-semi">
            Your truck: {vehicle.year ?? ""} {vehicle.make}{" "}
            {vehicle.model ?? ""}
            {vehicle.engine_model ? ` — ${vehicle.engine_model} engine` : ""}
          </p>
          <p className="text-small-regular text-ui-fg-subtle">
            Showing parts with matching fitment. Always verify against the
            number on your old part.
          </p>
        </div>
      )}
      {vehicle?.error && (
        <div className="mb-6 rounded-rounded border border-amber-200 bg-amber-50 px-4 py-3 text-small-regular text-amber-900">
          We couldn&apos;t fully decode that VIN: {vehicle.error}
        </div>
      )}

      {query && partMatch.matched_by === "part_number" && exactProducts.length > 0 && (
        <p className="text-small-regular text-ui-fg-subtle mb-6">
          Matched by part number or cross reference — exact matches shown
          first.
        </p>
      )}
      {query && (
        <p className="text-small-regular text-ui-fg-subtle mb-6">
          {allProducts.length} {allProducts.length === 1 ? "part" : "parts"}{" "}
          found
        </p>
      )}

      {query && allProducts.length === 0 ? (
        <div className="text-ui-fg-subtle">
          <p className="mb-2">No parts match your search.</p>
          <p className="text-small-regular">
            Try the number printed on your old part, an OEM cross reference,
            or{" "}
            <a href="/contact" className="underline">
              contact us
            </a>{" "}
            with your VIN — we&apos;ll match it for you.
          </p>
        </div>
      ) : (
        <ul
          className="grid grid-cols-2 w-full small:grid-cols-4 medium:grid-cols-5 gap-3 small:gap-4"
          data-testid="search-results"
        >
          {allProducts.map((product) => (
            <li key={product.id}>
              <ProductPreview product={product} region={region} />
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
