/* U-Line Balancer: 3D line drawing.
 * Pure geometry. No React, no DOM. Input = the API result as it is. Output = plain shapes to render as SVG.
 * World axes: x runs along the line away from the open end, y runs from the back arm to the front arm, z is up (px).
 *
 *   const scene = buildScene(result, { width })     result = GET /runs/{id} -> result
 *   scene.stations  [{ id:'S1', operator:'W1', side:'front'|'back'|'end', tasks:[{name,time}] }]
 *   scene.layers    { ground:[shape], objects:[{ kind, operator, station, task, depth, shapes, labels }], labels:[text] }
 *   scene.partPath  [[x,y], ...] screen points along the conveyor, from Parts in to Parts out
 */
export const INK = '#1D2B4A', PAPER = '#FAF6EA', CARD = '#FFFDF6', FLOOR = '#F2EBD8', FLOOR_EDGE = '#EFE8D3',
  HATCH = '#CFC6AC', RED = '#B8371F', MARKER = '#F7D774', MUTED = '#4F5A74';
export const HIGH_IDLE = 20;                         // percent of the cycle, same limit as the backend

export const operatorName = (i) => `W${i}`;

/** Which drawing to use. Small = one stack per task. Large = one stack per station. */
export function sceneMode(result) {
  const n = result.solution.num_stations, t = result.instance.task_count;
  return t <= 8 && n <= 4 ? 'small' : 'large';
}

/** The backend's "station" is an operator (W). One operator has a front box and/or a back box (S).
 *  Boxes are numbered along the U: every front box in operator order, then every back box in reverse order. */
export function toStations(result) {
  const ops = result.solution.stations, N = ops.length;
  const endCount = Math.max(1, Math.min(N, Math.ceil(N / 6)));        // operators at the closed end
  const out = [];
  const add = (o, side) => {
    const tasks = o.tasks.filter((t) => t.side === side);
    if (tasks.length) out.push({ operator: operatorName(o.index), row: o.index - 1, side, atEnd: o.index > N - endCount, tasks });
  };
  ops.forEach((o) => add(o, 'front'));
  [...ops].reverse().forEach((o) => add(o, 'back'));
  out.forEach((s, i) => { s.id = `S${i + 1}`; });
  return { stations: out, endCount, rows: N - endCount };
}

