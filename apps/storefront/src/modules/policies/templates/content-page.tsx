import { getSiteContent, pageOf } from "@lib/data/site-content"
import MarkdownBody from "@modules/policies/components/markdown-body"
import { PolicyPage } from "@modules/policies/templates"

export default async function ContentPage({
  slug,
  children,
}: {
  slug: string
  children?: React.ReactNode
}) {
  const content = await getSiteContent()
  const page = pageOf(content, slug)

  return (
    <PolicyPage title={page.title}>
      <MarkdownBody body={page.body} />
      {children}
    </PolicyPage>
  )
}
