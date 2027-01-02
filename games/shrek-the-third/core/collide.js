// Static collision for a set: ground (flat or a height function), boxes, cylinders and ramps.
//   { box: [cx, cy, cz, sx, sy, sz], yaw }      centre and full size
//   { min: [x,y,z], max: [x,y,z] }
//   { cyl: [x, y0, z, r, h] }                   base centre
//   { ramp: [cx, y0, cz, sx, rise, sz], yaw }   rises toward local +Z
// Flags: mat, tag, id, off, cam:false (camera passes), walk:false (actors pass),
//        hit:false (projectiles pass), clip:true (invisible wall).
import { clamp } from './math.js';

export function makeCollider(c) {
  let o;
  if (c.box) { const [x, y, z, sx, sy, sz] = c.box; o = { type: 'box', x, z, y0: y - sy / 2, y1: y + sy / 2, hx: sx / 2, hz: sz / 2 }; }
  else if (c.min) { const a = c.min, b = c.max; o = { type: 'box', x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, y0: a[1], y1: b[1], hx: (b[0] - a[0]) / 2, hz: (b[2] - a[2]) / 2 }; }
  else if (c.cyl) { const [x, y, z, r, h] = c.cyl; o = { type: 'cyl', x, z, y0: y, y1: y + h, r, hx: r, hz: r }; }
  else if (c.ramp) { const [x, y, z, sx, rise, sz] = c.ramp; o = { type: 'ramp', x, z, y0: y, y1: y + rise, hx: sx / 2, hz: sz / 2 }; }
  else throw new Error('bad collider ' + JSON.stringify(c));
  o.yaw = c.yaw || 0; o.cos = Math.cos(o.yaw); o.sin = Math.sin(o.yaw);
  o.mat = c.mat || 'stone'; o.tag = c.tag || ''; o.id = c.id || ''; o.off = !!c.off;
  o.cam = c.clip ? false : c.cam !== false; o.hit = c.clip ? false : c.hit !== false; o.walk = c.walk !== false;
  o.rad = o.type === 'cyl' ? o.r : Math.hypot(o.hx, o.hz); o.src = c;
  return o;
}
const lx = (c, x, z) => (x - c.x) * c.cos - (z - c.z) * c.sin;
const lz = (c, x, z) => (x - c.x) * c.sin + (z - c.z) * c.cos;
const topAt = (c, x, z) => (c.type === 'ramp' ? c.y0 + (c.y1 - c.y0) * clamp((lz(c, x, z) + c.hz) / (2 * c.hz)) : c.y1);
const inside = (c, x, z, pad = 0) => (c.type === 'cyl' ? Math.hypot(x - c.x, z - c.z) <= c.r + pad : Math.abs(lx(c, x, z)) <= c.hx + pad && Math.abs(lz(c, x, z)) <= c.hz + pad);
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

