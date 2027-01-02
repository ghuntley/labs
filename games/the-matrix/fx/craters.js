// Craters in masonry. A block (a pillar or a wall panel) carries a depth field over its faces;
// every hit knocks out angular flakes, neighbouring craters merge, and corners break away. On
// walls that cannot be carved, craters are laid over the surface and given depth by parallax.
import * as THREE from '../vendor/three.module.min.js';
import { TUNE } from './tuning.js';
import { patch, adoptMaterial } from './materials.js';
import { loadRaw } from './textures.js';
import { pending } from './offscreen.js';
import { baseColor } from './destruct.js';
import { STONE_N, STONE_H, STONE_B } from './stonemap.js';
import { SURF, surfaceOf, vec, unit, color, clamp, smooth, makeRng, hashStr, basis, add } from './util.js';

const EDGE = 0.25;   // reach of the stored distance to the outline of a break, metres
const TILE_M = 1.6; // metres covered by one repeat of the stone textures

// ------------------------------------------------------------------ fracture pattern
// The relief of the stone textures at low resolution, so the carved field and its shading agree.
const NZ = STONE_N, PAT_M = TILE_M;
let pattern = null;
function flakes() {
  if (pattern) return pattern;
  const dec = s => { const b = atob(s), o = new Float32Array(b.length); for (let i = 0; i < b.length; i++) o[i] = (b.charCodeAt(i) / 255 - 0.5) * 2.5; return o; };
  return (pattern = { res: dec(STONE_B), rel: dec(STONE_H) });
}
const pat = (F, x, y) => {
  const fx = x / PAT_M * NZ - 0.5, fy = y / PAT_M * NZ - 0.5, i = Math.floor(fx), j = Math.floor(fy), u = fx - i, v = fy - j;
  const i0 = ((i % NZ) + NZ) % NZ, i1 = (i0 + 1) % NZ, j0 = (((j % NZ) + NZ) % NZ) * NZ, j1 = (((j + 1) % NZ + NZ) % NZ) * NZ;
  const a = F[j0 + i0] + (F[j0 + i1] - F[j0 + i0]) * u, b = F[j1 + i0] + (F[j1 + i1] - F[j1 + i0]) * u; return a + (b - a) * v;
};

// Splits [0, len] at the given cuts and each span into cells of about `cell`.
function axis(len, cuts, cell, step = 1) {
  const c = [0, ...[...(cuts || [])].filter(v => v > cell * 0.5 && v < len - cell * 0.5).sort((a, b) => a - b), len];
  const at = [0], spans = [];
  for (let s = 0; s < c.length - 1; s++) {
    const L = c[s + 1] - c[s]; if (L < 1e-4) continue;
    const n = Math.max(1, Math.round(L / cell / step)) * step, i0 = at.length - 1;
    for (let i = 1; i <= n; i++) at.push(c[s] + L * i / n);
    spans.push([i0, i0 + n]);
  }
  return { at, spans };
}
const nearest = (at, v) => { let lo = 0, hi = at.length - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (at[m] <= v) lo = m; else hi = m; } return v - at[lo] < at[hi] - v ? lo : hi; };

// ------------------------------------------------------------------ depth field
// Pure geometry of a carved block. Local frame: a box stands on the origin; a wall is centred on
// the origin and faces +Z. Columns run around the perimeter (box) or across (wall).
// `cuts` {u: [[...] per face], v: [...]} puts grid lines on the joints between slabs.
export class CarveField {
  constructor({ shape = 'box', size = [1, 3, 1], depth, cell = 0.04, seed = 1, cuts = null, foot = 0.25, step = 1 }) {
    this.step = step;
    this.box = shape !== 'wall'; this.size = size;
    const [w, h, d] = size;
    this.hx = w / 2; this.hz = (this.box ? d : 0) / 2; this.h = h; this.y0 = this.box ? 0 : -h / 2;
    this.max = depth || (this.box ? Math.min(0.25, Math.min(w, d) * 0.2) : 0.12);
    this.per = this.box ? 2 * (w + d) : w; this.cell = cell; this.foot = foot; this.lip = Math.min(0.02, this.max * 0.22);
    this.faces = this.box ? [
      { o: [-this.hx, this.hz], t: [1, 0], n: [0, 1], len: w }, { o: [this.hx, this.hz], t: [0, -1], n: [1, 0], len: d },
      { o: [this.hx, -this.hz], t: [-1, 0], n: [0, -1], len: w }, { o: [-this.hx, -this.hz], t: [0, 1], n: [-1, 0], len: d },
    ] : [{ o: [-this.hx, 0], t: [1, 0], n: [0, 1], len: w }];
    let s = 0, col = 0;
    this.faces.forEach((f, k) => { const A = axis(f.len, cuts?.u?.[k], cell, step); f.k = k; f.s = s; f.c0 = col; f.at = A.at; f.spans = A.spans; f.n0 = A.at.length - 1; s += f.len; col += f.n0; });
    const V = axis(h, cuts?.v, cell, step); this.vs = V.at; this.rows = V.spans;
    this.nu = this.box ? col : col + 1; this.nv = V.at.length;
    const N = this.N = this.nu * this.nv;
    this.d = new Float32Array(N); this.w = new Float32Array(N); this.e = new Float32Array(N).fill(-EDGE);
    this.cx = new Float32Array(this.nu); this.cz = new Float32Array(this.nu); this.cs = new Float32Array(this.nu); this.cf = new Uint8Array(this.nu);
    for (const f of this.faces) for (let i = 0; i < f.n0 + (this.box ? 0 : 1); i++) {
      const u = f.at[i], c = f.c0 + i; this.cx[c] = f.o[0] + f.t[0] * u; this.cz[c] = f.o[1] + f.t[1] * u; this.cs[c] = f.s + u; this.cf[c] = f.k;
    }
    this.R = this.box ? Math.min(this.max * 1.3, Math.min(this.hx, this.hz) * 0.9) : 0;
    this.rng = makeRng(seed * 7919 + 13); this.seed = seed;
    this.off = [(seed * 0.618) % 1 * PAT_M, (seed * 0.377) % 1 * PAT_M];
    const F = flakes(); this.res = new Float32Array(N); this.rel = new Float32Array(N);
    const k = this.tk = this.box ? Math.max(1, Math.round(this.per / PAT_M)) * PAT_M / this.per : 1;
    for (let j = 0; j < this.nv; j++) for (let i = 0; i < this.nu; i++) {
      const x = this.cs[i] * k + this.off[0], y = this.vs[j] + this.off[1], q = j * this.nu + i;
      this.res[q] = pat(F.res, x, y); this.rel[q] = pat(F.rel, x, y);
    }
    this.hits = 0; this.touch();
  }
  // Nearest point on the surface: {s, v, dist, n, x, z, f}.
  locate(p) {
    let best = null;
    for (const f of this.faces) {
      const rx = p[0] - f.o[0], rz = p[2] - f.o[1], u = clamp(rx * f.t[0] + rz * f.t[1], 0, f.len), off = rx * f.n[0] + rz * f.n[1];
      const qx = f.o[0] + f.t[0] * u, qz = f.o[1] + f.t[1] * u, v = clamp(p[1] - this.y0, 0, this.h);
      const dist = Math.hypot(p[0] - qx, p[2] - qz, p[1] - this.y0 - v);
      if (!best || dist < best.dist - 1e-6 || (Math.abs(dist - best.dist) < 1e-6 && off > best.off)) best = { s: f.s + u, v, dist, off, n: [f.n[0], 0, f.n[1]], x: qx, z: qz, f, u };
    }
    return best;
  }
  colAt(s) {
    if (this.box) s = ((s % this.per) + this.per) % this.per;
    let f = this.faces[0]; for (const g of this.faces) if (s >= g.s) f = g;
    const i = f.c0 + nearest(f.at, s - f.s); return this.box ? i % this.nu : Math.min(i, this.nu - 1);
  }
  index(s, v) { return nearest(this.vs, v) * this.nu + this.colAt(s); }
  depthAt(p) { const L = this.locate(p); return this.shown(this.d[this.index(L.s, L.v)]); }
  point(s, v) { const c = this.colAt(s); return [this.cx[c], this.y0 + v, this.cz[c]]; }
  shown(d) { return d < this.max ? d : this.max; }

