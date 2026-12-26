import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { SITE_CONTENT_MODULE } from "../../../modules/site-content"
import SiteContentModuleService from "../../../modules/site-content/service"

/**
 * GET /store/site-content
 *
 * Everything the storefront shows that staff can edit: business details
 * (address, phone, email), home page settings, and the text pages.
 */
export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const content = req.scope.resolve<SiteContentModuleService>(
    SITE_CONTENT_MODULE
  )
  const site = await content.getContent()

  res.setHeader("Cache-Control", "public, max-age=30")
  res.json({
    business: site.business,
    home: site.home,
    pages: Object.fromEntries(
      site.pages.map((page) => [
        page.slug,
        { title: page.title, body: page.body, updated_at: page.updated_at },
      ])
    ),
  })
}
