import { model } from "@medusajs/framework/utils"

/**
 * A fitment record: which trucks a part fits.
 *
 * Heavy-duty fitment is make / model / year-range plus free-form engine and
 * notes (the same truck year can carry different engines). A part has many
 * fitment rows; a VIN decode maps to make / model / year and filters these.
 */
const Fitment = model
  .define("fitment", {
    id: model.id({ prefix: "fit" }).primaryKey(),
    part_sku: model.text().searchable(),
    make: model.text().searchable(),
    truck_model: model.text().searchable(),
    year_start: model.number().nullable(),
    year_end: model.number().nullable(),
    engine: model.text().nullable(),
    notes: model.text().nullable(),
  })
  .indexes([
    { on: ["part_sku"] },
    { on: ["make", "truck_model"] },
  ])

export default Fitment
