// Collision, ground height and simple path finding for a set. Pure geometry.
import { clamp } from './util.js';

// Colliders: { box:[cx, cz, w, d], yaw, y0, y1 } or { cyl:[cx, cz, r], y0, y1 }.
// Flags: cam:false lets the camera through; soft blocks bodies but not shots, sight or the camera.
export function prep(c) {
  const o = { y0: -50, y1: 50, ...c };
  if (o.box) { const [x, z, w, d] = o.box; Object.assign(o, { x, z, hw: w / 2, hd: d / 2, c: Math.cos(o.yaw || 0), s: Math.sin(o.yaw || 0), r: Math.hypot(w, d) / 2 }); }
  else if (o.cyl) { const [x, z, r] = o.cyl; Object.assign(o, { x, z, r, round: true }); }
  return o;
}
// Signed distance in the plane from a point to a collider.
export function sdf(c, x, z) {
  const dx = x - c.x, dz = z - c.z;
  if (c.round) return Math.hypot(dx, dz) - c.r;
  const lx = Math.abs(dx * c.c - dz * c.s) - c.hw, lz = Math.abs(dx * c.s + dz * c.c) - c.hd;
  return lx > 0 || lz > 0 ? Math.hypot(Math.max(lx, 0), Math.max(lz, 0)) : Math.max(lx, lz);
}

