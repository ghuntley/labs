// Backend-neutral buffers for everything that is not a particle: ribbons, debris, marks,
// distortion and procedural shapes. Backends draw what is in them.
import { TUNE } from './tuning.js';
import { rampAt } from './ramp.js';
import { sat } from './util.js';

// ------------------------------------------------------------------ ribbons
// Per vertex: pos.xyz, u, v, r, g, b, a, style, additive, seed.  style: 0 glow, 1 core+glow, 2 soft band,
// 3 energy (scrolling noise), 4 slash, 5 smoke, 6 beam.
export const RIB = 12;
export const RSTYLE = { glow: 0, bolt: 1, band: 2, energy: 3, slash: 4, smoke: 5, beam: 6, solid: 7, line: 8 };

export class Ribbons {
  constructor(max) { this.resize(max); this.cam = [0, 0, 0]; this.px = 0.001; this.gain = 1; }
  resize(max) {
    this.max = max; this.v = new Float32Array(max * RIB); this.idx = new Uint32Array(max * 3); this.n = 0; this.ni = 0;
  }
  clear() { this.n = this.ni = 0; }
  vert(x, y, z, u, v, r, g, b, a, style, add, seed) {
    const o = this.n * RIB, V = this.v;
    V[o] = x; V[o + 1] = y; V[o + 2] = z; V[o + 3] = u; V[o + 4] = v; V[o + 5] = r; V[o + 6] = g; V[o + 7] = b; V[o + 8] = a; V[o + 9] = style; V[o + 10] = add; V[o + 11] = seed;
    return this.n++;
  }
  quad(a, b) { const I = this.idx; let i = this.ni; I[i++] = a; I[i++] = a + 1; I[i++] = b; I[i++] = a + 1; I[i++] = b + 1; I[i++] = b; this.ni = i; }
  room(n) { return this.n + n * 2 <= this.max && this.ni + n * 6 <= this.idx.length; }

  // Camera-facing strip through pts (flat xyz). width(i, t) and alpha(i, t) may be numbers or functions.
  strip(pts, n, { width = 0.05, alpha = 1, color = [1, 1, 1], gain = 1, style = 0, add = 1, seed = 0, u0 = 0, uScale = 0, minPx = 1.5 } = {}) {
    if (n < 2 || !this.room(n)) return;
    const [cx, cy, cz] = this.cam, G = gain * this.gain, r = color[0] * G, g = color[1] * G, b = color[2] * G;
    let prev = -1, len = 0, sx = 0, sy = 1, sz = 0;
    for (let i = 0; i < n; i++) {
      const o = i * 3, x = pts[o], y = pts[o + 1], z = pts[o + 2];
      const a = Math.max(0, i - 1) * 3, c = Math.min(n - 1, i + 1) * 3;
      const tx = pts[c] - pts[a], ty = pts[c + 1] - pts[a + 1], tz = pts[c + 2] - pts[a + 2];
      const vx = cx - x, vy = cy - y, vz = cz - z;
      let qx = ty * vz - tz * vy, qy = tz * vx - tx * vz, qz = tx * vy - ty * vx; const ql = Math.hypot(qx, qy, qz);
      if (ql > 1e-8) { sx = qx / ql; sy = qy / ql; sz = qz / ql; }
      if (i) len += Math.hypot(x - pts[o - 3], y - pts[o - 2], z - pts[o - 1]);
      const t = i / (n - 1);
      let w = (typeof width === 'function' ? width(i, t) : width) * 0.5, al = typeof alpha === 'function' ? alpha(i, t) : alpha;
      const mw = Math.hypot(vx, vy, vz) * this.px * minPx * 0.5;
      if (w < mw && w > 0) { al *= Math.max(0.25, w / mw); w = mw; }
      const u = uScale ? u0 + len * uScale : u0 + t;
      const k = this.vert(x - sx * w, y - sy * w, z - sz * w, u, -1, r, g, b, al, style, add, seed);
      this.vert(x + sx * w, y + sy * w, z + sz * w, u, 1, r, g, b, al, style, add, seed);
      if (prev >= 0) this.quad(prev, k); prev = k;
    }
  }
  // Strip between two edge polylines (sword trails).
  band(A, Bp, n, { alpha = 1, color = [1, 1, 1], gain = 1, style = 4, add = 1, seed = 0 } = {}) {
    if (n < 2 || !this.room(n)) return;
    const G = gain * this.gain; let prev = -1;
    for (let i = 0; i < n; i++) {
      const o = i * 3, t = i / (n - 1), al = typeof alpha === 'function' ? alpha(i, t) : alpha;
      const k = this.vert(A[o], A[o + 1], A[o + 2], t, 0, color[0] * G, color[1] * G, color[2] * G, al, style, add, seed);
      this.vert(Bp[o], Bp[o + 1], Bp[o + 2], t, 1, color[0] * G, color[1] * G, color[2] * G, al, style, add, seed);
      if (prev >= 0) this.quad(prev, k); prev = k;
    }
  }
  seg(ax, ay, az, bx, by, bz, o) { const s = this._s || (this._s = new Float32Array(6)); s[0] = ax; s[1] = ay; s[2] = az; s[3] = bx; s[4] = by; s[5] = bz; this.strip(s, 2, o); }
}

