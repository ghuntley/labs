// The carrying frame: a grid that lumps must be fitted into.
import { orient, rotate, flip, lumpKg, lumpValue, decode, SHAPES } from './coal.js';

// '#' open, '.' frame timber. Row 0 is the top of the frame.
export const FRAMES = [
  { name: 'Wicker corf', rows: ['.###.', '#####', '#####', '#####', '.###.'] },
  { name: 'Ash back-creel', rows: ['#####', '#####', '#####', '#####', '#####', '.###.'] },
  { name: 'Iron-bound frame', rows: ['######', '######', '######', '######', '######', '.####.'] },
  { name: 'Pitwright’s yoke', rows: ['#######', '#######', '#######', '#######', '#######', '#######', '.#####.'] },
];

let uid = 1;
export function makePack(tier = 0) {
  const f = FRAMES[tier];
  const h = f.rows.length, w = f.rows[0].length;
  const open = [];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) open.push(f.rows[y][x] === '#');
  return { tier, w, h, open, cells: open.filter(Boolean).length, items: [], rev: 0 };
}

export function occupancy(pack, skip = 0) {
  const g = new Int32Array(pack.w * pack.h);
  for (let i = 0; i < g.length; i++) if (!pack.open[i]) g[i] = -1;
  for (const it of pack.items) {
    if (it.id === skip) continue;
    for (const [x, y] of orient(it.shape, it.o).cells) g[(it.y + y) * pack.w + it.x + x] = it.id;
  }
  return g;
}

export function fits(pack, shape, o, x, y, skip = 0, g = occupancy(pack, skip)) {
  for (const [cx, cy] of orient(shape, o).cells) {
    const px = x + cx, py = y + cy;
    if (px < 0 || py < 0 || px >= pack.w || py >= pack.h || g[py * pack.w + px] !== 0) return false;
  }
  return true;
}

export function place(pack, code, o, x, y, id = 0) {
  const shape = decode(code).shape;
  if (!fits(pack, shape, o, x, y, id)) return null;
  let it = id && pack.items.find((i) => i.id === id);
  if (it) Object.assign(it, { o, x, y });
  else pack.items.push((it = { id: uid++, code, shape, o, x, y }));
  pack.rev++;
  return it;
}
export function remove(pack, id) {
  const i = pack.items.findIndex((it) => it.id === id);
  if (i < 0) return null;
  pack.rev++;
  return pack.items.splice(i, 1)[0];
}
export const itemAt = (pack, x, y) => {
  if (x < 0 || y < 0 || x >= pack.w || y >= pack.h) return null;
  const id = occupancy(pack)[y * pack.w + x];
  return id > 0 ? pack.items.find((i) => i.id === id) : null;
};

// Distinct orientations only.
const uniq = new Map();
export function orientations(shape) {
  if (uniq.has(shape)) return uniq.get(shape);
  const seen = new Set(), out = [];
  for (let o = 0; o < 8; o++) {
    const k = JSON.stringify(orient(shape, o).cells);
    if (!seen.has(k)) { seen.add(k); out.push(o); }
  }
  uniq.set(shape, out);
  return out;
}

// Best resting place: low, snug against neighbours, near the middle.
export function findSpot(pack, shape, prefer = -1) {
  const g = occupancy(pack);
  let best = null;
  const os = orientations(shape);
  const order = prefer >= 0 ? [prefer, ...os.filter((o) => o !== prefer)] : os;
  for (const o of order) {
    const { cells, w, h } = orient(shape, o);
    for (let y = pack.h - h; y >= 0; y--) for (let x = 0; x <= pack.w - w; x++) {
      if (!fits(pack, shape, o, x, y, 0, g)) continue;
      let touch = 0, cx = 0, cy = 0;
      for (const [a, b] of cells) {
        const px = x + a, py = y + b;
        cx += px + 0.5; cy += py + 0.5;
        for (const [dx, dy] of N4) {
          const qx = px + dx, qy = py + dy;
          if (qx < 0 || qy < 0 || qx >= pack.w || qy >= pack.h || g[qy * pack.w + qx] !== 0) touch++;
        }
      }
      cx /= cells.length; cy /= cells.length;
      const score = touch * 1.0 + cy * 1.6 - Math.abs(cx - pack.w / 2) * 0.5 + (o === prefer ? 0.5 : 0);
      if (!best || score > best.score) best = { o, x, y, score };
    }
  }
  return best;
}
const N4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];

// Nearest legal anchor to a fractional one, for forgiving drops.
export function snap(pack, shape, o, fx, fy, skip = 0, reach = 0.8) {
  const g = occupancy(pack, skip);
  const rx = Math.round(fx), ry = Math.round(fy);
  if (fits(pack, shape, o, rx, ry, skip, g)) return { x: rx, y: ry };
  let best = null, bd = reach;
  for (let y = ry - 1; y <= ry + 1; y++) for (let x = rx - 1; x <= rx + 1; x++) {
    const d = Math.hypot(x - fx, y - fy);
    if (d < bd && fits(pack, shape, o, x, y, skip, g)) { bd = d; best = { x, y }; }
  }
  return best;
}

