// Layered terrain: eroded landforms, ground cover blended by height, worn paths with soft edges,
// rock on steep faces and a coarser reading of the same cover in the distance.
import * as THREE from './three.js';
import { patch, LOOK } from './mats.js';
import { tier } from './relief.js';
import { NOREFL } from './renderer.js';
import { EXT, wantLand, defer, built, layerOf, meanOf } from './exteriors_assets.js';
import { clamp, smooth, lerp } from '../util.js';
import { ALBEDO } from './albedo.js';
import { wantFlora } from './exteriors_flora.js';

// ---------------------------------------------------------------- noise
const hash2 = (i, j) => { let h = Math.imul(i, 374761393) + Math.imul(j, 668265263) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function vn(x, z) {
  const i = Math.floor(x), j = Math.floor(z), u = x - i, v = z - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const p = hash2(i, j), q = hash2(i + 1, j), r = hash2(i, j + 1), s = hash2(i + 1, j + 1);
  return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b;
}
export function fbm(x, z, o = 4) { let s = 0, a = 0.5, t = 0; for (let i = 0; i < o; i++) { s += a * vn(x, z); t += a; a *= 0.5; const nx = x * 1.6 - z * 1.2 + 17.1; z = x * 1.2 + z * 1.6 + 3.7; x = nx; } return s / t; }

// Sample a baked landform ('range' | 'loess' | 'hills'); `scale` metres per repeat. Returns 0..1.
function bil(A, n, u, v) {
  const x = u * n, y = v * n, i = Math.floor(x), j = Math.floor(y), fu = x - i, fv = y - j, m = n - 1;
  const i0 = i & m, i1 = (i + 1) & m, j0 = (j & m) * n, j1 = ((j + 1) & m) * n;
  return (A[j0 + i0] * (1 - fu) + A[j0 + i1] * fu) * (1 - fv) + (A[j1 + i0] * (1 - fu) + A[j1 + i1] * fu) * fv;
}
export function form(name, x, z, scale = 1000, ox = 0, oz = 0) {
  const F = EXT.land?.[name]; if (!F) return fbm(x / scale * 6, z / scale * 6);
  return bil(F.h, EXT.land.n, x / scale + ox, z / scale + oz);
}
// The same landform with its finest crests worn away; `r` is the blur in cells.
export function softForm(name, r = 6) {
  const F = EXT.land?.[name]; if (!F) return (x, z, scale = 1000) => fbm(x / scale * 6, z / scale * 6);
  const id = 'soft' + r, n = EXT.land.n, M = n - 1;
  if (!F[id]) {
    let a = F.h.slice(), b = new Float32Array(n * n);
    for (let pass = 0; pass < 2; pass++) for (const [s, t] of [[1, n], [n, 1]]) {
      for (let j = 0; j < n; j++) {
        let sum = 0; const o = j * t;
        for (let i = -r; i <= r; i++) sum += a[o + (i & M) * s];
        for (let i = 0; i < n; i++) { b[o + i * s] = sum / (2 * r + 1); sum += a[o + ((i + r + 1) & M) * s] - a[o + ((i - r) & M) * s]; }
      }
      [a, b] = [b, a];
    }
    let lo = 1, hi = 0; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; }
    for (let i = 0; i < a.length; i++) a[i] = (a[i] - lo) / (hi - lo || 1);
    F[id] = a;
  }
  const A = F[id];
  return (x, z, scale = 1000, ox = 0, oz = 0) => bil(A, n, x / scale + ox, z / scale + oz);
}
export function flowAt(name, x, z, scale = 1000, ox = 0, oz = 0) {
  const F = EXT.land?.[name]; return F ? bil(F.f, EXT.land.n, x / scale + ox, z / scale + oz) : 0.3;
}

