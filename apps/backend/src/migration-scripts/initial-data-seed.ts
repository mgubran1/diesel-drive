import { MedusaContainer } from "@medusajs/framework";
import { DEFAULT_REGION_STORE_POLICIES } from "../lib/region-store-policies";
import {
  ContainerRegistrationKeys,
  ModuleRegistrationName,
  Modules,
  ProductStatus,
} from "@medusajs/framework/utils";
import {
  createApiKeysWorkflow,
  createInventoryLevelsWorkflow,
  createProductCategoriesWorkflow,
  createProductsWorkflow,
  createRegionsWorkflow,
  createSalesChannelsWorkflow,
  createShippingOptionsWorkflow,
  createStockLocationsWorkflow,
  createStoresWorkflow,
  createTaxRegionsWorkflow,
  linkSalesChannelsToApiKeyWorkflow,
  linkSalesChannelsToStockLocationWorkflow,
} from "@medusajs/medusa/core-flows";

/**
 * Initial data seed for the Diesel Drive heavy-duty truck parts store.
 *
 * Seeds a US-first store: USD currency, United States region, the Detroit
 * warehouse stock location (530 S. Rouge St.), make / part-type category
 * trees, US shipping options, and two sample parts so every surface renders.
 * Real catalog data is imported later by the CSV migration scripts.
 */

const TRUCK_MAKES = [
  "Freightliner",
  "Volvo",
  "Kenworth",
  "Peterbilt",
  "International",
  "Mack",
];

const PART_TYPES = [
  "Bumpers",
  "Hoods",
  "Fenders",
  "Grilles",
  "Headlights",
  "Mirrors",
  "Deer Guards",
  "Filters",
  "Sensors",
  "Air Lines",
];

