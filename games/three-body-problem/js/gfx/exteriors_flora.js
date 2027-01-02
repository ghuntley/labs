// Branching trees of northern China and the tropics, grown from a seed and stamped into a set.
// Each species has a few grown variants at three levels of detail; the farthest is a pair of crossed pictures.
import * as THREE from './three.js';
import { patch, U, LOOK } from './mats.js';
import { texOpts } from './assets.js';
import { EXT, tex, skin, built, derive, defer } from './exteriors_assets.js';
import { Soup, tube } from './exteriors_mesh.js';
import { rng, clamp, smooth, lerp } from '../util.js';
const PI_ = Math.PI;
import { FAR } from './edges.js';

// cells of leaves.webp and far.webp
export const CELL = { poplar: 0, birch: 1, locust: 2, broad: 3, larch: 4, pine: 5, fir: 6, willow: 7, grass: 8, dry: 9, fern: 10, tropic: 11, wheat: 12, weeds: 13, palm: 14, twigs: 15 };
const IMP = { poplar: 0, birch: 1, locust: 2, broad: 3, larch: 4, pine: 5, fir: 6, jungle: 7 };

export function wantFlora(k) {
  const big = texOpts.detail ? 2048 : 1024;
  tex(k, 'leaves', { repeat: false, max: big }); tex(k, 'far', { repeat: false, max: big });
  if (texOpts.detail) { tex(k, 'leaves_n', { repeat: false, srgb: false, max: 1024 }); tex(k, 'far_n', { repeat: false, srgb: false, max: 1024 }); }
}

// ---------------------------------------------------------------- materials
export const WIND = { uWind: { value: new THREE.Vector4(0.8, 0.6, 1, 0) } };
// aX: x sway in metres, y flutter, z openness to the sky, w autumn (how far the leaf has turned)
const WIND_V = `
  vec4 wq = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
  wq = instanceMatrix * wq;
  #endif
  wq = modelMatrix * wq;
  float ph = wq.x * 0.11 + wq.z * 0.07;
  float gust = sin(uTime * 0.9 + ph) * 0.6 + sin(uTime * 2.1 + ph * 2.3) * 0.25 + 0.45;
  float flut = sin(uTime * 7.0 + wq.x * 3.1 + wq.y * 2.3 + wq.z * 2.7) * aX.y;
  vec3 wd = vec3(uWind.x, 0.0, uWind.y) * gust * aX.x * uWind.z + vec3(flut, flut * 0.6, -flut * 0.7) * uWind.z;
`;
const mats = {};
export function floraMat(kind = 'leaves') {
  if (mats[kind]) return mats[kind];
  const far = kind === 'far', grass = kind === 'grass', name = far ? 'far' : 'leaves';
  const map = EXT.tex[name], nmap = EXT.tex[name + '_n'] || null;
  const m = new THREE.MeshStandardMaterial({ map: map || null, alphaTest: far ? 0.35 : 0.4, side: THREE.DoubleSide, vertexColors: true, roughness: 0.62 });
  if (!map) m.color.set(0x4a5a2a);
  const hi = LOOK.tier >= 2;
  if (LOOK.tier === 3 || LOOK.tier === 4) m.alphaToCoverage = true;
  patch(m, 'leaf', {
    key: 'fl-' + kind, macro: 0.18, sss: true, u: { ...WIND, tLeafN: { value: nmap } },
    vpars: 'attribute vec4 aX; uniform float uTime; uniform vec4 uWind; varying vec4 vX;\n',
    vmain: far ? 'vX = aX;' : `vX = aX; {${WIND_V}
      #ifdef USE_INSTANCING
      transformed += (inverse(mat3(instanceMatrix)) * wd);
      #else
      transformed += wd;
      #endif
      ${grass ? 'float gd = distance(wq.xyz, cameraPosition); transformed *= 1.0 - smoothstep(uWind.w * 0.7, uWind.w, gd);' : ''} }`,
    fpars: 'varying vec4 vX; uniform sampler2D tLeafN;\n',
    frag: [
      ['#include <alphamap_fragment>', `#ifdef USE_MAP
      { vec2 ts = vec2(textureSize(map, 0)); vec2 dx = dFdx(vMapUv * ts), dy = dFdy(vMapUv * ts);
        float lod = max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
        diffuseColor.a *= 1.0 + lod * ${grass ? '0.18' : '0.22'}; }
      #endif
      // leaves turn from green through yellow to rust
      if (vX.w > 0.0) { float l = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11)); float leafy = smoothstep(0.0, 0.25, (diffuseColor.g - diffuseColor.r) / max(diffuseColor.g, 1e-3) + 0.1);
        vec3 turned = mix(vec3(1.9, 1.15, 0.22), vec3(1.7, 0.62, 0.16), smoothstep(0.6, 1.0, vX.w)) * l;
        diffuseColor.rgb = mix(diffuseColor.rgb, turned, min(1.0, vX.w * 1.6) * leafy); }`],
      ['#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal); nonPerturbedNormal = normal;'],
      ['#include <normal_fragment_maps>', nmap && hi ? `{ vec3 ln = texture2D(tLeafN, vMapUv).xyz; vec2 q = ln.xy * 2.0 - 1.0;
        vec3 dp1 = dFdx(-vViewPosition), dp2 = dFdy(-vViewPosition); vec2 du1 = dFdx(vMapUv), du2 = dFdy(vMapUv);
        vec3 T = dp1 * du2.y - dp2 * du1.y, B = dp2 * du1.x - dp1 * du2.x; float sg = sign(du1.x * du2.y - du2.x * du1.y);
        T *= inversesqrt(max(dot(T, T), 1e-20)) * sg; B *= inversesqrt(max(dot(B, B), 1e-20)) * sg;
        normal = normalize(normal + (T * q.x + B * q.y) * ${far ? '0.5' : '0.55'}); }` : ''],
      ['#include <emissivemap_fragment>', `#include <emissivemap_fragment>
        gSss = vec4(0.5, 0.55, 0.2, ${grass ? '0.6' : '0.75'} * (0.4 + 0.6 * vX.z)); gSssN = normal; gThru = ${grass ? '0.7' : '1.3'} * vX.z;`],
      ['#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.specularColor *= 0.45; material.specularF90 *= 0.4;'],
      ['#include <aomap_fragment>', `#include <aomap_fragment>
        { float ao = 0.35 + 0.65 * vX.z; reflectedLight.indirectDiffuse *= ao; reflectedLight.indirectSpecular *= ao * ao * 0.6; reflectedLight.directDiffuse *= mix(0.55, 1.0, vX.z); reflectedLight.directSpecular *= vX.z; }`],
    ],
  });
  if (map) { m.userData.shared = true; mats[kind] = m; }
  return m;
}
// Shadows sway with the leaves.
function floraDepth() {
  if (mats.depth) return mats.depth;
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: EXT.tex.leaves || null, alphaTest: 0.4, side: THREE.DoubleSide });
  d.onBeforeCompile = s => { Object.assign(s.uniforms, WIND, { uTime: U.uTime }); s.vertexShader = 'attribute vec4 aX; uniform float uTime; uniform vec4 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{${WIND_V} transformed += wd; }`); };
  d.customProgramCacheKey = () => 'fl-depth';
  if (EXT.tex.leaves) { d.userData.shared = true; mats.depth = d; }
  return d;
}