  // Knocks one crater out at a local point. Large ones come away as a few overlapping flakes.
  // Returns the volume removed (m^3, roughly).
  carve(p, radius, depth, o = {}) {
    const L = this.locate(p), r = this.rng;
    // near a corner stone gives way more easily on both faces
    let corner = 0;
    if (this.box) { const ex = Math.min(L.u, L.f.len - L.u); corner = 1 - smooth(0, Math.max(radius, 0.1), ex); }
    let vol = 0;
    const parts = radius > 0.12 ? Math.min(4, 2 + Math.floor(radius / 0.1)) : 1, st = o.stretch || 1;
    for (let i = 0; i < parts; i++) {
      const main = i === 0, a = r() * 6.283, off = main ? 0 : radius * r.range(0.35, 0.7);
      const rr = parts === 1 ? radius : radius * (main ? 0.85 : r.range(0.45, 0.65));
      vol += this.flake(L, corner, Math.cos(a) * off, Math.sin(a) * off * st, Math.max(rr, this.cell * 2.5), depth * (1 + corner * 0.3) * (main ? 1 : r.range(0.5, 0.8)), o);
    }
    this.hits++; this.dirty = true;
    return vol;
  }
  // One flake: an angular outline around a shallow, off-centre scoop. Overlapping flakes wear the
  // stone deeper, and the relief of the scanned stone shows through wherever it is worn.
  flake(L, corner, ou, ov, rad, depth, o) {
    const r = this.rng, stretch = o.stretch || 1, wrap = 1 - 0.25 * corner;
    const K = 5 + r.int(3), rot = r() * 6.283, asp = r.range(0.72, 1.0), ca = Math.cos(rot), sa = Math.sin(rot);
    const pl = new Float32Array(K * 4), ax = r.sym(0.3) * rad, ay = r.sym(0.3) * rad;
    for (let k = 0; k < K; k++) {
      const a = (k + r.sym(0.25)) * 6.2832 / K, c = Math.cos(a), s = Math.sin(a), d = rad * r.range(0.75, 1.05);
      pl[k * 4] = c; pl[k * 4 + 1] = s; pl[k * 4 + 2] = d;
      pl[k * 4 + 3] = 1 / (Math.max(0.4 * rad, d - (ax * c + ay * s)) * r.range(0.9, 1.3));
    }
    const rag = Math.min(0.03, rad * 0.22), halo = Math.min(EDGE, 0.06 + rad * 0.6);
    const bound = rad * 1.2, ext = bound + halo + rag * 1.3, extV = ext * stretch;
    const j0 = nearest(this.vs, L.v + ov - extV), j1 = nearest(this.vs, L.v + ov + extV);
    if (j0 < this.j0) this.j0 = j0; if (j1 > this.j1) this.j1 = j1;
    const area = this.cell * this.cell, max = this.max, lip = Math.min(this.lip, depth * 0.4), body = Math.max(depth - lip, 0.004);
    const relief = Math.min(0.03, max * 0.2), merge = 0.55 * (o.merge ?? 1);
    const hold = this.box ? 0.25 : 0.1, inset = this.box ? 0.12 : 0.05, K4 = K * 4, ramp = this.cell * 0.8, hs = EDGE / halo;
    const D = this.d, W = this.w, E = this.e, RES = this.res, REL = this.rel, half = this.per / 2;
    const span = Math.min(this.nu, Math.ceil(ext / wrap / this.cell * 1.3) * 2 + 3), c0 = this.colAt(L.s + ou / wrap);
    let vol = 0;
    for (let n = 0; n < span; n++) {
      let i = c0 + n - (span >> 1);
      if (this.box) i = ((i % this.nu) + this.nu) % this.nu; else if (i < 0 || i >= this.nu) continue;
      // measured along the unfolded surface, so a blow near a corner wraps round it
      let ds = this.cs[i] - L.s; if (this.box) { if (ds > half) ds -= this.per; else if (ds < -half) ds += this.per; }
      const u0 = ds * wrap - ou; if (u0 > ext || u0 < -ext) continue;
      const side = this.box ? 1e9 : Math.min(this.cs[i], this.per - this.cs[i]);
      for (let j = j0; j <= j1; j++) {
        const y = this.vs[j], v0 = (y - L.v - ov) / stretch;
        const U = u0 * ca + v0 * sa, V = (v0 * ca - u0 * sa) / asp;
        let e = bound - Math.sqrt(U * U + V * V);
        if (e < -halo - rag * 1.3) continue;
        let t = e / rad * 1.6;
        for (let k = 0; k < K4; k += 4) { const m = pl[k + 2] - (U * pl[k] + V * pl[k + 1]); if (m < e) e = m; const tm = m * pl[k + 3]; if (tm < t) t = tm; }
        if (e < -halo - rag * 1.3) continue;
        const q = j * this.nu + i;
        e += clamp(RES[q], -1.3, 1.3) * rag;
        // hold back at the foot, the head and the edges of a panel
        const lim = this.box ? Math.min(y + this.foot, this.h - y) : Math.min(y, this.h - y, side);
        if (lim - inset < e) e = lim - inset;
        const es = e < 0 ? e * hs : e;
        if (es < -EDGE) continue;
        if (es > E[q]) E[q] = es < EDGE ? es : EDGE;
        if (e <= 0) continue;
        t = t < 0 ? 0 : t > 1.2 ? 1.2 : t;
        t = lip + body * t * (1.5 - 0.5 * t);
        const keep = lim < inset + hold ? smooth(inset * 0.5, inset + hold, lim) : 1;
        t *= keep;
        const w0 = W[q], hi = t > w0 ? t : w0, lo = t > w0 ? w0 : t;
        const w1 = hi + lo * merge * Math.max(0, 1 - hi / max);
        W[q] = w1;
        const E0 = E[q], edge = E0 < ramp ? E0 / ramp : 1, amp = Math.min(relief, w1 * 0.45);
        let nd = (w1 - REL[q] * amp) * edge;
        if (nd < 0.002) nd = 0.002; if (nd > max) nd = max;
        const old = D[q];
        if (nd > old) { vol += (nd - old) * area; D[q] = nd; }
      }
    }
    return vol;
  }
  // Position of a vertex once carved. Near a corner both faces give way together.
  place(i, j, d, out) {
    const x = this.cx[i], z = this.cz[i];
    out[1] = this.y0 + this.vs[j];
    if (!this.box) { out[0] = x; out[2] = -d; return out; }
    // Away from a corner a vertex sinks straight in; toward it, both axes give way so the corner
    // itself recedes along the diagonal. The sideways share falls off quickly to keep faces from shearing.
    const R = this.R, f = this.faces[this.cf[i]], wx = clamp((Math.abs(x) - (this.hx - R)) / R), wz = clamp((Math.abs(z) - (this.hz - R)) / R), k = Math.min(d, R * 0.8);
    const kx = f.n[0] ? wx : wx * wx, kz = f.n[1] ? wz : wz * wz;
    out[0] = x - Math.sign(x) * k * kx; out[2] = z - Math.sign(z) * k * kz;
    return out;
  }
  touch() { this.dirty = true; this.j0 = 0; this.j1 = this.nv - 1; }
  reset() { this.d.fill(0); this.w.fill(0); this.e.fill(-EDGE); this.hits = 0; this.touch(); this.rng.seed(this.seed * 7919 + 13); }
  // Share of the surface that is broken.
  get coverage() { let n = 0; for (let i = 0; i < this.N; i++) if (this.d[i] > 0.005) n++; return n / this.N; }
}

// The craters a block shows at each level of damage, in the order they appear.
// o.band [lo, hi] heights; o.facing [x, z] in local space: the side most fire comes from.
export function damagePlan(F, seed, o = {}) {
  const r = makeRng(seed), plan = [], band = o.band || (F.box ? [Math.min(0.55, F.h * 0.2), Math.min(F.h - 0.35, 2.9)] : [F.h * 0.15, F.h * 0.85]);
  const area = F.per * Math.max(0.3, band[1] - band[0]), scale = clamp(Math.sqrt(area / 12), 0.6, 1.3);
  const clusters = Math.max(2, Math.round(area / (F.box ? 2.4 : 2.0)));
  const weight = f => (o.facing && F.box ? 0.3 + Math.max(0, f.n[0] * o.facing[0] + f.n[1] * o.facing[1]) * 1.4 + 0.4 * Math.abs(f.n[0] * o.facing[1] - f.n[1] * o.facing[0]) : 1);
  const W = F.faces.map(weight), tot = W.reduce((a, b) => a + b, 0);
  const pickFace = () => { let v = r() * tot; for (let i = 0; i < W.length; i++) { v -= W[i]; if (v <= 0) return F.faces[i]; } return F.faces[0]; };
  const C = [], used = new Set();
  for (let i = 0; i < clusters; i++) {
    // most damage gathers on corners, where stone breaks away most easily
    let f = pickFace(), s;
    if (F.box && r() < 0.75) {
      let c = (f.k + (r() < 0.5 ? 0 : 1)) % 4; if (used.has(c) && used.size < 4 && r() < 0.6) { f = pickFace(); c = (f.k + (r() < 0.5 ? 0 : 1)) % 4; }
      used.add(c); s = F.faces[c].s + r.sym(0.08);
    } else s = f.s + f.len * r.range(0.2, 0.8);
    C.push({ s, v: band[0] + (band[1] - band[0]) * (0.15 + 0.7 * ((i * 0.618 + r() * 0.3) % 1)), at: (i / clusters) * 0.6, k: r.range(0.8, 1.25) });
  }
  const n = Math.round(clamp(area * (F.box ? 5 : 7), 12, 90));
  for (let i = 0; i < n; i++) {
    const at = (i + 0.5) / n, open = C.filter(c => c.at <= at + 0.05), c = r.pick(open.length ? open : C);
    const lone = r() < 0.1, grow = clamp((at - c.at) * 2.2), f = pickFace();
    const s = lone ? f.s + r() * f.len : c.s + (r.sym(1) + r.sym(1)) * (0.06 + 0.15 * grow) * scale * c.k;
    const v = clamp(lone ? r.range(band[0], band[1]) : c.v + (r.sym(1) + r.sym(1)) * (0.1 + 0.38 * grow) * scale * c.k, band[0] * 0.7, Math.min(F.h - 0.15, band[1] + 0.15));
    const big = !lone && r() < 0.2 + grow * 0.35;
    const rad = (big ? r.range(0.18, 0.3) : r.range(0.08, 0.15)) * scale * (0.85 + 0.3 * grow);
    const P = (s, v) => F.point(F.box ? s : clamp(s, 0.15, F.per - 0.15), v);
    plan.push({ at, p: P(s, v), r: rad, d: Math.min(F.max * 0.7, 0.015 + rad * r.range(0.3, 0.45)), stretch: r.range(0.9, 1.35) });
    // stray rounds pit the stone around the main breaks
    if (r() < 0.6) { const a = r() * 6.283, o = rad * r.range(1.2, 2.2), pr = r.range(0.035, 0.06); plan.push({ at, p: P(s + Math.cos(a) * o, clamp(v + Math.sin(a) * o * 1.3, 0.2, F.h - 0.15)), r: pr, d: pr * 0.5, stretch: 1 }); }
  }
  return plan;
}

// ------------------------------------------------------------------ material
// Albedo of freshly broken material where nothing is known of the cladding.
const INNER = { stone: [0.3, 0.31, 0.3], concrete: [0.3, 0.3, 0.285], brick: [0.36, 0.15, 0.09], plaster: [0.62, 0.6, 0.55], tile: [0.42, 0.4, 0.37] };
const lumOf = c => c[0] * 0.2126 + c[1] * 0.7152 + c[2] * 0.0722;
// Broken stone keeps the hue of its face and turns chalky.
export function interiorOf(surf, clad) {
  const base = INNER[surf] || INNER.concrete;
  if (!clad || surf === 'brick' || surf === 'tile') return base;
  const l = Math.max(lumOf(clad), 0.01), want = surf === 'plaster' ? clamp(l * 1.15, 0.35, 0.7) : clamp(l * 2.6, 0.2, 0.42);
  return clad.map(v => (0.35 + 0.65 * clamp(v / l, 0.6, 1.5)) * want);
}

