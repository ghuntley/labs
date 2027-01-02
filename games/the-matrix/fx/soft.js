// Verlet ropes and cloth for sets.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { adoptMaterial } from './materials.js';
import { vec, color, clamp, noise1, makeRng, add, sub, len, unit, cross } from './util.js';

// ------------------------------------------------------------------ pure simulation
export class RopeSim {
  constructor(a, b, o = {}) {
    const L = o.length || Math.max(0.1, len(sub(b, a)) * (1 + (o.slack ?? 0.05)));
    this.n = clamp(Math.round(o.segments || L * 3), 4, 64); this.L = L;
    const N = this.n + 1; this.p = new Float32Array(N * 3); this.q = new Float32Array(N * 3);
    this.a = [...a]; this.b = b ? [...b] : null; this.pinA = o.pinA !== false; this.pinB = !!b && o.pinB !== false;
    this.grav = o.gravity ?? 9.81; this.damp = o.damping ?? 0.6; this.iter = o.iterations || TUNE.ropeIterations; this.stiff = o.stiffness ?? 0; this.rad = o.radius || 0.02;
    this.place(a, b || add(a, [0, -L, 0]));
  }
  place(a, b) {
    const N = this.n + 1, sag = Math.sqrt(Math.max(0, this.L ** 2 - len(sub(b, a)) ** 2)) * 0.5;
    for (let i = 0; i < N; i++) { const u = i / this.n; for (let k = 0; k < 3; k++) this.p[i * 3 + k] = a[k] + (b[k] - a[k]) * u - (k === 1 && this.pinB ? Math.sin(u * Math.PI) * sag : 0); }
    this.q.set(this.p);
  }
  setLength(L) { this.L = Math.max(0.05, L); }
  step(dt, wind, col, t = 0) {
    const { p, q, n } = this, N = n + 1, keep = Math.exp(-this.damp * dt), seg = this.L / n;
    // A taut rope cannot be shorter than the span.
    const span = this.pinA && this.pinB ? len(sub(this.b, this.a)) : 0, s = Math.max(seg, span / n);
    for (let i = 0; i < N; i++) {
      const g = 0.6 + 0.4 * noise1(t * 1.3 + i * 0.15, 8);
      for (let k = 0; k < 3; k++) { const j = i * 3 + k, v = (p[j] - q[j]) * keep; q[j] = p[j]; p[j] += v + ((k === 1 ? -this.grav : 0) + (wind ? wind[k] * g * 0.8 : 0)) * dt * dt; }
    }
    const pin = () => { if (this.pinA) for (let k = 0; k < 3; k++) p[k] = this.a[k]; if (this.pinB) for (let k = 0; k < 3; k++) p[n * 3 + k] = this.b[k]; };
    pin();
    const link = (i, j, rest, w) => {
      const A = i * 3, B = j * 3, dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
      const wa = (i === 0 && this.pinA) ? 0 : 1, wb = (j === n && this.pinB) ? 0 : 1, sum = wa + wb; if (!sum) return;
      const f = (d - rest) / d * w / sum;
      p[A] += dx * f * wa; p[A + 1] += dy * f * wa; p[A + 2] += dz * f * wa; p[B] -= dx * f * wb; p[B + 1] -= dy * f * wb; p[B + 2] -= dz * f * wb;
    };
    for (let it = 0; it < this.iter; it++) {
      for (let i = 0; i < n; i++) link(i, i + 1, s, 1);
      if (this.stiff) for (let i = 0; i < n - 1; i++) link(i, i + 2, s * 2, this.stiff);
      pin();
    }
    // long-range attachment keeps heavy ends from stretching the line
    const tether = (i0, i) => { const A = i0 * 3, B = i * 3, max = Math.abs(i - i0) * s * 1.01, dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], d = Math.hypot(dx, dy, dz); if (d > max) { const f = max / d; p[B] = p[A] + dx * f; p[B + 1] = p[A + 1] + dy * f; p[B + 2] = p[A + 2] + dz * f; } };
    for (let i = 1; i <= n; i++) { if (i === n && this.pinB) break; if (this.pinA) tether(0, i); }
    if (this.pinB) for (let i = n - 1; i >= 1; i--) tether(n, i);
    if (col) for (let i = 1; i <= n; i++) { if (i === n && this.pinB) continue; const j = i * 3, h = col.contact(p[j], p[j + 1], p[j + 2], this.rad); if (h) { p[j] += h.nx * h.d; p[j + 1] += h.ny * h.d; p[j + 2] += h.nz * h.d; for (let k = 0; k < 3; k++) q[j + k] += (p[j + k] - q[j + k]) * 0.3; } }
  }
  at(u) { const f = clamp(u) * this.n, i = Math.min(this.n - 1, Math.floor(f)), t = f - i, p = this.p; return [0, 1, 2].map(k => p[i * 3 + k] + (p[i * 3 + 3 + k] - p[i * 3 + k]) * t); }
}

