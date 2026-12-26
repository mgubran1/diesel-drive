"use server"

import { sdk } from "@lib/config"
import { getAuthHeaders } from "./cookies"

export interface WholesaleApplication {
  id: string
  company_name: string
  ein: string | null
  contact_name: string | null
  phone: string | null
  address: string | null
  city: string | null
  state: string | null
  zip_code: string | null
  requested_tier: "DEALER" | "DISTRIBUTOR"
  tier: "DEALER" | "DISTRIBUTOR" | null
  status: "PENDING" | "APPROVED" | "REJECTED"
  resale_cert_number: string | null
  allow_pay_on_invoice: boolean
  rejection_reason: string | null
  created_at: string
}

/** The signed-in customer's wholesale application, or null. */
export async function getWholesaleApplication(): Promise<WholesaleApplication | null> {
  const authHeaders = await getAuthHeaders()
  if (!("authorization" in authHeaders)) {
    return null
  }
  try {
    const { application } = await sdk.client.fetch<{
      application: WholesaleApplication | null
    }>(`/store/wholesale`, {
      method: "GET",
      headers: authHeaders,
      cache: "no-store",
    })
    return application
  } catch {
    return null
  }
}

export async function submitWholesaleApplication(
  _state: { error: string | null; success: boolean },
  formData: FormData
): Promise<{ error: string | null; success: boolean }> {
  const authHeaders = await getAuthHeaders()
  if (!("authorization" in authHeaders)) {
    return { error: "Sign in to apply for a wholesale account.", success: false }
  }

  const body = {
    company_name: String(formData.get("company_name") ?? ""),
    ein: String(formData.get("ein") ?? ""),
    contact_name: String(formData.get("contact_name") ?? ""),
    phone: String(formData.get("phone") ?? ""),
    address: String(formData.get("address") ?? ""),
    city: String(formData.get("city") ?? ""),
    state: String(formData.get("state") ?? ""),
    zip_code: String(formData.get("zip_code") ?? ""),
    requested_tier: String(formData.get("requested_tier") ?? "DEALER"),
    resale_cert_number: String(formData.get("resale_cert_number") ?? ""),
    notes: String(formData.get("notes") ?? ""),
  }

  if (!body.company_name.trim()) {
    return { error: "Company name is required.", success: false }
  }

  try {
    await sdk.client.fetch(`/store/wholesale`, {
      method: "POST",
      headers: authHeaders,
      body,
      cache: "no-store",
    })
    return { error: null, success: true }
  } catch (e) {
    return { error: (e as Error).message, success: false }
  }
}