const COMMON = /* glsl */`
uniform sampler2D tInC; uniform sampler2D tInN;
`;
const PARS = COMMON + /* glsl */`
uniform sampler2D tField; uniform vec2 uFieldPx;
uniform vec3 uInCol; uniform vec4 uIn;  // bump, grain, dust, strength of the per-pixel slope
uniform vec4 uIn2;                      // seam width, outline breakup, cracks, baked shading
varying vec4 vF;    // field uv, depth range, field texel in metres
varying vec2 vM; varying vec4 vSlab; varying vec3 vFT; varying vec3 vFN;
float fxEdge(float g) { return (g * 2.0 - 1.0) * ${EDGE.toFixed(3)}; }
`;
// field: depth, distance inside the outline, openness, light from above
const SURF_GLSL = /* glsl */`
float fxAO = 1.0, fxCut = 0.0, fxSpec = 1.0;
{
  vec3 fxP = -vViewPosition;
  vec2 iuv = vM * ${(1 / TILE_M).toFixed(4)};
  vec2 gx = dFdx(iuv), gy = dFdy(iuv);
  vec3 N0 = normalize(vFN), T0 = normalize(vFT), B0 = cross(N0, T0);
  float px = max(length(gx), length(gy)) * ${TILE_M.toFixed(3)};
  // joints between slabs
  if (uIn2.x > 0.0 && vSlab.z < 90.0) {
    vec2 lo = vSlab.xy, hi = vSlab.zw - vSlab.xy;
    float sd = min(min(lo.x, lo.y), min(hi.x, hi.y));
    float w = max(uIn2.x, px * 0.75);
    float seam = (1.0 - smoothstep(w * 0.4, w * 1.3, sd)) * min(1.0, uIn2.x * 1.6 / w);
    diffuseColor.rgb *= 1.0 - seam * 0.75;
    roughnessFactor = mix(roughnessFactor, 0.8, seam);
    vec2 bev = vec2((1.0 - smoothstep(0.0, 0.012, lo.x)) - (1.0 - smoothstep(0.0, 0.012, hi.x)), (1.0 - smoothstep(0.0, 0.012, lo.y)) - (1.0 - smoothstep(0.0, 0.012, hi.y)));
    normal = normalize(normal - (T0 * bev.x + B0 * bev.y) * 0.5 * (1.0 - smoothstep(0.004, 0.012, px)));
  }
  vec4 F = vF.x < 0.0 ? vec4(0.0) : textureLod(tField, vF.xy, 0.0);
  if (F.g > 0.004) {
    vec3 c0 = textureGrad(tInC, iuv, gx, gy).rgb;
    float brk = textureGrad(tInC, iuv * 0.61 + 0.37, gx * 0.61, gy * 0.61).g;
    float e0 = fxEdge(F.g);
    float e = e0 + 0.006 + ((c0.g - 0.5) * 0.8 + (brk - 0.5) * 0.4) * uIn2.y * smoothstep(-0.24, -0.15, e0);
    float aa = max(px * 0.8, 0.0015);
    fxCut = smoothstep(-aa, aa, e);
    // powder and hairline cracks on the cladding around a break
    float near = clamp(1.0 + e / 0.24, 0.0, 1.0);
    float dustN = textureGrad(tInN, iuv * vec2(0.9, 0.35) + 0.11, gx * 0.9, gy * 0.9).z;
    float dustK = smoothstep(0.2, 1.1, near + (dustN - 0.5) * 0.9) * uIn.z * smoothstep(0.0, 0.3, near);
    float crack = smoothstep(0.3, 0.75, c0.b) * smoothstep(0.45, 0.9, near + (brk - 0.5) * 0.5) * uIn2.z * smoothstep(0.0, 0.3, near);
    diffuseColor.rgb = mix(diffuseColor.rgb, uInCol * 0.85, dustK);
    diffuseColor.rgb *= (1.0 - crack * 0.6) * (1.0 - 0.45 * smoothstep(-0.012, 0.0, e));
    roughnessFactor = mix(roughnessFactor, 0.9, max(dustK, crack));
    metalnessFactor *= 1.0 - dustK;
    fxSpec = 1.0 - dustK * 0.6;
    if (fxCut > 0.0) {
      // slope of the hollow, read per pixel so creases stay sharp
      float sp = clamp(px / vF.w, 0.6, 1.0); vec2 o = uFieldPx * sp;
      float dl = textureLod(tField, vF.xy - vec2(o.x, 0.0), 0.0).r, dr = textureLod(tField, vF.xy + vec2(o.x, 0.0), 0.0).r;
      float dd = textureLod(tField, vF.xy - vec2(0.0, o.y), 0.0).r, du = textureLod(tField, vF.xy + vec2(0.0, o.y), 0.0).r;
      vec2 sl = clamp(vec2(dr - dl, du - dd) * vF.z / (2.0 * sp * vF.w), -2.5, 2.5);
      vec3 bN = normalize(mix(N0, nonPerturbedNormal, 0.35) + (T0 * sl.x + B0 * sl.y) * uIn.w);
      vec3 tn = textureGrad(tInN, iuv, gx, gy).xyz;
      float al = c0.r, broad = textureGrad(tInN, iuv * 0.23 + 0.53, gx * 0.23, gy * 0.23).z;
      vec2 a = (tn.xy * 2.0 - 1.0) * uIn.x;
      vec3 iN = normalize(bN + (T0 * a.x + B0 * a.y) / max(sqrt(max(1.0 - dot(a, a), 0.0)), 0.45));
      float shade = clamp(1.0 + (F.a - 0.5) * uIn2.w, 0.3, 1.7);
      vec3 inner = uInCol * clamp(1.0 + (al - 0.5) * uIn.y, 0.15, 2.0) * (0.85 + 0.3 * broad) * shade;
      // the freshly broken lip of the cladding is paler
      inner *= 1.0 + 0.25 * (1.0 - smoothstep(0.0, 0.02, e0));
      diffuseColor.rgb = mix(diffuseColor.rgb, inner, fxCut);
      roughnessFactor = mix(roughnessFactor, 0.88, fxCut);
      metalnessFactor *= 1.0 - fxCut;
      normal = normalize(mix(normal, iN, fxCut));
      fxAO = mix(1.0, F.b, fxCut);
      fxSpec = mix(fxSpec, 0.5, fxCut);
    }
  }
}
#ifdef MX_LIB
mxAO = mix(mxAO, 1.0, fxCut);
#endif
`;
const AO_GLSL = /* glsl */`
reflectedLight.indirectDiffuse *= fxAO; reflectedLight.indirectSpecular *= fxAO * fxSpec; reflectedLight.directDiffuse *= mix(1.0, fxAO, 0.6); reflectedLight.directSpecular *= fxAO * fxSpec;
`;

// A private copy of the cladding, keeping any shader hook its author gave it but not the
// renderer's wrapper around that hook.
function adopt(ctx, src) {
  if (!src?.isMeshStandardMaterial || src.transparent) return null;
  const lib = src.userData?.mx;
  if (lib) return lib.kind === 'std' && ctx.R.cloneMaterial ? adoptMaterial(ctx, src) : null;
  const m = src.clone(), base = THREE.Material.prototype;
  let fn = src.onBeforeCompile, key = src.customProgramCacheKey;
  for (const s of Object.getOwnPropertySymbols(src)) { const h = src[s]; if (h && h.fn && h.fn === fn) { fn = h.inner; key = h.innerKey; break; } }
  if (fn && fn !== base.onBeforeCompile) { m.onBeforeCompile = fn; m.customProgramCacheKey = key && key !== base.customProgramCacheKey ? key : () => fn.toString(); }
  else { m.onBeforeCompile = base.onBeforeCompile; m.customProgramCacheKey = base.customProgramCacheKey; }
  m.lightMap = null; delete m.userData.sunBaked;
  return m;
}

function craterMaterial(sys, src, o, surf) {
  const ctx = sys.ctx;
  let m = adopt(ctx, src);
  const clad = o.color != null ? color(o.color) : src ? baseColor(src, surf) : null;
  if (!m) { m = new THREE.MeshStandardMaterial({ roughness: surf === 'stone' ? 0.45 : 0.85, metalness: 0 }); const c = clad || SURF[surf].chip.map(v => v * 0.5); m.color.setRGB(c[0], c[1], c[2]); }
  else if (o.color != null) m.color.setRGB(clad[0], clad[1], clad[2]);
  if (m.userData.mx) { const P = m.userData.mx.P; P[15] = 0; if (o.uvScale) P[0] = P[1] = o.uvScale; }
  else m.userData.finish = false;
  m.vertexColors = !!o.tinted; m.side = THREE.FrontSide; m.flatShading = false;
  const inner = o.interior != null ? color(o.interior) : interiorOf(surf, clad);
  const A = sys.atlas();
  const U = { tInC: sys.U.tInC, tInN: sys.U.tInN, tField: A.u, uFieldPx: A.px, uInCol: { value: new THREE.Vector3(...inner) },
    uIn: { value: new THREE.Vector4(TUNE.craterBump, TUNE.craterGrain, o.dust ?? TUNE.craterDust, TUNE.craterFacets) },
    uIn2: { value: new THREE.Vector4(o.seam ?? 0.005, TUNE.craterBreakup, surf === 'brick' ? 0.3 : 0.8, TUNE.craterShade) } };
  const V = 'varying vec4 vF; varying vec2 vM; varying vec4 vSlab; varying vec3 vFT; varying vec3 vFN;\n';
  patch(m, 'crater', sh => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec4 aF; attribute vec2 aM; attribute vec4 aSlab; attribute vec2 aT;\n' + V + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvF = aF; vM = aM; vSlab = aSlab; vFT = normalMatrix * vec3(aT.x, 0.0, aT.y); vFN = normalMatrix * vec3(-aT.y, 0.0, aT.x);');
    let fs = sh.fragmentShader.replace(/void\s+main\s*\(\s*\)\s*\{/, s => PARS + '\n' + s);
    const at = ['#include <lights_physical_fragment>', '#include <emissivemap_fragment>'].find(k => fs.includes(k));
    if (at) {
      fs = fs.replace(at, () => SURF_GLSL + '\n' + at);
      fs = fs.replace('#include <lights_fragment_end>', () => '#include <lights_fragment_end>\n' + AO_GLSL);
    }
    sh.fragmentShader = fs;
  });
  m.fxU = U;
  return m;
}