export function buildScene(result, { width } = {}) {
  const mode = sceneMode(result), C = result.instance.cycle_time;
  const { stations, endCount, rows } = toStations(result);
  const small = mode === 'small', Ly = 8;
  const W = width ?? (rows > 8 ? 1320 : 900);
  // ---- layout along the line
  const slots = [];                                  // x of each operator row (small lines need room for one stack per task)
  let sx, rowX = 0.5, gap, dop;
  if (small) {
    const need = Array.from({ length: rows }, (_, r) => Math.max(1, ...stations.filter((s) => !s.atEnd && s.row === r).map((s) => s.tasks.length)));
    const total = need.reduce((a, b) => a + b * 1.25 + 0.9, 0), k = Math.min(1.35, 7.6 / total);
    let x = 1.1; need.forEach((m) => { slots.push([x, k]); x += (m * 1.25 + 0.9) * k; });
    gap = 0; dop = 1.9;
  } else {
    sx = rows <= 6 ? 1.5 : rows <= 12 ? 1.25 : 1; gap = endCount <= 2 ? 2.4 : 3.4; dop = endCount <= 2 ? 0.92 : 2.4;
    for (let r = 0; r < rows; r++) slots.push([rowX + r * sx, 1]);
  }
  const Bx = small ? 9 : rowX + rows * sx + gap;     // x of the closed end
  const mx = small ? 0.8 : 2.3, my = small ? 0.8 : 1.3;   // floor margin past the closed end and the front arm
  const c = (W - 8) / (Bx + 1 + mx + 0.8 + Ly + my + 0.8), cy = c / 2;
  const fullH = small ? Math.min(21 * C, 175) : rows <= 6 ? 122 : 90;   // height of a full cycle
  const bz = 0.4 * c, ox = (Ly + my + 0.8) * c + 4;
  const tallestBack = Math.max(40, ...stations.filter((s) => s.side === 'back' && !s.atEnd).map((s) => (small ? Math.max(...s.tasks.map((t) => t.time)) : s.tasks.reduce((a, t) => a + t.time, 0)) / C * fullH));
  const oy = tallestBack + 44;
  const P = (x, y, z = 0) => [ox + (x - y) * c, oy + (x + y) * cy - z];
  const H = Math.ceil(P(Bx + 1 + mx, Ly + my)[1] + 0.35 * c + 6);

  const poly = (pts, fill, extra = {}) => ({ type: 'poly', points: pts.map((p) => P(...p)), fill, stroke: INK, sw: 1.5, ...extra });
  const line = (a, b, extra = {}) => ({ type: 'line', a: P(...a), b: P(...b), stroke: INK, sw: 1.5, ...extra });
  const faces = (x, y, z, w, d, h) => ({
    top: [[x, y, z + h], [x + w, y, z + h], [x + w, y + d, z + h], [x, y + d, z + h]],
    left: [[x, y + d, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x, y + d, z]],
    right: [[x + w, y, z + h], [x + w, y + d, z + h], [x + w, y + d, z], [x + w, y, z]],
  });
  const ground = [], objects = [], labels = [];
  // floor and conveyor
  let f = faces(-0.8, -0.8, -0.3 * c, Bx + 1 + mx + 0.8, Ly + my + 0.8, 0.3 * c);
  ground.push(poly(f.left, FLOOR_EDGE), poly(f.right, INK), poly(f.top, FLOOR));
  const slab = (x, y, w, d) => { const s = faces(x, y, 0, w, d, bz); ground.push(poly(s.top, PAPER), poly(s.top, 'hatch', { sw: 0 }), poly(s.left, PAPER), poly(s.right, INK)); };
  slab(-0.3, 0, Bx + 1.3, 1); slab(Bx, 1, 1, Ly - 2); slab(-0.3, Ly - 1, Bx + 1.3, 1);

  // ---- closed end positions, front boxes first (nearest the front arm), then back boxes
  const end = stations.filter((s) => s.atEnd);
  const endSlots = small ? end.reduce((a, s) => a + s.tasks.length, 0) : end.length;
  const step = Math.min(small ? 1.05 : endCount <= 2 ? 2.6 : 1.5, (Ly - 2.1) / Math.max(1, endSlots));
  const endY = (i) => (Ly + step * (endSlots - 1)) / 2 - 0.5 - i * step;

  const home = {};                                   // where each operator stands
  const tower = (st, x, y, tasks, atEnd, single) => {
    const w = 0.84, X = x + 0.08, Y = y + 0.08;
    let z = bz; const total = tasks.reduce((a, t) => a + t.time, 0), h = total / C * fullH, s = faces(X, Y, bz, w, w, h);
    const shapes = [poly(s.left, PAPER, { face: 'left' }), poly(s.right, INK, { face: 'right' }), poly(s.top, '#FFFFFF', { face: 'top' })], text = [];
    const cut = (zz) => { shapes.push(line([X, Y + w, zz], [X + w, Y + w, zz]), line([X + w, Y + w, zz], [X + w, Y, zz], { stroke: PAPER })); };
    if (single) {                                    // small line: one block per minute, name on top
      if (Number.isInteger(tasks[0].time) && C <= 12) for (let i = 1; i < tasks[0].time; i++) cut(bz + (i / C) * fullH);
      const [px, py] = P(X + w / 2, Y + w / 2, bz + h); text.push({ x: px, y: py, text: tasks[0].name, size: c * 0.55, font: 'serif' });
    } else {
      tasks.forEach((t, i) => {
        const hh = t.time / C * fullH; if (i) cut(z);
        const [px, py] = atEnd ? P(X + w, Y + w / 2, z + hh / 2) : P(X + w / 2, Y + w, z + hh / 2);
        text.push({ x: px, y: py, text: t.name, size: Math.max(9.5, Math.min(13.5, hh)), font: 'mono', color: atEnd ? PAPER : INK }); z += hh;
      });
    }
    objects.push({ kind: 'stack', operator: st.operator, station: st.id, tasks: tasks.map((t) => t.name), depth: x + y + 1, shapes, labels: text });
    return { x: X + w / 2, y: Y + w / 2, z: bz + h };
  };

  let slot = 0;
  stations.forEach((st) => {
    const put = (x, y, tasks, single) => tower(st, x, y, tasks, st.atEnd, single);
    let anchor, name;
    if (st.atEnd) {
      if (small) { const ys = st.tasks.map((t) => { const y = endY(slot++); anchor = put(Bx, y, [t], true); return y; }); name = [Bx + 1.68, ys[0] + 0.5]; home[st.operator] ??= [Bx - dop, ys.reduce((a, b) => a + b, 0) / ys.length + 0.5]; }
      else { const y = endY(slot++); anchor = put(Bx, y, st.tasks); name = [Bx + 1.68, y + 0.5]; home[st.operator] ??= [Bx - dop, y + 0.5]; }
      st.reach = [[Bx - 0.05, home[st.operator][1]]];
    } else {
      const [x0, k] = slots[st.row], y = st.side === 'front' ? Ly - 1 : 0;
      if (small) st.tasks.forEach((t, i) => { anchor = put(x0 + i * 1.25 * k, y, [t], true); }); else anchor = put(x0, y, st.tasks);
      const mid = x0 + (small ? (st.tasks.length - 1) * 1.25 * k : 0) / 2 + 0.5;
      name = [mid, st.side === 'front' ? Ly + 0.72 : 1.62];
      home[st.operator] ??= [mid, small ? 2.6 + st.row * 1.5 : Ly / 2];
      st.reach = [[mid, st.side === 'front' ? Ly - 1.05 : small ? 1.1 : 2.15]];
    }
    st.anchor = P(anchor.x, anchor.y + 0.42, bz + (anchor.z - bz) / 2);
    const [px, py] = P(...name); st.namePos = [px, py];
    if (!small) labels.push({ x: px, y: py, text: st.id, size: rows <= 6 ? 13 : 12, font: 'mono', station: st.id, operator: st.operator });
  });

  // operators
  const scale = small ? c / 38 : rows <= 6 ? 0.9 : (c / 38) * 0.8;
  result.solution.stations.forEach((o) => {
    const id = operatorName(o.index), [x, y] = home[id], [px, py] = P(x, y);
    const idle = 100 * o.idle / C;
    objects.push({ kind: 'operator', operator: id, depth: x + y, at: [px, py], scale, light: idle > HIGH_IDLE, idle, load: o.load, utilization: o.utilization });
  });
  const reach = stations.flatMap((st) => st.reach.map((to) => ({ operator: st.operator, station: st.id, a: P(...home[st.operator]), b: P(...to) })));
  objects.sort((a, b) => a.depth - b.depth);

  const partPath = [[-1.6, Ly - 0.5], [Bx + 0.5, Ly - 0.5], [Bx + 0.5, 0.5], [-1.6, 0.5]].map(([x, y]) => P(x, y, bz));
  return { mode, width: W, height: H, unit: c, ground, reach, objects, labels, stations, partPath, partsIn: P(-0.45, Ly - 0.5, bz), partsOut: P(-0.45, 0.5, bz) };
}
