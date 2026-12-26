import { getPartDetails } from "@lib/data/parts"
import { Heading, Text } from "@modules/common/components/ui"

/**
 * Parts-counter panel for the product page: SKU, freight badge,
 * cross-reference (interchange) numbers, and a fitment table.
 * Server component; renders nothing when the part has no data.
 */
export default async function PartDetails({ sku }: { sku?: string | null }) {
  if (!sku) {
    return null
  }

  const part = await getPartDetails(sku)
  if (!part) {
    return null
  }

  const hasRefs = part.cross_references.length > 0
  const hasFitments = part.fitments.length > 0

  if (!part.sku && !hasRefs && !hasFitments && !part.freight_only && !part.mpn) {
    return null
  }

  const yearRange = (start: number | null, end: number | null) => {
    if (start && end) {
      return start === end ? `${start}` : `${start}–${end}`
    }
    if (start) {
      return `${start}+`
    }
    if (end) {
      return `Up to ${end}`
    }
    return "All years"
  }

  return (
    <div
      className="flex flex-col gap-y-6 rounded-lg border border-gunmetal-200 bg-white p-4 shadow-sm small:p-6"
      data-testid="part-details"
    >
      <div className="flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center rounded-base border border-ui-border-base bg-ui-bg-subtle px-2 py-1 font-mono text-xsmall-regular text-ui-fg-subtle">
          Part # {part.sku}
        </span>
        {part.mpn && (
          <span className="inline-flex items-center rounded-base border border-ui-border-base bg-ui-bg-subtle px-2 py-1 font-mono text-xsmall-regular text-ui-fg-subtle">
            MPN {part.mpn}
          </span>
        )}
        {part.freight_only && (
          <span className="inline-flex items-center rounded-base bg-amber-100 px-2 py-1 text-xsmall-regular font-semibold text-amber-800">
            Ships freight — oversized item
          </span>
        )}
      </div>

      {hasRefs && (
        <div>
          <Heading level="h3" className="text-base-semi mb-2">
            Cross-reference numbers
          </Heading>
          <Text className="text-small-regular text-ui-fg-subtle mb-3">
            This part replaces or interchanges with the numbers below. Match
            the number on your old part before ordering.
          </Text>
          <div className="overflow-x-auto">
            <table className="w-full text-small-regular">
              <thead>
                <tr className="border-b border-ui-border-base text-left text-ui-fg-subtle">
                  <th className="py-2 pr-4 font-medium">Number</th>
                  <th className="py-2 pr-4 font-medium">Brand</th>
                  <th className="py-2 font-medium">Type</th>
                </tr>
              </thead>
              <tbody>
                {part.cross_references.map((ref, i) => (
                  <tr
                    key={`${ref.ref_number}-${i}`}
                    className="border-b border-ui-border-base last:border-0"
                  >
                    <td className="py-2 pr-4 font-mono">{ref.ref_number}</td>
                    <td className="py-2 pr-4">{ref.ref_brand || "—"}</td>
                    <td className="py-2 capitalize">
                      {ref.ref_type.toLowerCase()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {hasFitments && (
        <div>
          <Heading level="h3" className="text-base-semi mb-2">
            Fits these trucks
          </Heading>
          <div className="overflow-x-auto">
            <table className="w-full text-small-regular">
              <thead>
                <tr className="border-b border-ui-border-base text-left text-ui-fg-subtle">
                  <th className="py-2 pr-4 font-medium">Make</th>
                  <th className="py-2 pr-4 font-medium">Model</th>
                  <th className="py-2 pr-4 font-medium">Years</th>
                  <th className="py-2 font-medium">Engine / Notes</th>
                </tr>
              </thead>
              <tbody>
                {part.fitments.map((fit, i) => (
                  <tr
                    key={`${fit.make}-${fit.model}-${i}`}
                    className="border-b border-ui-border-base last:border-0"
                  >
                    <td className="py-2 pr-4 capitalize">
                      {fit.make.toLowerCase()}
                    </td>
                    <td className="py-2 pr-4">{fit.model}</td>
                    <td className="py-2 pr-4">
                      {yearRange(fit.year_start, fit.year_end)}
                    </td>
                    <td className="py-2">
                      {[fit.engine, fit.notes].filter(Boolean).join(" — ") ||
                        "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Text className="text-xsmall-regular text-ui-fg-muted mt-2">
            Fitment is a guide. The same truck year can carry different
            engines and configurations — verify with the number on your old
            part, or contact us with your VIN.
          </Text>
        </div>
      )}
    </div>
  )
}
