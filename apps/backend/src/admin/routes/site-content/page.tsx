import { defineRouteConfig } from "@medusajs/admin-sdk"
import { DocumentText } from "@medusajs/icons"
import {
  Button,
  Container,
  Heading,
  Input,
  Label,
  Switch,
  Tabs,
  Text,
  Textarea,
  toast,
} from "@medusajs/ui"
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"

interface BusinessDetails {
  business_name: string
  tagline: string
  address: string
  city: string
  state: string
  zip: string
  phone: string
  email: string
  hours: string
  footer_note: string
}

interface SitePage {
  slug: string
  title: string
  body: string
  updated_at?: string | null
}

interface SiteContent {
  business: BusinessDetails
  home: { show_make_logos: boolean }
  pages: SitePage[]
}

const PAGE_LABELS: Record<string, string> = {
  shipping: "Shipping",
  returns: "Returns",
  terms: "Terms",
  privacy: "Privacy",
  contact: "Contact",
  "customer-service": "Customer service",
}

const BUSINESS_FIELDS: { key: keyof BusinessDetails; label: string; hint?: string }[] = [
  { key: "business_name", label: "Business name" },
  { key: "tagline", label: "Tagline", hint: "Shown under the logo in the footer." },
  { key: "address", label: "Street address" },
  { key: "city", label: "City" },
  { key: "state", label: "State" },
  { key: "zip", label: "ZIP" },
  { key: "phone", label: "Phone" },
  { key: "email", label: "Email", hint: "Customers click this to write to you." },
  { key: "hours", label: "Hours", hint: "Leave blank to hide hours on the site." },
  { key: "footer_note", label: "Footer note", hint: "Short line at the bottom of every page." },
]

async function loadContent(): Promise<SiteContent> {
  const res = await fetch("/admin/site-content", { credentials: "include" })
  if (!res.ok) {
    throw new Error("Could not load site content")
  }
  return res.json()
}

/** Very small Markdown preview: headings, lists, bold, and links. */
function previewBlocks(body: string) {
  return body.split(/\n{2,}/).map((block, index) => {
    const lines = block.split("\n")
    if (lines[0]?.startsWith("## ")) {
      return (
        <h3 key={index} className="text-ui-fg-base font-medium">
          {lines[0].slice(3)}
        </h3>
      )
    }
    if (lines.every((line) => line.startsWith("- "))) {
      return (
        <ul key={index} className="list-disc pl-5">
          {lines.map((line, i) => (
            <li key={i}>{line.slice(2)}</li>
          ))}
        </ul>
      )
    }
    return (
      <p key={index} className="whitespace-pre-wrap">
        {block}
      </p>
    )
  })
}

