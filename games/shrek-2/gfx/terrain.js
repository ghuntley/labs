// Terrain: a height-field mesh painted with up to four blended ground layers.
import * as THREE from '../vendor/three.module.min.js';
import { LIBRARY } from './library.js';
import { TEX } from './texdata.js';
import { install, march } from './surface.js';
import { resolveId, num, natural } from './materials.js';
import { toColor } from './shared.js';
import { mask, band, boundsOf } from './shapes.js';
import { fbm } from '../core/math.js';

const u = value => ({ value });
export const SURFACE_MAT = { grass: 'grass', mud: 'mud', dirt: 'dirt', sand: 'sand', snow: 'snow', stone: 'gravel', wood: 'dirt', water: 'mud', tile: 'cobble', carpet: 'grass', metal: 'gravel', fabric: 'grass' };
const NATURAL = /^(grass|grass_dry|dirt|mud|forest_floor|moss|sand|snow|gravel|scorched)$/;
const SECOND = { grass: 'dirt', grass_dry: 'dirt', dirt: 'grass_dry', mud: 'dirt', forest_floor: 'moss', moss: 'forest_floor', sand: 'sand', snow: 'snow', gravel: 'dirt', scorched: 'dirt' };

// Samples along one axis: even inside [a, b], spreading outward over `ext`.
function axis(a, b, n, ext, m) {
  const out = [], s0 = (b - a) / n, outer = [];
  if (ext > 0 && m > 0) {
    let lo = 1.0001, hi = 4;
    for (let k = 0; k < 40; k++) { const g = (lo + hi) / 2, len = s0 * g * (g ** m - 1) / (g - 1); if (len > ext) hi = g; else lo = g; }
    let x = 0, s = s0; for (let i = 0; i < m; i++) { s *= lo; x += s; outer.push(x); }
  }
  for (let i = outer.length - 1; i >= 0; i--) out.push(a - outer[i]);
  for (let i = 0; i <= n; i++) out.push(a + i * s0);
  for (const o of outer) out.push(b + o);
  return out;
}

function layerOf(l, i) {
  if (typeof l === 'string') l = { material: l };
  const id = resolveId(l.material || l.mat || l.id || l.tex) || 'grass';
  return { ...l, id, L: LIBRARY[id], i };
}