export class ClothSim {
  // origin = top-left corner; right and down are unit axes.
  constructor(o) {
    this.nx = o.nx; this.ny = o.ny; this.w = o.w; this.h = o.h;
    const N = (this.N = (o.nx + 1) * (o.ny + 1));
    this.p = new Float32Array(N * 3); this.q = new Float32Array(N * 3); this.rest = new Float32Array(N * 3); this.pin = new Uint8Array(N); this.nrm = new Float32Array(N * 3);
    this.grav = o.gravity ?? 9.81; this.damp = o.damping ?? 1.0; this.drag = o.drag ?? 1; this.iter = o.iterations || TUNE.clothIterations; this.bend = o.bend ?? 0.3;
    const gather = o.gather || 0, folds = o.folds || 6;
    for (let j = 0; j <= o.ny; j++) for (let i = 0; i <= o.nx; i++) {
      const id = j * (o.nx + 1) + i, u = i / o.nx, v = j / o.ny, z = gather ? Math.sin(u * folds * Math.PI * 2) * gather : 0;
      for (let k = 0; k < 3; k++) this.rest[id * 3 + k] = o.origin[k] + o.right[k] * u * o.w + o.down[k] * v * o.h + o.normal[k] * z;
      this.pin[id] = o.pinned(i, j, u, v) ? 1 : 0;
    }
    this.p.set(this.rest); this.q.set(this.rest);
    const C = [], W = o.nx + 1, slack = o.fullness || 1;
    const link = (a, b, s, m = 1) => { const d = Math.hypot(this.rest[a * 3] - this.rest[b * 3], this.rest[a * 3 + 1] - this.rest[b * 3 + 1], this.rest[a * 3 + 2] - this.rest[b * 3 + 2]); C.push(a, b, d * m, s); };
    for (let j = 0; j <= o.ny; j++) for (let i = 0; i <= o.nx; i++) {
      const id = j * W + i;
      if (i < o.nx) link(id, id + 1, 1, slack); if (j < o.ny) link(id, id + W, 1);
      if (i < o.nx && j < o.ny) { link(id, id + W + 1, 0.5); link(id + 1, id + W, 0.5); }
      if (this.bend > 0) { if (i < o.nx - 1) link(id, id + 2, this.bend, slack); if (j < o.ny - 1) link(id, id + 2 * W, this.bend); }
    }
    this.C = new Float32Array(C); this.alive = new Uint8Array(C.length / 4).fill(1);
    this.computeNormals();
  }
  computeNormals() {
    const { p, nrm, nx, ny } = this, W = nx + 1;
    for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) {
      const a = (j * W + Math.max(0, i - 1)) * 3, b = (j * W + Math.min(nx, i + 1)) * 3, c = (Math.max(0, j - 1) * W + i) * 3, d = (Math.min(ny, j + 1) * W + i) * 3, o = (j * W + i) * 3;
      const ux = p[b] - p[a], uy = p[b + 1] - p[a + 1], uz = p[b + 2] - p[a + 2], vx = p[c] - p[d], vy = p[c + 1] - p[d + 1], vz = p[c + 2] - p[d + 2];
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, l = Math.hypot(x, y, z) || 1; nrm[o] = x / l; nrm[o + 1] = y / l; nrm[o + 2] = z / l;
    }
  }
  step(dt, wind, t, bodies, col) {
    const { p, q, pin, nrm, N, C } = this, keep = Math.exp(-this.damp * dt), W = this.nx + 1;
    for (let i = 0; i < N; i++) {
      if (pin[i]) continue; const o = i * 3;
      const vx = (p[o] - q[o]) / dt, vy = (p[o + 1] - q[o + 1]) / dt, vz = (p[o + 2] - q[o + 2]) / dt;
      const gust = wind ? 0.55 + 0.9 * (noise1(t * 0.9 + (i % W) * 0.25 + ((i / W) | 0) * 0.18, 3) * 0.5 + 0.5) : 0;
      const rx = (wind ? wind[0] * gust : 0) - vx, ry = (wind ? wind[1] * gust : 0) - vy, rz = (wind ? wind[2] * gust : 0) - vz;
      const f = (rx * nrm[o] + ry * nrm[o + 1] + rz * nrm[o + 2]) * this.drag * 1.5, fl = wind ? noise1(t * 6 + i * 0.37, 9) * 0.15 * Math.hypot(wind[0], wind[2]) * this.drag : 0;
      const ax = nrm[o] * (f + fl) + rx * 0.05, ay = nrm[o + 1] * (f + fl) - this.grav, az = nrm[o + 2] * (f + fl) + rz * 0.05;
      const ddx = (p[o] - q[o]) * keep, ddy = (p[o + 1] - q[o + 1]) * keep, ddz = (p[o + 2] - q[o + 2]) * keep;
      q[o] = p[o]; q[o + 1] = p[o + 1]; q[o + 2] = p[o + 2];
      p[o] += ddx + ax * dt * dt; p[o + 1] += ddy + ay * dt * dt; p[o + 2] += ddz + az * dt * dt;
    }
    for (let it = 0; it < this.iter; it++) {
      for (let c = 0, m = 0; c < C.length; c += 4, m++) {
        if (!this.alive[m]) continue;
        const ia = C[c], ib = C[c + 1], A = ia * 3, B = ib * 3, wa = pin[ia] ? 0 : 1, wb = pin[ib] ? 0 : 1, s = wa + wb; if (!s) continue;
        const dx = p[B] - p[A], dy = p[B + 1] - p[A + 1], dz = p[B + 2] - p[A + 2], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = (d - C[c + 2]) / d * C[c + 3] / s;
        p[A] += dx * f * wa; p[A + 1] += dy * f * wa; p[A + 2] += dz * f * wa; p[B] -= dx * f * wb; p[B + 1] -= dy * f * wb; p[B + 2] -= dz * f * wb;
      }
      if (bodies && (it === this.iter - 1 || it === 1)) for (const b of bodies) for (let i = 0; i < N; i++) {
        if (pin[i]) continue; const o = i * 3, y = clamp(p[o + 1], b.y0, b.y1), dx = p[o] - b.x, dy = p[o + 1] - y, dz = p[o + 2] - b.z, d2 = dx * dx + dy * dy + dz * dz;
        if (d2 < b.r * b.r && d2 > 1e-10) { const d = Math.sqrt(d2), f = (b.r - d) / d; p[o] += dx * f; p[o + 1] += dy * f; p[o + 2] += dz * f; }
      }
    }
    if (col) for (let i = 0; i < N; i++) { if (pin[i]) continue; const o = i * 3, h = col.contact(p[o], p[o + 1], p[o + 2], 0.02); if (h) { p[o] += h.nx * h.d; p[o + 1] += h.ny * h.d; p[o + 2] += h.nz * h.d; for (let k = 0; k < 3; k++) q[o + k] += (p[o + k] - q[o + k]) * 0.5; } }
    this.computeNormals();
  }
  push(c, r, v) { for (let i = 0; i < this.N; i++) { if (this.pin[i]) continue; const o = i * 3, dx = this.p[o] - c[0], dy = this.p[o + 1] - c[1], dz = this.p[o + 2] - c[2], d = Math.hypot(dx, dy, dz); if (d > r) continue; const k = (1 - d / r) / 60; if (typeof v === 'number') { const s = v * k / (d || 1); this.q[o] -= dx * s; this.q[o + 1] -= dy * s; this.q[o + 2] -= dz * s; } else for (let j = 0; j < 3; j++) this.q[o + j] -= v[j] * k; } }
}

