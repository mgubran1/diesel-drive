import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { SITE_CONTENT_MODULE } from "../../../../../modules/site-content"
import { PAGE_SLUGS } from "../../../../../modules/site-content/defaults"
import SiteContentModuleService from "../../../../../modules/site-content/service"

/**
 * POST /admin/site-content/pages/:slug
 * Body: { title?: string, body?: string }
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const slug = req.params.slug
  if (!(PAGE_SLUGS as readonly string[]).includes(slug)) {
    throw new MedusaError(MedusaError.Types.NOT_FOUND, `Unknown page ${slug}`)
  }
  const body = (req.body ?? {}) as { title?: unknown; body?: unknown }
  if (body.title !== undefined && !String(body.title).trim()) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "The page title cannot be empty"
    )
  }

  const content = req.scope.resolve<SiteContentModuleService>(
    SITE_CONTENT_MODULE
  )
  const page = await content.savePage(slug, body)
  res.json({ page })
}
