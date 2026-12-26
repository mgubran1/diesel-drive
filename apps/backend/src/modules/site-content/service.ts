import { MedusaService } from "@medusajs/framework/utils"
import SitePage from "./models/site-page"
import SiteSetting from "./models/site-setting"
import {
  BUSINESS_DETAILS_KEY,
  BusinessDetails,
  DEFAULT_BUSINESS_DETAILS,
  DEFAULT_HOME_SETTINGS,
  DEFAULT_PAGES,
  HOME_SETTINGS_KEY,
  HomeSettings,
  PAGE_SLUGS,
} from "./defaults"

export interface SitePageContent {
  slug: string
  title: string
  body: string
  updated_at?: string | Date | null
}

export interface SiteContent {
  business: BusinessDetails
  home: HomeSettings
  pages: SitePageContent[]
}

type StoredPage = {
  id: string
  slug: string
  title: string
  body: string
  updated_at?: string | Date | null
}

type StoredSetting = {
  id: string
  key: string
  value: Record<string, unknown> | null
}

const MAX_PAGE_LENGTH = 50000
const MAX_FIELD_LENGTH = 500

const text = (value: unknown, fallback: string) =>
  typeof value === "string" ? value.trim().slice(0, MAX_FIELD_LENGTH) : fallback

class SiteContentModuleService extends MedusaService({ SitePage, SiteSetting }) {
  private async readSetting(key: string): Promise<StoredSetting | null> {
    const [row] = (await this.listSiteSettings(
      { key },
      { take: 1 }
    )) as unknown as StoredSetting[]
    return row ?? null
  }

  private async writeSetting(key: string, value: Record<string, unknown>) {
    const existing = await this.readSetting(key)
    if (existing) {
      await this.updateSiteSettings({ id: existing.id, value })
    } else {
      await this.createSiteSettings({ key, value })
    }
  }

  /** Pages in a fixed order, falling back to the defaults before seeding. */
  async listPageContents(): Promise<SitePageContent[]> {
    const stored = (await this.listSitePages(
      {},
      { take: 100 }
    )) as unknown as StoredPage[]
    const bySlug = new Map(stored.map((page) => [page.slug, page]))

    return PAGE_SLUGS.map((slug) => {
      const page = bySlug.get(slug)
      const fallback = DEFAULT_PAGES.find((p) => p.slug === slug)!
      return page
        ? {
            slug,
            title: page.title,
            body: page.body,
            updated_at: page.updated_at ?? null,
          }
        : { slug, title: fallback.title, body: fallback.body, updated_at: null }
    })
  }

  async getContent(): Promise<SiteContent> {
    const [business, home, pages] = await Promise.all([
      this.readSetting(BUSINESS_DETAILS_KEY),
      this.readSetting(HOME_SETTINGS_KEY),
      this.listPageContents(),
    ])
    return {
      business: {
        ...DEFAULT_BUSINESS_DETAILS,
        ...((business?.value ?? {}) as Partial<BusinessDetails>),
      },
      home: {
        ...DEFAULT_HOME_SETTINGS,
        ...((home?.value ?? {}) as Partial<HomeSettings>),
      },
      pages,
    }
  }

  /** Saves only the business fields that were sent. */
  async saveBusiness(
    input: Partial<Record<keyof BusinessDetails, unknown>>
  ): Promise<BusinessDetails> {
    const current = (await this.getContent()).business
    const next = { ...current }
    for (const key of Object.keys(
      DEFAULT_BUSINESS_DETAILS
    ) as (keyof BusinessDetails)[]) {
      if (input[key] !== undefined) {
        next[key] = text(input[key], current[key])
      }
    }
    if (!next.business_name) {
      next.business_name = DEFAULT_BUSINESS_DETAILS.business_name
    }
    await this.writeSetting(BUSINESS_DETAILS_KEY, { ...next })
    return next
  }

  async saveHome(input: { show_make_logos?: unknown }): Promise<HomeSettings> {
    const current = (await this.getContent()).home
    const next: HomeSettings = {
      show_make_logos:
        typeof input.show_make_logos === "boolean"
          ? input.show_make_logos
          : current.show_make_logos,
    }
    await this.writeSetting(HOME_SETTINGS_KEY, { ...next })
    return next
  }

  async savePage(
    slug: string,
    input: { title?: unknown; body?: unknown }
  ): Promise<SitePageContent> {
    if (!(PAGE_SLUGS as readonly string[]).includes(slug)) {
      throw new Error(`Unknown page "${slug}"`)
    }
    const fallback = DEFAULT_PAGES.find((p) => p.slug === slug)!
    const [existing] = (await this.listSitePages(
      { slug },
      { take: 1 }
    )) as unknown as StoredPage[]

    const title =
      input.title !== undefined
        ? text(input.title, fallback.title) || fallback.title
        : (existing?.title ?? fallback.title)
    const body =
      input.body !== undefined
        ? String(input.body ?? "").slice(0, MAX_PAGE_LENGTH)
        : (existing?.body ?? fallback.body)

    const saved = existing
      ? await this.updateSitePages({ id: existing.id, title, body })
      : await this.createSitePages({ slug, title, body })
    const row = (Array.isArray(saved) ? saved[0] : saved) as unknown as StoredPage
    return { slug, title: row.title, body: row.body, updated_at: row.updated_at }
  }

  /**
   * One-time setup: creates any missing page and stores the default business
   * details and home settings. Values that already exist are left alone, so
   * running it again never overwrites staff edits.
   */
  async seedDefaults(): Promise<string[]> {
    const done: string[] = []
    for (const page of DEFAULT_PAGES) {
      const existing = await this.listSitePages({ slug: page.slug }, { take: 1 })
      if (!existing.length) {
        await this.createSitePages(page)
        done.push(`page ${page.slug}`)
      }
    }
    if (!(await this.readSetting(BUSINESS_DETAILS_KEY))) {
      await this.writeSetting(BUSINESS_DETAILS_KEY, {
        ...DEFAULT_BUSINESS_DETAILS,
      })
      done.push("business details")
    }
    if (!(await this.readSetting(HOME_SETTINGS_KEY))) {
      await this.writeSetting(HOME_SETTINGS_KEY, { ...DEFAULT_HOME_SETTINGS })
      done.push("home settings")
    }
    return done
  }
}

export default SiteContentModuleService