// ------------------------------------------------------------------ debris
export const SHAPES = ['rock', 'chunk', 'splinter', 'shard', 'plate'];
const _c = [0, 0, 0];
export class Debris {
  constructor(fx, max) { this.fx = fx; this.max = max; this.live = []; this.out = {}; }
  add(o) {
    if (this.max <= 0) return null;
    if (this.live.length >= this.max) this.live.shift();
    const d = { x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, rx: 0, ry: 0, rz: 0, wx: 0, wy: 0, wz: 0, sx: 0.1, sy: 0.1, sz: 0.1, r: 0.3, g: 0.28, b: 0.25,
      age: 0, life: 6, shape: 0, heat: 0, cool: 0.5, bounce: 0.3, grav: TUNE.gravityMps2, drag: 0.1, rest: false, trail: null, acc: 0, owner: null, glow: null, ...o };
    this.live.push(d); return d;
  }
  step(dt) {
    const ground = this.fx.groundFn; let w = 0;
    for (const d of this.live) {
      d.age += dt; if (d.age >= d.life) continue;
      this.live[w++] = d;
      if (d.age < 0) continue;
      if (d.heat > 0) d.heat = Math.max(0, d.heat - d.cool * dt);
      if (d.rest) continue;
      const k = Math.exp(-d.drag * dt); d.vx *= k; d.vy = d.vy * k - d.grav * dt; d.vz *= k;
      d.x += d.vx * dt; d.y += d.vy * dt; d.z += d.vz * dt; d.rx += d.wx * dt; d.ry += d.wy * dt; d.rz += d.wz * dt;
      if (d.trail) { d.acc += dt * d.trail.rate; while (d.acc >= 1) { d.acc--; d.trail.fn(d); } }
      const g = ground(d.x, d.z), rad = Math.min(d.sx, d.sy, d.sz) * 0.6;
      if (d.y < g + rad) {
        d.y = g + rad;
        if (d.vy < 0) {
          if (d.onHit && d.vy < -3) d.onHit(d, -d.vy);
          d.vy = -d.vy * d.bounce; d.vx *= 0.6; d.vz *= 0.6; d.wx *= 0.5; d.wy *= 0.5; d.wz *= 0.5;
          if (Math.hypot(d.vx, d.vy, d.vz) < TUNE.debrisSleepMps * 2) { d.rest = true; d.trail = null; }
        }
      }
    }
    this.live.length = w;
  }
  // Per shape: matrices (16) and colours (rgb + emissive rgb).
  build() {
    for (const k in this.out) this.out[k].n = 0;
    const em = this.fx.light.emit;
    for (const d of this.live) {
      if (d.age < 0) continue;
      let O = this.out[d.shape];
      if (!O || O.cap < this.max) O = this.out[d.shape] = { cap: this.max, n: 0, m: new Float32Array(this.max * 16), c: new Float32Array(this.max * 3), e: new Float32Array(this.max * 3) };
      const s = sat((d.life - d.age) / TUNE.debrisFadeS) * (d.grow ? 1 - (1 - sat(d.age / d.grow)) ** 3 : 1), i = O.n++;
      const cx = Math.cos(d.rx), sx = Math.sin(d.rx), cy = Math.cos(d.ry), sy = Math.sin(d.ry), cz = Math.cos(d.rz), sz = Math.sin(d.rz);
      const X = d.sx * s, Y = d.sy * s, Z = d.sz * s, m = O.m, o = i * 16;
      m[o] = cy * cz * X; m[o + 1] = (sx * sy * cz + cx * sz) * X; m[o + 2] = (-cx * sy * cz + sx * sz) * X; m[o + 3] = 0;
      m[o + 4] = -cy * sz * Y; m[o + 5] = (-sx * sy * sz + cx * cz) * Y; m[o + 6] = (cx * sy * sz + sx * cz) * Y; m[o + 7] = 0;
      m[o + 8] = sy * Z; m[o + 9] = -sx * cy * Z; m[o + 10] = cx * cy * Z; m[o + 11] = 0;
      m[o + 12] = d.x; m[o + 13] = d.y; m[o + 14] = d.z; m[o + 15] = 1;
      O.c[i * 3] = d.r; O.c[i * 3 + 1] = d.g; O.c[i * 3 + 2] = d.b;
      if (d.glow) { const f = d.heat * em; _c[0] = d.glow[0] * f; _c[1] = d.glow[1] * f; _c[2] = d.glow[2] * f; }
      else if (d.heat > 0) { rampAt('ember', d.heat * 0.8, _c); for (let j = 0; j < 3; j++) _c[j] *= em * 1.5; }
      else _c[0] = _c[1] = _c[2] = 0;
      O.e[i * 3] = _c[0]; O.e[i * 3 + 1] = _c[1]; O.e[i * 3 + 2] = _c[2];
    }
    return this.out;
  }
  clear() { this.live.length = 0; }
}