// One texture shared by every block, holding their depth fields side by side.
class Atlas {
  constructor(w, h) {
    this.w = w; this.h = h; this.data = new Uint8Array(w * h * 4);
    const t = this.tex = new THREE.DataTexture(this.data, w, h, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true;
    this.u = { value: t }; this.px = { value: new THREE.Vector2(1 / w, 1 / h) };
    this.x = 0; this.y = 0; this.row = 0; this.free = []; this.used = 0;
  }
  take(w, h) {
    const i = this.free.findIndex(s => s.w === w && s.h === h); if (i >= 0) { this.used++; return this.free.splice(i, 1)[0]; }
    if (w > this.w) return null;
    if (this.x + w > this.w) { this.x = 0; this.y += this.row; this.row = 0; }
    if (this.y + h > this.h) return null;
    const s = { x: this.x, y: this.y, w, h }; this.x += w; this.row = Math.max(this.row, h); this.used++; return s;
  }
  give(s) { if (!s) return; this.free.push(s); if (--this.used <= 0) { this.used = 0; this.x = this.y = this.row = 0; this.free.length = 0; } }
}

// ------------------------------------------------------------------ reading slabs off a mesh
// Finds the flat rectangular slabs on each face of a cladding mesh, with the mapping of their
// texture, so a carved stand-in looks the same until it is hit. `toLocal` maps mesh space to the
// block's frame. Returns {cuts, slabs: [[{u0,u1,v0,v1,uv(6),tint}]] per face} or null.
export function readSlabs(geo, F, toLocal = p => p, dirLocal = n => n) {
  const P = geo.attributes.position, Nn = geo.attributes.normal, UV = geo.attributes.uv, C = geo.attributes.color;
  if (!P || !Nn || !UV) return null;
  const idx = geo.index ? geo.index.array : null, count = idx ? idx.length : P.count;
  if (count > 60000) return null;
  const per = F.faces.map(() => []);
  const vert = i => ({ p: toLocal([P.getX(i), P.getY(i), P.getZ(i)]), uv: [UV.getX(i), UV.getY(i)], c: C ? [C.getX(i), C.getY(i), C.getZ(i)] : [1, 1, 1] });
  for (let t = 0; t + 2 < count; t += 3) {
    const a = idx ? idx[t] : t, b = idx ? idx[t + 1] : t + 1, c = idx ? idx[t + 2] : t + 2;
    const n = dirLocal([Nn.getX(a), Nn.getY(a), Nn.getZ(a)]);
    const f = F.faces.find(f => f.n[0] * n[0] + f.n[1] * n[2] > 0.98); if (!f) continue;
    const vs = [vert(a), vert(b), vert(c)];
    const q = vs.map(v => { const rx = v.p[0] - f.o[0], rz = v.p[2] - f.o[1]; return { u: rx * f.t[0] + rz * f.t[1], v: v.p[1] - F.y0, off: rx * f.n[0] + rz * f.n[1], uv: v.uv, c: v.c }; });
    if (q.some(v => Math.abs(v.off) > 0.03)) continue;
    // affine map from face coordinates to uv
    const [A, B, D] = q, x1 = B.u - A.u, y1 = B.v - A.v, x2 = D.u - A.u, y2 = D.v - A.v, det = x1 * y2 - x2 * y1;
    if (Math.abs(det) < 1e-7) continue;
    const M = [];
    for (let k = 0; k < 2; k++) { const s1 = B.uv[k] - A.uv[k], s2 = D.uv[k] - A.uv[k], mu = (s1 * y2 - s2 * y1) / det, mv = (x1 * s2 - x2 * s1) / det; M.push(mu, mv, A.uv[k] - mu * A.u - mv * A.v); }
    per[f.k].push({ u0: Math.min(A.u, B.u, D.u), u1: Math.max(A.u, B.u, D.u), v0: Math.min(A.v, B.v, D.v), v1: Math.max(A.v, B.v, D.v), M, c: A.c, area: Math.abs(det) / 2 });
  }
  const same = (s, t) => { const u = (t.u0 + t.u1) / 2, v = (t.v0 + t.v1) / 2; for (let k = 0; k < 6; k += 3) if (Math.abs((s.M[k] - t.M[k]) * u + (s.M[k + 1] - t.M[k + 1]) * v + s.M[k + 2] - t.M[k + 2]) > 0.01) return false; return true; };
  const slabs = per.map(list => {
    const out = [];
    for (const t of list) {
      const s = out.find(s => t.u0 < s.u1 + 0.002 && t.u1 > s.u0 - 0.002 && t.v0 < s.v1 + 0.002 && t.v1 > s.v0 - 0.002 && same(s, t));
      if (s) { s.u0 = Math.min(s.u0, t.u0); s.u1 = Math.max(s.u1, t.u1); s.v0 = Math.min(s.v0, t.v0); s.v1 = Math.max(s.v1, t.v1); s.area += t.area; } else out.push({ ...t });
    }
    // the flanks of slabs on the neighbouring face are slivers
    return out.filter(s => s.area > 0.01 && Math.min(s.u1 - s.u0, s.v1 - s.v0) > 0.2 && s.area > 0.5 * (s.u1 - s.u0) * (s.v1 - s.v0));
  });
  if (slabs.some(l => !l.length || l.length > 40)) return null;
  const lines = (vals, len) => { const o = []; for (const v of vals.sort((a, b) => a - b)) { if (v < 0.05 || v > len - 0.05) continue; const l = o[o.length - 1]; if (l && v - l[0] < 0.05) { l[1] += v; l[2]++; } else o.push([v, v, 1]); } return o.map(l => l[1] / l[2]); };
  const u = slabs.map((l, k) => lines(l.flatMap(s => [s.u0, s.u1]), F.faces[k].len));
  const v = lines(slabs.flat().flatMap(s => [s.v0, s.v1]), F.h);
  if (v.length > 12 || u.some(l => l.length > 12)) return null;
  return { cuts: { u, v }, slabs };
}

// ------------------------------------------------------------------ block
class Block {
  constructor(sys, o, mat) {
    const ctx = sys.ctx; this.sys = sys; this.o = o;
    this.prop = typeof o.prop === 'string' ? o.prop : o.prop?.id || null;
    const { shape, size, pos, yaw, pr } = frameOf(ctx, o);
    this.pos = pos; this.yaw = yaw; this.cs = Math.cos(yaw); this.sn = Math.sin(yaw);
    this.surf = surfaceOf(o.surface || pr?.mat, 'stone');
    this.seed = hashStr(String(o.seed ?? this.prop ?? pos.join()));
    const rich = sys.rich, step = rich ? 3 : 2;
    const cell = o.cell || (rich ? TUNE.craterCellM : TUNE.craterCellM * 1.8);
    const area = (shape === 'wall' ? size[0] : 2 * (size[0] + size[2])) * size[1];
    let cuts = o.layout?.cuts || null;
    if (!cuts && o.seams) {
      // seams: [spacing across, ...heights] or {u: [...], v: [...]}
      const S = o.seams, lens = shape === 'wall' ? [size[0]] : [size[0], size[2], size[0], size[2]];
      cuts = Array.isArray(S) ? { u: lens.map(L => { const a = []; if (S[0] > 0) for (let x = S[0]; x < L - 0.05; x += S[0]) a.push(x); return a; }), v: S.slice(1) } : { u: lens.map(() => S.u || []), v: S.v || [] };
    }
    const A = sys.atlas(); let c = Math.max(cell, Math.sqrt(area / (rich ? 60000 : 12000)), (shape === 'wall' ? size[0] : 2 * (size[0] + size[2])) / (A.w - 16), size[1] / (A.h / 2));
    for (let k = 0; k < 6; k++, c *= 1.5) {
      this.F = new CarveField({ shape, size, depth: o.depth, cell: c, seed: this.seed % 1000, cuts, foot: o.foot, step });
      this.slot = A.take(this.F.nu + 3, this.F.nv + 2); if (this.slot) break;
    }
    this.plan = null; this.done = 0; this.level = 0; this.live = []; this.wait = 0;
    if (o.facing) { const f = unit(o.facing, [0, 0, 0]); this.facing = [f[0] * this.cs - f[2] * this.sn, f[0] * this.sn + f[2] * this.cs]; }
    this.build(mat);
  }
  propOf() { return this.prop ? this.sys.ctx.game()?.props?.get?.(this.prop) : null; }
  toLocal(p) { const x = p[0] - this.pos[0], z = p[2] - this.pos[2]; return [x * this.cs - z * this.sn, p[1] - this.pos[1], x * this.sn + z * this.cs]; }
  toWorld(p) { return [this.pos[0] + p[0] * this.cs + p[2] * this.sn, this.pos[1] + p[1], this.pos[2] - p[0] * this.sn + p[2] * this.cs]; }
  dirWorld(n) { return [n[0] * this.cs + n[2] * this.sn, n[1], -n[0] * this.sn + n[2] * this.cs]; }

