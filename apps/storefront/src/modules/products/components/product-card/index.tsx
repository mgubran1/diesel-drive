import LocalizedClientLink from "@modules/common/components/localized-client-link"
import Thumbnail from "@modules/products/components/thumbnail"

type ProductCardProps = {
  href: string
  title?: string | null
  thumbnail?: string | null
  images?: { url?: string }[] | null
  /** Price line, already formatted. */
  price?: React.ReactNode
  priority?: boolean
}

/** The bordered product tile used on the home, store, category and search pages. */
const ProductCard = ({
  href,
  title,
  thumbnail,
  images,
  price,
  priority,
}: ProductCardProps) => (
  <LocalizedClientLink href={href} className="group block h-full">
    <div
      data-testid="product-wrapper"
      className="flex h-full flex-col overflow-hidden rounded-lg border border-gunmetal-200 bg-white shadow-sm transition-all duration-150 group-hover:border-gunmetal-400 group-hover:shadow-md"
    >
      <div className="border-b border-gunmetal-100 p-2">
        <Thumbnail
          thumbnail={thumbnail}
          images={images}
          alt={title ?? ""}
          size="full"
          flat
          priority={priority}
        />
      </div>
      <div className="flex flex-1 flex-col justify-between gap-2 p-3">
        <p
          className="line-clamp-2 text-sm font-medium leading-5 text-gunmetal-800 group-hover:text-gunmetal-900"
          data-testid="product-title"
        >
          {title}
        </p>
        <div className="flex items-center gap-x-2">{price}</div>
      </div>
    </div>
  </LocalizedClientLink>
)

export default ProductCard
