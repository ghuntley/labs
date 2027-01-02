// Static collision world: oriented boxes, vertical cylinders and ramps.
// Collider forms accepted from set definitions:
//   { box: [cx, cy, cz, sx, sy, sz], yaw }      centre and full size
//   { min: [x,y,z], max: [x,y,z] }              axis-aligned
//   { cyl: [x, y0, z, r, h] }                   base centre, radius, height
//   { ramp: [cx, y0, cz, sx, rise, sz], yaw }   rises from y0 at local -Z to y0+rise at local +Z
// Optional: mat (surface), tag, id, off (disabled), cam:false (camera passes), shot:false (bullets pass),
//           walk:false (actors pass), clip:true (invisible wall: blocks actors only).
import { clamp } from './util.js';

export function makeCollider(c) {
  let o;
  if (c.box) { const [x, y, z, sx, sy, sz] = c.box; o = { type: 'box', x, z, y0: y - sy / 2, y1: y + sy / 2, hx: sx / 2, hz: sz / 2 }; }
  else if (c.min) { const a = c.min, b = c.max; o = { type: 'box', x: (a[0] + b[0]) / 2, z: (a[2] + b[2]) / 2, y0: a[1], y1: b[1], hx: (b[0] - a[0]) / 2, hz: (b[2] - a[2]) / 2 }; }
  else if (c.cyl) { const [x, y, z, r, h] = c.cyl; o = { type: 'cyl', x, z, y0: y, y1: y + h, r, hx: r, hz: r }; }
  else if (c.ramp) { const [x, y, z, sx, rise, sz] = c.ramp; o = { type: 'ramp', x, z, y0: y, y1: y + rise, hx: sx / 2, hz: sz / 2 }; }
  else throw new Error('bad collider ' + JSON.stringify(c));
  o.yaw = c.yaw || 0; o.cos = Math.cos(o.yaw); o.sin = Math.sin(o.yaw);
  o.mat = c.mat || 'concrete'; o.tag = c.tag || ''; o.id = c.id || ''; o.off = !!c.off;
  o.cam = c.clip ? false : c.cam !== false; o.shot = c.clip ? false : c.shot !== false; o.walk = c.walk !== false;
  o.rad = o.type === 'cyl' ? o.r : Math.hypot(o.hx, o.hz);
  o.src = c;
  return o;
}
// world -> local (inverse of rotation about Y)
const lx = (c, x, z) => (x - c.x) * c.cos - (z - c.z) * c.sin;
const lz = (c, x, z) => (x - c.x) * c.sin + (z - c.z) * c.cos;
const topAt = (c, x, z) => (c.type === 'ramp' ? c.y0 + (c.y1 - c.y0) * clamp((lz(c, x, z) + c.hz) / (2 * c.hz), 0, 1) : c.y1);
function inside(c, x, z, pad = 0) {
  if (c.type === 'cyl') return Math.hypot(x - c.x, z - c.z) <= c.r + pad;
  return Math.abs(lx(c, x, z)) <= c.hx + pad && Math.abs(lz(c, x, z)) <= c.hz + pad;
}