export function assess(pack) {
  const g = occupancy(pack);
  let kg = 0, value = 0, used = 0, mx = 0, my = 0;
  for (const it of pack.items) {
    const m = lumpKg(it.code), cells = orient(it.shape, it.o).cells, per = m / cells.length;
    kg += m; value += lumpValue(it.code); used += cells.length;
    for (const [x, y] of cells) { mx += (it.x + x + 0.5) * per; my += (it.y + y + 0.5) * per; }
  }
  const courses = [];
  for (let y = 0; y < pack.h; y++) {
    let full = true;
    for (let x = 0; x < pack.w; x++) if (g[y * pack.w + x] === 0) { full = false; break; }
    if (full) courses.push(y);
  }
  // cx: -1 hard left .. 1 hard right. cy: 0 on the floor of the frame .. 1 at the top.
  const cx = kg ? (mx / kg / pack.w) * 2 - 1 : 0;
  const cy = kg ? 1 - my / kg / pack.h : 0;
  const fill = used / pack.cells;
  // Contact between lumps: share of lump edges that rest on something.
  let edges = 0, held = 0;
  for (let y = 0; y < pack.h; y++) for (let x = 0; x < pack.w; x++) {
    const id = g[y * pack.w + x];
    if (id <= 0) continue;
    for (const [dx, dy] of N4) {
      const qx = x + dx, qy = y + dy;
      const n = qx < 0 || qy < 0 || qx >= pack.w || qy >= pack.h ? -1 : g[qy * pack.w + qx];
      if (n === id) continue;
      edges++;
      if (n !== 0) held++;
    }
  }
  const snug = edges ? held / edges : 0;
  return { kg: Math.round(kg * 10) / 10, value, used, fill, cx, cy, courses, snug, count: pack.items.length };
}

// Stowage premium paid at the weighbridge for a well-built load.
export function premium(a) {
  if (!a.count) return 0;
  let p = Math.min(0.25, a.courses.length * 0.05);
  if (a.fill >= 0.999) p += 0.15;
  else if (a.fill >= 0.85) p += 0.05;
  return Math.round(p * 100) / 100;
}

export function grade(a) {
  if (!a.count) return { mark: '–', text: 'Empty' };
  const off = Math.abs(a.cx), high = a.cy;
  let s = 100 - off * 110 - Math.max(0, high - 0.42) * 120 + a.courses.length * 4 + (a.snug - 0.4) * 30;
  if (a.fill > 0.999) s = Math.max(s, 96);
  if (s >= 88) return { mark: 'A', text: 'Sits like a church' };
  if (s >= 74) return { mark: 'B', text: 'Sound stowage' };
  if (s >= 58) return { mark: 'C', text: off > 0.18 ? `Pulls to the ${a.cx < 0 ? 'left' : 'right'}` : 'A bit top-heavy' };
  return { mark: 'D', text: off > 0.25 ? `Hangs hard ${a.cx < 0 ? 'left' : 'right'}` : 'Top-heavy. Will wander' };
}

// Repack everything as tightly as a bounded search can. Used by tests and
// by nobody in the Company, who expect you to do it yourself.
export function solve(pack, codes, budget = 20000) {
  const items = codes.map((code) => ({ code, shape: decode(code).shape })).sort((a, b) => SHAPES[b.shape].n - SHAPES[a.shape].n);
  const work = makePack(pack.tier);
  let steps = 0;
  const go = (i) => {
    if (i === items.length) return true;
    const { code, shape } = items[i];
    const g = occupancy(work);
    for (const o of orientations(shape)) {
      const { w, h } = orient(shape, o);
      for (let y = work.h - h; y >= 0; y--) for (let x = 0; x <= work.w - w; x++) {
        if (++steps > budget) return false;
        if (!fits(work, shape, o, x, y, 0, g)) continue;
        const it = place(work, code, o, x, y);
        if (go(i + 1)) return true;
        remove(work, it.id);
      }
    }
    return false;
  };
  return go(0) ? work.items.map(({ code, o, x, y }) => ({ code, o, x, y })) : null;
}

export function reframe(pack, tier) {
  const next = makePack(tier);
  const left = [];
  for (const it of pack.items) {
    const s = findSpot(next, it.shape, it.o);
    if (s) place(next, it.code, s.o, s.x, s.y);
    else left.push(it.code);
  }
  next.rev = pack.rev + 1;
  return { pack: next, left };
}

export const snapshot = (pack) => pack.items.map((i) => ({ ...i }));
export function restore(pack, snap) {
  pack.items = snap.map((i) => ({ ...i }));
  pack.rev++;
}
export { rotate, flip };
