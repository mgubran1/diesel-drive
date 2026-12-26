import { MedusaRequest, MedusaResponse } from "@medusajs/framework/http"

/**
 * GET /login
 *
 * Easy address for staff. The admin dashboard itself stays at /app.
 */
export const GET = async (_req: MedusaRequest, res: MedusaResponse) => {
  res.redirect(302, "/app/login")
}
