// Baked light. Each baked set has a world-space volume of irradiance (tests/spaceballs/gfx/bake), so it needs no
// lightmap coordinates and survives changes of detail. The few strongest lamps keep only a shadow mask in the
// volume and are worked out per pixel. A set that has changed much since its bake falls back to live light.
import * as THREE from './three.js';
import { SEAMS } from './seams.js';
import { SL, put, putC, slot } from './light.js';
import { BAKES } from './bakes.js';
import { bytes } from '../app/assets.js';
import { inflate, decode } from '../core/pack.js';
import { GT } from './tuning.js';

export const LIVE_CH = new Set([4, 5, 6]);
const HEROES = 8;
const lum = (r, g, b) => 0.2126 * r + 0.7152 * g + 0.0722 * b;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------ what belongs in a bake (shared with the baker)
export function boxOf(B, given) {
  const o = B.lit?.bake; if (given || o?.box) return (given || o.box).slice();
  const def = B.def, room = B.stageInfo?.().room;
  if (room && B.indoors) {
    const b = [room[0] - 0.3, room[1] - 0.2, room[2] - 0.3, room[3] + 0.3, room[4] + 0.2, room[5] + 0.3], S = B.bake;
    if (S?.lo && S.hi) {
      // a modelled set's shell and lamps often reach past its nominal room
      const lo = [S.lo.x, S.lo.y, S.lo.z], hi = [S.hi.x, S.hi.y, S.hi.z], want = b.slice();
      for (const l of S.lights || []) if (!l.live) for (const p of [l.pos, l.to]) if (p) [p.x, p.y, p.z].forEach((v, i) => { want[i] = Math.min(want[i], v - 0.6); want[i + 3] = Math.max(want[i + 3], v + 0.6); });
      for (let i = 0; i < 3; i++) {
        const grow = i === 1 ? 2.5 : 3;
        b[i] = Math.min(b[i], Math.max(b[i] - (i === 1 ? 1 : grow), Math.max(lo[i], Math.min(want[i], b[i] - 1))));
        b[i + 3] = Math.max(b[i + 3], Math.min(b[i + 3] + grow, Math.min(hi[i], Math.max(want[i + 3], b[i + 3] + (i === 1 ? 2 : 1)))));
      }
    }
    return b;
  }
  const b = def.bounds || [-20, -20, 20, 20], y = def.floor || 0;
  const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, hx = Math.min(40, (b[2] - b[0]) / 2), hz = Math.min(40, (b[3] - b[1]) / 2);
  return [cx - hx, y - 1, cz - hz, cx + hx, y + 14, cz + hz];
}
export const solid = m => !!m && m.visible !== false && !m.isShaderMaterial && m.colorWrite !== false && !(m.transparent && !m.depthWrite) && m.blending !== THREE.AdditiveBlending && m.userData.bake !== false;
// Parts a set hides only while the lens sits inside them still belong in its light.
const STAYS = { rv: ['dash'] };
export function eachStatic(B, fn) {
  const stay = STAYS[B.id] || [];
  const walk = (o, kept) => {
    kept ||= stay.includes(o.name) || o.userData.bake === 'static';
    if (!kept && (!o.visible || o.userData.bake === false || o.userData.bake === 'dynamic')) return;
    if (o.isMesh && !o.isSkinnedMesh && !o.isBatchedMesh && o.geometry?.attributes.position && !o.geometry.isInstancedBufferGeometry && [].concat(o.material).some(solid)) fn(o);
    for (const c of o.children) walk(c, kept);
  };
  walk(B.root);
}

const v3 = p => (Array.isArray(p) ? p.slice(0, 3) : [p.x, p.y, p.z]);
const idOf = p => p.map(v => Math.round(v * 10)).join(',');
const srgb = c => new THREE.Color().setRGB(c[0], c[1], c[2], THREE.SRGBColorSpace);

// Every lamp of a set in one form. `color` is irradiance-scaled; `src` is the live object it came from.
export function lampsOf(B, R) {
  const out = [], st = B.out?.stage, c = new THREE.Color();
  const paired = new Set();
  if (st?.lights && st.U) {
    const U = st.U;
    const shown = new Map(st.lights.map(l => [idOf(l.p), l]));
    const all = B.bake?.lights ? B.bake.lights.map(l => ({ ...l, p: v3(l.pos), to: l.to && v3(l.to), c0: l.color, dir: l.dir && v3(l.dir) })) : null;
    let list = all;
    if (!list) {
      // recover the gain the set gave its lamps, for those beyond the live cap
      const f = st.lights.find(l => l.i > 0 && l.c && l.ch !== 7), g0 = f ? f.base.r / Math.max(1e-6, srgb(f.c).r * f.i) || 1 : 1;
      list = [...st.lights, ...(st.meta?.lights || []).filter(l => !shown.has(idOf(l.p)))].map(l => ({ ...l, c0: (l.base || srgb(l.c).multiplyScalar(l.i * g0)).clone().multiplyScalar(U.uFill?.value.w ?? 1) }));
    }
    for (const l of list) {
      const id = idOf(l.p), s = shown.get(id), ch = l.ch || 0;
      // the live lamp knows the colour and level the variant gave it
      const fw = U.uFill?.value.w ?? 1;
      const base = all && s ? s.base.clone().multiplyScalar(fw) : l.c0;
      const k = Math.PI; // the set shader adds this light without dividing by pi
      let real = null;
      if (l.real) { const m = l.to ? l.p.map((v, i) => (v + l.to[i]) / 2) : l.p; real = (st.real || []).find(r => Math.hypot(r.pos.x - m[0], r.pos.y - m[1], r.pos.z - m[2]) < 0.05) || null; if (real) paired.add(real); }
      const live = !!(l.live ?? (l.bake === false || LIVE_CH.has(ch))) || !!l.flicker;
      out.push({ id: 's' + id, kind: 'stage', pos: l.p, to: l.to || null, color: [base.r * k, base.g * k, base.b * k], range: l.r, name: l.name || null, fall: l.fall ?? 0.15, dir: l.dir || null, cone: l.cone || 0, size: l.size || 0, shadow: !!l.shadow, live, src: s || null, real, ch, paired: !!real });
    }
  }
  for (const l of B.lights) {
    if (paired.has(l) || l.fx) continue;
    if (R?.lampColor) R.lampColor(l, c); else c.set(l.color);
    const i = l.i * (l.k ?? 1) * (R?.lampK ?? 1), p = v3(l.pos);
    out.push({ id: 'p' + idOf(p), kind: 'point', pos: p, name: l.name || null, to: l.to ? v3(l.to) : null, color: [c.r * i, c.g * i, c.b * i], range: l.range || 14, dir: l.dir ? v3(l.dir) : null, cone: l.cone || 0, size: l.size || 0, rect: l.rect, shadow: !!l.shadow,
      live: l.bake === false || !!l.flicker || !!l.pulse || !(l.i > 0), src: l });
  }
  return out;
}

