// Geometry in R^n. A point is an array of n numbers. Axes 0 and 1 span the
// ground plane that is drawn as the floor; axes 2..n-1 are just as real but
// can only be seen one cross-section at a time.
import { T } from './tuning.js';

export const AXES = [
  { id: 'X', name: 'Across', color: '#f4e9d8', glyph: 'arrow' },
  { id: 'Y', name: 'Along', color: '#f4e9d8', glyph: 'arrow' },
  { id: 'W', name: 'Widdershins', color: '#ff5fa2', glyph: 'circle', pos: 'ana', neg: 'kata' },
  { id: 'V', name: 'Vibes', color: '#35d6c4', glyph: 'triangle', pos: 'vinn', neg: 'vout' },
  { id: 'U', name: 'Underneath-ish', color: '#ffb52e', glyph: 'square', pos: 'uth', neg: 'neath' },
  { id: 'Q', name: 'Quuxwards', color: '#9b7bff', glyph: 'diamond', pos: 'qup', neg: 'quown' },
  { id: 'S', name: 'Sideways-up', color: '#7ee05a', glyph: 'star', pos: 'sorth', neg: 'south-ish' },
  { id: 'M', name: 'Mellow', color: '#4fb4ff', glyph: 'moon', pos: 'mell', neg: 'ow' },
  { id: 'K', name: 'Kludge', color: '#ff7a45', glyph: 'cross', pos: 'klick', neg: 'klack' },
  { id: 'J', name: 'Jazz', color: '#e6e04a', glyph: 'hex', pos: 'juke', neg: 'jive' },
  { id: 'P', name: 'Perpendicular 9', color: '#ff9ad5', glyph: 'ring', pos: 'pim', neg: 'pom' },
  { id: 'F', name: 'Funk', color: '#5af0a0', glyph: 'drop', pos: 'fro', neg: 'fum' },
  { id: 'G', name: 'Groove', color: '#c59bff', glyph: 'wave', pos: 'gree', neg: 'groo' },
  { id: 'H', name: 'Hither', color: '#ffd9a0', glyph: 'hourglass', pos: 'hither', neg: 'yon' },
  { id: 'L', name: 'Lateral-lateral', color: '#8fd8ff', glyph: 'eye', pos: 'loo', neg: 'laa' },
  { id: 'O', name: 'Otherwise', color: '#ff6b6b', glyph: 'bolt', pos: 'else', neg: 'other' },
];

