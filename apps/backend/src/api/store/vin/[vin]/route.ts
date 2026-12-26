import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"
import { decodeVin, isValidVin } from "../../../../lib/vin"

/**
 * GET /store/vin/:vin
 * Decode a truck VIN through NHTSA vPIC (cached). Used by search and the
 * "My Trucks" account page.
 */
export const GET = async (req: MedusaRequest, res: MedusaResponse) => {
  const vin = (req.params.vin || "").toUpperCase().trim()

  if (!isValidVin(vin)) {
    res.status(400).json({
      message:
        "A VIN is 17 characters (letters and digits, no I, O, or Q). Check the number and try again.",
    })
    return
  }

  const decoded = await decodeVin(vin)
  res.json({ vehicle: decoded })
}
