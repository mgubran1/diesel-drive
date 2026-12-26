import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { useEffect } from "react"

const HIDDEN_HREFS = [
  "https://docs.medusajs.com",
  "https://medusajs.com/changelog/",
  "https://medusajs.com/changelog",
]

/**
 * Production admin menu: hide the Medusa Documentation and Changelog links.
 * The profile menu is part of the dashboard, so the links are removed after
 * they render.
 */
const HideMedusaLinks = () => {
  useEffect(() => {
    const hide = () => {
      for (const anchor of document.querySelectorAll("a")) {
        const href = anchor.getAttribute("href") || ""
        if (HIDDEN_HREFS.includes(href)) {
          const item = anchor.closest("[role='menuitem']") ?? anchor
          ;(item as HTMLElement).style.display = "none"
        }
      }
    }

    hide()
    const observer = new MutationObserver(hide)
    observer.observe(document.body, { childList: true, subtree: true })
    return () => observer.disconnect()
  }, [])

  return null
}

export const config = defineWidgetConfig({
  zone: "topbar",
})

export default HideMedusaLinks
