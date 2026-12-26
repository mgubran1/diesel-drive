"use client"

import { useActionState } from "react"
import { quickOrderAdd, QuickOrderResult } from "@lib/data/quick-order"
import { Button } from "@modules/common/components/ui"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

const initialState: QuickOrderResult = { error: null, added: 0, missing: [] }

export default function QuickOrderForm({
  countryCode,
}: {
  countryCode: string
}) {
  const [state, formAction, pending] = useActionState(
    quickOrderAdd,
    initialState
  )

  return (
    <form action={formAction} className="flex flex-col gap-4">
      <input type="hidden" name="country_code" value={countryCode} />
      <textarea
        name="lines"
        rows={8}
        required
        placeholder={"GS-V-079, 2\n22480372, 12\nGS-FR-126"}
        className="w-full rounded-md border border-ui-border-base bg-ui-bg-field p-4 font-mono text-small-regular"
        data-testid="quick-order-lines"
      />

      {state.added > 0 && (
        <div className="rounded-rounded border border-emerald-200 bg-emerald-50 p-4 text-small-regular text-emerald-800">
          Added {state.added} {state.added === 1 ? "item" : "items"} to your
          cart.{" "}
          <LocalizedClientLink href="/cart" className="underline font-semibold">
            View cart
          </LocalizedClientLink>
        </div>
      )}
      {state.missing.length > 0 && (
        <div className="rounded-rounded border border-amber-200 bg-amber-50 p-4 text-small-regular text-amber-900">
          Not found: {state.missing.join(", ")} — check the numbers or{" "}
          <LocalizedClientLink href="/contact" className="underline">
            send us the list
          </LocalizedClientLink>
          .
        </div>
      )}
      {state.error && (
        <p className="text-small-regular text-rose-600">{state.error}</p>
      )}

      <Button type="submit" isLoading={pending} className="self-start">
        Add all to cart
      </Button>
    </form>
  )
}
