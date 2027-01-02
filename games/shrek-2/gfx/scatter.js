// Instanced ground cover that bends in the wind and parts around bodies.
import * as THREE from '../vendor/three.module.min.js';
import { install } from './surface.js';
import { toColor } from './shared.js';
import { mask, boundsOf } from './shapes.js';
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
  grass: { per: 5, range: 38, sway: 1, make: (B, R, d) => tuft(B, R, d ? 9 : 5, { segs: d ? 3 : 2, w: d ? 0.04 : 0.07 }) },
  lawn: { per: 7, range: 28, sway: 0.5, make: (B, R, d) => tuft(B, R, d ? 10 : 5, { h: 0.14, w: d ? 0.03 : 0.05, segs: 2, c0: '#2c5216', c1: '#78a83a' }) },
  tallgrass: { per: 3, range: 45, sway: 1.3, make: (B, R, d) => tuft(B, R, d ? 10 : 5, { h: 0.8, w: d ? 0.045 : 0.08, segs: d ? 4 : 2, spread: 0.3, c1: '#a8b050' }) },
  drygrass: { per: 4, range: 38, sway: 1, make: (B, R, d) => tuft(B, R, d ? 9 : 5, { h: 0.4, segs: d ? 3 : 2, w: d ? 0.035 : 0.06, c0: '#6a5a2a', c1: '#d0b870' }) },
  wheat: { per: 4, range: 45, sway: 1.2, make: (B, R, d) => { for (let i = 0; i < (d ? 7 : 4); i++) { const a = R() * 6.28, r = R() * 0.25, p = B.blade([Math.cos(a) * r, 0, Math.sin(a) * r], a, R.range(0.8, 1.05), 0.02, 0.1, 0.1, 2, C('#7a6a30'), C('#d8b860'), { tint: 1, profile: t => 1 - t * 0.3 }); B.blob(p[2], 0.022, C('#e0c070'), { sy: 3.5, tint: 1, seg: 4, rings: 2 }); } } },
  flowers: { per: 1.6, range: 40, sway: 1, colors: ['#f6d23a', '#ffffff', '#f08ab0', '#b48ae8', '#f6a03a'], make: (B, R, d) => {
    tuft0(B, R, d ? 4 : 2);
    for (let i = 0; i < (d ? 4 : 3); i++) { const a = R() * 6.28, r = R() * 0.22, p = B.blade([Math.cos(a) * r, 0, Math.sin(a) * r], a, R.range(0.25, 0.45), 0.014, 0.15, 0.05, 2, C('#2e4a14'), C('#5a8a2a'), { profile: () => 1 });
      B.disc(p[2], R.range(0.04, 0.065), d ? 6 : 5, C('#ffffff'), { tilt: [Math.cos(a) * 0.4, Math.sin(a) * 0.4], star: d ? 0.45 : 0, cup: 0.25, inner: C('#e8a020') }); } } },
  daisies: { per: 2, range: 35, sway: 0.8, colors: ['#ffffff', '#fff6e0'], like: 'flowers' },
  tulips: { per: 3, range: 40, sway: 0.6, colors: ['#e83a4a', '#f6c030', '#f080b0', '#ffffff'], make: (B, R, d) => { for (let i = 0; i < 3; i++) { const a = i * 2.1 + R(), o = [Math.cos(a) * 0.12, 0, Math.sin(a) * 0.12], p = B.blade(o, a, 0.4, 0.016, 0.05, 0, 1, C('#3a6a20'), C('#5a8a2a'), { profile: () => 1 }); B.blade(o, a + 1, 0.28, 0.07, 0.4, 0.3, 3, C('#2e5a1a'), C('#6a9a3a'), { profile: leaf, flex: 0.5 }); B.blob(p[1], 0.045, C('#ffffff'), { sy: 1.3, tint: 1 }); } } },
  reeds: { per: 1.5, range: 55, sway: 1.2, make: (B, R, d) => {
    tuft(B, R, d ? 12 : 6, { spread: 0.3, h: 1.4, w: d ? 0.04 : 0.07, lean: 0.15, droop: 0.2, segs: d ? 4 : 2, c0: '#3a4a1c', c1: '#9aa050' });
    for (let i = 0; i < 3; i++) { const a = R() * 6.28, p = B.blade([Math.cos(a) * 0.15, 0, Math.sin(a) * 0.15], a, R.range(1.4, 1.8), 0.018, 0.08, 0.02, 2, C('#4a5a24'), C('#8a8a48'), { profile: () => 1 }); B.blob([p[2][0], p[2][1] - 0.12, p[2][2]], 0.035, C('#5a3a20'), { sy: 3.6 }); } } },
  ferns: { per: 0.7, range: 40, sway: 0.6, shadow: true, make: (B, R, d) => {
    const n = d ? 8 : 5;
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.28 + R() * 0.5, L = R.range(0.6, 0.95), segs = d ? 7 : 4, c0 = C('#24401a'), c1 = C('#6a9a34');
      const pts = B.blade([0, 0, 0], a, L, 0.02, 0.7, 0.75, segs, c0, c1, { profile: t => 1 - t * 0.8 });
      for (let s = 1; s < segs; s++) { const t = s / segs, l = 0.24 * Math.sin(Math.PI * (t * 0.85 + 0.12)) * L / 0.8;
        for (const sd of [-1, 1]) { const b = a + sd * 1.2, p = pts[s], e = [p[0] + Math.cos(b) * l + Math.cos(a) * l * 0.3, p[1] - l * 0.25, p[2] + Math.sin(b) * l + Math.sin(a) * l * 0.3], m = p.map((v, k) => (v + e[k]) / 2), w = l * 0.22, c = c0.clone().lerp(c1, t), N = [0, 1, 0];
          const i0 = B.v(p, N, c, t, 1), i1 = B.v([m[0] + Math.cos(a) * w, m[1] + 0.01, m[2] + Math.sin(a) * w], N, c, t, 1), i2 = B.v(e, N, c1, t, 1), i3 = B.v([m[0] - Math.cos(a) * w, m[1], m[2] - Math.sin(a) * w], N, c, t, 1); B.I.push(i0, i1, i2, i0, i2, i3); } }
    } } },
  clover: { per: 3, range: 25, sway: 0.3, make: (B, R, d) => { for (let i = 0; i < (d ? 8 : 4); i++) { const a = R() * 6.28, r = R() * 0.3; B.disc([Math.cos(a) * r, R.range(0.04, 0.1), Math.sin(a) * r], 0.06, 3, C('#4e8a2a').multiplyScalar(R.range(0.7, 1.2)), { star: 0.4, tilt: [R.range(-0.3, 0.3), R.range(-0.3, 0.3)], flex: 0.5 }); } } },
  weeds: { per: 1, range: 35, sway: 0.5, make: (B, R, d) => { for (let i = 0; i < (d ? 7 : 4); i++) B.blade([0, 0, 0], i * 0.9 + R(), R.range(0.25, 0.4), 0.12, 0.8, 0.5, 3, C('#2a4a18'), C('#6a8a30'), { profile: leaf, tint: 1 }); } },
  mushrooms: { per: 0.25, range: 30, sway: 0, colors: ['#c8402a', '#d8a060', '#b88a60', '#e8d8c0'], sss: 0.5, make: (B, R) => { for (let i = 0; i < 4; i++) { const a = R() * 6.28, r = R() * 0.2, h = R.range(0.06, 0.16), x = Math.cos(a) * r, z = Math.sin(a) * r; B.blob([x, h / 2, z], h * 0.18, C('#e8dcc0'), { sy: 3, flex: 0 }); B.blob([x, h, z], h * 0.55, C('#ffffff'), { sy: 0.55, flex: 0, tint: 1, seg: 7 }); } } },
  pebbles: { per: 1.5, range: 30, sway: 0, colors: ['#8a8478', '#a09888', '#6e6a64'], sss: 0, make: (B, R) => { for (let i = 0; i < 5; i++) { const a = R() * 6.28, r = R() * 0.4, s = R.range(0.03, 0.09); B.blob([Math.cos(a) * r, s * 0.2, Math.sin(a) * r], s, C('#ffffff'), { sy: 0.6, flex: 0, tint: 1 }); } } },
  lilypads: { per: 0.8, range: 50, sway: 0, flat: true, make: (B, R, d) => { for (let i = 0; i < 3; i++) { const a = R() * 6.28, r = 0.2 + R() * 0.4; B.disc([Math.cos(a) * r, 0.01 + i * 0.004, Math.sin(a) * r], R.range(0.15, 0.3), d ? 10 : 6, C('#4a7a2a').multiplyScalar(R.range(0.8, 1.2)), { flex: 0 }); } B.disc([0.3, 0.05, 0], 0.09, 6, C('#f8c8d8'), { star: 0.5, cup: 0.6, flex: 0, tint: 0, inner: C('#f0c040') }); } },
  shrubs: { per: 0.15, range: 70, sway: 0.4, shadow: true, make: (B, R, d) => { for (let i = 0; i < (d ? 26 : 10); i++) { const a = R() * 6.28, e = R.range(0.2, 1.3); B.blade([Math.cos(a) * 0.1, 0.05, Math.sin(a) * 0.1], a, R.range(0.5, 0.8), d ? 0.3 : 0.45, Math.cos(e) * 0.9, 0.3, 3, C('#1e3a14'), C('#5a8a2c').multiplyScalar(R.range(0.8, 1.2)), { profile: leaf, tint: 1, up: 0.4 }); } } },
};
function tuft0(B, R, n) { for (let i = 0; i < n; i++) B.blade([R.range(-0.1, 0.1), 0, R.range(-0.1, 0.1)], R() * 6.28, 0.22, 0.04, 0.5, 0.4, 2, C('#2e4a14'), C('#6a9a34')); }
const ALIAS = { flower: 'flowers', wildflowers: 'flowers', meadow: 'flowers', reed: 'reeds', cattails: 'reeds', fern: 'ferns', tall: 'tallgrass', tall_grass: 'tallgrass', long_grass: 'tallgrass', dry: 'drygrass', grass_dry: 'drygrass', bush: 'shrubs', bushes: 'shrubs', shrub: 'shrubs', rocks: 'pebbles', stones: 'pebbles', mushroom: 'mushrooms', lilies: 'lilypads', lily: 'lilypads', leaves: 'weeds', plants: 'weeds', crops: 'wheat' };
export const SCATTER = Object.keys(KINDS);