// ---------------------------------------------------------------- paths
// A smoothed polyline with a fast distance query.
export class Path {
  constructor(pts, w = 2, o = {}) {
    const c = new THREE.CatmullRomCurve3(pts.map(p => new THREE.Vector3(p[0], 0, p[1])), false, 'centripetal');
    this.len = c.getLength(); this.w = w; this.o = o;
    const n = Math.max(2, Math.ceil(this.len / 1.5));
    this.p = c.getSpacedPoints(n).map(v => [v.x, v.z]);
    this.cell = 16; this.grid = new Map(); const reach = w / 2 + (o.reach || 6);
    for (let i = 0; i < n; i++) {
      const [ax, az] = this.p[i], [bx, bz] = this.p[i + 1];
      for (let gx = Math.floor((Math.min(ax, bx) - reach) / 16); gx <= Math.floor((Math.max(ax, bx) + reach) / 16); gx++)
        for (let gz = Math.floor((Math.min(az, bz) - reach) / 16); gz <= Math.floor((Math.max(az, bz) + reach) / 16); gz++) {
          const key = gx * 4096 + gz; let l = this.grid.get(key); if (!l) this.grid.set(key, l = []); l.push(i);
        }
    }
    this.reach = reach;
  }
  // Signed offset from the centre line (Infinity when far); this.s holds the distance along.
  off(x, z) {
    const l = this.grid.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16)); let best = Infinity;
    if (l) for (const i of l) {
      const [ax, az] = this.p[i], [bx, bz] = this.p[i + 1], dx = bx - ax, dz = bz - az;
      const t = clamp(((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1), 0, 1), ex = x - ax - dx * t, ez = z - az - dz * t, d = ex * ex + ez * ez;
      if (d < best) { best = d; this.sg = dx * ez - dz * ex < 0 ? -1 : 1; this.s = (i + t) * 1.5; }
    }
    return best === Infinity ? Infinity : Math.sqrt(best) * this.sg;
  }
  dist(x, z) { return Math.abs(this.off(x, z)); }
  // How worn the ground is here, 0..1.
  wear(x, z) {
    const d = this.dist(x, z); if (d === Infinity) return 0;
    const w = this.w / 2 * (0.8 + 0.4 * vn(x * 0.15 + 9, z * 0.15)), soft = this.o.soft ?? Math.max(0.5, w * 0.6);
    let v = smooth(w + soft, w - soft * 0.5, d + (vn(x * 0.9, z * 0.9) - 0.5) * soft);
    if (this.o.ruts) { const r = Math.abs(d - this.o.ruts); v *= 0.35 + 0.65 * smooth(0.55, 0.2, r); }
    return v * (this.o.k ?? 1);
  }
}

// ---------------------------------------------------------------- material
const TILE = { meadow: 3, turf: 3.5, soil: 3, packed: 4, litter: 2.6, duff: 2.6, moss: 3, loess: 4, loesswall: 7, cracked: 3.5, rock: 9, scree: 3, cinder: 3, mud: 4, furrow: 4, aerial: 40 };
const ROUGH = { mud: 0.55, packed: 0.85, rock: 0.8, loess: 0.95 };

