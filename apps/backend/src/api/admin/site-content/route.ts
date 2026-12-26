import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { SITE_CONTENT_MODULE } from "../../../modules/site-content"
import SiteContentModuleService from "../../../modules/site-content/service"

/** GET /admin/site-content — business details, home settings, and pages. */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const content = req.scope.resolve<SiteContentModuleService>(
    SITE_CONTENT_MODULE
  )
  res.json(await content.getContent())
}

/**
 * POST /admin/site-content
 * Body: { business?: {...}, home?: { show_make_logos?: boolean } }
 * Only the fields that are sent are changed.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const content = req.scope.resolve<SiteContentModuleService>(
    SITE_CONTENT_MODULE
  )
  const body = (req.body ?? {}) as {
    business?: Record<string, unknown>
    home?: { show_make_logos?: unknown }
  }

  if (body.business) {
    await content.saveBusiness(body.business)
  }
  if (body.home) {
    await content.saveHome(body.home)
  }

  res.json(await content.getContent())
}