const geos = new Map();

export function makeScatter(d, ctx) {
  const { mats, q, def } = ctx;
  const kind = KINDS[d.kind] ? d.kind : ALIAS[d.kind] || 'grass';
  const K = KINDS[kind].like ? { ...KINDS[KINDS[kind].like], ...KINDS[kind] } : KINDS[kind];
  const group = new THREE.Group(); group.name = 'scatter:' + kind;
  const custom = d.geometry || d.object;
  const terrain = ctx.terrain;
  let area = d.area || d.bounds;
  let inside = null;
  if (area && !(Array.isArray(area) && typeof area[0] === 'number' && area.length !== 3)) {
    inside = mask(area, 0.3);
    area = area.rect || (area.circle ? area.circle : Array.isArray(area) ? area : null);
    if (!area && d.area?.ellipse) { const [x, z, a, b] = d.area.ellipse; area = [x - a, z - b, x + a, z + b]; }
    const pts = d.area?.poly || d.area?.polygon || d.area?.path;
    if (!area && pts) { const w = (d.area.width || 2), P = pts.map(p => (p.length > 2 ? [p[0], p[2]] : p)); area = [Math.min(...P.map(p => p[0])) - w, Math.min(...P.map(p => p[1])) - w, Math.max(...P.map(p => p[0])) + w, Math.max(...P.map(p => p[1])) + w]; }
  }
  if (d.radius && d.pos) { area = [d.pos[0], d.pos[2] ?? d.pos[1], d.radius]; inside = mask(area, 0.3); }
  const [x0, z0, x1, z1] = boundsOf(area, terrain?.userData.bounds || def?.bounds);
  // `height` is the ground, as in R.terrain; `scale` sizes the plants
  const hf = d.ground ?? d.heightAt ?? d.height ?? d.y ?? terrain?.userData.heightAt ?? def?.terrain ?? def?.floor ?? 0;
  const ground = typeof hf === 'function' ? hf : () => hf;
  const tall = d.scale ?? d.size ?? 1;
  const [s0, s1] = Array.isArray(tall) ? tall : [tall * 0.7, tall * 1.3];

  const avoid = d.avoid ? mask(d.avoid, 0.4) : null, where = d.mask || d.where ? mask(d.mask || d.where, 0.8) : null;
  const water = d.water ?? (typeof def?.water === 'number' ? def.water : null);
  const on = d.on ? [].concat(d.on) : null;
  const solids = d.avoidSolids !== false && !d.points && def?.solids ? def.solids.filter(s => !s.hidden && s.tag !== 'ceiling') : [];
  const solidHit = solids.length ? solidTest(solids) : null;
  const maxSlope = d.slope ?? 35, clumpK = d.clump ?? (kind === 'grass' || kind === 'lawn' ? 0.3 : 0.7);
  const R = rng(d.seed ?? hash(kind + x0 + ',' + z0));

  // ---- placement
  const pts = []; let wide = 1;
  if (d.points) for (const p of d.points) pts.push(p.length === 2 ? [p[0], ground(p[0], p[1]), p[1]] : p);
  else {
    const A = (x1 - x0) * (z1 - z0), budget = [600, 2500, 5000, 8000, 12000][q.level] ?? 10000;
    const cap = Math.min(d.max || budget, budget * 1.5) * (custom ? 0.5 : 1);
    const want = d.count ? d.count * Math.min(1, q.grass + 0.2) : A * K.per * (d.density ?? 1) * q.grass * (custom ? 0.2 : 1);
    const tries = Math.ceil(Math.min(want, cap * 3));
    const seed = (R() * 100) | 0;
    for (let i = 0; i < tries; i++) {
      const x = x0 + R() * (x1 - x0), z = z0 + R() * (z1 - z0), r = R();
      let w = 1;
      if (inside) w *= inside(x, z); if (w <= r * 0.999) continue;
      if (clumpK) { const n = fbm(x / 7, z / 7, 2, seed); w *= 1 - clumpK + clumpK * Math.min(1, Math.max(0, (n - 0.38) * 4)); }
      const y = ground(x, z); if (y === null || !Number.isFinite(y)) continue;
      if (where) w *= where(x, z, y); if (avoid) w *= 1 - avoid(x, z, y); if (w <= r) continue;
      if (water !== null && !K.flat && d.underwater !== true) { if (kind === 'reeds' ? y < water - 0.5 : y < water + 0.03) continue; }
      if (on && terrain) { const tw = terrain.userData.weightsAt(x, z), L = terrain.userData.layers; let s = 0; L.forEach((l, k) => { if (on.includes(l)) s += tw[k]; }); if (s < 0.5) continue; }
      else if (!on && !where && !d.mask && terrain && /grass|flowers|daisies|clover|ferns|lawn/.test(kind) && !/grass|moss|forest|foliage/.test(terrain.userData.layerAt(x, z))) continue;
      else if (!on && !where && !terrain && def?.surfaceAt && !area && /grass|flowers/.test(kind) && def.surfaceAt(x, z) !== 'grass') continue;
      if (typeof hf === 'function' && maxSlope < 90) { const e = 0.4, sl = Math.atan(Math.hypot(ground(x + e, z) - y, ground(x, z + e) - y) / e) * 57.3; if (sl > maxSlope) continue; }
      if (solidHit && solidHit(x, y, z)) continue;
      pts.push([x, y, z]);
    }
    if (pts.length > cap) pts.length = Math.floor(cap);
    // thin fields get broader clumps so the ground stays covered
    if (!d.count && !custom) wide = Math.min(2, Math.sqrt((A * K.per * (d.density ?? 1)) / Math.max(1, tries)) ** 0.6);
  }

  // ---- look
  let geo = d.geometry, mat = d.material;
  const range = (d.range || K.range) * [0.5, 0.7, 0.85, 1, 1.3][q.level ?? 3];
  const palette = (d.colors || (d.color || d.tint ? [d.color || d.tint] : K.colors) || ['#ffffff']).map(c => toColor(c));
  const vary = d.vary ?? 0.18;
  const owned = [];
  if (!custom) {
    const det = q.level >= 2 ? 1 : 0, key = kind + det;
    if (!geos.has(key)) { const B = new Clump(); K.make(B, rng(hash(kind)), det); geos.set(key, B.build()); }
    geo = geos.get(key);
    mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: K.flat ? 0.4 : 0.75, metalness: 0, side: THREE.DoubleSide });
    mat.name = 'gfx:scatter:' + kind; mat.userData.gfx = 'scatter'; owned.push(mat);
    const sway = (d.sway ?? 1) * K.sway, sss = K.sss ?? 0.7;
    // a chosen colour replaces the green of tinted parts
    const recolor = !K.colors && (d.color || d.tint || d.colors) ? 1 : 0;
    install(mat, {
      lite: 1, sss: sss > 0 ? 1 : 0,
      vpars: `uniform float s2Time; uniform vec4 s2Wind; uniform vec4 s2Push[4]; uniform vec4 s2G; varying float vFlex;`,
      vbegin: `vFlex = uv.y;
      #ifdef USE_INSTANCING
      { vec3 root = (modelMatrix * instanceMatrix[3]).xyz; mat3 im = mat3(modelMatrix) * mat3(instanceMatrix);
        float dc = distance(root, cameraPosition); float keep = 1. - smoothstep(s2G.x * .7, s2G.x, dc);
        transformed *= keep;
        float hgt = max(transformed.y, 0.) * length(im[1]), f = uv.y * uv.y * s2G.y;
        vec2 wdir = s2Wind.xy; float ws = s2Wind.z;
        float ph = dot(root.xz, wdir) * .35 - s2Time * (1.2 + ws * .6);
        float gust = .55 + .45 * sin(ph) * sin(ph * .37 + 1.3) + .25 * sin(s2Time * 3.1 + root.x * 1.7 + root.z * 2.3);
        vec2 off = wdir * gust * (.12 + .22 * ws) * f * (hgt + .1);
        float sink = 0.;
        for (int i = 0; i < 4; i++) { vec4 b = s2Push[i]; if (b.w <= 0.) continue; vec2 o = root.xz - b.xz; float l = length(o); float k = (1. - smoothstep(b.w * .4, b.w * 1.5, l)) * step(abs(root.y - b.y), 1.5);
          off += o / max(l, 1e-3) * k * uv.y * hgt * .9 * min(s2G.y * 2., 1.); sink += k * .5 * min(s2G.y * 2., 1.); }
        vec3 dw = vec3(off.x, -(dot(off, off) * .8 / (hgt + .2)) - sink * hgt * uv.y, off.y);
        transformed += inverse(im) * dw; }
      #endif`,
      fpars: 'varying float vFlex; uniform vec4 s2G;',
      normal: 'normal = normalize(vNormal);',
      emit: `s2Occ = mix(${K.sway ? '.45' : '.8'}, 1., smoothstep(0., .8, vFlex + ${K.sway ? '0.' : '.3'})); s2Sss *= .4 + .6 * vFlex;`,
    }, { ...mats.lightUniforms({ sss, sssC: new THREE.Color(1, 1, 0.55), kind: 'foliage', rim: 0.6, thin: 0.8 }), s2G: { value: new THREE.Vector4(range, sway, recolor, 0) } });
    // instance colour only touches the parts meant to take it
    const prev = mat.onBeforeCompile, pkey = mat.customProgramCacheKey();
    mat.onBeforeCompile = function (sh, r) {
      prev.call(this, sh, r);
      sh.vertexShader = sh.vertexShader.replace('#include <color_vertex>', `#include <color_vertex>
      #if defined( USE_INSTANCING_COLOR ) && defined( USE_COLOR )
      vColor.rgb = mix(color.rgb, s2G.z > .5 ? instanceColor.rgb * (.35 + dot(color.rgb, vec3(.3, .6, .1)) * 3.) : color.rgb * instanceColor.rgb, uv.x);
      #endif`);
    };
    mat.customProgramCacheKey = () => pkey + 'g';
  }

  // ---- chunks, so what is behind the camera or far away costs nothing
  const parts = [];
  if (d.object) { d.object.updateMatrixWorld(true); const inv = d.object.matrixWorld.clone().invert(); d.object.traverse(n => { if (n.isMesh) parts.push({ geo: n.geometry, mat: n.material, m: inv.clone().multiply(n.matrixWorld) }); }); }
  else parts.push({ geo, mat, m: null });
  const cell = Math.max(12, range / 2.5), cells = new Map();
  for (const p of pts) { const k = Math.floor(p[0] / cell) + ',' + Math.floor(p[2] / cell); (cells.get(k) || cells.set(k, []).get(k)).push(p); }
  // merge into fewer draw calls when there are many sparse chunks
  let groups = [...cells.values()];
  const maxChunks = q.level >= 2 ? 48 : 16;
  if (groups.length > maxChunks || pts.length < 400) {
    const n = pts.length < 400 ? 1 : Math.floor(Math.sqrt(maxChunks)), big = new Map();
    for (const p of pts) { const k = Math.min(n - 1, Math.floor((p[0] - x0) / (x1 - x0 + 1e-6) * n)) + Math.min(n - 1, Math.floor((p[2] - z0) / (z1 - z0 + 1e-6) * n)) * n; (big.get(k) || big.set(k, []).get(k)).push(p); }
    groups = [...big.values()];
  }
  const M = new THREE.Matrix4(), M2 = new THREE.Matrix4(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
  const chunks = [];
  for (const list of groups) for (const part of parts) {
    const im = new THREE.InstancedMesh(part.geo, part.mat, list.length);
    list.forEach((p, i) => {
      const s = p[3] ?? R.range(s0, s1);
      Q.setFromAxisAngle(Y, p[4] ?? R() * 6.283); S.set(s * wide, s * (wide > 1 ? 1 + (wide - 1) * 0.3 : 1), s * wide); M.compose(P.set(p[0], p[1] + (d.offset || 0), p[2]), Q, S);
      im.setMatrixAt(i, part.m ? M2.multiplyMatrices(M, part.m) : M);
      if (!custom) {
        // flowers of one colour grow together
        const pickI = palette.length > 1 ? Math.floor(((fbm(p[0] / 9, p[2] / 9, 2, 4) - 0.3) * 2.5 + R() * 0.35) * palette.length) : 0;
        col.copy(palette[((pickI % palette.length) + palette.length) % palette.length]).multiplyScalar(1 + (R() - 0.5) * 2 * vary + (fbm(p[0] / 15, p[2] / 15, 2, 8) - 0.5) * vary * 2);
        if (!K.colors) { col.r *= 1 + (R() - 0.3) * vary; }
        im.setColorAt(i, col);
      }
    });
    im.receiveShadow = true; im.castShadow = !!(d.shadow ?? ((K.shadow || custom) && q.level >= 3));
    im.computeBoundingSphere(); im.userData.gfx = 'scatter';
    group.add(im); chunks.push(im);
  }
  const cw = new THREE.Vector3();
  Object.assign(group.userData, {
    gfx: 'scatter', count: pts.length, kind,
    cull(cam) { for (const c of chunks) { const s = c.boundingSphere; cw.copy(s.center).applyMatrix4(c.matrixWorld); c.visible = custom && !d.range ? true : cw.distanceTo(cam.position) - s.radius < range; } },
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