// ---------------------------------------------------------------- growing
const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const nrm = a => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const along = (pts, t) => { const f = clamp(t, 0, 0.9999) * (pts.length - 1), i = Math.floor(f); return mix3(pts[i], pts[i + 1], f - i); };
const dirAt = (pts, t) => nrm(sub(along(pts, t + 0.05), along(pts, t - 0.05)));
const polar = (az, el) => [Math.cos(az) * Math.cos(el), Math.sin(el), Math.sin(az) * Math.cos(el)];

// A limb that bends toward `pull` (up if positive) as it grows.
function limb(R, o, d, L, seg, pull = 0, wob = 0.1) {
  const pts = [o]; let p = o;
  for (let i = 0; i < seg; i++) {
    d = nrm([d[0] + R.range(-wob, wob), d[1] + pull / seg + R.range(-wob, wob) * 0.6, d[2] + R.range(-wob, wob)]);
    p = add(p, d, L / seg); pts.push(p);
  }
  return pts;
}

export function cellUV(i) { const u = (i % 4) * 0.25, v = Math.floor(i / 4) * 0.25; return [u, v + 0.25, u + 0.25, v]; } // left, bottom, right, top

class Grower {
  constructor(sp, R, lod) { this.sp = sp; this.R = R; this.lod = lod; this.wood = new Soup(); this.leaf = new Soup(); this.cards = []; this.H = sp.h; }
  sway(p) { return (this.sp.sway ?? 0.12) * clamp(p[1] / this.H, 0, 1.2) ** 1.6 + Math.hypot(p[0], p[2]) * 0.012; }
  wood_(pts, r0, r1, n, o = {}) {
    const c = this.sp.wc || [1, 1, 1];
    tube(this.wood, pts, t => r0 + (r1 - r0) * t, { n, tile: o.tile || 1.5, col: o.col || ((t, a, p) => { const s = (o.shade ?? 0.8) * (0.75 + 0.25 * smooth(0, 1.5, p[1])); return [c[0] * s, c[1] * s, c[2] * s]; }), ext: (t, p) => [this.sway(p), 0, 0, 0], bump: o.bump });
  }
  trunk(pts, r0, r1, o = {}) {
    const n = [10, 6, 4][this.lod], R = this.R, ph = R() * 6, lobes = o.lobes ?? 5, flare = o.flare ?? 0.7, c = this.sp.wc || [1, 1, 1];
    const len = pts[pts.length - 1][1] - pts[0][1];
    tube(this.wood, pts, t => { const y = t * len + pts[0][1]; return (r0 + (r1 - r0) * t ** (o.taper || 1)) * (1 + flare * Math.exp(-Math.max(y, -0.2) / (r0 * 1.6))); }, {
      n, tile: o.tile || 1.6,
      bump: this.lod ? null : (t, a, l) => { const y = l + pts[0][1]; return 1 + Math.max(0, Math.sin(a * lobes + ph)) * 0.45 * Math.exp(-Math.max(y, 0) / (r0 * 1.8)) + 0.04 * Math.sin(a * 3 + y * 2 + ph); },
      col: o.col || ((t, a, p) => { const s = 0.7 + 0.3 * smooth(-0.2, 1.2, p[1]); const top = o.top ? mix3(c, o.top, smooth(this.H * 0.35, this.H * 0.6, p[1])) : c; return [top[0] * s, top[1] * s, top[2] * s]; }),
      ext: (t, p) => [this.sway(p), 0, 0, 0],
    });
  }
  // A spray rooted at o, reaching along d.
  card(o, d, L, { w = L, cell = this.sp.cell, roll, face, fold = 0, c = 1, seg = 1, bend = 0, cl } = {}) {
    this.cards.push({ o, d: nrm(d), L, w, cell, roll: roll ?? this.R() * 6.283, face, fold, c, seg, bend, cl, j: this.R() });
  }
  finish(crown) {
    const { R, leaf, sp } = this;
    // crown bounds for shading
    let lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
    for (const c of this.cards) { const m = add(c.o, c.d, c.L * 0.5); c.m = m; for (let i = 0; i < 3; i++) { lo[i] = Math.min(lo[i], m[i]); hi[i] = Math.max(hi[i], m[i]); } }
    const C = crown?.c || mix3(lo, hi, 0.5), E = crown?.e || [0, 1, 2].map(i => Math.max(0.5, (hi[i] - lo[i]) / 2 + 0.4));
    this.crown = { c: C, e: E };
    const flut = sp.flut ?? 0.02;
    for (const c of this.cards) {
      let side;
      if (c.face) side = nrm(cross(c.d, c.face));
      else { const ref = Math.abs(c.d[1]) > 0.95 ? [1, 0, 0] : [0, 1, 0]; const a = nrm(cross(c.d, ref)), b = cross(c.d, a); side = add(a.map(v => v * Math.cos(c.roll)), b, Math.sin(c.roll)); }
      const fn = cross(side, c.d), [u0, v0, u1, v1] = cellUV(c.cell), flip = c.j < 0.5;
      const tone = c.c * R.range(0.86, 1.12), hue = [tone * R.range(0.94, 1.08), tone, tone * R.range(0.88, 1.08)];
      const seg = this.lod ? 1 : c.seg, cols = c.fold && !this.lod ? 3 : 2, base = leaf.k;
      const out = q => [(q[0] - C[0]) / E[0], (q[1] - C[1]) / E[1], (q[2] - C[2]) / E[2]];
      const mo = nrm(out(c.m));
      for (let i = 0; i <= seg; i++) {
        const t = i / seg, mid = add(c.o, c.d, c.L * t); mid[1] -= c.bend * c.L * t * t;
        for (let j = 0; j < cols; j++) {
          const s = j / (cols - 1) * 2 - 1; let q = add(mid, side, s * c.w / 2);
          if (c.fold) q = add(q, fn, -Math.abs(s) * c.fold * c.w * 0.5);
          const e = out(q), r = Math.hypot(e[0], e[1], e[2]);
          let n = [e[0] + s * side[0] * 0.3 + mo[0] * 0.3, e[1] * 0.9 + 0.3 + s * side[1] * 0.3, e[2] + s * side[2] * 0.3 + mo[2] * 0.3];
          let open = smooth(0.2, 1.05, r) * 0.7 + 0.3 * smooth(-1, 0.8, e[1]) + t * 0.1 - 0.05;
          if (c.cl) { // each clump is rounded in its own right
            const l = sub(q, c.cl), ll = Math.hypot(...l) / crown.cr; n = add(nrm(n), nrm(l), 0.7); open = open * 0.75 + 0.25 * clamp(ll * 0.6 + l[1] / crown.cr * 0.3, 0, 1);
          }
          open = clamp(open, 0.05, 1);
          const uu = (flip ? -s : s) * 0.5 + 0.5;
          leaf.v(q[0], q[1], q[2], n[0], n[1], n[2], u0 + (u1 - u0) * uu, v0 + (v1 - v0) * t, hue[0], hue[1], hue[2], this.sway(q), flut * t, open, c.j);
        }
        if (i) for (let j = 0; j < cols - 1; j++) { const a = base + (i - 1) * cols + j; leaf.quad(a, a + 1, a + cols + 1, a + cols); }
      }
    }
    return this;
  }
}