// A coarse picture of where the set's surfaces are, to notice when it has been rebuilt.
const SG = 8;
export function signature(B, box) {
  const n = SG * SG * SG, acc = new Float32Array(n), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3(), M = new THREE.Matrix4();
  B.root.updateMatrixWorld(true);
  const ext = [box[3] - box[0], box[4] - box[1], box[5] - box[2]];
  const add = (geo, W, budget) => {
    const P = geo.attributes.position, I = geo.index, cnt = Math.floor((I ? I.count : P.count) / 3), step = Math.max(1, Math.floor(cnt / budget));
    for (let t = 0; t < cnt; t += step) {
      const i = t * 3; a.fromBufferAttribute(P, I ? I.getX(i) : i).applyMatrix4(W); b.fromBufferAttribute(P, I ? I.getX(i + 1) : i + 1).applyMatrix4(W); c.fromBufferAttribute(P, I ? I.getX(i + 2) : i + 2).applyMatrix4(W);
      const area = e.subVectors(b, a).cross(f.subVectors(c, a)).length() * 0.5 * step;
      const x = Math.floor(((a.x + b.x + c.x) / 3 - box[0]) / ext[0] * SG), y = Math.floor(((a.y + b.y + c.y) / 3 - box[1]) / ext[1] * SG), z = Math.floor(((a.z + b.z + c.z) / 3 - box[2]) / ext[2] * SG);
      if (x >= 0 && y >= 0 && z >= 0 && x < SG && y < SG && z < SG) acc[(z * SG + y) * SG + x] += area;
    }
  };
  eachStatic(B, o => {
    if (o.isInstancedMesh) { const s = Math.max(1, Math.floor(o.count / 64)); for (let i = 0; i < o.count; i += s) { o.getMatrixAt(i, M); add(o.geometry, M.premultiply(o.matrixWorld), 200); } }
    else add(o.geometry, o.matrixWorld, 20000);
  });
  return Array.from(acc, v => Math.round(Math.log2(1 + v * 4) * 10));
}
// 1 when two signatures agree, 0 when they share nothing.
export function alike(a, b) {
  if (!a || !b || a.length !== b.length) return 0;
  let d = 0, s = 0; for (let i = 0; i < a.length; i++) { d += Math.abs(a[i] - b[i]); s += Math.max(a[i], b[i]); }
  return s ? 1 - d / s : 1;
}

// ------------------------------------------------------------ the volume
export function unpack(pk) {
  const m = pk.meta, [nx, ny, nz] = m.dim, D = nz * m.slabs, n = nx * ny * D, src = pk.u8(m.data), out = new Uint8Array(n * 4);
  for (let ch = 0; ch < 4; ch++) for (let r = 0; r < ny * D; r++) { let v = 0; for (let x = 0; x < nx; x++) { const i = r * nx + x; v = (v + src[ch * n + i]) & 255; out[i * 4 + ch] = v; } }
  return { m, data: out };
}

// Irradiance on a surface facing n, from the mean and the lean of the light (Geomerics' fit).
export function lean(dx, dy, dz, nx, ny, nz) {
  const R = Math.min(0.99, Math.hypot(dx, dy, dz) * 0.5); if (R < 1e-3) return 1;
  const q = 0.5 + 0.5 * (dx * nx + dy * ny + dz * nz) / (2 * R), p = 1 + 2 * R, a = (1 - R) / (1 + R);
  return a + (1 - a) * (p + 1) * q ** p;
}
export function falloff(h, d2) {
  const r2 = h.range * h.range; if (d2 >= r2) return 0;
  if (h.kind === 'stage') { const k = 1 - d2 / r2, a = k * k / (1 + d2 * h.fall); return a / (1 + a * GT.giNearK); }
  const q = d2 / r2, w = (1 - q * q) ** 2; return w / Math.max(Math.sqrt(d2), Math.max(h.size || 0, 0.3)) ** 1.6;
}

export class Volume {
  constructor({ m, data }) { this.m = m; this.data = data; this.cell = [0, 1, 2].map(i => (m.hi[i] - m.lo[i]) / (m.dim[i] - 1)); }
  // Trilinear read of one slab into out[0..3], 0..1.
  read(x, y, z, slab, out) {
    const { lo, dim } = this.m, [nx, ny, nz] = dim, d = this.data;
    const fx = clamp((x - lo[0]) / this.cell[0], 0, nx - 1.001), fy = clamp((y - lo[1]) / this.cell[1], 0, ny - 1.001), fz = clamp((z - lo[2]) / this.cell[2], 0, nz - 1.001);
    const ix = fx | 0, iy = fy | 0, iz = fz | 0, tx = fx - ix, ty = fy - iy, tz = fz - iz;
    out[0] = out[1] = out[2] = out[3] = 0;
    for (let k = 0; k < 8; k++) {
      const a = k & 1, b = (k >> 1) & 1, c = k >> 2, w = (a ? tx : 1 - tx) * (b ? ty : 1 - ty) * (c ? tz : 1 - tz) / 255;
      const o = (((iz + c + slab * nz) * ny + iy + b) * nx + ix + a) * 4;
      out[0] += d[o] * w; out[1] += d[o + 1] * w; out[2] += d[o + 2] * w; out[3] += d[o + 3] * w;
    }
    return out;
  }
  inside(x, y, z) {
    const { lo, hi } = this.m, e = Math.min(x - lo[0], y - lo[1], z - lo[2], hi[0] - x, hi[1] - y, hi[2] - z);
    return clamp(1 + e / GT.giEdgeM, 0, 1);
  }
}

