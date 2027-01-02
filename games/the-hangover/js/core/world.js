// Collision, ground height, sight lines and walking routes for one place.
import { TUNE } from './tuning.js';
import { clamp } from './math.js';

// A solid is one of:
//   { box: [cx, cy, cz, sx, sy, sz], turn }   centre and full size, optionally turned about Y
//   { post: [x, y0, z, r, h] }                upright cylinder
//   { ramp: [cx, y0, cz, sx, rise, sz], turn } rises toward local +Z
// Flags: ground (footstep kind), ghost (blocks bodies only), soft (blocks sight only), tag.
function solid(d) {
  const s = { ground: d.ground || 'hard', ghost: !!d.ghost, soft: !!d.soft, tag: d.tag || '', src: d };
  if (d.post) {
    const [x, y, z, r, h] = d.post;
    Object.assign(s, { kind: 'post', x, z, r, hx: r, hz: r, y0: y, y1: y + h, c: 1, s: 0, ext: r });
  } else {
    const b = d.box || d.ramp, t = d.turn || 0;
    const [x, y, z, sx, sy, sz] = b;
    Object.assign(s, { kind: d.ramp ? 'ramp' : 'box', x, z, hx: sx / 2, hz: sz / 2, c: Math.cos(t), s: Math.sin(t), ext: Math.hypot(sx, sz) / 2 });
    s.y0 = d.ramp ? y : y - sy / 2; s.y1 = d.ramp ? y + sy : y + sy / 2;
  }
  return s;
}
const lx = (s, x, z) => (x - s.x) * s.c - (z - s.z) * s.s;
const lz = (s, x, z) => (x - s.x) * s.s + (z - s.z) * s.c;
const topAt = (s, x, z) => (s.kind === 'ramp' ? s.y0 + (s.y1 - s.y0) * clamp(lz(s, x, z) / (2 * s.hz) + 0.5) : s.y1);

export class World {
  constructor(def = {}) {
    this.floor = def.floor === undefined ? 0 : def.floor;
    this.floorGround = def.ground || 'hard';
    this.bounds = def.bounds || [-50, -5, -50, 50, 30, 50];
    this.heightAt = def.heightAt || null;
    this.solids = [];
    for (const d of def.solids || []) this.add(d);
    this.version = 0;
  }
  add(d) { const s = solid(d); this.solids.push(s); this.version++; return s; }
  remove(s) { const i = this.solids.indexOf(s); if (i >= 0) { this.solids.splice(i, 1); this.version++; } }