// ---------------------------------------------------------------- species
// Broadleaved habit. Clumps of foliage are laid over the crown's envelope; limbs leave the trunk to carry them.
function broadleaf(G, o) {
  const { R, lod } = G, H = G.H = o.h * R.range(0.88, 1.12);
  const y0 = H * o.fork, ry = (H - y0) / 2, cy = y0 + ry, rx = o.spread * R.range(0.9, 1.1);
  const lean = [R.range(-1, 1) * o.lean, 0, R.range(-1, 1) * o.lean];
  const top = o.leader ? H * 0.9 : y0 + ry * 0.5;
  const tr = [], nT = [10, 5, 3][lod];
  for (let i = 0; i <= nT; i++) { const t = lod ? i / nT : (i / nT) ** 1.5, y = -0.4 + (top + 0.4) * t, u = Math.max(0, y) / H; tr.push([lean[0] * u * 1.5 + Math.sin(t * 5 + o.seed) * o.wob * Math.min(1, t * 3), y, lean[2] * u * 1.5 + Math.cos(t * 4 + o.seed) * o.wob * Math.min(1, t * 3)]); }
  const atY = y => { for (let i = 1; i < tr.length; i++) if (tr[i][1] >= y) return mix3(tr[i - 1], tr[i], clamp((y - tr[i - 1][1]) / (tr[i][1] - tr[i - 1][1]), 0, 1)); return tr[tr.length - 1]; };
  G.trunk(tr, o.r, o.leader ? o.r * 0.1 : o.r * 0.6, { col: o.tcol, flare: o.flare });
  const C = [lean[0] * 1.1, cy, lean[2] * 1.1];
  // envelope radius at height v in -1..1
  const env = v => (o.shape === 'cone' ? (1 - (v + 1) / 2) ** 0.7 * 1.1 + 0.1 : o.shape === 'egg' ? Math.sqrt(Math.max(0, 1 - v * v)) * (1 - v * 0.25) : o.shape === 'flat' ? Math.sqrt(Math.max(0, 1 - v ** 4)) : Math.sqrt(Math.max(0, 1 - v * v)));
  const nC = o.clumps, clumps = [], a0 = R() * 6.28;
  for (let i = 0; i < nC; i++) {
    const v = lerp(o.vmin ?? -0.6, 0.92, (i + R() * 0.8) / nC), a = a0 + i * 2.39996 + R.range(-0.3, 0.3), d = env(v) * rx * R.range(0.62, 0.9);
    clumps.push({ p: [C[0] + Math.cos(a) * d, cy + v * ry * 0.9, C[2] + Math.sin(a) * d], a, v });
  }
  // limbs
  const nL = o.limbs, limbs = [];
  for (let i = 0; i < nL; i++) {
    const t = nL > 1 ? i / (nL - 1) : 0;
    const mine = o.leader ? clumps.filter((c, j) => Math.floor(j * nL / nC) === i) : clumps.filter((c, j) => j % nL === i);
    if (!mine.length) continue;
    let m = [0, 0, 0]; for (const c of mine) m = add(m, c.p, 1 / mine.length);
    const sy = o.leader ? clamp(m[1] - (m[1] - y0) * 0.3 - rx * 0.5, y0 * 0.9, top) : y0 + (top - y0) * R.range(0.3, 1) * (0.6 + 0.4 * t);
    const s0 = atY(sy), end = mix3(s0, m, 0.8), seg = lod ? 2 : 5, pts = [];
    const bow = o.bow ?? 0.25, L = Math.hypot(...sub(end, s0));
    for (let j = 0; j <= seg; j++) { const u = j / seg, p = mix3(s0, end, u); p[1] += Math.sin(u * PI_) * L * bow * (o.leader ? -0.4 : 1) ; if (j && j < seg) { p[0] += R.range(-1, 1) * o.gnarl * L * 0.3; p[2] += R.range(-1, 1) * o.gnarl * L * 0.3; p[1] += R.range(-1, 1) * o.gnarl * L * 0.2; } pts.push(p); }
    const r = o.r * (o.leader ? 0.38 * (1 - t * 0.5) : 0.55);
    if (lod < 2 || (!o.leader && i < 3)) G.wood_(pts, r, r * 0.25, [6, 4, 3][lod], { shade: 0.75 });
    limbs.push({ pts, r, mine });
  }
  const cr = o.cr || Math.max(o.leaf * 0.7, rx * 1.5 / Math.sqrt(nC)), L0 = Math.min(o.leaf * [1, 1.5, 2.8][lod], lod ? Math.max(o.leaf * 1.3, rx * 1.2) : 99), thin = lod === 2 && L0 >= o.leaf * 2.5;
  let ci = 0;
  for (const l of limbs) for (const c of l.mine) {
    if (thin && ci++ % 2) continue;
    const s0 = along(l.pts, R.range(0.55, 1));
    if (lod === 0) { const mid = mix3(s0, c.p, 0.5); mid[1] += 0.15 * cr; G.wood_([s0, mid, c.p], l.r * 0.45, l.r * 0.12, 4, { shade: 0.7 }); }
    const out = nrm([(c.p[0] - C[0]) / rx, (c.p[1] - C[1]) / ry * 0.8 + 0.2, (c.p[2] - C[2]) / rx]);
    const n = Math.max(2, Math.round(o.cards * [1, 0.42, 0.2][lod]));
    for (let j = 0; j < n; j++) {
      const q = nrm([R.range(-1, 1), R.range(-0.8, 1), R.range(-1, 1)]), d = nrm(add(add(out, q, 0.9), [0, o.lift || 0, 0]));
      const l1 = L0 * R.range(0.8, 1.25), p = add(add(c.p, q, cr * R.range(0.1, 0.6)), d, -l1 * 0.45);
      if (o.hang && j % 3) G.card(add(c.p, q, cr * 0.6), [out[0] * 0.3, -1, out[2] * 0.3], l1 * R.range(1.3, 2.2) * (lod ? 0.75 : 1), { w: l1 * 0.8, cell: CELL.willow, face: [out[0] + q[0] * 0.6, 0.01, out[2] + q[2] * 0.6], seg: 2, cl: c.p });
      else G.card(p, d, l1, { fold: lod ? 0 : 0.22, seg: o.droop ? 2 : 1, bend: o.droop || 0, cl: c.p, cell: o.hang ? CELL.birch : o.mixc && o.seed > 2 ? o.mixc : o.cell });
    }
  }
  return G.finish({ c: C, e: [rx * 1.05, ry * 1.1, rx * 1.05], cr });
}