  build(mat) {
    const F = this.F, o = this.o, r = makeRng(this.seed ^ 0x51ab), st = F.step;
    const map = [], uv = [], am = [], sl = [], col = [], face = [], tiles = [], fu = [], ft = [];
    const A = this.sys.atlas(), S = this.slot || { x: 0, y: 0 };
    const lib = !!mat.userData.mx, k = lib ? 1 : o.uvScale || 1, flip = !lib && mat.map && mat.map.flipY === false ? -1 : 1;
    const seamed = !!(o.layout || o.seams);
    // The mesh follows every `step`-th sample of the field; the shader reads them all.
    const gc = this.gc = F.faces.reduce((s, f) => s + f.n0 / st, 0) + (F.box ? 0 : 1), gr = this.gr = (F.nv - 1) / st + 1;
    this.gcol = new Int32Array(gc);
    let g0 = 0;
    for (const f of F.faces) { f.g0 = g0; for (let i = 0; i < f.n0 / st + (F.box ? 0 : 1); i++) this.gcol[g0 + i] = f.c0 + i * st; g0 += f.n0 / st; }
    const G = gc * gr, gcell = F.cell * st;
    const T = Math.max(2, Math.round(0.3 / gcell));
    for (const f of F.faces) for (const [i0, i1] of f.spans) for (const [j0, j1] of F.rows) {
      const u0 = f.at[i0], u1 = f.at[i1], v0 = F.vs[j0], v1 = F.vs[j1], cu = (u0 + u1) / 2, cv = (v0 + v1) / 2;
      let M, tint = [1, 1, 1];
      const src = o.layout?.slabs[f.k];
      if (src) {
        let best = src[0], bd = 1e9;
        for (const s of src) { const d = Math.max(s.u0 - cu, cu - s.u1, 0) + Math.max(s.v0 - cv, cv - s.v1, 0); if (d < bd) { bd = d; best = s; } }
        M = best.M; tint = best.c;
      } else {
        const ou = seamed && !lib ? r() * 3 : F.off[0], ov = seamed && !lib ? r() * 3 : F.off[1];
        M = [k, 0, (f.s + ou) * k, 0, k * flip, ov * k];
      }
      const nu = (i1 - i0) / st, nv = (j1 - j0) / st, base = map.length, w = nu + 1;
      for (let b = 0; b <= nv; b++) for (let a = 0; a <= nu; a++) {
        const i = i0 + a * st, j = j0 + b * st, u = f.at[i], v = F.vs[j], c = f.g0 + i / st;
        map.push((j / st) * gc + (F.box ? c % gc : c)); face.push(f.k);
        uv.push(M[0] * u + M[1] * v + M[2], M[3] * u + M[4] * v + M[5]);
        am.push((f.s + u) * F.tk + F.off[0], v + F.off[1]);
        fu.push((S.x + 1.5 + f.c0 + i) / A.w, (S.y + 1.5 + j) / A.h, F.max, F.cell); ft.push(f.t[0], f.t[1]);
        if (seamed) sl.push(u - u0, v - v0, u1 - u0, v1 - v0); else sl.push(50, 50, 100, 100);
        col.push(tint[0], tint[1], tint[2]);
      }
      const tu = Math.max(1, Math.round(nu / T)), tv = Math.max(1, Math.round(nv / T));
      for (let b = 0; b < tv; b++) for (let a = 0; a < tu; a++) tiles.push({ base, w, a0: Math.round(a * nu / tu), a1: Math.round((a + 1) * nu / tu), b0: Math.round(b * nv / tv), b1: Math.round((b + 1) * nv / tv) });
    }
    // close the top of a free-standing box
    this.cap = null;
    if (F.box && o.cap !== false) {
      this.cap = map.length;
      for (const [x, z] of [[-1, 1], [1, 1], [1, -1], [-1, -1]]) { map.push(-1); face.push(9); uv.push(x * F.hx * k, z * F.hz * k); am.push(0, 0); sl.push(50, 50, 100, 100); col.push(1, 1, 1); fu.push(-1, -1, F.max, F.cell); ft.push(1, 0); }
    }
    this.map = Int32Array.from(map); this.faceOf = Uint8Array.from(face); this.tiles = tiles;
    const n = map.length, g = this.geo = new THREE.BufferGeometry();
    const D = (name, s) => { const a = new THREE.BufferAttribute(new Float32Array(n * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(name, a); return a; };
    this.P = D('position', 3); this.N = D('normal', 3);
    g.setAttribute('aF', new THREE.Float32BufferAttribute(fu, 4)); g.setAttribute('aT', new THREE.Float32BufferAttribute(ft, 2));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aM', new THREE.Float32BufferAttribute(am, 2)); g.setAttribute('aSlab', new THREE.Float32BufferAttribute(sl, 4));
    if (mat.vertexColors) g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    const quads = gc * (gr - 1) + 1;
    this.I = new THREE.BufferAttribute(n > 65535 ? new Uint32Array(quads * 6) : new Uint16Array(quads * 6), 1); this.I.setUsage(THREE.DynamicDrawUsage); g.setIndex(this.I);
    if (this.cap !== null) [[-1, 1], [1, 1], [1, -1], [-1, -1]].forEach(([x, z], i) => { this.P.setXYZ(this.cap + i, x * F.hx, F.h, z * F.hz); this.N.setXYZ(this.cap + i, 0, 1, 0); });
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, F.y0 + F.h / 2, 0), Math.hypot(F.hx, F.h / 2, F.hz) + 0.1);
    g.boundingBox = new THREE.Box3(new THREE.Vector3(-F.hx, F.y0, F.box ? -F.hz : -F.max), new THREE.Vector3(F.hx, F.y0 + F.h, F.hz));
    this.gp = new Float32Array(G * 3); this.gn = new Float32Array(G * 3); this.gm = new Float32Array(G); this.gd = new Float32Array(F.N);
    const mesh = this.mesh = new THREE.Mesh(g, mat); mesh.name = 'fx:craters'; mesh.userData.fx = true; mesh.userData.reactive = false;
    mesh.position.fromArray(this.pos); mesh.rotation.y = this.yaw; mesh.receiveShadow = true; mesh.castShadow = o.shadow ?? (F.box && this.sys.ctx.detail >= 3);
    mesh.updateMatrix(); mesh.matrixAutoUpdate = false;
    this.refresh();
  }
  refresh() {
    const F = this.F, { nu, nv, e, step: st } = F, gp = this.gp, gn = this.gn, gm = this.gm, d = this.gd, t = [0, 0, 0];
    const I = i => (F.box ? ((i % nu) + nu) % nu : i < 0 ? 0 : i >= nu ? nu - 1 : i), J = j => (j < 0 ? 0 : j >= nv ? nv - 1 : j), D = (i, j) => d[J(j) * nu + I(i)];
    const r1 = Math.max(1, Math.round(0.04 / F.cell)), r2 = Math.max(2, Math.round(0.14 / F.cell));
    const ja = Math.max(0, F.j0 - r2 * 2 - 1), jb = Math.min(nv - 1, F.j1 + r2 + 1);
    F.dirty = false; F.j0 = nv; F.j1 = -1;
    for (let q = ja * nu; q < (jb + 1) * nu; q++) d[q] = F.shown(F.d[q]);

    const S = this.slot;
    if (S) {
      const A = this.sys.atlas(), X = A.data, inv = 255 / F.max;
      for (let y = ja === 0 ? 0 : ja + 1; y <= (jb === nv - 1 ? nv + 1 : jb + 1); y++) {
        const j = J(y - 1); let o = ((S.y + y) * A.w + S.x) * 4;
        for (let x = 0; x < S.w; x++, o += 4) {
          const i = I(x - 1), q = j * nu + i, h = d[q];
          let ao = 1, lit = 0.5;
          if (h > 0.001) {
            // hollows sit in shade
            const near = (D(i - r1, j) + D(i + r1, j) + D(i, j - r1) + D(i, j + r1)) * 0.25, far = (D(i - r2, j) + D(i + r2, j) + D(i, j - r2) + D(i, j + r2)) * 0.25;
            ao = clamp(1 - Math.max(0, h - near) * 7 - Math.max(0, h - far) * 2.5 - (h / F.max) * 0.12, 0.5, 1);
            // Facets turned up catch the light from above and overhangs cut it off. Baked, so the
            // breaks read even where the room's light is flat.
            const sx = (D(i + 1, j) - D(i - 1, j)) / (2 * F.cell), sy = (D(i, j + 1) - D(i, j - 1)) / (2 * F.cell);
            const lam = (sx * 0.4 + sy * 0.75 + 0.55) / Math.sqrt(sx * sx + sy * sy + 1);
            let sh = 0;
            for (let s = 1; s <= 3; s++) { const up = Math.max(1, Math.round(r2 * s / 3)), rise = (h - D(i, j + up)) / (up * F.cell); if (rise > sh) sh = rise; }
            lit = clamp(0.5 + (lam - 0.55) * 0.8 - clamp(sh - 0.6) * 0.18);
          }
          X[o] = h * inv + 0.5; X[o + 1] = (e[q] / EDGE * 0.5 + 0.5) * 255 + 0.5; X[o + 2] = ao * 255; X[o + 3] = lit * 255;
        }
      }
      A.tex.needsUpdate = true;
    }

    // mesh samples: lean toward the shallowest neighbour so intact cladding stays flat
    const gc = this.gc, gr = this.gr, h2 = st >> 1;
    const GI = i => (F.box ? (i + gc) % gc : i < 0 ? 0 : i >= gc ? gc - 1 : i), GJ = j => (j < 0 ? 0 : j >= gr ? gr - 1 : j);
    for (let b = 0; b < gr; b++) for (let a = 0; a < gc; a++) {
      const i = this.gcol[a], j = b * st, q = b * gc + a; let h = d[j * nu + i];
      if (h2 && h > 0) { const l = D(i - h2, j), r = D(i + h2, j), u = D(i, j + h2), w = D(i, j - h2), lo = Math.min(l, r, u, w); h = lo <= 0 ? 0 : (h * 2 + l + r + u + w) / 6 * smooth(0.005, 0.05, e[j * nu + i]); }
      gm[q] = h; F.place(i, j, h, t);
      gp[q * 3] = t[0]; gp[q * 3 + 1] = t[1]; gp[q * 3 + 2] = t[2];
    }
    for (let b = 0; b < gr; b++) for (let a = 0; a < gc; a++) {
      const q = b * gc + a, o = q * 3; if (gm[q] <= 0.001) continue;
      const l = (b * gc + GI(a - 1)) * 3, r = (b * gc + GI(a + 1)) * 3, c = (GJ(b - 1) * gc + a) * 3, f = (GJ(b + 1) * gc + a) * 3;
      const ux = gp[r] - gp[l], uy = gp[r + 1] - gp[l + 1], uz = gp[r + 2] - gp[l + 2], vx = gp[f] - gp[c], vy = gp[f + 1] - gp[c + 1], vz = gp[f + 2] - gp[c + 2];
      const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx, len = Math.hypot(nx, ny, nz) || 1;
      gn[o] = nx / len; gn[o + 1] = ny / len; gn[o + 2] = nz / len;
    }
    const P = this.P.array, N = this.N.array, map = this.map;
    for (let k = 0; k < map.length; k++) {
      const q = map[k]; if (q < 0) continue;
      const o = q * 3, w = k * 3;
      P[w] = gp[o]; P[w + 1] = gp[o + 1]; P[w + 2] = gp[o + 2];
      if (gm[q] <= 0.001) { const f = F.faces[this.faceOf[k]]; N[w] = f.n[0]; N[w + 1] = 0; N[w + 2] = f.n[1]; }
      else { N[w] = gn[o]; N[w + 1] = gn[o + 1]; N[w + 2] = gn[o + 2]; }
    }
    // whole quads where nothing is broken, the fine grid elsewhere
    const X = this.I.array; let n = 0;
    for (const T of this.tiles) {
      const at = (a, b) => T.base + b * T.w + a;
      let fine = false;
      for (let b = T.b0; b <= T.b1 && !fine; b++) for (let a = T.a0; a <= T.a1; a++) if (gm[map[at(a, b)]] > 0) { fine = true; break; }
      if (!fine) { const a = at(T.a0, T.b0), b = at(T.a1, T.b0), c = at(T.a0, T.b1), g = at(T.a1, T.b1); X[n++] = a; X[n++] = b; X[n++] = g; X[n++] = a; X[n++] = g; X[n++] = c; continue; }
      for (let b = T.b0; b < T.b1; b++) for (let a = T.a0; a < T.a1; a++) {
        const i = at(a, b), j = i + 1, k = i + T.w, l = k + 1;
        if (Math.abs(gm[map[i]] - gm[map[l]]) <= Math.abs(gm[map[j]] - gm[map[k]])) { X[n++] = i; X[n++] = j; X[n++] = l; X[n++] = i; X[n++] = l; X[n++] = k; }
        else { X[n++] = i; X[n++] = j; X[n++] = k; X[n++] = j; X[n++] = l; X[n++] = k; }
      }
    }
    if (this.cap !== null) { const c = this.cap; X[n++] = c; X[n++] = c + 1; X[n++] = c + 2; X[n++] = c; X[n++] = c + 2; X[n++] = c + 3; }
    this.geo.setDrawRange(0, n); this.tris = n / 3;
    this.I.clearUpdateRanges(); this.I.addUpdateRange(0, n);
    this.P.needsUpdate = this.N.needsUpdate = this.I.needsUpdate = true;
  }
  hit(p, o = {}) {
    const w = vec(p); if (!w) return 0;
    const r = o.radius || 0.15, d = o.depth || r * 0.55, l = this.toLocal(w);
    const v = this.F.carve(l, r, d, o);
    if (o.live !== false) { this.live.push([l, r, d, o.stretch]); if (this.live.length > 200) this.live.shift(); }
    return v;
  }
  set(level) {
    level = clamp(+level || 0);
    if (level < this.level - 1e-4) { this.F.reset(); this.done = 0; this.live.length = 0; }
    this.level = level; this.plan ||= damagePlan(this.F, this.seed, { band: this.o.band, facing: this.facing });
    while (this.done < this.plan.length && this.plan[this.done].at <= level) { const c = this.plan[this.done++]; this.F.carve(c.p, c.r, c.d, { stretch: c.stretch }); }
  }
  reset() { this.F.reset(); this.done = 0; this.level = 0; this.live.length = 0; }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.sys.atlas().give(this.slot); this.slot = null; }
}