// ------------------------------------------------------------------ marks
// Each mark is a small grid draped on the surface. Vertex: pos3, uv2, rgba4, heat rgb3 + amount, tile.
export const MARKV = 14;
export const MARKS = {
  scorch: { tile: 0, color: [0.03, 0.027, 0.025], a: 0.85, size: 3, grid: 6 },
  blaster_scorch: { tile: 1, color: [0.03, 0.028, 0.026], a: 0.9, size: 0.5 },
  bullet_hole: { tile: 2, color: [0.05, 0.047, 0.045], a: 0.95, size: 0.12 },
  bullet_hole_metal: { tile: 3, color: [0.04, 0.04, 0.045], a: 0.95, size: 0.08 },
  bullet_hole_wood: { tile: 4, color: [0.06, 0.04, 0.025], a: 0.95, size: 0.1 },
  crack: { tile: 5, color: [0.03, 0.03, 0.03], a: 0.8, size: 2, grid: 4 },
  footprint: { tile: 6, color: [0.08, 0.06, 0.045], a: 0.5, size: 0.3 },
  footprint_snow: { tile: 6, color: [0.45, 0.5, 0.6], a: 0.6, size: 0.3 },
  blood: { tile: 7, color: [0.12, 0.008, 0.006], a: 0.8, size: 0.5 },
  frost: { tile: 8, color: [0.6, 0.72, 0.85], a: 0.75, size: 2, grid: 4 },
  wet: { tile: 9, color: [0.02, 0.02, 0.02], a: 0.4, size: 1 },
  soot: { tile: 10, color: [0.03, 0.03, 0.03], a: 0.6, size: 1.5, grid: 3 },
};