// Conifer habit: one straight stem with whorls of boughs.
function conifer(G, o) {
  const { R, lod } = G, H = G.H = o.h * R.range(0.85, 1.15);
  const tr = [], nT = lod ? 4 : 10, bx = R.range(-0.3, 0.3), bz = R.range(-0.3, 0.3);
  for (let i = 0; i <= nT; i++) { const t = lod ? i / nT : (i / nT) ** 1.6; tr.push([bx * t * t, -0.4 + (H + 0.4) * t, bz * t * t]); }
  const atY = y => { const t = y / H; return [bx * t * t, y, bz * t * t]; };
  if (o.part !== 'crown') G.trunk(tr, o.r, 0.03, { taper: 0.9, flare: 0.6 });
  const y0 = H * o.base * R.range(0.85, 1.2);
  // dead stubs below the live crown
  if (!lod && o.part !== 'crown') for (let i = 0; i < (o.stubs || 0); i++) { const y = R.range(1.8, y0), p = atY(y); G.wood_(limb(R, p, polar(R() * 6.28, R.range(-0.3, 0.1)), R.range(0.4, 1.4), 2, -0.2, 0.15), 0.035, 0.008, 3, { shade: 0.7 }); }
  if (o.part === 'stem') { G.card(atY(H * 0.9), [0, 1, 0], 0.3, { w: 0.2 }); return G.finish({ c: [0, H * 0.7, 0], e: [1, 3, 1] }); }
  const step = o.step * [1, 1.7, 2.8][lod]; let a = R() * 6;
  for (let y = y0; y < H - 0.4; y += step * R.range(0.8, 1.2)) {
    const t = (y - y0) / (H - y0), n = Math.max(3, Math.round(o.whorl * [1, 0.8, 0.7][lod]));
    const env = o.env(t);
    for (let i = 0; i < n; i++) {
      a += 6.283 / n + R.range(-0.4, 0.4);
      if (R() < (o.gaps || 0)) continue;
      const L = Math.max(0.6, o.spread * env * R.range(0.75, 1.15)) * (lod ? 1.1 : 1), el = o.el + (o.el2 - o.el) * t + R.range(-0.1, 0.1);
      const p = atY(y + R.range(-0.15, 0.15)), pts = limb(R, p, polar(a, el), L, 3, o.pull, 0.08);
      if (!lod && L > 1.2) G.wood_([pts[0], pts[1], pts[3]], 0.02 + L * 0.016, 0.01, 3, { shade: 0.7 });
      const d = nrm(sub(pts[3], pts[0])), w = Math.max(0.9, L * o.wide) * [1, 1.3, 1.6][lod];
      const up = nrm([R.range(-0.5, 0.5), 1, R.range(-0.5, 0.5)]);
      if (o.tufts && lod < 2) {
        const k = Math.max(1, Math.round(L / (lod ? 1.5 : 1.2))), sz = o.tufts * (lod ? 1.5 : 1);
        for (let c = 0; c < k; c++) {
          const u = 0.3 + 0.7 * (c + 0.5) / k, q = along(pts, u), sd = c % 2 ? 1 : -1, dd = nrm(add(dirAt(pts, u), [-Math.sin(a) * sd * 0.7, R.range(-0.6, 0.1), Math.cos(a) * sd * 0.7]));
          const l = sz * R.range(0.9, 1.3) * (1 - t * 0.35);
          G.card(add(q, dd, -l * 0.3), dd, l, { face: nrm([R.range(-1.2, 1.2), 1, R.range(-1.2, 1.2)]), fold: 0.3, seg: 2, bend: 0.25 });
        }
      } else {
        G.card(p, d, L * 1.08, { w, face: up, fold: 0.35, seg: 2, bend: o.bend });
        if (lod < 2) G.card(p, d, L, { w: w * 0.7, face: nrm(cross(d, [0, 1, 0])), seg: 2, bend: o.bend, c: 0.9 });
      }
    }
  }
  for (let c = 0; c < 3; c++) G.card(atY(H - 1.6), polar(c * 2.1, 1.35), 2.2, { w: 1.3 });
  return G.finish({ c: [0, (y0 + H) / 2 - (H - y0) * 0.1, 0], e: [o.spread, (H - y0) * 0.6, o.spread] });
}

