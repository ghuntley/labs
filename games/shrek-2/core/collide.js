// Collision world for a stage.
// Solid shapes:
//   { box: [cx, cy, cz, sx, sy, sz], yaw }     centre and full size
//   { min: [x,y,z], max: [x,y,z] }
//   { cyl: [x, y0, z, r, h] }                  base centre
//   { ramp: [cx, y0, cz, sx, rise, sz], yaw }  rises toward local +Z
// Options: surface, tag, id, off, cam:false, shot:false, walk:false, hidden:true (invisible wall).
// Ground: stage.floor (number or null) or stage.terrain = (x, z) => y.
import { clamp } from './math.js';

export function solid(d) {
  const s = { kind: 'box', yaw: d.yaw || 0, surface: d.surface || 'stone', tag: d.tag, id: d.id, off: !!d.off, def: d,
    cam: !d.hidden && d.cam !== false, shot: !d.hidden && d.shot !== false, walk: d.walk !== false };
  if (d.box) { const [x, y, z, sx, sy, sz] = d.box; Object.assign(s, { x, z, hx: sx / 2, hz: sz / 2, y0: y - sy / 2, y1: y + sy / 2 }); }
  else if (d.min) { const [a, b] = [d.min, d.max]; Object.assign(s, { x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, hx: (b[0] - a[0]) / 2, hz: (b[2] - a[2]) / 2, y0: a[1], y1: b[1] }); }
  else if (d.cyl) { const [x, y, z, r, h] = d.cyl; Object.assign(s, { kind: 'cyl', x, z, r, y0: y, y1: y + h }); }
  else if (d.ramp) { const [x, y, z, sx, h, sz] = d.ramp; Object.assign(s, { kind: 'ramp', x, z, hx: sx / 2, hz: sz / 2, y0: y, y1: y + h }); }
  else throw new Error('unknown solid ' + JSON.stringify(d));
  s.c = Math.cos(s.yaw); s.s = Math.sin(s.yaw); s.reach = s.kind === 'cyl' ? s.r : Math.hypot(s.hx, s.hz);
  return s;
}
const lx = (s, x, z) => (x - s.x) * s.c - (z - s.z) * s.s;
const lz = (s, x, z) => (x - s.x) * s.s + (z - s.z) * s.c;
const top = (s, x, z) => (s.kind === 'ramp' ? s.y0 + (s.y1 - s.y0) * clamp((lz(s, x, z) + s.hz) / (2 * s.hz)) : s.y1);
const over = (s, x, z, pad) => (s.kind === 'cyl' ? Math.hypot(x - s.x, z - s.z) <= s.r + pad : Math.abs(lx(s, x, z)) <= s.hx + pad && Math.abs(lz(s, x, z)) <= s.hz + pad);
const CELL = 10, key = (i, j) => (i + 5000) * 10000 + j + 5000;