const SiteContentPage = () => {
  const queryClient = useQueryClient()
  const { data, isLoading, error } = useQuery({
    queryKey: ["site-content"],
    queryFn: loadContent,
  })

  const [business, setBusiness] = useState<BusinessDetails | null>(null)
  const [showLogos, setShowLogos] = useState(false)
  const [slug, setSlug] = useState("shipping")
  const [title, setTitle] = useState("")
  const [body, setBody] = useState("")

  useEffect(() => {
    if (!data) {
      return
    }
    setBusiness(data.business)
    setShowLogos(data.home.show_make_logos)
    const page = data.pages.find((item) => item.slug === slug) ?? data.pages[0]
    if (page) {
      setSlug(page.slug)
      setTitle(page.title)
      setBody(page.body)
    }
  }, [data])

  const saveBusiness = useMutation({
    mutationFn: async () => {
      const res = await fetch("/admin/site-content", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ business }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || "Could not save business details")
      }
      return res.json()
    },
    onSuccess: () => {
      toast.success("Business details saved")
      queryClient.invalidateQueries({ queryKey: ["site-content"] })
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const savePage = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/admin/site-content/pages/${slug}`, {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ title, body }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || "Could not save the page")
      }
      return res.json()
    },
    onSuccess: () => {
      toast.success("Page saved")
      queryClient.invalidateQueries({ queryKey: ["site-content"] })
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const saveHome = useMutation({
    mutationFn: async (next: boolean) => {
      const res = await fetch("/admin/site-content", {
        method: "POST",
        credentials: "include",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ home: { show_make_logos: next } }),
      })
      if (!res.ok) {
        const err = await res.json().catch(() => ({}))
        throw new Error(err.message || "Could not save home page settings")
      }
      return res.json()
    },
    onSuccess: (_data, next) => {
      setShowLogos(next)
      toast.success(next ? "Make logos are on" : "Make logos are off")
      queryClient.invalidateQueries({ queryKey: ["site-content"] })
    },
    onError: (err: Error) => toast.error(err.message),
  })

  const selectPage = (nextSlug: string) => {
    const page = data?.pages.find((item) => item.slug === nextSlug)
    setSlug(nextSlug)
    setTitle(page?.title ?? "")
    setBody(page?.body ?? "")
  }

  return (
    <Container className="divide-y p-0">
      <div className="px-6 py-4">
        <Heading level="h1">Site content</Heading>
        <Text size="small" className="text-ui-fg-subtle">
          Edit the text customers see on the store. Changes show on the website
          within about a minute.
        </Text>
      </div>

      {isLoading && (
        <div className="px-6 py-6">
          <Text>Loading…</Text>
        </div>
      )}
      {error && (
        <div className="px-6 py-6">
          <Text className="text-ui-fg-error">{(error as Error).message}</Text>
        </div>
      )}

      {data && business && (
        <Tabs defaultValue="business" className="px-6 py-4">
          <Tabs.List>
            <Tabs.Trigger value="business">Business details</Tabs.Trigger>
            <Tabs.Trigger value="pages">Pages</Tabs.Trigger>
            <Tabs.Trigger value="home">Home page</Tabs.Trigger>
          </Tabs.List>

          <Tabs.Content value="business" className="pt-6">
            <div className="grid grid-cols-1 gap-4 medium:grid-cols-2">
              {BUSINESS_FIELDS.map((field) => (
                <div key={field.key} className="flex flex-col gap-y-1">
                  <Label>{field.label}</Label>
                  <Input
                    value={business[field.key]}
                    onChange={(event) =>
                      setBusiness({ ...business, [field.key]: event.target.value })
                    }
                  />
                  {field.hint && (
                    <Text size="xsmall" className="text-ui-fg-subtle">
                      {field.hint}
                    </Text>
                  )}
                </div>
              ))}
            </div>
            <div className="mt-6">
              <Button
                onClick={() => saveBusiness.mutate()}
                isLoading={saveBusiness.isPending}
              >
                Save business details
              </Button>
            </div>
          </Tabs.Content>

          <Tabs.Content value="pages" className="pt-6">
            <div className="mb-4 flex flex-wrap gap-2">
              {data.pages.map((page) => (
                <Button
                  key={page.slug}
                  size="small"
                  variant={page.slug === slug ? "primary" : "secondary"}
                  onClick={() => selectPage(page.slug)}
                >
                  {PAGE_LABELS[page.slug] ?? page.slug}
                </Button>
              ))}
            </div>
            <div className="grid grid-cols-1 gap-6 large:grid-cols-2">
              <div className="flex flex-col gap-y-3">
                <div className="flex flex-col gap-y-1">
                  <Label>Title</Label>
                  <Input value={title} onChange={(event) => setTitle(event.target.value)} />
                </div>
                <div className="flex flex-col gap-y-1">
                  <Label>Body</Label>
                  <Textarea
                    rows={18}
                    value={body}
                    onChange={(event) => setBody(event.target.value)}
                  />
                  <Text size="xsmall" className="text-ui-fg-subtle">
                    Use ## for a heading, - for a list, **bold**, and [text](/us/returns) for a link.
                    Raw HTML is not shown on the site.
                  </Text>
                </div>
                <div>
                  <Button onClick={() => savePage.mutate()} isLoading={savePage.isPending}>
                    Save page
                  </Button>
                </div>
              </div>
              <div className="rounded-lg border border-ui-border-base bg-ui-bg-subtle p-4">
                <Text size="small" weight="plus" className="mb-3">
                  Preview
                </Text>
                <div className="flex flex-col gap-y-3 text-ui-fg-subtle">
                  <Heading level="h2">{title || "Untitled"}</Heading>
                  {previewBlocks(body)}
                </div>
              </div>
            </div>
          </Tabs.Content>

          <Tabs.Content value="home" className="pt-6">
            <div className="flex max-w-xl flex-col gap-y-4">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <Text weight="plus">Show make logos</Text>
                  <Text size="small" className="text-ui-fg-subtle">
                    Off shows each make as a styled name. On shows the logo
                    uploaded on that make&apos;s category page. Makes without a
                    logo still show the name.
                  </Text>
                </div>
                <Switch
                  checked={showLogos}
                  onCheckedChange={(checked) => saveHome.mutate(checked)}
                  disabled={saveHome.isPending}
                />
              </div>
              <Text size="small" className="text-ui-fg-subtle">
                Home page sections come from the top-level categories. Add,
                rename, or reorder categories to change the sections. No code
                change is needed.
              </Text>
            </div>
          </Tabs.Content>
        </Tabs>
      )}
    </Container>
  )
}

export const config = defineRouteConfig({
  label: "Site content",
  icon: DocumentText,
  rank: 40,
})

export default SiteContentPage