function scotsPine(G, o) {
  const { R, lod } = G, H = G.H = o.h * R.range(0.85, 1.15);
  const tr = limb(R, [0, -0.4, 0], nrm([R.range(-0.08, 0.08), 1, R.range(-0.08, 0.08)]), H, lod ? 4 : 10, 0, o.gnarl);
  if (!lod) tr.splice(1, 0, mix3(tr[0], tr[1], 0.3));
  G.trunk(tr, o.r, 0.06, { top: [1.9, 1.25, 0.85], flare: 0.5 });
  if (!lod) for (let i = 0; i < 6; i++) G.wood_(limb(R, along(tr, R.range(0.3, o.base)), polar(R() * 6.28, 0), R.range(0.5, 1.5), 2, -0.2), 0.04, 0.01, 3);
  const n = [16, 11, 7][lod]; let a = R() * 6;
  for (let i = 0; i < n; i++) {
    const t = i / n; a += 2.4; const p = along(tr, o.base + (0.97 - o.base) * t);
    const L = o.spread * (1 - t * 0.6) * R.range(0.7, 1.2), pts = limb(R, p, polar(a, R.range(0.0, 0.4) + t * 0.5), L, 4, 0.5, 0.18);
    if (lod < 2) G.wood_(pts, 0.05 + L * 0.025, 0.02, lod ? 3 : 5, { col: () => [1.5, 1.0, 0.7] });
    const k = [11, 6, 4][lod], s = [1.7, 2.3, 3.0][lod];
    for (let c = 0; c < k; c++) {
      const q = add(along(pts, R.range(0.4, 1)), [R.range(-0.6, 0.6), R.range(-0.3, 0.4), R.range(-0.6, 0.6)]), d = nrm([Math.cos(a) * 0.8 + R.range(-0.9, 0.9), R.range(-0.1, 0.9), Math.sin(a) * 0.8 + R.range(-0.9, 0.9)]);
      G.card(add(q, d, -s * 0.4), d, s * R.range(0.8, 1.2), { fold: 0.3, cl: pts[3] });
    }
  }
  const top = tr[tr.length - 1];
  for (let c = 0; c < 4; c++) G.card(add(top, [0, -1, 0]), polar(c * 1.6, 0.9), 1.8);
  return G.finish({ c: [top[0], H * (o.base + 1) / 2, top[2]], e: [o.spread, H * (1 - o.base) / 2 + 0.5, o.spread], cr: 1.5 });
}

function palmTree(G, o) {
  const { R, lod } = G, H = G.H = o.h * R.range(0.8, 1.2), a = R() * 6.28, tr = [];
  for (let i = 0; i <= 8; i++) { const t = i / 8; tr.push([Math.cos(a) * t * t * 1.6, -0.3 + H * t, Math.sin(a) * t * t * 1.6]); }
  G.trunk(tr, 0.2, 0.14, { flare: 0.6 });
  const top = tr[8], n = [14, 9, 7][lod];
  for (let i = 0; i < n; i++) { const t = i / n; G.card(top, polar(i * 2.4, 1.1 - t * 1.3), R.range(3.4, 4.4), { w: 2.2, face: [0, 1, 0], fold: 0.4, seg: 4, bend: 0.55 }); }
  return G.finish({ c: add(top, [0, -0.5, 0]), e: [3.5, 2, 3.5] });
}

function snag(G, o) {
  const { R, lod } = G, H = G.H = o.h * R.range(0.8, 1.2);
  const grow = (p, d, L, r, depth) => {
    const pts = limb(R, p, d, L, lod ? 2 : depth > 1 ? 5 : 3, 0.25, 0.22);
    G.wood_(pts, r, r * 0.35, depth > 1 ? (lod ? 4 : 6) : 3, { shade: 0.9 });
    if (depth === 0) { G.card(pts[pts.length - 2], dirAt(pts, 0.9), L * 1.1 + 0.4, { cell: CELL.twigs }); return; }
    const n = depth > 1 ? 3 : 2;
    for (let i = 0; i < n; i++) { const u = 0.4 + 0.6 * i / (n - 1), d0 = dirAt(pts, u); grow(along(pts, u), nrm(add(d0, [R.range(-0.9, 0.9), R.range(-0.2, 0.6), R.range(-0.9, 0.9)])), L * R.range(0.5, 0.7), r * 0.55, depth - 1); }
  };
  const tr = limb(R, [0, -0.4, 0], [R.range(-0.1, 0.1), 1, R.range(-0.1, 0.1)], H * 0.5, 6, 0, 0.1);
  G.trunk(tr, o.r, o.r * 0.65, { flare: 0.6 });
  for (let i = 0; i < 4; i++) grow(along(tr, 0.6 + i * 0.13), polar(i * 1.7 + R(), R.range(0.5, 1.1)), H * 0.36, o.r * 0.42, lod ? 1 : 2);
  return G.finish();
}

function shrub(G, o) {
  const { R, lod } = G, H = G.H = o.h, n = [22, 10, 6][lod];
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, el = R.range(0.25, 1.3), d = polar(a, el), r = o.spread * R.range(0.2, 0.6);
    const p = [Math.cos(a) * r, R.range(0, H * 0.45) - 0.1, Math.sin(a) * r];
    if (!lod && i % 3 === 0) G.wood_([[p[0] * 0.3, -0.1, p[2] * 0.3], add(p, d, 0.4)], 0.025, 0.01, 3);
    G.card(p, d, o.leaf * R.range(0.8, 1.2) * (lod ? 1.3 : 1), { fold: 0.3 });
  }
  return G.finish({ c: [0, H * 0.3, 0], e: [o.spread * 1.2, H * 0.8, o.spread * 1.2] });
}

