// Pure layout of the U diagram: a port of docs/design/design/reference/udiag_reference.py (same geometry,
// numbering and bottom-row rule). Returns positions only; src/components/UDiagram.jsx draws them.
// Input: the run model's operators (src/lib/runModel.js): { n, front: [{name, time}], back, work, loadPct }.
//
// Workstation boxes are numbered S1.. along the U: fronts of the arm operators top to bottom, fronts of the
// bottom operators left to right, backs of the bottom operators right to left, backs of the arm operators
// bottom to top. A side with no tasks gets no box.

const M = 8; // outer margin
const GB = 30; // gap between the centre line and the innermost bottom boxes
const G2 = 14; // gap between bottom boxes
const PER = 6; // operators per bottom-row operator: ceil(N / 6) on the bottom
export const FULL_MAX_OPERATORS = 8; // above this the diagram uses the compact form

// Box width: 140 in full mode (Result board), 160 in compact mode (UDiagram board). A compact box holds 3 chips
// per line; a side with more tasks wraps onto more lines, and only that box gets taller.
const FULL_BW = 140;
const COMPACT_BW = 160;
const COMPACT_PER_LINE = 3;
const COMPACT_LINE = 20; // chip height 16 + 4 px gap

// How many operators sit on the bottom row: grows with the operator count, limited by the width.
export function layoutK(N, W, BW, per = PER, m = M, gb = GB, g2 = G2) {
  const step = BW + g2;
  const wmin1 = 2 * (m + BW / 2 + 26 + gb + BW);
  const kcap = 1 + Math.max(0, Math.floor((W - wmin1) / (2 * step)));
  return Math.max(1, Math.min(N, Math.ceil(N / per), kcap));
}

export function minWidth(k, BW, m = M, gb = GB, g2 = G2) {
  return 2 * (m + BW / 2 + 26 + gb + BW + (k - 1) * (BW + g2));
}

