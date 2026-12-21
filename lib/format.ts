// Fixed locale + timezone so server-rendered and client-rendered dates match
// (prevents React hydration mismatches). Amoredio is Singapore-based.
const LOCALE = "en-SG";
const TIME_ZONE = "Asia/Singapore";

/** Format a YYYY-MM-DD calendar date, e.g. "Mon, 17 Nov 2025". */
export function formatEventDate(date: string): string | null {
  if (!date) return null;
  const [y, m, d] = date.split("-").map(Number);
  if (!y || !m || !d) return null;
  return new Intl.DateTimeFormat(LOCALE, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/** Format an ISO timestamp as a short date, e.g. "17 Nov 2025". */
export function formatShortDate(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(LOCALE, {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: TIME_ZONE,
  }).format(date);
}

/** Format an ISO timestamp as date + time, e.g. "17 Nov 2025, 2:30 pm". */
export function formatDateTime(iso?: string): string | null {
  if (!iso) return null;
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return null;
  return new Intl.DateTimeFormat(LOCALE, {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    timeZone: TIME_ZONE,
  }).format(date);
}