const birchCol = (t, a, p) => { const s = 0.35 + 0.65 * smooth(0.2, 1.6, p[1] + Math.sin(a * 3) * 0.3); return [s, s * 0.98, s * 0.95]; };
// h: height in metres at scale 1. imp: picture used far away; iw its width over height.
export const SPECIES = {
  poplar: { grow: broadleaf, cell: CELL.poplar, bark: 'greybark', imp: 'poplar', iw: 0.5, h: 16, r: 0.28, fork: 0.2, leader: true, shape: 'egg', lean: 0.3, wob: 0.08, limbs: 12, clumps: 40, spread: 2.6, gnarl: 0.1, cards: 8, leaf: 2.0, lift: 0.4, vmin: -0.85 },
  aspen: { grow: broadleaf, cell: CELL.poplar, bark: 'greybark', wc: [1.5, 1.5, 1.35], imp: 'poplar', iw: 0.6, h: 15, r: 0.22, fork: 0.4, leader: true, shape: 'egg', lean: 0.4, wob: 0.1, limbs: 10, clumps: 24, spread: 3, gnarl: 0.12, cards: 8, leaf: 1.6, flut: 0.035 },
  birch: { grow: broadleaf, cell: CELL.birch, bark: 'birchbark', wc: [0.5, 0.42, 0.38], tcol: birchCol, imp: 'birch', iw: 0.8, h: 13, r: 0.17, fork: 0.32, leader: true, shape: 'egg', lean: 0.8, wob: 0.15, limbs: 10, clumps: 30, spread: 3.1, gnarl: 0.14, cards: 7, leaf: 1.8, droop: 0.3, lift: -0.5, sway: 0.2, flut: 0.03, vmin: -0.8 },
  locust: { grow: broadleaf, cell: CELL.locust, bark: 'darkbark', imp: 'locust', iw: 1.25, h: 10, r: 0.26, fork: 0.33, lean: 0.5, wob: 0.2, limbs: 5, clumps: 24, spread: 4.4, gnarl: 0.25, bow: 0.15, cards: 9, leaf: 1.9 },
  elm: { grow: broadleaf, cell: CELL.broad, bark: 'darkbark', wc: [1.1, 1.1, 1.1], imp: 'broad', iw: 1.25, h: 11, r: 0.32, fork: 0.3, lean: 0.4, wob: 0.15, limbs: 5, clumps: 26, spread: 4.8, gnarl: 0.18, bow: 0.12, cards: 9, leaf: 2.1 },
  young: { grow: broadleaf, cell: CELL.locust, mixc: CELL.poplar, bark: 'darkbark', wc: [1.2, 1.15, 1.1], imp: 'locust', iw: 1.0, h: 5.5, r: 0.1, fork: 0.3, leader: true, shape: 'egg', lean: 0.25, wob: 0.06, limbs: 7, clumps: 16, spread: 1.9, gnarl: 0.15, cards: 7, leaf: 1.15, flare: 0.3, sway: 0.1, vmin: -0.8 },
  sapling: { grow: broadleaf, cell: CELL.poplar, bark: 'greybark', imp: 'poplar', iw: 0.6, h: 2.4, r: 0.035, fork: 0.4, leader: true, shape: 'egg', lean: 0.1, wob: 0.03, limbs: 4, clumps: 8, spread: 0.6, gnarl: 0.1, cards: 4, leaf: 0.6, flare: 0.2, sway: 0.06 },
  willow: { grow: broadleaf, cell: CELL.willow, bark: 'darkbark', imp: 'broad', iw: 1.25, h: 10, r: 0.36, fork: 0.4, lean: 0.8, wob: 0.2, limbs: 5, clumps: 22, spread: 4.4, gnarl: 0.2, bow: 0.2, cards: 10, leaf: 1.9, hang: true, sway: 0.2 },
  jungle: { grow: broadleaf, cell: CELL.tropic, bark: 'greybark', wc: [1.5, 1.45, 1.35], imp: 'jungle', iw: 1.4, h: 17, r: 0.5, fork: 0.55, shape: 'flat', lean: 1, wob: 0.3, limbs: 5, clumps: 26, spread: 8, gnarl: 0.2, bow: 0.1, cards: 9, leaf: 3.4, flare: 1.3 },
  canopy: { grow: broadleaf, cell: CELL.broad, mixc: CELL.tropic, bark: 'greybark', wc: [1.3, 1.25, 1.15], imp: 'broad', iw: 1.25, h: 14, r: 0.4, fork: 0.3, shape: 'egg', lean: 0.8, wob: 0.25, limbs: 5, clumps: 24, spread: 6.5, gnarl: 0.2, bow: 0.12, cards: 8, leaf: 3.0, flare: 1.0, vmin: -0.8 },
  larch: { grow: conifer, cell: CELL.larch, bark: 'larchbark', imp: 'larch', iw: 0.55, h: 18, r: 0.3, base: 0.3, step: 0.62, whorl: 5, spread: 4.0, env: t => (1 - t) ** 0.8 * (0.75 + 0.25 * Math.sin(t * 8)) + 0.08, el: -0.15, el2: 0.5, pull: 0.45, wide: 0.75, bend: 0.12, tufts: 1.9, gaps: 0.1, stubs: 10 },
  oldlarch: { grow: conifer, cell: CELL.larch, bark: 'larchbark', imp: 'larch', iw: 0.55, h: 18, r: 0.34, base: 0.32, step: 0.62, whorl: 5, spread: 3.8, part: 'crown', env: t => (1 - t) ** 0.8 * (0.8 + 0.2 * Math.sin(t * 8)) + 0.1, el: -0.1, el2: 0.5, pull: 0.45, wide: 0.75, bend: 0.12, tufts: 1.9, gaps: 0.1, stubs: 10 },
  fir: { grow: conifer, cell: CELL.fir, bark: 'darkbark', imp: 'fir', iw: 0.5, h: 14, r: 0.26, base: 0.1, step: 0.7, whorl: 6, spread: 3.2, env: t => (1 - t) ** 0.95 + 0.05, el: -0.1, el2: 0.45, pull: 0.25, wide: 0.8, bend: 0.15, stubs: 0 },
  pine: { grow: scotsPine, cell: CELL.pine, bark: 'larchbark', imp: 'pine', iw: 0.8, h: 15, r: 0.3, base: 0.55, spread: 3.8, gnarl: 0.06 },
  oldpine: { grow: scotsPine, cell: CELL.pine, bark: 'larchbark', wc: [0.8, 0.8, 0.85], imp: 'pine', iw: 1.0, h: 10, r: 0.36, base: 0.4, spread: 4.5, gnarl: 0.16 },
  palm: { grow: palmTree, cell: CELL.palm, bark: 'palmbark', imp: 'jungle', iw: 0.8, h: 10 },
  snag: { grow: snag, cell: CELL.twigs, bark: 'greybark', wc: [0.8, 0.75, 0.7], h: 8, r: 0.2, sway: 0.02, flut: 0 },
  shrub: { grow: shrub, cell: CELL.broad, bark: 'darkbark', h: 1.3, spread: 0.9, leaf: 1.1, sway: 0.05 },
  shrub2: { grow: shrub, cell: CELL.birch, bark: 'darkbark', h: 1.5, spread: 0.9, leaf: 1.1, sway: 0.06 },
  scrub: { grow: shrub, cell: CELL.locust, bark: 'darkbark', h: 1.0, spread: 0.8, leaf: 0.9, sway: 0.05 },
  tropicbush: { grow: shrub, cell: CELL.tropic, bark: 'darkbark', h: 1.8, spread: 1.2, leaf: 1.6, sway: 0.05 },
};

// the stem of the same larch, which outlasts its crown when felled
SPECIES.oldstem = { ...SPECIES.oldlarch, part: 'stem', like: 'oldlarch', stubs: 8 };

const grown = new Map();
export function specimen(name, variant = 0, lod = 0) {
  const key = `${name}:${variant}:${lod}`;
  if (!grown.has(key)) {
    const sp = SPECIES[name]; if (!sp) throw new Error('no species ' + name);
    let seed = 7; for (const ch of sp.like || name) seed = seed * 31 + ch.charCodeAt(0) >>> 0;
    const o = { ...sp, seed: variant * 1.7 };
    grown.set(key, sp.grow(new Grower(sp, rng(seed + variant * 977), lod), o));
  }
  return grown.get(key);
}