export class Collide {
  constructor(def = {}) {
    this.def = def;
    this.bounds = def.bounds || [-60, -20, -60, 60, 60, 60];
    this.terrain = def.terrain || null;
    this.floor = def.floor === undefined ? 0 : def.floor;
    this.surface = def.surface || 'grass';
    this.surfaceAt = def.surfaceAt || null;
    this.fallY = def.fallY ?? this.bounds[1] - 10;
    this.water = def.water ?? null;
    this.solids = []; this.cells = new Map(); this.huge = [];
    for (const d of def.solids || []) this.add(d);
  }
  base(x, z) { return this.terrain ? this.terrain(x, z) : this.floor; }
  add(d) {
    const s = solid(d); this.solids.push(s);
    if (s.reach > 50) this.huge.push(s);
    else for (let i = Math.floor((s.x - s.reach) / CELL); i <= Math.floor((s.x + s.reach) / CELL); i++)
      for (let j = Math.floor((s.z - s.reach) / CELL); j <= Math.floor((s.z + s.reach) / CELL); j++) { const k = key(i, j); (this.cells.get(k) || this.cells.set(k, []).get(k)).push(s); }
    return s;
  }
  remove(s) { if (s) { s.off = true; s.gone = true; } }
  enable(id, on = true) { for (const s of this.solids) if (!s.gone && (s.id === id || s.tag === id)) s.off = !on; }
  near(x, z, r) {
    const out = this.huge.filter(s => !s.off), i0 = Math.floor((x - r) / CELL), i1 = Math.floor((x + r) / CELL), j0 = Math.floor((z - r) / CELL), j1 = Math.floor((z + r) / CELL);
    const one = i0 === i1 && j0 === j1, seen = one ? null : new Set();
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) for (const s of this.cells.get(key(i, j)) || []) if (!s.off && (!seen || !seen.has(s))) { seen?.add(s); out.push(s); }
    return out;
  }
  // Highest ground at or below y + step -> { y, surface, solid } or null.
  ground(x, y, z, step = 0.45) {
    let g = null; const b = this.base(x, z);
    if (b !== null && b !== undefined && (this.terrain || b <= y + step)) g = { y: b, surface: this.surfaceAt?.(x, z) || this.surface, solid: null };
    for (const s of this.near(x, z, 0.1)) {
      if (!s.walk || !over(s, x, z, 0.1)) continue;
      const t = top(s, x, z);
      if (t <= y + step && (!g || t > g.y)) g = { y: t, surface: s.surface, solid: s };
    }
    return g;
  }
  height(x, z, y = 1e4) { return this.ground(x, y, z)?.y ?? 0; }
  // Push a standing body out of walls. Mutates p. Returns the push normal or null.
  push(p, r = 0.32, h = 1.8, step = 0.45) {
    let n = null;
    for (let it = 0; it < 2; it++) for (const s of this.near(p[0], p[2], r)) {
      if (!s.walk || s.y0 >= p[1] + h) continue;
      if (s.kind === 'ramp' ? top(s, p[0], p[2]) <= p[1] + step + 0.2 : s.y1 <= p[1] + step) continue;
      let nx, nz, d;
      if (s.kind === 'cyl') { const dx = p[0] - s.x, dz = p[2] - s.z, l = Math.hypot(dx, dz); d = s.r + r - l; if (d <= 0) continue; nx = l > 1e-6 ? dx / l : 1; nz = l > 1e-6 ? dz / l : 0; }
      else {
        const x = lx(s, p[0], p[2]), z = lz(s, p[0], p[2]), dx = x - clamp(x, -s.hx, s.hx), dz = z - clamp(z, -s.hz, s.hz), l = Math.hypot(dx, dz);
        let ax, az;
        if (l > 1e-6) { d = r - l; if (d <= 0) continue; ax = dx / l; az = dz / l; }
        else { const px = s.hx - Math.abs(x), pz = s.hz - Math.abs(z); if (px < pz) { ax = Math.sign(x) || 1; az = 0; d = px + r; } else { ax = 0; az = Math.sign(z) || 1; d = pz + r; } }
        nx = ax * s.c + az * s.s; nz = -ax * s.s + az * s.c;
      }
      p[0] += nx * d; p[2] += nz * d; n = [nx, 0, nz]; n.solid = s;
    }
    return n;
  }
  // dir must be normalised. mask: 'shot' | 'cam' | 'walk'. -> { t, pos, normal, surface, solid } | null
  ray(o, dir, max = 200, mask = 'shot') {
    let best = null, bt = max;
    if (this.terrain) {
      const n = Math.min(64, Math.ceil(Math.min(max, 200) / 0.75)), len = Math.min(max, 200);
      let prev = 0;
      for (let i = 1; i <= n; i++) {
        const t = (len * i) / n;
        if (o[1] + dir[1] * t < this.terrain(o[0] + dir[0] * t, o[2] + dir[2] * t)) {
          let a = prev, b = t; for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (o[1] + dir[1] * m < this.terrain(o[0] + dir[0] * m, o[2] + dir[2] * m)) b = m; else a = m; }
          bt = a; best = { t: a, normal: [0, 1, 0], surface: this.surface, solid: null }; break;
        }
        prev = t;
      }
    } else if (this.floor !== null && dir[1] < -1e-6 && o[1] >= this.floor) { const t = (this.floor - o[1]) / dir[1]; if (t < bt) { bt = t; best = { t, normal: [0, 1, 0], surface: this.surface, solid: null }; } }
    const cand = bt <= 30 ? this.near(o[0] + (dir[0] * bt) / 2, o[2] + (dir[2] * bt) / 2, bt / 2) : this.solids;
    for (const s of cand) {
      if (s.off || !s[mask]) continue;
      const h = s.kind === 'cyl' ? rayCyl(s, o, dir, bt) : rayBox(s, o, dir, bt);
      if (h && h.t < bt) { bt = h.t; best = { t: h.t, normal: h.n, surface: s.surface, solid: s }; }
    }
    if (best) best.pos = [o[0] + dir[0] * bt, o[1] + dir[1] * bt, o[2] + dir[2] * bt];
    return best;
  }
  sees(a, b, mask = 'shot') { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return l < 1e-6 || !this.ray(a, [d[0] / l, d[1] / l, d[2] / l], l, mask); }

  walkable(a, b, r = 0.3, h = 1.6) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / Math.max(0.4, r)); let y = a[1];
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, g = this.ground(x, y, z, 0.5);
      if (!g || g.y < y - 1.5) return false; y = g.y;
      if (this.push([x, y, z], r * 0.85, h)) return false;
    }
    return true;
  }
  // Grid A* with string pulling. Falls back to a straight line.
  path(a, b, r = 0.3) {
    const straight = [[b[0], b[1], b[2]]];
    if (this.walkable(a, b, r)) return straight;
    const span = Math.hypot(b[0] - a[0], b[2] - a[2]), c = clamp(Math.max(r * 1.5, span / 60), 0.4, 4);
    const gi = Math.round((b[0] - a[0]) / c), gj = Math.round((b[2] - a[2]) / c), K = (i, j) => i * 100000 + j;
    const start = { i: 0, j: 0, y: a[1], g: 0, h: Math.hypot(gi, gj), p: null }; start.f = start.h;
    const open = [start], seen = new Set([K(0, 0)]); let best = start;
    for (let n = 0; open.length && n < 3000; n++) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (open[k].f < open[bi].f) bi = k;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (cur.h < best.h) best = cur;
      if (Math.abs(cur.i - gi) + Math.abs(cur.j - gj) <= 1) { best = cur; break; }
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue; const i = cur.i + di, j = cur.j + dj, k = K(i, j); if (seen.has(k)) continue; seen.add(k);
        const x = a[0] + i * c, z = a[2] + j * c, g = this.ground(x, cur.y, z, 0.5);
        if (!g || g.y < cur.y - 1.5 || this.push([x, g.y, z], r * 0.85)) continue;
        const cost = cur.g + (di && dj ? 1.414 : 1), h = Math.hypot(gi - i, gj - j);
        open.push({ i, j, y: g.y, g: cost, h, f: cost + h * 1.3, p: cur });
      }
    }
    const pts = []; for (let n = best; n.p; n = n.p) pts.unshift([a[0] + n.i * c, n.y, a[2] + n.j * c]);
    if (!pts.length) return straight;
    if (Math.abs(best.i - gi) + Math.abs(best.j - gj) <= 1) pts.push(straight[0]);
    const out = []; let from = a;
    for (let k = 0; k < pts.length;) { let m = Math.min(pts.length - 1, k + 20); while (m > k && !this.walkable(from, pts[m], r)) m--; out.push(pts[m]); from = pts[m]; k = m + 1; }
    return out;
  }
}

