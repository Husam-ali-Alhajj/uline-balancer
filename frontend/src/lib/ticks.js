// Round axis steps: 1, 2 or 5 x 10^n, at least range / count.
export function niceStep(range, count) {
  const raw = range / count;
  if (!(raw > 0)) return 1;
  const power = 10 ** Math.floor(Math.log10(raw));
  return [1, 2, 5, 10].map((m) => m * power).find((s) => s >= raw * (1 - 1e-9));
}

// Every multiple of the step from below min to above max.
export function niceTicks(min, max, count) {
  const step = niceStep(max - min, count);
  const ticks = [];
  for (let i = Math.floor(min / step + 1e-9); i <= Math.ceil(max / step - 1e-9); i += 1) ticks.push(Number((i * step).toFixed(9)));
  return ticks;
}