// layers: [base, patch, path, extra, cliff], each 'name' or { n, c: tint, t: tile, r: rough }
function landMat(o) {
  const L = o.layers.map(l => (typeof l === 'string' ? { n: l } : l));
  while (L.length < 5) L.push(L[L.length - 1]);
  const T = tier(), hi = T.steps >= 10, mid = T.steps > 0;
  const idx = L.map(l => layerOf(l.n)), tiles = L.map(l => 1 / (l.t || TILE[l.n] || 4));
  const tints = L.map(l => { const c = new THREE.Color(l.c ?? 0xffffff); if (l.to) { const m = meanOf(l.n), t = new THREE.Color(l.to); c.setRGB(t.r / m[0], t.g / m[1], t.b / m[2]); } return new THREE.Vector4(c.r * (l.g || 1), c.g * (l.g || 1), c.b * (l.g || 1), l.r ?? ROUGH[l.n] ?? 0.92); });
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, vertexColors: true });
  const far = o.far || {};
  const u = {
    tLA: { value: EXT.landA }, tLD: { value: EXT.landD }, tSplat: { value: o.splat }, uSplat: { value: o.splatR },
    uLi: { value: idx }, uLt: { value: tiles }, uLc: { value: tints },
    uLp: { value: new THREE.Vector4(o.cover ?? 0.4, o.coverF ?? 0.08, o.slope ?? 0.72, o.sharp ?? 0.3) },
    uLq: { value: new THREE.Vector4(far.d0 ?? 60, far.d1 ?? 400, far.k ?? 7, o.macro ?? 0.25) },
    uFarC: { value: new THREE.Vector4(...new THREE.Color(far.c ?? 0xffffff).toArray(), far.mix ?? 0) },
    uWat: { value: new THREE.Vector4(o.water ?? -1e5, o.shore ?? 1.5, o.strata ?? 0, o.canopy ?? 0) },
    uCanC: { value: new THREE.Color(o.canopyC ?? 0x3a4a28) },
  };
  const pars = `uniform highp sampler2DArray tLA, tLD; uniform sampler2D tSplat; uniform vec4 uSplat, uLp, uLq, uFarC, uWat; uniform vec3 uCanC;
uniform float uLi[5]; uniform float uLt[5]; uniform vec4 uLc[5]; varying vec4 vL;
vec3 lA(int i, vec2 uv, vec2 dx, vec2 dy){ return textureGrad(tLA, vec3(uv, uLi[i]), dx, dy).rgb; }
vec3 lD(int i, vec2 uv, vec2 dx, vec2 dy){ return textureGrad(tLD, vec3(uv, uLi[i]), dx, dy).rgb; }
float hb(float w, float ha, float hb_){ float a = ha + (1.0 - w) * 1.2, b = hb_ + w * 1.2, mx = max(a, b) - uLp.w; a = max(a - mx, 0.0); b = max(b - mx, 0.0); return b / max(a + b, 1e-4); }
`;
  const body = `
vec3 lN = normalize(vWN); vec2 lp = vW.xz; vec3 lV = cameraPosition - vW; float lDist = length(lV); lV /= lDist;
float lFar = smoothstep(uLq.x, uLq.y, lDist);
vec3 n1 = texture2D(tNoise, lp * uLp.y * 0.25).rgb, n2 = texture2D(tNoise, lp * 0.013 + 0.37).rgb, n3 = texture2D(tCloud, lp * 0.0011).rgb;
vec3 n4 = texture2D(tNoise, lp * 0.21).rgb;
vec2 suv = (lp - uSplat.xy) * uSplat.zw; vec2 se = min(suv, 1.0 - suv); float inside = smoothstep(0.0, 0.06, min(se.x, se.y));
vec4 sp = texture2D(tSplat, suv) * inside;
${o.inside ? 'float vIn = 1.0 - inside;' : 'float vIn = 1.0;'}
float jit = (n4.g - 0.5) * 0.5 + (n1.g - 0.5) * 0.4;
float cv = (n1.r * 0.55 + n2.r * 0.3 + n4.r * 0.15 - 0.5) * 2.6 + uLp.x;
float wB = clamp(smoothstep(0.15, 0.85, cv) + sp.r + vL.x * vIn, 0.0, 1.0);
wB *= 1.0 - vL.w;
float wC = clamp(sp.g + jit * 0.5 * step(0.01, sp.g), 0.0, 1.0);
float wD = clamp(max(sp.b, vL.y * vIn) + jit * 0.6 * step(0.01, max(sp.b, vL.y * vIn)), 0.0, 1.0);
float wE = smoothstep(uLp.z + 0.06, uLp.z - 0.1, lN.y + (n1.g - 0.5) * 0.25 + (n2.g - 0.5) * 0.2);
vec2 gx = dFdx(lp), gy = dFdy(lp); float gyw = dFdy(vW.y), gxw = dFdx(vW.y);
// two scales of the same cover hide the repeat
mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
float sw = smoothstep(0.4, 0.6, n2.g);
vec2 q = lp;
${hi ? `// a short parallax march through the base cover
if (lDist < 14.0) { float k = (1.0 - smoothstep(8.0, 14.0, lDist)) * 0.05; int li = wC > 0.5 ? 2 : wD > 0.5 ? 3 : wB > 0.5 ? 1 : 0; float t = uLt[li];
  vec2 st = -lV.xz / max(lV.y, 0.35) * k / 6.0; float dz = 0.0; vec2 qq = q;
  for (int i = 0; i < 6; i++) { float h = 1.0 - lD(li, qq * t, gx * t, gy * t).b; if (dz >= h) break; dz += 1.0 / 6.0; qq += st; }
  q = qq; }` : ''}
vec3 col = vec3(0.0); vec3 dn = vec3(0.5); float rgh = 0.9;
#define LAYER(i, W) { float t = uLt[i]; vec2 a = q * t + float(i) * 0.37; \\
  ${mid ? 'vec2 b = rot * q * t * 0.61 + 0.5; vec2 bx = rot * gx * t * 0.61, by = rot * gy * t * 0.61; vec3 c_ = mix(lA(i, a, gx * t, gy * t), lA(i, b, bx, by), sw * 0.6); vec3 d_ = mix(lD(i, a, gx * t, gy * t), lD(i, b, bx, by), sw * 0.6);' : 'vec3 c_ = lA(i, a, gx * t, gy * t); vec3 d_ = lD(i, a, gx * t, gy * t);'} \\
  if (lFar > 0.0) { float f = t / uLq.z; vec3 c2 = lA(i, rot * lp * f, rot * gx * f, rot * gy * f); vec3 d2 = lD(i, rot * lp * f, rot * gx * f, rot * gy * f); c_ = mix(c_, c2, lFar * 0.85); d_ = mix(d_, d2, lFar * 0.85); } \\
  c_ *= uLc[i].rgb; float w_ = (W); float m_ = i == 0 ? 1.0 : hb(w_, dn.b, d_.b); \\
  col = mix(col, c_, m_); dn = mix(dn, d_, m_); rgh = mix(rgh, uLc[i].a, m_); }
LAYER(0, 1.0)
if (wB > 0.01) LAYER(1, wB)
if (wD > 0.01) LAYER(3, wD)
if (wC > 0.01) LAYER(2, wC)
vec3 bn = vec3((dn.x - 0.5) * 2.0, 0.0, -(dn.y - 0.5) * 2.0);
float cav = mix(0.72, 1.08, dn.b);
if (wE > 0.01) {
  // cliffs are projected from the side
  float t = uLt[4] * mix(1.0, 0.25, lFar); vec2 bw = pow(abs(lN.xz) + 1e-3, vec2(4.0)); bw /= bw.x + bw.y;
  vec2 ua = vec2(vW.z, -vW.y) * t, ub = vec2(vW.x, -vW.y) * t;
  vec3 ce = vec3(0.0), de = vec3(0.0);
  ${mid ? 'vec2 ax_ = vec2(gx.y, -gxw) * t, ay_ = vec2(gy.y, -gyw) * t, bx_ = vec2(gx.x, -gxw) * t, by_ = vec2(gy.x, -gyw) * t; ce = lA(4, ua, ax_, ay_) * bw.x + lA(4, ub, bx_, by_) * bw.y; de = lD(4, ua, ax_, ay_) * bw.x + lD(4, ub, bx_, by_) * bw.y;' : 'vec2 uc = bw.x > bw.y ? ua : ub; vec2 ux_ = vec2(gx.x + gx.y, gxw) * t, uy_ = vec2(gy.x + gy.y, gyw) * t; ce = lA(4, uc, ux_, uy_); de = lD(4, uc, ux_, uy_);'}
  ce *= uLc[4].rgb;
  if (uWat.z > 0.0) { float s = sin(vW.y * uWat.z + n2.r * 6.0) * 0.5 + 0.5; ce *= 0.82 + 0.3 * s * (0.5 + n1.r); }
  float m_ = hb(wE, dn.b, de.b);
  col = mix(col, ce, m_); rgh = mix(rgh, uLc[4].a, m_); cav = mix(cav, mix(0.7, 1.1, de.b), m_);
  vec2 e2 = de.xy * 2.0 - 1.0; bn = mix(bn, vec3(e2.x * bw.y, e2.y, e2.x * bw.x) * 1.3, m_);
}
col *= 1.0 + ((n2.r - 0.5) * 1.2 + (n3.g - 0.5) * 1.4 + (n1.g - 0.5) * 0.6) * uLq.w * 2.0;
col = mix(col, col * uFarC.rgb, lFar * uFarC.a);
// distant woodland reads as a mottled canopy
if (uWat.w > 0.0) { float cw = uWat.w * smoothstep(uLq.x, uLq.y * 0.6, lDist) * (1.0 - wE * 0.8) * (1.0 - vL.w);
  float cl = texture2D(tCloud, lp * 0.02).r, cl2 = texture2D(tNoise, lp * 0.05).b;
  vec3 cc = uCanC * (0.55 + 0.9 * cl) * (0.7 + 0.6 * cl2) * (0.8 + 0.4 * n3.r);
  col = mix(col, cc, clamp(cw * (0.75 + n3.g * 0.5), 0.0, 1.0)); bn += vec3(cl - 0.5, 0.0, cl2 - 0.5) * cw; }
// damp margin along water
float shore = 1.0 - smoothstep(0.0, uWat.y, vW.y - uWat.x + (n4.r - 0.5) * uWat.y * 0.6);
col *= mix(1.0, 0.55, shore); rgh = mix(rgh, 0.35, shore * 0.8);
${o.glsl || ''}
float lAO = (1.0 - sp.a) * vL.z;
diffuseColor.rgb = col;
`;
  patch(m, 'ground', {
    key: 'land' + LOOK.tier + (o.id || '') + (o.inside ? 'i' : ''), laid: true, wet: o.wet ?? 0.3, macro: 0, u,
    vpars: 'attribute vec4 aL; varying vec4 vL;\n', vmain: 'vL = aL;', fpars: pars,
    frag: [
      ['#include <color_fragment>', body + '#include <color_fragment>'],
      ['#include <normal_fragment_maps>', `roughnessFactor = clamp(rgh + (dn.b - 0.5) * 0.15, 0.05, 1.0);\nnormal = normalize(mat3(viewMatrix) * normalize(lN + bn * ${o.bump ?? 0.9}));`],
      ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.6; material.specularF90 *= 0.5;'],
      ['#include <aomap_fragment>', '#include <aomap_fragment>\nreflectedLight.indirectDiffuse *= cav * lAO; reflectedLight.indirectSpecular *= cav * lAO; reflectedLight.directDiffuse *= mix(1.0, cav, 0.6) * mix(1.0, lAO, 0.5);'],
    ],
  });
  return m;
}