function rayBox(s, o, d, max) {
  const O = [lx(s, o[0], o[2]), o[1], lz(s, o[0], o[2])], D = [d[0] * s.c - d[2] * s.s, d[1], d[0] * s.s + d[2] * s.c];
  const lo = [-s.hx, s.y0, -s.hz], hi = [s.hx, s.y1, s.hz]; let t0 = 0, t1 = max, ax = -1, sg = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(D[i]) < 1e-9) { if (O[i] < lo[i] || O[i] > hi[i]) return null; continue; }
    let a = (lo[i] - O[i]) / D[i], b = (hi[i] - O[i]) / D[i], sign = -1;
    if (a > b) { [a, b] = [b, a]; sign = 1; }
    if (a > t0) { t0 = a; ax = i; sg = sign; } if (b < t1) t1 = b; if (t0 > t1) return null;
  }
  if (ax < 0) return null;
  if (s.kind === 'ramp') {
    for (let i = 0; i <= 16; i++) { const t = t0 + ((t1 - t0) * i) / 16; if (O[1] + D[1] * t <= s.y0 + ((s.y1 - s.y0) * (O[2] + D[2] * t + s.hz)) / (2 * s.hz)) return { t, n: [0, 1, 0] }; }
    return null;
  }
  const n = [0, 0, 0]; n[ax] = sg;
  return { t: t0, n: [n[0] * s.c + n[2] * s.s, n[1], -n[0] * s.s + n[2] * s.c] };
}
function rayCyl(s, o, d, max) {
  const ox = o[0] - s.x, oz = o[2] - s.z, a = d[0] * d[0] + d[2] * d[2]; let hit = null;
  if (a > 1e-9) { const b = ox * d[0] + oz * d[2], q = b * b - a * (ox * ox + oz * oz - s.r * s.r); if (q >= 0) { const t = (-b - Math.sqrt(q)) / a, y = o[1] + d[1] * t; if (t >= 0 && t < max && y >= s.y0 && y <= s.y1) hit = { t, n: [(ox + d[0] * t) / s.r, 0, (oz + d[2] * t) / s.r] }; } }
  if (!hit && Math.abs(d[1]) > 1e-9) { const y = d[1] < 0 ? s.y1 : s.y0, t = (y - o[1]) / d[1]; if (t >= 0 && t < max && Math.hypot(ox + d[0] * t, oz + d[2] * t) <= s.r) hit = { t, n: [0, d[1] < 0 ? 1 : -1, 0] }; }
  return hit;
}

