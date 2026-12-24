// Display formatting for result numbers. Rounding is for display only.
const DASH = "–";

// Up to 2 decimals, no trailing zeros: 595 -> "595", 7.6667 -> "7.67".
export const num = (value) => (Number.isFinite(value) ? String(Number(value.toFixed(2))) : DASH);

// Times are minutes everywhere.
export const min = (value) => (Number.isFinite(value) ? `${num(value)} min` : DASH);

// Fractions from the API (0.9583) shown as percentages (95.8%).
export const pct = (fraction) => (Number.isFinite(fraction) ? `${(fraction * 100).toFixed(1)}%` : DASH);

// The first 8 characters of a run id, for the result header and the PDF.
export const shortId = (runId) => String(runId ?? "").slice(0, 8);

// A run's title. Ids are shown only in the result header and the PDF (shortId).
export const runTitle = (run) => run?.title || "Untitled run";

// A run's date in lists, in the user's time zone: "Today, 10:42", "Yesterday, 09:15", "Dec 14", "Dec 14, 2025".
export function listDate(iso, now = new Date()) {
  const date = iso ? new Date(iso) : null;
  if (!date || Number.isNaN(date.getTime())) return DASH;
  const day = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const days = Math.round((day(now) - day(date)) / 86_400_000); // round: a DST day is 23 or 25 hours
  const time = `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`;
  if (days === 0) return `Today, ${time}`;
  if (days === 1) return `Yesterday, ${time}`;
  const monthDay = date.toLocaleDateString("en-US", { month: "short", day: "numeric" });
  return date.getFullYear() === now.getFullYear() ? monthDay : `${monthDay}, ${date.getFullYear()}`;
}