// ------------------------------------------------------------------ rendering
let twistTex = null;
function ropeTexture() {
  if (twistTex) return twistTex; const n = 64, d = new Uint8Array(n * n * 4);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const s = Math.sin(((x / n) * 3 + (y / n) * 2) * Math.PI * 2), v = 0.55 + 0.45 * Math.sqrt(Math.abs(s)); const i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = v * 255; d[i + 3] = 255; }
  twistTex = new THREE.DataTexture(d, n, n); twistTex.wrapS = twistTex.wrapT = THREE.RepeatWrapping; twistTex.generateMipmaps = true; twistTex.minFilter = THREE.LinearMipmapLinearFilter; twistTex.magFilter = THREE.LinearFilter; twistTex.needsUpdate = true; return twistTex;
}

const ROPE_KINDS = { rope: { color: 0x8a7a60, radius: 0.018, rough: 0.9 }, cable: { color: 0x151515, radius: 0.012, rough: 0.5, stiffness: 0.3 }, wire: { color: 0x555a5e, radius: 0.008, rough: 0.4, metal: 0.8, stiffness: 0.2 }, chain: { color: 0x4a4a4a, radius: 0.02, rough: 0.45, metal: 0.9 }, hose: { color: 0x202422, radius: 0.035, rough: 0.5, stiffness: 0.6 } };

