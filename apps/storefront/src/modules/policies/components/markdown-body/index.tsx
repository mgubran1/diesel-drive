import ReactMarkdown from "react-markdown"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

const linkClass = "underline underline-offset-2 hover:text-ui-fg-base"

/** Renders admin page text. Raw HTML is ignored. */
export default function MarkdownBody({ body }: { body: string }) {
  return (
    <div className="flex flex-col gap-4 text-base-regular text-ui-fg-base">
      <ReactMarkdown
        components={{
          h2: ({ children }) => (
            <h2 className="text-xl-semi mt-2">{children}</h2>
          ),
          h3: ({ children }) => (
            <h3 className="text-large-semi mt-1">{children}</h3>
          ),
          p: ({ children }) => <p>{children}</p>,
          ul: ({ children }) => (
            <ul className="list-disc pl-5 flex flex-col gap-1">{children}</ul>
          ),
          ol: ({ children }) => (
            <ol className="list-decimal pl-5 flex flex-col gap-1">{children}</ol>
          ),
          strong: ({ children }) => (
            <strong className="font-semibold">{children}</strong>
          ),
          a: ({ href, children }) => {
            const target = href ?? ""
            if (target.startsWith("/") && !target.startsWith("//")) {
              const path = target.replace(/^\/[a-z]{2}(?=\/|$)/, "") || "/"
              return (
                <LocalizedClientLink href={path} className={linkClass}>
                  {children}
                </LocalizedClientLink>
              )
            }
            const external = target.startsWith("http")
            return (
              <a
                href={target}
                className={linkClass}
                {...(external
                  ? { target: "_blank", rel: "noopener noreferrer" }
                  : {})}
              >
                {children}
              </a>
            )
          },
        }}
      >
        {body}
      </ReactMarkdown>
    </div>
  )
}
