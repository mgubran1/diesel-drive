import { defineLink } from "@medusajs/framework/utils"
import ProductModule from "@medusajs/medusa/product"
import PartsCatalogModule from "../modules/parts-catalog"

/**
 * One-to-many: a product (part) has many cross-reference (interchange)
 * numbers shown on the product page and used by search.
 */
export default defineLink(ProductModule.linkable.product, {
  linkable: PartsCatalogModule.linkable.crossReference,
  isList: true,
})