// The volume a self-baked set carries (js/stage/world.js: L1 harmonics per cell, cell centred) in this form.
// Cells buried in walls take their neighbours' light, and the whole is eased a little so that people walking
// through it are not lit in blotches.
export function fromStage(vol, inside = true) {
  const [nx, ny, nz] = vol.n, n = nx * ny * nz, A = vol.ind?.sh, D = vol.dir?.sh, S = vol.ind?.S;
  let sh = new Float32Array(n * 12); const L = new Float32Array(n);
  let mi = 0, md = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 12;
    for (let j = 0; j < 12; j++) sh[o + j] = (A ? A[o + j] : 0) + (D ? D[o + j] : 0);
    L[i] = lum(sh[o], sh[o + 1], sh[o + 2]);
    if (A) mi += lum(A[o], A[o + 1], A[o + 2]); if (D) md += lum(D[o], D[o + 1], D[o + 2]);
  }
  const sorted = Float32Array.from(L).sort(), med = Math.max(1e-4, sorted[n >> 1]), top = Math.max(med, sorted[Math.floor(n * 0.97)]);
  const stand = []; for (let i = 0; i < n; i++) { const y = (((i / nx) | 0) % ny + 0.5) * (vol.hi[1] - vol.lo[1]) / ny; if (y > 0.6 && y < 2.4 && L[i] > med * 0.06) stand.push(L[i]); }
  stand.sort((a, b) => a - b); const mid = stand.length > 8 ? stand[stand.length >> 1] : med;
  const idx = (x, y, z) => (z * ny + y) * nx + x;
  const around = (i, f) => {
    const x = i % nx, y = ((i / nx) | 0) % ny, z = (i / (nx * ny)) | 0;
    if (x > 0) f(i - 1); if (x < nx - 1) f(i + 1); if (y > 0) f(i - nx); if (y < ny - 1) f(i + nx); if (z > 0) f(i - nx * ny); if (z < nz - 1) f(i + nx * ny);
  };
  let ok = Uint8Array.from(L, v => (v > med * 0.06 ? 1 : 0));
  if (ok.some(v => v)) for (let pass = 0; pass < 6; pass++) {
    const next = ok.slice(); let left = 0;
    for (let i = 0; i < n; i++) {
      if (ok[i]) continue;
      let c = 0; const o = i * 12; sh.fill(0, o, o + 12);
      around(i, j => { if (ok[j]) { c++; for (let k = 0; k < 12; k++) sh[o + k] += sh[j * 12 + k]; } });
      if (c) { for (let k = 0; k < 12; k++) sh[o + k] /= c; next[i] = 1; } else left++;
    }
    ok = next; if (!left) break;
  }
  const soft = new Float32Array(n * 12);
  for (let z = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) {
    const i = idx(x, y, z), o = i * 12; let w = 4;
    for (let k = 0; k < 12; k++) soft[o + k] = sh[o + k] * 4;
    around(i, j => { w++; for (let k = 0; k < 12; k++) soft[o + k] += sh[j * 12 + k]; });
    for (let k = 0; k < 12; k++) soft[o + k] /= w;
    const l = lum(soft[o], soft[o + 1], soft[o + 2]);
    if (l > top) { const s = (top + (l - top) / (1 + (l - top) / top)) / l; for (let k = 0; k < 12; k++) soft[o + k] *= s; }
  }
  sh = soft;
  let peak = 1e-3; for (let i = 0; i < n; i++) peak = Math.max(peak, sh[i * 12], sh[i * 12 + 1], sh[i * 12 + 2]);
  const scale = peak * 1.02, data = new Uint8Array(n * 8), q = v => Math.round(clamp(v, 0, 1) * 255);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    const o = i * 12, l = lum(sh[o], sh[o + 1], sh[o + 2]), d = i * 4, e = (n + i) * 4; mean += l;
    for (let k = 0; k < 3; k++) data[d + k] = q(Math.sqrt(Math.max(0, sh[o + k]) / scale));
    data[d + 3] = S ? q(S[i]) : 255;
    let dx = 0, dy = 0, dz = 0;
    if (l > 1e-6) { dx = lum(sh[o + 3], sh[o + 4], sh[o + 5]) / l; dy = lum(sh[o + 6], sh[o + 7], sh[o + 8]) / l; dz = lum(sh[o + 9], sh[o + 10], sh[o + 11]) / l; }
    const len = Math.hypot(dx, dy, dz), s = len > 1.9 ? 1.9 / len : 1;
    data[e] = q(dx * s / 4 + 0.5); data[e + 1] = q(dy * s / 4 + 0.5); data[e + 2] = q(dz * s / 4 + 0.5); data[e + 3] = 255;
  }
  const cell = [0, 1, 2].map(i => (vol.hi[i] - vol.lo[i]) / vol.n[i]);
  return { m: { own: true, inside, lo: vol.lo.map((v, i) => v + cell[i] / 2), hi: vol.hi.map((v, i) => v - cell[i] / 2), dim: [nx, ny, nz], slabs: 2, scale, mean: [mi / n, md / n, 0, 0], level: mean / n, mid, lamps: [], heroes: [] }, data };
}

// ------------------------------------------------------------ shaders
const S = i => `sbU[${SL.gi + i}]`;
// gi+0: lo, k   gi+1: 1/extent, scale   gi+2: gain rgb, indoors   gi+3: dim, slabs   gi+4: offset, heroes, ambient kept, env mean
// gi+5: gain on figures, share of the lean given as direct light, strength of body shadows, sun mode (1 shadow only, 2 masked)
// gi+6: least light on figures, most light on figures, how far figures even it out, typical level
// gi+7: per pooled lamp, the share that reaches whatever the bake lights (two slots)
const blank3 = () => { const t = new THREE.Data3DTexture(new Uint8Array(4), 1, 1, 1); t.needsUpdate = true; return t; };
const GU = { sbVol: { value: null }, sbHero: { value: new Float32Array(HEROES * 16) } };

