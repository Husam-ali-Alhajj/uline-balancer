// Display formatting for result numbers. Rounding is for display only.
const DASH = "–";

// Up to 2 decimals, no trailing zeros: 595 -> "595", 7.6667 -> "7.67".
export const num = (value) => (Number.isFinite(value) ? String(Number(value.toFixed(2))) : DASH);

// Times are minutes in the API and in the run model; only the display (and the task times typed on the Balance
// page) can be in seconds. A unit is "min" or "s".
export const inUnit = (minutes, unit) => (unit === "s" ? minutes * 60 : minutes);

// The number alone, for table columns with the unit in the header: seconds up to 1 decimal, minutes up to 2.
export const durationNumber = (minutes, unit) => {
  if (!Number.isFinite(minutes)) return DASH;
  return unit === "s" ? String(Number(inUnit(minutes, unit).toFixed(1))) : num(minutes);
};

// Every time on screen: "45 s", "7.5 s", "8 min".
export const formatDuration = (minutes, unit) =>
  Number.isFinite(minutes) ? `${durationNumber(minutes, unit)} ${unit === "s" ? "s" : "min"}` : DASH;

// "auto" (a run opened without its stored request, the Dashboard, Examples) as a real unit: seconds when the cycle
// time is under 1 minute, otherwise minutes. "min" and "s" stay as they are.
export const resolveUnit = (unit, cycleTime) => {
  if (unit === "s" || unit === "min") return unit;
  return Number.isFinite(cycleTime) && cycleTime < 1 ? "s" : "min";
};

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
