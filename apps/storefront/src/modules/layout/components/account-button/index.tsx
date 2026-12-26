"use client"

import { User } from "@medusajs/icons"
import { retrieveCustomer } from "@lib/data/customer"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { useEffect, useState } from "react"

/**
 * Log in / Account button for the header, next to the cart.
 * Statically rendered pages cannot read the auth cookie, so the signed-in
 * state is resolved in the browser.
 */
const AccountButton = () => {
  const [signedIn, setSignedIn] = useState(false)

  useEffect(() => {
    let active = true
    retrieveCustomer()
      .then((customer) => {
        if (active) {
          setSignedIn(Boolean(customer))
        }
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [])

  return (
    <LocalizedClientLink
      href="/account"
      className="flex h-9 items-center gap-x-1.5 rounded-md border border-neutral-300 bg-white px-3 font-medium text-neutral-800 shadow-sm hover:bg-neutral-50 whitespace-nowrap"
      data-testid="nav-account-link"
      aria-label={signedIn ? "Account" : "Log in"}
    >
      <User />
      <span className="hidden xsmall:inline">
        {signedIn ? "Account" : "Log in"}
      </span>
    </LocalizedClientLink>
  )
}

export default AccountButton