export class Collide {
  constructor(def = {}) {
    this.def = def;
    this.bounds = def.bounds || [-60, -20, -60, 60, 60, 60];
    this.floor = def.floor === undefined ? 0 : def.floor;   // height or null
    this.terrain = def.terrain || null;                     // (x, z) => y, or null for a hole
    this.floorMat = def.floorMat || 'grass';                // string or (x, z) => surface
    this.water = def.water ?? null;                         // water level, informational for gameplay
    this.killY = def.killY ?? this.bounds[1] - 10;
    this.cols = (def.colliders || []).map(makeCollider);
    this.cell = 8; this.reindex();
  }
  base(x, z) { return this.terrain ? this.terrain(x, z) : this.floor; }
  baseMat(x, z) { return typeof this.floorMat === 'function' ? this.floorMat(x, z) : this.floorMat; }
  get hasFloor() { return !!this.terrain || this.floor !== null; }
  reindex() { this.grid = new Map(); this.big = []; for (const c of this.cols) this.index(c); }
  index(c) {
    const s = this.cell; if (c.rad > 40) { this.big.push(c); return; }
    for (let i = Math.floor((c.x - c.rad) / s); i <= Math.floor((c.x + c.rad) / s); i++)
      for (let j = Math.floor((c.z - c.rad) / s); j <= Math.floor((c.z + c.rad) / s); j++) { const k = i * 73856093 ^ j * 19349663; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(c); }
  }
  add(def) { const c = makeCollider(def); this.cols.push(c); this.index(c); return c; }
  remove(c) { if (!c) return; c.off = true; this.cols = this.cols.filter(o => o !== c); this.reindex(); }
  enable(id, on = true) { for (const c of this.cols) if (c.id === id || c.tag === id) c.off = !on; }
  near(x, z, r) {
    const s = this.cell, out = this.big.filter(c => !c.off), seen = new Set();
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++)
      for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++) {
        const a = this.grid.get(i * 73856093 ^ j * 19349663); if (a) for (const c of a) if (!c.off && !seen.has(c)) { seen.add(c); out.push(c); }
      }
    return out;
  }
  // Highest walkable surface at or below y + step: {y, mat, col} or null. Terrain always catches.
  ground(x, y, z, step = 0.45, pad = 0.1) {
    const b = this.base(x, z);
    let best = b !== null && b !== undefined && (this.terrain || b <= y + step) ? { y: b, mat: this.baseMat(x, z), col: null } : null;
    for (const c of this.near(x, z, pad)) {
      if (!c.walk || !inside(c, x, z, pad)) continue;
      const t = topAt(c, x, z);
      if (t <= y + step && (!best || t > best.y)) best = { y: t, mat: c.mat, col: c };
    }
    return best;
  }
  height(x, z, y = 1e4) { return this.ground(x, y, z)?.y ?? 0; }
  ceiling(x, y, z) { let best = Infinity; for (const c of this.near(x, z, 0)) if (c.walk && c.type !== 'ramp' && inside(c, x, z) && c.y0 >= y && c.y0 < best) best = c.y0; return best; }
  // Push a vertical capsule out of walls. Mutates p; returns {normal, col} or null.
  push(p, r = 0.35, h = 1.8, step = 0.45) {
    let hit = null;
    for (let it = 0; it < 2; it++) for (const c of this.near(p[0], p[2], r)) {
      if (!c.walk || c.y0 >= p[1] + h) continue;
      if (c.type === 'ramp') { if (topAt(c, p[0], p[2]) <= p[1] + step + 0.2) continue; } else if (c.y1 <= p[1] + step) continue;
      let nx, nz, d;
      if (c.type === 'cyl') { const dx = p[0] - c.x, dz = p[2] - c.z, l = Math.hypot(dx, dz); d = c.r + r - l; if (d <= 0) continue; nx = l > 1e-6 ? dx / l : 1; nz = l > 1e-6 ? dz / l : 0; }
      else {
        const x = lx(c, p[0], p[2]), z = lz(c, p[0], p[2]), dx = x - clamp(x, -c.hx, c.hx), dz = z - clamp(z, -c.hz, c.hz), l = Math.hypot(dx, dz);
        let ax, az;
        if (l > 1e-6) { d = r - l; if (d <= 0) continue; ax = dx / l; az = dz / l; }
        else { const px = c.hx - Math.abs(x), pz = c.hz - Math.abs(z); if (px < pz) { ax = Math.sign(x) || 1; az = 0; d = px + r; } else { ax = 0; az = Math.sign(z) || 1; d = pz + r; } }
        nx = ax * c.cos + az * c.sin; nz = -ax * c.sin + az * c.cos;
      }
      p[0] += nx * d; p[2] += nz * d; hit = { normal: [nx, 0, nz], col: c };
    }
    return hit;
  }
  // Move a capsule sideways in steps short enough that thin walls still stop it.
  sweep(p, dx, dz, r = 0.35, h = 1.8, step = 0.45) {
    const n = Math.min(24, Math.max(1, Math.ceil(Math.hypot(dx, dz) / Math.max(0.08, r * 0.6)))); let hit = null;
    for (let i = 0; i < n; i++) { p[0] += dx / n; p[2] += dz / n; hit = this.push(p, r, h, step) || hit; }
    return hit;
  }
  // Keep a point inside the set's bounds.
  contain(p, r = 0) { const b = this.bounds; p[0] = clamp(p[0], b[0] + r, b[3] - r); p[2] = clamp(p[2], b[2] + r, b[5] - r); return p; }
  // dir normalised. kind 'hit' | 'cam' | 'walk'. -> {t, pos, normal, mat, col} | null
  raycast(o, dir, max = 200, kind = 'hit') {
    let best = null, bt = max;
    if (this.terrain) {
      const n = Math.min(64, Math.ceil(Math.min(max, 120) / 0.75)), span = Math.min(max, 120); let prev = 0;
      for (let i = 1; i <= n; i++) {
        const t = span * i / n, y = this.terrain(o[0] + dir[0] * t, o[2] + dir[2] * t);
        if (y !== null && o[1] + dir[1] * t < y) {
          let a = prev, b = t; for (let k = 0; k < 6; k++) { const m = (a + b) / 2, yy = this.terrain(o[0] + dir[0] * m, o[2] + dir[2] * m); if (yy !== null && o[1] + dir[1] * m < yy) b = m; else a = m; }
          bt = b; best = { t: b, normal: [0, 1, 0], mat: this.baseMat(o[0] + dir[0] * b, o[2] + dir[2] * b), col: null }; break;
        }
        prev = t;
      }
    } else if (this.floor !== null && dir[1] < -1e-6 && o[1] >= this.floor) {
      const t = (this.floor - o[1]) / dir[1]; if (t < bt) { bt = t; best = { t, normal: [0, 1, 0], mat: this.baseMat(o[0] + dir[0] * t, o[2] + dir[2] * t), col: null }; }
    }
    const list = max <= 24 ? this.near(o[0] + dir[0] * max / 2, o[2] + dir[2] * max / 2, max / 2) : this.cols;
    const hl = dir[0] ** 2 + dir[2] ** 2;
    for (const c of list) {
      if (c.off || !c[kind]) continue;
      const cx = c.x - o[0], cz = c.z - o[2], tc = hl > 1e-9 ? clamp((cx * dir[0] + cz * dir[2]) / hl, 0, bt) : 0;
      if (Math.hypot(cx - dir[0] * tc, cz - dir[2] * tc) > c.rad + 0.01) continue;
      const r = c.type === 'cyl' ? rayCyl(c, o, dir, bt) : rayBox(c, o, dir, bt);
      if (r && r.t < bt) { bt = r.t; best = { t: r.t, normal: r.n, mat: c.mat, col: c }; }
    }
    if (best) best.pos = [o[0] + dir[0] * bt, o[1] + dir[1] * bt, o[2] + dir[2] * bt];
    return best;
  }
  clear(a, b, kind = 'hit') { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d); return l < 1e-6 || !this.raycast(a, [d[0] / l, d[1] / l, d[2] / l], l, kind); }
  // A free standing spot near p.
  spot(p, r = 0.35) {
    const q = [p[0], p[1], p[2]]; const g = this.ground(q[0], q[1] + 1, q[2]); if (g) q[1] = g.y; this.push(q, r); this.contain(q, r); return q;
  }
  walkable(a, b, r = 0.35) {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(l / 0.4); let y = a[1];
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, g = this.ground(x, y, z, 0.5);
      if (!g || g.y < y - 1.5) return false; y = g.y;
      if (this.push([x, y, z], r * 0.9)) return false;
    }
    return true;
  }
  // Grid A*. Falls back to a straight line.
  path(a, b, r = 0.35) {
    r = Math.min(r, 0.6);
    const direct = () => [[b[0], b[1], b[2]]];
    if (this.walkable(a, b, r)) return direct();
    const far = Math.hypot(b[0] - a[0], b[2] - a[2]), s = far > 40 ? 1 : 0.5, key = (i, j) => i * 100003 + j;
    const gi = Math.round((b[0] - a[0]) / s), gj = Math.round((b[2] - a[2]) / s);
    const open = [{ i: 0, j: 0, y: a[1], g: 0, f: 0, p: null }], seen = new Map([[key(0, 0), 1]]);
    let bestN = open[0], n = 0;
    while (open.length && n++ < 3000) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (open[k].f < open[bi].f) bi = k;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (Math.abs(cur.i - gi) + Math.abs(cur.j - gj) <= 1) { bestN = cur; break; }
      for (const [di, dj] of DIRS) {
        const i = cur.i + di, j = cur.j + dj, k = key(i, j); if (seen.has(k)) continue; seen.set(k, 1);
        const x = a[0] + i * s, z = a[2] + j * s, g = this.ground(x, cur.y, z, 0.5 + (s - 0.5));
        if (!g || g.y < cur.y - 1.5 || this.push([x, g.y, z], r * 0.9)) continue;
        const cost = cur.g + (di && dj ? 1.414 : 1), h = Math.hypot(gi - i, gj - j);
        open.push({ i, j, y: g.y, g: cost, f: cost + h * 1.3, h, p: cur });
        if (h < (bestN.h ?? Infinity)) bestN = open[open.length - 1];
      }
    }
    const pts = []; for (let c = bestN; c && c.p; c = c.p) pts.push([a[0] + c.i * s, c.y, a[2] + c.j * s]);
    pts.reverse(); if (!pts.length) return direct();
    if (Math.abs(bestN.i - gi) + Math.abs(bestN.j - gj) <= 1) pts.push([b[0], b[1], b[2]]);
    const out = []; let from = a, k = 0;
    while (k < pts.length) { let m = Math.min(pts.length - 1, k + 16); while (m > k && !this.walkable(from, pts[m], r)) m--; out.push(pts[m]); from = pts[m]; k = m + 1; }
    return out;
  }
}