function frameOf(ctx, o) {
  const pid = typeof o.prop === 'string' ? o.prop : o.prop?.id;
  const pr = pid ? ctx.game()?.props?.get?.(pid) || ctx.def?.props?.[pid] : null;
  const shape = o.shape || (pr && pr.size && pr.size[2] < 0.3 ? 'wall' : 'box');
  const size = o.size || pr?.size || [1, 3, 1];
  let pos = vec(o.pos) || (pr ? [...pr.pos] : [0, 0, 0]);
  if (!o.pos && pr && shape === 'wall') pos = [pos[0], pos[1] + size[1] / 2, pos[2]];
  return { shape, size, pos, yaw: o.yaw ?? pr?.rot?.[1] ?? pr?.yaw ?? 0, pr };
}

// ------------------------------------------------------------------ craters laid over a surface
const OV_PARS = COMMON + /* glsl */`
varying vec4 vOv; varying vec3 vOvT; varying vec3 vOvB; varying vec3 vOvC; varying float vOvS;
float ovH(float n) { return fract(sin(n * 127.1) * 43758.5453); }
// distance inside the outline of one polygonal flake, in units of the quad
float ovFlake(vec2 q, float seed, float rad) {
  float e = 1e3, a0 = ovH(seed) * 6.283;
  for (int i = 0; i < 6; i++) {
    float fi = float(i), a = a0 + (fi + (ovH(seed + fi * 3.1) - 0.5) * 0.6) * 1.0472;
    e = min(e, rad * (0.7 + 0.45 * ovH(seed * 1.7 + fi * 7.3)) - dot(q, vec2(cos(a), sin(a))));
  }
  return e;
}
float ovEdge(vec2 q, float seed) {
  float e = ovFlake(q, seed, 0.5);
  for (int i = 0; i < 3; i++) {
    float s = seed + float(i) * 11.3, a = ovH(s + 1.0) * 6.283;
    e = max(e, ovFlake(q - vec2(cos(a), sin(a)) * (0.25 + 0.15 * ovH(s + 2.0)), s + 5.0, 0.22 + 0.12 * ovH(s + 3.0)));
  }
  return e;
}
float ovDepth(vec2 q, float seed, vec2 tuv, float lod) {
  float e = ovEdge(q, seed);
  if (e <= 0.0) return 0.0;
  float h = textureLod(tInN, tuv, lod).z;
  return clamp(0.12 + (1.0 - exp(-e * 5.0)) * 0.75 + (0.5 - h) * 0.5 * smoothstep(0.0, 0.15, e), 0.02, 1.0);
}`;

class Overlays {
  constructor(sys, max) {
    this.sys = sys; this.max = max; this.items = []; this.dirty = false;
    const g = this.geo = new THREE.BufferGeometry(), A = (n, s) => { const a = new THREE.BufferAttribute(new Float32Array(max * 4 * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a.array; };
    this.P = A('position', 3); this.N = A('normal', 3); this.O = A('aOv', 4); this.T = A('aOvT', 3); this.C = A('aOvC', 4);
    const idx = []; for (let i = 0; i < max; i++) idx.push(i * 4, i * 4 + 1, i * 4 + 2, i * 4, i * 4 + 2, i * 4 + 3);
    g.setIndex(idx); g.setDrawRange(0, 0);
    const steps = sys.ctx.detail >= 3 && !sys.ctx.q?.handheld ? 12 : 5;
    const m = this.mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 });
    m.userData.finish = false;
    patch(m, 'craterov' + steps, sh => {
      Object.assign(sh.uniforms, sys.U);
      sh.vertexShader = 'attribute vec4 aOv; attribute vec3 aOvT; attribute vec4 aOvC; varying vec4 vOv; varying vec3 vOvT; varying vec3 vOvB; varying vec3 vOvC; varying float vOvS;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvOv = aOv; vOvC = aOvC.rgb; vOvS = aOvC.a; vOvT = normalize(mat3(modelViewMatrix) * aOvT); vOvB = normalize(cross(mat3(modelViewMatrix) * normal, vOvT));');
      sh.fragmentShader = OV_PARS + '\n' + sh.fragmentShader.replace('#include <map_fragment>', `
        // vOv: place in the quad, seed, depth over half width. vOvS: half width in texture repeats.
        vec3 V = normalize(vViewPosition), N0 = normalize(cross(vOvT, vOvB));
        vec3 vt = vec3(dot(V, vOvT), dot(V, vOvB), dot(V, N0));
        vec2 q = vOv.xy, to = vec2(vOv.z * 3.7, vOv.z * 1.3);
        vec2 t0 = q * vOvS + to, gx = dFdx(t0), gy = dFdy(t0);
        float lod = clamp(log2(max(length(fwidth(t0)) * 1024.0, 1.0)), 0.0, 6.0);
        vec3 c0 = textureGrad(tInC, t0, gx, gy).rgb;
        float rim = 1.0 - smoothstep(0.75, 1.0, max(abs(q.x), abs(q.y)));
        float e = ovEdge(q, vOv.z) + (c0.g - 0.5) * 0.16;
        float aa = max(fwidth(q.x) + fwidth(q.y), 0.004);
        float cut = smoothstep(-aa, aa, e);
        float near = clamp(1.0 + e / 0.25, 0.0, 1.0);
        float dustN = textureGrad(tInN, t0 * 0.5, gx * 0.5, gy * 0.5).z;
        float dustK = clamp(near * 1.1 - 0.3 + (dustN - 0.5) * 0.8, 0.0, 1.0) * 0.3 * smoothstep(0.0, 0.3, near);
        float crack = smoothstep(0.3, 0.7, c0.b) * smoothstep(0.2, 0.7, near) * 0.6;
        float halo = max(dustK, crack) * rim;
        if (cut + halo < 0.01) discard;
        float ovAO = 1.0; vec3 ovN = vec3(0.0, 0.0, 1.0); vec3 inner = vOvC;
        if (cut > 0.0) {
          vec2 dir = -vt.xy / max(vt.z, 0.3) * vOv.w; float st = 1.0 / ${steps}.0, z = 0.0; vec2 p = q;
          float dz = max(ovDepth(p, vOv.z, p * vOvS + to, lod + 1.0), 0.1), prev = dz;
          for (int i = 0; i < ${steps}; i++) { if (z >= dz) break; prev = dz - z; z += st; p += dir * st; dz = ovDepth(p, vOv.z, p * vOvS + to, lod + 1.0); }
          float aft = max(z - dz, 0.0); if (z > 0.0) p -= dir * st * clamp(aft / max(aft + prev, 1e-4), 0.0, 1.0);
          float k = 0.05;
          float hx = ovDepth(p + vec2(k, 0.0), vOv.z, (p + vec2(k, 0.0)) * vOvS + to, lod + 2.0) - ovDepth(p - vec2(k, 0.0), vOv.z, (p - vec2(k, 0.0)) * vOvS + to, lod + 2.0);
          float hy = ovDepth(p + vec2(0.0, k), vOv.z, (p + vec2(0.0, k)) * vOvS + to, lod + 2.0) - ovDepth(p - vec2(0.0, k), vOv.z, (p - vec2(0.0, k)) * vOvS + to, lod + 2.0);
          vec2 tuv = p * vOvS + to; vec3 tn = textureGrad(tInN, tuv, gx, gy).xyz;
          ovN = normalize(vec3(clamp(vec2(hx, hy) / (2.0 * k) * vOv.w, -1.5, 1.5) + (tn.xy * 2.0 - 1.0) * 0.6, 1.0));
          // the upper wall of a hollow shades what lies below it
          float sh = clamp((dz - ovDepth(p + vec2(0.0, 0.18), vOv.z, (p + vec2(0.0, 0.18)) * vOvS + to, lod + 2.0)) * 1.5, 0.0, 0.6);
          ovAO = clamp(1.0 - dz * 0.3 - sh, 0.4, 1.0);
          inner = vOvC * clamp(1.0 + (textureGrad(tInC, tuv, gx, gy).r - 0.5) * 1.8, 0.25, 1.8) * clamp(0.75 + ovN.y * 0.6 + ovN.x * 0.25, 0.4, 1.3);
        }
        vec3 outer = mix(vOvC * 0.9, vec3(0.01), crack / max(crack + dustK, 1e-3));
        diffuseColor = vec4(mix(outer, inner, cut), max(cut, halo));
        ovAO = mix(1.0, ovAO, cut); ovN = normalize(mix(vec3(0.0, 0.0, 1.0), ovN, cut));`).replace('#include <normal_fragment_maps>', 'normal = normalize(mat3(vOvT, vOvB, N0) * ovN);')
        .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= ovAO; reflectedLight.indirectSpecular *= ovAO * 0.5; reflectedLight.directDiffuse *= mix(1.0, ovAO, 0.6); reflectedLight.directSpecular *= 0.5;');
    });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.name = 'fx:craterov'; this.mesh.userData.fx = true; this.mesh.userData.reactive = false; this.mesh.userData.noAO = true; this.mesh.receiveShadow = true; this.mesh.visible = false; this.mesh.renderOrder = 3;
    sys.ctx.group.add(this.mesh);
  }
  add(p, n, r, depth, surf, c) {
    // a hit inside an older crater widens it
    for (const it of this.items) {
      const d = Math.hypot(it.p[0] - p[0], it.p[1] - p[1], it.p[2] - p[2]);
      if (d < it.r * 0.7 && it.n[0] * n[0] + it.n[1] * n[1] + it.n[2] * n[2] > 0.9) { it.r = Math.min(it.cap, Math.max(it.r, r) + r * 0.2); it.d = Math.min(it.r * 0.6, it.d + depth * 0.25); this.dirty = true; return it; }
    }
    if (this.items.length >= this.max) this.items.shift();
    const it = { p: [...p], n: [...n], r, cap: Math.max(r, 0.45), d: depth, seed: 1 + this.sys.ctx.rng() * 50, c: c || INNER[surf] || INNER.concrete };
    this.items.push(it); this.dirty = true; return it;
  }
  flush() {
    if (!this.dirty) return; this.dirty = false;
    const B = [0, 0, 0, 0, 0, 0], K = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    this.items.forEach((it, i) => {
      basis(it.n, B); const s = it.r * 1.7;
      for (let k = 0; k < 4; k++) {
        const o = i * 4 + k, [x, y] = K[k];
        for (let a = 0; a < 3; a++) { this.P[o * 3 + a] = it.p[a] + it.n[a] * (0.006 + (i % 4) * 0.0007) + (B[a] * x + B[3 + a] * y) * s; this.N[o * 3 + a] = it.n[a]; this.T[o * 3 + a] = B[a]; }
        this.C.set([it.c[0], it.c[1], it.c[2], s / TILE_M], o * 4); this.O.set([x, y, it.seed, it.d / s], o * 4);
      }
    });
    for (const k in this.geo.attributes) this.geo.attributes[k].needsUpdate = true;
    this.geo.setDrawRange(0, this.items.length * 6); this.mesh.visible = this.items.length > 0;
  }
  clear() { this.items.length = 0; this.dirty = true; this.flush(); }
  dispose() { this.mesh.removeFromParent(); this.geo.dispose(); this.mat.dispose(); }
}