// ---------------------------------------------------------------- planting
// Collects every plant of a kit and emits a handful of meshes when the kit is built.
function bed(k) {
  if (k.flora) return k.flora;
  wantFlora(k);
  const F = k.flora = { wood: {}, leaf: new Map(), far: new Soup(), list: [] };
  built(k, (g, o) => {
    const shadow = o.shadow !== false;
    for (const [key, s] of Object.entries(F.wood)) {
      if (!s.k) continue;
      const m = s.mesh(barkMat(k.custom[key], key), { name: 'bark', cast: shadow });
      const n = s.k, e = new Float32Array(n * 4).fill(FAR), f = new Float32Array(n * 2);
      for (let i = 0; i < n; i++) { f[i * 2] = s.x[i * 4 + 1] || 0.02; f[i * 2 + 1] = s.x[i * 4 + 2]; }
      m.geometry.setAttribute('aEdge', new THREE.BufferAttribute(e, 4)); m.geometry.setAttribute('aForm', new THREE.BufferAttribute(f, 2));
      g.add(m);
    }
    for (const s of F.leaf.values()) { const m = s.mesh(floraMat('leaves'), { name: 'leaf', cast: shadow }); if (shadow) m.customDepthMaterial = floraDepth(); g.add(m); }
    if (F.far.k) g.add(F.far.mesh(floraMat('far'), { name: 'leaf', cast: false, receive: false }));
    k.flora = null;
  });
  return F;
}
function barkMat(base, key) {
  if (!base?.userData.kind) return base || new THREE.MeshStandardMaterial({ color: 0x554433 });
  const id = 'b' + key; if (mats[id]) return mats[id];
  const m = derive(base, 'sway', { edit: s => {
    Object.assign(s.uniforms, WIND, { uTime: U.uTime });
    s.vertexShader = 'attribute vec4 aX; uniform float uTime; uniform vec4 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>\n{${WIND_V} transformed += wd; }`);
  } });
  m.userData.shared = true;
  return mats[id] = m;
}
export function woodOf(k, bark) { const F = bed(k), key = skin(k, bark); return F.wood[key] ||= new Soup(); }
export function leafOf(k, x, z) {
  const F = bed(k), id = Math.floor(x / 90) + ',' + Math.floor(z / 90);
  if (!F.leaf.has(id)) F.leaf.set(id, new Soup());
  return F.leaf.get(id);
}

const _c = new THREE.Color();
// Old callers tint green leaves; read a warm tint as autumn colour.
export function season(tint) {
  if (tint === undefined || tint === null) return { c: [1, 1, 1], turn: 0 };
  if (Array.isArray(tint)) return { c: tint, turn: 0 };
  _c.set(tint); const { r, g, b } = _c, mx = Math.max(r, g, b, 1e-3);
  const warm = clamp((r - b) / mx, 0, 1), turn = r > g * 1.02 ? clamp((warm - 0.25) * 1.6, 0, 1) : 0;
  const lum = clamp(0.55 + mx * 0.6, 0.6, 1.15);
  if (turn > 0) return { c: [lum, lum, lum], turn };
  return { c: [lum * (0.5 + 0.5 * r / mx), lum * (0.5 + 0.5 * g / mx), lum * (0.5 + 0.5 * b / mx)], turn: 0 };
}

// Plant one tree. lod: 0 full, 1 reduced, 2 coarse, 3 picture.
export function plant(k, name, x, y, z, { s = 1, sy = 1, ry, lod = 0, v, tint, turn, R = Math.random, c } = {}) {
  if (k.dry) return;
  const sp = SPECIES[name], e = k.M.elements;
  if (k.stack.length > 1) { const w = k.world(x, y, z); x = w.x; y = w.y; z = w.z; s *= Math.hypot(e[0], e[1], e[2]); }
  ry ??= R() * 6.283; v ??= Math.floor(R() * 3);
  const S = season(tint), T = turn ?? S.turn, j = 0.88 + R() * 0.24, col = c || [S.c[0] * j * (0.95 + R() * 0.1), S.c[1] * j, S.c[2] * j * (0.92 + R() * 0.12)];
  if (k.lo && lod < 3) lod = Math.max(lod, 1);
  const F = bed(k);
  if (lod >= 3 && sp.imp) {
    const h = sp.h * s * sy * 1.1, hw = h * sp.iw * 0.5, i = IMP[sp.imp], u0 = i / 8, u1 = u0 + 0.125;
    for (let q = 0; q < 2; q++) {
      const a = ry + q * 1.5708, dx = Math.cos(a), dz = Math.sin(a), b = F.far.k, y0 = y - h * 0.02;
      const P = [[-1, 0], [1, 0], [1, 1], [-1, 1]];
      for (const [sx, t] of P) F.far.v(x + dx * hw * sx, y0 + h * t, z + dz * hw * sx, dx * sx * 0.8 - dz * 0.3, 0.25 + t * 0.6, dz * sx * 0.8 + dx * 0.3, sx < 0 ? u0 : u1, 1 - t, col[0], col[1], col[2], 0, 0, 0.55 + t * 0.45, T);
      F.far.quad(b, b + 1, b + 2, b + 3);
    }
    return;
  }
  const G = specimen(name, v, Math.min(lod, 2));
  const ws = Math.min(1.6, s);
  woodOf(k, sp.bark).stamp(G.wood, x, y, z, ry, s, s * sy, null, (X, a) => X.push(a * ws, 0.03, 0, 0));
  leafOf(k, x, z).stamp(G.leaf, x, y, z, ry, s, s * sy, col, (X, a, f, o, jj) => X.push(a * ws, f, o, T > 0 ? clamp(T + (jj - 0.5) * 0.5, 0.01, 1) : 0));
  F.list.push({ name, x, y, z, r: (sp.spread || 2) * s, h: G.H * s * sy });
}

