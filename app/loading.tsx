export default function Loading() {
  return (
    <div className="page-shell" aria-busy="true" aria-label="Loading page">
      <div className="h-36 animate-pulse rounded-2xl bg-[#ebdcd8] sm:rounded-3xl" />
      <div className="surface mt-5 h-18 animate-pulse" />
      <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }, (_, index) => (
          <div key={index} className="surface h-40 animate-pulse" />
        ))}
      </div>
    </div>
  );
}
