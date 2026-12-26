import { MedusaContainer } from "@medusajs/framework";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { SITE_CONTENT_MODULE } from "../modules/site-content";
import SiteContentModuleService from "../modules/site-content/service";

/**
 * Fills the Site content screen with the store's current details and draft
 * page text. Runs once per missing item and never overwrites staff edits.
 */
export default async function siteContent({
  container,
}: {
  container: MedusaContainer;
}) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER);
  const content = container.resolve<SiteContentModuleService>(
    SITE_CONTENT_MODULE
  );
  const done = await content.seedDefaults();
  if (done.length) {
    logger.info(`Site content defaults added: ${done.join(", ")}`);
  }
}
