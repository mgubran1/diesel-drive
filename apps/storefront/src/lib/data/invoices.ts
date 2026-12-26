"use server"

import { sdk } from "@lib/config"
import { getAuthHeaders } from "./cookies"

export interface CustomerInvoice {
  id: string
  invoice_number: string
  order_id: string
  order_display_id: number | null
  total: number
  paid_amount: number
  payment_status: "PENDING" | "PARTIAL" | "PAID" | "REFUNDED" | "VOID"
  due_date: string | null
  created_at: string
}

export async function listMyInvoices(): Promise<CustomerInvoice[]> {
  const authHeaders = await getAuthHeaders()
  if (!("authorization" in authHeaders)) {
    return []
  }
  try {
    const { invoices } = await sdk.client.fetch<{
      invoices: CustomerInvoice[]
    }>(`/store/invoices`, {
      method: "GET",
      headers: authHeaders,
      cache: "no-store",
    })
    return invoices
  } catch {
    return []
  }
}
