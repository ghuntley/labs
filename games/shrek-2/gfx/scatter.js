// Instanced ground cover that bends in the wind and parts around bodies.
import * as THREE from '../vendor/three.module.min.js';
import { install } from './surface.js';
import { toColor } from './shared.js';
import { mask, boundsOf, extent } from './shapes.js';
import { rng, fbm, hash } from '../core/math.js';

// Builds one clump. `color` rgb, and uv.y = how freely the vertex moves (0 root .. 1 tip); uv.x = 1 where the instance tint applies.
class Clump {
  constructor() { this.P = []; this.N = []; this.C = []; this.T = []; this.I = []; }
  v(p, n, c, flex, tint = 0) { this.P.push(...p); this.N.push(...n); this.C.push(c.r, c.g, c.b); this.T.push(tint, flex); return this.P.length / 3 - 1; }
  // a tapered strip from base along a bending path
  blade(o, yaw, len, wid, lean, droop, segs, c0, c1, { tint = 0, flex = 1, up = 0.6, profile } = {}) {
    const dx = Math.cos(yaw), dz = Math.sin(yaw), sx = -dz, sz = dx; let prev = -1; const pts = [];
    for (let i = 0; i <= segs; i++) {
      const t = i / segs, out = lean * len * t + droop * len * t * t, y = len * t * (1 - droop * 0.6 * t) ;
      const p = [o[0] + dx * out, o[1] + y, o[2] + dz * out]; pts.push(p);
      const w = wid * (profile ? profile(t) : (1 - t * t * 0.9) * (i === segs ? 0 : 1)) / 2;
      const c = c0.clone().lerp(c1, t), n = norm([dx * (1 - up) * 0.8, up + 0.3, dz * (1 - up) * 0.8]);
      const a = this.v([p[0] - sx * w, p[1], p[2] - sz * w], n, c, t * flex, tint);
      if (i === segs && w === 0) { this.I.push(prev, prev + 1, a); break; }
      this.v([p[0] + sx * w, p[1], p[2] + sz * w], n, c, t * flex, tint);
      if (prev >= 0) this.I.push(prev, prev + 1, a, a, prev + 1, a + 1);
      prev = a;
    }
    return pts;
  }
  disc(c, r, n, col, { tilt = [0, 0], flex = 1, tint = 1, cup = 0, star = 0, inner } = {}) {
    const N = norm([tilt[0], 1, tilt[1]]), X = norm([N[1], -N[0], 0]), Z = [N[1] * X[2] - N[2] * X[1], N[2] * X[0] - N[0] * X[2], N[0] * X[1] - N[1] * X[0]];
    const m = this.v(c, N, inner || col, flex, inner ? 0 : tint), k = star ? n * 2 : n;
    for (let i = 0; i < k; i++) { const a = i / k * Math.PI * 2, rr = star && i % 2 ? r * star : r, ca = Math.cos(a) * rr, sa = Math.sin(a) * rr; this.v([0, 1, 2].map(j => c[j] + X[j] * ca + Z[j] * sa + N[j] * cup * rr), N, col, flex, tint); }
    for (let i = 0; i < k; i++) this.I.push(m, m + 1 + i, m + 1 + (i + 1) % k);
  }
  blob(c, r, col, { sy = 1, flex = 1, tint = 0, seg = 5, rings = 3 } = {}) {
    const base = this.P.length / 3;
    for (let j = 0; j <= rings; j++) for (let i = 0; i < seg; i++) { const a = i / seg * 6.2832, b = j / rings * Math.PI, n = [Math.sin(b) * Math.cos(a), Math.cos(b), Math.sin(b) * Math.sin(a)]; this.v([c[0] + n[0] * r, c[1] + n[1] * r * sy, c[2] + n[2] * r], n, col.clone().multiplyScalar(0.7 + 0.3 * n[1]), flex, tint); }
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * seg + i, b = base + j * seg + (i + 1) % seg; this.I.push(a, b, a + seg, b, b + seg, a + seg); }
  }
  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(this.N, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.C, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(this.T, 2)); g.setIndex(this.I);
    g.computeBoundingSphere(); g.userData.s2Metric = true; return g;
  }
}
const norm = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); };
const C = h => new THREE.Color(h);

function tuft(B, R, n, { spread = 0.25, h = 0.35, w = 0.035, lean = 0.25, droop = 0.25, segs = 3, c0 = '#2e4a14', c1 = '#8aa83c' }) {
  for (let i = 0; i < n; i++) {
    const a = R() * 6.283, r = Math.sqrt(R()) * spread, k = 0.8 + R() * 0.4;
    B.blade([Math.cos(a) * r, -0.02, Math.sin(a) * r], a + R.range(-1, 1), h * R.range(0.6, 1.25), w * R.range(0.8, 1.3), lean * R.range(0.3, 1.5), droop * R.range(0.5, 1.5), segs, C(c0).multiplyScalar(k), C(c1).multiplyScalar(k), { tint: 1 });
  }
}
const leaf = t => Math.sin(Math.PI * Math.min(1, t * 0.95 + 0.05)) ** 0.8;

