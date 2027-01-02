// Collision, ground height and path finding over a set's layout.
import { T } from './tuning.js';

export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const dampAngle = (a, b, k, dt) => a + wrap(b - a) * (1 - Math.exp(-k * dt));
export const dist2 = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export function mulberry(seed) { let s = seed >>> 0; return () => { s = (s + 0x6D2B79F5) >>> 0; let t = Math.imul(s ^ (s >>> 15), s | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

function b64i16(s) {
  const bin = atob(s), out = new Float32Array(bin.length / 2);
  for (let i = 0; i < out.length; i++) { let v = bin.charCodeAt(i * 2) | (bin.charCodeAt(i * 2 + 1) << 8); if (v > 32767) v -= 65536; out[i] = v / 100; }
  return out;
}

const mkCol = c => c[0] === 0 ? { box: true, x: c[1], z: c[2], hx: c[3], hz: c[4], c: Math.cos(c[5]), s: Math.sin(c[5]), h: c[6], r: Math.hypot(c[3], c[4]) } : { box: false, x: c[1], z: c[2], r: c[3], h: c[6] };

export class World {
  constructor(L) {
    this.L = L; this.indoor = !!L.in; this.b = L.b; this.ceil = L.h || 3;
    this.cols = L.c.map(mkCol); this.extra = [];
    this.floors = L.f.map(f => ({ x: f[0], z: f[1], hx: f[2], hz: f[3], c: Math.cos(f[4]), s: Math.sin(f[4]), y0: f[5], y1: f[6] }));
    this.water = L.w || [];
    if (L.hf) { const { x, z, size, n, d } = L.hf; this.setHeights(x, z, size, n, b64i16(d)); }
    this.cell = 8; this.grid = new Map();
    for (const c of this.cols) this.index(c);
  }
  setHeights(x0, z0, size, n, H) {
    this.ground = (x, z) => {
      const fx = clamp((x - x0) / size * (n - 1), 0, n - 1.001), fz = clamp((z - z0) / size * (n - 1), 0, n - 1.001);
      const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, o = j * n + i;
      return (H[o] * (1 - u) + H[o + 1] * u) * (1 - v) + (H[o + n] * (1 - u) + H[o + n + 1] * u) * v;
    };
  }
  index(c) {
    for (let i = Math.floor((c.x - c.r) / this.cell); i <= Math.floor((c.x + c.r) / this.cell); i++)
      for (let j = Math.floor((c.z - c.r) / this.cell); j <= Math.floor((c.z + c.r) / this.cell); j++) { const k = i * 4096 + j; if (!this.grid.has(k)) this.grid.set(k, []); this.grid.get(k).push(c); }
  }
  addBox(x, z, hx, hz, ry, h = 1.5) { const c = mkCol([0, x, z, hx, hz, ry, h]); this.extra.push(c); return c; }
  remove(c) { const i = this.extra.indexOf(c); if (i >= 0) this.extra.splice(i, 1); }
  near(x, z, r) {
    const out = new Set(this.extra);
    for (let i = Math.floor((x - r) / this.cell); i <= Math.floor((x + r) / this.cell); i++)
      for (let j = Math.floor((z - r) / this.cell); j <= Math.floor((z + r) / this.cell); j++) { const l = this.grid.get(i * 4096 + j); if (l) for (const c of l) out.add(c); }
    return out;
  }
  anchor(a) {
    if (typeof a !== 'string') return Array.isArray(a) ? { x: a[0], y: a.length > 3 ? a[1] : this.height(a[0], a[1]), z: a.length > 3 ? a[2] : a[1], ry: a.length > 3 ? a[3] : (a[2] || 0) } : { ...a };
    const [name, off] = a.split('@'); const v = this.L.a[name];
    if (!v) throw new Error(`No anchor ${name}`);
    const p = { x: v[0], y: v[1], z: v[2], ry: v[3] };
    if (off) { const [ox, oz, ory] = off.split(',').map(Number); const c = Math.cos(p.ry), s = Math.sin(p.ry); p.x += ox * c + oz * s; p.z += -ox * s + oz * c; p.ry += ory || 0; p.y = this.height(p.x, p.z, p.y + 0.5); }
    else if (!this.indoor) { const h = this.height(p.x, p.z, p.y + 0.3); if (Math.abs(h - p.y) < 0.6) p.y = h; }
    return p;
  }
  height(x, z, from = 1e9) {
    let y = this.ground ? this.ground(x, z) : 0;
    for (const f of this.floors) {
      const dx = x - f.x, dz = z - f.z, lx = dx * f.c - dz * f.s, lz = dx * f.s + dz * f.c;
      if (Math.abs(lx) <= f.hx && Math.abs(lz) <= f.hz) { const h = f.y0 + (f.y1 - f.y0) * (lz / f.hz * 0.5 + 0.5); if (h > y && h <= from + T.stepUpM) y = h; }
    }
    return y;
  }
  depth(x, z) {
    for (const w of this.water) if (x > w[0] && x < w[2] && z > w[1] && z < w[3]) return Math.max(0, w[4] - this.height(x, z));
    return 0;
  }
  // Push a circle out of colliders. Returns true on contact.
  collide(p, r = T.bodyRadiusM, minH = 0) {
    let hit = false;
    for (let it = 0; it < 2; it++) for (const c of this.near(p.x, p.z, r)) {
      if (c.h < minH) continue;
      const dx = p.x - c.x, dz = p.z - c.z; if (dx * dx + dz * dz > (c.r + r) ** 2) continue;
      if (!c.box) { const d = Math.hypot(dx, dz) || 1e-4; if (d < c.r + r) { p.x = c.x + dx / d * (c.r + r); p.z = c.z + dz / d * (c.r + r); hit = true; } continue; }
      const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      const qx = clamp(lx, -c.hx, c.hx), qz = clamp(lz, -c.hz, c.hz); let nx = lx - qx, nz = lz - qz; const d = Math.hypot(nx, nz);
      let px, pz;
      if (d > 1e-6) { if (d >= r) continue; px = qx + nx / d * r; pz = qz + nz / d * r; }
      else { const ox = c.hx - Math.abs(lx), oz = c.hz - Math.abs(lz); if (ox < oz) { px = Math.sign(lx || 1) * (c.hx + r); pz = lz; } else { px = lx; pz = Math.sign(lz || 1) * (c.hz + r); } }
      p.x = c.x + px * c.c + pz * c.s; p.z = c.z - px * c.s + pz * c.c; hit = true;
    }
    const b = this.b; p.x = clamp(p.x, b[0] + r, b[2] - r); p.z = clamp(p.z, b[1] + r, b[3] - r);
    return hit;
  }
  blocked(x, z, r = T.bodyRadiusM, minH = 0) {
    const b = this.b; if (x < b[0] + r || x > b[2] - r || z < b[1] + r || z > b[3] - r) return true;
    for (const c of this.near(x, z, r)) {
      if (c.h < minH) continue;
      const dx = x - c.x, dz = z - c.z;
      if (!c.box) { if (dx * dx + dz * dz < (c.r + r) ** 2) return true; continue; }
      const lx = dx * c.c - dz * c.s, lz = dx * c.s + dz * c.c;
      const qx = Math.max(Math.abs(lx) - c.hx, 0), qz = Math.max(Math.abs(lz) - c.hz, 0);
      if (qx * qx + qz * qz < r * r) return true;
    }
    return false;
  }
  // Distance along a ray before it meets a tall collider.
  ray(x, z, dx, dz, len, minH = 1.6) {
    const n = Math.ceil(len / 0.2);
    for (let i = 1; i <= n; i++) { const t = i / n * len; if (this.blocked(x + dx * t, z + dz * t, 0.12, minH)) return Math.max(0, t - 0.2); }
    return len;
  }
  clear(a, b, minH = 1.6) { const d = dist2(a, b); if (d < 0.01) return true; return this.ray(a.x, a.z, (b.x - a.x) / d, (b.z - a.z) / d, d, minH) >= d; }
  free(p, r = T.bodyRadiusM) {
    if (!this.blocked(p.x, p.z, r)) return { ...p };
    for (let d = 0.25; d < 8; d += 0.25) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, x = p.x + Math.cos(a) * d, z = p.z + Math.sin(a) * d; if (!this.blocked(x, z, r)) return { ...p, x, z, y: this.height(x, z, (p.y ?? 0) + 0.5) }; }
    return { ...p };
  }
  // Grid A* for companions and the autopilot.
  path(a, b, r = 0.28) {
    const step = this.indoor ? 0.3 : clamp(dist2(a, b) / 80, 0.5, 1.5);
    const walk = (x, z) => !this.blocked(x, z, r) && (this.wading || this.depth(x, z) < 0.8);
    const line = (p, q) => { const d = dist2(p, q), n = Math.ceil(d / (step * 0.5)); for (let i = 1; i < n; i++) if (!walk(p.x + (q.x - p.x) * i / n, p.z + (q.z - p.z) * i / n)) return false; return true; };
    if (line(a, b)) return [{ x: b.x, z: b.z }];
    const key = (i, j) => i * 100000 + j, open = [], seen = new Map();
    const push = n => { open.push(n); let i = open.length - 1; while (i) { const p = (i - 1) >> 1; if (open[p].f <= n.f) break; open[i] = open[p]; i = p; } open[i] = n; };
    const pop = () => { const t = open[0], l = open.pop(); if (open.length) { let i = 0; for (;;) { let c = i * 2 + 1; if (c >= open.length) break; if (c + 1 < open.length && open[c + 1].f < open[c].f) c++; if (open[c].f >= l.f) break; open[i] = open[c]; i = c; } open[i] = l; } return t; };
    const s0 = { i: 0, j: 0, g: 0, f: 0 }; seen.set(key(0, 0), s0); push(s0); let best = s0, bd = 1e9, n = 0;
    while (open.length && n++ < 20000) {
      const c = pop(); const cx = a.x + c.i * step, cz = a.z + c.j * step, d = Math.hypot(cx - b.x, cz - b.z);
      if (d < bd) { bd = d; best = c; } if (d < step * 1.2) break;
      for (let di = -1; di <= 1; di++) for (let dj = -1; dj <= 1; dj++) {
        if (!di && !dj) continue; const i = c.i + di, j = c.j + dj, k = key(i, j), g = c.g + (di && dj ? 1.414 : 1) * step;
        const o = seen.get(k); if (o && o.g <= g) continue;
        const x = a.x + i * step, z = a.z + j * step; if (!walk(x, z)) continue;
        const nn = { i, j, g, f: g + Math.hypot(x - b.x, z - b.z) * 1.1, p: c }; seen.set(k, nn); push(nn);
      }
    }
    const pts = []; for (let c = best; c.p; c = c.p) pts.unshift({ x: a.x + c.i * step, z: a.z + c.j * step });
    if (bd < step * 1.5) pts.push({ x: b.x, z: b.z });
    const out = []; let cur = a, i = 0;
    while (i < pts.length) { let j = Math.min(pts.length - 1, i + 20); while (j > i && !line(cur, pts[j])) j--; out.push(pts[j]); cur = pts[j]; i = j + 1; }
    return out.length ? out : [{ x: b.x, z: b.z }];
  }
}
