"use client"

import { ChevronDownMini } from "@medusajs/icons"
import clsx from "clsx"
import { useState } from "react"
import { useRefinementList } from "react-instantsearch"

type RefinementGroupProps = {
  attribute: string
  title: string
  defaultOpen?: boolean
}

/**
 * A collapsible checkbox filter. It starts closed so a long list, such as
 * categories, does not push the products down the page. A group with a
 * selected value shows its count on the header while closed.
 */
const RefinementGroup = ({
  attribute,
  title,
  defaultOpen = false,
}: RefinementGroupProps) => {
  const { items, refine } = useRefinementList({
    attribute,
    limit: 20,
    sortBy: ["count:desc", "name:asc"],
  })
  const [open, setOpen] = useState(defaultOpen)

  if (!items.length) {
    return null
  }

  const selected = items.filter((item) => item.isRefined).length

  return (
    <div className="flex flex-col">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex w-full items-center justify-between py-1 text-left"
        data-testid={`refinement-toggle-${attribute}`}
      >
        <span className="txt-compact-small-plus text-ui-fg-subtle">
          {title}
          <span className="ml-1.5 text-ui-fg-muted">
            ({selected > 0 ? `${selected} selected` : items.length})
          </span>
        </span>
        <ChevronDownMini
          className={clsx("text-ui-fg-muted transition-transform duration-150", {
            "rotate-180": open,
          })}
        />
      </button>
      <ul
        className={clsx(
          "grid-cols-2 gap-x-4 gap-y-2 pt-3 small:grid-cols-1",
          open ? "grid" : "hidden"
        )}
      >
        {items.map((item) => (
          <li key={item.value} className="min-w-0">
            <label className="flex cursor-pointer items-start gap-x-2">
              <input
                type="checkbox"
                checked={item.isRefined}
                onChange={() => refine(item.value)}
                className="mt-1 shrink-0 accent-ui-fg-interactive"
                data-testid={`refinement-${attribute}`}
              />
              <span
                className={clsx("text-small-regular min-w-0 break-words", {
                  "text-ui-fg-base": item.isRefined,
                  "text-ui-fg-subtle": !item.isRefined,
                })}
              >
                {item.label}
              </span>
              <span className="text-small-regular shrink-0 text-ui-fg-muted">
                ({item.count})
              </span>
            </label>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default RefinementGroup