// ---------------------------------------------------------------- the ground of a set
// Grid lines: even spacing across [a, b], then growing outward to `ext` either side.
function lines(a, b, step, ext, grow) {
  const n = Math.max(1, Math.ceil((b - a) / step)), s = (b - a) / n, mid = [];
  for (let i = 0; i <= n; i++) mid.push(a + i * s);
  const lo = [], hi = []; let d = s, p = 0;
  while (p < ext) { d *= grow; p = Math.min(ext, p + d); lo.push(a - p); hi.push(b + p); }
  return lo.reverse().concat(mid, hi);
}

/* land(S, {
 *   h(x,z)            height; may use form() since it is only read once assets are in
 *   core: [x0,z0,x1,z1] finely meshed and painted area; step: spacing there; ext: reach beyond
 *   layers, cover, slope ... see landMat
 *   paths: [Path]
 *   paint(x, z, y, out) adds to out[0] patch, out[1] path, out[2] extra, out[3] shade
 *   vert(x, z, y, ny, out, col) sets far weights out[0] patch, out[1] extra, out[2] openness, out[3] bare, and a tint
 * }) */
export function land(S, o) {
  const k = S.k, G = { o, paths: o.paths || [], h: o.h || (() => 0), blobs: [] };
  G.wear = (x, z) => { let w = 0; for (const p of G.paths) w = Math.max(w, p.wear(x, z)); return w; };
  const tmp = [0, 0, 0, 0];
  G.at = (x, z, out = tmp) => {
    out[0] = out[1] = out[2] = out[3] = 0;
    for (const p of G.paths) { const w = p.wear(x, z); if (w > out[1]) out[1] = w; }
    if (o.paint) o.paint(x, z, G.h(x, z), out);
    for (const b of G.blobs) { const d = Math.hypot(x - b[0], z - b[1]) / b[2]; if (d < 1) out[b[3]] = Math.max(out[b[3]], b[4] * smooth(1, 0.3, d)); }
    return out;
  };
  // a soft disc of one channel: 0 patch, 1 path, 2 extra, 3 shade
  G.blob = (x, z, r, ch = 3, v = 0.5) => { G.blobs.push([x, z, r, ch, v]); return G; };
  if (S.dry) return G;
  S.land = G; wantLand(k);
  const like = o.like || 'dirt';
  k.lands.push({ x: 0, z: 0, r: 1e5, fn: (x, z) => G.h(x, z), mat: like, col: new THREE.Color(o.likeC ?? 0xffffff) });
  if (o.shape) defer(k, () => { G.h = o.shape(G); }, 0);
  defer(k, () => {
    const lo = k.lo, min = !LOOK.tier;
    let core = o.core;
    if (!core) { core = [1e9, 1e9, -1e9, -1e9]; for (const q of S.L.zones) core = [Math.min(core[0], q.x0), Math.min(core[1], q.z0), Math.max(core[2], q.x1), Math.max(core[3], q.z1)]; if (core[0] > core[2]) core = [-20, -20, 20, 20]; const pad = o.pad ?? 16; core = [core[0] - pad, core[1] - pad, core[2] + pad, core[3] + pad]; }
    G.core = core;
    o.prep?.(G);
    // paint
    const cw = core[2] - core[0], cd = core[3] - core[1], res = Math.max(o.texel || 0.25, Math.max(cw, cd) / (lo ? 256 : 512));
    const W = Math.ceil(cw / res), H = Math.ceil(cd / res), px = new Uint8Array(W * H * 4), v4 = [0, 0, 0, 0];
    // bucket the blobs so that painting stays quick
    const all = G.blobs; G.blobs = [];
    const acc = new Float32Array(W * H * 4);
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { G.at(core[0] + (i + 0.5) * res, core[1] + (j + 0.5) * res, v4); acc.set(v4, (j * W + i) * 4); }
    for (const b of all) {
      const i0 = Math.max(0, Math.floor((b[0] - b[2] - core[0]) / res)), i1 = Math.min(W - 1, Math.ceil((b[0] + b[2] - core[0]) / res)), j0 = Math.max(0, Math.floor((b[1] - b[2] - core[1]) / res)), j1 = Math.min(H - 1, Math.ceil((b[1] + b[2] - core[1]) / res));
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(core[0] + (i + 0.5) * res - b[0], core[1] + (j + 0.5) * res - b[1]) / b[2]; if (d < 1) { const q = (j * W + i) * 4 + b[3]; acc[q] = Math.max(acc[q], b[4] * smooth(1, 0.3, d)); } }
    }
    for (let i = 0; i < acc.length; i++) px[i] = clamp(acc[i], 0, 1) * 255;
    G.sample = (x, z, ch) => { const i = Math.floor((x - core[0]) / res), j = Math.floor((z - core[1]) / res); return i < 0 || j < 0 || i >= W || j >= H ? 0 : acc[(j * W + i) * 4 + ch]; };
    const splat = new THREE.DataTexture(px, W, H); splat.magFilter = splat.minFilter = THREE.LinearFilter; splat.needsUpdate = true;
    // mesh
    const step = (o.step || 1) * (min ? 3 : lo ? 2 : 1), grow = (o.grow || 1.07) + (min ? 0.12 : lo ? 0.06 : 0), ext = o.ext ?? 1500;
    const inner = o.mesh || core;
    const X = lines(inner[0], inner[2], step, ext, grow), Z = lines(inner[1], inner[3], step, ext, grow), nx = X.length, nz = Z.length, N = nx * nz;
    const P = new Float32Array(N * 3), Nn = new Float32Array(N * 3), C = new Float32Array(N * 3), A = new Float32Array(N * 4), col = new THREE.Color();
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const q = (j * nx + i) * 3; P[q] = X[i]; P[q + 1] = G.h(X[i], Z[j]); P[q + 2] = Z[j]; }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const q = j * nx + i, l = j * nx + Math.max(0, i - 1), r = j * nx + Math.min(nx - 1, i + 1), d = Math.max(0, j - 1) * nx + i, u = Math.min(nz - 1, j + 1) * nx + i;
      const ax = (P[l * 3 + 1] - P[r * 3 + 1]) / (P[r * 3] - P[l * 3]), az = (P[d * 3 + 1] - P[u * 3 + 1]) / (P[u * 3 + 2] - P[d * 3 + 2]), il = 1 / Math.hypot(ax, 1, az);
      Nn[q * 3] = ax * il; Nn[q * 3 + 1] = il; Nn[q * 3 + 2] = az * il;
      // hollows hold less sky
      const R = 3, L2 = j * nx + Math.max(0, i - R), R2 = j * nx + Math.min(nx - 1, i + R), D2 = Math.max(0, j - R) * nx + i, U2 = Math.min(nz - 1, j + R) * nx + i;
      const span = (P[R2 * 3] - P[L2 * 3] + P[U2 * 3 + 2] - P[D2 * 3 + 2]) / 4 + 1e-3, hol = ((P[L2 * 3 + 1] + P[R2 * 3 + 1] + P[D2 * 3 + 1] + P[U2 * 3 + 1]) / 4 - P[q * 3 + 1]) / span;
      v4[0] = 0; v4[1] = 0; v4[2] = clamp(1 - hol * 1.6, 0.45, 1); v4[3] = 0;
      col.setRGB(1, 1, 1); const ridge = clamp(1 - hol * 0.5, 0.85, 1.12); col.multiplyScalar(ridge);
      o.vert?.(P[q * 3], P[q * 3 + 2], P[q * 3 + 1], il, v4, col);
      C[q * 3] = col.r; C[q * 3 + 1] = col.g; C[q * 3 + 2] = col.b; A.set(v4, q * 4);
    }
    const mat = landMat({ ...o, splat, splatR: new THREE.Vector4(core[0], core[1], 1 / (W * res), 1 / (H * res)) });
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(Nn, 3));
    g.setAttribute('color', new THREE.BufferAttribute(C, 3)); g.setAttribute('aL', new THREE.BufferAttribute(A, 4));
    const I = new Uint32Array((nx - 1) * (nz - 1) * 6); let n = 0;
    for (let j = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) {
      const a = j * nx + i, b = a + 1, c = a + nx, d = c + 1;
      if (o.hole?.(X[i], Z[j], X[i + 1], Z[j + 1])) continue;
      if (Math.abs(P[a * 3 + 1] - P[d * 3 + 1]) < Math.abs(P[b * 3 + 1] - P[c * 3 + 1])) { I[n++] = a; I[n++] = c; I[n++] = d; I[n++] = a; I[n++] = d; I[n++] = b; }
      else { I[n++] = a; I[n++] = c; I[n++] = b; I[n++] = b; I[n++] = c; I[n++] = d; }
    }
    g.setIndex(new THREE.BufferAttribute(I.subarray(0, n), 1)); g.computeBoundingSphere(); g.computeBoundingBox();
    const mesh = G.mesh = new THREE.Mesh(g, mat); mesh.name = 'land'; mesh.receiveShadow = true; mesh.castShadow = !!o.cast;
    mesh.matrixAutoUpdate = false; if (!o.reflect) mesh.layers.set(NOREFL);
    mat.addEventListener('dispose', () => splat.dispose());
    built(k, grp => grp.add(mesh));
  }, 5);
  return G;
}

