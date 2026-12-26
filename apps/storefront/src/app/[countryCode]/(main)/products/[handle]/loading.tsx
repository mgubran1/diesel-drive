export default function Loading() {
  return (
    <div className="content-container py-6">
      <div className="grid gap-6 rounded-lg border border-neutral-200 bg-white p-6 small:grid-cols-[300px_1fr_300px]">
        <div className="h-40 animate-pulse rounded bg-neutral-100" />
        <div className="aspect-[4/3] animate-pulse rounded bg-neutral-100" />
        <div className="h-40 animate-pulse rounded bg-neutral-100" />
      </div>
    </div>
  )
}
