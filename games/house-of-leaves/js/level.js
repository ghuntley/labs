// Level geometry shared by simulation and renderer: a 1 m grid of floor cells,
// rooms, props and a 0.5 m navigation grid.
import { DIMS } from './propdims.js';
import { rng, clamp, damp } from './util.js';

export const NAV = 0.5;

export class Level {
  constructor(w, h, seed = 1) {
    this.w = w; this.h = h; this.R = rng(seed);
    this.cell = new Int16Array(w * h).fill(-1); // room index or -1
    this.fy = new Float32Array(w * h);
    this.rooms = []; this.props = []; this.lights = []; this.blocks = []; this.spots = {}; this.decor = []; this.links = [];
    this.zones = []; this.fx = [];
  }
  idx(x, z) { return z * this.w + x; }
  inside(x, z) { return x >= 0 && z >= 0 && x < this.w && z < this.h; }
  at(x, z) { x = Math.floor(x); z = Math.floor(z); return this.inside(x, z) ? this.cell[z * this.w + x] : -1; }
  roomAt(x, z) { const i = this.at(x, z); return i < 0 ? null : this.rooms[i]; }

  room(x, z, w, d, o = {}) {
    const r = { i: this.rooms.length, x0: x, z0: z, x1: x + w, z1: z + d, cx: x + w / 2, cz: z + d / 2, w, d, h: 3.2, y: 0, out: false, doors: [], ...o };
    this.rooms.push(r);
    if (!o.nocarve) this.carve(r, x, z, w, d);
    return r;
  }
  carve(r, x, z, w, d, fill = true) {
    for (let j = z; j < z + d; j++) for (let i = x; i < x + w; i++) if (this.inside(i, j)) { const k = this.idx(i, j); this.cell[k] = fill ? r.i : -1; this.fy[k] = r.y; }
  }
  disc(r, cx, cz, rad, inner = 0) {
    for (let j = Math.floor(cz - rad); j <= cz + rad; j++) for (let i = Math.floor(cx - rad); i <= cx + rad; i++) {
      const d = Math.hypot(i + 0.5 - cx, j + 0.5 - cz);
      if (d <= rad && d >= inner && this.inside(i, j)) { const k = this.idx(i, j); this.cell[k] = r.i; this.fy[k] = r.y; }
    }
  }
  // Open a passage through the gap between two rooms. Returns the door record.
  door(a, b, x, z, w, d, o = {}) {
    const src = a.out ? b : a;
    const r = this.room(x, z, w, d, { style: o.style || src.style, isDoor: true, name: '', h: o.h ?? Math.min(a.h, b.h, 2.6), y: Math.min(a.y, b.y), out: false });
    r.i = this.rooms.length - 1; this.carve(r, x, z, w, d);
    if (a.out && b.out) r.out = true;
    const L = { a: a.i, b: b.i, x: x + w / 2, z: z + d / 2, w, d, room: r.i, axis: w > d ? 'z' : 'x', ...o };
    a.doors.push(L); b.doors.push(L); this.links.push(L);
    return L;
  }

  floor(x, z) {
    const i = Math.floor(x), j = Math.floor(z);
    if (!this.inside(i, j)) return 0;
    const c = this.cell[j * this.w + i];
    if (c < 0) return this.fy[j * this.w + i];
    const r = this.rooms[c];
    return r.ramp ? r.ramp(x, z) : this.fy[j * this.w + i];
  }
  // Settle a body onto the floor. A continuous slope carries it along at once;
  // only sudden steps are eased, so a runner never sinks into the stairs.
  settle(e, k, dt) {
    const f = this.floor(e.x, e.z), d = f - e.under;
    if (this.spiral && Math.abs(d) < 0.4 && e.y !== f) e.y += d;
    e.under = f;
    e.y = damp(e.y, f, k, dt);
  }

  // ---- props
  prop(name, x, z, yaw = 0, o = {}) {
    const D = DIMS[name];
    if (!D) throw new Error('unknown prop ' + name);
    const s = o.s || 1, y = (o.abs ? 0 : this.floor(x, z)) + (o.y || 0);
    const p = { name, x, y, z, yaw, s, tint: o.tint, ...o.extra };
    this.props.push(p);
    if (!o.ghost && !D[6] && (o.y || 0) < 1.2 && D[4] * s > 0.35) {
      let x0 = D[0] * s, z0 = D[2] * s, x1 = D[3] * s, z1 = D[5] * s;
      if (o.trunk || /tree|pine|palm|jacaranda/.test(name)) { const t = (o.trunk || 0.35) * s; x0 = z0 = -t; x1 = z1 = t; }
      const c = Math.cos(yaw), n = Math.sin(yaw), xs = [], zs = [];
      for (const [a, b] of [[x0, z0], [x1, z0], [x0, z1], [x1, z1]]) { xs.push(x + a * c + b * n); zs.push(z - a * n + b * c); }
      const shrink = o.shrink ?? 0.08;
      p.box = { x0: Math.min(...xs) + shrink, x1: Math.max(...xs) - shrink, z0: Math.min(...zs) + shrink, z1: Math.max(...zs) - shrink, top: y + D[4] * s };
      if (p.box.x1 > p.box.x0 && p.box.z1 > p.box.z0) this.blocks.push(p.box);
    }
    return p;
  }
  light(x, y, z, col = [1, 0.75, 0.5], r = 9, k = 1, o = {}) { const l = { x, y, z, col, r, k, ...o }; this.lights.push(l); return l; }

