"use client"

import { Adjustments, ChevronDownMini } from "@medusajs/icons"
import clsx from "clsx"
import { useState } from "react"
import { useCurrentRefinements, useSortBy } from "react-instantsearch"

import FilterRadioGroup from "@modules/common/components/filter-radio-group"
import {
  CATEGORY_ATTRIBUTE,
  LABELS_ATTRIBUTE,
  getSortOptions,
} from "./attributes"
import CurrentRefinements from "./current-refinements"
import OnSaleToggle from "./on-sale-toggle"
import OptionRefinements from "./option-refinements"
import PriceRange from "./price-range"
import RefinementGroup from "./refinement-group"

const SortProducts = ({ currencyCode }: { currencyCode: string }) => {
  const items = getSortOptions(currencyCode)
  const { currentRefinement, refine } = useSortBy({ items })

  return (
    <FilterRadioGroup
      title="Sort by"
      items={items}
      value={currentRefinement}
      handleChange={refine}
      data-testid="sort-by-container"
    />
  )
}

const StoreRefinements = ({ currencyCode }: { currencyCode: string }) => {
  // Phones start with the filters folded away so products are visible first.
  // The panel stays mounted while closed so the applied filters keep working.
  const [open, setOpen] = useState(false)
  const { items } = useCurrentRefinements()
  const activeCount = items.reduce(
    (total, item) => total + item.refinements.length,
    0
  )

  return (
    <div className="mb-4 small:mb-8 small:mr-6 small:w-[250px] small:shrink-0">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-controls="store-filters-panel"
        className="small:hidden flex h-10 w-full items-center justify-between rounded-md border border-gunmetal-300 bg-white px-3 txt-compact-small-plus text-gunmetal-800 shadow-sm"
        data-testid="filters-toggle"
      >
        <span className="flex items-center gap-x-2">
          <Adjustments />
          Filters and sort
          {activeCount > 0 && (
            <span className="rounded-full bg-ui-fg-base px-1.5 text-[11px] leading-5 text-ui-bg-base">
              {activeCount}
            </span>
          )}
        </span>
        <ChevronDownMini
          className={clsx("transition-transform duration-150", {
            "rotate-180": open,
          })}
        />
      </button>

      <div
        id="store-filters-panel"
        className={clsx(
          "mt-3 flex-col gap-5 rounded-lg border border-gunmetal-200 bg-white p-4 shadow-sm small:mt-0 small:flex small:gap-6",
          open ? "flex" : "hidden"
        )}
      >
        <SortProducts currencyCode={currencyCode} />
        <CurrentRefinements currencyCode={currencyCode} />
        <OptionRefinements />
        <PriceRange currencyCode={currencyCode} />
        <OnSaleToggle currencyCode={currencyCode} />
        <RefinementGroup attribute={CATEGORY_ATTRIBUTE} title="Category" />
        <RefinementGroup attribute={LABELS_ATTRIBUTE} title="Labels" />
      </div>
    </div>
  )
}

export default StoreRefinements
