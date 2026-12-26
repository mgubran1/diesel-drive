import { defineLink } from "@medusajs/framework/utils"
import ProductModule from "@medusajs/medusa/product"
import PartsCatalogModule from "../modules/parts-catalog"

/**
 * One-to-many: a product (part) has many fitment rows (make / model /
 * year range) shown on the product page and used by VIN search.
 */
export default defineLink(ProductModule.linkable.product, {
  linkable: PartsCatalogModule.linkable.fitment,
  isList: true,
})
