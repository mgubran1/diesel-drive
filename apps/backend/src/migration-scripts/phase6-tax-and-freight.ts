import { MedusaContainer } from "@medusajs/framework";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import {
  createShippingOptionsWorkflow,
  updateTaxRegionsWorkflow,
} from "@medusajs/medusa/core-flows";
import { STRIPE_TAX_PROVIDER_ID } from "../modules/stripe-tax";
import { FREIGHT_OPTION_NAME, FREIGHT_TYPE_CODE } from "../lib/freight";

/**
 * Phase 6 data changes, safe to run more than once:
 *   1. US tax region uses the Stripe Tax provider.
 *   2. A "Freight" delivery option exists at $0. The freight charge is
 *      quoted by phone and added to the invoice by staff.
 */
export default async function phase6TaxAndFreight({
  container,
}: {
  container: MedusaContainer;
}) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);

  // ---- 1) Tax provider ------------------------------------------------------
  const { data: taxRegions } = await query.graph({
    entity: "tax_region",
    fields: ["id", "country_code", "province_code", "provider_id"],
    filters: { country_code: "us" },
  });
  const usRegion = taxRegions.find((r) => !r.province_code);
  if (usRegion && usRegion.provider_id !== STRIPE_TAX_PROVIDER_ID) {
    await updateTaxRegionsWorkflow(container).run({
      input: [{ id: usRegion.id, provider_id: STRIPE_TAX_PROVIDER_ID }],
    });
    logger.info("US tax region now uses Stripe Tax.");
  }

  // ---- 2) Freight delivery option ------------------------------------------
  const { data: options } = await query.graph({
    entity: "shipping_option",
    fields: [
      "id",
      "name",
      "service_zone_id",
      "shipping_profile_id",
      "provider_id",
      "type.code",
    ],
  });
  if (options.some((o) => o.type?.code === FREIGHT_TYPE_CODE)) {
    return;
  }
  const template =
    options.find((o) => o.type?.code === "ground") ??
    options.find((o) => o.type?.code !== "pickup") ??
    options[0];
  if (!template) {
    logger.warn("No shipping options found, freight option not created.");
    return;
  }

  const { data: regions } = await query.graph({
    entity: "region",
    fields: ["id", "currency_code"],
  });

  await createShippingOptionsWorkflow(container).run({
    input: [
      {
        name: FREIGHT_OPTION_NAME,
        price_type: "flat",
        provider_id: template.provider_id ?? "manual_manual",
        service_zone_id: template.service_zone_id,
        shipping_profile_id: template.shipping_profile_id,
        type: {
          label: "Freight",
          description:
            "Oversized parts ship by freight truck. We call with the freight quote before anything is charged.",
          code: FREIGHT_TYPE_CODE,
        },
        prices: [
          { currency_code: "usd", amount: 0 },
          ...regions
            .filter((r) => r.currency_code === "usd")
            .map((r) => ({ region_id: r.id, amount: 0 })),
        ],
        rules: [
          { attribute: "enabled_in_store", value: "true", operator: "eq" as const },
          { attribute: "is_return", value: "false", operator: "eq" as const },
        ],
      },
    ],
  });
  logger.info(`Created the "${FREIGHT_OPTION_NAME}" delivery option.`);
}