// ------------------------------------------------------------------ system
export class Craters {
  constructor(ctx, wreck) {
    this.ctx = ctx; this.wreck = wreck; this.blocks = []; this.mats = new Map(); this.ov = null; this.cfg = {}; this.spots = []; this.taken = null; this.gain = 0; this.scan = 0;
    const fb = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
    this.U = { tInC: { value: fb(128, 128, 0) }, tInN: { value: fb(128, 128, 128) } };
    this.rich = ctx.detail >= 3 && !ctx.q?.handheld;
  }
  atlas() { return (this.A ||= this.rich ? new Atlas(2048, 1024) : new Atlas(1024, 512)); }
  load() {
    const ctx = this.ctx; if (this.loading || ctx.tex.fallback || !ctx.R.assets) return this.loading;
    const scale = this.rich ? 1 : 0.5;
    return (this.loading = pending(ctx, Promise.all([loadRaw(ctx.R.assets, 'assets/fx/stone_c.webp', { repeat: true, scale }), loadRaw(ctx.R.assets, 'assets/fx/stone_n.webp', { repeat: true, scale })])
      .then(([c, n]) => { if (this.dead) { c.dispose(); n.dispose(); return; } c.anisotropy = n.anisotropy = this.rich ? 4 : 1; this.U.tInC.value = c; this.U.tInN.value = n; this.tex = [c, n]; }).catch(e => console.warn('fx: stone textures unavailable', e))));
  }
  setWorld(cfg, def) {
    this.release();
    for (const b of [...this.blocks]) if (b.auto) this.remove(b);
    for (const [k, m] of this.mats) if (!this.blocks.some(b => b.mesh.material === m)) { m.dispose(); this.mats.delete(k); }
    this.cfg = cfg; this.def = def; this.gain = this.ctx.detail >= 1 && this.ctx.on('chipping') ? +cfg.craters || 0 : 0; this.spots.length = 0; this.scan = 0;
    if (this.gain > 0 && cfg.staged && (this.rich || !cfg.takeover)) this.load();
  }

  material(src, o, surf) {
    const key = [src?.uuid, o.color, o.interior, o.uvScale, o.seam, o.dust, !!o.tinted, surf].join('|');
    let m = this.mats.get(key); if (!m) this.mats.set(key, m = craterMaterial(this, src, o, surf)); return m;
  }
  // V.fx.craters(o)
  create(o = {}, auto = false) {
    const ctx = this.ctx; this.load();
    let src = o.material || null, layout = o.layout || null;
    const from = o.from?.isObject3D ? o.from : src?.isObject3D ? src : null;
    if (from) {
      let mesh = null; from.updateWorldMatrix(true, true); from.traverse(c => { if (!mesh && c.isMesh && c.geometry?.attributes?.position) mesh = c; });
      src = mesh ? mesh.material : null;
      if (mesh && !layout) {
        const fr = frameOf(ctx, o), F = new CarveField({ shape: fr.shape, size: fr.size, cell: 1 });
        const inv = new THREE.Matrix4().makeRotationY(fr.yaw).setPosition(...fr.pos).invert().multiply(mesh.matrixWorld), v = new THREE.Vector3(), nm = new THREE.Matrix3().getNormalMatrix(inv);
        layout = readSlabs(mesh.geometry, F, p => v.fromArray(p).applyMatrix4(inv).toArray(), n => v.fromArray(n).applyMatrix3(nm).normalize().toArray());
      }
    }
    if (typeof src === 'string') { try { const p = ctx.R.loadMaterials?.([src]); if (p?.then) pending(ctx, p); src = ctx.R.material?.(src) || null; } catch (e) { src = null; } }
    if (Array.isArray(src)) src = src[0];
    if (!src?.isMaterial) src = null;
    const pid = typeof o.prop === 'string' ? o.prop : o.prop?.id;
    if (!auto && pid && this.taken) { const t = this.taken.byProp.get(pid); if (t) { t.gone = true; if (t.b) this.remove(t.b); t.b = null; } }
    const pr = pid && (ctx.game()?.props?.get?.(pid) || ctx.def?.props?.[pid]);
    const opt = { ...o, layout, tinted: !!(layout && src?.vertexColors) };
    const b = new Block(this, opt, this.material(src, opt, surfaceOf(o.surface || pr?.mat, 'stone')));
    b.auto = auto; b.manual = false;
    const h = b.handle = {
      object: b.mesh, block: b,
      hit: (p, q = {}) => { const v = b.hit(p, q); if (q.fx !== false && v > 0) this.spall(b, vec(p), q.radius || 0.15); return v; },
      set: level => { b.manual = true; b.set(level); return h; },
      reset: () => { b.reset(); return h; },
      depthAt: p => b.F.depthAt(b.toLocal(vec(p))),
      remove: () => this.remove(b),
      get level() { return b.level; },
    };
    h.dispose = h.remove;
    if (from && o.hide !== false) { from.visible = false; b.hid = from; }
    ctx.group.add(b.mesh); this.blocks.push(b);
    if (o.level) b.set(o.level);
    if (!auto) ctx.track(h, ctx.persisting(o));
    return h;
  }
  remove(b) { const i = this.blocks.indexOf(b); if (i < 0) return; this.blocks.splice(i, 1); b.dispose(); if (b.hid) b.hid.visible = true; this.ctx.untrack(b.handle); }
  spall(b, p, r) { const L = b.F.locate(b.toLocal(p)), n = b.dirWorld(L.n); this.wreck.burst(SURF[b.surf] ? b.surf : 'stone', { pos: add(p, n, 0.05), size: [r, r, r], dir: n, scale: 0.5 + r * 2, chip: true }, 0.8); }

