// Wind-blown ground cover: instanced clumps of blades, flowers, reeds and ferns streamed around the camera.
import * as THREE from '../vendor/three.module.min.js';
import { patch } from '../gfx/shade.js';
import { rgb } from '../gfx/looks.js';
import { rng, clamp, smooth } from '../core/math.js';
import { shared, loadAtlases } from './mats.js';
import { GRASS as T } from './tuning.js';
import { rectOf, heightFn, keepOutFn, seedOf, n01, isGreen } from './layout.js';

const U = v => ({ value: v });
const CELL = { fern: 5, grass: 8, flowers: 9, reeds: 10, broad: 14, palm: 4 };

// h: blade height, w: width, n: blades per clump, spread, lean, dens, base/tip colours, flowers share, cards
export const GRASS_KINDS = {
  grass: { h: 0.3, w: 0.022, n: 8, spread: 0.26, lean: 0.4, dens: 1, base: '#3e5220', tip: '#8aa04a', alt: '#aaa860', flowers: 0 },
  lawn: { h: 0.13, w: 0.02, n: 8, spread: 0.24, lean: 0.35, dens: 1.2, base: '#3c5622', tip: '#7e9e48', alt: '#94a452', flowers: 0 },
  meadow: { h: 0.45, w: 0.022, n: 8, spread: 0.28, lean: 0.45, dens: 1, base: '#445424', tip: '#98a456', alt: '#b8ae6c', flowers: 0.14, seeds: 0.2 },
  tall: { h: 0.8, w: 0.026, n: 8, spread: 0.28, lean: 0.45, dens: 0.9, base: '#485428', tip: '#a0a460', alt: '#c0b074', flowers: 0.04, seeds: 0.35 },
  dry: { h: 0.42, w: 0.02, n: 8, spread: 0.26, lean: 0.5, dens: 0.8, base: '#6a5a2e', tip: '#cdb67a', alt: '#b0985a', flowers: 0, seeds: 0.25 },
  wheat: { h: 1.0, w: 0.016, n: 8, spread: 0.28, lean: 0.18, dens: 1.1, base: '#7a6a2e', tip: '#d8bc68', alt: '#c8a448', flowers: 0, seeds: 1, seedCol: '#d0a450' },
  flowers: { h: 0.28, w: 0.024, n: 6, spread: 0.24, lean: 0.45, dens: 0.9, base: '#3a5220', tip: '#78944a', alt: '#8c9c50', flowers: 0.85, heads: 3 },
  reeds: { h: 1.5, w: 0.03, n: 10, spread: 0.35, lean: 0.25, dens: 0.4, base: '#3e4c24', tip: '#9aa45c', alt: '#b0a064', flowers: 0, cattails: 0.5 },
  ferns: { h: 0.8, w: 0.03, n: 0, spread: 0.1, lean: 0.5, dens: 0.13, base: '#2e4620', tip: '#5e7e3a', alt: '#76843e', flowers: 0, fronds: 9 },
  weeds: { h: 0.25, w: 0.03, n: 6, spread: 0.16, lean: 0.7, dens: 0.4, base: '#3a5220', tip: '#78944a', alt: '#8c9c50', flowers: 0.1, leaves: 3 },
  clover: { h: 0.12, w: 0.02, n: 4, spread: 0.25, lean: 0.4, dens: 1, base: '#34501f', tip: '#668c44', alt: '#74944a', flowers: 0.12, leaves: 5, petals: ['#f4f0f0', '#f0e0f0'] },
  swamp: { h: 0.6, w: 0.026, n: 8, spread: 0.28, lean: 0.5, dens: 0.7, base: '#3a4620', tip: '#8e9848', alt: '#a89c58', flowers: 0.03, cattails: 0.12, petals: ['#e8d040', '#f0f0e0'] },
  dune: { h: 0.6, w: 0.018, n: 10, spread: 0.2, lean: 0.6, dens: 0.3, base: '#6a7044', tip: '#c0c08c', alt: '#d8cc9c', flowers: 0 },
  forest: { h: 0.28, w: 0.026, n: 7, spread: 0.22, lean: 0.55, dens: 0.5, base: '#30421c', tip: '#6c8844', alt: '#82884a', flowers: 0.05, leaves: 2, petals: ['#f4f4ff', '#8090f0', '#f0d040'] },
};
const ALIAS = { fern: 'ferns', flower: 'flowers', wildflowers: 'flowers', reed: 'reeds', cattails: 'reeds', short: 'lawn', long: 'tall', field: 'meadow', prairie: 'tall', hay: 'dry', straw: 'dry', beach: 'dune', marsh: 'swamp', weed: 'weeds', undergrowth: 'forest', bushes: 'ferns' };
export const PETALS = ['#f8f4ec', '#f6c82a', '#e8483a', '#9a6ae0', '#f08ab0', '#5a8ae8'];
export const grassKind = k => (GRASS_KINDS[k] ? k : ALIAS[k] || 'grass');