// A ring of eroded mountains around a set, for horizons beyond the walkable ground.
export function range(S, { r0 = 600, r1 = 2200, h = 300, y = -20, kind = 'range', scale = 2400, cx = 0, cz = 0, seed = 0, arc = null, layers = ['aerial', 'turf', 'scree', 'scree', 'rock'], mask, ...o } = {}) {
  const k = S.k; if (S.dry) return;
  wantLand(k);
  defer(k, () => {
    const lo = k.lo, na = !LOOK.tier ? 96 : lo ? 160 : 384, nr = !LOOK.tier ? 12 : lo ? 20 : 48;
    const a0 = arc ? arc[0] : 0, a1 = arc ? arc[1] : Math.PI * 2;
    const P = [], A = [], C = [], I = [], col = new THREE.Color();
    const H = (x, z, t, a) => {
      const env = smooth(0, 0.45, t) * (arc ? smooth(a0, a0 + 0.3, a) * smooth(a1, a1 - 0.3, a) : 1) * (mask ? mask(a, x, z) : 1);
      return y + h * env * (0.15 + form(kind, x, z, scale, seed * 0.37, seed * 0.61) * 1.1);
    };
    for (let j = 0; j <= nr; j++) for (let i = 0; i <= na; i++) {
      const t = j / nr, a = lerp(a0, a1, i / na), r = lerp(r0, r1, t ** 1.3), x = cx + Math.sin(a) * r, z = cz + Math.cos(a) * r;
      P.push(x, H(x, z, t, a), z);
      const f = flowAt(kind, x, z, scale, seed * 0.37, seed * 0.61);
      A.push(0, 0, clamp(1.15 - f * 0.9, 0.5, 1), 0); col.setScalar(clamp(1.1 - f * 0.4, 0.75, 1.1)); C.push(col.r, col.g, col.b);
      if (i < na && j < nr) { const q = j * (na + 1) + i; I.push(q, q + na + 1, q + 1, q + 1, q + na + 1, q + na + 2); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aL', new THREE.Float32BufferAttribute(A, 4)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
    g.setIndex(I); g.computeVertexNormals();
    const splat = new THREE.DataTexture(new Uint8Array(4), 1, 1); splat.needsUpdate = true;
    const mat = landMat({ far: { d0: 100, d1: 600, k: 12 }, slope: 0.8, ...o, layers, splat, splatR: new THREE.Vector4(1e6, 1e6, 1, 1) });
    const mesh = new THREE.Mesh(g, mat); mesh.name = 'range'; mesh.matrixAutoUpdate = false; if (!o.reflect) mesh.layers.set(NOREFL);
    built(k, grp => grp.add(mesh));
  }, 6);
}

// ---------------------------------------------------------------- ground described by other sets
const lin = (a, c) => new THREE.Color(a[0] * c.r, a[1] * c.g, a[2] * c.b);
const SHARED = {
  grass: { layers: ['meadow', 'turf', 'packed', 'soil', 'rock'], cover: 0.35, canopy: 0.5 },
  drygrass: { layers: ['turf', 'meadow', 'packed', 'soil', 'rock'], cover: 0.3 },
  dirt: { layers: ['packed', 'soil', 'scree', 'turf', 'rock'], cover: 0.4, canopy: 0.55 },
  forest: { layers: ['moss', 'litter', 'mud', 'duff', 'rock'], cover: 0.4, canopy: 0.8 },
  needles: { layers: ['duff', 'moss', 'mud', 'litter', 'rock'], cover: 0.4, canopy: 0.8 },
};
export const layered = mat => !!SHARED[mat];
// Takes over a plain heightfield of natural ground, unless its set is barren or asks to keep it.
export function adoptTerrain(k, mat, c, cx, cz, size, fn, o, plain) {
  wantLand(k); wantFlora(k);
  const rec = { x: cx, z: cz, r: size / 2, fn, mat, col: new THREE.Color(c), paths: [] };
  k.lands.push(rec); (k.adopted ||= []).push(rec);
  defer(k, S => {
    if (S.barren || S.plainLand || o.plain || k !== S.k || !EXT.landA || size < 200) { k.lands.splice(k.lands.indexOf(rec), 1); for (const p of rec.paths) p.plain(); plain(); return; }
    const P = SHARED[mat], base = lin(ALBEDO[mat] || [0.2, 0.2, 0.2], rec.col), tmp = new THREE.Color();
    const L0 = P.layers.map((n, i) => {
      if (i === 0) { const m = meanOf(n), t = new THREE.Color(m[0], m[1], m[2]).lerp(base, 0.5); return { n, to: t }; }
      if (i === 2 && rec.paths[0]) return { n: rec.paths[0].mat === 'gravel' ? 'scree' : rec.paths[0].mat === 'path' ? 'soil' : 'packed' };
      return n;
    });
    let core = [1e9, 1e9, -1e9, -1e9]; for (const q of S.L.zones) core = [Math.min(core[0], q.x0), Math.min(core[1], q.z0), Math.max(core[2], q.x1), Math.max(core[3], q.z1)];
    if (core[0] > core[2] || S.inside) core = [cx - 30, cz - 30, cx + 30, cz + 30]; else core = [core[0] - 24, core[1] - 24, core[2] + 24, core[3] + 24];
    const prev = S.land; k.lands.splice(k.lands.indexOf(rec), 1);
    const y0 = fn((core[0] + core[2]) / 2, (core[1] + core[3]) / 2);
    const G = land(S, {
      h: fn, core, step: Math.max(1, (core[2] - core[0]) / 90), ext: Math.min(size / 2, 3000), layers: L0, cover: P.cover, canopy: P.canopy || 0, canopyC: 0x34402a, like: mat, likeC: c, slope: 0.74,
      paths: rec.paths.map(p => p.path),
      paint: (x, z, y, v) => { if (mat === 'dirt') v[2] = smooth(0.5, 0.68, fbm(x * 0.06, z * 0.06)) * 0.8; },
      vert: (x, z, y, ny, v, col) => {
        if (mat === 'dirt') v[1] = smooth(0.45, 0.65, fbm(x * 0.03, z * 0.03)) * 0.7;
        if (o.tint) { tmp.copy(rec.col); o.tint(tmp, x, y, z); if (!tmp.equals(rec.col)) { const green = tmp.g > tmp.r * 1.1; if (green) { v[1] = 0; v[3] = 0; } else { col.setRGB(clamp(tmp.r / rec.col.r, 0.5, 1.6), clamp(tmp.g / rec.col.g, 0.5, 1.6), clamp(tmp.b / rec.col.b, 0.5, 1.6)); } } }
        if (y > y0 - 30 && !S.inside) v[3] = Math.max(v[3], 0.8);
      },
    });
    G.shared = true; if (prev) S.land = prev;
    for (const t of k.flora?.list || []) if (t.x > core[0] && t.x < core[2] && t.z > core[1] && t.z < core[3]) G.blob(t.x, t.z, t.r, 3, 0.3);
  }, 4);
  return rec;
}