// A single loose card in world space, for undergrowth and litter.
export function sprig(k, cell, x, y, z, w, h, ry, { tilt = 0, c = [1, 1, 1], sway = 0.04, open = [0.25, 1], turn = 0, n, flip = false } = {}) {
  const s = leafOf(k, x, z), [u0, v0, u1, v1] = cellUV(cell), co = Math.cos(ry), si = Math.sin(ry), st = Math.sin(tilt), ct = Math.cos(tilt), b = s.k;
  const P = [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]];
  for (const [px, t] of P) {
    const ox = px * w * co + st * t * h * si, oz = -px * w * si + st * t * h * co;
    const nn = n || [ox * 0.5, 1, oz * 0.5];
    s.v(x + ox, y + t * h * ct, z + oz, nn[0], nn[1], nn[2], (px < 0) !== flip ? u0 : u1, t ? v1 : v0, c[0], c[1], c[2], sway * t, 0.008 * t, t ? open[1] : open[0], turn);
  }
  s.quad(b, b + 1, b + 2, b + 3);
}
// An arching frond.
export function frond(k, cell, x, y, z, a, L, w, { up = 0.8, droop = 0.8, seg = 3, c = [1, 1, 1], turn = 0 } = {}) {
  const s = leafOf(k, x, z), [u0, v0, u1, v1] = cellUV(cell), dx = Math.cos(a), dz = Math.sin(a), b = s.k;
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, r = L * t, yy = y + (up * t - droop * t * t) * L;
    for (const q of [-1, 1]) s.v(x + dx * r - dz * w * 0.5 * q, yy, z + dz * r + dx * w * 0.5 * q, dx * 0.5 - dz * q * 0.3, 1, dz * 0.5 + dx * q * 0.3, q < 0 ? u0 : u1, v0 + (v1 - v0) * t, c[0], c[1], c[2], 0.04 * t, 0.01 * t, 0.3 + 0.7 * t, turn);
    if (i) { const p = b + i * 2; s.quad(p - 2, p - 1, p + 1, p); }
  }
}

// ---------------------------------------------------------------- ground cover
// One clump: a few leaning cards around the origin, one metre tall.
const clumps = {};
function clump(cell, cards = 3, aspect = 1.3) {
  const id = cell + ':' + cards + ':' + aspect; if (clumps[id]) return clumps[id];
  const s = new Soup(), [u0, v0, u1, v1] = cellUV(cell);
  for (let i = 0; i < cards; i++) {
    const a = i / cards * Math.PI + 0.3, co = Math.cos(a), si = Math.sin(a), lean = (i % 2 ? 1 : -1) * 0.35, b = s.k, off = (i - 1) * 0.2;
    for (const [px, t] of [[-0.5, 0], [0.5, 0], [0.5, 1], [-0.5, 1]]) {
      const l = lean * t + off, x = px * aspect * co - si * l, z = px * aspect * si + co * l;
      s.v(x, t - 0.06, z, x * 0.4, 1, z * 0.4, (px < 0) !== (i === 1) ? u0 : u1, t ? v1 : v0, 1, 1, 1, 0.1 * t, 0.01 * t, t ? 1 : 0.6, 0);
    }
    s.quad(b, b + 1, b + 2, b + 3);
  }
  const g = s.geo(); g.userData.shared = true; return clumps[id] = g;
}

/* A field of instanced clumps over [x0,z0,x1,z1].
 * at(x, z) -> density 0..1 (or a height scale through o.size). Built when the set settles. */
export function meadow(S, o) {
  if (S.dry) return;
  wantFlora(S.k); defer(S.k, () => growNow(S, o), 20);
}
export function growNow(S, o) {
  if (!EXT.tex.leaves) return;
  const k = S.k;
  {
    const { box, n = 8000, cell = CELL.grass, h = [0.3, 0.6], at = () => 1, ground = S.land?.h || (() => 0), c0 = [1, 1, 1], c1 = c0, seed = 5, chunk = 24, aspect = 1.3, cards = 3, fade = 70, size, grid } = o;
    const R = rng(seed), count = Math.round(n * (LOOK.tier ? S.dens : 0.25) * (k.lo && LOOK.tier ? 0.6 : 1)), bins = new Map();
    const [x0, z0, x1, z1] = box, grow = k.lo ? 1.35 : 1, bin = k.lo ? chunk * 2.5 : chunk;
    let cols = 0, sp = 0; if (grid) { sp = Math.sqrt((x1 - x0) * (z1 - z0) / count); cols = Math.ceil((x1 - x0) / sp); }
    for (let i = 0; i < count; i++) {
      const x = grid ? x0 + (i % cols + R()) * sp : R.range(x0, x1), z = grid ? z0 + (Math.floor(i / cols) + R()) * sp : R.range(z0, z1);
      const d = at(x, z), r = R(), hh = R.range(h[0], h[1]), ry = R() * 6.283, t = R();
      if (r >= d) continue;
      const y = ground(x, z); if (!isFinite(y)) continue;
      const sc = hh * grow * (size ? size(x, z, d) : 0.55 + 0.45 * Math.min(1, d));
      const id = Math.floor(x / bin) + ',' + Math.floor(z / bin);
      let b = bins.get(id); if (!b) bins.set(id, b = []);
      b.push(x, y, z, sc, ry, t);
    }
    const mat = grassMat(fade, o.wind ?? 1), geo = clump(cell, k.lo ? 2 : cards, aspect), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), P = new THREE.Vector3(), Sc = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), C = new THREE.Color();
    const meshes = [];
    for (const b of bins.values()) {
      const m = new THREE.InstancedMesh(geo, mat, b.length / 6);
      for (let i = 0, j = 0; i < b.length; i += 6, j++) {
        const sc = b[i + 3], t = b[i + 5];
        M.compose(P.set(b[i], b[i + 1], b[i + 2]), Q.setFromAxisAngle(Y, b[i + 4]), Sc.set(sc * (o.wide || 1), sc, sc * (o.wide || 1)));
        m.setMatrixAt(j, M);
        const v = o.vary ? o.vary(b[i], b[i + 2]) : t, g = 0.85 + t * 0.3;
        m.setColorAt(j, C.setRGB((c0[0] + (c1[0] - c0[0]) * v) * g, (c0[1] + (c1[1] - c0[1]) * v) * g, (c0[2] + (c1[2] - c0[2]) * v) * g));
      }
      m.name = 'grass'; m.receiveShadow = true; m.castShadow = false; m.computeBoundingSphere(); m.layers.set(1);
      meshes.push(m);
    }
    built(k, g => { for (const m of meshes) g.add(m); });
    S.tick((dt, t, cam) => { for (const m of meshes) { const s = m.boundingSphere; m.visible = s.center.distanceTo(cam.position) - s.radius < fade; } });
  }
}
function grassMat(fade, wind) {
  const id = `g${fade}:${wind}`; if (mats[id]) return mats[id];
  const base = floraMat('grass');
  const m = derive(base, id, { props: { map: base.map, alphaTest: base.alphaTest, alphaToCoverage: base.alphaToCoverage, color: base.color }, u: s => { s.uniforms.uWind = { value: new THREE.Vector4(0.8, 0.6, wind, fade) }; } });
  if (base.map) { m.userData.shared = true; mats[id] = m; }
  return m;
}