export class World {
  constructor(def = {}) {
    this.def = def;
    this.bounds = def.bounds || [-50, -20, -50, 50, 50, 50];
    this.floor = def.floor === undefined ? 0 : def.floor; // infinite ground height, or null
    this.floorMat = def.floorMat || 'concrete';
    this.killY = def.killY ?? this.bounds[1] - 10;
    this.cols = (def.colliders || []).map(makeCollider);
    this.cell = 8; this.reindex();
  }
  reindex() {
    this.grid = new Map(); this.big = [];
    for (const c of this.cols) this.index(c);
  }
  index(c) {
    const s = this.cell;
    if (c.rad > 40) { this.big.push(c); return; }
    for (let i = Math.floor((c.x - c.rad) / s); i <= Math.floor((c.x + c.rad) / s); i++)
      for (let j = Math.floor((c.z - c.rad) / s); j <= Math.floor((c.z + c.rad) / s); j++) {
        const k = i * 73856093 ^ j * 19349663; let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(c);
      }
  }
  add(def) { const c = makeCollider(def); this.cols.push(c); this.index(c); return c; }
  remove(c) { c.off = true; this.cols = this.cols.filter(o => o !== c); this.reindex(); }
  enable(id, on) { for (const c of this.cols) if (c.id === id || c.tag === id) c.off = !on; }
  near(x, z, r) {
    const s = this.cell, out = this.big.slice(), seen = new Set();
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i++)
      for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j++) {
        const a = this.grid.get(i * 73856093 ^ j * 19349663); if (!a) continue;
        for (const c of a) if (!c.off && !seen.has(c)) { seen.add(c); out.push(c); }
      }
    return out.filter(c => !c.off);
  }
  // Highest walkable surface at or below y + step. Returns {y, mat, col} or null.
  ground(x, y, z, step = 0.4, pad = 0.12) {
    let best = this.floor !== null && this.floor <= y + step ? { y: this.floor, mat: this.floorMat, col: null } : null;
    for (const c of this.near(x, z, pad)) {
      if (!c.walk || !inside(c, x, z, pad)) continue;
      const t = topAt(c, x, z);
      if (t <= y + step && (!best || t > best.y)) best = { y: t, mat: c.mat, col: c };
    }
    return best;
  }
  ceiling(x, y, z) {
    let best = Infinity;
    for (const c of this.near(x, z, 0)) if (c.walk && c.type !== 'ramp' && inside(c, x, z) && c.y0 >= y && c.y0 < best) best = c.y0;
    return best;
  }
  // Push a vertical capsule (feet at p) out of walls. Mutates p. Returns the last wall normal or null.
  collide(p, r = 0.3, h = 1.8, step = 0.4) {
    let hit = null;
    for (let it = 0; it < 2; it++) for (const c of this.near(p[0], p[2], r)) {
      if (!c.walk || c.y0 >= p[1] + h) continue;
      if (c.type === 'ramp') { if (topAt(c, p[0], p[2]) <= p[1] + step + 0.2) continue; }
      else if (c.y1 <= p[1] + step) continue;
      let nx, nz, d;
      if (c.type === 'cyl') {
        const dx = p[0] - c.x, dz = p[2] - c.z, l = Math.hypot(dx, dz); d = c.r + r - l; if (d <= 0) continue;
        nx = l > 1e-6 ? dx / l : 1; nz = l > 1e-6 ? dz / l : 0;
      } else {
        const x = lx(c, p[0], p[2]), z = lz(c, p[0], p[2]);
        const qx = clamp(x, -c.hx, c.hx), qz = clamp(z, -c.hz, c.hz), dx = x - qx, dz = z - qz, l = Math.hypot(dx, dz);
        let ax, az;
        if (l > 1e-6) { d = r - l; if (d <= 0) continue; ax = dx / l; az = dz / l; }
        else { const px = c.hx - Math.abs(x), pz = c.hz - Math.abs(z); if (px < pz) { ax = Math.sign(x) || 1; az = 0; d = px + r; } else { ax = 0; az = Math.sign(z) || 1; d = pz + r; } }
        nx = ax * c.cos + az * c.sin; nz = -ax * c.sin + az * c.cos;
      }
      p[0] += nx * d; p[2] += nz * d; hit = { normal: [nx, 0, nz], col: c };
    }
    return hit;
  }
  // Ray cast. dir must be normalised. kind: 'shot' | 'cam' | 'walk'. Returns {t, pos, normal, mat, col} or null.
  raycast(o, dir, max = 200, kind = 'shot') {
    let best = null, bt = max;
    if (this.floor !== null && dir[1] < -1e-6 && o[1] >= this.floor) {
      const t = (this.floor - o[1]) / dir[1]; if (t < bt) { bt = t; best = { t, normal: [0, 1, 0], mat: this.floorMat, col: null }; }
    }
    let list;
    if (max <= 24) list = this.near(o[0] + dir[0] * max / 2, o[2] + dir[2] * max / 2, max / 2);
    else list = this.cols;
    for (const c of list) {
      if (c.off || !c[kind]) continue;
      // quick reject
      const cx = c.x - o[0], cz = c.z - o[2], along = cx * dir[0] + cz * dir[2], hl = dir[0] ** 2 + dir[2] ** 2;
      const tc = hl > 1e-9 ? clamp(along / hl, 0, bt) : 0;
      if (Math.hypot(cx - dir[0] * tc, cz - dir[2] * tc) > c.rad + 0.01) continue;
      const r = c.type === 'cyl' ? rayCyl(c, o, dir, bt) : rayBox(c, o, dir, bt);
      if (r && r.t < bt) { bt = r.t; best = { t: r.t, normal: r.n, mat: c.mat, col: c }; }
    }
    if (best) best.pos = [o[0] + dir[0] * bt, o[1] + dir[1] * bt, o[2] + dir[2] * bt];
    return best;
  }
  clear(a, b, kind = 'shot') {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
    return l < 1e-6 || !this.raycast(a, [d[0] / l, d[1] / l, d[2] / l], l, kind);
  }
  // Simple A* over a grid on the walkable surface. Returns waypoints or a direct path.
  path(a, b, r = 0.3) {
    const direct = () => [[b[0], b[1], b[2]]];
    if (this.walkable(a, b, r)) return direct();
    const s = 0.5, key = (i, j) => i * 100003 + j, max = 2500;
    const gi = Math.round((b[0] - a[0]) / s), gj = Math.round((b[2] - a[2]) / s);
    const open = [{ i: 0, j: 0, y: a[1], g: 0, f: 0, p: null }], seen = new Map([[key(0, 0), open[0]]]);
    let bestN = open[0], n = 0;
    while (open.length && n++ < max) {
      let bi = 0; for (let k = 1; k < open.length; k++) if (open[k].f < open[bi].f) bi = k;
      const cur = open[bi]; open[bi] = open[open.length - 1]; open.pop();
      if (Math.abs(cur.i - gi) + Math.abs(cur.j - gj) <= 1) { bestN = cur; break; }
      for (const [di, dj] of DIRS) {
        const i = cur.i + di, j = cur.j + dj, k = key(i, j); if (seen.has(k)) continue;
        const x = a[0] + i * s, z = a[2] + j * s, gnd = this.ground(x, cur.y, z, 0.45);
        if (!gnd || gnd.y < cur.y - 1.2) { seen.set(k, null); continue; }
        const q = [x, gnd.y, z]; if (this.collide(q, r * 0.9)) { seen.set(k, null); continue; }
        const g = cur.g + (di && dj ? 1.414 : 1), h = Math.hypot(gi - i, gj - j);
        const node = { i, j, y: gnd.y, g, f: g + h * 1.2, h, p: cur }; seen.set(k, node); open.push(node);
        if (h < (bestN.h ?? Infinity)) bestN = node;
      }
    }
    const pts = []; for (let c = bestN; c && c.p; c = c.p) pts.push([a[0] + c.i * s, c.y, a[2] + c.j * s]);
    pts.reverse(); if (!pts.length) return direct();
    if (Math.abs(bestN.i - gi) + Math.abs(bestN.j - gj) <= 1) pts.push([b[0], b[1], b[2]]);
    // string pulling
    const out = []; let from = a, k = 0;
    while (k < pts.length) { let m = Math.min(pts.length - 1, k + 16); while (m > k && !this.walkable(from, pts[m], r)) m--; out.push(pts[m]); from = pts[m]; k = m + 1; }
    return out;
  }
  walkable(a, b, r = 0.3) {
    const l = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(l / 0.4); let y = a[1];
    for (let i = 1; i <= n; i++) {
      const t = i / n, x = a[0] + (b[0] - a[0]) * t, z = a[2] + (b[2] - a[2]) * t, g = this.ground(x, y, z, 0.45);
      if (!g) return false; y = g.y;
      if (this.collide([x, y, z], r * 0.9)) return false;
    }
    return true;
  }
}
const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]];

