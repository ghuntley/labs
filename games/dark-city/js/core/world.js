// Collision for a set: oriented boxes, ramps and the buildings of a City.
import { slab } from './city.js';
import { clamp } from './util.js';

export function solid(x, y, z, w, h, d, o = {}) {
  return { x, z, y0: y, y1: y + h, hw: w / 2, hd: d / 2, yaw: o.yaw || 0, on: o.on ?? true, cam: o.cam ?? (h > 1.2 && Math.max(w, d) > 0.8),
    walk: o.walk ?? true, ramp: o.ramp || 0, see: o.see ?? false, r: Math.hypot(w, d) / 2, tag: o.tag || '' };
}
const toLocal = (s, x, z) => {
  const dx = x - s.x, dz = z - s.z;
  if (!s.yaw) return [dx, dz];
  const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
  return [dx * c - dz * n, dx * n + dz * c];
};
// Top of a solid at a local point. A ramp rises by `ramp` metres toward local +z.
const topAt = (s, lz) => (s.ramp ? s.y1 - s.ramp * (1 - clamp(lz / (2 * s.hd) + 0.5, 0, 1)) : s.y1);

export class World {
  constructor() { this.solids = []; this.city = null; this.ground = 0; this.bounds = null; this.nav = null; }

  add(s) { this.solids.push(s); this.nav = null; return s; }

  // Highest floor under (x, z) that a body at height y can stand on.
  floor(x, z, y = 1e6, step = 0.45) {
    let best = this.ground ?? -1e6, on = null;
    for (const s of this.solids) {
      if (!s.on || !s.walk || Math.abs(x - s.x) > s.r || Math.abs(z - s.z) > s.r) continue;
      const [lx, lz] = toLocal(s, x, z);
      if (Math.abs(lx) > s.hw || Math.abs(lz) > s.hd) continue;
      const t = topAt(s, lz);
      if (t > best && t <= y + step) { best = t; on = s; }
    }
    if (this.city) {
      const f = this.city.floorAt(x, z, y, step);
      if (f.on && f.y > best) { best = f.y; on = f.on; }
    }
    this.under = on;
    return best;
  }

  // Pushes p out of walls. Returns whether anything was touched.
  collide(p, r = 0.3, h = 1.7, step = 0.45) {
    let hit = false;
    for (let it = 0; it < 2; it++) {
      let any = false;
      for (const s of this.solids) {
        if (!s.on || p[1] + h <= s.y0 || p[1] >= s.y1 - step) continue;
        if (Math.abs(p[0] - s.x) > s.r + r || Math.abs(p[2] - s.z) > s.r + r) continue;
        let [lx, lz] = toLocal(s, p[0], p[2]);
        if (s.ramp && p[1] >= topAt(s, lz) - step) continue;
        const cx = clamp(lx, -s.hw, s.hw), cz = clamp(lz, -s.hd, s.hd);
        let nx = lx - cx, nz = lz - cz; const d = Math.hypot(nx, nz);
        if (d >= r) continue;
        if (d > 1e-6) { lx = cx + nx / d * r; lz = cz + nz / d * r; }
        else {
          const ox = s.hw - Math.abs(lx), oz = s.hd - Math.abs(lz);
          if (ox < oz) lx = Math.sign(lx || 1) * (s.hw + r); else lz = Math.sign(lz || 1) * (s.hd + r);
        }
        const c = Math.cos(s.yaw), n = Math.sin(s.yaw);
        p[0] = s.x + lx * c + lz * n; p[2] = s.z - lx * n + lz * c;
        any = hit = true;
      }
      if (this.city && this.city.collide(p, r, h, step)) any = hit = true;
      if (!any) break;
    }
    const b = this.bounds;
    if (b) { p[0] = clamp(p[0], b[0] + r, b[2] - r); p[2] = clamp(p[2], b[1] + r, b[3] - r); }
    return hit;
  }