  find(p, reach = 0.25) {
    let best = null, bd = reach;
    for (const b of this.blocks) {
      if (!b.mesh.parent || Math.abs(p[0] - b.pos[0]) > b.F.hx + b.F.hz + reach || Math.abs(p[2] - b.pos[2]) > b.F.hx + b.F.hz + reach) continue;
      const d = b.F.locate(b.toLocal(p)).dist; if (d < bd) { bd = d; best = b; }
    }
    if (!best && this.taken) for (const t of this.taken.byProp.values()) {
      if (t.b || t.gone) continue;
      const o = t.o, r = Math.max(o.size[0], o.size[2]) / 2 + reach;
      if (Math.abs(p[0] - o.pos[0]) > r || Math.abs(p[2] - o.pos[2]) > r) continue;
      const y0 = o.shape === 'wall' ? o.pos[1] - o.size[1] / 2 : o.pos[1];
      if (p[1] < y0 - reach || p[1] > y0 + o.size[1] + reach) continue;
      if (o.shape === 'wall' && Math.abs((p[0] - o.pos[0]) * Math.sin(o.yaw) + (p[2] - o.pos[2]) * Math.cos(o.yaw)) > reach) continue;
      return this.wake(t);
    }
    return best;
  }
  // A round lands. Returns true when a block took it.
  strike(h, p, n, d, k, o) {
    if (o?.decal === false || o?.chip === false) return false;
    const b = this.blocks.length || this.taken ? this.find(p) : null, R = this.ctx.rng;
    if (b) {
      const r = R.range(0.06, 0.11) * Math.sqrt(k);
      // hits that a prop's state already accounts for add less of their own
      if (!b.prop || b.manual || R() < 0.5) b.hit(p, { radius: r, depth: r * 0.55, stretch: R.range(0.9, 1.3) });
      return true;
    }
    if (this.gain <= 0 || this.cfg.overlays === false || !h.col || o?.obj || h.owner || Math.abs(n[1]) > 0.7 || h.col.type !== 'box') return false;
    let s = this.spots.find(s => Math.hypot(s.p[0] - p[0], s.p[1] - p[1], s.p[2] - p[2]) < 0.4);
    if (!s) { s = { p: [...p], k: 0 }; this.spots.push(s); if (this.spots.length > 48) this.spots.shift(); }
    s.k += this.gain * k;
    if (s.k >= TUNE.craterAfterHits) { s.k = 0; this.overlay(p, n, R.range(0.1, 0.16), 0.06, h.surf, h.col); }
    return false;
  }
  blow(p, n, k, s, o) {
    if (o?.decal === false) return;
    const b = this.blocks.length || this.taken ? this.find(p, 0.35) : null, R = this.ctx.rng;
    if (b) { const r = clamp(0.14 * Math.sqrt(k) + 0.04, 0.08, 0.32) * R.range(0.8, 1.2); if (!b.prop || b.manual || k >= 0.8 || R() < 0.4) b.hit(p, { radius: r, depth: r * 0.6, stretch: R.range(1, 1.4) }); return; }
    if (this.gain <= 0 || this.cfg.overlays === false || k < 0.8) return;
    const h = this.ctx.col.probe(p, n.map(v => -v), 0.3);
    if (h?.col && h.col.type === 'box' && Math.abs(h.normal[1]) < 0.7 && !(typeof h.col.id === 'string' && h.col.id.startsWith('prop:'))) this.overlay(h.pos, h.normal, clamp(0.16 * k, 0.12, 0.35), 0.09 * k, s, h.col);
  }
  // g.fx('crater')
  open(e) {
    const r = e.o.radius || 0.25 * e.scale, d = e.o.depth || r * 0.5, b = this.find(e.pos, 0.4);
    if (b) { b.handle.hit(e.pos, { radius: r, depth: d, fx: e.o.fx }); return; }
    const h = this.ctx.surface(e), s = INNER[h.surf] ? h.surf : 'concrete';
    this.overlay(h.pos, h.n, r, d, s, null, e.color);
    if (e.o.fx !== false) this.wreck.burst(s, { pos: add(h.pos, h.n, 0.05), size: [r, r, r], dir: h.n, scale: 0.5 + r * 2, chip: true }, 1);
  }
  overlay(p, n, r, d, s, col, c) {
    if (this.ctx.detail < 1 || !this.ctx.on('decals')) return null;
    let cap = 0.45;
    if (col && col.hx) { // keep the patch on its face
      const lx = (p[0] - col.x) * col.cos - (p[2] - col.z) * col.sin, lz = (p[0] - col.x) * col.sin + (p[2] - col.z) * col.cos;
      const side = Math.abs(Math.abs(lx) - col.hx) < Math.abs(Math.abs(lz) - col.hz) ? col.hz - Math.abs(lz) : col.hx - Math.abs(lx);
      cap = Math.min(cap, Math.min(side, p[1] - col.y0, col.y1 - p[1]) / 1.3); r = Math.min(r, cap); if (r < 0.06) return null;
    }
    this.load(); this.ov ||= new Overlays(this, this.rich ? 48 : 16);
    const it = this.ov.add(p, n, r, Math.min(d, r * 0.7), s, c || (this.cfg.interior && (s === 'stone' || s === 'concrete') ? color(this.cfg.interior) : null));
    it.cap = Math.max(it.r, Math.min(it.cap, cap));
    return it;
  }

  // ------------------------------------------------------------ standing in for a set's own skins
  // Some sets swap pre-modelled damage stages on their pillars. Where the built-in settings say so,
  // carved blocks take the place of those stages once a pillar is hurt.
  takeover() {
    const root = this.ctx.setRoot, g = this.ctx.game(); if (!root || !g?.props) return false;
    const props = [...g.props.values()].filter(p => (p.kind === 'pillar' || p.kind === 'panel') && p.size);
    if (!props.length) return true;
    const skins = [], decals = [];
    root.traverse(o => {
      if (!o.isMesh || !o.material || Array.isArray(o.material)) return;
      const G = o.geometry; if (!G?.attributes?.position) return;
      if (o.isInstancedMesh) {
        if (!G.boundingBox) G.computeBoundingBox();
        const b = G.boundingBox, w = b.max.x - b.min.x, h = b.max.y - b.min.y, d = b.max.z - b.min.z;
        const kind = props.find(p => p.kind === 'pillar' ? Math.abs(w - p.size[0]) < 0.2 && Math.abs(d - p.size[2]) < 0.2 && h > 1.5 : Math.abs(w - p.size[0]) < 0.3 && Math.abs(h - p.size[1]) < 0.3 && d < 0.3)?.kind;
        if (kind && o.instanceMatrix.count <= 64) skins.push({ o, kind, w, h, d, b });
      } else if (o.material.transparent && /decal/.test(o.material.name) && o.material.opacity === 1 && G.attributes.position.count >= 1000) decals.push(o);
    });
    const T = this.taken = { skins: [], decals, byProp: new Map() }, C = this.cfg;
    for (const kind of ['pillar', 'panel']) {
      const S = skins.filter(s => s.kind === kind); if (S.length < 2) continue;
      const first = S[0], list = props.filter(p => p.kind === kind);
      if (first.o.instanceMatrix.count !== list.length || !first.o.material.isMeshStandardMaterial) continue;
      T.skins.push(...S);
      const box = kind === 'pillar', G = first.o.geometry;
      const layouts = new Map();
      list.forEach((p, i) => {
        const yaw = box ? 0 : p.rot?.[1] || 0, off = box ? 0 : (C.panelOffset || 0);
        const size = box ? [p.size[0], Math.round(first.b.max.y * 100) / 100, p.size[2]] : [p.size[0], p.size[1], 0.1];
        const pos = box ? [...p.pos] : [p.pos[0] + Math.sin(yaw) * off, p.pos[1] + size[1] / 2, p.pos[2] + Math.cos(yaw) * off];
        const spin = box ? ((C.spin ? C.spin(i) : 0) % 4 + 4) % 4 : 0;
        if (!layouts.has(spin)) {
          const F = new CarveField({ shape: box ? 'box' : 'wall', size, cell: 1 }), a = spin * Math.PI / 2, c = Math.round(Math.cos(a)), s = Math.round(Math.sin(a)), dy = box ? 0 : -size[1] / 2;
          const rot = v => [v[0] * c + v[2] * s, v[1], -v[0] * s + v[2] * c];
          layouts.set(spin, readSlabs(G, F, v => { const r = rot(v); r[1] += dy; return r; }, rot));
        }
        const gone = this.blocks.some(b => b.prop === p.id && b.mesh.parent);
        T.byProp.set(p.id, { id: p.id, p: [...p.pos], b: null, on: false, gone, o: { pos, size, yaw, shape: box ? 'box' : 'wall', prop: p.id, material: first.o.material, surface: 'stone', layout: layouts.get(spin), uvScale: C.uvScale, cap: false,
          depth: box ? C.depth || 0.16 : C.panelDepth || 0.08, interior: C.interior, facing: box && C.centre ? [C.centre[0] - p.pos[0], 0, 0] : null, shadow: box && first.o.castShadow } });
      });
    }
    return true;
  }
  wake(t) { t.b = this.create(t.o, true).block; t.b.mesh.visible = false; return t.b; }
  syncTaken() {
    const T = this.taken; let any = false, sig = '';
    for (const t of T.byProp.values()) { t.on = !!t.b && t.b.F.hits > 0; if (t.b) t.b.mesh.visible = t.on; any ||= t.on; sig += t.on ? '1' : '0'; }
    for (const s of T.skins) {
      const im = s.o.instanceMatrix, A = im.array;
      if (s.ver !== im.version || !s.keep || s.keep.length !== A.length) { s.keep = Float32Array.from(A); s.ver = im.version; s.sig = null; }
      if (sig === s.sig) continue; s.sig = sig;
      A.set(s.keep);
      for (let i = 0; i < s.o.count; i++) {
        const x = A[i * 16 + 12], z = A[i * 16 + 14];
        for (const t of T.byProp.values()) if (t.on && Math.abs(t.p[0] - x) < 0.3 && Math.abs(t.p[2] - z) < 0.3) { for (let k = 0; k < 11; k++) A[i * 16 + k] = 0; break; }
      }
      im.needsUpdate = true; s.ver = im.version;
    }
    for (const d of T.decals) if (T.skins.length) d.layers.set(any ? 31 : 0);
  }
  release() {
    const T = this.taken; if (!T) return; this.taken = null;
    for (const s of T.skins) if (s.keep && s.ver === s.o.instanceMatrix.version) { s.o.instanceMatrix.array.set(s.keep); s.o.instanceMatrix.needsUpdate = true; }
    for (const d of T.decals) d.layers.set(0);
  }

  update(dt = 0) {
    if (this.cfg.takeover && this.rich && this.gain > 0 && !this.taken && this.scan < 200 && (this.scan++ % 10 === 0)) this.takeover();
    const g = this.ctx.game();
    if (this.taken && g?.props) for (const t of this.taken.byProp.values()) if (!t.b && !t.gone && +g.props.get(t.id)?.state > 0) this.wake(t);
    let budget = this.ctx.R.capture ? 99 : 2;
    for (const b of this.blocks) {
      if (!b.mesh.parent) continue;
      if (b.prop && !b.manual) { const pr = b.propOf(); if (pr) { const v = clamp((+pr.state || 0) * (b.auto ? this.gain : 1)); if (Math.abs(v - b.level) > 1e-3) b.set(v); } }
      // under sustained fire a block is rebuilt a few times a second
      b.wait -= dt;
      if (b.F.dirty && (b.wait <= 0 || !b.shown || this.ctx.R.capture) && (budget > 0 || !b.shown)) { b.refresh(); b.wait = 0.1; b.shown = true; budget--; }
    }
    if (this.taken) this.syncTaken();
    this.ov?.flush();
  }
  clear() {
    this.ov?.clear(); this.spots.length = 0;
    for (const b of this.blocks) if (b.live.length && (b.auto || b.prop)) { const l = b.level; b.reset(); if (l > 0) b.set(l); b.wait = 0; }
  }
  trim() { if (this.blocks.length) return; this.A?.tex.dispose(); this.ov?.dispose(); this.ov = null; }
  dispose() { this.dead = true; this.release(); for (const b of [...this.blocks]) this.remove(b); this.ov?.dispose(); for (const m of this.mats.values()) m.dispose(); this.mats.clear(); for (const t of this.tex || []) t.dispose(); this.A?.tex.dispose(); }
}
