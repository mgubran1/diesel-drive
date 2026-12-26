import { HttpTypes } from "@medusajs/types"
import ImageGallery from "."

/**
 * Product photos for the catalog page. Parts use one variant, so the
 * product image list can render on the server without a hydration pass.
 */
const VariantImageGallery = ({
  product,
}: {
  product: HttpTypes.StoreProduct
}) => {
  return <ImageGallery images={product.images ?? []} />
}

export default VariantImageGallery