// Geometry of one clump. gA: (t 0..1 root to tip, part, rnd, sway). part 0 blade, 1 petal, 2 heart, 3 card, 4 seed head.
function clumpGeometry(K, detail, flowery, far = false) {
  const r = rng(flowery ? 91 : 17), P = [], N = [], A = [], UV = [], I = [];
  const vert = (x, y, z, nx, ny, nz, t, part, rnd, u = 0, v = 0) => { P.push(x, y, z); N.push(nx, ny, nz); A.push(t, part, rnd, 0); UV.push(u, v); return P.length / 3 - 1; };
  const segs = far ? 1 : detail >= 3 && K.h > 0.7 ? 3 : detail >= 1 ? 2 : 1;
  const count = Math.max(K.n ? 3 : 0, Math.round(K.n * [0.5, 0.7, 0.85, 1, 1.1][detail] * (far ? 0.6 : 1)));
  const wide = K.w * (K.n / Math.max(1, count)) ** 0.6;
  const blade = (x, z, h, w, a, lean, part = 0, rnd = r()) => {
    const dx = Math.cos(a), dz = Math.sin(a), fa = a + r.range(-0.8, 0.8), sx = -Math.sin(fa), sz = Math.cos(fa);
    const i0 = P.length / 3;
    for (let s = 0; s <= segs; s++) {
      const t = s / segs, bend = lean * h * t * t, y = h * t * (1 - 0.25 * lean * t), ww = w * (1 - t * t * 0.85) * (s === segs ? 0 : 1) * (s === 0 ? 0.8 : 1);
      const cx = x + dx * bend, cz = z + dz * bend;
      // normals lean upward so the field lights like the ground beneath it
      const nx = dx * 0.5, ny = 1, nz = dz * 0.5;
      if (s === segs) { vert(cx, y, cz, nx, ny, nz, 1, part, rnd); I.push(i0 + s * 2 - 2, i0 + s * 2 - 1, i0 + s * 2); }
      else { vert(cx - sx * ww, y, cz - sz * ww, nx - sx * 0.3, ny, nz - sz * 0.3, t, part, rnd); vert(cx + sx * ww, y, cz + sz * ww, nx + sx * 0.3, ny, nz + sz * 0.3, t, part, rnd); if (s) I.push(i0 + s * 2 - 2, i0 + s * 2 - 1, i0 + s * 2 + 1, i0 + s * 2 - 2, i0 + s * 2 + 1, i0 + s * 2); }
    }
    return [x + dx * lean * h, h * (1 - 0.25 * lean), z + dz * lean * h];
  };
  const spot = () => { const a = r() * 6.283, d = Math.sqrt(r()) * K.spread; return [Math.cos(a) * d, Math.sin(a) * d, a]; };
  for (let i = 0; i < (flowery ? Math.ceil(count * 0.6) : count); i++) {
    const [x, z, a] = spot(); blade(x, z, K.h * r.range(0.55, 1.15), wide * r.range(0.7, 1.3), a + r.range(-0.6, 0.6), K.lean * r.range(0.4, 1.4));
  }
  // seed heads and cattails: a slim spindle on a stalk
  const head = (p, len, rad, rnd, part = 4) => {
    const i0 = P.length / 3, k = 3;
    if (far) { vert(p[0] - rad * 1.5, p[1] - len, p[2], 0, 1, 0, 0.9, part, rnd); vert(p[0] + rad * 1.5, p[1] - len, p[2] + rad, 0, 1, 0, 0.9, part, rnd); vert(p[0], p[1], p[2], 0, 1, 0, 1, part, rnd); vert(p[0], p[1] - len, p[2] - rad * 1.5, 0, 1, 0, 0.9, part, rnd); I.push(i0, i0 + 1, i0 + 2, i0 + 3, i0 + 1, i0 + 2); return; }
    vert(p[0], p[1] - len, p[2], 0, 0.3, 0, 0.9, part, rnd);
    for (let i = 0; i < k; i++) { const a = i / k * 6.283; vert(p[0] + Math.cos(a) * rad, p[1] - len * (part === 4 ? 0.6 : 0.9), p[2] + Math.sin(a) * rad, Math.cos(a), 0.4, Math.sin(a), 0.92, part, rnd); vert(p[0] + Math.cos(a) * rad * 0.8, p[1] - len * (part === 4 ? 0.3 : 0.1), p[2] + Math.sin(a) * rad, Math.cos(a), 0.5, Math.sin(a), 0.98, part, rnd); }
    vert(p[0], p[1] + len * 0.1, p[2], 0, 1, 0, 1, part, rnd);
    const top = i0 + 1 + k * 2;
    for (let i = 0; i < k; i++) { const a = i0 + 1 + i * 2, b = i0 + 1 + ((i + 1) % k) * 2; I.push(i0, b, a, a, b, b + 1, a, b + 1, a + 1, a + 1, b + 1, top); }
  };
  if (K.seeds && !flowery) for (let i = 0; i < Math.max(1, Math.round(K.seeds * (detail && !far ? 5 : 2))); i++) { const [x, z, a] = spot(), rnd = r(); head(blade(x, z, K.h * r.range(1.05, 1.35), 0.008, a, K.lean * 0.5, 0, rnd), K.h * 0.14, 0.008 + K.h * 0.008, rnd); }
  if (K.cattails && !flowery) for (let i = 0; i < Math.round(K.cattails * 6); i++) { const [x, z, a] = spot(), rnd = r(); const p = blade(x, z, K.h * r.range(0.95, 1.2), 0.014, a, 0.08, 0, rnd); head([p[0], p[1] - 0.1, p[2]], 0.2, 0.024, rnd, 5); }
  // broad leaves
  for (let i = 0; i < (far ? 0 : K.leaves || 0); i++) {
    const [x, z, a] = spot(), L = Math.min(0.16, Math.max(0.07, K.h * 0.5)) * r.range(0.7, 1.2), dx = Math.cos(a), dz = Math.sin(a), rnd = r(), y = K.h * r.range(0.25, 0.6), w = L * 0.3;
    const i0 = vert(x, 0.02, z, 0, 1, 0, 0.2, 0, rnd);
    for (const [u, k, v] of [[0.35, 0.8, 0.8], [0.7, 1, 1]]) for (const sd of [-1, 1]) vert(x + dx * L * u - dz * w * k * sd, y * v, z + dz * L * u + dx * w * k * sd, -dz * sd * 0.4, 1, dx * sd * 0.4, 0.4 + u * 0.5, 0, rnd);
    vert(x + dx * L, y * 0.95, z + dz * L, dx * 0.4, 1, dz * 0.4, 1, 0, rnd);
    I.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 4, i0 + 1, i0 + 4, i0 + 2, i0 + 3, i0 + 5, i0 + 4);
  }
  // fern fronds from the foliage atlas
  const nf = K.fronds ? Math.max(4, Math.round(K.fronds * [0.6, 0.8, 1, 1, 1][detail] * (far ? 0.6 : 1))) : 0, fs = far ? 2 : detail >= 2 ? 4 : 3;
  for (let i = 0; i < nf; i++) {
    const a = i * 2.4 + r.range(-0.3, 0.3), dx = Math.cos(a), dz = Math.sin(a), L = K.h * r.range(0.8, 1.2), w = L * 0.3, rnd = r(), c = CELL.fern, cu = (c % 4) / 4, cv = Math.floor(c / 4) / 4;
    const el = 1.35 - 0.6 * (i / nf) + r.range(-0.1, 0.1), out = Math.cos(el) * L * 1.1 + 0.15 * L, up = Math.sin(el) * L;
    const i0 = P.length / 3;
    for (let s = 0; s <= fs; s++) {
      const t = s / fs, d = out * t ** 1.3, y = up * (1.5 * t - 0.85 * t * t) + 0.02;
      for (const sd of [-1, 1]) vert(dx * d - dz * w * sd, y, dz * d + dx * w * sd, dx * (0.3 + t * 0.5) - dz * sd * 0.2, 1, dz * (0.3 + t * 0.5) + dx * sd * 0.2, t, 3, rnd, cu + (0.5 + sd * 0.4) / 4, cv + (0.99 - t * 0.97) / 4);
      if (s) { const q = i0 + s * 2; I.push(q - 2, q - 1, q + 1, q - 2, q + 1, q); }
    }
  }
  if (flowery) for (let i = 0; i < (K.heads || 2); i++) {
    const [x, z, a] = spot(), rnd = r(), h = Math.max(0.16, K.h * r.range(0.9, 1.35));
    const p = blade(x, z, h, 0.012, a, 0.15, 0, rnd), R0 = r.range(0.04, 0.065) * (K.h < 0.2 ? 0.6 : 1);
    const tilt = r.range(0.2, 0.7), tx = Math.cos(a), tz = Math.sin(a);
    // a cupped star of petals
    const np = detail >= 2 && !far ? 5 : 4, at = (ang, rad, lift) => { const u = Math.cos(ang) * rad, v = Math.sin(ang) * rad; return [p[0] + u * tx * Math.cos(tilt) - v * tz, p[1] - u * Math.sin(tilt) + lift, p[2] + u * tz * Math.cos(tilt) + v * tx]; };
    const nx = tx * Math.sin(tilt), ny = Math.cos(tilt), nz = tz * Math.sin(tilt);
    const c0 = vert(...at(0, 0, 0), nx, ny, nz, 1, 1, rnd);
    for (let k = 0; k < np; k++) {
      const an = k / np * 6.283, s = 6.283 / np;
      if (detail >= 2 && !far) { const q = vert(...at(an - s * 0.32, R0 * 0.8, R0 * 0.2), nx, ny, nz, 1, 1, rnd); vert(...at(an, R0 * 1.1, R0 * 0.3), nx, ny, nz, 1, 1, rnd); vert(...at(an + s * 0.32, R0 * 0.8, R0 * 0.2), nx, ny, nz, 1, 1, rnd); I.push(c0, q, q + 1, c0, q + 1, q + 2); }
      else { const q = vert(...at(an - s * 0.4, R0, R0 * 0.25), nx, ny, nz, 1, 1, rnd); vert(...at(an + s * 0.4, R0, R0 * 0.25), nx, ny, nz, 1, 1, rnd); I.push(c0, q, q + 1); }
    }
    if (far) continue;
    const h0 = vert(...at(0, 0, R0 * 0.3), nx, ny, nz, 1, 2, rnd);
    for (let k = 0; k < 4; k++) vert(...at(k * 1.5708, R0 * 0.32, R0 * 0.12), nx, ny, nz, 1, 2, rnd);
    for (let k = 0; k < 4; k++) I.push(h0, h0 + 1 + k, h0 + 1 + ((k + 1) % 4));
  }
  const g = new THREE.InstancedBufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(N), 3));
  g.setAttribute('gA', new THREE.BufferAttribute(new Float32Array(A), 4)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(UV), 2));
  g.setIndex(I); g.userData.tris = I.length / 3;
  return g;
}

