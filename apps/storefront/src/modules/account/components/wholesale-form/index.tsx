"use client"

import { useActionState } from "react"
import {
  submitWholesaleApplication,
  WholesaleApplication,
} from "@lib/data/wholesale"
import { Button } from "@modules/common/components/ui"

const inputCls =
  "w-full h-10 px-4 border rounded-md border-ui-border-base bg-ui-bg-field txt-compact-medium"

/**
 * Wholesale application: dealer / distributor account request with EIN and
 * resale certificate. Shows status once submitted.
 */
export default function WholesaleForm({
  application,
}: {
  application: WholesaleApplication | null
}) {
  const [state, formAction, pending] = useActionState(
    submitWholesaleApplication,
    { error: null, success: false }
  )

  if (application && application.status === "APPROVED") {
    return (
      <div className="rounded-rounded border border-emerald-200 bg-emerald-50 p-6">
        <h2 className="text-xl-semi text-emerald-900 mb-1">
          Wholesale account active
        </h2>
        <p className="text-base-regular text-emerald-800">
          {application.company_name} is approved as a{" "}
          <strong className="capitalize">
            {application.tier?.toLowerCase()}
          </strong>
          . Your prices are applied automatically while signed in
          {application.allow_pay_on_invoice
            ? ", and pay-on-invoice is available at checkout."
            : "."}
        </p>
      </div>
    )
  }

  if ((application && application.status === "PENDING") || state.success) {
    return (
      <div className="rounded-rounded border border-amber-200 bg-amber-50 p-6">
        <h2 className="text-xl-semi text-amber-900 mb-1">
          Application received
        </h2>
        <p className="text-base-regular text-amber-800">
          We&apos;re reviewing your wholesale application
          {application?.company_name ? ` for ${application.company_name}` : ""}
          . You&apos;ll see dealer pricing as soon as it&apos;s approved —
          usually within one business day. Questions? Call (313) 936-7479.
        </p>
      </div>
    )
  }

  return (
    <form action={formAction} className="flex flex-col gap-4 max-w-2xl">
      {application?.status === "REJECTED" && (
        <div className="rounded-rounded border border-rose-200 bg-rose-50 p-4 text-small-regular text-rose-800">
          Your previous application was declined
          {application.rejection_reason
            ? `: ${application.rejection_reason}`
            : ""}
          . You can re-apply below.
        </div>
      )}

      <div className="grid grid-cols-1 small:grid-cols-2 gap-4">
        <div className="small:col-span-2">
          <label className="text-small-regular text-ui-fg-subtle">
            Company name *
          </label>
          <input
            name="company_name"
            required
            className={inputCls}
            defaultValue={application?.company_name ?? ""}
          />
        </div>
        <div>
          <label className="text-small-regular text-ui-fg-subtle">
            EIN (tax ID)
          </label>
          <input
            name="ein"
            placeholder="XX-XXXXXXX"
            className={inputCls}
            defaultValue={application?.ein ?? ""}
          />
        </div>
        <div>
          <label className="text-small-regular text-ui-fg-subtle">
            Resale certificate #
          </label>
          <input
            name="resale_cert_number"
            className={inputCls}
            defaultValue={application?.resale_cert_number ?? ""}
          />
        </div>
        <div>
          <label className="text-small-regular text-ui-fg-subtle">
            Contact name
          </label>
          <input
            name="contact_name"
            className={inputCls}
            defaultValue={application?.contact_name ?? ""}
          />
        </div>
        <div>
          <label className="text-small-regular text-ui-fg-subtle">Phone</label>
          <input
            name="phone"
            type="tel"
            className={inputCls}
            defaultValue={application?.phone ?? ""}
          />
        </div>
        <div className="small:col-span-2">
          <label className="text-small-regular text-ui-fg-subtle">
            Business address
          </label>
          <input
            name="address"
            className={inputCls}
            defaultValue={application?.address ?? ""}
          />
        </div>
        <div>
          <label className="text-small-regular text-ui-fg-subtle">City</label>
          <input
            name="city"
            className={inputCls}
            defaultValue={application?.city ?? ""}
          />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="text-small-regular text-ui-fg-subtle">
              State
            </label>
            <input
              name="state"
              maxLength={2}
              placeholder="MI"
              className={inputCls}
              defaultValue={application?.state ?? ""}
            />
          </div>
          <div>
            <label className="text-small-regular text-ui-fg-subtle">ZIP</label>
            <input
              name="zip_code"
              className={inputCls}
              defaultValue={application?.zip_code ?? ""}
            />
          </div>
        </div>
        <div>
          <label className="text-small-regular text-ui-fg-subtle">
            Account type
          </label>
          <select
            name="requested_tier"
            className={inputCls}
            defaultValue={application?.requested_tier ?? "DEALER"}
          >
            <option value="DEALER">Dealer — repair shop / fleet</option>
            <option value="DISTRIBUTOR">Distributor — resells parts</option>
          </select>
        </div>
        <div className="small:col-span-2">
          <label className="text-small-regular text-ui-fg-subtle">
            Notes (volumes, makes you service, current suppliers...)
          </label>
          <textarea
            name="notes"
            rows={3}
            className="w-full px-4 py-2 border rounded-md border-ui-border-base bg-ui-bg-field txt-compact-medium"
          />
        </div>
      </div>

      {state.error && (
        <p className="text-small-regular text-rose-600">{state.error}</p>
      )}

      <Button type="submit" isLoading={pending} className="self-start">
        Submit application
      </Button>
    </form>
  )
}
