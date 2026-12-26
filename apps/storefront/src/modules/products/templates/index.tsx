import React, { Suspense } from "react"

import VariantImageGallery from "@modules/products/components/image-gallery/variant-image-gallery"
import PartDetails from "@modules/products/components/part-details"
import ProductActions from "@modules/products/components/product-actions"
import ProductOnboardingCta from "@modules/products/components/product-onboarding-cta"
import ProductTabs from "@modules/products/components/product-tabs"
import RelatedProducts from "@modules/products/components/related-products"
import ProductInfo from "@modules/products/templates/product-info"
import SkeletonRelatedProducts from "@modules/skeletons/templates/skeleton-related-products"
import { notFound } from "next/navigation"
import { HttpTypes } from "@medusajs/types"

type ProductTemplateProps = {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
  countryCode: string
}

const ProductTemplate: React.FC<ProductTemplateProps> = ({
  product,
  region,
  countryCode,
}) => {
  if (!product || !product.id) {
    return notFound()
  }

  return (
    <>
      <div className="content-container py-6">
        <div
          className="relative flex flex-col gap-6 rounded-lg border border-gunmetal-200 bg-white p-4 shadow-sm small:flex-row small:items-start small:p-6"
          data-testid="product-container"
        >
          <div className="flex w-full flex-col gap-y-6 small:max-w-[300px]">
            <ProductInfo product={product} />
            <ProductTabs product={product} />
          </div>
          <div className="relative block w-full">
            <VariantImageGallery product={product} />
          </div>
          <div className="flex w-full flex-col gap-y-6 small:sticky small:top-24 small:max-w-[300px] small:rounded-lg small:border small:border-gunmetal-200 small:bg-gunmetal-50 small:p-4">
            <ProductOnboardingCta />
            <ProductActions product={product} region={region} />
          </div>
        </div>
      </div>
      <div className="content-container mb-6">
        <Suspense fallback={null}>
          <PartDetails sku={product.variants?.[0]?.sku} />
        </Suspense>
      </div>
      <div
        className="content-container mb-12"
        data-testid="related-products-container"
      >
        <Suspense fallback={<SkeletonRelatedProducts />}>
          <RelatedProducts product={product} countryCode={countryCode} />
        </Suspense>
      </div>
    </>
  )
}

export default ProductTemplate
