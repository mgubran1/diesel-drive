import SearchForm from "@modules/search/components/search-form"
import { Heading } from "@modules/common/components/ui"

const Hero = ({ countryCode }: { countryCode: string }) => {
  return (
    <div className="w-full border-b border-ui-border-base relative bg-neutral-950 text-white">
      <div className="content-container flex flex-col items-center text-center gap-6 py-20 small:py-28">
        <span className="text-xsmall-regular uppercase tracking-[0.3em] text-amber-500 font-semibold">
          Heavy-duty truck parts
        </span>
        <Heading
          level="h1"
          className="text-3xl small:text-5xl leading-tight font-bold uppercase"
        >
          Driven by quality.
          <br />
          Powered by service.
        </Heading>
        <p className="text-base-regular text-neutral-300 max-w-xl">
          Body and mechanical parts for Freightliner, Volvo, Kenworth,
          Peterbilt, International, and Mack — shipped from our Detroit
          warehouse.
        </p>
        <div className="w-full max-w-2xl rounded-rounded bg-white p-2 shadow-lg">
          <SearchForm
            countryCode={countryCode}
            placeholder="Search by part number, cross reference, or keyword…"
            className="w-full"
          />
        </div>
        <p className="text-xsmall-regular text-neutral-400">
          Try an OEM number like 22480372 — we match it to our part
          automatically.
        </p>
      </div>
    </div>
  )
}

export default Hero
