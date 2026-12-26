import {
  DEFAULT_BUSINESS_DETAILS,
  DEFAULT_HOME_SETTINGS,
  DEFAULT_PAGES,
  PAGE_SLUGS,
} from "../defaults"

describe("site content defaults", () => {
  it("covers every page the storefront links to", () => {
    expect(DEFAULT_PAGES.map((page) => page.slug).sort()).toEqual(
      [...PAGE_SLUGS].sort()
    )
    for (const page of DEFAULT_PAGES) {
      expect(page.title.trim().length).toBeGreaterThan(0)
      expect(page.body.trim().length).toBeGreaterThan(20)
      expect(page.body).not.toMatch(/placeholder content from the Medusa starter/i)
    }
  })

  it("keeps the store address and contact details", () => {
    expect(DEFAULT_BUSINESS_DETAILS.address).toContain("530 S. Rouge")
    expect(DEFAULT_BUSINESS_DETAILS.city).toBe("Detroit")
    expect(DEFAULT_BUSINESS_DETAILS.email).toBe("sales@dieseldrive.co")
    expect(DEFAULT_BUSINESS_DETAILS.phone).toBe("(313) 936-7479")
    expect(DEFAULT_BUSINESS_DETAILS.hours).toBe("")
  })

  it("leaves make logos off until staff turn them on", () => {
    expect(DEFAULT_HOME_SETTINGS.show_make_logos).toBe(false)
  })

  it("states the decided shipping and return rules", () => {
    const shipping = DEFAULT_PAGES.find((page) => page.slug === "shipping")!
    const returns = DEFAULT_PAGES.find((page) => page.slug === "returns")!
    expect(shipping.body).toMatch(/\$14\.99/)
    expect(shipping.body).toMatch(/freight/i)
    expect(shipping.body).toMatch(/pickup/i)
    expect(returns.body).toMatch(/30 days/)
  })
})