function grassMaterial(K, o, fade) {
  const c3 = c => new THREE.Color(...rgb(c));
  const tint = o.tint ?? o.color ?? o.col;
  let base = c3(o.base || K.base), tip = c3(o.tip || K.tip), alt = c3(o.alt || o.col2 || K.alt);
  if (tint != null && !o.tip) { const t = c3(tint); tip = t.clone().multiplyScalar(1.15); base = o.base ? base : t.clone().multiplyScalar(0.35); if (!o.alt && !o.col2) alt = t.clone().lerp(new THREE.Color(0.6, 0.5, 0.2), 0.25); }
  const pal = (o.colors || o.petals || K.petals || PETALS).slice(0, 6).map(c3); while (pal.length < 6) pal.push(pal[pal.length % Math.max(1, (o.colors || o.petals || K.petals || PETALS).length)]);
  const autumn = o.autumn === true || o.variant === 'autumn' ? 1 : typeof o.autumn === 'number' ? o.autumn : -1;
  const cards = !!K.fronds;
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  patch(mat, {
    key: 'wgrass' + (cards ? 'c' : ''),
    uniforms: { uGB: U(base), uGT: U(tip), uGA: U(alt), uGS: U(c3(K.seedCol || '#c8b078')), uGP: U(pal), uGF: U(new THREE.Vector4(fade[0], fade[1], (o.wind ?? 1) * T.windK, autumn)), uGH: U(K.h), tLeaf: shared.tLeaf },
    vHead: `attribute vec4 gA; attribute vec4 iP; attribute vec4 iQ; uniform vec3 uGB, uGT, uGA, uGS; uniform vec3 uGP[6]; uniform vec4 uGF; uniform float uGH, uAutumn;
      varying vec3 vGC; varying vec3 vGN; varying vec3 vGT; ${cards ? 'varying vec2 vGU;' : ''}`,
    vBegin: `
      vec3 root = (modelMatrix * vec4(iP.xyz, 1.)).xyz;
      float gd = distance(root, cameraPosition);
      // clumps thin out with distance: each has its own cutoff
      float cut = mix(uGF.x, uGF.y, fract(iQ.y * 7.13));
      float gk = iP.w * (1. - smoothstep(cut * .75, cut, gd));
      float cs = cos(iQ.x), sn = sin(iQ.x);
      vec3 lp = vec3(transformed.x * cs + transformed.z * sn, transformed.y, -transformed.x * sn + transformed.z * cs);
      lp.xz *= 1. + smoothstep(uGF.x * .4, uGF.y, gd) * .5;   // far blades widen to hold coverage
      lp.y *= .7 + .6 * fract(iQ.y * 3.7);
      transformed = iP.xyz + lp * gk;`,
    vWorld: `
      float t = gA.x, part = gA.y;
      float ph = dot(root.xz, uWind.xy);
      float gust = sin(uTime * 1.3 - ph * .35 + sin(root.x * .21 + root.z * .17) * 1.5) * .5 + .5;
      gust = gust * gust;
      float sway = (gust * .9 + .25 + sin(uTime * 3.1 + iQ.y * 40. + gA.z * 6.) * .18) * uWind.z * uGF.z;
      float amt = t * t * uGH * gk * .32;
      vec2 push = uWind.xy * sway * amt + vec2(sin(uTime * 5. + gA.z * 30.), cos(uTime * 4.3 + gA.z * 20.)) * amt * .08 * uWind.z;
      if (uPush.w > 0.) { vec2 d = root.xz - uPush.xz; float l = length(d); float k = (1. - smoothstep(uPush.w * .3, uPush.w, l)) * step(abs(root.y - uPush.y), 1.2); push += d / max(l, .05) * k * amt * 2.2; }
      s3w.xz += push; s3w.y -= dot(push, push) / max(uGH * gk, .1) * .5;
      // colour
      float vr = fract(gA.z + iQ.y);
      vec3 tipc = mix(uGT, uGA, smoothstep(.35, .8, iQ.z) * .8) * (.8 + .4 * vr);
      vec3 gc = mix(uGB, tipc, smoothstep(0., .9, t));
      float au = uGF.w < 0. ? uAutumn : uGF.w;
      if (au > 0.) gc = mix(gc, vec3(dot(gc, vec3(.3, .6, .1))) * mix(vec3(1.8, 1.15, .45), vec3(1.9, .85, .4), vr), au * .7);
      if (part > .5 && part < 1.5) gc = uGP[int(mod(iQ.w + floor(gA.z * 1.6), 6.))] * (.85 + .25 * vr);
      else if (part > 1.5 && part < 2.5) gc = vec3(.8, .48, .04);
      else if (part > 3.5 && part < 4.5) gc = mix(tipc, uGS, .5) * (.8 + .3 * vr);
      else if (part > 4.5) gc = vec3(.12, .06, .025);
      vGC = gc * (1. + gust * .12 * t);
      vec3 ln = vec3(normal.x * cs + normal.z * sn, normal.y, -normal.x * sn + normal.z * cs);
      vGN = normalize(mat3(modelMatrix) * ln);
      vGT = vec3(t, part, gd);
      ${cards ? 'vGU = uv;' : ''}`,
    fHead: `varying vec3 vGC; varying vec3 vGN; varying vec3 vGT; ${cards ? 'varying vec2 vGU; uniform sampler2D tLeaf;' : ''}`,
    fColor: '',
    fMap: `vec3 gcol = vGC;
      ${cards ? 'if (vGT.y > 2.5 && vGT.y < 3.5) { vec4 lt = texture2D(tLeaf, vGU); if (lt.a < .45) discard; gcol *= .4 + lt.r * 1.1; }' : ''}
      diffuseColor.rgb = gcol;
      gAO = mix(.6, 1., smoothstep(0., .7, vGT.x));
      gSss = .5; gThin = .45; gSssC = vec3(1.05, 1.02, .7); gRim = .05; gSheen = .12;`,
    fRough: 'float roughnessFactor = mix(.85, .65, vGT.x);',
    fNormal: 'normal = normalize((viewMatrix * vec4(vGN, 0.)).xyz); nonPerturbedNormal = normal;',
    fLight: 'reflectedLight.directSpecular *= .35; reflectedLight.indirectSpecular *= .5;',
  });
  mat.name = 'grass';
  return mat;
}

