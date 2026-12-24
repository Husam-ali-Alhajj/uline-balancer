// The "Order of work" drawing (docs/design-v2/screens/04-balance): places the tasks in columns, each one to the
// right of the tasks it waits for. Works on the form as typed, so unknown names are skipped and a loop does not
// break it: /validate reports those next to their fields.
// tasks: [{ name, time, predecessors: [name] }], as in the request body.

export const R = 27; // half the height of a task
const BELOW = 52; // a task with its time under it
const GAP = 18; // free space between two things in a column
const MARGIN = 20;
const COLUMN = 250; // the widest step between columns
const NAME_MAX = 11;

export const shortName = (name) => (name.length <= NAME_MAX ? name : `${name.slice(0, NAME_MAX - 1)}…`);
// Up to two characters fit in a circle; a longer name makes it a wider shape.
const halfWidth = (name) => (name.length <= 2 ? R : Math.max(R + 4, Math.round((shortName(name).length * 10.5) / 2) + 14));

export function buildWorkOrder(tasks, width) {
  const nodes = [];
  const byName = new Map(); // a repeated name: the first one gets the arrows
  tasks.forEach((task, row) => {
    if (!task.name) return;
    const node = { key: row, name: task.name, time: task.time, half: halfWidth(task.name), before: [], after: [] };
    nodes.push(node);
    if (!byName.has(task.name)) byName.set(task.name, node);
  });
  for (const node of nodes) {
    for (const name of new Set(tasks[node.key].predecessors)) {
      const from = byName.get(name);
      if (from && from !== node) node.before.push(from);
    }
  }

  // Columns: the longest way from a task that waits for nothing. An arrow that closes a loop is left out of that.
  const loops = [];
  const state = new Map();
  const column = (node) => {
    if (state.get(node) === "done") return node.column;
    state.set(node, "open");
    node.before = node.before.filter((from) => {
      if (state.get(from) !== "open") return true;
      loops.push([from, node]);
      return false;
    });
    node.column = node.before.reduce((max, from) => Math.max(max, column(from) + 1), 0);
    state.set(node, "done");
    return node.column;
  };
  nodes.forEach(column);
  for (const node of nodes) for (const from of node.before) from.after.push(node);

  const looped = new Set(loops.flat());
  const linked = nodes.filter((n) => n.before.length || n.after.length || looped.has(n));
  const single = nodes.filter((n) => !linked.includes(n));

  const half = Math.max(R, ...nodes.map((n) => n.half));
  const edges = [];
  let drawnWidth = 0;
  let bottom = 0;

  if (linked.length) {
    const columns = Array.from({ length: Math.max(...linked.map((n) => n.column)) + 1 }, () => []);
    for (const node of linked) columns[node.column].push(node);
    // An arrow over several columns gets an empty place in each of them, so it goes around the tasks there.
    let bends = 0;
    for (const node of linked) {
      for (const from of node.before) {
        const path = [from];
        for (let c = from.column + 1; c < node.column; c++) {
          const bend = { bend: true, column: c, before: [path[path.length - 1]], after: [] };
          columns[c].push(bend);
          path.push(bend);
          bends++;
        }
        path.push(node);
        edges.push({ path });
      }
    }
    const links = edges.flatMap(({ path }) => path.slice(1).map((to, i) => [path[i], to]));
    const near = new Map(columns.flat().map((n) => [n, { left: [], right: [] }]));
    for (const [a, b] of links) {
      near.get(a).right.push(b);
      near.get(b).left.push(a);
    }
    sortColumns(columns, near, links);
    placeRows(columns, near, bends > 0);

    const step =
      columns.length > 1
        ? Math.max(half * 2 + 60, Math.min(COLUMN, (width - 2 * (MARGIN + half)) / (columns.length - 1)))
        : 0;
    const used = step * (columns.length - 1) + 2 * (MARGIN + half);
    const left = Math.max(0, (width - used) / 2) + MARGIN + half;
    drawnWidth = used;
    const all = columns.flat();
    const top = Math.min(...all.map((n) => n.y - above(n)));
    for (const n of all) {
      n.x = left + step * n.column;
      n.y += 4 - top;
      bottom = Math.max(bottom, n.y + below(n));
    }
    for (const [a, b] of loops) edges.push({ path: [a, b], loop: true });
  }

  // Tasks without any arrow: in rows under the rest, so names typed first do not make one long column.
  if (single.length) {
    const step = half * 2 + 44;
    const perRow = Math.max(1, Math.floor((width - 2 * MARGIN + 44) / step));
    const rowWidth = Math.min(single.length, perRow) * step - 44;
    const left = Math.max(MARGIN, (width - rowWidth) / 2) + half;
    const top = bottom + (bottom ? GAP : 4) + R + 3;
    single.forEach((n, i) => {
      n.x = left + (i % perRow) * step;
      n.y = top + Math.floor(i / perRow) * (R + BELOW + GAP);
      bottom = Math.max(bottom, n.y + BELOW);
    });
    drawnWidth = Math.max(drawnWidth, rowWidth + 2 * MARGIN);
  }

  return {
    width: Math.max(width, Math.ceil(drawnWidth)),
    height: Math.ceil(bottom + 4),
    nodes: nodes.map(({ key, name, time, half: h, x, y, column: c }) => ({ key, name, time, half: h, x, y, column: c })),
    edges: edges.map(({ path, loop = false }) => ({
      key: `${path[0].key}-${path[path.length - 1].key}`,
      from: path[0].name,
      to: path[path.length - 1].name,
      loop,
      ...arrow(path),
    })),
  };
}

