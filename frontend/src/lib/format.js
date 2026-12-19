// Display formatting for result numbers. Rounding is for display only.
const DASH = "–";

// Up to 2 decimals, no trailing zeros: 595 -> "595", 7.6667 -> "7.67".
export const num = (value) => (Number.isFinite(value) ? String(Number(value.toFixed(2))) : DASH);

// Times are minutes everywhere.
export const min = (value) => (Number.isFinite(value) ? `${num(value)} min` : DASH);

// Fractions from the API (0.9583) shown as percentages (95.8%).
export const pct = (fraction) => (Number.isFinite(fraction) ? `${(fraction * 100).toFixed(1)}%` : DASH);