function rayBox(c, o, d, max) {
  const ox = lx(c, o[0], o[2]), oz = lz(c, o[0], o[2]), dx = d[0] * c.cos - d[2] * c.sin, dz = d[0] * c.sin + d[2] * c.cos;
  const O = [ox, o[1], oz], D = [dx, d[1], dz], lo = [-c.hx, c.y0, -c.hz], hi = [c.hx, c.y1, c.hz];
  let t0 = 0, t1 = max, ax = -1, sg = 0;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(D[i]) < 1e-9) { if (O[i] < lo[i] || O[i] > hi[i]) return null; continue; }
    let a = (lo[i] - O[i]) / D[i], b = (hi[i] - O[i]) / D[i], s = -1;
    if (a > b) { [a, b] = [b, a]; s = 1; }
    if (a > t0) { t0 = a; ax = i; sg = s; } if (b < t1) t1 = b; if (t0 > t1) return null;
  }
  if (ax < 0) return null; // started inside
  if (c.type === 'ramp') {
    // march the sloped top
    const n = 12; let prev = t0;
    for (let i = 0; i <= n; i++) {
      const t = t0 + (t1 - t0) * i / n, y = o[1] + d[1] * t, z = oz + dz * t, top = c.y0 + (c.y1 - c.y0) * (z + c.hz) / (2 * c.hz);
      if (y <= top + 1e-4) { const tt = i ? (prev + t) / 2 : t; return { t: tt, n: [0, 1, 0] }; }
      prev = t;
    }
    return null;
  }
  const n = [0, 0, 0]; n[ax] = sg;
  return { t: t0, n: [n[0] * c.cos + n[2] * c.sin, n[1], -n[0] * c.sin + n[2] * c.cos] };
}
function rayCyl(c, o, d, max) {
  const ox = o[0] - c.x, oz = o[2] - c.z, a = d[0] ** 2 + d[2] ** 2;
  let best = null;
  if (a > 1e-9) {
    const b = ox * d[0] + oz * d[2], cc = ox * ox + oz * oz - c.r * c.r, disc = b * b - a * cc;
    if (disc >= 0) { const t = (-b - Math.sqrt(disc)) / a; if (t >= 0 && t < max) { const y = o[1] + d[1] * t; if (y >= c.y0 && y <= c.y1) best = { t, n: [(ox + d[0] * t) / c.r, 0, (oz + d[2] * t) / c.r] }; } }
  }
  if (!best && Math.abs(d[1]) > 1e-9) {
    const y = d[1] < 0 ? c.y1 : c.y0, t = (y - o[1]) / d[1];
    if (t >= 0 && t < max && Math.hypot(ox + d[0] * t, oz + d[2] * t) <= c.r) best = { t, n: [0, d[1] < 0 ? 1 : -1, 0] };
  }
  return best;
}
