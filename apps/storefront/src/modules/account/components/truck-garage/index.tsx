"use client"

import { useActionState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { addTruckByVin, removeTruck, SavedTruck } from "@lib/data/trucks"
import { Button } from "@modules/common/components/ui"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

/**
 * "My Trucks" garage: save trucks by VIN, then shop parts that fit them.
 * Truck data lives on the customer's metadata.
 */
export default function TruckGarage({ trucks }: { trucks: SavedTruck[] }) {
  const [state, formAction, pending] = useActionState(addTruckByVin, {
    error: null,
    success: false,
  })
  const [removing, startRemove] = useTransition()
  const router = useRouter()

  return (
    <div className="w-full flex flex-col gap-y-8" data-testid="truck-garage">
      <div>
        <h1 className="text-2xl-semi">My Trucks</h1>
        <p className="text-base-regular text-ui-fg-subtle">
          Save your trucks by VIN and we&apos;ll show you the parts that fit.
          The VIN is on the driver&apos;s door jamb or the registration.
        </p>
      </div>

      <form
        action={formAction}
        className="flex flex-col small:flex-row gap-3 items-start"
      >
        <div className="flex-1 w-full">
          <input
            name="vin"
            required
            minLength={17}
            maxLength={17}
            placeholder="17-character VIN, e.g. 4V4NC9EH5KN217303"
            className="w-full h-10 px-4 border rounded-md border-ui-border-base bg-ui-bg-field txt-compact-medium font-mono uppercase"
            data-testid="vin-input"
          />
          {state.error && (
            <p className="text-small-regular text-rose-600 mt-1">
              {state.error}
            </p>
          )}
          {state.success && (
            <p className="text-small-regular text-emerald-600 mt-1">
              Truck added.
            </p>
          )}
        </div>
        <input
          name="nickname"
          placeholder="Nickname (optional)"
          className="w-full small:w-44 h-10 px-4 border rounded-md border-ui-border-base bg-ui-bg-field txt-compact-medium"
        />
        <Button type="submit" isLoading={pending} data-testid="add-truck-btn">
          Add truck
        </Button>
      </form>

      {trucks.length === 0 ? (
        <p className="text-ui-fg-subtle text-base-regular">
          No trucks saved yet.
        </p>
      ) : (
        <ul className="flex flex-col gap-4">
          {trucks.map((truck) => (
            <li
              key={truck.id}
              className="flex flex-col small:flex-row small:items-center justify-between gap-3 rounded-rounded border border-ui-border-base p-4"
            >
              <div>
                <p className="text-base-semi">
                  {truck.nickname ? `${truck.nickname} — ` : ""}
                  {truck.year ?? ""} {truck.make} {truck.model ?? ""}
                </p>
                <p className="text-small-regular text-ui-fg-subtle font-mono">
                  VIN {truck.vin}
                  {truck.engine ? ` · ${truck.engine} engine` : ""}
                </p>
              </div>
              <div className="flex gap-2">
                <LocalizedClientLink href={`/search?q=${truck.vin}`}>
                  <Button variant="secondary" size="small">
                    Shop parts for this truck
                  </Button>
                </LocalizedClientLink>
                <Button
                  variant="transparent"
                  size="small"
                  isLoading={removing}
                  onClick={() =>
                    startRemove(async () => {
                      await removeTruck(truck.id)
                      router.refresh()
                    })
                  }
                >
                  Remove
                </Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
