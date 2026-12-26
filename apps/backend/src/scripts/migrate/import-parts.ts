import * as fs from "fs"
import * as path from "path"
import Papa from "papaparse"
import { ExecArgs } from "@medusajs/framework/types"
import { ContainerRegistrationKeys } from "@medusajs/framework/utils"
import { importPartsRows } from "../../lib/import-parts-core"

/**
 * Parts CSV importer with dry-run and reconciliation report.
 *
 * Usage:
 *   pnpm exec medusa exec ./src/scripts/migrate/import-parts.ts <file.csv>          # dry run
 *   pnpm exec medusa exec ./src/scripts/migrate/import-parts.ts <file.csv> execute  # apply
 *
 * The same engine powers the admin "Import CSV" screen; see
 * src/lib/import-parts-core.ts for the full behavior.
 */
export default async function importParts({ container, args }: ExecArgs) {
  const logger = container.resolve(ContainerRegistrationKeys.LOGGER)

  const fileArg = (args || []).find(
    (a) => !a.startsWith("--") && a.toLowerCase() !== "execute"
  )
  const execute = (args || []).some(
    (a) => a === "--execute" || a.toLowerCase() === "execute"
  )

  if (!fileArg) {
    logger.error(
      "Usage: medusa exec ./src/scripts/migrate/import-parts.ts <file.csv> [execute]"
    )
    return
  }

  const filePath = path.resolve(fileArg)
  if (!fs.existsSync(filePath)) {
    logger.error(`File not found: ${filePath}`)
    return
  }

  const csvText = fs.readFileSync(filePath, "utf8")
  const parsed = Papa.parse<Record<string, unknown>>(csvText, {
    header: true,
    skipEmptyLines: "greedy",
    transformHeader: (h) => h.trim(),
  })

  const report = await importPartsRows(container, parsed.data, {
    execute,
    fileName: path.basename(filePath),
    importedBy: "migration-script",
  })

  logger.info("==========================================")
  logger.info(`Parts import ${execute ? "EXECUTE" : "DRY RUN"}: ${filePath}`)
  logger.info(`Rows in file:        ${report.file_rows}`)
  logger.info(`Valid parts:         ${report.valid_parts}`)
  logger.info(`Errors:              ${report.errors.length}`)
  logger.info(`Warnings:            ${report.warnings.length}`)
  logger.info(`Total units:         ${report.total_units}`)
  logger.info(`Total cost value:    $${report.total_cost_value.toFixed(2)}`)
  logger.info("==========================================")
  report.errors.slice(0, 20).forEach((e) => logger.error(`  ${e}`))
  report.warnings.slice(0, 20).forEach((w) => logger.warn(`  ${w}`))

  if (!report.executed) {
    if (report.errors.length && execute) {
      logger.error("Fix the errors above before importing with execute.")
    } else if (!execute) {
      logger.info(`Dry run complete. Re-run with "execute" appended to apply.`)
    }
    return
  }

  const r = report.reconciliation!
  logger.info("========== RECONCILIATION ==========")
  logger.info(`Batch:                ${report.batch_number}`)
  logger.info(`Created:              ${report.created}`)
  logger.info(`Updated:              ${report.updated}`)
  logger.info(`Errored:              ${report.errored}`)
  logger.info(
    `Parts in DB:          ${r.parts_in_db} (file: ${report.valid_parts}) ${r.parts_match ? "MATCH" : "MISMATCH"}`
  )
  logger.info(
    `Units in DB:          ${r.units_in_db} (file: ${report.total_units}) ${r.units_match ? "MATCH" : "MISMATCH"}`
  )
  logger.info(
    `Cost value in DB:     $${r.cost_value_in_db.toFixed(2)} (file: $${report.total_cost_value.toFixed(2)}) ${r.cost_match ? "MATCH" : "MISMATCH"}`
  )
  logger.info("====================================")
}
