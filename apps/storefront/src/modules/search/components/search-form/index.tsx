import { MagnifyingGlass } from "@medusajs/icons"
import { clx } from "@modules/common/components/ui"

type SearchFormProps = {
  countryCode: string
  defaultValue?: string
  className?: string
  placeholder?: string
}

/** Joined search bar. Plain GET form so search works without JavaScript. */
const SearchForm = ({
  countryCode,
  defaultValue,
  className,
  placeholder,
}: SearchFormProps) => (
  <form
    role="search"
    method="get"
    action={`/${countryCode}/search`}
    className={clx(
      "flex w-full overflow-hidden rounded-md border border-gunmetal-300 bg-white focus-within:border-amber-500 focus-within:ring-2 focus-within:ring-amber-300",
      className
    )}
    {...{
      toolname: "search_products",
      tooldescription: "Search the store's products by keyword",
    }}
  >
    <label htmlFor="search-q" className="sr-only">
      Search products
    </label>
    <span className="flex items-center pl-3.5 text-gunmetal-400" aria-hidden>
      <MagnifyingGlass />
    </span>
    <input
      id="search-q"
      type="search"
      name="q"
      defaultValue={defaultValue}
      placeholder={placeholder ?? "Search by part number or keyword"}
      className="h-12 min-w-0 flex-1 bg-white px-3 text-base text-gunmetal-900 outline-none placeholder:text-gunmetal-400"
    />
    <button
      type="submit"
      className="h-12 shrink-0 border-l border-amber-500 bg-amber-400 px-6 text-sm font-semibold text-gunmetal-900 hover:bg-amber-500"
    >
      Search
    </button>
  </form>
)

export default SearchForm