  // Distance to the first obstacle along a ray.
  ray(o, d, max = 100, mode = 'cam') {
    let best = max;
    for (const s of this.solids) {
      if (!s.on || (mode === 'cam' ? !s.cam : s.see)) continue;
      let ox = o[0] - s.x, oz = o[2] - s.z, dx = d[0], dz = d[2];
      if (s.yaw) { const c = Math.cos(s.yaw), n = Math.sin(s.yaw); [ox, oz] = [ox * c - oz * n, ox * n + oz * c]; [dx, dz] = [dx * c - dz * n, dx * n + dz * c]; }
      const t = slab([ox, o[1], oz], [dx, d[1], dz], [-s.hw, s.y0, -s.hd], [s.hw, s.y1, s.hd]);
      if (t > 0 && t < best) best = t;
    }
    if (this.city) { const h = this.city.ray(o, d, best); if (h && h.t > 0) best = h.t; }
    return best;
  }
  clear(a, b, mode = 'see') {
    const dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], L = Math.hypot(dx, dy, dz);
    if (L < 1e-4) return true;
    return this.ray(a, [dx / L, dy / L, dz / L], L, mode) >= L - 0.05;
  }

  // ---- paths on a grid, for walking characters and the autopilot
  blocked(x, y, z, r = 0.28) {
    const p = [x, y, z];
    return this.collide(p, r, 1.6, 0.45) || Math.abs(p[0] - x) > 1e-3 || Math.abs(p[2] - z) > 1e-3;
  }
  path(a, b, { cell = 0, limit = 9000 } = {}) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]);
    if (this.walkable(a, b)) return [b.slice()];
    cell ||= L > 60 ? 1.5 : L > 25 ? 0.8 : 0.35;
    const key = (i, j) => i * 100003 + j;
    const gi = Math.round((b[0] - a[0]) / cell), gj = Math.round((b[2] - a[2]) / cell);
    const open = [{ i: 0, j: 0, y: a[1], g: 0, f: 0, p: null }], seen = new Map([[0, open[0]]]);
    let best = open[0], bestH = 1e9, n = 0;
    const H = (i, j) => Math.hypot(i - gi, j - gj);
    while (open.length && n++ < limit) {
      // binary heap pop
      const c = open[0], last = open.pop();
      if (open.length) { open[0] = last; down(open); }
      if (c.done) continue; c.done = true;
      const h = H(c.i, c.j);
      if (h < bestH) { bestH = h; best = c; }
      if (h <= 1.5) break;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue;
        const i = c.i + di, j = c.j + dj, k = key(i, j);
        const g = c.g + (di && dj ? 1.414 : 1);
        const old = seen.get(k);
        if (old && (old.wall || old.g <= g)) continue;
        const x = a[0] + i * cell, z = a[2] + j * cell;
        const y = this.floor(x, z, c.y, 0.5);
        if (y < c.y - 1.2 || this.blocked(x, y, z, 0.26)) { if (!old) seen.set(k, { wall: true }); continue; }
        const nd = { i, j, y, g, f: g + H(i, j) * 1.05, p: c };
        seen.set(k, nd); open.push(nd); up(open);
      }
    }
    const pts = [];
    for (let c = best; c && c.p; c = c.p) pts.push([a[0] + c.i * cell, c.y, a[2] + c.j * cell]);
    pts.reverse();
    if (bestH <= 3) pts.push(b.slice());
    // straighten
    const out = []; let from = a, i = 0;
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 24);
      while (j > i && !this.walkable(from, pts[j])) j--;
      out.push(pts[j]); from = pts[j]; i = j + 1;
    }
    return out.length ? out : [b.slice()];
  }
  walkable(a, b) {
    const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.ceil(L / 0.3);
    let y = a[1];
    for (let i = 1; i < n; i++) {
      const x = a[0] + (b[0] - a[0]) * i / n, z = a[2] + (b[2] - a[2]) * i / n;
      const f = this.floor(x, z, y, 0.5);
      if (f < y - 1.2 || this.blocked(x, f, z, 0.24)) return false;
      y = f;
    }
    return Math.abs(y - b[1]) < 1.5 || b[1] > y;
  }
}
function up(h) { let i = h.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (h[p].f <= h[i].f) break; [h[p], h[i]] = [h[i], h[p]]; i = p; } }
function down(h) {
  let i = 0;
  for (;;) {
    const l = 2 * i + 1, r = l + 1; let m = i;
    if (l < h.length && h[l].f < h[m].f) m = l;
    if (r < h.length && h[r].f < h[m].f) m = r;
    if (m === i) return; [h[m], h[i]] = [h[i], h[m]]; i = m;
  }
}
