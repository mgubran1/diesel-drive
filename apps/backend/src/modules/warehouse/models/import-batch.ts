import { model } from "@medusajs/framework/utils"

/**
 * One CSV import session, tracked for undo.
 * changes holds the per-SKU effect of the batch:
 * { created_skus: string[], updated_skus: string[],
 *   quantity_changes: { sku, delta }[] }
 */
const ImportBatch = model
  .define("import_batch", {
    id: model.id({ prefix: "impb" }).primaryKey(),
    batch_number: model.text(),
    batch_type: model.enum(["PARTS", "CROSS_REFERENCES", "FITMENT", "SALES"])
      .default("PARTS"),
    file_name: model.text().nullable(),
    created_count: model.number().default(0),
    updated_count: model.number().default(0),
    skipped_count: model.number().default(0),
    error_count: model.number().default(0),
    status: model
      .enum(["COMPLETED", "PARTIAL", "REVERTED"])
      .default("COMPLETED"),
    reverted_at: model.dateTime().nullable(),
    reverted_by: model.text().nullable(),
    revert_reason: model.text().nullable(),
    changes: model.json().nullable(),
    error_messages: model.json().nullable(),
    shipment_id: model.text().nullable(),
    imported_by: model.text().nullable(),
  })
  .indexes([
    { on: ["batch_number"], unique: true },
    { on: ["status"] },
  ])

export default ImportBatch