// per: clumps per square metre. range: metres drawn.
const KINDS = {
  grass: { per: 10, range: 24, sway: 1, make: (B, R, d) => tuft(B, R, d ? 8 : 6, { spread: 0.28, h: 0.32, segs: d ? 2 : 1, w: d ? 0.04 : 0.07, lean: 0.22, droop: 0.22, c0: '#34521a', c1: '#8aac40' }) },
  lawn: { per: 12, range: 20, sway: 0.5, make: (B, R, d) => tuft(B, R, d ? 10 : 6, { spread: 0.3, h: 0.14, w: d ? 0.035 : 0.06, segs: 1, c0: '#2c5216', c1: '#78a83a' }) },
  tallgrass: { per: 4, range: 32, sway: 1.3, make: (B, R, d) => tuft(B, R, d ? 8 : 5, { h: 0.75, w: d ? 0.05 : 0.08, segs: d ? 3 : 2, spread: 0.3, c1: '#a8b050' }) },
  drygrass: { per: 6, range: 28, sway: 1, make: (B, R, d) => tuft(B, R, d ? 8 : 5, { h: 0.4, segs: d ? 2 : 1, w: d ? 0.035 : 0.06, c0: '#6a5a2a', c1: '#d0b870' }) },
  wheat: { per: 4, range: 30, sway: 1.2, make: (B, R, d) => { for (let i = 0; i < (d ? 7 : 4); i++) { const a = R() * 6.28, r = R() * 0.25, p = B.blade([Math.cos(a) * r, 0, Math.sin(a) * r], a, R.range(0.8, 1.05), 0.02, 0.1, 0.1, 2, C('#7a6a30'), C('#d8b860'), { tint: 1, profile: t => 1 - t * 0.3 }); B.blob(p[2], 0.022, C('#e0c070'), { sy: 3.5, tint: 1, seg: 4, rings: 2 }); } } },
  flowers: { per: 1.5, range: 24, sway: 1, colors: ['#f6d23a', '#ffffff', '#f08ab0', '#b48ae8', '#f6a03a', '#e8503a'], make: (B, R, d) => {
    if (d) tuft0(B, R, 2);
    for (let i = 0; i < (d ? 4 : 3); i++) { const a = i * 1.7 + R(), r = 0.08 + R() * 0.2, p = B.blade([Math.cos(a) * r, 0, Math.sin(a) * r], a, R.range(0.36, 0.55), 0.016, 0.15, 0, 1, C('#2e4a14'), C('#5a8a2a'), { profile: () => 1 });
      B.disc(p[1], R.range(0.055, 0.08), 5, C('#ffffff'), { tilt: [Math.cos(a) * 0.5, Math.sin(a) * 0.5], star: d ? 0.5 : 0, cup: 0.3, inner: C('#e8a020') }); } } },
  daisies: { per: 2, range: 35, sway: 0.8, colors: ['#ffffff', '#fff6e0'], like: 'flowers' },
  tulips: { per: 3, range: 40, sway: 0.6, colors: ['#e83a4a', '#f6c030', '#f080b0', '#ffffff'], make: (B, R, d) => { for (let i = 0; i < 3; i++) { const a = i * 2.1 + R(), o = [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], p = B.blade(o, a, 0.4, 0.016, 0.05, 0, 1, C('#3a6a20'), C('#5a8a2a'), { profile: () => 1 }); B.blade(o, a + 1, 0.28, 0.07, 0.4, 0.3, 3, C('#2e5a1a'), C('#6a9a3a'), { profile: leaf, flex: 0.5 }); B.blob(p[1], 0.045, C('#ffffff'), { sy: 1.3, tint: 1 }); } } },
  reeds: { per: 1.5, range: 55, sway: 1.2, make: (B, R, d) => {
    tuft(B, R, d ? 10 : 6, { spread: 0.3, h: 1.3, w: d ? 0.045 : 0.07, lean: 0.15, droop: 0.2, segs: d ? 3 : 2, c0: '#3a4a1c', c1: '#9aa050' });
    for (let i = 0; i < 2; i++) { const a = R() * 6.28, p = B.blade([Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], a, R.range(1.3, 1.7), 0.018, 0.08, 0.02, 2, C('#4a5a24'), C('#8a8a48'), { profile: () => 1 }); B.blob([p[2][0], p[2][1] - 0.15, p[2][2]], 0.028, C('#6a4a2a'), { sy: 3.4, seg: 4, rings: 2 }); } } },
  ferns: { per: 0.5, range: 32, sway: 0.6, make: (B, R, d) => {
    const n = d ? 7 : 5;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28 + R() * 0.5, L = R.range(0.55, 0.85), segs = d ? 6 : 4, c0 = C('#2a4a1a'), c1 = C('#6e9a38');
      const pts = B.blade([0, 0, 0], a, L, 0.02, 0.7, 0.75, segs, c0, c1, { profile: t => 1 - t * 0.8 });
      for (let s = 1; s < segs; s++) { const t = s / segs, l = 0.2 * Math.sin(Math.PI * (t * 0.85 + 0.12)) * L / 0.8;
        for (const sd of [-1, 1]) { const b = a + sd * 1.2, p = pts[s], e = [p[0] + Math.cos(b) * l + Math.cos(a) * l * 0.3, p[1] - l * 0.25, p[2] + Math.sin(b) * l + Math.sin(a) * l * 0.3], m = p.map((v, k) => (v + e[k]) / 2), w = l * 0.16, c = c0.clone().lerp(c1, t), N = [0, 1, 0];
          const i0 = B.v(p, N, c, t, 1), i1 = B.v([m[0] + Math.cos(a) * w, m[1] + 0.01, m[2] + Math.sin(a) * w], N, c, t, 1), i2 = B.v(e, N, c1, t, 1), i3 = B.v([m[0] - Math.cos(a) * w, m[1], m[2] - Math.sin(a) * w], N, c, t, 1); B.I.push(i0, i1, i2, i0, i2, i3); } }
    } } },
  clover: { per: 3, range: 25, sway: 0.3, make: (B, R, d) => { for (let i = 0; i < (d ? 8 : 4); i++) { const a = R() * 6.28, r = R() * 0.3; B.disc([Math.cos(a) * r, R.range(0.04, 0.1), Math.sin(a) * r], 0.06, 3, C('#4e8a2a').multiplyScalar(R.range(0.7, 1.2)), { star: 0.4, tilt: [R.range(-0.3, 0.3), R.range(-0.3, 0.3)], flex: 0.5 }); } } },
  weeds: { per: 1, range: 35, sway: 0.5, make: (B, R, d) => { for (let i = 0; i < (d ? 7 : 4); i++) B.blade([0, 0, 0], i * 0.9 + R(), R.range(0.25, 0.4), 0.12, 0.8, 0.5, 3, C('#2a4a18'), C('#6a8a30'), { profile: leaf, tint: 1 }); } },
  mushrooms: { per: 0.15, range: 25, sway: 0, colors: ['#c8402a', '#d8a060', '#b88a60', '#e8d8c0'], sss: 0.5, make: (B, R) => { for (let i = 0; i < 3; i++) { const a = R() * 6.28, r = R() * 0.2, h = R.range(0.07, 0.16), x = Math.cos(a) * r, z = Math.sin(a) * r; B.blob([x, h / 2, z], h * 0.18, C('#e8dcc0'), { sy: 3, flex: 0, seg: 4, rings: 2 }); B.blob([x, h, z], h * 0.55, C('#ffffff'), { sy: 0.55, flex: 0, tint: 1, seg: 7, rings: 3 }); } } },
  pebbles: { per: 0.8, range: 25, sway: 0, colors: ['#6a6258', '#7a7064', '#58524c'], sss: 0, rough: 0.9, make: (B, R) => { for (let i = 0; i < 4; i++) { const a = R() * 6.28, r = R() * 0.4, s = R.range(0.03, 0.08); B.blob([Math.cos(a) * r, s * 0.1, Math.sin(a) * r], s, C('#ffffff'), { sy: 0.5, flex: 0, tint: 1, seg: 6, rings: 3 }); } } },
  lilypads: { per: 0.8, range: 50, sway: 0, flat: true, make: (B, R, d) => { for (let i = 0; i < 3; i++) { const a = R() * 6.28, r = 0.2 + R() * 0.4; B.disc([Math.cos(a) * r, 0.01 + i * 0.004, Math.sin(a) * r], R.range(0.15, 0.3), d ? 10 : 6, C('#4a7a2a').multiplyScalar(R.range(0.8, 1.2)), { flex: 0 }); } B.disc([0.3, 0.05, 0], 0.09, 6, C('#f8c8d8'), { star: 0.5, cup: 0.6, flex: 0, tint: 0, inner: C('#f0c040') }); } },
  shrubs: { per: 0.15, range: 70, sway: 0.4, shadow: true, make: (B, R, d) => { for (let i = 0; i < (d ? 26 : 10); i++) { const a = R() * 6.28, e = R.range(0.2, 1.3); B.blade([Math.cos(a) * 0.1, 0.05, Math.sin(a) * 0.1], a, R.range(0.5, 0.8), d ? 0.3 : 0.45, Math.cos(e) * 0.9, 0.3, 3, C('#1e3a14'), C('#5a8a2c').multiplyScalar(R.range(0.8, 1.2)), { profile: leaf, tint: 1, up: 0.4 }); } } },
};
function tuft0(B, R, n) { for (let i = 0; i < n; i++) B.blade([R.range(-0.1, 0.1), 0, R.range(-0.1, 0.1)], R() * 6.28, 0.22, 0.04, 0.5, 0.4, 2, C('#2e4a14'), C('#6a9a34')); }
const ALIAS = { flower: 'flowers', wildflowers: 'flowers', meadow: 'flowers', reed: 'reeds', cattails: 'reeds', fern: 'ferns', tall: 'tallgrass', tall_grass: 'tallgrass', long_grass: 'tallgrass', dry: 'drygrass', grass_dry: 'drygrass', bush: 'shrubs', bushes: 'shrubs', shrub: 'shrubs', rocks: 'pebbles', stones: 'pebbles', mushroom: 'mushrooms', lilies: 'lilypads', lily: 'lilypads', leaves: 'weeds', plants: 'weeds', crops: 'wheat' };
export const SCATTER = Object.keys(KINDS);

