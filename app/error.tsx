"use client";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center px-6 py-24 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-xl text-amber-600">
        !
      </span>
      <h1 className="mt-4 font-display text-3xl text-ink">
        Something went wrong
      </h1>
      <p className="mt-2 text-sm text-muted">
        {error.message || "An unexpected error occurred while loading this page."}
      </p>
      <button
        onClick={reset}
        className="primary-button mt-6"
      >
        Try again
      </button>
    </div>
  );
}
