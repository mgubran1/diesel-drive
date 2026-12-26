import { defineLink } from "@medusajs/framework/utils"
import ProductModule from "@medusajs/medusa/product"
import WarehouseModule from "../modules/warehouse"

/**
 * One-to-one: each product (part) has one warehouse profile holding cost,
 * landed cost, bin location, and reorder settings.
 */
export default defineLink(
  ProductModule.linkable.product,
  WarehouseModule.linkable.partProfile
)