// width: the measured width of the diagram's container (px).
export function layoutU(operators, width) {
  const N = operators.length;
  const full = N <= FULL_MAX_OPERATORS;
  const BW = full ? FULL_BW : COMPACT_BW;
  const k = Math.max(1, Math.min(N, layoutK(N, width, BW)));
  const W = Math.max(width, minWidth(k, BW));
  const Lx = M + BW / 2;
  const Rx = W - M - BW / 2;
  const CX = W / 2;
  const R = full ? 19 : 12;
  const TR = 24;
  const HH = 28;
  const G = full ? 26 : 14;
  const cw = full ? 32 : 31;
  const ch = full ? 18 : 16;

  const boxes = [];
  const hubs = [];
  const bands = {}; // operator n -> the band drawn behind a selected operator (none for k >= 2 bottom operators)
  const lines = [];
  const arrows = [];

  const lines_ = (tasks) => Math.ceil(tasks.length / COMPACT_PER_LINE);
  const bh = (tasks) =>
    !tasks.length ? 0 : full ? HH + tasks.length * TR + 8 : 28 + (lines_(tasks) - 1) * COMPACT_LINE;

  const box = (cx, cy, tasks, label, side, n) => {
    const h = bh(tasks);
    const x = cx - BW / 2;
    const y = cy - h / 2;
    // Compact: the first line is centred in the top 28 px (as a one-line box); the label stays on that line.
    const chips = tasks.map((task, i) =>
      full
        ? { ...task, x: x + 10, y: y + HH + i * TR + (TR - ch) / 2 }
        : {
            ...task,
            x: x + 36 + (i % COMPACT_PER_LINE) * (cw + 4),
            y: y + (28 - ch) / 2 + Math.floor(i / COMPACT_PER_LINE) * COMPACT_LINE,
          },
    );
    boxes.push({ n, side, label, x, y, w: BW, h, cy, labelY: full ? y + 19 : y + 18, chips });
  };

  const dash = (x1, y1, x2, y2) => lines.push({ x1, y1, x2, y2 });
  const tri = (x, y, d) => {
    if (d === "down") arrows.push([[x - 5, y - 5], [x + 5, y - 5], [x, y + 5]]);
    else if (d === "up") arrows.push([[x - 5, y + 5], [x + 5, y + 5], [x, y - 5]]);
    else arrows.push([[x - 5, y - 5], [x - 5, y + 5], [x + 5, y]]);
  };

  const y0 = full ? 66 : 58;
  let cur = y0;
  const arm = operators.slice(0, N - k);
  const bot = operators.slice(N - k);
  const order = [
    ...arm.filter((op) => op.front.length).map((op) => `${op.n}F`),
    ...bot.filter((op) => op.front.length).map((op) => `${op.n}F`),
    ...[...bot].reverse().filter((op) => op.back.length).map((op) => `${op.n}B`),
    ...[...arm].reverse().filter((op) => op.back.length).map((op) => `${op.n}B`),
  ];
  const lab = Object.fromEntries(order.map((key, i) => [key, `S${i + 1}`]));

  arm.forEach((op, idx) => {
    const h = Math.max(bh(op.front), bh(op.back), 28);
    const cy = cur + G / 2 + h / 2;
    bands[op.n] = { x: 0, y: cur + 2, w: W, h: h + G - 4, rx: 6 };
    if (op.front.length) {
      box(Lx, cy, op.front, lab[`${op.n}F`], "front", op.n);
      dash(Lx + BW / 2, cy, CX - R, cy);
    }
    if (op.back.length) {
      box(Rx, cy, op.back, lab[`${op.n}B`], "back", op.n);
      dash(CX + R + (full ? 0 : 36), cy, Rx - BW / 2, cy);
    }
    hubs.push({ op, cx: CX, cy, caption: "below" });
    cur += h + G;
    if (idx < arm.length - 1) {
      tri(Lx, cur, "down");
      tri(Rx, cur, "up");
    }
  });

  // Bottom row: k operators, nested pairs around the centre (m = 0 is the outermost pair).
  const yB0 = cur;
  const pitch = 2 * R + (full ? 22 : 8);
  const c0 = yB0 + R + (full ? 24 : 8);
  const hbot = Math.max(...bot.map((op) => bh(op.front)), ...bot.map((op) => bh(op.back)), 28);
  const boxTop = c0 + (k - 1) * pitch + R + (full ? 50 : 30);
  const yb = boxTop + hbot / 2;
  const step = BW + G2;
  bot.forEach((op, m) => {
    const inner = k - 1 - m;
    const cyc = c0 + m * pitch;
    const xF = CX - GB - BW / 2 - inner * step;
    const xB = CX + GB + BW / 2 + inner * step;
    if (k === 1) {
      bands[op.n] = { x: Lx + 16, y: cyc - R - 8, w: Rx - Lx - 32, h: yb + hbot / 2 + 8 - (cyc - R - 8), rx: 8 };
    }
    if (op.front.length) {
      box(xF, yb, op.front, lab[`${op.n}F`], "front", op.n);
      dash(CX - 9, cyc + R - 2, xF, yb - bh(op.front) / 2 - 3);
    }
    if (op.back.length) {
      box(xB, yb, op.back, lab[`${op.n}B`], "back", op.n);
      dash(CX + 9, cyc + R - 2, xB, yb - bh(op.back) / 2 - 3);
    }
    hubs.push({ op, cx: CX, cy: cyc, caption: "right", halo: k >= 2 });
  });
  const mid = (yB0 + (yb - 18)) / 2;
  tri(Lx, mid, "down");
  tri(Rx, mid, "up");
  tri(CX, yb, "right");

  const rr = 18;
  const conveyor =
    `M${Lx} ${y0 - 4} V${yb - rr} Q${Lx} ${yb} ${Lx + rr} ${yb} H${Rx - rr} ` +
    `Q${Rx} ${yb} ${Rx} ${yb - rr} V${y0 - 4}`;
  const ylab = yb + hbot / 2 + 20;

  return {
    full, k, W, H: ylab + 12, BW, R, cw, ch, M, Lx, Rx, CX, y0,
    a0: full ? 40 : 38, ylab, conveyor, lines, arrows, boxes, hubs, bands,
    labelOf: lab,
  };
}