export function makeTerrain(d, ctx) {
  const { mats, q, def } = ctx;
  const [x0, z0, x1, z1] = boundsOf(d.bounds || d.area, def?.bounds);
  const W = x1 - x0, D = z1 - z0;
  const hf = d.height ?? d.terrain ?? def?.terrain ?? def?.floor ?? 0;
  const height = typeof hf === 'function' ? (x, z) => { const y = hf(x, z); return Number.isFinite(y) ? y : 0; } : () => +hf || 0;
  const water = d.water ?? (typeof def?.water === 'number' ? def.water : typeof def?.env?.water === 'number' ? def.env.water : null);

  // ---- layers
  const baseId = resolveId(d.material) || SURFACE_MAT[def?.surface] || 'grass';
  let layers = (d.layers || []).map(layerOf);
  if (!layers.length) {
    layers = [layerOf({ material: baseId, tint: d.tint, scale: d.scale }, 0)];
    if (d.auto !== false && NATURAL.test(baseId)) {
      const surf = d.surfaceAt || (d.material === undefined || d.surfaces ? def?.surfaceAt : null);
      if (surf) {
        const seen = new Map();
        for (let j = 0; j < 24; j++) for (let i = 0; i < 24; i++) { const s = surf(x0 + (i + 0.5) / 24 * W, z0 + (j + 0.5) / 24 * D); const m = s === 'water' ? (baseId === 'sand' ? 'sand_wet' : 'mud') : SURFACE_MAT[s] || resolveId(s); if (m && m !== baseId) seen.set(m, (seen.get(m) || 0) + 1); }
        for (const [m] of [...seen].sort((a, b) => b[1] - a[1]).slice(0, 2)) layers.push(layerOf({ material: m, mask: (x, z) => { const s = surf(x, z); return (s === 'water' ? (baseId === 'sand' ? 'sand_wet' : 'mud') : SURFACE_MAT[s] || resolveId(s)) === m ? 1 : 0; } }, layers.length));
      } else if (SECOND[baseId] !== baseId) layers.push(layerOf({ material: SECOND[baseId], noise: { scale: 14, threshold: 0.62, soft: 0.12 }, opacity: 0.8 }, 1));
      if (typeof hf === 'function') layers.push(layerOf({ material: d.rock || (baseId === 'scorched' ? 'rock_volcanic' : baseId === 'sand' ? 'sandstone' : 'rock'), slope: d.slope ?? 38 }, layers.length));
    }
  } else if (d.material && !layers.some(l => l.id === baseId) && layers[0].mask !== undefined) layers.unshift(layerOf({ material: baseId, tint: d.tint }, 0));
  for (const p of d.paths || []) layers.push(layerOf({ material: 'dirt', ...p, path: p.path || p.points }, layers.length));
  layers = layers.slice(0, 4);
  const N = layers.length;
  const rules = layers.map((l, i) => {
    if (i === 0) return () => 1;
    const fs = [];
    const shape = l.mask ?? l.shape ?? l.where ?? (l.path || l.rect || l.circle || l.ellipse || l.poly || l.polygon || l.box || l.line ? l : null);
    if (shape) fs.push(mask(shape, l.soft ?? 1));
    if (l.slope !== undefined) { const deg = (Array.isArray(l.slope) ? l.slope : [l.slope]).some(v => v > 1.6); const r = deg ? [].concat(l.slope).map(v => v) : [].concat(l.slope).map(v => v * 90); fs.push(((b) => (x, z, y, s) => b(s))(band(Array.isArray(l.slope) ? r : r[0], l.slopeSoft ?? 10))); }
    const hr = l.height ?? l.above ?? (l.below !== undefined ? [-Infinity, l.below] : undefined);
    if (hr !== undefined) { const b = band(hr, l.heightSoft ?? l.soft ?? 1.5); fs.push((x, z, y) => b(y)); }
    if (l.noise !== undefined) fs.push(mask({ noise: l.noise }));
    if (l.surface && def?.surfaceAt) { const want = [].concat(l.surface); fs.push((x, z) => (want.includes(def.surfaceAt(x, z)) ? 1 : 0)); }
    const not = l.avoid || l.except ? mask(l.avoid || l.except, l.soft ?? 1) : null, op = l.opacity ?? l.strength ?? 1;
    if (!fs.length) fs.push(mask({ noise: { scale: 12, threshold: 0.55, seed: i * 7 } }));
    return (x, z, y, s) => { let v = op; for (const f of fs) { v *= f(x, z, y, s); if (v <= 0.001) return 0; } return not ? v * (1 - not(x, z, y, s)) : v; };
  });
  const slopeAt = (x, z, e = 0.75) => Math.atan(Math.hypot(height(x + e, z) - height(x - e, z), height(x, z + e) - height(x, z - e)) / (2 * e)) * 180 / Math.PI;
  // later layers paint over earlier ones
  const weights = (x, z, out = [0, 0, 0, 0]) => {
    out[0] = 1; out[1] = out[2] = out[3] = 0; if (N === 1) return out;
    const y = height(x, z), s = slopeAt(x, z);
    for (let i = 1; i < N; i++) { const w = rules[i](x, z, y, s); if (w > 0) { for (let k = 0; k < i; k++) out[k] *= 1 - w; out[i] = w; } }
    return out;
  };

  // ---- splat map
  const ext = d.extend === true ? 400 : num(d.extend, 0);
  const pad = ext ? Math.min(ext, 60) : 0, sx0 = x0 - pad, sz0 = z0 - pad, SW = W + 2 * pad, SD = D + 2 * pad;
  const maxS = [128, 192, 256, 384, 512][q.level] ?? 256, per = Math.max(SW, SD) / Math.min(maxS, Math.max(32, Math.ceil(Math.max(SW, SD) / (d.splatRes || 0.35))));
  const tw = Math.max(4, Math.round(SW / per)), th = Math.max(4, Math.round(SD / per)), px = new Uint8Array(tw * th * 4), w4 = [0, 0, 0, 0];
  if (N > 1) {
    const acc = new Float32Array(tw * th * 4);
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) { weights(sx0 + (i + 0.5) / tw * SW, sz0 + (j + 0.5) / th * SD, w4); acc.set(w4, (j * tw + i) * 4); }
    // soften stair steps left by hard masks
    for (let j = 0; j < th; j++) for (let i = 0; i < tw; i++) for (let c = 0; c < 4; c++) {
      let s = 0, n = 0;
      for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) { const ii = Math.min(tw - 1, Math.max(0, i + a)), jj = Math.min(th - 1, Math.max(0, j + b)), k = a || b ? 1 : 4; s += acc[(jj * tw + ii) * 4 + c] * k; n += k; }
      px[(j * tw + i) * 4 + c] = Math.round(s / n * 255);
    }
  } else for (let i = 0; i < tw * th; i++) px[i * 4] = 255;
  const splat = new THREE.DataTexture(px, tw, th); splat.magFilter = splat.minFilter = THREE.LinearFilter; splat.needsUpdate = true;

  // ---- mesh
  const cap = [64, 96, 128, 160, 200][q.level] ?? 192;
  let nx, nz;
  if (Array.isArray(d.res)) [nx, nz] = d.res;
  else { const cell = d.cell || (d.res ? Math.max(W, D) / d.res : Math.max(0.5, Math.max(W, D) / cap)); nx = Math.ceil(W / cell); nz = Math.ceil(D / cell); }
  const lim = d.res ? Math.max(cap, 256) : cap; if (Math.max(nx, nz) > lim) { const k = lim / Math.max(nx, nz); nx = Math.ceil(nx * k); nz = Math.ceil(nz * k); }
  if (typeof hf !== 'function') { nx = Math.min(nx, 32); nz = Math.min(nz, 32); }
  nx = Math.max(1, nx); nz = Math.max(1, nz);
  const ring = ext ? Math.round(12 + q.level * 4) : 0;
  const XS = axis(x0, x1, nx, ext, ring), ZS = axis(z0, z1, nz, ext, ring), GW = XS.length, GD = ZS.length, cnt = GW * GD;
  const outer = d.outer || ((x, z, dist) => { const cx = Math.min(x1, Math.max(x0, x)), cz = Math.min(z1, Math.max(z0, z)); const e = height(cx, cz); return d.outer === false ? e : e + (d.rise ?? 0) * Math.min(1, dist / 150) * (0.4 + fbm(x / 90, z / 90, 3, 5)); });
  const P = new Float32Array(cnt * 3), A = new Float32Array(cnt * 4);
  const tintFn = d.colorAt || d.shade;
  const tc = new THREE.Color();
  for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) {
    const x = XS[i], z = ZS[j], k = j * GW + i, dist = Math.hypot(Math.max(x0 - x, x - x1, 0), Math.max(z0 - z, z - z1, 0));
    P[k * 3] = x; P[k * 3 + 1] = dist > 0 ? outer(x, z, dist, height) : height(x, z); P[k * 3 + 2] = z;
    A[k * 4] = A[k * 4 + 1] = A[k * 4 + 2] = A[k * 4 + 3] = 1;
    if (tintFn) { const c = tintFn(x, z, P[k * 3 + 1]); if (typeof c === 'number' && c <= 2) A[k * 4] = A[k * 4 + 1] = A[k * 4 + 2] = c; else if (c !== undefined && c !== null) toColor(c, tc).toArray(A, k * 4); }
  }
  const H = (i, j) => P[(Math.min(GD - 1, Math.max(0, j)) * GW + Math.min(GW - 1, Math.max(0, i))) * 3 + 1];
  if (typeof hf === 'function' && d.ao !== false) {
    const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
    for (let j = 0; j < GD; j++) for (let i = 0; i < GW; i++) {
      const y = H(i, j); let occ = 0;
      for (const [a, b] of dirs) { let m = 0; for (const st of [2, 5, 12]) { const ii = Math.min(GW - 1, Math.max(0, i + a * st)), jj = Math.min(GD - 1, Math.max(0, j + b * st)), dd = Math.hypot(XS[ii] - XS[i], ZS[jj] - ZS[j]); if (dd > 1e-3) m = Math.max(m, (H(ii, jj) - y) / dd); } occ += m / Math.sqrt(1 + m * m); }
      A[(j * GW + i) * 4 + 3] = 1 - Math.min(0.6, occ / 8 * 1.6);
    }
  }
  const I = [], hole = d.holes || d.hole ? mask(d.holes || d.hole, 0.01) : null;
  for (let j = 0; j < GD - 1; j++) for (let i = 0; i < GW - 1; i++) {
    if (hole && hole((XS[i] + XS[i + 1]) / 2, (ZS[j] + ZS[j + 1]) / 2) > 0.5) continue;
    const k = j * GW + i;
    if (Math.abs(H(i, j) - H(i + 1, j + 1)) < Math.abs(H(i + 1, j) - H(i, j + 1))) I.push(k, k + GW, k + GW + 1, k, k + GW + 1, k + 1);
    else I.push(k, k + GW, k + 1, k + 1, k + GW, k + GW + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('s2Ter', new THREE.BufferAttribute(A, 4)); g.setIndex(I);
  g.computeVertexNormals(); g.computeBoundingSphere(); g.computeBoundingBox(); g.userData.s2Metric = true;

  // ---- material
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  mat.name = 'gfx:terrain'; mat.userData.gfx = 'terrain';
  const maps = q.detail > 0, steps = maps && q.pom && d.pom !== false ? Math.min(q.pom, 20) : 0, shade = steps ? Math.min(q.pomShadow, 6) : 0;
  const uni = { ...mats.lightUniforms({ sss: 0.25, kind: 'ground', rim: 0.3 }), s2Splat: u(splat), s2TB: u(new THREE.Vector4(sx0, sz0, 1 / SW, 1 / SD)),
    s2TP: u(layers.map(() => new THREE.Vector4())), s2TQ: u(layers.map(() => new THREE.Vector4())), s2TC: u(layers.map(() => new THREE.Color())), s2TA: u(layers.map(() => new THREE.Color())),
    s2TW: u(new THREE.Vector4(water ?? -1e5, d.wet ?? 0, d.macro ?? 1, d.blend ?? 0.25)) };
  let cliff = -1;
  layers.forEach((l, i) => {
    const L = l.L, info = TEX[L.tex], avg = new THREE.Color().setRGB(...info.avg), tint = l.tint ?? l.color ?? L.color;
    uni.s2TA.value[i].copy(avg); uni.s2TC.value[i].copy(tint !== undefined ? toColor(tint) : natural(L, info.avg));
    const size = L.size * num(l.scale, 1) * (L.kind === 'ground' ? 1.25 : 1);
    const soft = L.kind === 'ground';
    uni.s2TP.value[i].set(1 / size, num(l.rough, L.rough), num(l.pom, (L.pom || 0.02) * (soft ? 0.8 : 1.2)), tint !== undefined ? (L.keep ?? 0.3) : 1);
    uni.s2TQ.value[i].set(num(l.wet, L.wet || 0), L.sss || 0, L.rv ?? 0.1, num(l.normal, (L.nrm ?? 1) * (soft ? 0.8 : 1)));
    if (l.slope !== undefined || l.triplanar || /^rock|sandstone/.test(l.id) && i > 0) cliff = i;
    uni['s2C' + i] = u(null); uni['s2N' + i] = u(mats.flatN);
    mats.use(L.tex, S => { uni['s2C' + i].value = S.c; uni['s2N' + i].value = S.n; }, mat);
  });
  const each = f => layers.map((_, i) => f(i, 'xyzw'[i])).join('\n');
  const pick = (pre, call) => `vec4 ${pre}S(int i, vec2 p, float l){ ${layers.map((_, i) => (i < N - 1 ? `if (i == ${i}) return ${call(pre + i)};` : `return ${call(pre + i)};`)).join(' ')} }`;
  const fpars = `
#define TN ${N}
varying vec4 vTer;
uniform sampler2D s2Splat; uniform vec4 s2TB, s2TW; uniform vec4 s2TP[${N}], s2TQ[${N}]; uniform vec3 s2TC[${N}], s2TA[${N}];
${each(i => `uniform sampler2D s2C${i};${maps ? ` uniform sampler2D s2N${i};` : ''}`)}
float tRough = .9, tWet = 0.; vec3 tNrm = vec3(0., 0., 1.);
${steps ? `int tDom = 0; float tLod = 0.; vec2 tOff = vec2(0.);
${pick('s2N', s => `textureLod(${s}, p, l)`)}
float tH(vec2 p){ return s2NS(tDom, p + tOff, tLod).b; }
${march(steps, shade, 'tH')}` : ''}
// scans are busier than painted ground, so their contrast is eased
vec3 tRecol(int i, vec3 t){ vec3 rel = min(t / max(s2TA[i], vec3(.004)), vec3(4.)); float l = min(s2Luma(t) / max(s2Luma(s2TA[i]), .004), 4.); return s2TC[i] * mix(vec3(1.), mix(vec3(l), rel, s2TP[i].w), .8); }
`;
  const map = `
{
  vec3 wp = vS2W; vec2 gp = vec2(wp.x, -wp.z);
  vec3 gN = inverseTransformDirection(normalize(vNormal), viewMatrix);
  vec3 toCam = cameraPosition - wp; float dist = length(toCam); vec3 V = toCam / dist;
  vec4 n1 = texture2D(s2Noise, wp.xz * .013), n2 = texture2D(s2Noise, wp.xz * .071 + .3), n3 = texture2D(s2Noise, wp.xz * .41);
  vec4 w = ${N > 1 ? `texture2D(s2Splat, (wp.xz - s2TB.xy + (n2.rg - .5) * 1.2 + (n3.gr - .5) * .35) * s2TB.zw)` : 'vec4(1., 0., 0., 0.)'};
  w /= max(dot(w, vec4(1.)), 1e-3);
  vec2 gx = dFdx(gp), gy = dFdy(gp);
  float farK = smoothstep(15., 70., dist);
  // patches of shifted texture hide the repeat
  float ti = texture2D(s2Noise, gp * .021).g * 6., tf = smoothstep(.35, .65, fract(ti)); ti = floor(ti);
  vec2 oA = ${q.detail > 1 ? 'sin(vec2(3., 7.) * ti) * 2.3, oB = sin(vec2(3., 7.) * (ti + 1.)) * 2.3' : 'vec2(0.), oB = vec2(0.)'};
  vec2 shift = vec2(0.); float self = 1., pk = 0.;
  ${steps ? `
  tDom = 0; float bw = w.x; ${each((i, c) => (i ? `if (w.${c} > bw) { bw = w.${c}; tDom = ${i}; }` : ''))}
  float range = ${(q.pomRange * 0.7).toFixed(1)} * s2Misc.z;
  pk = (1. - smoothstep(range * .5, range, dist)) * smoothstep(.6, .8, gN.y);
  if (pk > .01) {
    float sc = s2TP[tDom].x, Dp = s2TP[tDom].z * pk; vec2 uv = gp * sc; tOff = tf < .5 ? oA : oB;
    tLod = max(0., log2(max(sqrt(length(gx) * length(gy)) * sc * 768., 1e-4)) - .5);
    float f = clamp(V.y, .15, 1.), n = max(4., floor(mix(float(S2_STEPS), 5., f) * s2Misc.w)), h;
    vec2 duv = -vec2(V.x, -V.z) / f * Dp * sc;
    float t = s2March(uv, duv, 2., n, h); shift = duv * t / sc;
    ${shade ? `float nl = s2SunDir.y; if (nl > .03) self = mix(1., s2SelfShadow(uv + duv * t, t, vec2(s2SunDir.x, -s2SunDir.z) / max(nl, .2) * Dp * sc), pk * .6);` : ''}
  }
  s2Self = self;` : ''}
  vec2 sp = gp + shift;
  vec3 col[${N}]; vec3 nr[${N}]; float hh[${N}];
  ${each((i, c) => `{
    col[${i}] = s2TC[${i}]; nr[${i}] = vec3(0., 0., 1.); hh[${i}] = .5;
    if (w.${c} > .004) {
      float sc = s2TP[${i}].x; vec2 uv = sp * sc, ax = gx * sc, ay = gy * sc;
      ${i === cliff && maps ? `
      vec3 an = abs(gN); vec3 bl = pow(an, vec3(6.)); bl /= dot(bl, vec3(1.));
      vec2 ux = vec2(wp.z, wp.y) * sc, uz = vec2(wp.x, wp.y) * sc;
      vec3 t = vec3(0.), nn = vec3(0.);
      if (bl.y > .02) { t += textureGrad(s2C${i}, uv, ax, ay).rgb * bl.y; nn += textureGrad(s2N${i}, uv, ax, ay).xyz * bl.y; }
      if (bl.x > .02) { t += texture2D(s2C${i}, ux).rgb * bl.x; nn += texture2D(s2N${i}, ux).xyz * bl.x; }
      if (bl.z > .02) { t += texture2D(s2C${i}, uz).rgb * bl.z; nn += texture2D(s2N${i}, uz).xyz * bl.z; }` : `
      vec3 t = textureGrad(s2C${i}, uv + oA, ax, ay).rgb;
      ${maps ? `vec3 nn = textureGrad(s2N${i}, uv + oA, ax, ay).xyz;` : 'vec3 nn = vec3(.5);'}
      ${q.detail > 1 ? `if (tf > 0.) { t = mix(t, textureGrad(s2C${i}, uv + oB, ax, ay).rgb, tf); nn = mix(nn, textureGrad(s2N${i}, uv + oB, ax, ay).xyz, tf); }
      // a broad second scale carries detail into the distance
      vec3 big = textureGrad(s2C${i}, mat2(.8, .6, -.6, .8) * uv * .19 + .5, ax * .19, ay * .19).rgb;
      t = mix(t * clamp(.75 + .25 * big / max(s2TA[${i}], vec3(.01)), .6, 1.4), big, farK * .6);` : ''}`}
      col[${i}] = tRecol(${i}, t); hh[${i}] = nn.z;
      nr[${i}] = vec3((nn.xy * 2. - 1.) * s2TQ[${i}].w, 1.);
    }
  }`)}
  // height-aware blend: stones and tufts poke through first
  vec4 hw = vec4(-1.);
  ${each((i, c) => `if (w.${c} > .004) hw.${c} = w.${c} + hh[${i}] * .6;`)}
  float top = max(max(hw.x, hw.y), max(hw.z, hw.w)) - s2TW.w;
  hw = max(hw - top, 0.); hw /= max(dot(hw, vec4(1.)), 1e-4);
  vec3 alb = vec3(0.); vec2 nb = vec2(0.); float rgh = 0., hgt = 0., wet = 0., sss = 0.;
  ${each((i, c) => `alb += col[${i}] * hw.${c}; nb += nr[${i}].xy * hw.${c}; hgt += hh[${i}] * hw.${c}; wet += s2TQ[${i}].x * hw.${c}; sss += s2TQ[${i}].y * hw.${c}; rgh += (s2TP[${i}].y + (.5 - hh[${i}]) * s2TQ[${i}].z * 1.5) * hw.${c};`)}
  float mac = s2TW.z;
  alb *= 1. + ((n1.r - .5) * .45 + (n2.g - .5) * .22) * mac;
  alb *= mix(vec3(1.), mix(vec3(1.12, 1.04, .82), vec3(.88, 1., 1.02), smoothstep(.3, .7, n1.g)), mac * .8);
  alb *= vTer.rgb;
  // snow and water
  float snow = s2Env.z > 0. ? smoothstep(0., .25, gN.y - (1.05 - s2Env.z * .6) + (n2.r - .5) * .5 + (hgt - .5) * .3) : 0.;
  alb = mix(alb, vec3(.82, .86, .92), snow); rgh = mix(rgh, .7, snow); nb *= 1. - snow * .7;
  float shore = 1. - smoothstep(0., .45, wp.y - s2TW.x + (n2.r - .5) * .3);
  wet = max(max(wet, s2TW.y), max(shore * .9, s2Env.y));
  // damp ground only sheens; standing water needs rain or a soaked shore
  float soaked = max(max(s2TW.y, s2Env.y), shore * .8);
  float pool = smoothstep(.62, .7, n2.r * .7 + n1.r * .4 + (1. - hgt) * .15 + (soaked - .8) * .4) * smoothstep(.93, .99, gN.y) * step(.6, soaked) * step(s2TW.x, wp.y);
  alb *= mix(1., .6, s2Sat(wet) * (1. - snow));
  tWet = max(wet * .8, pool) * (1. - snow);
  tRough = clamp(mix(rgh, mix(mix(.6, .32, s2Sat(soaked)), .06, pool), tWet), .04, 1.);
  nb *= (1. - pool) * (1. - farK * .6);
  float l2 = dot(nb, nb); if (l2 > .9) nb *= sqrt(.9 / l2);
  tNrm = vec3(nb, sqrt(1. - dot(nb, nb)));
  diffuseColor.rgb = alb;
  tOcc = mix(.65, 1., smoothstep(0., .8, hgt)) * vTer.a; tSss = sss;
}`;
  install(mat, {
    lite: 1, sss: 1,
    vpars: 'attribute vec4 s2Ter; varying vec4 vTer;', vbegin: 'vTer = s2Ter;',
    fpars: fpars + 'float tOcc = 1., tSss = 0.;', map,
    rough: 'roughnessFactor = tRough;',
    normal: `{ vec3 gN = inverseTransformDirection(normal, viewMatrix); vec3 T = normalize(vec3(1., 0., 0.) - gN * gN.x + vec3(0., 0., 1e-4)); vec3 B = cross(gN, T);
      normal = normalize((viewMatrix * vec4(normalize(T * tNrm.x + B * tNrm.y + gN * tNrm.z), 0.)).xyz); }`,
    emit: 's2Occ = tOcc; s2Sss = tSss;',
    // rough earth scatters more than it mirrors
    light: 'reflectedLight.indirectSpecular *= mix(.55, 1., 1. - smoothstep(.3, .7, tRough)); reflectedLight.directSpecular *= mix(.7, 1., 1. - smoothstep(.3, .7, tRough));',
  }, uni);
  const mesh = new THREE.Mesh(g, mat);
  mesh.name = 'terrain'; mesh.receiveShadow = true; mesh.castShadow = d.castShadow ?? false;
  Object.assign(mesh.userData, {
    gfx: 'terrain', heightAt: height, weightsAt: (x, z) => weights(x, z), layers: layers.map(l => l.id), bounds: [x0, z0, x1, z1],
    layerAt: (x, z) => { const w = weights(x, z); return layers[w.indexOf(Math.max(...w))].id; },
    weightOf: (id, x, z) => { const i = layers.findIndex(l => l.id === id); return i < 0 ? 0 : weights(x, z)[i]; },
    dispose() { g.dispose(); mat.dispose(); splat.dispose(); mats.release(mat); },
  });
  return mesh;
}
