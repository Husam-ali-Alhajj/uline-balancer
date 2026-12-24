// Hatching as real lines cut to a convex shape, as SVG path data. Not an SVG pattern or a CSS gradient: Chrome puts
// those into a PDF as pictures. points: [[x, y], ...]. gap: the distance between lines; angle: their direction, in degrees.
const f = (v) => Number(v.toFixed(1));

export function hatchPath(points, gap, angle = 0) {
  const [cos, sin] = [Math.cos((angle * Math.PI) / 180), Math.sin((angle * Math.PI) / 180)];
  const turned = points.map(([x, y]) => [x * cos + y * sin, y * cos - x * sin]); // so that the lines are level
  const ys = turned.map((p) => p[1]);
  let path = "";
  for (let k = Math.ceil(Math.min(...ys) / gap - 0.5); (k + 0.5) * gap <= Math.max(...ys); k += 1) {
    const span = crossing(turned, (k + 0.5) * gap);
    if (span) path += span.map((x, i) => `${i ? "L" : "M"}${f(x * cos - (k + 0.5) * gap * sin)} ${f(x * sin + (k + 0.5) * gap * cos)}`).join("");
  }
  return path;
}

// Dots in the same way, for a path with round line ends.
export function dotsPath(points, gap) {
  const ys = points.map((p) => p[1]);
  let path = "";
  for (let k = Math.ceil(Math.min(...ys) / (gap / 2) - 0.5); (k + 0.5) * (gap / 2) <= Math.max(...ys); k += 1) {
    const y = (k + 0.5) * (gap / 2);
    const span = crossing(points, y);
    if (!span) continue;
    const start = (k % 2 ? 0.75 : 0.25) * gap;
    for (let x = start + Math.ceil((span[0] - start) / gap) * gap; x <= span[1]; x += gap) path += `M${f(x)} ${f(y)}h.01`;
  }
  return path;
}

// Where a level line enters and leaves the shape: [left, right], or null.
function crossing(points, y) {
  const xs = [];
  points.forEach(([ax, ay], i) => {
    const [bx, by] = points[(i + 1) % points.length];
    if (ay <= y !== by <= y) xs.push(ax + ((y - ay) / (by - ay)) * (bx - ax));
  });
  return xs.length > 1 ? [Math.min(...xs), Math.max(...xs)] : null;
}
