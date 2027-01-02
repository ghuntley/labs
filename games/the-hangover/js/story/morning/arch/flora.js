// Plants grown from photographic leaf cards (tests/the-hangover/morning/art2/foliage_tex.py).
// Each species is generated once per variant and stamped into the kit's batches.
import * as THREE from '../../../../vendor/three.js';
import { random, hash } from '../../../core/math.js';
import { geo } from './kit.js';
import { tex } from './surf.js';
import { LEAF } from './cells-leaf.js';
import { BLOOM } from './cells-bloom.js';
import { SCRUB } from './cells-scrub.js';

const PI = Math.PI, TAU = PI * 2;
const SETS = { leaf: ['morning/art/leaf', LEAF], bloom: ['friday/art/bloom', BLOOM], scrub: ['friday/art/scrub', SCRUB] };
const setOf = c => (LEAF[c] ? 'leaf' : BLOOM[c] ? 'bloom' : 'scrub');
const aspect = c => { const S = SETS[setOf(c)][1], q = S[c]; return (q[2] - q[0]) * S._[0] / ((q[3] - q[1]) * S._[1]); };

export const preloadFlora = (k, ...sets) => Promise.all(sets.map(s => tex(k, SETS[s][0], { repeat: false })));

let blank;
function material(k, set) {
  return k.custom('flora_' + set, T => {
    if (!blank) { blank = new T.DataTexture(new Uint8Array([60, 90, 40, 255]), 1, 1); blank.needsUpdate = true; }
    const m = new T.MeshStandardMaterial({ map: blank, vertexColors: true, alphaTest: 0.45, side: T.DoubleSide, roughness: 0.62 });
    m.onBeforeCompile = s => {
      // one outward normal for both faces, and coverage held at a distance
      s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal *= faceDirection; nonPerturbedNormal = normal;')
        .replace('#include <alphatest_fragment>', 'diffuseColor.a *= 1.0 + min(1.5, max(0.0, length(fwidth(vMapUv)) * 60.0));\n#include <alphatest_fragment>');
    };
    m.customProgramCacheKey = () => 'flora';
    m.userData.avg = new T.Color(0.1, 0.16, 0.05);
    if (k.real) k.R.treat(m, { kind: 'foliage', scatter: 0.5, trans: 0.45, wear: 0, dirt: 0, imperfections: 0, edges: false });
    const job = tex(k, SETS[set][0], { repeat: false }).then(t => { if (t) m.map = t; });
    k.R.track?.(job);
    return m;
  }, { vc: true });
}

const norm = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
const sc = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const dirOf = (az, el) => [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];