// Builders for stage files.
export const NORTH = Math.PI, SOUTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2; // facing -Z, +Z, +X, -X
export const block = (x, z, sx, sy, sz, o = {}) => ({ box: [x, (o.y || 0) + sy / 2, z, sx, sy, sz], ...o });
export const post = (x, z, r, h, o = {}) => ({ cyl: [x, o.y || 0, z, r, h], ...o });
// Four walls around x0..x1, z0..z1. doors: [{ side: 'n'|'s'|'e'|'w', at, w, h }]
export function walls(x0, z0, x1, z1, h = 4, o = {}) {
  const y = o.y || 0, t = o.t || 0.3, out = [], surface = o.surface || 'stone';
  const run = (side, a0, a1, f, alongX) => {
    if (o.skip?.includes(side)) return;
    const seg = (a, b, lo, hi) => { if (b - a > 0.01 && hi - lo > 0.01) out.push(alongX ? { min: [a, lo, f - t / 2], max: [b, hi, f + t / 2], surface, tag: 'wall' } : { min: [f - t / 2, lo, a], max: [f + t / 2, hi, b], surface, tag: 'wall' }); };
    let a = a0;
    for (const d of (o.doors || []).filter(d => d.side === side).sort((p, q) => p.at - q.at)) { const w = (d.w || 1.6) / 2; seg(a, d.at - w, y, y + h); seg(d.at - w, d.at + w, y + (d.h || 2.8), y + h); a = d.at + w; }
    seg(a, a1, y, y + h);
  };
  run('n', x0, x1, z0 - t / 2, true); run('s', x0, x1, z1 + t / 2, true); run('w', z0, z1, x0 - t / 2, false); run('e', z0, z1, x1 + t / 2, false);
  if (o.ceiling !== false) out.push({ min: [x0, y + h, z0], max: [x1, y + h + t, z1], surface, tag: 'ceiling' });
  return out;
}
