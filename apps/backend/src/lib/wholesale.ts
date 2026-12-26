import { MedusaContainer } from "@medusajs/framework/types"
import { Modules } from "@medusajs/framework/utils"
import { createCustomerGroupsWorkflow } from "@medusajs/medusa/core-flows"

export const DEALER_GROUP = "Dealer"
export const DISTRIBUTOR_GROUP = "Distributor"

export interface WholesaleGroups {
  dealerGroupId: string
  distributorGroupId: string
}

/**
 * Idempotently ensure the two wholesale customer groups exist.
 *
 * Wholesale pricing works through price rules on variant prices:
 * a variant carries its retail price plus optional prices restricted to
 * the Dealer / Distributor groups via "customer.groups.id" rules. Signed-in
 * members of those groups automatically see their price.
 */
export async function ensureWholesaleGroups(
  container: MedusaContainer
): Promise<WholesaleGroups> {
  const customerModule = container.resolve(Modules.CUSTOMER)

  const existing = (
    await Promise.all(
      [DEALER_GROUP, DISTRIBUTOR_GROUP].map((name) =>
        customerModule.listCustomerGroups({ name }, { take: 1 })
      )
    )
  ).flat()
  const byName = new Map(existing.map((g) => [g.name, g.id]))

  const missing = [DEALER_GROUP, DISTRIBUTOR_GROUP].filter(
    (name) => !byName.has(name)
  )

  if (missing.length) {
    const { result } = await createCustomerGroupsWorkflow(container).run({
      input: {
        customersData: missing.map((name) => ({ name })),
      },
    })
    for (const group of result) {
      byName.set(group.name!, group.id)
    }
  }

  return {
    dealerGroupId: byName.get(DEALER_GROUP)!,
    distributorGroupId: byName.get(DISTRIBUTOR_GROUP)!,
  }
}
