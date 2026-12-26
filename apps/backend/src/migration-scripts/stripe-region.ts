import { MedusaContainer } from "@medusajs/framework";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { updateRegionsWorkflow } from "@medusajs/medusa/core-flows";

const STRIPE_PROVIDER_ID = "pp_stripe_stripe";

/**
 * Adds card payments (Stripe) to every region that does not have it yet.
 * The manual provider stays, because approved wholesale accounts pay on
 * invoice. Does nothing when Stripe is not configured.
 */
export default async function stripeRegion({
  container,
}: {
  container: MedusaContainer;
}) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);

  const { data: providers } = await query.graph({
    entity: "payment_provider",
    fields: ["id", "is_enabled"],
    filters: { id: STRIPE_PROVIDER_ID },
  });
  if (!providers.some((provider) => provider.is_enabled)) {
    logger.info("Stripe is not configured; regions were left unchanged.");
    return;
  }

  const { data: regions } = await query.graph({
    entity: "region",
    fields: ["id", "name", "payment_providers.id"],
  });

  for (const region of regions) {
    const current = (region.payment_providers ?? [])
      .map((provider) => provider?.id)
      .filter((id): id is string => Boolean(id));
    if (current.includes(STRIPE_PROVIDER_ID)) {
      continue;
    }
    await updateRegionsWorkflow(container).run({
      input: {
        selector: { id: region.id },
        update: { payment_providers: [...current, STRIPE_PROVIDER_ID] },
      },
    });
    logger.info(`Card payments (Stripe) added to region ${region.name}.`);
  }
}