const geos = new Map();

const WIND = `
float s2Gust(vec3 root){ float ph = dot(root.xz, s2Wind.xy) * .35 - s2Time * (1.2 + s2Wind.z * .6);
  return .55 + .45 * sin(ph) * sin(ph * .37 + 1.3) + .25 * sin(s2Time * 3.1 + root.x * 1.7 + root.z * 2.3); }
// world-space offset of a vertex hgt above its root
vec3 s2Bend(vec3 root, float hgt, float flex, float sway){
  float f = flex * flex * sway;
  vec2 off = s2Wind.xy * s2Gust(root) * (.1 + .2 * s2Wind.z) * f * (hgt + .1); float sink = 0., give = min(sway * 2., 1.);
  for (int i = 0; i < 4; i++) { vec4 b = s2Push[i]; if (b.w <= 0.) continue; vec2 o = root.xz - b.xz; float l = length(o);
    float k = (1. - smoothstep(b.w * .4, b.w * 1.5, l)) * step(abs(root.y - b.y), 1.5) * give;
    off += o / max(l, 1e-3) * k * flex * hgt * .9; sink += k * .5; }
  return vec3(off.x, -(dot(off, off) * .8 / (hgt + .2)) - min(sink, .8) * hgt * flex, off.y);
}`;

// The travelling field is a square this many ranges wide, pushed ahead of the camera.
const FIELD = 1.5, AHEAD = 0.25;