export function shader(heroes) {
  if (!GU.sbVol.value) GU.sbVol.value = blank3();
  const H = heroes ? HEROES : 0;
  return {
    key: 'g2' + H, uniforms: GU,
    pars: (fam, fig) => `
uniform highp sampler3D sbVol;
${H ? `uniform vec4 sbHero[${H * 4}];` : ''}
vec3 sbMean = vec3(0.), sbLean = vec3(0.), sbAll = vec3(0.), sbLean0 = vec3(0.); vec4 sbMask = vec4(1.), sbMask2 = vec4(1.); float sbOpen = 1., sbSunVis = 1., sbIn = 0., sbBody = 1., sbFigK = 1.;
float sbLampVis(int i) { return mix(1., i < 4 ? ${S(7)}[i] : ${S(8)}[min(i - 4, 3)], sbGi); }
vec4 sbTap(vec3 g, float s) { vec4 d = ${S(3)}; return textureLod(sbVol, vec3(g.xy, (g.z + s) / d.w), 0.); }
float sbLeanK(vec3 D, vec3 n) {
  float R = min(length(D) * .5, .99); if (R < .002) return 1.;
  float q = .5 + .5 * dot(D, n) / (2. * R), p = 1. + 2. * R, a = (1. - R) / (1. + R);
  return a + (1. - a) * (p + 1.) * pow(q, p);
}
vec3 sbAt(vec3 n) { return sbMean * sbLeanK(sbLean, n); }
vec3 sbWhole(vec3 n) { return sbAll * sbLeanK(sbLean0, n); }
${H ? `
// One of the strongest lamps, with the falloff it was baked with.
bool sbHeroAt(int i, vec3 w, out vec3 d, out vec3 c) {
  vec4 P = sbHero[i * 4], Q = sbHero[i * 4 + 1];
  vec3 ab = Q.xyz - P.xyz; float L2 = dot(ab, ab);
  vec3 o = L2 > 1e-4 ? P.xyz + ab * clamp(dot(w - P.xyz, ab) / L2, 0., 1.) : P.xyz;
  d = o - w; float dd = dot(d, d), r2 = P.w * P.w; c = vec3(0.);
  if (dd >= r2) return false;
  float dist = sqrt(dd); d /= max(dist, 1e-3);
  vec4 C = sbHero[i * 4 + 2], K = sbHero[i * 4 + 3];
  float att;
  if (Q.w >= 0.) { att = 1. - dd / r2; att = att * att / (1. + dd * Q.w); att = att / (1. + att * ${GT.giNearK.toFixed(2)}); }
  else { float t = dd / r2; att = (1. - t * t); att = att * att / pow(max(dist, -Q.w), 1.6); }
  if (K.w > -1.5) att *= smoothstep(K.w, mix(K.w, 1., Q.w >= 0. ? .6 : .5), dot(-d, K.xyz));
  int ch = int(C.w + .5);
  c = C.rgb * att * (ch < 4 ? sbMask[ch] : sbMask2[ch - 4]) * ${S(2)}.rgb;
  return att > 0.;
}` : ''}
void sbFetch(vec3 w, vec3 gn, vec3 n) {
  vec4 A = ${S(0)}; if (A.w <= 0.) return;
  vec3 p = w + gn * ${S(4)}.x, q = (p - A.xyz) * ${S(1)}.xyz;
  sbIn = ${S(2)}.w;
  vec3 e = min(q, 1. - q) / ${S(1)}.xyz;
  // indoors the edge of the volume carries on past it
  sbGi = A.w * (sbIn > .5 ? 1. : clamp(1. + min(e.x, min(e.y, e.z)) / ${GT.giEdgeM.toFixed(2)}, 0., 1.));
  if (sbGi <= 0.) return;
  vec3 dim = ${S(3)}.xyz, g = (clamp(q, 0., 1.) * (dim - 1.) + .5) / dim;
  vec4 a = sbTap(g, 0.), b = sbTap(g, 1.);
  sbMean = a.rgb * a.rgb * ${S(1)}.w * ${S(2)}.rgb; sbLean = b.xyz * 4. - 2.; sbOpen = b.w; sbVis = a.w;
  if (${S(5)}.w > 1.5) sbSunVis = mix(1., a.w, sbGi); else if (${S(5)}.w > .5) sbSunVis = 1. - sbGi;
  ${H ? `if (${S(3)}.w > 2.5) sbMask = sbTap(g, 2.); if (${S(3)}.w > 3.5) sbMask2 = sbTap(g, 3.);` : ''}
  ${fig ? `{ vec4 F = ${S(6)}; sbFigK = ${S(5)}.x;
    if (F.w > 0.) { // people stay readable in the dark corners and are not blown out under a lamp
      vec3 sum = sbMean;
      ${H ? `for (int i = 0; i < ${H}; i++) { if (float(i) >= ${S(4)}.y) break; vec3 hd, hc; if (sbHeroAt(i, w, hd, hc)) sum += hc * .25; }` : ''}
      float l = dot(sum, vec3(.2126, .7152, .0722)) * sbFigK;
      float t = clamp(F.w * pow(max(l, 1e-4) / F.w, 1. - F.z), F.x, F.y);
      if (l > 1e-4) sbFigK *= t / l; else sbMean = vec3(t / max(sbFigK, 1e-3));
    }
    sbMean *= sbFigK;
    // light from straight overhead leaves faces in shadow; on a stage it is bounced in from the sides
    sbLean.y *= mix(1., ${GT.giFaceTopK.toFixed(2)}, sbIn); }` : ''}
  sbAll = sbMean; sbLean0 = sbLean;
  sbIrradiance = sbAt(n);
}
`,
    begin: (fam, fig) => `sbFetch(sbW, normalize((vec4(nonPerturbedNormal, 0.) * viewMatrix).xyz), sbWN);`,
    // indoors the sun's shadow map holds only the people and props, and darkens the baked light under them
    shadow: fig => `sbBody = mix(1., sbSh0, ${S(5)}.z * ${fig ? '.5' : '1.'} * smoothstep(-.1, .35, dot(nonPerturbedNormal, directLight.direction)));`,
    direct: (fam, fig) => `
if (sbGi > 0.) {
  IncidentLight hl; hl.visible = true;
  // the part of the light that leans one way arrives as a lamp would, with highlights and scattering
  float dl = length(sbLean), share = ${S(5)}.y * sbIn;
  if (share > 0. && dl > .05) {
    vec3 dw = sbLean / dl; float part = min(dl, 2.) * .5 * share;
    vec3 dc = sbMean * (4. * part);
    sbMean *= 1. - part; sbLean *= (1. - share) / max(1. - part, .05);
    hl.direction = sbToView(dw); hl.color = dc * sbGi * sbBody${fig ? ' * sbKeepA' : ''};
    vec3 hs0 = reflectedLight.directSpecular, hd0 = reflectedLight.directDiffuse;
    RE_Direct(hl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    vec3 hs = reflectedLight.directSpecular - hs0;
    reflectedLight.directSpecular = hs0 + hs / (1. + max(hs.r, max(hs.g, hs.b)) * ${fig ? '.5' : '1.5'}) * ${fig ? '.8' : '.5'} * saturate(dl);
    ${fig ? '' : 'reflectedLight.directDiffuse = hd0 + (reflectedLight.directDiffuse - hd0) * sbAmbK;'}
  } else if (sbBody < 1.) sbMean *= mix(1., sbBody, .5);
${H ? `  for (int i = 0; i < ${H}; i++) {
    if (float(i) >= ${S(4)}.y) break;
    vec3 hd, hc;
    if (!sbHeroAt(i, sbW, hd, hc)) continue;
    hc *= sbGi * sbBody${fig ? ' * sbKeepA * sbFigK' : ''};
    ${fig ? `// part of a high lamp reaches the sides of a person as bounce
    float side = ${GT.giFaceWrapK.toFixed(2)} * saturate(hd.y);
    sbMean += hc * side * .25 / max(sbGi * sbKeepA, 1e-3); hc *= 1. - side;` : ''}
    sbIrradiance += hc * saturate(dot(sbWN, hd));
    hl.direction = sbToView(hd); hl.color = hc;
    ${fig ? '' : `vec3 hs0 = reflectedLight.directSpecular;`}
    RE_Direct(hl, geometryPosition, geometryNormal, geometryViewDir, geometryClearcoatNormal, material, reflectedLight);
    ${fig ? '' : `{ vec3 hs = reflectedLight.directSpecular - hs0; reflectedLight.directSpecular = hs0 + hs / (1. + max(hs.r, max(hs.g, hs.b)) * 1.5) * .7; }`}
  }` : ''}
}`,
    indirect: (fam, fig) => `
if (sbGi > 0.) {
  // what the old ambient gave way to
  irradiance = irradiance * mix(1., ${S(4)}.z, sbGi) + sbAt(sbWN) * sbGi * sbAmbK;
  // reflections follow how bright this spot is, and take on its colour
  vec3 rw = normalize((vec4(reflect(-geometryViewDir, geometryNormal), 0.) * viewMatrix).xyz);
  vec3 here = sbWhole(rw) * RECIPROCAL_PI + max(sbIrradiance - sbWhole(sbWN), 0.) * .12;
  float was = max(${S(4)}.w, 1e-3), now = dot(here, vec3(.2126, .7152, .0722));
  vec3 refl = mix(radiance * clamp(now / was, .15, 2.5), here, .35 + .5 * material.roughness);
  radiance = mix(radiance, refl * mix(.6, 1., sbOpen) * mix(1., sbBody, .5), sbGi * ${fig ? '.6' : '.85'});
  #ifdef USE_CLEARCOAT
  clearcoatRadiance *= mix(1., clamp(now / was, .15, 2.5), sbGi);
  #endif
}`,
  };
}

