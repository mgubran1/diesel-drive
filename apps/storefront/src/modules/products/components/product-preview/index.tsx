import { getProductPrice } from "@lib/util/get-product-price"
import { HttpTypes } from "@medusajs/types"
import ProductCard from "../product-card"
import PreviewPrice from "./price"

export default async function ProductPreview({
  product,
}: {
  product: HttpTypes.StoreProduct
  isFeatured?: boolean
  region: HttpTypes.StoreRegion
}) {
  const { cheapestPrice } = getProductPrice({
    product,
  })

  return (
    <ProductCard
      href={`/products/${product.handle}`}
      title={product.title}
      thumbnail={product.thumbnail}
      images={product.images}
      price={cheapestPrice ? <PreviewPrice price={cheapestPrice} /> : null}
    />
  )
}