function coverMaterial(kind, K, d, mats, range, field) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: K.flat ? 0.4 : K.rough ?? 0.8, metalness: 0, side: THREE.DoubleSide });
  mat.name = 'gfx:scatter:' + kind; mat.userData.gfx = 'scatter';
  const sway = (d.sway ?? 1) * K.sway, sss = K.sss ?? 0.6, recolor = !K.colors && (d.color || d.tint || d.colors) ? 1 : 0;
  const uni = { ...mats.lightUniforms({ sss, sssC: new THREE.Color(1, 1, 0.55), kind: 'foliage', rim: 0.4, thin: 0.7 }), s2G: { value: new THREE.Vector4(range, sway, recolor, d.vary ?? 0.18) } };
  const head = 'uniform float s2Time; uniform vec4 s2Wind; uniform vec4 s2Push[4]; uniform vec4 s2G; varying float vFlex;' + WIND;
  let vpars = head, vbegin;
  if (field) {
    Object.assign(uni, field.uni);
    vpars += `
attribute vec4 aSeed; uniform sampler2D s2Field; uniform vec4 s2FB, s2FC; uniform vec3 s2Pal[${field.n}]; uniform vec2 s2FS;
vec4 s2F; vec3 s2Root; float s2Keep; mat2 s2Rot; float s2Size;
vec4 fieldAt(vec2 p){
  vec2 g = (p - s2FB.xy) * s2FB.zw; ivec2 sz = textureSize(s2Field, 0); vec2 t = clamp(g, 0., 1.) * vec2(sz - 1); ivec2 i = min(ivec2(t), sz - 2); vec2 f = t - vec2(i);
  vec4 a = texelFetch(s2Field, i, 0), b = texelFetch(s2Field, i + ivec2(1, 0), 0), c = texelFetch(s2Field, i + ivec2(0, 1), 0), e = texelFetch(s2Field, i + ivec2(1, 1), 0);
  vec4 r = mix(mix(a, b, f.x), mix(c, e, f.x), f.y);
  if (g.x < 0. || g.y < 0. || g.x > 1. || g.y > 1.) r.y = 0.;
  return r;
}
void place(){
  bool inner = aSeed.w < .5; float S = s2G.x * ${FIELD.toFixed(2)} * (inner ? .5 : 1.);
  vec2 p = s2FC.xy + mod(aSeed.xy * S - s2FC.xy + S * .5, S) - S * .5;
  s2F = fieldAt(p); s2Root = vec3(p.x, s2F.x + s2FC.z, p.y);
  float dc = distance(s2Root, cameraPosition) / s2G.x;
  vec2 edge = abs(p - s2FC.xy) / (S * .5);
  // thin out with distance; survivors widen to keep the cover
  float h = fract(aSeed.z * 7.13 + aSeed.w * 3.7);
  s2Keep = smoothstep(h * .8, h * .8 + .2, s2F.y) * (1. - smoothstep(.75, 1., dc)) * (1. - smoothstep(inner ? .6 : .85, 1., max(edge.x, edge.y)));
  float an = aSeed.z * 6.2832; s2Rot = mat2(cos(an), sin(an), -sin(an), cos(an));
  s2Size = mix(s2FS.x, s2FS.y, fract(aSeed.z * 13.7)) * s2Keep * (.75 + .25 * s2F.y);
}`;
    vbegin = `vFlex = uv.y;
    { float wide = 1. + smoothstep(.2, .9, distance(s2Root, cameraPosition) / s2G.x) * ${field.wide ? '.9' : '.2'};
      vec3 l = transformed * s2Size; l.xz = s2Rot * l.xz * wide * s2FC.w;
      transformed = s2Root + l + s2Bend(s2Root, max(l.y, 0.), uv.y, s2G.y); }`;
  } else {
    vbegin = `vFlex = uv.y;
    #ifdef USE_INSTANCING
    { vec3 root = (modelMatrix * instanceMatrix[3]).xyz; mat3 im = mat3(modelMatrix) * mat3(instanceMatrix);
      transformed *= 1. - smoothstep(s2G.x * .7, s2G.x, distance(root, cameraPosition));
      transformed += inverse(im) * s2Bend(root, max(transformed.y, 0.) * length(im[1]), uv.y, s2G.y); }
    #endif`;
  }
  const live = K.sway ? 1 : 0;
  install(mat, {
    lite: 1, sss: sss > 0 ? 1 : 0, vpars, vbegin,
    fpars: 'varying float vFlex; uniform vec4 s2G;',
    normal: 'normal = normalize(vNormal);',
    color: 'if (s2Env.z > 0.) diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.8, .85, .92), s2Env.z * (.25 + .5 * vFlex)); diffuseColor.rgb *= 1. - s2Env.y * .25;',
    emit: `s2Occ = mix(${live ? '.5' : '.75'}, 1., smoothstep(0., .8, vFlex)); s2Sss *= .4 + .6 * vFlex;`,
  }, uni);
  const prev = mat.onBeforeCompile, pkey = mat.customProgramCacheKey.bind(mat);
  const tinted = '(s2G.z > .5 ? tc * (.35 + dot(color.rgb, vec3(.3, .6, .1)) * 3.) : color.rgb * tc)';
  mat.onBeforeCompile = function (sh, r) {
    prev.call(this, sh, r);
    if (field) {
      sh.vertexShader = sh.vertexShader.replace('void main() {', 'void main() {\nplace();')
        .replace('#include <color_vertex>', `#include <color_vertex>
        { int ci = int(mod(floor(s2F.z * ${field.n}. + fract(aSeed.z * 5.3) * .7), ${field.n}.)); vec3 tc = s2Pal[ci] * (1. + (s2F.w - .5) * 2. * s2G.w + (fract(aSeed.w * 9.1) - .5) * s2G.w);
          ${K.colors ? '' : 'tc.r *= 1. + (fract(aSeed.z * 3.3) - .4) * s2G.w;'}
          vColor.rgb = mix(color.rgb, ${tinted}, uv.x); }`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nobjectNormal.xz = s2Rot * objectNormal.xz;');
    } else sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      #if defined( USE_INSTANCING_COLOR ) && defined( USE_COLOR )
      { vec3 tc = instanceColor.rgb; vColor.rgb = mix(color.rgb, ${tinted}, uv.x); }
      #endif`);
  };
  mat.customProgramCacheKey = () => pkey() + 'g';
  return mat;
}