// ------------------------------------------------------------ runtime
const files = new Map();
export const bakeKey = (set, variant) => (BAKES[`${set}:${variant}`] ? `${set}:${variant}` : BAKES[set] ? set : null);
function fetchBake(key) {
  if (!files.has(key)) files.set(key, bytes(`gfx/bake/${BAKES[key]}`).then(inflate).then(b => unpack(decode(b))).catch(e => { files.delete(key); console.warn(`bake ${key}: ${e.message}`); return null; }));
  return files.get(key);
}

export class BakedLight {
  constructor(R) {
    this.R = R; this.gain = 1; this.tint = new THREE.Color(1, 1, 1); this.k = 0; this.vol = null; this.tex = null; this.key = null; this.why = '';
    this._a = [0, 0, 0, 0]; this._b = [0, 0, 0, 0]; this._c = [0, 0, 0, 0]; this._d = [0, 0, 0, 0]; this._g = new THREE.Color(); this._t = new THREE.Color(); this._f = new THREE.Color(1, 1, 1);
    this.marked = []; this.follow = []; this.heroes = []; this.quiet = []; this.figK = 1; this.liveK = 0; this.even = [0, 0, 0, 0];
    SEAMS.gi.sample = (p, out, n) => this.sample(p, out || new THREE.Color(), n);
    SEAMS.gi.dir = (p, out) => this.dir(p, out || new THREE.Vector3());
  }
  get on() { return !!this.vol && this.k > 0; }
  get own() { return !!this.vol?.m.own; }
  preload(keys) { return Promise.all([...new Set(keys)].filter(Boolean).map(fetchBake)); }

