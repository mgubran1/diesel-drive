export default function Loading() {
  return (
    <div className="content-container py-12">
      <div className="h-8 w-40 animate-pulse rounded bg-neutral-100" />
      <div className="mt-8 grid grid-cols-1 gap-8 small:grid-cols-[1fr_416px]">
        <div className="h-72 animate-pulse rounded-lg bg-neutral-100" />
        <div className="h-56 animate-pulse rounded-lg bg-neutral-100" />
      </div>
    </div>
  )
}
