import { MedusaError, MedusaService } from "@medusajs/framework/utils"
import PartProfile from "./models/part-profile"
import Supplier from "./models/supplier"
import StockMovement from "./models/stock-movement"
import Shipment from "./models/shipment"
import ShipmentFee from "./models/shipment-fee"
import ShipmentItem from "./models/shipment-item"
import ImportBatch from "./models/import-batch"
import {
  AllocationMethod,
  allocate,
  roundCents,
  weightedAverageLandedCost,
} from "./lib/landed-cost"

class WarehouseModuleService extends MedusaService({
  PartProfile,
  Supplier,
  StockMovement,
  Shipment,
  ShipmentFee,
  ShipmentItem,
  ImportBatch,
}) {
  /**
   * Generate a shipment number: SHP-YYYY-XXXXX (import) / DOM-YYYY-XXXXX
   * (domestic). Sequential per year based on existing count, with a random
   * fallback suffix on collision handled by the unique index.
   */
  async nextShipmentNumber(type: "IMPORT" | "DOMESTIC"): Promise<string> {
    const prefix = type === "DOMESTIC" ? "DOM" : "SHP"
    const year = new Date().getFullYear()
    const [, count] = await this.listAndCountShipments(
      { shipment_type: type },
      { select: ["id"], take: 1 }
    )
    const seq = String(count + 1).padStart(5, "0")
    return `${prefix}-${year}-${seq}`
  }

  /**
   * Generate an import batch number: IMP-YYYY-XXXXX.
   */
  async nextBatchNumber(
    type: "PARTS" | "CROSS_REFERENCES" | "FITMENT" | "SALES"
  ): Promise<string> {
    const prefixes: Record<string, string> = {
      PARTS: "IMP",
      CROSS_REFERENCES: "XREF-IMP",
      FITMENT: "FIT-IMP",
      SALES: "SINV-IMP",
    }
    const year = new Date().getFullYear()
    const [, count] = await this.listAndCountImportBatches(
      { batch_type: type },
      { select: ["id"], take: 1 }
    )
    const seq = String(count + 1).padStart(5, "0")
    return `${prefixes[type]}-${year}-${seq}`
  }

  /**
   * Recalculate landed cost for a shipment: sums fees, allocates them across
   * items by the chosen method, and persists per-item and shipment totals.
   * Ported from the legacy calculate route.
   */
  async recalculateLandedCost(
    shipmentId: string,
    method: AllocationMethod = "VALUE"
  ) {
    const shipment = await this.retrieveShipment(shipmentId, {
      relations: ["fees", "items"],
    })

    const items = shipment.items ?? []
    if (!items.length) {
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "Shipment has no items to allocate fees across"
      )
    }

    const totalFees = roundCents(
      (shipment.fees ?? []).reduce((sum, f) => sum + (f.amount || 0), 0)
    )
    const totalFOB = roundCents(
      items.reduce((sum, i) => sum + (i.total_fob_value || 0), 0)
    )

    const allocations = allocate(
      method,
      items.map((i) => ({
        fobValue: i.total_fob_value || 0,
        quantity: i.ordered_qty || 0,
        weight: i.unit_weight ? i.unit_weight * (i.ordered_qty || 0) : null,
      })),
      totalFees
    )

    const updates = items.map((item, idx) => {
      const allocatedFees = roundCents(allocations[idx].allocatedFees)
      const qty = item.ordered_qty || 0
      const unitLandedCost =
        qty > 0
          ? roundCents((item.total_fob_value + allocatedFees) / qty)
          : 0
      return {
        id: item.id,
        allocated_fees: allocatedFees,
        unit_landed_cost: unitLandedCost,
        total_landed_cost: roundCents(item.total_fob_value + allocatedFees),
      }
    })

    await this.updateShipmentItems(updates)

    const totalLanded = roundCents(totalFOB + totalFees)
    await this.updateShipments({
      id: shipmentId,
      total_fob_value: totalFOB,
      total_fees: totalFees,
      total_landed_cost: totalLanded,
    })

    return {
      shipmentId,
      allocationMethod: method,
      totalFOBValue: totalFOB,
      totalFees,
      totalLandedCost: totalLanded,
      items: updates.map((u, idx) => ({
        itemId: u.id,
        partSku: items[idx].part_sku,
        fobValue: items[idx].total_fob_value,
        fobPercentage: roundCents(allocations[idx].percentage),
        allocatedFees: u.allocated_fees,
        unitLandedCost: u.unit_landed_cost,
        totalLandedCost: u.total_landed_cost,
      })),
    }
  }

  /**
   * Apply a shipment's landed costs to the part profiles: sets
   * last_landed_cost from this shipment and recomputes the cross-shipment
   * weighted average. Returns the number of profiles updated.
   */
  async applyLandedCostToParts(shipmentId: string): Promise<number> {
    const shipment = await this.retrieveShipment(shipmentId, {
      relations: ["items"],
    })

    let updated = 0
    for (const item of shipment.items ?? []) {
      if (!item.part_sku || item.unit_landed_cost <= 0) {
        continue
      }

      const profiles = await this.listPartProfiles(
        { part_sku: item.part_sku },
        { take: 1 }
      )
      if (!profiles.length) {
        continue
      }

      const avg = await this.computeAverageLandedCost(item.part_sku)
      await this.updatePartProfiles({
        id: profiles[0].id,
        last_landed_cost: item.unit_landed_cost,
        avg_landed_cost: avg,
      })
      updated++
    }

    return updated
  }

  /**
   * Weighted-average landed cost for a SKU across all shipment items.
   */
  async computeAverageLandedCost(partSku: string): Promise<number | null> {
    const lines = await this.listShipmentItems(
      { part_sku: partSku },
      {
        select: ["unit_landed_cost", "received_qty", "ordered_qty"],
        take: 1000,
      }
    )

    return weightedAverageLandedCost(
      lines.map((l) => ({
        unitLandedCost: l.unit_landed_cost || 0,
        receivedQty: l.received_qty || 0,
        orderedQty: l.ordered_qty || 0,
      }))
    )
  }
}

export default WarehouseModuleService
