import { model } from "@medusajs/framework/utils"

/**
 * A text page of the store (shipping, returns, terms, privacy, contact,
 * customer service). Staff edit the title and body in the admin's Site
 * content screen; the storefront renders the body as Markdown.
 */
const SitePage = model
  .define("site_page", {
    id: model.id({ prefix: "ddpage" }).primaryKey(),
    slug: model.text().searchable(),
    title: model.text(),
    body: model.text().default(""),
  })
  .indexes([{ on: ["slug"], unique: true }])

export default SitePage
