import { model } from "@medusajs/framework/utils"

/**
 * A named group of site settings stored as JSON, for example the business
 * details or the home page options. Edited in the admin's Site content screen.
 */
const SiteSetting = model
  .define("site_setting", {
    id: model.id({ prefix: "ddset" }).primaryKey(),
    key: model.text(),
    value: model.json().nullable(),
  })
  .indexes([{ on: ["key"], unique: true }])

export default SiteSetting