// Gathers leaves per atlas and wood for one plant.
class Grow {
  constructor(seed) { this.r = random(seed); this.sets = {}; this.wood = []; this.stems = []; }
  R(a, b) { return a + this.r() * (b - a); }
  pick(l) { return Array.isArray(l) ? l[Math.floor(this.r() * l.length)] : l; }
  buf(cell) { const s = setOf(cell); return (this.sets[s] ||= { p: [], n: [], uv: [], i: [], c: [] }); }
  // A leaf rooted at `o`, growing along `d`, its face toward `f`. bend droops the tip, cup folds the sides.
  // o2: { n, w (width scale), bend, cup, nrm(x,y,z), sh, lo, tint, mid (centre on o) }
  leaf(cell, o, d, f, L, q = {}) {
    const B = this.buf(cell), [u0, v0, u1, v1] = SETS[setOf(cell)][1][cell], n = q.n ?? 1, cols = q.cup ? 3 : 2;
    const W = L * aspect(cell) * (q.w ?? 1) / 2;
    d = norm(...d); let s = cross(d, f); if (Math.hypot(...s) < 1e-4) s = cross(d, [0.3, 1, 0.1]); s = norm(...s); f = cross(s, d);
    if (q.mid) o = add(o, d, -L / 2);
    const base = B.p.length / 3, t3 = q.tint || [1, 1, 1], sh = q.sh ?? 1, lo = q.lo ?? sh * 0.75;
    let p = o, dd = d, ff = f;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      if (i) {
        p = add(p, dd, L / n);
        if (q.bend) { const a = q.bend / n, c = Math.cos(a), sn = Math.sin(a), nd = add(sc(dd, c), ff, -sn); ff = add(sc(ff, c), dd, sn); dd = nd; }
      }
      for (let j = 0; j < cols; j++) {
        const e = j / (cols - 1) * 2 - 1;
        let v = add(p, s, e * W); if (q.cup) v = add(v, ff, Math.abs(e) * W * q.cup);
        B.p.push(v[0], v[1], v[2]);
        const nn = q.nrm ? q.nrm(v[0], v[1], v[2]) : norm(ff[0] + s[0] * e * 0.3, ff[1] + s[1] * e * 0.3 + 0.25, ff[2] + s[2] * e * 0.3);
        B.n.push(nn[0], nn[1], nn[2]); B.uv.push(u0 + (u1 - u0) * (e + 1) / 2, v0 + (v1 - v0) * t);
        const k = lo + (sh - lo) * t; B.c.push(t3[0] * k, t3[1] * k, t3[2] * k);
      }
      if (i) for (let j = 0; j < cols - 1; j++) { const a = base + (i - 1) * cols + j; B.i.push(a, a + 1, a + cols + 1, a, a + cols + 1, a + cols); }
    }
  }
  // Leaves filling an ellipsoid, shaded as one canopy.
  clump(cells, c, rad, n, size, q = {}) {
    const W = q.whole || c, WR = q.wr || rad, nrm = (x, y, z) => norm((x - W[0]) / WR[0], (y - W[1]) / WR[1] + 0.4, (z - W[2]) / WR[2]);
    for (let i = 0; i < n; i++) {
      const y = 1 - 2 * (i + this.r()) / n, h = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4 + this.r(), dd = (q.inner ?? 0.6) + this.r() * (1 - (q.inner ?? 0.6));
      if (q.floor !== undefined && y < q.floor) continue;
      const dir = [Math.cos(a) * h, y, Math.sin(a) * h], o = [c[0] + dir[0] * rad[0] * dd, c[1] + dir[1] * rad[1] * dd, c[2] + dir[2] * rad[2] * dd];
      const f = norm(dir[0] + this.R(-0.6, 0.6), dir[1] * 0.7 + this.R(-0.2, 0.6), dir[2] + this.R(-0.6, 0.6));
      let up = norm(dir[0] * 0.6 + this.R(-0.7, 0.7), 0.8 + this.R(-0.5, 0.5), dir[2] * 0.6 + this.R(-0.7, 0.7));
      const s = cross(up, f); if (Math.hypot(...s) < 1e-3) continue; up = norm(...cross(f, s));
      const hgt = Math.min(1, Math.max(0, (o[1] - W[1]) / WR[1] * 0.5 + 0.5)), sh = (q.sh ?? 1) * (0.5 + 0.5 * hgt) * (0.65 + 0.4 * dd) * this.R(0.88, 1.1);
      const g = this.R(-0.06, 0.06);
      this.leaf(this.pick(cells), o, up, f, size * this.R(0.75, 1.25), { mid: true, nrm, sh, lo: sh * 0.85, tint: [1 + g, 1, 1 - g], n: q.n ?? 1, bend: q.bend });
    }
  }
  // Upright crossed cards.
  cross(cell, o, h, n = 3, q = {}) {
    const a0 = this.r() * PI;
    for (let i = 0; i < n; i++) {
      const a = a0 + i / n * PI, f = [Math.sin(a), 0, Math.cos(a)], lean = q.lean ?? 0.08;
      this.leaf(cell, o, [f[0] * lean, 1, f[2] * lean], f, h * this.R(0.92, 1.05), { nrm: (x, y, z) => norm(x - o[0], h * 0.9, z - o[2]), sh: q.sh ?? 1, lo: 0.55, tint: q.tint, w: q.w });
    }
  }
  limb(pts, r0, r1, seg = 6) { this.wood.push(geo.tubeG(pts, r0, seg, false, r1)); }
  stem(pts, r0, r1 = r0 * 0.6, seg = 4) { this.stems.push(geo.tubeG(pts, r0, seg, false, r1)); }
  done() {
    const sets = {};
    for (const s in this.sets) { const B = this.sets[s]; sets[s] = { p: new Float32Array(B.p), n: new Float32Array(B.n), uv: new Float32Array(B.uv), i: new Uint32Array(B.i), c: new Float32Array(B.c) }; }
    return { sets, wood: this.wood, stems: this.stems };
  }
}