function clumpGeo(kind, K, det) {
  const key = kind + det;
  if (!geos.has(key)) { const B = new Clump(); K.make(B, rng(hash(kind)), det); geos.set(key, B.build()); }
  return geos.get(key);
}

export function makeScatter(d, ctx) {
  const { mats, q, def } = ctx;
  const kind = KINDS[d.kind] ? d.kind : ALIAS[d.kind] || 'grass';
  const K = KINDS[kind].like ? { ...KINDS[KINDS[kind].like], ...KINDS[kind] } : KINDS[kind];
  const group = new THREE.Group(); group.name = 'scatter:' + kind;
  const custom = d.geometry || d.object, terrain = ctx.terrain, lvl = q.level ?? 3;
  let area = d.area || d.bounds, inside = null;
  if (d.radius && d.pos) area = [d.pos[0], d.pos[2] ?? d.pos[1], d.radius];
  if (area && !(Array.isArray(area) && typeof area[0] === 'number' && area.length !== 3)) { inside = mask(area, 0.3); area = extent(area); }
  else if (!area && (d.mask || d.where)) area = extent(d.mask || d.where);
  const [x0, z0, x1, z1] = boundsOf(area, terrain?.userData.bounds || def?.bounds), W = Math.max(x1 - x0, 0.1), D = Math.max(z1 - z0, 0.1), A = W * D;
  // `height` is the ground, as in R.terrain; `scale` sizes the plants
  const hf = d.ground ?? d.heightAt ?? d.height ?? d.y ?? terrain?.userData.heightAt ?? def?.terrain ?? def?.floor ?? 0;
  let ground = typeof hf === 'function' ? hf : () => hf;
  const tall = d.scale ?? d.size ?? 1, [s0, s1] = Array.isArray(tall) ? tall : [tall * 0.7, tall * 1.3];
  const avoid = d.avoid ? mask(d.avoid, 0.4) : null, where = d.mask || d.where ? mask(d.mask || d.where, 0.8) : null;
  const water = d.water ?? (typeof def?.water === 'number' ? def.water : typeof def?.env?.water === 'number' ? def.env.water : null);
  if (K.flat && water !== null && d.height === undefined && d.y === undefined) { const bed = ground; ground = (x, z) => (bed(x, z) < water - 0.1 ? water : NaN); }
  const on = d.on ? [].concat(d.on) : null;
  const solids = d.avoidSolids !== false && !d.points && def?.solids ? def.solids.filter(s => s && !s.hidden && !s.off && s.tag !== 'ceiling') : [];
  const solidHit = solids.length ? solidTest(solids) : null;
  const maxSlope = d.slope ?? 35, grassy = /grass|lawn/.test(kind), clumpK = d.clump ?? (grassy ? 0.25 : 0.7);
  const R = rng(d.seed ?? hash(kind + x0 + ',' + z0)), seed = (R() * 100) | 0;
  const green = /grass|flowers|daisies|clover|ferns|lawn/.test(kind) && !where;
  const layers = terrain?.userData.layers, pick = layers && layers.map(l => (on ? on.includes(l) : /grass|moss|forest|foliage/.test(l)) ? 1 : 0);
  const useLayers = layers && (on || (green && pick.some(Boolean)));

  // how welcome this plant is at a spot, 0..1
  const suit = (x, z, y) => {
    if (y === null || y === undefined || !Number.isFinite(y)) return 0;
    let w = inside ? inside(x, z) : 1; if (w <= 0) return 0;
    if (water !== null && !K.flat && d.underwater !== true && (kind === 'reeds' ? y < water - 0.5 : y < water + 0.03)) return 0;
    if (where) w *= where(x, z, y); if (avoid) w *= 1 - avoid(x, z, y); if (w <= 0) return 0;
    if (useLayers) { const tw = terrain.userData.weightsAt(x, z); let s = 0; for (let k = 0; k < pick.length; k++) s += tw[k] * pick[k]; w *= Math.min(1, Math.max(0, (s - 0.3) * 2.5)); if (w <= 0) return 0; }
    else if (!terrain && green && def?.surfaceAt && !d.area && def.surfaceAt(x, z) !== 'grass') return 0;
    if (typeof hf === 'function' && maxSlope < 90 && !K.flat) { const e = 0.4; if (Math.atan(Math.hypot(ground(x + e, z) - y, ground(x, z + e) - y) / e) * 57.3 > maxSlope) return 0; }
    if (solidHit && solidHit(x, y, z)) return 0;
    if (clumpK) w *= 1 - clumpK + clumpK * Math.min(1, Math.max(0, (fbm(x / 7, z / 7, 2, seed) - 0.38) * 4));
    return w;
  };

  const range = (d.range || K.range) * ([0.5, 0.65, 0.85, 1, 1.25][lvl] ?? 1);
  const palette = [].concat(d.colors || d.color || d.tint || K.colors || '#ffffff').map(c => toColor(c));
  const vary = d.vary ?? 0.18, owned = [];
  const det = lvl >= 2 ? 1 : 0, geo0 = custom ? null : clumpGeo(kind, K, det);
  const per = K.per * (d.density ?? 1) * (custom ? 0.2 : 1);
  const triBudget = ([12e3, 50e3, 90e3, 150e3, 240e3][lvl] ?? 1e5) * (grassy ? 1 : 0.45);
  const cap = Math.max(16, Math.floor(custom ? 2000 * q.grass + 100 : Math.min(d.max || Infinity, triBudget / (geo0.index.count / 3))));

  // ---- wide meadows: a fixed set of clumps that travels with the camera over a baked map
  if (!custom && !d.points && !d.count && d.field !== false && (d.field || (A * per * q.grass > cap && Math.max(W, D) > range * 1.2))) {
    const n = Math.min(lvl > 1 ? 256 : 160, Math.max(16, Math.ceil(Math.max(W, D) / 0.5))), fw = Math.max(4, Math.round(n * W / Math.max(W, D))), fh = Math.max(4, Math.round(n * D / Math.max(W, D)));
    const data = new Float32Array(fw * fh * 4);
    for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) {
      const x = x0 + i / (fw - 1) * W, z = z0 + j / (fh - 1) * D, y = ground(x, z), k = (j * fw + i) * 4;
      data[k] = Number.isFinite(y) ? y : 0; data[k + 1] = suit(x, z, y);
      data[k + 2] = Math.min(0.999, Math.max(0, (fbm(x / 9, z / 9, 2, 4) - 0.3) * 2.5)); data[k + 3] = fbm(x / 15, z / 15, 2, 8);
    }
    const tex = new THREE.DataTexture(data, fw, fh, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
    // half the clumps fill the inner quarter-area window, so density near the camera is 2.5x the plain average
    const want = per * (FIELD * range) ** 2 / 2.5, count = Math.max(16, Math.min(cap, Math.ceil(want * Math.min(1, 0.4 + q.grass * 0.6))));
    const g = new THREE.InstancedBufferGeometry(); g.index = geo0.index; for (const k in geo0.attributes) g.setAttribute(k, geo0.attributes[k]);
    const seeds = new Float32Array(count * 4); for (let i = 0; i < seeds.length; i++) seeds[i] = R();
    g.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4)); g.instanceCount = count;
    const C4 = new THREE.Vector4(0, 0, d.offset || 0, grassy ? Math.min(1.5, Math.max(1, Math.sqrt(want / count))) : 1);
    const mat = coverMaterial(kind, K, d, mats, range, { n: palette.length, wide: grassy, uni: { s2Field: { value: tex }, s2FB: { value: new THREE.Vector4(x0, z0, 1 / W, 1 / D) }, s2FC: { value: C4 }, s2Pal: { value: palette }, s2FS: { value: new THREE.Vector2(s0, s1) } } });
    const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false; mesh.receiveShadow = true; mesh.userData.gfx = 'scatter'; mesh.matrixAutoUpdate = false;
    group.add(mesh);
    const fw3 = new THREE.Vector3();
    mesh.onBeforeRender = (r, s, cam) => { if (ctx.camera && cam !== ctx.camera) return; cam.getWorldDirection(fw3); C4.x = cam.position.x + fw3.x * range * AHEAD; C4.y = cam.position.z + fw3.z * range * AHEAD; };
    Object.assign(group.userData, { gfx: 'scatter', count, kind, cull() {},
      dispose() { g.dispose(); mat.dispose(); tex.dispose(); } });
    return group;
  }

  // ---- fixed placement
  const pts = []; let wide = 1;
  if (d.points) for (const p of d.points) pts.push(p.length === 2 ? [p[0], ground(p[0], p[1]), p[1]] : p);
  else {
    const want = d.count ? d.count * Math.min(1, q.grass + 0.2) : A * per * q.grass, limit = d.count && !d.max ? Math.max(cap, Math.min(d.count, cap * 2)) : cap;
    const tries = Math.ceil(Math.min(d.count ? Math.max(want * 6, 200) : want, d.count ? 40000 : limit * 2.5, 60000));
    for (let i = 0; i < tries; i++) { const x = x0 + R() * W, z = z0 + R() * D, r = R(), y = ground(x, z); if (suit(x, z, y) > r) { pts.push([x, y, z]); if (d.count && pts.length >= Math.min(want, limit)) break; } }
    const had = pts.length * (want / Math.max(tries, 1));
    if (pts.length > limit) pts.length = limit;
    if (!d.count && !custom && pts.length) wide = Math.min(1.8, (had / q.grass / pts.length) ** 0.3);
  }
  const geo = d.geometry || geo0; let mat = d.material;
  if (!custom) { mat = coverMaterial(kind, K, d, mats, range); owned.push(mat); }
  const parts = [];
  if (d.object) { d.object.updateMatrixWorld(true); const inv = d.object.matrixWorld.clone().invert(); d.object.traverseVisible(n => { if (n.isMesh) parts.push({ geo: n.geometry, mat: n.material, m: inv.clone().multiply(n.matrixWorld) }); }); }
  else parts.push({ geo, mat: mat || mats.material('foliage'), m: null });

  // chunks, so what is behind the camera or far away costs nothing
  let bx0 = Infinity, bz0 = Infinity, bx1 = -Infinity, bz1 = -Infinity;
  for (const p of pts) { bx0 = Math.min(bx0, p[0]); bx1 = Math.max(bx1, p[0]); bz0 = Math.min(bz0, p[2]); bz1 = Math.max(bz1, p[2]); }
  const n = pts.length < 300 ? 1 : Math.max(1, Math.min(lvl >= 2 ? 6 : 4, Math.round(Math.max(bx1 - bx0, bz1 - bz0) / Math.max(10, range / 2))));
  const cells = new Map();
  for (const p of pts) { const k = Math.min(n - 1, Math.floor((p[0] - bx0) / (bx1 - bx0 + 1e-6) * n)) + n * Math.min(n - 1, Math.floor((p[2] - bz0) / (bz1 - bz0 + 1e-6) * n)); (cells.get(k) || cells.set(k, []).get(k)).push(p); }
  const M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
  const chunks = [];
  for (const list of cells.values()) {
    const inst = list.map(p => {
      const s = p[3] ?? R.range(s0, s1);
      Q.setFromAxisAngle(Y, p[4] ?? R() * 6.283); S.set(s * wide, s * (1 + (wide - 1) * 0.3), s * wide);
      const m = new THREE.Matrix4().compose(P.set(p[0], p[1] + (d.offset || 0), p[2]), Q, S);
      if (custom) return { m };
      const i = palette.length > 1 ? Math.floor(Math.min(0.999, Math.max(0, (fbm(p[0] / 9, p[2] / 9, 2, 4) - 0.3) * 2.5)) * palette.length + R() * 0.7) % palette.length : 0;
      const c = palette[i].clone().multiplyScalar(1 + (R() - 0.5) * vary + (fbm(p[0] / 15, p[2] / 15, 2, 8) - 0.5) * vary * 2);
      if (!K.colors) c.r *= 1 + (R() - 0.4) * vary;
      return { m, c };
    });
    for (const part of parts) {
      const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
      inst.forEach((e, i) => { im.setMatrixAt(i, part.m ? M2.multiplyMatrices(e.m, part.m) : e.m); if (e.c) im.setColorAt(i, e.c); });
      im.receiveShadow = true; im.castShadow = !!(d.shadow ?? ((K.shadow || custom) && lvl >= 3));
      im.computeBoundingSphere(); if (!custom) im.userData.gfx = 'scatter';
      group.add(im); chunks.push(im);
    }
  }
  const cw = new THREE.Vector3();
  Object.assign(group.userData, {
    gfx: 'scatter', count: pts.length, kind,
    cull(cam) { if (custom && !d.range) return; for (const c of chunks) { const s = c.boundingSphere; cw.copy(s.center).applyMatrix4(c.matrixWorld); c.visible = cw.distanceTo(cam.position) - s.radius < range; } },
    dispose() { for (const c of chunks) c.dispose(); for (const m of owned) m.dispose(); },
  });
  return group;
}

