import { defineWidgetConfig } from "@medusajs/admin-sdk"
import { DetailWidgetProps, AdminProductCategory } from "@medusajs/types"
import { Button, Container, Heading, Text, toast } from "@medusajs/ui"
import { useRef, useState } from "react"

/**
 * Uploads a logo for a category and stores the image URL on the category's
 * metadata. The storefront shows it on make tiles only when Site content
 * has "Show make logos" turned on.
 */
const CategoryLogoWidget = ({
  data,
}: DetailWidgetProps<AdminProductCategory>) => {
  const inputRef = useRef<HTMLInputElement>(null)
  const [logoUrl, setLogoUrl] = useState(
    typeof data.metadata?.logo_url === "string" ? data.metadata.logo_url : ""
  )
  const [busy, setBusy] = useState(false)

  const saveLogo = async (url: string) => {
    const res = await fetch(`/admin/product-categories/${data.id}`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        metadata: { ...(data.metadata ?? {}), logo_url: url || null },
      }),
    })
    if (!res.ok) {
      const err = await res.json().catch(() => ({}))
      throw new Error(err.message || "Could not save the logo")
    }
    setLogoUrl(url)
  }

  const upload = async (file: File) => {
    setBusy(true)
    try {
      const form = new FormData()
      form.append("files", file)
      const uploaded = await fetch("/admin/uploads", {
        method: "POST",
        credentials: "include",
        body: form,
      })
      if (!uploaded.ok) {
        const err = await uploaded.json().catch(() => ({}))
        throw new Error(err.message || "Upload failed")
      }
      const payload = await uploaded.json()
      const url = payload.files?.[0]?.url as string | undefined
      if (!url) {
        throw new Error("Upload did not return an image address")
      }
      await saveLogo(url)
      toast.success("Logo saved")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Upload failed")
    } finally {
      setBusy(false)
      if (inputRef.current) {
        inputRef.current.value = ""
      }
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await saveLogo("")
      toast.success("Logo removed")
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not remove the logo")
    } finally {
      setBusy(false)
    }
  }

  return (
    <Container className="divide-y p-0">
      <div className="flex items-center justify-between px-6 py-4">
        <Heading level="h2">Logo</Heading>
        <div className="flex gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0]
              if (file) {
                void upload(file)
              }
            }}
          />
          <Button
            size="small"
            variant="secondary"
            disabled={busy}
            onClick={() => inputRef.current?.click()}
          >
            {logoUrl ? "Replace logo" : "Upload logo"}
          </Button>
          {logoUrl && (
            <Button size="small" variant="danger" disabled={busy} onClick={remove}>
              Remove
            </Button>
          )}
        </div>
      </div>
      <div className="px-6 py-4">
        {logoUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={logoUrl} alt={`${data.name} logo`} className="h-16 w-auto" />
        ) : (
          <Text size="small" className="text-ui-fg-subtle">
            No logo yet. The store shows this category&apos;s name until a logo
            is uploaded and make logos are turned on in Site content.
          </Text>
        )}
      </div>
    </Container>
  )
}

export const config = defineWidgetConfig({
  zone: "product_category.details.after",
})

export default CategoryLogoWidget
