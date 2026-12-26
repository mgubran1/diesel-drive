import { ArrowUpRightMini } from "@medusajs/icons"
import LocalizedClientLink from "../localized-client-link"
type InteractiveLinkProps = {
  href: string
  children?: React.ReactNode
  onClick?: () => void
}

/** A link that reads as a button: outlined, with a small arrow. */
const InteractiveLink = ({
  href,
  children,
  onClick,
  ...props
}: InteractiveLinkProps) => {
  return (
    <LocalizedClientLink
      className="group inline-flex h-9 w-fit items-center gap-x-1 rounded-md border border-gunmetal-300 bg-white px-3 text-sm font-medium text-gunmetal-800 shadow-sm transition-colors hover:border-gunmetal-500 hover:bg-gunmetal-50"
      href={href}
      onClick={onClick}
      {...props}
    >
      <span>{children}</span>
      <ArrowUpRightMini className="text-gunmetal-500 duration-150 ease-in-out group-hover:rotate-45" />
    </LocalizedClientLink>
  )
}

export default InteractiveLink