function solidTest(defs) {
  const cells = new Map(), put = (x0, z0, x1, z1, f) => { if ((x1 - x0) * (z1 - z0) > 4e4) return; for (let i = Math.floor(x0 / 8); i <= Math.floor(x1 / 8); i++) for (let j = Math.floor(z0 / 8); j <= Math.floor(z1 / 8); j++) { const k = i + ',' + j; (cells.get(k) || cells.set(k, []).get(k)).push(f); } };
  for (const s of defs) {
    if (s.cyl) { const [x, y, z, r, h] = s.cyl; put(x - r, z - r, x + r, z + r, (a, b, c) => b > y - 1 && b < y + h && Math.hypot(a - x, c - z) < r); continue; }
    let cx, cz, hx, hz, y0, y1;
    if (s.box) { [cx, , cz] = s.box; hx = s.box[3] / 2; hz = s.box[5] / 2; y0 = s.box[1] - s.box[4] / 2; y1 = s.box[1] + s.box[4] / 2; }
    else if (s.min) { cx = (s.min[0] + s.max[0]) / 2; cz = (s.min[2] + s.max[2]) / 2; hx = (s.max[0] - s.min[0]) / 2; hz = (s.max[2] - s.min[2]) / 2; y0 = s.min[1]; y1 = s.max[1]; }
    else if (s.ramp) { [cx, y0, cz] = s.ramp; hx = s.ramp[3] / 2; hz = s.ramp[5] / 2; y1 = y0 + s.ramp[4]; }
    else continue;
    const c = Math.cos(s.yaw || 0), n = Math.sin(s.yaw || 0), r = Math.hypot(hx, hz);
    put(cx - r, cz - r, cx + r, cz + r, (a, b, e) => b > y0 - 1 && b < y1 - 0.05 && Math.abs((a - cx) * c - (e - cz) * n) < hx && Math.abs((a - cx) * n + (e - cz) * c) < hz);
  }
  return (x, y, z) => { const l = cells.get(Math.floor(x / 8) + ',' + Math.floor(z / 8)); return !!l && l.some(f => f(x, y, z)); };
}