// Each grows from the origin. Indoor plants start at soil level.
const SPECIES = {
  // fiddle-leaf fig, about 1.5 m
  fig(G, k) {
    for (let s = 0; s < 3; s++) {
      const a = s * 2.1 + G.r(), H = G.R(1.0, 1.5), lean = G.R(0.1, 0.22), at = t => [Math.sin(a) * lean * t * t, H * t, Math.cos(a) * lean * t * t];
      G.limb([at(0), at(0.5), at(1)], 0.018, 0.008, 5);
      const n = Math.round(16 * k);
      for (let i = 0; i < n; i++) {
        const t = 0.3 + 0.7 * i / n, az = i * 2.4 + s, el = G.R(0.2, 0.7) + t * 0.4;
        G.leaf('fig', at(t), dirOf(az, el), dirOf(az, el + 1.2), G.R(0.26, 0.36), { n: 3, bend: 0.7, cup: 0.15, sh: 0.7 + 0.35 * t });
      }
    }
  },
  // kentia / areca palm
  areca(G, k) {
    const n = Math.round(13 * k);
    for (let i = 0; i < n; i++) {
      const t = i / n, az = i * 2.4, H = G.R(0.5, 1.1) * (1.1 - t * 0.5), out = 0.1 + t * 0.25, top = [Math.sin(az) * out, H, Math.cos(az) * out];
      G.stem([[Math.sin(az) * 0.05, 0, Math.cos(az) * 0.05], [top[0] * 0.4, H * 0.6, top[2] * 0.4], top], 0.012);
      G.leaf('areca', top, dirOf(az, 1.3 - t * 0.6), dirOf(az, 1.3 - t * 0.6 + 1.57), G.R(0.8, 1.1), { n: 5, bend: 1.5, cup: -0.25, w: 0.8, sh: 1.05 - t * 0.3 });
    }
  },
  bird(G, k) {
    const n = Math.round(9 * k) + 1;
    for (let i = 0; i < n; i++) {
      const az = i * 2.4, H = G.R(0.5, 1.1), out = G.R(0.1, 0.3), top = [Math.sin(az) * out, H, Math.cos(az) * out];
      G.stem([[0, 0, 0], [top[0] * 0.5, H * 0.6, top[2] * 0.5], top], 0.014);
      G.leaf('bird', top, dirOf(az, G.R(1.0, 1.35)), dirOf(az + G.R(-0.5, 0.5), 0.1), G.R(0.6, 0.85), { n: 4, bend: 0.5, cup: 0.2, sh: G.R(0.8, 1.05) });
    }
  },
  monstera(G, k) {
    const n = Math.round(10 * k) + 1;
    for (let i = 0; i < n; i++) {
      const az = i * 2.4, H = G.R(0.25, 0.7), out = G.R(0.15, 0.35), top = [Math.sin(az) * out, H, Math.cos(az) * out];
      G.stem([[0, 0, 0], [top[0] * 0.5, H * 0.7, top[2] * 0.5], top], 0.01);
      G.leaf('monstera', top, dirOf(az, G.R(-0.1, 0.6)), dirOf(az, 1.6), G.R(0.35, 0.5), { n: 3, bend: 0.8, cup: 0.1, sh: G.R(0.8, 1.05) });
    }
  },
  // a dome of cut flowers of radius 1, centred on the origin
  bouquet(G, k, cells = ['hydrangea', 'roses', 'roses']) {
    G.clump('box', [0, -0.1, 0], [0.7, 0.5, 0.7], Math.round(10 * k), 0.9, { sh: 0.7 });
    const n = Math.round(13 * k) + 2;
    for (let i = 0; i < n; i++) {
      const y = 1 - (i + 0.5) / n * 1.15, h = Math.sqrt(Math.max(0, 1 - y * y)), a = i * 2.4, d = [Math.cos(a) * h, y, Math.sin(a) * h];
      const up = norm(...cross(d, [G.R(-1, 1), 0.3, G.R(-1, 1)]));
      G.leaf(G.pick(cells), sc(d, 0.72), up, d, G.R(0.75, 0.95), { mid: true, n: 2, bend: 0.5, cup: -0.3, nrm: (x, yy, z) => norm(x, yy + 0.3, z), sh: 0.8 + 0.2 * y, lo: 0.8 + 0.2 * y });
    }
  },
  orchid(G) {
    for (let i = 0; i < 5; i++) { const az = i * 2.4; G.leaf('bird', [0, 0, 0], dirOf(az, 0.5), dirOf(az, 2), 0.2, { n: 2, bend: 0.8, w: 1.3 }); }
    for (let i = 0; i < 2; i++) {
      const az = i * 2.6, top = [Math.sin(az) * 0.08, 0.3 + i * 0.06, Math.cos(az) * 0.08];
      G.stem([[0, 0, 0], [top[0] * 0.3, top[1] * 0.7, top[2] * 0.3], top], 0.004);
      for (const o of [0, 1.3]) G.leaf('orchid', add(top, [0, -0.08, 0]), [0, 1, 0], dirOf(az + o, 0.1), 0.3, { sh: 1, lo: 0.9 });
    }
  },
};

