import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import { importPartsRows } from "../../../../lib/import-parts-core"

/**
 * POST /admin/warehouse/import-parts
 * Body: { rows: Record<string, string>[], file_name?: string, execute?: boolean }
 *
 * The admin Import CSV screen parses the file client-side (PapaParse) and
 * posts the raw header-keyed rows here. execute=false returns the dry-run
 * report; execute=true applies and returns the reconciliation.
 */
export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const body = (req.body ?? {}) as {
    rows?: Record<string, unknown>[]
    file_name?: string
    execute?: boolean
  }

  if (!Array.isArray(body.rows) || !body.rows.length) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "rows is required and must be a non-empty array"
    )
  }
  if (body.rows.length > 20000) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "Import at most 20,000 rows per batch"
    )
  }

  const report = await importPartsRows(req.scope, body.rows, {
    execute: Boolean(body.execute),
    fileName: body.file_name ?? null,
    importedBy: req.auth_context.actor_id,
  })

  res.json({ report })
}