function rayBox(c, o, d, max) {
  const ox = lx(c, o[0], o[2]), oz = lz(c, o[0], o[2]), O = [ox, o[1], oz], D = [d[0] * c.cos - d[2] * c.sin, d[1], d[0] * c.sin + d[2] * c.cos];
  const lo = [-c.hx, c.y0, -c.hz], hi = [c.hx, c.y1, c.hz];
  let t0 = 0, t1 = max, ax = -1, sg = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(D[i]) < 1e-9) { if (O[i] < lo[i] || O[i] > hi[i]) return null; continue; }
    let a = (lo[i] - O[i]) / D[i], b = (hi[i] - O[i]) / D[i], s = -1;
    if (a > b) { [a, b] = [b, a]; s = 1; }
    if (a > t0) { t0 = a; ax = i; sg = s; } if (b < t1) t1 = b; if (t0 > t1) return null;
  }
  if (ax < 0) return null;
  if (c.type === 'ramp') {
    let prev = t0;
    for (let i = 0; i <= 12; i++) { const t = t0 + (t1 - t0) * i / 12; if (o[1] + d[1] * t <= c.y0 + (c.y1 - c.y0) * (oz + D[2] * t + c.hz) / (2 * c.hz)) return { t: i ? (prev + t) / 2 : t, n: [0, 1, 0] }; prev = t; }
    return null;
  }
  const n = [0, 0, 0]; n[ax] = sg;
  return { t: t0, n: [n[0] * c.cos + n[2] * c.sin, n[1], -n[0] * c.sin + n[2] * c.cos] };
}
function rayCyl(c, o, d, max) {
  const ox = o[0] - c.x, oz = o[2] - c.z, a = d[0] ** 2 + d[2] ** 2; let best = null;
  if (a > 1e-9) {
    const b = ox * d[0] + oz * d[2], disc = b * b - a * (ox * ox + oz * oz - c.r * c.r);
    if (disc >= 0) { const t = (-b - Math.sqrt(disc)) / a; if (t >= 0 && t < max) { const y = o[1] + d[1] * t; if (y >= c.y0 && y <= c.y1) best = { t, n: [(ox + d[0] * t) / c.r, 0, (oz + d[2] * t) / c.r] }; } }
  }
  if (!best && Math.abs(d[1]) > 1e-9) { const y = d[1] < 0 ? c.y1 : c.y0, t = (y - o[1]) / d[1]; if (t >= 0 && t < max && Math.hypot(ox + d[0] * t, oz + d[2] * t) <= c.r) best = { t, n: [0, d[1] < 0 ? 1 : -1, 0] }; }
  return best;
}
