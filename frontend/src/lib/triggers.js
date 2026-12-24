import { formatDuration, num, pct } from "./format.js";

// A recommendation's triggered_by in words: "num_stations=3, min_stations=3" -> "operators 3, minimum 3".
// The keys come from backend/app/ml/rule_based.py and main_issue.py (features.py); any other key is hidden.
const count = (raw) => num(parseFloat(raw));
const share = (raw) => pct(parseFloat(raw)); // a fraction of 1
const duration = (raw, unit) => formatDuration(parseFloat(raw), unit); // sent in minutes
// "3 min (30.0% of cycle time)": the share of the cycle time.
const idleShare = (raw, unit) => /\(([\d.]+%)/.exec(raw)?.[1] ?? duration(raw, unit);

const KEYS = {
  num_stations: ["Operators", count],
  min_stations: ["Minimum", count],
  efficiency: ["Efficiency", share],
  idle: ["Idle", idleShare],
  idle_share: ["Idle", share],
  task: ["Task", (raw) => raw],
  time: ["Task time", duration],
  cycle_time: ["Cycle time", duration],
  station_gap: ["Operators above the minimum", count],
  util_std: ["Load spread", share],
  max_util: ["Highest load", share],
  min_util: ["Lowest load", share],
  median_util: ["Median load", share],
  busiest_minus_median: ["Highest above median", share],
  high_idle_share: ["High-idle operators", share],
  si_norm: ["Unevenness", share],
};

// null when no key is known, so the line is not drawn.
export function triggerText(triggeredBy, unit = "min") {
  const parts = [];
  for (const [, key, raw] of String(triggeredBy ?? "").matchAll(/(\w+)=([^,]+)/g)) {
    const known = Object.hasOwn(KEYS, key) ? KEYS[key] : null;
    const value = raw.trim();
    if (known && (key === "task" || Number.isFinite(parseFloat(value)))) parts.push(`${known[0].toLowerCase()} ${known[1](value, unit)}`);
  }
  return parts.length ? `Based on: ${parts.join(", ")}` : null;
}