export default async function initial_data_seed({
  container,
}: {
  container: MedusaContainer;
}) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const link = container.resolve(ContainerRegistrationKeys.LINK);
  const query = container.resolve(ContainerRegistrationKeys.QUERY);
  const fulfillmentModuleService = container.resolve(
    ModuleRegistrationName.FULFILLMENT
  );

  logger.info("Seeding Diesel Drive store data...");

  const { data: existingChannels } = await query.graph({
    entity: "sales_channel",
    fields: ["id", "name"],
  });
  if (existingChannels.some((channel) => channel.name === "Webstore")) {
    const { data: existingLocations } = await query.graph({
      entity: "stock_location",
      fields: ["id"],
    });
    const { data: existingLevels } = await query.graph({
      entity: "inventory_level",
      fields: ["id"],
    });
    if (existingLocations[0] && existingLevels.length === 0) {
      const { data: inventoryItems } = await query.graph({
        entity: "inventory_item",
        fields: ["id"],
      });
      if (inventoryItems.length) {
        await createInventoryLevelsWorkflow(container).run({
          input: {
            inventory_levels: inventoryItems.map((item) => ({
              location_id: existingLocations[0].id,
              stocked_quantity: 25,
              inventory_item_id: item.id,
            })),
          },
        });
      }
    }
    logger.info("Diesel Drive seed data already exists. Skipping.");
    return;
  }

  const {
    result: [defaultSalesChannel],
  } = await createSalesChannelsWorkflow(container).run({
    input: {
      salesChannelsData: [
        {
          name: "Webstore",
          description: "Diesel Drive online storefront",
        },
      ],
    },
  });

  const {
    result: [publishableApiKey],
  } = await createApiKeysWorkflow(container).run({
    input: {
      api_keys: [
        {
          title: "Webstore Publishable Key",
          type: "publishable",
          created_by: "",
        },
      ],
    },
  });

  await linkSalesChannelsToApiKeyWorkflow(container).run({
    input: {
      id: publishableApiKey.id,
      add: [defaultSalesChannel.id],
    },
  });

  await createStoresWorkflow(container).run({
    input: {
      stores: [
        {
          name: "Diesel Drive",
          supported_currencies: [
            {
              currency_code: "usd",
              is_default: true,
            },
          ],
          default_sales_channel_id: defaultSalesChannel.id,
        },
      ],
    },
  });

  logger.info("Seeding region data...");
  const { result: regionResult } = await createRegionsWorkflow(container).run({
    input: {
      regions: [
        {
          name: "United States",
          currency_code: "usd",
          countries: ["us"],
          payment_providers: ["pp_system_default"],
          metadata: DEFAULT_REGION_STORE_POLICIES,
        },
      ],
    },
  });
  const region = regionResult[0];
  logger.info("Finished seeding regions.");

  logger.info("Seeding tax regions...");
  await createTaxRegionsWorkflow(container).run({
    input: [
      {
        country_code: "us",
        provider_id: "tp_system",
      },
    ],
  });
  logger.info("Finished seeding tax regions.");

  logger.info("Seeding stock location data...");
  const { result: stockLocationResult } = await createStockLocationsWorkflow(
    container
  ).run({
    input: {
      locations: [
        {
          name: "Detroit Warehouse",
          address: {
            address_1: "530 S. Rouge St.",
            city: "Detroit",
            province: "MI",
            postal_code: "48217",
            country_code: "US",
          },
        },
      ],
    },
  });
  const stockLocation = stockLocationResult[0];

  await link.create({
    [Modules.STOCK_LOCATION]: {
      stock_location_id: stockLocation.id,
    },
    [Modules.FULFILLMENT]: {
      fulfillment_provider_id: "manual_manual",
    },
  });

  logger.info("Seeding fulfillment data...");
  // This is created by a migration script in core.
  const { data: shippingProfileResult } = await query.graph({
    entity: "shipping_profile",
    fields: ["id"],
  });
  const shippingProfile = shippingProfileResult[0];

  const fulfillmentSet = await fulfillmentModuleService.createFulfillmentSets({
    name: "Detroit Warehouse delivery",
    type: "shipping",
    service_zones: [
      {
        name: "United States",
        geo_zones: [
          {
            country_code: "us",
            type: "country",
          },
        ],
      },
    ],
  });

  await link.create({
    [Modules.STOCK_LOCATION]: {
      stock_location_id: stockLocation.id,
    },
    [Modules.FULFILLMENT]: {
      fulfillment_set_id: fulfillmentSet.id,
    },
  });

  const commonShippingRules = [
    {
      attribute: "enabled_in_store",
      value: "true",
      operator: "eq" as const,
    },
    {
      attribute: "is_return",
      value: "false",
      operator: "eq" as const,
    },
  ];

  await createShippingOptionsWorkflow(container).run({
    input: [
      {
        name: "Standard Ground",
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: fulfillmentSet.service_zones[0].id,
        shipping_profile_id: shippingProfile.id,
        type: {
          label: "Ground",
          description: "Ships in 3-5 business days.",
          code: "ground",
        },
        prices: [
          {
            currency_code: "usd",
            amount: 14.99,
          },
          {
            region_id: region.id,
            amount: 14.99,
          },
        ],
        rules: commonShippingRules,
      },
      {
        name: "Local Pickup (Detroit, MI)",
        price_type: "flat",
        provider_id: "manual_manual",
        service_zone_id: fulfillmentSet.service_zones[0].id,
        shipping_profile_id: shippingProfile.id,
        type: {
          label: "Pickup",
          description: "Free pickup at 530 S. Rouge St., Detroit MI 48217.",
          code: "pickup",
        },
        prices: [
          {
            currency_code: "usd",
            amount: 0,
          },
          {
            region_id: region.id,
            amount: 0,
          },
        ],
        rules: commonShippingRules,
      },
    ],
  });
  logger.info("Finished seeding fulfillment data.");

  await linkSalesChannelsToStockLocationWorkflow(container).run({
    input: {
      id: stockLocation.id,
      add: [defaultSalesChannel.id],
    },
  });
  logger.info("Finished seeding stock location data.");

  logger.info("Seeding category data...");
  const { result: parentCategories } = await createProductCategoriesWorkflow(
    container
  ).run({
    input: {
      product_categories: [
        {
          name: "Shop by Make",
          handle: "makes",
          is_active: true,
        },
        {
          name: "Shop by Part Type",
          handle: "part-types",
          is_active: true,
        },
      ],
    },
  });
  const makesParent = parentCategories.find((c) => c.handle === "makes")!;
  const typesParent = parentCategories.find((c) => c.handle === "part-types")!;

  const { result: childCategories } = await createProductCategoriesWorkflow(
    container
  ).run({
    input: {
      product_categories: [
        ...TRUCK_MAKES.map((name) => ({
          name,
          is_active: true,
          parent_category_id: makesParent.id,
        })),
        ...PART_TYPES.map((name) => ({
          name,
          is_active: true,
          parent_category_id: typesParent.id,
        })),
      ],
    },
  });
  const categoryByName = new Map(childCategories.map((c) => [c.name, c]));
  logger.info("Finished seeding category data.");

  logger.info("Seeding sample products...");
  await createProductsWorkflow(container).run({
    input: {
      products: [
        {
          title: "Diesel Drive Fuel Filter for Volvo VNL - 22480372",
          category_ids: [
            categoryByName.get("Volvo")!.id,
            categoryByName.get("Filters")!.id,
          ],
          description:
            "Diesel Drive replacement fuel filter for Volvo VNL trucks. Direct replacement for OEM 22480372. Fits Volvo D11, D13, and D16 engines.",
          handle: "dd-v-22480372",
          weight: 907,
          status: ProductStatus.PUBLISHED,
          shipping_profile_id: shippingProfile.id,
          options: [
            {
              title: "Default",
              values: ["Default"],
            },
          ],
          variants: [
            {
              title: "Default",
              sku: "DD-V-22480372",
              options: {
                Default: "Default",
              },
              prices: [
                {
                  amount: 19.99,
                  currency_code: "usd",
                },
              ],
            },
          ],
          sales_channels: [
            {
              id: defaultSalesChannel.id,
            },
          ],
        },
        {
          title: "Aftermarket Central Bumper for 18+ Volvo VNL",
          category_ids: [
            categoryByName.get("Volvo")!.id,
            categoryByName.get("Bumpers")!.id,
          ],
          description:
            "Aftermarket replacement central bumper for 2018+ Volvo VNL. Direct-fit replacement, primed and ready for paint. Ships freight.",
          handle: "gs-v-079",
          weight: 18143,
          status: ProductStatus.PUBLISHED,
          shipping_profile_id: shippingProfile.id,
          options: [
            {
              title: "Default",
              values: ["Default"],
            },
          ],
          variants: [
            {
              title: "Default",
              sku: "GS-V-079",
              options: {
                Default: "Default",
              },
              prices: [
                {
                  amount: 449.99,
                  currency_code: "usd",
                },
              ],
            },
          ],
          sales_channels: [
            {
              id: defaultSalesChannel.id,
            },
          ],
        },
      ],
    },
  });
  logger.info("Finished seeding sample products.");

  logger.info("Seeding inventory levels.");

  const { data: inventoryItems } = await query.graph({
    entity: "inventory_item",
    fields: ["id"],
  });

  await createInventoryLevelsWorkflow(container).run({
    input: {
      inventory_levels: inventoryItems.map((item) => ({
        location_id: stockLocation.id,
        stocked_quantity: 25,
        inventory_item_id: item.id,
      })),
    },
  });

  logger.info("Finished seeding inventory levels data.");
}