export class World {
  constructor(def = {}) {
    this.def = def;
    this.bounds = def.bounds || [-30, -30, 30, 30];
    this.cols = (def.walls || []).map(prep);
    this.floors = (def.floors || []).map(f => ({ ...prep(f), h: f.h, h1: f.h1 ?? f.h }));
    this.base = def.floor === undefined ? 0 : def.floor;
    this.grid = null;
  }
  add(c) { const o = prep(c); this.cols.push(o); this.grid = null; return o; }
  remove(c) { const i = this.cols.indexOf(c); if (i >= 0) { this.cols.splice(i, 1); this.grid = null; } }
  // Height of the walkable surface under a point. Floors are boxes; `h1` makes a ramp rising toward local +z.
  ground(x, z, y = 1e9) {
    let h = this.def.terrain ? this.def.terrain(x, z) : (this.base ?? 0);
    for (const f of this.floors) {
      if (sdf(f, x, z) > 0) continue;
      let fh = f.h;
      if (f.h1 !== f.h) { const lz = (x - f.x) * f.s + (z - f.z) * f.c; fh = f.h + (f.h1 - f.h) * clamp(lz / (f.hd * 2) + 0.5, 0, 1); }
      if (fh > h && fh <= y + 0.6) h = fh;
    }
    return h;
  }
  blocked(x, z, r = 0.3, y = 0) {
    const b = this.bounds;
    if (x < b[0] + r || z < b[1] + r || x > b[2] - r || z > b[3] - r) return true;
    for (const c of this.cols) if (!c.off && y + 1.2 > c.y0 && y + 0.3 < c.y1 && sdf(c, x, z) < r) return true;
    return false;
  }
  // Push a body out of walls. Mutates p.
  collide(p, r = 0.3) {
    for (let it = 0; it < 2; it++) for (const c of this.cols) {
      if (c.off || p.y + 1.2 <= c.y0 || p.y + 0.3 >= c.y1) continue;
      const dx = p.x - c.x, dz = p.z - c.z;
      if (Math.abs(dx) > c.r + r || Math.abs(dz) > c.r + r) continue;
      if (c.round) { const d = Math.hypot(dx, dz), m = c.r + r; if (d < m) { const k = d > 1e-5 ? m / d : 0; if (k) { p.x = c.x + dx * k; p.z = c.z + dz * k; } else p.x += m; } continue; }
      let lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      const qx = clamp(lx, -c.hw, c.hw), qz = clamp(lz, -c.hd, c.hd), ex = lx - qx, ez = lz - qz, d = Math.hypot(ex, ez);
      if (d >= r) continue;
      if (d > 1e-5) { lx = qx + ex / d * r; lz = qz + ez / d * r; }
      else if (c.hw - Math.abs(lx) < c.hd - Math.abs(lz)) lx = Math.sign(lx || 1) * (c.hw + r); else lz = Math.sign(lz || 1) * (c.hd + r);
      p.x = c.x + lx * c.c + lz * c.s; p.z = c.z - lx * c.s + lz * c.c;
    }
    const b = this.bounds; p.x = clamp(p.x, b[0] + r, b[2] - r); p.z = clamp(p.z, b[1] + r, b[3] - r);
    return p;
  }
  // Fraction 0..1 of the segment a->b that is clear. `kind` is 'cam', 'shot' or 'walk'.
  cast(a, b, kind = 'shot', r = 0, cols = this.cols) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, len = Math.hypot(dx, dy, dz);
    let best = 1;
    for (const c of cols) {
      if (c.off || (kind === 'cam' && c.cam === false) || (kind !== 'walk' && c.soft)) continue;
      let t0 = 0, t1 = best;
      const slab = (o, d, lo, hi) => {
        if (Math.abs(d) < 1e-9) return o >= lo && o <= hi;
        let u = (lo - o) / d, v = (hi - o) / d; if (u > v) [u, v] = [v, u];
        if (u > t0) t0 = u; if (v < t1) t1 = v; return t0 <= t1;
      };
      if (!slab(a.y, dy, c.y0 - r, c.y1 + r)) continue;
      const ox = a.x - c.x, oz = a.z - c.z;
      if (c.round) {
        const A = dx * dx + dz * dz, R = c.r + r, C = ox * ox + oz * oz - R * R;
        if (A < 1e-9) { if (C > 0) continue; }
        else { const B = ox * dx + oz * dz, D = B * B - A * C; if (D < 0) continue; const q = Math.sqrt(D); t0 = Math.max(t0, (-B - q) / A); t1 = Math.min(t1, (-B + q) / A); if (t0 > t1) continue; }
      } else if (!slab(ox * c.c - oz * c.s, dx * c.c - dz * c.s, -c.hw - r, c.hw + r) || !slab(ox * c.s + oz * c.c, dx * c.s + dz * c.c, -c.hd - r, c.hd + r)) continue;
      if (t0 <= 0 && kind === 'cam') continue; // starting inside: ignore
      best = t0;
    }
    if (kind === 'cam' && this.def.room) {
      const [x0, y0, z0, x1, y1, z1] = this.def.room;
      for (const [o, d, lo, hi] of [[a.x, dx, x0, x1], [a.y, dy, y0, y1], [a.z, dz, z0, z1]]) {
        if (o < lo || o > hi) continue;
        if (d > 1e-9) best = Math.min(best, (hi - o) / d); else if (d < -1e-9) best = Math.min(best, (lo - o) / d);
      }
    }
    return len ? clamp(best, 0, 1) : 1;
  }
  sees(a, b) { return this.cast(a, b, 'shot') >= 1; }
  clearWalk(a, b, r = 0.28) {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.3);
    for (let i = 1; i <= n; i++) { const u = i / n; if (this.blocked(a.x + (b.x - a.x) * u, a.z + (b.z - a.z) * u, r, a.y || 0)) return false; }
    return true;
  }
  build() {
    const b = this.bounds, cell = Math.max(0.4, Math.max(b[2] - b[0], b[3] - b[1]) / 160);
    const w = Math.ceil((b[2] - b[0]) / cell), h = Math.ceil((b[3] - b[1]) / cell), m = new Uint8Array(w * h);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) { const x = b[0] + (i + 0.5) * cell, z = b[1] + (j + 0.5) * cell; m[j * w + i] = this.blocked(x, z, 0.3, this.ground(x, z)) ? 1 : 0; }
    return (this.grid = { cell, w, h, m });
  }
  // Waypoints from a to b, or a straight line when nothing is in the way.
  path(a, b) {
    if (!this.cols.length || this.clearWalk(a, b)) return [{ x: b.x, z: b.z }];
    const G = this.grid || this.build(), B = this.bounds, { cell, w, h, m } = G;
    const ci = p => clamp(Math.floor((p.x - B[0]) / cell), 0, w - 1) + clamp(Math.floor((p.z - B[1]) / cell), 0, h - 1) * w;
    const free = k => { if (!m[k]) return k; const x = k % w, y = (k / w) | 0; for (let r = 1; r < 12; r++) { let best = -1, bd = 1e9; for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) { const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h || m[Y * w + X]) continue; const d = i * i + j * j; if (d < bd) { bd = d; best = Y * w + X; } } if (best >= 0) return best; } return k; };
    const s = free(ci(a)), e = free(ci(b));
    const g = new Float32Array(w * h).fill(1e9), from = new Int32Array(w * h).fill(-1), heap = [[0, s]];
    const H = k => Math.hypot(k % w - e % w, ((k / w) | 0) - ((e / w) | 0));
    const push = n => { heap.push(n); let i = heap.length - 1; while (i) { const p = (i - 1) >> 1; if (heap[p][0] <= n[0]) break; heap[i] = heap[p]; i = p; } heap[i] = n; };
    const pop = () => { const top = heap[0], n = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= n[0]) break; heap[i] = heap[c]; i = c; } heap[i] = n; } return top; };
    g[s] = 0; let found = false, guard = 30000;
    while (heap.length && guard--) {
      const [, k] = pop(); if (k === e) { found = true; break; }
      const x = k % w, y = (k / w) | 0;
      for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
        if (!i && !j) continue; const X = x + i, Y = y + j; if (X < 0 || Y < 0 || X >= w || Y >= h) continue;
        const n = Y * w + X; if (m[n] || (i && j && (m[y * w + X] || m[Y * w + x]))) continue;
        const c = g[k] + (i && j ? 1.414 : 1); if (c < g[n]) { g[n] = c; from[n] = k; push([c + H(n), n]); }
      }
    }
    if (!found) return [{ x: b.x, z: b.z }];
    const pts = []; for (let k = e; k !== s && k >= 0; k = from[k]) pts.push({ x: B[0] + (k % w + 0.5) * cell, z: B[1] + (((k / w) | 0) + 0.5) * cell });
    pts.reverse(); pts[pts.length - 1] = { x: b.x, z: b.z };
    const out = []; let cur = { x: a.x, y: a.y, z: a.z }, i = 0;
    while (i < pts.length) { let j = pts.length - 1; while (j > i && !this.clearWalk(cur, pts[j], 0.25)) j--; out.push(pts[j]); cur = { ...pts[j], y: a.y }; i = j + 1; }
    return out.length ? out : [{ x: b.x, z: b.z }];
  }
}