export function createGrass(R, ctx) {
  const fields = new Set();

  function grass(o = {}) {
    o = o || {};
    const g = new THREE.Group(); g.name = 'grass';
    const lvl = R.q.detail ?? 3, kind = grassKind(o.kind || o.type), K0 = GRASS_KINDS[kind];
    const size = o.size && typeof o.size === 'number' ? o.size : o.scale || (o.tall ?? o.bladeHeight ?? o.length ?? K0.h) / K0.h;
    const K = { ...K0 };
    if (o.flowers !== undefined) K.flowers = o.flowers === true ? 0.3 : +o.flowers || 0;
    const ground = o.on || o.ground?.isObject3D && o.ground || o.terrain?.isObject3D && o.terrain || o.height?.isObject3D && o.height || null;
    const b = rectOf({ ...o, size: typeof o.size === 'number' ? undefined : o.size }, ground?.userData.bounds || [-20, -20, 20, 20]);
    let hf = ground ? ground.userData.heightAt : heightFn(o);
    const under = ground || (!o.height && ctx.terrainAt?.((b[0] + b[2]) / 2, (b[1] + b[3]) / 2));
    if (!ground && under && o.height === undefined && o.y === undefined) hf = under.userData.heightAt;
    const auto = under && o.auto !== false && !o.mask ? (x, z) => under.userData.cover(x, z, kind === 'reeds' || kind === 'swamp' || kind === 'dune' || kind === 'ferns' || kind === 'forest' ? id => !/rock|cliff|cobble|flagstone|gravel/.test(id) : isGreen) : null;
    const out = keepOutFn(o.keepOut || o.avoid || o.exclude);
    const mask = typeof o.mask === 'function' ? o.mask : null;
    const circ = (o.radius || o.r) && !o.bounds ? { r: o.radius || o.r, x: (b[0] + b[2]) / 2, z: (b[1] + b[3]) / 2 } : null;
    const water = o.water ?? (typeof R.def?.water === 'number' ? R.def.water : null), wetOK = kind === 'reeds' || kind === 'swamp' ? 0.4 : 0;
    const dens = Math.max(0, o.density ?? 1);
    if (!dens || o.density === false) return g;
    const q = clamp(R.q.foliage ?? 1, 0.1, 1.3);
    const fade = o.far ? [o.far * 0.6, o.far] : [T.fadeFromM[lvl], T.fadeToM[lvl]];
    let per = T.perM2 * K.dens * dens * q;
    // keep the number of live clumps inside the budget
    const area = (b[2] - b[0]) * (b[3] - b[1]), live = Math.min(area, Math.PI * fade[1] ** 2 * 0.8);
    const cap = o.max || T.maxClumps[lvl];
    let grow = 1;
    if (per * live > cap) { grow = Math.min(1.25, Math.sqrt((per * live) / cap)); per = cap / live; }
    if (K.fronds) loadAtlases(R);
    const mat = grassMaterial(K, o, fade);
    const protos = [clumpGeometry(K, lvl, false)]; if (K.flowers > 0) protos.push(clumpGeometry(K, lvl, true));
    const cheap = lvl > 0 ? protos.map((_, i) => clumpGeometry(K, lvl, !!i, true)) : protos, nearM = fade[0] * T.nearK;
    const seed = seedOf(o.seed, 5), C = lvl <= 1 ? T.chunkM * 1.5 : T.chunkM;
    const ncx = Math.ceil((b[2] - b[0]) / C), ncz = Math.ceil((b[3] - b[1]) / C);
    const F = { g, chunks: new Map(), at: new THREE.Vector3(1e9, 0, 0), mat, protos, seen: false };
    const maxSlope = Math.tan(Math.min(89.5, o.maxSlope ?? T.maxSlopeDeg) * Math.PI / 180);
    const clumpy = o.clump ?? (kind === 'lawn' || kind === 'wheat' ? 0.15 : kind === 'ferns' || kind === 'reeds' || kind === 'dune' || kind === 'weeds' || kind === 'forest' ? 0.8 : 0.4);

    function build(ci, cj) {
      const x0 = b[0] + ci * C, z0 = b[1] + cj * C, w = Math.min(C, b[2] - x0), d = Math.min(C, b[3] - z0);
      const r = rng(seed * 7919 + ci * 131 + cj * 977 + 1), n = Math.floor(w * d * per + r());
      const lists = protos.map(() => []);
      let lo = Infinity, hi = -Infinity;
      for (let i = 0; i < n; i++) {
        const x = x0 + r() * w, z = z0 + r() * d, a = r(), s = r(), f = r(), yaw = r() * 6.283;
        if (circ && Math.hypot(x - circ.x, z - circ.z) > circ.r) continue;
        let m = mask ? +mask(x, z) || 0 : auto ? auto(x, z) : 1;
        if (m <= 0.01 || out(x, z)) continue;
        const nz = n01(x * 0.12, z * 0.12, seed, 2);
        m *= 1 - clumpy + clumpy * smooth((nz - 0.3) / 0.4) * 1.6;
        if (a > m) continue;
        const y = hf(x, z); if (y === null || y === undefined || !Number.isFinite(y)) continue;
        if (water !== null && y < water - wetOK) continue;
        if (hf.flat === undefined && maxSlope < 50) { const e = 0.4, hx = hf(x + e, z), hz = hf(x, z + e); if (hx == null || hz == null || Math.hypot(hx - y, hz - y) / e > maxSlope) continue; }
        const patchN = n01(x * 0.05 + 31, z * 0.05, seed + 3, 2);
        const fl = K.flowers > 0 && f < K.flowers * (0.3 + 1.6 * smooth((n01(x * 0.15 + 7, z * 0.15, seed + 9, 2) - 0.35) / 0.35));
        const sc = size * grow * (0.7 + 0.6 * s) * (0.55 + 0.45 * Math.min(1, m * 1.3));
        lists[fl ? 1 : 0].push(x, y - 0.03, z, sc, yaw, r(), patchN, Math.floor(n01(x * 0.08, z * 0.08 + 50, seed + 5, 2) * 14 + r() * 1.5) % 6);
        if (y < lo) lo = y; if (y > hi) hi = y;
      }
      const ch = { meshes: [], n: 0 };
      lists.forEach((L, li) => {
        const cnt = L.length / 8; if (!cnt) return;
        const ip = new Float32Array(cnt * 4), iq = new Float32Array(cnt * 4);
        for (let i = 0; i < cnt; i++) for (let k = 0; k < 4; k++) { ip[i * 4 + k] = L[i * 8 + k]; iq[i * 4 + k] = L[i * 8 + 4 + k]; }
        const iP = new THREE.InstancedBufferAttribute(ip, 4), iQ = new THREE.InstancedBufferAttribute(iq, 4);
        const make = pr => { const geo = new THREE.InstancedBufferGeometry(); for (const k in pr.attributes) geo.setAttribute(k, pr.attributes[k]); geo.setIndex(pr.index); geo.setAttribute('iP', iP); geo.setAttribute('iQ', iQ); geo.instanceCount = cnt; geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(x0 + w / 2, (lo + hi) / 2, z0 + d / 2), Math.hypot(w / 2, d / 2, (hi - lo) / 2) + K.h * size * 2); return geo; };
        const geo = make(protos[li]);
        const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.castShadow = false; mesh.userData.s3skip = true; mesh.matrixAutoUpdate = false;
        mesh.userData.lods = [geo, cheap === protos ? geo : make(cheap[li])];
        g.add(mesh); ch.meshes.push(mesh); ch.n += cnt;
      });
      return ch;
    }
    const drop = ch => { for (const m of ch.meshes) { for (const geo of new Set(m.userData.lods)) { for (const k of Object.keys(protos[0].attributes)) geo.deleteAttribute(k); geo.setIndex(null); geo.dispose(); } m.removeFromParent(); } };
    const tmp = new THREE.Vector3();
    F.update = (cam, budget = 1e9) => {
      g.updateWorldMatrix(true, false); tmp.copy(cam); g.worldToLocal(tmp);
      const reach = fade[1] + C * 0.75; let built = 0;
      const i0 = Math.max(0, Math.floor((tmp.x - reach - b[0]) / C)), i1 = Math.min(ncx - 1, Math.floor((tmp.x + reach - b[0]) / C));
      const j0 = Math.max(0, Math.floor((tmp.z - reach - b[1]) / C)), j1 = Math.min(ncz - 1, Math.floor((tmp.z + reach - b[1]) / C));
      const want = [];
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) { const d = Math.hypot(b[0] + (i + 0.5) * C - tmp.x, b[1] + (j + 0.5) * C - tmp.z); if (d < reach) want.push([d, i, j]); }
      want.sort((p, q2) => p[0] - q2[0]);
      let more = false;
      for (const [, i, j] of want) { const key = i + ',' + j; if (F.chunks.has(key)) continue; if (built >= budget) { more = true; break; } F.chunks.set(key, build(i, j)); built++; }
      for (const [key, ch] of F.chunks) {
        const [i, j] = key.split(',').map(Number), d = Math.hypot(b[0] + (i + 0.5) * C - tmp.x, b[1] + (j + 0.5) * C - tmp.z);
        if (d > reach + C * 3) { drop(ch); F.chunks.delete(key); continue; }
        // distant chunks swap in a lighter clump
        const far = d - C * 0.6 > nearM;
        if (far !== !!ch.far) { ch.far = far; for (const m of ch.meshes) m.geometry = m.userData.lods[far ? 1 : 0]; }
        for (const m of ch.meshes) m.visible = d < reach;
      }
      if (!more) F.at.copy(cam);
      let n = 0; for (const ch of F.chunks.values()) n += ch.n; g.userData.count = n;
    };
    F.dispose = () => { if (!fields.delete(F)) return; for (const ch of F.chunks.values()) drop(ch); F.chunks.clear(); protos.forEach(p => p.dispose()); if (cheap !== protos) cheap.forEach(p => p.dispose()); mat.dispose(); g.removeFromParent(); };
    g.userData.dispose = F.dispose; g.userData.kind = kind; g.userData.grass = true;
    if (K.h * size < 1) R.noReflect?.(g);
    fields.add(F);
    // small fields are filled at once
    if (ncx * ncz <= 16) { for (let j = 0; j < ncz; j++) for (let i = 0; i < ncx; i++) F.chunks.set(i + ',' + j, build(i, j)); F.update(R.camera.position); }
    return g;
  }

  return {
    grass,
    update(cam, all) {
      for (const F of fields) {
        let p = F.g; while (p.parent) p = p.parent;
        if (p.isScene) { const first = !F.seen; F.seen = true; const d = F.at.distanceTo(cam.position); if (first || all || d > T.refreshM) F.update(cam.position, first || all || R.capture || d > 30 ? 1e9 : 3); }
        else if (F.seen) F.dispose();
      }
    },
    clear() { for (const F of [...fields]) { let p = F.g; while (p.parent) p = p.parent; if (!p.isScene) F.dispose(); } },
  };
}
