import { Label, RadioGroup, Text, clx } from "@modules/common/components/ui"
type FilterRadioGroupProps = {
  title: string
  items: {
    value: string
    label: string
  }[]
  value: string
  handleChange: (value: string) => void
  "data-testid"?: string
}

/**
 * Sort / filter choices. On phones the choices sit in one wrapping row of
 * compact chips; on desktop they stack in the sidebar.
 */
const FilterRadioGroup = ({
  title,
  items,
  value,
  handleChange,
  "data-testid": dataTestId,
}: FilterRadioGroupProps) => {
  return (
    <div className="flex flex-col gap-y-2 small:gap-y-3">
      <Text className="txt-compact-small-plus uppercase tracking-wide text-gunmetal-500">
        {title}
      </Text>
      <RadioGroup
        data-testid={dataTestId}
        className="!flex-row flex-wrap gap-2 small:!flex-col small:gap-1.5"
      >
        {items?.map((i) => (
          <div
            key={i.value}
            className={clx(
              "flex items-center rounded-md border shadow-sm transition-colors",
              {
                "border-gunmetal-600 bg-gunmetal-100": i.value === value,
                "border-gunmetal-300 bg-white hover:border-gunmetal-500 hover:bg-gunmetal-50":
                  i.value !== value,
              }
            )}
          >
            <RadioGroup.Item
              checked={i.value === value}
              onChange={() => handleChange(i.value)}
              className="hidden peer"
              id={i.value}
              value={i.value}
            />
            <Label
              htmlFor={i.value}
              className={clx(
                "!txt-compact-small !transform-none w-full px-3 py-1.5 hover:cursor-pointer",
                {
                  "font-semibold text-gunmetal-900": i.value === value,
                  "text-gunmetal-700": i.value !== value,
                }
              )}
              data-testid="radio-label"
              data-active={i.value === value}
            >
              {i.label}
            </Label>
          </div>
        ))}
      </RadioGroup>
    </div>
  )
}

export default FilterRadioGroup