export function rope(ctx, o = {}) {
  const K = ROPE_KINDS[o.kind] || ROPE_KINDS.rope;
  let srcA = o.a ?? o.from ?? o.pos, srcB = o.b ?? o.to;
  const A = ctx.resolve(srcA) || [0, 0, 0], Bp = srcB != null ? ctx.resolve(srcB) : null;
  const rad = o.radius || o.width || K.radius;
  const sim = new RopeSim(A, Bp || [A[0], A[1] - (o.length || 2), A[2]], { stiffness: K.stiffness, ...o, length: o.length || (Bp ? undefined : 2), radius: rad, pinB: !!Bp });
  if (o.autoLength == null) o = { ...o, autoLength: !o.length };
  const sides = ctx.detail >= 2 ? 6 : 4, sub_ = ctx.detail >= 2 ? 2 : 1, rings = sim.n * sub_ + 1;
  const pos = new Float32Array(rings * (sides + 1) * 3), nor = new Float32Array(pos.length), uv = new Float32Array(rings * (sides + 1) * 2), idx = [];
  for (let i = 0; i < rings; i++) for (let s = 0; s <= sides; s++) { const v = i * (sides + 1) + s; uv[v * 2] = s / sides; uv[v * 2 + 1] = i / (rings - 1) * sim.L / (rad * 12); if (i < rings - 1 && s < sides) idx.push(v, v + sides + 1, v + 1, v + 1, v + sides + 1, v + sides + 2); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  const mat = o.material || new THREE.MeshStandardMaterial({ color: new THREE.Color(...color(o.color ?? K.color)), roughness: K.rough, metalness: K.metal || 0, map: K.metal || o.kind === 'cable' || o.kind === 'hose' ? null : ropeTexture(), side: THREE.DoubleSide });
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.castShadow = !!ctx.R.q?.shadows && rad > 0.01; mesh.name = 'fx:rope'; mesh.userData.fx = true; mesh.userData.noGI = true; mesh.userData.character = false;
  (o.parent || ctx.group).add(mesh);
  let fresh = !(o.a ?? o.from ?? o.pos), t = 0, acc = 0;

  const P = i => { i = clamp(i, 0, sim.n); return [sim.p[i * 3], sim.p[i * 3 + 1], sim.p[i * 3 + 2]]; };
  function build() {
    let T = unit(sub(P(1), P(0))), N = unit(cross(T, Math.abs(T[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    // keep distant lines at least about a pixel wide
    const r = Math.max(rad, ctx.camDist(P(sim.n >> 1)) * ctx.uPx.value * 0.6);
    for (let i = 0; i < rings; i++) {
      const f = i / sub_, k = Math.min(sim.n - 1, Math.floor(f)), u = f - k, p0 = P(k - 1), p1 = P(k), p2 = P(k + 1), p3 = P(k + 2);
      const c = sub_ === 1 ? P(i) : [0, 1, 2].map(j => 0.5 * (2 * p1[j] + (p2[j] - p0[j]) * u + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * u * u + (3 * p1[j] - p0[j] - 3 * p2[j] + p3[j]) * u * u * u));
      T = unit(sub(P(k + 1), P(k)), T); const B = unit(cross(T, N), [1, 0, 0]); N = cross(B, T);
      for (let s = 0; s <= sides; s++) { const a = s / sides * Math.PI * 2, ca = Math.cos(a), sa = Math.sin(a), v = (i * (sides + 1) + s) * 3; for (let j = 0; j < 3; j++) { const n = N[j] * ca + B[j] * sa; nor[v + j] = n; pos[v + j] = c[j] + n * r; } }
    }
    g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
  }
  const settle = n => { for (let i = 0; i < n; i++) sim.step(1 / 60, null, null); sim.q.set(sim.p); };
  if (!fresh) settle(o.settle ?? 60);
  build(); mesh.visible = !fresh;

  const h = {
    object: mesh, sim,
    // Move the ends. Pass null for b to let the end hang free.
    set(a, b) {
      if (a && !Array.isArray(a) && a.isObject3D === undefined && typeof a.x !== 'number' && !a.pos && typeof a !== 'string' && typeof a !== 'function') { Object.assign(o, a); if (a.length) { sim.setLength(a.length); o.autoLength = false; } if (a.slack != null) o.autoLength = true; a = a.a; b = a.b; if (a === undefined && b === undefined) return h; }
      if (a != null) srcA = a; if (b !== undefined) { srcB = b; sim.pinB = b != null; }
      const pa = ctx.resolve(srcA), pb = srcB != null ? ctx.resolve(srcB) : null; if (!pa) return h;
      const jump = len(sub(pa, sim.a)) > Math.max(3, sim.L);
      sim.a = pa; if (pb) sim.b = pb;
      if (o.autoLength && pb) sim.setLength(Math.max(0.1, len(sub(pb, pa)) * (1 + (o.slack ?? 0.03))));
      if (fresh || jump) { sim.place(pa, pb || [pa[0], pa[1] - sim.L, pa[2]]); settle(30); fresh = false; mesh.visible = true; build(); }
      return h;
    },
    at: u => sim.at(u), get end() { return sim.at(1); }, get length() { return sim.L; },
    cut() { sim.pinB = false; srcB = null; }, release() { sim.pinA = false; },
    update(dt) {
      if (fresh) return;
      if (srcA && !Array.isArray(srcA)) sim.a = ctx.resolve(srcA) || sim.a;
      if (srcB && !Array.isArray(srcB) && sim.pinB) sim.b = ctx.resolve(srcB) || sim.b;
      if (dt <= 0) return;
      acc = Math.min(acc + dt, 0.1); const w = vec(o.wind) || ctx.wind, n = Math.ceil(acc / (1 / 60) - 0.01), st = acc / Math.max(1, n);
      for (let i = 0; i < n; i++) { t += st; sim.step(st, w, o.collide === false ? null : ctx.col, t); }
      acc = 0; build();
      if (o.attach?.isObject3D) o.attach.position.fromArray(sim.at(1));
    },
    blast(c, r, f) { for (let i = 0; i <= sim.n; i++) { const d = sub(P(i), c), l = len(d); if (l < r && l > 0) for (let k = 0; k < 3; k++) sim.q[i * 3 + k] -= d[k] / l * f * (1 - l / r) / 60; } },
    remove() { if (h.dead) return; h.dead = true; ctx.untrack(h); mesh.removeFromParent(); g.dispose(); if (!o.material) mat.dispose(); },
  };
  h.dispose = h.remove;
  ctx.track(h, o.persist);
  return h;
}

// ------------------------------------------------------------------ cloth
const texCache = {};
function clothTex(kind) {
  if (texCache[kind]) return texCache[kind];
  const n = 128, d = new Uint8Array(n * n * 4), r = makeRng(kind.length * 7);
  const nz = new Float32Array(16 * 16).map(() => r());
  const vn = (x, y) => { const X = x / 8, Y = y / 8, i = X | 0, j = Y | 0, u = X - i, v = Y - j, g = (a, b) => nz[(b & 15) * 16 + (a & 15)]; return (g(i, j) * (1 - u) + g(i + 1, j) * u) * (1 - v) + (g(i, j + 1) * (1 - u) + g(i + 1, j + 1) * u) * v; };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    let v = 1, a = 1; const m = vn(x, y) * 0.6 + vn(x * 2 % 128 , y * 2 % 128) * 0.4;
    if (kind === 'plastic') { const cr = Math.abs(Math.sin(x * 0.15 + m * 9)) ** 8; v = 0.85 + 0.15 * m; a = 0.55 + 0.45 * Math.max(cr, m * 0.6); }
    else if (kind === 'tarp') { v = 0.8 + 0.2 * m - ((x % 4 === 0 || y % 4 === 0) ? 0.06 : 0); }
    else { v = 0.82 + 0.1 * (((x >> 1) + (y >> 1)) & 1) + 0.08 * m + (r() - 0.5) * 0.05; }
    const i = (y * n + x) * 4; d[i] = d[i + 1] = d[i + 2] = clamp(v) * 255; d[i + 3] = a * 255;
  }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
  return (texCache[kind] = t);
}
export const CLOTH_KINDS = {
  curtain: { color: 0x6a2a24, rough: 0.95, pin: 'top', gather: 0.05, folds: 5, damping: 1.5, drag: 0.8, bend: 0.2, tex: 'weave', sheen: 1 },
  sheet: { color: 0xc8c4b8, rough: 0.95, pin: 'top', damping: 1.0, drag: 1.2, bend: 0.15, tex: 'weave' },
  plastic: { color: 0xd8e4e4, rough: 0.25, pin: 'top', gather: 0.03, folds: 4, damping: 0.8, drag: 2.2, bend: 0.35, gravity: 5, tex: 'plastic', opacity: 0.45 },
  tarp: { color: 0x2c4a6a, rough: 0.6, pin: 'corners', damping: 1.2, drag: 1.4, bend: 0.5, tex: 'tarp', flat: true, fullness: 1.04 },
  flag: { color: 0x883322, rough: 0.9, pin: 'left', damping: 0.6, drag: 1.6, bend: 0.1, tex: 'weave' },
  banner: { color: 0x7a1c1c, rough: 0.9, pin: 'top', damping: 1, drag: 1.2, bend: 0.2, tex: 'weave' },
  awning: { color: 0x5a6a4a, rough: 0.85, pin: 'edges', damping: 1.5, drag: 1, bend: 0.6, tex: 'tarp', flat: true, fullness: 1.03 },
};

export function cloth(ctx, o = {}) {
  const K = { ...(CLOTH_KINDS[o.kind] || CLOTH_KINDS.sheet), ...Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined)) };
  const w = o.w ?? o.width ?? o.size?.[0] ?? 1, h = o.h ?? o.height ?? o.size?.[1] ?? 1;
  const q = ctx.R.q?.cloth ?? 1, maxC = Math.round(TUNE.clothMaxCells * (q >= 2 ? 1.3 : q >= 1 ? 1 : 0.45));
  const dens = o.segments ? o.segments / Math.max(w, h) : Math.min(10, maxC / Math.max(w, h));
  const nx = clamp(Math.round(w * dens), 2, 48), ny = clamp(Math.round(h * dens), 2, 48);
  const yaw = o.yaw || 0, right = o.right ? unit(o.right) : [Math.cos(yaw), 0, -Math.sin(yaw)];
  const flat = o.flat ?? K.flat ?? false;
  let down = o.down ? unit(o.down) : flat ? unit(cross([0, 1, 0], right)) : [0, -1, 0];
  if (o.tilt) down = unit(add(down, [0, -1, 0], o.tilt));
  const normal = unit(cross(right, mul3(down, -1)));
  const c = vec(o.pos) || [0, 0, 0];
  // pos is the centre of the sheet (as with a PlaneGeometry); anchor:'top' makes it the middle of the top edge.
  const origin = o.anchor === 'top' ? add(c, right, -w / 2) : o.anchor === 'corner' ? c : add(add(c, right, -w / 2), down, -h / 2);
  const pinMode = o.pin || K.pin;
  const pinned = typeof pinMode === 'function' ? (i, j, u, v) => pinMode(u, v) : {
    top: (i, j) => j === 0, left: i => i === 0, right: i => i === nx, bottom: (i, j) => j === ny, none: () => false,
    corners: (i, j) => (i === 0 || i === nx) && (j === 0 || j === ny), top2: (i, j) => j === 0 && (i === 0 || i === nx),
    edges: (i, j) => i === 0 || j === 0 || i === nx || j === ny, sides: i => i === 0 || i === nx,
    rings: (i, j) => j === 0 && i % Math.max(1, Math.round(nx / 6)) === 0,
  }[pinMode] || ((i, j) => j === 0);
  const sim = new ClothSim({ nx, ny, w, h, origin, right, down, normal, pinned, gather: K.gather ? K.gather * Math.min(1.5, w / 1.5 + 0.3) : 0, folds: (K.folds || 5) * Math.max(0.5, w / 1.5), gravity: K.gravity, damping: K.damping, drag: K.drag, bend: K.bend, fullness: K.fullness, iterations: q ? TUNE.clothIterations : 3 });

  let mat = o.material;
  if (typeof mat === 'string') mat = ctx.R.material?.(mat);
  const lib = !!mat?.userData?.mx && !!ctx.R.cloneMaterial, own = !mat || lib;
  if (lib) { mat = adoptMaterial(ctx, mat); mat.side = THREE.DoubleSide; }
  const su = !lib && (o.map || o.material) ? 1 : w, sv = !lib && (o.map || o.material) ? 1 : h;
  const W = nx + 1, idx = [], uv = new Float32Array(sim.N * 2);
  for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) { const v = j * W + i; uv[v * 2] = i / nx * su; uv[v * 2 + 1] = (1 - j / ny) * sv; if (i < nx && j < ny) idx.push(v, v + W, v + 1, v + 1, v + W, v + W + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(sim.p, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(sim.nrm, 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
  if (!mat) {
    const col = new THREE.Color(...color(K.color)), tr = K.opacity != null && K.opacity < 1;
    const P = { color: col, roughness: K.rough, map: o.map || clothTex(K.tex), side: THREE.DoubleSide, transparent: tr, opacity: tr ? K.opacity : 1, depthWrite: !tr };
    mat = ctx.detail >= 2 && !tr ? new THREE.MeshPhysicalMaterial({ ...P, sheen: K.sheen ?? 0.5, sheenRoughness: 0.6, sheenColor: col.clone().lerp(new THREE.Color(1, 1, 1), 0.4) }) : new THREE.MeshStandardMaterial(P);
    if (tr) { mat.forceSinglePass = true; ctx.reflective(mat, 1); }
  }
  const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.name = 'fx:cloth'; mesh.userData.fx = true; mesh.userData.noGI = true; mesh.userData.character = false;
  mesh.castShadow = !!ctx.R.q?.shadows && !mat.transparent; mesh.receiveShadow = true;
  (o.parent || ctx.group).add(mesh);
  const center = add(add(origin, right, w / 2), down, h / 2), reach = Math.hypot(w, h) / 2 + 0.5;
  let t = ctx.rng() * 10, acc = 0; const st = { wind: o.wind };
  const windNow = () => { const w0 = st.wind ?? null; if (typeof w0 === 'number') return add(mul3(normal, w0), right, w0 * 0.3); return vec(w0) || (len(ctx.wind) > 0.01 ? ctx.wind : mul3(add(normal, right, 0.4), o.breeze ?? 0.5)); };
  const simulate = q > 0 || o.always;
  for (let i = 0; i < (o.settle ?? (simulate ? 40 : 20)); i++) sim.step(1 / 30, windNow(), t += 1 / 30, null, null);

  const hd = {
    object: mesh, sim, material: mat,
    set(p = {}) { Object.assign(st, p); if (p.visible !== undefined) mesh.visible = p.visible; if (p.color != null && mat.color) mat.color.setRGB(...color(p.color)); return hd; },
    push(pos, radius = 1, v = 3) { sim.push(vec(pos) || center, radius, v); return hd; },
    blast(c0, r, f) { if (len(sub(c0, center)) < r + reach) sim.push(c0, r, f); },
    // Release pinned points: all, or those matching fn(u, v).
    unpin(fn) { for (let j = 0; j <= ny; j++) for (let i = 0; i <= nx; i++) if (!fn || fn(i / nx, j / ny)) sim.pin[j * W + i] = 0; hd.loose = true; return hd; },
    // Cut a hole / tear around a world point.
    tear(pos, r = 0.3) {
      const p = vec(pos), keep = [], I = g.index.array, near = i => Math.hypot(sim.p[i * 3] - p[0], sim.p[i * 3 + 1] - p[1], sim.p[i * 3 + 2] - p[2]) < r;
      for (let i = 0; i < I.length; i += 3) if (!(near(I[i]) || near(I[i + 1]) || near(I[i + 2]))) keep.push(I[i], I[i + 1], I[i + 2]);
      for (let m = 0; m < sim.alive.length; m++) if (near(sim.C[m * 4]) || near(sim.C[m * 4 + 1])) sim.alive[m] = 0;
      g.setIndex(keep); return hd;
    },
    reset() { sim.p.set(sim.rest); sim.q.set(sim.rest); sim.computeNormals(); g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true; },
    update(dt) {
      if (dt <= 0 || !mesh.visible || (!simulate && !hd.loose)) return;
      const d = ctx.camDist(center); if (d > (o.range || 50)) return;
      acc += dt; const stepT = d > 20 ? 1 / 30 : 1 / 60; if (acc < stepT * 0.99 && !(ctx.timeScale < 0.9)) return;
      const n = clamp(Math.round(acc / stepT), 1, 3), s = Math.min(acc, 0.1) / n; acc = 0;
      const bodies = o.collide === false ? null : ctx.bodiesNear(center, reach);
      for (let i = 0; i < n; i++) sim.step(s, windNow(), t += s, bodies, o.world || hd.loose ? ctx.col : null);
      g.attributes.position.needsUpdate = g.attributes.normal.needsUpdate = true;
    },
    remove() { if (hd.dead) return; hd.dead = true; ctx.untrack(hd); mesh.removeFromParent(); g.dispose(); if (own) { ctx.reflMats.delete(mat); mat.dispose(); } },
  };
  hd.dispose = hd.remove;
  ctx.track(hd, o.persist);
  return hd;
}
const mul3 = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