const above = (n) => (n.bend ? 8 : R + 3);
const below = (n) => (n.bend ? 8 : BELOW);
const apart = (a, b) => below(a) + above(b) + GAP;

// Fewer crossings: each column is sorted by the average place of its neighbours, left to right and back.
function sortColumns(columns, near, links) {
  const place = new Map();
  const index = () => columns.forEach((c) => c.forEach((n, i) => place.set(n, i)));
  const crossings = () => {
    let count = 0;
    for (let i = 0; i < links.length; i++) {
      for (let j = i + 1; j < links.length; j++) {
        const [a, b] = links[i];
        const [c, d] = links[j];
        if (a.column === c.column && (place.get(a) - place.get(c)) * (place.get(b) - place.get(d)) < 0) count++;
      }
    }
    return count;
  };
  index();
  let best = columns.map((c) => [...c]);
  let fewest = crossings();
  for (let round = 0; round < 8 && fewest > 0; round++) {
    const side = round % 2 ? "right" : "left";
    for (const c of round % 2 ? [...columns].reverse() : columns) {
      const mean = (n) => {
        const list = near.get(n)[side];
        return list.length ? list.reduce((sum, m) => sum + place.get(m), 0) / list.length : place.get(n);
      };
      const wanted = new Map(c.map((n) => [n, mean(n)]));
      c.sort((a, b) => wanted.get(a) - wanted.get(b));
      c.forEach((n, i) => place.set(n, i));
    }
    const count = crossings();
    if (count < fewest) {
      fewest = count;
      best = columns.map((c) => [...c]);
    }
  }
  best.forEach((c, i) => (columns[i] = c));
}

// Heights: each column is centred. With long arrows, everything then moves towards its neighbours to straighten them.
function placeRows(columns, near, straighten) {
  for (const c of columns) {
    c.forEach((n, i) => (n.y = i ? c[i - 1].y + apart(c[i - 1], n) : 0));
    const middle = (c[0].y + c[c.length - 1].y) / 2;
    c.forEach((n) => (n.y -= middle));
  }
  if (!straighten) return;
  for (let round = 0; round < 12; round++) {
    for (const c of round % 2 ? [...columns].reverse() : columns) {
      const wanted = c.map((n) => {
        const { left, right } = near.get(n);
        const list = [...left, ...right];
        return list.reduce((sum, m) => sum + m.y, 0) / list.length || 0;
      });
      c.forEach((n, i) => (n.y = i ? Math.max(wanted[i], c[i - 1].y + apart(c[i - 1], n)) : wanted[i]));
      const shift = c.reduce((sum, n, i) => sum + wanted[i] - n.y, 0) / c.length;
      c.forEach((n) => (n.y += shift));
    }
  }
}

// The point where the way from a task towards (x, y) leaves its shape, plus some space.
function edgePoint(node, x, y, space) {
  const length = Math.hypot(x - node.x, y - node.y) || 1;
  const [ux, uy] = [(x - node.x) / length, (y - node.y) / length];
  const flat = node.half - R; // the shape is a circle, stretched sideways by this much
  let near = 0;
  let far = node.half + R + space;
  for (let i = 0; i < 24; i++) {
    const t = (near + far) / 2;
    const dx = Math.max(0, Math.abs(ux * t) - flat);
    if (Math.hypot(dx, uy * t) < R + space) near = t;
    else far = t;
  }
  return { x: node.x + ux * far, y: node.y + uy * far, ux, uy };
}

const f = (v) => v.toFixed(1);

// One arrow: the line (with soft corners where it goes around tasks) and its head.
function arrow(path) {
  const bends = path.slice(1, -1);
  const [from, to] = [path[0], path[path.length - 1]];
  const next = path[1];
  const last = path[path.length - 2];
  const start = edgePoint(from, next.x, next.y, 2);
  const tip = edgePoint(to, last.x, last.y, 5);
  const end = { x: tip.x + tip.ux * 9, y: tip.y + tip.uy * 9 };
  const points = [start, ...bends, end];
  let line = `M${f(start.x)} ${f(start.y)}`;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const cut = (q) => {
      const d = Math.hypot(q.x - p.x, q.y - p.y) || 1;
      const s = Math.min(28, d / 2) / d;
      return `${f(p.x + (q.x - p.x) * s)} ${f(p.y + (q.y - p.y) * s)}`;
    };
    line += `L${cut(points[i - 1])}Q${f(p.x)} ${f(p.y)} ${cut(points[i + 1])}`;
  }
  line += `L${f(end.x)} ${f(end.y)}`;
  const corner = (side) =>
    `${f(tip.x + tip.ux * 12 - side * tip.uy * 5.5)},${f(tip.y + tip.uy * 12 + side * tip.ux * 5.5)}`;
  return { line, head: `${f(tip.x)},${f(tip.y)} ${corner(1)} ${corner(-1)}` };
}
