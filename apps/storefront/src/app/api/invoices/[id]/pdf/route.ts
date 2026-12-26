import { NextRequest, NextResponse } from "next/server"
import { getAuthHeaders } from "@lib/data/cookies"

const BACKEND =
  process.env.NEXT_PUBLIC_MEDUSA_BACKEND_URL || "http://localhost:9000"

/**
 * Authenticated proxy so browsers can download invoice PDFs with the
 * customer's session cookie (the backend requires a bearer token).
 */
export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params
  const authHeaders = await getAuthHeaders()
  if (!("authorization" in authHeaders)) {
    return NextResponse.json({ message: "Sign in required" }, { status: 401 })
  }

  const res = await fetch(
    `${BACKEND}/store/invoices/${encodeURIComponent(id)}/pdf`,
    {
      headers: {
        ...authHeaders,
        "x-publishable-api-key":
          process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY ?? "",
      },
      cache: "no-store",
    }
  )

  if (!res.ok) {
    return NextResponse.json(
      { message: "Invoice not found" },
      { status: res.status }
    )
  }

  return new NextResponse(res.body, {
    headers: {
      "content-type": "application/pdf",
      "content-disposition":
        res.headers.get("content-disposition") ?? "attachment",
    },
  })
}