  // `given` hands over a volume directly; the baker uses it to measure what it has just made.
  async enter(B, given) {
    this.leave();
    const R = this.R, o = B.lit?.bake;
    if ((!R.q.bake && !given) || o === false) { this.why = 'off'; return; }
    const own = B.baked?.stage?.vol;
    if (own?.n && (own.ind || own.dir) && own.n.every(v => v > 1)) return this.adopt(B);
    const key = given ? 'given' : bakeKey(B.id, B.variant || ''); if (!key) { this.why = 'none'; return; }
    const gen = this.gen, got = given || await fetchBake(key);
    if (gen !== this.gen || !got) return;
    const m = got.m;
    if (!!m.inside !== !!R.inside) { this.why = 'look'; return; }
    if (m.model && B.bake?.name && m.model !== B.bake.name) { this.why = 'changed'; return; }
    const box = [...m.lo, ...m.hi];
    const same = B.giSig?.key === key ? B.giSig.v : alike(m.sig, signature(B, box)); B.giSig = { key, v: same };
    this.match = same;
    if (same < GT.giMatchK) { this.why = 'changed'; return; }
    const lamps = new Map(lampsOf(B, R).map(l => [l.id, l]));
    const found = m.lamps.filter(id => lamps.has(id));
    if (m.lamps.length && found.length < m.lamps.length * 0.6) { this.why = 'lamps'; return; }
    this.use(B, key, got);
    // remember how the lamps stood, to follow them when they dim
    m.lamps.forEach((id, i) => {
      const l = lamps.get(id); if (!l) return;
      if (l.src) {
        const rest = m.rest?.[i] ?? 1;
        let was;
        if (l.kind === 'stage' && l.src.base) was = [l.src.base.r * rest, l.src.base.g * rest, l.src.base.b * rest];
        else { l.src.giWas ||= this.now(l, [0, 0, 0]); was = l.src.giWas; }
        this.follow.push({ l, was });
      }
      const r = l.kind === 'stage' ? l.real : l.src; if (r) { r.giOff = true; this.marked.push(r); }
    });
    this.baked = new Set(found);
    const st = B.out?.stage;
    if (st?.lights && st.U) { this.stage = st; for (const l of st.lights) l.u.w = this.baked.has('s' + idOf(l.p)) ? 1 : 0; }
    this.heroes = m.heroes.slice(0, HEROES).map(h => ({ ...h, f: this.follow.find(q => q.l.id === h.id) }));
    // the set's own shadows are in the bake; only what moves still casts
    if (m.inside && R.q.shadow) B.root.traverse(x => { if (x.isMesh && x.castShadow) { x.castShadow = false; this.quiet.push(x); } });
    this.fit();
    this.update(0);
  }
  // A set lit by its own bake lends that light to the people and things in it.
  adopt(B) {
    const K = B.baked;
    B.giOwn ||= fromStage(K.stage.vol, !K.sun);
    this.use(B, 'own:' + (K.stage.file || B.id), B.giOwn); this.match = 1; this.lent = K;
    this.lentLamps = new Set(K.lamps || []);
    this.fit(); this.update(0);
  }
  use(B, key, got) {
    const m = got.m;
    this.why = ''; this.key = key; this.B = B; this.vol = new Volume(got);
    const [nx, ny, nz] = m.dim;
    this.tex = new THREE.Data3DTexture(got.data, nx, ny, nz * m.slabs); this.tex.format = THREE.RGBAFormat; this.tex.type = THREE.UnsignedByteType;
    this.tex.minFilter = this.tex.magFilter = THREE.LinearFilter; this.tex.unpackAlignment = 1; this.tex.needsUpdate = true;
    GU.sbVol.value = this.tex;
    this.gain = 1; this.tint.setRGB(1, 1, 1);
  }
  now(l, out) {
    if (l.kind === 'stage') { const u = l.src.u; out[0] = u.x; out[1] = u.y; out[2] = u.z; }
    else { const s = l.src, c = this._t.set(s.color), i = s.i * (s.k ?? 1); out[0] = c.r * i; out[1] = c.g * i; out[2] = c.b * i; }
    return out;
  }
  // Hold the baked room near the brightness the live one had, so exposure and faces stay where they were fitted.
  fit() {
    if (!this.vol) return;
    const R = this.R, m = this.vol.m, T = R.trim || {}, o = (typeof this.B.lit?.bake === 'object' && this.B.lit.bake) || {};
    const total = m.mean[0] + m.mean[1] + m.mean[2];
    const e = R.envMean?.all, env = e ? lum(e.r, e.g, e.b) * Math.PI * R.envI : 0.5;
    this.envMean = Math.max(1e-3, env / Math.PI);
    const ft = T.giTint || [1, 1, 1], st0 = (this.stage && T.fillTint) || [1, 1, 1]; this._f.setRGB(ft[0] * st0[0], ft[1] * st0[1], ft[2] * st0[2]);
    this.figK = T.giFace ?? 1; this.even = [0, 0, 0, 0];
    if (m.own) {
      this.liveK = this.lentLamps.size ? (T.giLive ?? GT.giLiveK) : 0;
      // the set's own units; people are brought part of the way to the level faces are exposed for
      const g0 = this.lent.stage.gain ?? 1, here = Math.max(1e-3, m.mid * g0);
      let want = GT.giFaceI * (R.shotLevel ?? 1) / Math.max(0.2, R.exposure || 1);
      this.level = (m.k ?? 1) * (T.gi ?? 1) * (o.k ?? 1);
      if (m.inside) {
        // keep near the level the set's author lit people to with live lamps
        const was = this.authored();
        if (was > 0) { want = was * GT.giOwnK * (1 - this.liveK * 0.4); this.figK *= clamp(want / (here * this.level), 0.3, 4); const t = here * this.level * this.figK; this.even = [t * GT.giFaceFloorK, t * GT.giFaceCeilK, GT.giFaceEvenK, t]; }
        else this.figure(here * this.level, want);
      }
      this.want = this.k = 1;
      return;
    }
    let k = 1;
    if (m.inside) {
      const hemi = lum(R.hemi.color.r, R.hemi.color.g, R.hemi.color.b) * R.hemiI * 0.6;
      const G0 = R.giBase || { sun: R.sunBase, counter: R.counterBase };
      const sun = lum(R.sun.color.r, R.sun.color.g, R.sun.color.b) * G0.sun * 0.3 + (R.counter.visible ? G0.counter * 0.25 : 0);
      const st = this.stage;
      let want;
      if (st) {
        const U = st.U, sh = U.uShape?.value || { y: 1 }, amb = U.uK2?.value.y ?? 1, s = U.uSky.value, g = U.uGnd.value;
        want = (env + hemi) * amb * sh.y * GT.giEnvK + sun * U.uDirK.value.x * (T.direct ?? 1) + lum(s.r + g.r, s.g + g.g, s.b + g.b) * 0.5 * Math.PI * (T.grad ?? 1)
          + (m.mean[3] ?? m.mean[1] + m.mean[2]) * (T.fill ?? 1);
        want *= GT.giStageK;
      } else want = (env + hemi + sun) * GT.giMatchLiveK + (m.mean[1] + m.mean[2]) * 0.6;
      if (m.target) want = m.target;
      k = clamp(want / Math.max(total, 1e-4), 0.25, 6);
      if (m.fit && !m.target) k = m.fit * GT.giStageK; // measured by the baker against the live picture
    } else this.envMean = 0.3;
    this.level = k * (m.k ?? 1) * (T.gi ?? 1) * (o.k ?? 1);
    if (m.inside) this.figure(Math.max(1e-3, (m.mid || total) * this.level), GT.giFaceI * (R.shotLevel ?? 1) / Math.max(0.2, R.exposure || 1));
    // outdoors a different sun or sky than the one baked hands back to live light
    this.want = m.inside || m.look === R.raw?.id ? 1 : 0;
    this.k = this.want;
    for (const r of this.marked) r.giOff = this.k > 0;
  }
  // Mean irradiance the live light of a self-baked set gave people standing in it.
  authored() {
    const R = this.R, m = this.vol.m; if (!this.lentLamps.size || !R.hemi) return 0;
    const e = R.envMean?.side, G0 = R.giBase || { sun: R.sunBase, counter: R.counterBase };
    let base = (e ? lum(e.r, e.g, e.b) * Math.PI * R.envI : 0.4) + lum(R.hemi.color.r, R.hemi.color.g, R.hemi.color.b) * R.hemiI * 0.6;
    base += lum(R.sun.color.r, R.sun.color.g, R.sun.color.b) * G0.sun * 0.25 + (R.counter.visible ? G0.counter * 0.25 : 0);
    const out = [], y = m.lo[1] + 1, N = 7;
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const x = m.lo[0] + (m.hi[0] - m.lo[0]) * (0.2 + 0.6 * i / (N - 1)), z = m.lo[2] + (m.hi[2] - m.lo[2]) * (0.2 + 0.6 * j / (N - 1));
      let s = 0;
      for (const l of this.lentLamps) { const d2 = (l.pos.x - x) ** 2 + (l.pos.y - y) ** 2 + (l.pos.z - z) ** 2; s += (l.i0 ?? l.i) * (R.lampK ?? 1) * falloff({ range: l.range || 14, size: 0.3 }, d2) * 0.25; }
      out.push(s);
    }
    out.sort((a, b) => a - b);
    return base + out[out.length >> 1];
  }
  // People are brought part of the way to the level faces are exposed for.
  figure(here, want) {
    this.figK *= clamp((want / here) ** GT.giFacePull, 0.4, 2.5);
    const t = here * this.figK;
    this.even = [t * GT.giFaceFloorK, t * GT.giFaceCeilK, GT.giFaceEvenK, t];
  }
  leave() {
    this.gen = (this.gen || 0) + 1; this.match = 0;
    for (const r of this.marked) r.giOff = false;
    for (const x of this.quiet) x.castShadow = true;
    if (this.stage) for (const l of this.stage.lights) l.u.w = l.live ? 0 : 1;
    this.marked = []; this.follow = []; this.heroes = []; this.quiet = []; this.stage = null; this.lent = null; this.vol = null; this.B = null; this.k = 0; this.key = null;
    if (this.tex) { this.tex.dispose(); this.tex = null; GU.sbVol.value = blank3(); }
    if (this.R && files.size > 4) for (const k of [...files.keys()].slice(0, files.size - 4)) files.delete(k);
    put(SL.gi, 0, 0, 0, 0); put(SL.gi + 5, 1, 0, 0, 0); put(SL.gi + 7, 1, 1, 1, 1); put(SL.gi + 8, 1, 1, 1, 1); SEAMS.gi.k.value = 0;
  }
  // Is this one of the lamps a self-baked set declared for the people in it?
  lends(l) { return !!this.lent && this.k > 0 && (l.baked === true || l.own === true || this.lentLamps.has(l)); }
  // Share of pooled lamp i that reaches what the bake lights.
  lamp(i, k) { if (i < 8) slot(SL.gi + 7 + (i >> 2))[i & 3] = k; }
  update() {
    if (!this.vol) return;
    const R = this.R, m = this.vol.m, g = this._g, T = R.trim || {};
    // follow dimming and recolouring of the lamps this was baked from
    let a0 = 0, a1 = 0, a2 = 0, b0 = 0, b1 = 0, b2 = 0; const t = this._c;
    for (const f of this.follow) { this.now(f.l, t); a0 += f.was[0]; a1 += f.was[1]; a2 += f.was[2]; b0 += t[0]; b1 += t[1]; b2 += t[2]; }
    const was = lum(a0, a1, a2);
    if (this.lent) {
      const u = this.lent.uniforms?.stBake?.value;
      if (u) g.setRGB(u.x, u.y, u.z); else g.setRGB(1, 1, 1).multiplyScalar(R.dim ?? 1);
      g.multiply(this.tint).multiply(this._f).multiplyScalar(this.level * this.gain);
      const fire = this.lent.uniforms?.stFire?.value.x || 0, tm = R.time || 0;
      if (fire > 0) g.multiplyScalar(1 + fire * (Math.sin(tm * 9.1) * 0.5 + Math.sin(tm * 14.3 + 1) * 0.3));
    } else {
      if (was > 1e-5) {
        const lv = clamp(lum(b0, b1, b2) / was, 0, 2), s = Math.max(b0 + b1 + b2, 1e-6), s0 = a0 + a1 + a2;
        const hue = (x, y) => (lv > 0.02 ? clamp((x / s) / Math.max(y / s0, 1e-3), 0.3, 3) : 1);
        const calm = R.alarmed > 0.3 ? 0.6 : 1;
        g.setRGB(1 + (hue(b0, a0) - 1) * calm, 1 + (hue(b1, a1) - 1) * calm, 1 + (hue(b2, a2) - 1) * calm).multiplyScalar(Math.max(lv, R.alarmed > 0.3 ? (T.alarmKeep ?? 0.9) : 0.04));
      } else g.setRGB(1, 1, 1);
      const F = this.stage?.U.uFill?.value; if (F) { g.r *= F.x; g.g *= F.y; g.b *= F.z; }
      g.multiply(this.tint).multiply(this._f).multiplyScalar(this.level * this.gain * (R.dim ?? 1));
      if (this.stage) for (const l of this.stage.lights) if (l.live === undefined) l.u.w = this.baked.has(l.giId ||= 's' + idOf(l.p)) ? 1 : 0;
    }
    const k = this.k; SEAMS.gi.k.value = k;
    put(SL.gi, m.lo[0], m.lo[1], m.lo[2], k);
    put(SL.gi + 1, 1 / (m.hi[0] - m.lo[0]), 1 / (m.hi[1] - m.lo[1]), 1 / (m.hi[2] - m.lo[2]), m.scale);
    putC(SL.gi + 2, g, m.inside ? 1 : 0);
    put(SL.gi + 3, m.dim[0], m.dim[1], m.dim[2], m.slabs);
    const c = this.vol.cell;
    put(SL.gi + 4, Math.min(0.4, Math.max(c[0], c[1], c[2]) * 0.6), this.heroes.length, m.inside ? (m.own ? 0 : GT.giKeepK) : 0, this.envMean);
    put(SL.gi + 5, this.figK, T.giDirect ?? GT.giDirectK, R.q?.shadow ? (T.giShadow ?? GT.giBodyShadowK) : 0, m.inside ? 1 : m.own ? 2 : 0);
    const ev = this.even, ek = (this.lent ? (R.dim ?? 1) * (this.lent.stage.level ?? 1) : (R.dim ?? 1) * (was > 1e-5 ? clamp(lum(b0, b1, b2) / was, R.alarmed > 0.3 ? 1 : 0.04, 2) : 1)) * this.gain;
    put(SL.gi + 6, ev[0] * ek, ev[1] * ek, ev[2], ev[3] * ek);
    const H = GU.sbHero.value, all = was > 1e-5 ? lum(b0, b1, b2) / was : 1;
    this.heroes.forEach((h, i) => {
      let s = 1;
      if (h.f) { this.now(h.f.l, t); const w = lum(...h.f.was), n = lum(t[0], t[1], t[2]); if (w > 0 && all > 0.02) s = clamp(n / w / all, 0, 2); }
      const to = h.to || h.pos, d = h.dir || [0, -1, 0];
      H.set([h.pos[0], h.pos[1], h.pos[2], h.range, to[0], to[1], to[2], h.kind === 'stage' ? h.fall : -Math.max(h.size, 0.3), h.color[0] * s, h.color[1] * s, h.color[2] * s, h.ch, d[0], d[1], d[2], h.dir ? h.cone : -2], i * 16);
    });
  }

  // Irradiance arriving at p: the mean over all sides, or on a surface facing n.
  sample(p, out, n) {
    if (!this.on) return null;
    const V = this.vol, a = V.read(p.x, p.y, p.z, 0, this._a), b = V.read(p.x, p.y, p.z, 1, this._b), s = V.m.scale;
    const k = n ? lean(b[0] * 4 - 2, b[1] * 4 - 2, b[2] * 4 - 2, n.x, n.y, n.z) : 1;
    out.setRGB(a[0] * a[0] * s * k, a[1] * a[1] * s * k, a[2] * a[2] * s * k);
    this.eachHero(p, (h, f, dx, dy, dz) => {
      const w = f * (n ? Math.max(0, dx * n.x + dy * n.y + dz * n.z) : 0.25);
      out.r += h.color[0] * w; out.g += h.color[1] * w; out.b += h.color[2] * w;
    });
    return out.multiply(this._g);
  }
  eachHero(p, fn) {
    if (!this.heroes.length) return;
    const V = this.vol, M = V.read(p.x, p.y, p.z, 2, this._c), M2 = V.m.slabs > 3 ? V.read(p.x, p.y, p.z, 3, this._d) : M;
    for (const h of this.heroes) {
      let x = h.pos[0], y = h.pos[1], z = h.pos[2];
      if (h.to) { const ux = h.to[0] - x, uy = h.to[1] - y, uz = h.to[2] - z, t = clamp(((p.x - x) * ux + (p.y - y) * uy + (p.z - z) * uz) / (ux * ux + uy * uy + uz * uz || 1), 0, 1); x += ux * t; y += uy * t; z += uz * t; }
      let dx = x - p.x, dy = y - p.y, dz = z - p.z; const d2 = dx * dx + dy * dy + dz * dz, d = Math.sqrt(d2) || 1;
      dx /= d; dy /= d; dz /= d;
      let f = falloff(h, d2) * (h.ch < 4 ? M[h.ch] : M2[h.ch - 4]); if (f <= 0) continue;
      if (h.dir) { const c = -(dx * h.dir[0] + dy * h.dir[1] + dz * h.dir[2]), t = clamp((c - h.cone) / ((1 - h.cone) * 0.55), 0, 1); f *= t * t * (3 - 2 * t); if (f <= 0) continue; }
      fn(h, f, dx, dy, dz);
    }
  }
  // Where the light at p leans from. Writes the unit direction and returns its weight in irradiance.
  lean(p, out) {
    if (!this.on) return 0;
    const V = this.vol, a = V.read(p.x, p.y, p.z, 0, this._a), b = V.read(p.x, p.y, p.z, 1, this._b), g = lum(this._g.r, this._g.g, this._g.b);
    const l = lum(a[0] * a[0], a[1] * a[1], a[2] * a[2]) * V.m.scale * g * 2;
    out.set((b[0] * 4 - 2) * l, (b[1] * 4 - 2) * l, (b[2] * 4 - 2) * l);
    this.eachHero(p, (h, f, dx, dy, dz) => { const w = lum(h.color[0], h.color[1], h.color[2]) * f * g; out.x += dx * w; out.y += dy * w; out.z += dz * w; });
    const w = out.length(); if (w > 1e-6) out.multiplyScalar(1 / w); else out.set(0, 1, 0);
    return w;
  }
  dir(p, out) {
    if (!this.on) return null;
    this.lean(p, out); return out;
  }
  // The light a person standing at p receives.
  ambient(p, out) {
    if (!this.on || !(this.vol.m.inside || this.vol.inside(p.x, p.y, p.z))) return false;
    this.sample(p, out); out.multiplyScalar(this.figK);
    const ev = this.even;
    if (ev[3] > 0) { const l = lum(out.r, out.g, out.b), t = clamp(ev[3] * (Math.max(l, 1e-4) / ev[3]) ** (1 - ev[2]), ev[0], ev[1]); if (l > 1e-4) out.multiplyScalar(t / l); else out.setScalar(t); }
    return true;
  }
}
