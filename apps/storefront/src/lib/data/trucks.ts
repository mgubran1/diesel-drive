"use server"

import { revalidateTag } from "next/cache"
import { retrieveCustomer, updateCustomer } from "@lib/data/customer"
import { decodeVinAction } from "@lib/data/parts-search"
import { getCacheTag } from "./cookies"

export interface SavedTruck {
  id: string
  vin: string | null
  make: string
  model: string | null
  year: number | null
  engine: string | null
  nickname: string | null
}

const getTrucks = (metadata: Record<string, unknown> | null | undefined) =>
  (Array.isArray(metadata?.trucks) ? metadata!.trucks : []) as SavedTruck[]

export async function listMyTrucks(): Promise<SavedTruck[]> {
  const customer = await retrieveCustomer()
  return getTrucks(customer?.metadata)
}

export async function addTruckByVin(
  _state: { error: string | null; success: boolean },
  formData: FormData
): Promise<{ error: string | null; success: boolean }> {
  const vin = String(formData.get("vin") ?? "").trim()
  const nickname = String(formData.get("nickname") ?? "").trim() || null

  try {
    const vehicle = await decodeVinAction(vin)
    if (!vehicle.make) {
      return {
        error:
          vehicle.error ||
          "That VIN could not be decoded. Double-check it and try again.",
        success: false,
      }
    }

    const customer = await retrieveCustomer()
    if (!customer) {
      return { error: "Sign in to save trucks.", success: false }
    }

    const trucks = getTrucks(customer.metadata)
    if (trucks.some((t) => t.vin === vehicle.vin)) {
      return { error: "That truck is already saved.", success: false }
    }

    trucks.push({
      id: `truck_${Date.now().toString(36)}`,
      vin: vehicle.vin,
      make: vehicle.make,
      model: vehicle.model,
      year: vehicle.year,
      engine: vehicle.engine_model,
      nickname,
    })

    await updateCustomer({ metadata: { ...customer.metadata, trucks } })
    revalidateTag(await getCacheTag("customers"), { expire: 0 })
    return { error: null, success: true }
  } catch (e) {
    return { error: (e as Error).message, success: false }
  }
}

export async function removeTruck(truckId: string): Promise<void> {
  const customer = await retrieveCustomer()
  if (!customer) {
    return
  }
  const trucks = getTrucks(customer.metadata).filter((t) => t.id !== truckId)
  await updateCustomer({ metadata: { ...customer.metadata, trucks } })
  revalidateTag(await getCacheTag("customers"), { expire: 0 })
}