  inside(s, x, z, pad = 0) {
    if (Math.abs(x - s.x) > s.ext + pad || Math.abs(z - s.z) > s.ext + pad) return false;
    if (s.kind === 'post') return Math.hypot(x - s.x, z - s.z) <= s.r + pad;
    return Math.abs(lx(s, x, z)) <= s.hx + pad && Math.abs(lz(s, x, z)) <= s.hz + pad;
  }
  // Highest walkable surface at or below y + step.
  ground(x, y, z, step = TUNE.stepUpM) {
    let best = this.heightAt ? this.heightAt(x, z) : this.floor, kind = this.floorGround;
    if (best === null || best === undefined) best = -Infinity;
    for (const s of this.solids) {
      if (s.soft || s.ghost || !this.inside(s, x, z)) continue;
      const t = topAt(s, x, z);
      if (t <= y + step && t > best) { best = t; kind = s.ground; }
    }
    return best === -Infinity ? null : { y: best, kind };
  }
  // Push a standing body out of solids. Mutates p and returns whether it touched anything.
  push(p, r = TUNE.bodyRadiusM, h = 1.7) {
    let hit = false;
    for (let pass = 0; pass < 2; pass++) for (const s of this.solids) {
      if (s.soft || s.y0 > p[1] + h) continue;
      if (Math.abs(p[0] - s.x) > s.ext + r || Math.abs(p[2] - s.z) > s.ext + r) continue;
      if (topAt(s, p[0], p[2]) <= p[1] + TUNE.stepUpM) continue;
      if (s.kind === 'post') {
        const dx = p[0] - s.x, dz = p[2] - s.z, d = Math.hypot(dx, dz), m = s.r + r;
        if (d < m) { const k = d > 1e-6 ? (m - d) / d : 0; p[0] += d > 1e-6 ? dx * k : m; p[2] += dz * k; hit = true; }
        continue;
      }
      const x = lx(s, p[0], p[2]), z = lz(s, p[0], p[2]);
      const qx = clamp(x, -s.hx, s.hx), qz = clamp(z, -s.hz, s.hz);
      let nx = x - qx, nz = z - qz; const d = Math.hypot(nx, nz);
      if (d >= r) continue;
      if (d > 1e-6) { nx *= (r - d) / d; nz *= (r - d) / d; }
      else {
        const ox = s.hx - Math.abs(x), oz = s.hz - Math.abs(z);
        if (ox < oz) { nx = Math.sign(x || 1) * (ox + r); nz = 0; } else { nz = Math.sign(z || 1) * (oz + r); nx = 0; }
      }
      p[0] += nx * s.c + nz * s.s; p[2] += -nx * s.s + nz * s.c; hit = true;
    }
    const b = this.bounds;
    const cx = clamp(p[0], b[0] + r, b[3] - r), cz = clamp(p[2], b[2] + r, b[5] - r);
    if (cx !== p[0] || cz !== p[2]) { p[0] = cx; p[2] = cz; hit = true; }
    return hit;
  }
  blocked(x, y, z, r = TUNE.bodyRadiusM) {
    const b = this.bounds;
    if (x < b[0] + r || x > b[3] - r || z < b[2] + r || z > b[5] - r) return true;
    for (const s of this.solids) {
      if (s.soft || s.y0 > y + 1.6 || !this.inside(s, x, z, r)) continue;
      if (topAt(s, x, z) <= y + TUNE.stepUpM) continue;
      if (s.kind !== 'post') { const dx = Math.max(0, Math.abs(lx(s, x, z)) - s.hx), dz = Math.max(0, Math.abs(lz(s, x, z)) - s.hz); if (dx * dx + dz * dz >= r * r) continue; }
      return true;
    }
    return false;
  }
  // Distance along a ray to the first solid that blocks sight, or null.
  ray(o, d, max) {
    let best = max, found = null;
    for (const s of this.solids) {
      if (s.ghost || s.noCam) continue;
      let t0 = 0, t1 = best;
      const slab = (oo, dd, lo, hi) => {
        if (Math.abs(dd) < 1e-9) return oo >= lo && oo <= hi;
        let a = (lo - oo) / dd, b = (hi - oo) / dd; if (a > b) [a, b] = [b, a];
        if (a > t0) t0 = a; if (b < t1) t1 = b; return t0 <= t1;
      };
      if (!slab(o[1], d[1], s.y0, s.y1)) continue;
      if (s.kind === 'post') {
        const ox = o[0] - s.x, oz = o[2] - s.z, A = d[0] * d[0] + d[2] * d[2], B = ox * d[0] + oz * d[2], C = ox * ox + oz * oz - s.r * s.r;
        if (A < 1e-9) { if (C > 0) continue; }
        else { const D = B * B - A * C; if (D < 0) continue; const q = Math.sqrt(D); t0 = Math.max(t0, (-B - q) / A); t1 = Math.min(t1, (-B + q) / A); if (t0 > t1) continue; }
      } else {
        const ox = lx(s, o[0], o[2]), oz = lz(s, o[0], o[2]);
        const dx = d[0] * s.c - d[2] * s.s, dz = d[0] * s.s + d[2] * s.c;
        if (!slab(ox, dx, -s.hx, s.hx) || !slab(oz, dz, -s.hz, s.hz)) continue;
      }
      if (t0 > 1e-4 && t0 < best) { best = t0; found = s; }
    }
    return found ? { t: best, solid: found } : null;
  }
  sees(a, b) {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d);
    return l < 1e-6 || !this.ray(a, [d[0] / l, d[1] / l, d[2] / l], l);
  }
  clearWalk(a, b, r) {
    const n = Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.25);
    for (let i = 1; i <= n; i++) { const t = i / n; if (this.blocked(mixN(a[0], b[0], t), mixN(a[1], b[1], t), mixN(a[2], b[2], t), r)) return false; }
    return true;
  }
  // Nearest free standing spot to p.
  free(p, r = TUNE.bodyRadiusM) {
    if (!this.blocked(p[0], p[1], p[2], r)) return [...p];
    for (let k = 0.3; k < 6; k += 0.3) for (let i = 0; i < 12; i++) {
      const a = i / 12 * Math.PI * 2, x = p[0] + Math.sin(a) * k, z = p[2] + Math.cos(a) * k;
      if (!this.blocked(x, p[1], z, r)) return [x, p[1], z];
    }
    return [...p];
  }
  // Walking route from a to b as a list of points ending at b (or as near as reachable).
  route(a, b, r = TUNE.bodyRadiusM) {
    const rr = r * 0.85;
    if (this.clearWalk(a, b, rr)) return [[b[0], b[1], b[2]]];
    const span = Math.max(Math.abs(a[0] - b[0]), Math.abs(a[2] - b[2]));
    const cell = Math.max(0.35, (span + 24) / 110), pad = 12;
    const x0 = Math.max(this.bounds[0], Math.min(a[0], b[0]) - pad), z0 = Math.max(this.bounds[2], Math.min(a[2], b[2]) - pad);
    const W = Math.ceil((Math.min(this.bounds[3], Math.max(a[0], b[0]) + pad) - x0) / cell) + 1, H = Math.ceil((Math.min(this.bounds[5], Math.max(a[2], b[2]) + pad) - z0) / cell) + 1;
    const ci = v => clamp(Math.round((v - x0) / cell), 0, W - 1), cj = v => clamp(Math.round((v - z0) / cell), 0, H - 1);
    const start = cj(a[2]) * W + ci(a[0]), goal = cj(b[2]) * W + ci(b[0]);
    const y = a[1], cost = new Float32Array(W * H).fill(Infinity), from = new Int32Array(W * H).fill(-1), wall = new Int8Array(W * H);
    const isWall = k => { if (k === goal || k === start) return false; if (!wall[k]) wall[k] = this.blocked(x0 + (k % W) * cell, y, z0 + ((k / W) | 0) * cell, rr) ? 2 : 1; return wall[k] === 2; };
    const gi = goal % W, gj = (goal / W) | 0, h = k => Math.hypot((k % W) - gi, ((k / W) | 0) - gj);
    const heap = [[h(start), start]]; cost[start] = 0; let near = start, nearH = h(start), n = 0;
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { let i = 0; for (;;) { let c = 2 * i + 1; if (c >= heap.length) break; if (c + 1 < heap.length && heap[c + 1][0] < heap[c][0]) c++; if (heap[c][0] >= last[0]) break; heap[i] = heap[c]; i = c; } heap[i] = last; } return top; };
    const put = e => { let i = heap.push(e) - 1; while (i > 0) { const p = (i - 1) >> 1; if (heap[p][0] <= e[0]) break; heap[i] = heap[p]; i = p; } heap[i] = e; };
    while (heap.length && n++ < 9000) {
      const [, k] = pop(); if (k === goal) { near = k; break; }
      const hk = h(k); if (hk < nearH) { nearH = hk; near = k; }
      const i = k % W, j = (k / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ii = i + di, jj = j + dj; if (ii < 0 || jj < 0 || ii >= W || jj >= H) continue;
        const q = jj * W + ii; if (isWall(q)) continue;
        if (di && dj && (isWall(j * W + ii) || isWall(jj * W + i))) continue;
        const c = cost[k] + (di && dj ? 1.414 : 1);
        if (c < cost[q]) { cost[q] = c; from[q] = k; put([c + h(q), q]); }
      }
    }
    const pts = [];
    for (let k = near; k !== start && k >= 0; k = from[k]) pts.push([x0 + (k % W) * cell, y, z0 + ((k / W) | 0) * cell]);
    pts.reverse();
    if (near === goal) { pts.pop(); pts.push([b[0], b[1], b[2]]); }
    const out = []; let cur = a, i = 0;
    while (i < pts.length) { let j = Math.min(pts.length - 1, i + 30); while (j > i && !this.clearWalk(cur, pts[j], rr * 0.9)) j--; out.push(pts[j]); cur = pts[j]; i = j + 1; }
    return out.length ? out : [[b[0], b[1], b[2]]];
  }
}
const mixN = (a, b, t) => a + (b - a) * t;
