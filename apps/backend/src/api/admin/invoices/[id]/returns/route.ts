import {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http"
import { MedusaError } from "@medusajs/framework/utils"
import {
  getStockLevel,
  setStockedQuantity,
} from "../../../../../lib/inventory-stock"
import { INVOICING_MODULE } from "../../../../../modules/invoicing"
import InvoicingModuleService from "../../../../../modules/invoicing/service"
import { WAREHOUSE_MODULE } from "../../../../../modules/warehouse"
import WarehouseModuleService from "../../../../../modules/warehouse/service"

/**
 * GET /admin/invoices/:id/returns
 * POST /admin/invoices/:id/returns
 * Body: { sku, quantity, reason, item_condition?, restock?, refund_method?, notes? }
 *
 * Returns units from an invoice line. Restocking puts resellable or damaged
 * units back on the shelf, matching the legacy return rules, and writes the
 * stock ledger.
 */
export const GET = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)
  const [returns, count] = await invoicing.listAndCountInvoiceReturns(
    { invoice_id: req.params.id },
    { order: { created_at: "DESC" } }
  )
  res.json({ returns, count })
}

export const POST = async (
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse
) => {
  const invoicing = req.scope.resolve<InvoicingModuleService>(INVOICING_MODULE)
  const warehouse = req.scope.resolve<WarehouseModuleService>(WAREHOUSE_MODULE)
  const body = (req.body ?? {}) as {
    sku?: string
    quantity?: number
    reason?: string
    item_condition?: "RESELLABLE" | "DAMAGED" | "DEFECTIVE"
    restock?: boolean
    refund_method?: string
    notes?: string
  }
  const sku = (body.sku ?? "").trim().toUpperCase()
  const quantity = Number(body.quantity ?? 0)
  const condition = body.item_condition ?? "RESELLABLE"
  const restock = body.restock !== false
  if (!sku || quantity <= 0 || !body.reason?.trim()) {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "sku, a positive quantity, and a reason are required"
    )
  }

  const result = await invoicing.recordReturn({
    invoice_id: req.params.id,
    sku,
    quantity,
    reason: body.reason,
    item_condition: condition,
    restock,
    refund_method: body.refund_method ?? null,
    notes: body.notes ?? null,
    processed_by: req.auth_context.actor_id,
  })

  const shouldRestock =
    restock && (condition === "RESELLABLE" || condition === "DAMAGED")
  let stocked: number | null = null
  if (shouldRestock) {
    try {
      const level = await getStockLevel(req.scope, sku)
      const stock = await setStockedQuantity(
        req.scope,
        sku,
        level.stocked_quantity + quantity
      )
      stocked = stock.after
      await warehouse.createStockMovements({
        part_sku: sku,
        movement_type: "RETURN",
        quantity_change: quantity,
        quantity_before: stock.before,
        quantity_after: stock.after,
        reference_type: "RETURN",
        reference_id: result.return.id,
        reason: `${result.return.return_number}: ${body.reason.trim()}`,
        created_by: req.auth_context.actor_id,
      })
    } catch (error) {
      throw error
    }
  } else {
    const level = await getStockLevel(req.scope, sku).catch(() => null)
    await warehouse.createStockMovements({
      part_sku: sku,
      movement_type: condition === "DEFECTIVE" ? "DAMAGE" : "RETURN",
      quantity_change: 0,
      quantity_before: level?.stocked_quantity ?? 0,
      quantity_after: level?.stocked_quantity ?? 0,
      reference_type: "RETURN",
      reference_id: result.return.id,
      reason: `${result.return.return_number}: not restocked (${condition})`,
      created_by: req.auth_context.actor_id,
    })
    stocked = level?.stocked_quantity ?? null
  }

  res.status(201).json({
    ...result,
    restocked: shouldRestock ? quantity : 0,
    stocked_quantity: stocked,
  })
}