const cache = new Map();
function species(k, name, v, arg) {
  const key = `${name}|${v}|${k.lo}|${arg || ''}`;
  if (!cache.has(key)) { const G = new Grow(hash(name) + v * 7919); SPECIES[name](G, k.lo ? 0.6 : 1, arg); cache.set(key, G.done()); }
  return cache.get(key);
}
function draw(k, S, o = {}) {
  const tint = o.tint ? new THREE.Color(o.tint) : null, g = o.gain ?? 1;
  for (const s in S.sets) { const h = material(k, s); k.put(tint || g !== 1 ? { ...h, col: [(tint?.r ?? 1) * g, (tint?.g ?? 1) * g, (tint?.b ?? 1) * g] } : h, S.sets[s]); }
  if (S.wood.length) { const b = o.bark || k.m(S.bark || 'bark'); for (const w of S.wood) k.put(b, w); }
  if (S.stems.length) { const b = k.c(o.stem || '#4a5a2a', 'matte'); for (const w of S.stems) k.put(b, w); }
}

// Grow a species at (x, y, z). o: { v, ry, tint, gain, arg, bark }
export function grow(k, name, x, y, z, s = 1, o = {}) {
  if (k.lite) return;
  const v = o.v ?? (k._fv = ((k._fv || 0) + 1) % (o.vars || 3));
  k.at(x, y, z, o.ry ?? k.rand() * TAU, () => draw(k, species(k, name, v, o.arg), o), s);
}
// The same, instanced.
export function sow(k, name, x, y, z, s = 1, o = {}) {
  if (k.lite) return;
  const v = o.v ?? (k._fv = ((k._fv || 0) + 1) % (o.vars || 3));
  k.rep(`fl${name}${v}${o.tint || ''}${o.arg || ''}`, () => draw(k, species(k, name, v, o.arg), o), x, y, z, o.ry ?? k.rand() * TAU, s, o.color);
}
// One-off foliage: fn(G) adds leaves in the current frame.
export function custom(k, fn, o = {}) {
  if (k.lite) return;
  const G = new Grow(o.seed ?? Math.floor(k.rand() * 1e9)); fn(G); draw(k, G.done(), o);
}

// A potted indoor plant standing on the floor.
export function potted(k, name, x, z, s = 1, o = {}) {
  const r = (o.r || 0.26) * s, h = (o.h || 0.5) * s, m = o.pot || k.c('#2a2826', 'gloss');
  k.at(x, o.y || 0, z, 0, () => {
    k.lathe(m, [[0, 0], [r * 0.7, 0], [r * 0.75, 0.02], [r, h], [r * 0.93, h], [r * 0.9, h - 0.06]], 0, 0, 0, { seg: 24 });
    k.cyl(k.c('#2a2018', 'matte'), r * 0.91, 0.01, 0, h - 0.06, 0, { seg: 16 });
    if (k.lite) k.ball(k.c('#3c5a2a', 'matte'), 0.4 * s, 0, h + 0.6 * s, 0, [1, 1.4, 1], 6);
    else grow(k, name, 0, h - 0.06, 0, s, o);
  });
  if (!o.y) k.ao(x, z, r * 2, r * 2, 0.5);
}
// Cut flowers in a vase.
export function vase(k, x, y, z, s = 1, o = {}) {
  const m = o.pot || k.c('#d8d4cc', 'gloss'), r = 0.13 * s, h = 0.24 * s;
  k.lathe(m, [[0, 0], [r * 0.8, 0], [r, h * 0.4], [r * 0.95, h], [r * 0.85, h], [r * 0.8, h * 0.8]], x, y, z, { seg: 20 });
  if (o.orchid) return grow(k, 'orchid', x, y + h * 0.9, z, s * 1.2, o);
  if (k.lite) return k.ball(k.c('#e8e4dc', 'matte'), 0.2 * s, x, y + h + 0.1 * s, z, null, 6);
  grow(k, 'bouquet', x, y + h + 0.1 * s, z, 0.22 * s, o);
}
export { SPECIES, Grow, dirOf };