export const dist2 = (a, b) => { let s = 0; for (let i = 0; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return s; };
export const dist = (a, b) => Math.sqrt(dist2(a, b));
// Squared distance ignoring the ground plane.
export const hidden2 = (a, b) => { let s = 0; for (let i = 2; i < a.length; i++) { const d = a[i] - b[i]; s += d * d; } return s; };

/**
 * A convex body in R^n.
 * On the ground it is a rounded rectangle [x0,x1]×[y0,y1].
 * On each further axis it has a firm core interval [lo,hi] of full thickness,
 * wrapped in a soft rind that tapers away elliptically over `taper`. The
 * ground cross-section scales by sqrt(1 - Σ d_k²): one smooth solid in R^n.
 * Only the core (and the first sliver of rind) bears weight.
 */
export function body(n, x0, y0, x1, y1, lo, hi, o = {}) {
  const b = {
    kind: o.kind || 'ground', x0, y0, x1, y1,
    cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, hw: (x1 - x0) / 2, hh: (y1 - y0) / 2,
    r: Math.min(o.r ?? 0.9, (x1 - x0) / 2, (y1 - y0) / 2),
    lo: new Float64Array(n), hi: new Float64Array(n), taper: o.taper ?? T.taperU, n, ...o.extra,
  };
  for (let k = 2; k < n; k++) { b.lo[k] = lo[k]; b.hi[k] = hi[k]; }
  return b;
}

// Sum of squared normalised overshoots on the hidden axes.
export function overshoot(b, p) {
  let s = 0;
  for (let k = 2; k < b.n; k++) {
    const v = p[k];
    const d = v < b.lo[k] ? b.lo[k] - v : v > b.hi[k] ? v - b.hi[k] : 0;
    if (d > 0) { const t = d / b.taper; s += t * t; if (s >= 1) return 1; }
  }
  return s;
}
export function sliceScale(b, p) { const s = overshoot(b, p); return s >= 1 ? 0 : Math.sqrt(1 - s); }

// Signed distance on the ground to the full-size rounded rectangle.
export function rectDist(b, x, y) {
  const qx = Math.abs(x - b.cx) - (b.hw - b.r), qy = Math.abs(y - b.cy) - (b.hh - b.r);
  const ox = Math.max(qx, 0), oy = Math.max(qy, 0);
  return Math.hypot(ox, oy) + Math.min(Math.max(qx, qy), 0) - b.r;
}

export function contains(b, p) {
  const f = sliceScale(b, p);
  if (f <= 0) return false;
  return rectDist(b, b.cx + (p[0] - b.cx) / f, b.cy + (p[1] - b.cy) / f) <= 0;
}

// The walkable region of a level: inside any ground body and no wall body.
export class Space {
  constructor(n, bodies) {
    this.n = n;
    this.bodies = bodies;
    this.ground = bodies.filter(b => b.kind === 'ground');
    this.walls = bodies.filter(b => b.kind === 'wall');
    this.cache = new Map();
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    this.lo = new Array(n).fill(Infinity); this.hi = new Array(n).fill(-Infinity);
    for (const b of this.ground) {
      x0 = Math.min(x0, b.x0); y0 = Math.min(y0, b.y0); x1 = Math.max(x1, b.x1); y1 = Math.max(y1, b.y1);
      for (let k = 2; k < n; k++) { this.lo[k] = Math.min(this.lo[k], b.lo[k]); this.hi[k] = Math.max(this.hi[k], b.hi[k]); }
    }
    Object.assign(this, { x0, y0, x1, y1 });
    this.lo[0] = x0; this.hi[0] = x1; this.lo[1] = y0; this.hi[1] = y1;
  }

  // Bodies cut by the slice through p.
  slice(p) {
    let key = '';
    for (let k = 2; k < this.n; k++) key += p[k] + ',';
    let s = this.cache.get(key);
    if (s) return s;
    s = { g: [], w: [], p: Array.from(p) };
    for (const b of this.ground) { const f = sliceScale(b, p); if (f > 0) s.g.push(f === 1 ? b : scaled(b, f)); }
    for (const b of this.walls) { const f = sliceScale(b, p); if (f > 0) s.w.push(f === 1 ? b : scaled(b, f)); }
    if (this.cache.size > 400) this.cache.clear();
    this.cache.set(key, s);
    return s;
  }
}

function scaled(b, f) {
  const hw = b.hw * f, hh = b.hh * f;
  return { ...b, hw, hh, r: b.r * f, x0: b.cx - hw, x1: b.cx + hw, y0: b.cy - hh, y1: b.cy + hh, f, src: b };
}

export function onGround(s, x, y) {
  const g = s.g;
  for (let i = 0; i < g.length; i++) {
    const b = g[i];
    if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
    if (rectDist(b, x, y) <= 0) return true;
  }
  return false;
}

const RIM = Array.from({ length: 12 }, (_, i) => [Math.cos(i * Math.PI / 6), Math.sin(i * Math.PI / 6)]);

// Does a disc of radius r fit at (x,y) in slice s?
export function fits(s, x, y, r = T.radiusU) {
  // Fast path: well inside one body.
  let deep = false;
  for (let i = 0; i < s.g.length; i++) {
    const b = s.g[i];
    if (x < b.x0 || x > b.x1 || y < b.y0 || y > b.y1) continue;
    if (rectDist(b, x, y) <= -r) { deep = true; break; }
  }
  if (!deep) {
    if (!onGround(s, x, y)) return false;
    for (let i = 0; i < 12; i++) if (!onGround(s, x + RIM[i][0] * r, y + RIM[i][1] * r)) return false;
  }
  for (let i = 0; i < s.w.length; i++) if (rectDist(s.w[i], x, y) < r) return false;
  return true;
}

// Does this body bear weight (or, for a wall, truly block) at q?
export function firm(b, q) {
  if (q[0] < b.x0 || q[0] > b.x1 || q[1] < b.y0 || q[1] > b.y1) return false;
  let s = 0;
  for (let k = 2; k < b.n; k++) { const v = q[k], d = v < b.lo[k] ? b.lo[k] - v : v > b.hi[k] ? v - b.hi[k] : 0; if (d > 0 && (s += d * d) > T.firmU * T.firmU) return false; }
  return rectDist(b, q[0], q[1]) <= 0;
}

// Is the straight passage along hidden axis k open at (x,y)? Travel between
// stops needs firm ground the whole way and no wall across it.
export function passage(space, p, k, to, x = p[0], y = p[1]) {
  const q = space.tmp ??= new Array(space.n);
  for (let i = 0; i < space.n; i++) q[i] = p[i];
  q[0] = x; q[1] = y;
  const from = p[k], N = 8;
  for (let i = 1; i < N; i++) {
    q[k] = from + (to - from) * i / N;
    let ok = false;
    for (const b of space.ground) if (firm(b, q)) { ok = true; break; }
    if (!ok) return false;
    for (const b of space.walls) if (firm(b, q)) return false;
  }
  return true;
}
