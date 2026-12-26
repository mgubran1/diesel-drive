import { MedusaService } from "@medusajs/framework/utils"
import CrossReference from "./models/cross-reference"
import Fitment from "./models/fitment"
import { normalizePartNumber } from "./lib/normalize"

class PartsCatalogModuleService extends MedusaService({
  CrossReference,
  Fitment,
}) {
  /**
   * Find cross-references whose normalized number matches the search term.
   * Returns the SKUs of our parts that interchange with the given number.
   */
  async findSkusByCrossReference(term: string): Promise<string[]> {
    const normalized = normalizePartNumber(term)
    if (!normalized) {
      return []
    }

    const refs = await this.listCrossReferences(
      { ref_number_normalized: normalized },
      { select: ["part_sku"], take: 100 }
    )

    return [...new Set(refs.map((r) => r.part_sku))]
  }

  /**
   * Create a cross-reference, computing the normalized number automatically.
   */
  async addCrossReference(input: {
    part_sku: string
    ref_number: string
    ref_brand?: string | null
    ref_type?: "OEM" | "AFTERMARKET" | "SUPERSEDED"
    notes?: string | null
  }) {
    return await this.createCrossReferences({
      ...input,
      ref_number_normalized: normalizePartNumber(input.ref_number),
    })
  }

  /**
   * List fitment rows matching a decoded vehicle. A fitment row matches when
   * make matches (case-insensitive), the model matches when given, and the
   * year falls inside the row's year range (open-ended ranges match).
   */
  async findSkusByVehicle(input: {
    make: string
    model?: string
    year?: number
  }): Promise<string[]> {
    const fitments = await this.listFitments(
      { make: input.make.toUpperCase() },
      { take: 2000 }
    )

    const model = input.model?.toUpperCase()
    const year = input.year

    const matches = fitments.filter((f) => {
      if (model && !f.truck_model.toUpperCase().includes(model)) {
        return false
      }
      if (year) {
        if (f.year_start && year < f.year_start) {
          return false
        }
        if (f.year_end && year > f.year_end) {
          return false
        }
      }
      return true
    })

    return [...new Set(matches.map((f) => f.part_sku))]
  }
}

export default PartsCatalogModuleService
