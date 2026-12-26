import { Metadata } from "next"
import { notFound } from "next/navigation"
import { retrieveCustomer } from "@lib/data/customer"
import { listMyTrucks } from "@lib/data/trucks"
import TruckGarage from "@modules/account/components/truck-garage"

export const metadata: Metadata = {
  title: "My Trucks",
  description: "Save your trucks by VIN and shop parts that fit.",
}

export default async function TrucksPage() {
  const customer = await retrieveCustomer()
  if (!customer) {
    notFound()
  }

  const trucks = await listMyTrucks()

  return <TruckGarage trucks={trucks} />
}