export class Marks {
  constructor(fx, max) { this.fx = fx; this.list = []; this.dirty = true; this.resize(max); }
  resize(max) { this.max = max; this.cap = Math.max(1, max) * 49; this.v = new Float32Array(this.cap * MARKV); this.idx = new Uint32Array(Math.max(1, max) * 216); this.n = this.ni = 0; this.list = this.list.slice(-max || this.list.length); this.dirty = true; }
  add(kind, o) {
    const M = MARKS[kind] || MARKS.scorch; if (this.max <= 0) return null;
    if (this.list.length >= this.max) this.list.shift();
    const n = o.normal || [0, 1, 0], nl = Math.hypot(n[0], n[1], n[2]) || 1, N = [n[0] / nl, n[1] / nl, n[2] / nl];
    let t = o.dir ? [...o.dir] : Math.abs(N[1]) < 0.99 ? [N[2], 0, -N[0]] : [1, 0, 0];
    const d = t[0] * N[0] + t[1] * N[1] + t[2] * N[2]; t = [t[0] - N[0] * d, t[1] - N[1] * d, t[2] - N[2] * d];
    let tl = Math.hypot(...t); if (tl < 1e-4) { t = [1, 0, 0]; tl = 1; } t = t.map(v => v / tl);
    let b = [N[1] * t[2] - N[2] * t[1], N[2] * t[0] - N[0] * t[2], N[0] * t[1] - N[1] * t[0]];
    const rot = o.rot ?? (o.dir ? 0 : this.fx.rand() * 6.283), c = Math.cos(rot), s = Math.sin(rot);
    [t, b] = [t.map((v, i) => v * c + b[i] * s), b.map((v, i) => v * c - t[i] * s)];
    const size = (o.size ?? M.size) * (o.scale ?? 1), drape = N[1] > 0.7 && this.fx.terrain && o.drape !== false;
    const G = drape ? Math.max(2, M.grid || 2) : 1, P = new Float32Array((G + 1) * (G + 1) * 3);
    for (let j = 0, k = 0; j <= G; j++) for (let i = 0; i <= G; i++, k += 3) {
      const u = (i / G - 0.5) * size, v = (j / G - 0.5) * size * (o.aspect || 1);
      for (let a = 0; a < 3; a++) P[k + a] = o.pos[a] + t[a] * u + b[a] * v + N[a] * TUNE.markOffsetM;
      if (drape) P[k + 1] = this.fx.groundFn(P[k], P[k + 2]) + TUNE.markOffsetM * 2;
    }
    const m = { kind, M, G, P, color: o.color || M.color, a: (o.opacity ?? 1) * M.a, age: 0, life: o.life ?? TUNE.markLifeS, heat: o.heat || 0, heat0: o.heat || 0, cool: o.cool ?? TUNE.markCoolS, hot: o.hot || null, light: o.light || [1, 1, 1], grow: o.grow || 0 };
    m.remove = () => { const i = this.list.indexOf(m); if (i >= 0) { this.list.splice(i, 1); this.dirty = true; } };
    this.list.push(m); this.dirty = true; return m;
  }
  step(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const m = this.list[i]; m.age += dt;
      if (m.age >= m.life) { this.list.splice(i, 1); this.dirty = true; continue; }
      if (m.heat > 0) { m.heat = Math.max(0, m.heat - dt * m.heat0 / m.cool); this.dirty = true; }
      if (m.age > m.life - TUNE.markFadeS || m.age < Math.max(0.1, m.grow) + dt) this.dirty = true;
    }
  }
  build() {
    if (!this.dirty) return false;
    this.dirty = false; let n = 0, ni = 0; const V = this.v, I = this.idx, em = this.fx.light.emit;
    for (const m of this.list) {
      const a = m.a * sat((m.life - m.age) / Math.min(TUNE.markFadeS, m.life * 0.5)) * sat(m.age / Math.max(0.05, m.grow) + 0.05);
      let hot = m.hot; if (!hot) hot = m.heat > 0 ? rampAt('fire', 0.35 + 0.5 * m.heat, _c) : [0, 0, 0];
      const base = n, G = m.G;
      for (let j = 0, k = 0; j <= G; j++) for (let i = 0; i <= G; i++, k += 3) {
        const o = n++ * MARKV;
        V[o] = m.P[k]; V[o + 1] = m.P[k + 1]; V[o + 2] = m.P[k + 2]; V[o + 3] = i / G; V[o + 4] = j / G;
        V[o + 5] = m.color[0] * m.light[0]; V[o + 6] = m.color[1] * m.light[1]; V[o + 7] = m.color[2] * m.light[2]; V[o + 8] = a;
        V[o + 9] = hot[0] * em; V[o + 10] = hot[1] * em; V[o + 11] = hot[2] * em; V[o + 12] = m.heat; V[o + 13] = m.M.tile;
      }
      for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) { const q = base + j * (G + 1) + i; I[ni++] = q; I[ni++] = q + 1; I[ni++] = q + G + 2; I[ni++] = q; I[ni++] = q + G + 2; I[ni++] = q + G + 1; }
    }
    this.n = n; this.ni = ni; return true;
  }
  clear() { this.list.length = 0; this.dirty = true; }
}

// ------------------------------------------------------------------ procedural quads
// Immediate-mode quads shaded procedurally: distortion, portals, telegraphs, plumes, shock rings.
// Per instance 6 vec4: centre.xyz + kind | right.xyz + p0 | up.xyz + p1 | rgba | q0..q3 | r0..r3
export const QF = 24;
export const QKIND = { haze: 0, wave: 1, lens: 2, swirl: 3, portal: 10, telegraph: 11, plume: 12, ring: 13, runes: 14, orb: 15, flare: 16, ripple: 17, column: 18, scorchglow: 19 };
export class Quads {
  constructor(max) { this.resize(max); }
  resize(max) { this.max = max; this.buf = new Float32Array(Math.max(1, max) * QF); this.n = 0; }
  clear() { this.n = 0; }
  // Returns the offset to fill, or -1.
  push(kind, c, R, U, col, a, p0 = 0, p1 = 0, q = ZERO, r = ZERO) {
    if (this.n >= this.max) return -1;
    const o = this.n++ * QF, B = this.buf;
    B[o] = c[0]; B[o + 1] = c[1]; B[o + 2] = c[2]; B[o + 3] = kind;
    B[o + 4] = R[0]; B[o + 5] = R[1]; B[o + 6] = R[2]; B[o + 7] = p0;
    B[o + 8] = U[0]; B[o + 9] = U[1]; B[o + 10] = U[2]; B[o + 11] = p1;
    B[o + 12] = col[0]; B[o + 13] = col[1]; B[o + 14] = col[2]; B[o + 15] = a;
    for (let i = 0; i < 4; i++) { B[o + 16 + i] = q[i] || 0; B[o + 20 + i] = r[i] || 0; }
    return o;
  }
}
const ZERO = [0, 0, 0, 0];