  // ---- navigation
  bake() {
    const W = this.nw = this.w * 2, H = this.nh = this.h * 2, nav = this.nav = new Uint8Array(W * H);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) nav[j * W + i] = this.cell[(j >> 1) * this.w + (i >> 1)] >= 0 ? 1 : 0;
    for (const b of this.blocks) {
      for (let j = Math.max(0, Math.floor(b.z0 / NAV + 0.25)); j < Math.min(H, Math.ceil(b.z1 / NAV - 0.25)); j++)
        for (let i = Math.max(0, Math.floor(b.x0 / NAV + 0.25)); i < Math.min(W, Math.ceil(b.x1 / NAV - 0.25)); i++) nav[j * W + i] = 0;
    }
    // bucket blocks for collision
    this.bucket = new Map();
    for (const b of this.blocks) for (let j = Math.floor(b.z0 / 4); j <= Math.floor(b.z1 / 4); j++) for (let i = Math.floor(b.x0 / 4); i <= Math.floor(b.x1 / 4); i++) {
      const k = j * 1000 + i; let a = this.bucket.get(k); if (!a) this.bucket.set(k, a = []); a.push(b);
    }
    return this;
  }
  free(x, z) { const i = Math.floor(x / NAV), j = Math.floor(z / NAV); return i >= 0 && j >= 0 && i < this.nw && j < this.nh && this.nav[j * this.nw + i] === 1; }
  clear(x, z, r = 0.5) { return this.free(x, z) && this.free(x + r, z) && this.free(x - r, z) && this.free(x, z + r) && this.free(x, z - r); }

  // Move a circle, sliding along walls and props.
  move(e, dx, dz, r = 0.32) {
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / 0.25));
    for (let s = 0; s < n; s++) { e.x += dx / n; e.z += dz / n; this.collide(e, r); }
  }
  collide(e, r) {
    for (let it = 0; it < 2; it++) {
      const ci = Math.floor(e.x), cj = Math.floor(e.z);
      for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
        if (this.inside(i, j) && this.cell[j * this.w + i] >= 0) continue;
        push(e, r, i, j, i + 1, j + 1);
      }
      if (this.bucket) {
        const seen = this._seen ||= new Set(); seen.clear();
        for (let j = Math.floor((e.z - r) / 4); j <= Math.floor((e.z + r) / 4); j++) for (let i = Math.floor((e.x - r) / 4); i <= Math.floor((e.x + r) / 4); i++) {
          const a = this.bucket.get(j * 1000 + i); if (!a) continue;
          for (const b of a) if (!seen.has(b) && !b.off) { seen.add(b); push(e, r, b.x0, b.z0, b.x1, b.z1); }
        }
      }
    }
  }
  // line of sight through walls
  sight(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.4);
    for (let i = 1; i < n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (this.at(x, z) < 0 && !this.overPit(x, z)) return false; }
    return true;
  }
  walkable(ax, az, bx, bz, r = 0.3) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.3), px = -(bz - az) / (d || 1) * r, pz = (bx - ax) / (d || 1) * r;
    for (let i = 1; i <= n; i++) { const x = ax + (bx - ax) * i / n, z = az + (bz - az) * i / n; if (!this.free(x, z) || !this.free(x + px, z + pz) || !this.free(x - px, z - pz)) return false; }
    return true;
  }
  // how far a ray travels before hitting a wall
  ray(x, z, dx, dz, max) { for (let t = 0.2; t < max; t += 0.2) if (this.at(x + dx * t, z + dz * t) < 0 && !this.overPit(x + dx * t, z + dz * t)) return t; return max; }
  overPit(x, z) { return (!!this.pits && this.pits.some(p => Math.hypot(x - p.x, z - p.z) < p.r + 1.2)) || (!!this.spiral && Math.hypot(x - this.spiral.cx, z - this.spiral.cz) < this.spiral.RI + 0.8); }

  nearestFree(x, z, r = 0.4) {
    if (this.clear(x, z, r) && this.reach(x, z)) return { x, z };
    for (let d = 0.5; d < 30; d += 0.5) {
      const n = Math.ceil(d * 8);
      for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d; if (this.clear(px, pz, r) && this.reach(px, pz)) return { x: px, z: pz }; }
    }
    return { x, z };
  }
  reach(x, z) { if (!this.comp) return true; const i = Math.floor(x / NAV), j = Math.floor(z / NAV); return this.comp[j * this.nw + i] === 1; }
  // flood the connected region from the start
  connect(x, z) {
    const W = this.nw, comp = this.comp = new Uint8Array(W * this.nh), q = [Math.floor(z / NAV) * W + Math.floor(x / NAV)];
    comp[q[0]] = 1;
    while (q.length) { const k = q.pop(); for (const o of [1, -1, W, -W]) { const m = k + o; if (m >= 0 && m < comp.length && this.nav[m] && !comp[m]) { comp[m] = 1; q.push(m); } } }
  }

  // A* on the nav grid, then string-pulled.
  findPath(ax, az, bx, bz) {
    if (this.walkable(ax, az, bx, bz, 0.25)) return [{ x: bx, z: bz }];
    const W = this.nw, N = W * this.nh;
    const snap = (x, z) => { if (this.free(x, z)) return Math.floor(z / NAV) * W + Math.floor(x / NAV); const p = this.nearestFree(x, z, 0); return Math.floor(p.z / NAV) * W + Math.floor(p.x / NAV); };
    const s = snap(ax, az), g = snap(bx, bz), gx = g % W, gz = (g / W) | 0;
    if (!this._g) { this._g = new Float32Array(N); this._from = new Int32Array(N); this._mark = new Uint32Array(N); this._shut = new Uint32Array(N); this._stamp = 0; this._hf = new Float32Array(N * 2); this._hk = new Int32Array(N * 2); }
    const G = this._g, F = this._from, M = this._mark, C = this._shut, st = ++this._stamp, HF = this._hf, HK = this._hk, nav = this.nav; let hn = 0;
    const hpush = (f, k) => { if (hn >= HF.length) return; let i = hn++; while (i > 0) { const p = (i - 1) >> 1; if (HF[p] <= f) break; HF[i] = HF[p]; HK[i] = HK[p]; i = p; } HF[i] = f; HK[i] = k; };
    const hpop = () => { const top = HK[0], f = HF[--hn], k = HK[hn]; let i = 0; for (;;) { let c = i * 2 + 1; if (c >= hn) break; if (c + 1 < hn && HF[c + 1] < HF[c]) c++; if (HF[c] >= f) break; HF[i] = HF[c]; HK[i] = HK[c]; i = c; } HF[i] = f; HK[i] = k; return top; };
    G[s] = 0; F[s] = -1; M[s] = st; hpush(0, s);
    let found = false;
    while (hn) {
      const k = hpop(); if (k === g) { found = true; break; }
      if (C[k] === st) continue; C[k] = st;
      const x = k % W, z = (k / W) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const nx = x + dx, nz = z + dz; if (nx < 0 || nz < 0 || nx >= W || nz >= this.nh) continue;
        const m = nz * W + nx; if (!nav[m] || C[m] === st) continue;
        if (dx && dz && (!nav[z * W + nx] || !nav[nz * W + x])) continue;
        // prefer keeping off walls
        const c = G[k] + (dx && dz ? 1.414 : 1) + (!nav[m + 1] || !nav[m - 1] || !nav[m + W] || !nav[m - W] ? 1 : 0);
        if (M[m] === st && c >= G[m]) continue;
        M[m] = st; G[m] = c; F[m] = k;
        const ex = Math.abs(nx - gx), ez = Math.abs(nz - gz); hpush(c + 1.3 * (Math.max(ex, ez) + 0.414 * Math.min(ex, ez)), m);
      }
    }
    if (!found) return null;
    const pts = []; for (let k = g; k !== s && k >= 0; k = F[k]) pts.push({ x: (k % W + 0.5) * NAV, z: (((k / W) | 0) + 0.5) * NAV });
    pts.reverse(); if (pts.length) pts[pts.length - 1] = { x: bx, z: bz }; else pts.push({ x: bx, z: bz });
    const out = []; let cx = ax, cz = az, i = 0;
    while (i < pts.length) {
      let j = Math.min(pts.length - 1, i + 40);
      while (j > i && !this.walkable(cx, cz, pts[j].x, pts[j].z, 0.25)) j--;
      out.push(pts[j]); cx = pts[j].x; cz = pts[j].z; i = j + 1;
    }
    return out;
  }
}

function push(e, r, x0, z0, x1, z1) {
  const cx = clamp(e.x, x0, x1), cz = clamp(e.z, z0, z1), dx = e.x - cx, dz = e.z - cz, d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return;
  if (d2 > 1e-10) { const d = Math.sqrt(d2), k = (r - d) / d; e.x += dx * k; e.z += dz * k; return; }
  const l = e.x - x0, rr = x1 - e.x, t = e.z - z0, b = z1 - e.z, m = Math.min(l, rr, t, b);
  if (m === l) e.x = x0 - r; else if (m === rr) e.x = x1 + r; else if (m === t) e.z = z0 - r; else e.z = z1 + r;
}
