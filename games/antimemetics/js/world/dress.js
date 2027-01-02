// Dresses a finished set: trims and fittings that break up flat walls and outlines, marks of wear,
// loose clutter, shafts of lit air, and the baked light that ties it together. Purely visual.
import * as THREE from '../gfx/three.js';
import { U } from '../gfx/mats.js';
import { BOUNDS } from '../gfx/modelindex.js';
import { albedoOf, applyBake } from '../gfx/bake.js';
import { floorMark, wallMark, ceilMark } from '../gfx/marks.js';
import { Shafts } from '../gfx/shafts.js';
import { rockGeo, tuft } from '../gfx/nature.js';
import { rng, hash, clamp } from '../util.js';

const PI = Math.PI;
// How each interior has been kept: [style, weathering].
const STYLE = {
  reception: ['office', 0.12], canteen: ['office', 0.2], corridor: ['office', 0.2], hospital: ['clinic', 0.3], qoffice: ['office', 0.3], seventies: ['office', 0.3],
  mahlo: ['home', 0.15], bedroom: ['home', 0.2], hcu: ['home', 0.15], hotel: ['home', 0.15], backstage: ['home', 0.4], redroom: ['bare', 0.4], hallway: ['bare', 0.2],
  ojaihouse: ['ruin', 0.8], school: ['ruin', 0.8], library: ['ruin', 0.7], corridor2: ['ruin', 0.85],
  archive: ['works', 0.55], b8: ['works', 0.7], lab703: ['works', 0.5], ante601: ['works', 0.35], v4j: ['study', 0.25], v3011: ['works', 0.6], wartime: ['works', 0.6], museum: ['works', 0.5],
  hbasement: ['clinic', 0.75], washroom: ['clinic', 0.6], customs: ['works', 0.45], b30: ['hall', 0.6], hall30: ['hall', 0.45], hall30dark: ['hall', 0.7], amplifier: ['none', 0.4],
  v601: ['clean', 0.2], stage: ['none', 0.15], hstairs: ['bare', 0.5], deepstair: ['bare', 0.4], skull: ['bare', 0.15], skull2: ['bare', 0.2], lift: ['clean', 0.2], freight: ['clean', 0.6], airlock: ['clean', 0.3], ducts: ['clean', 0.3],
};
const styleOf = S => STYLE[S.id] || ['bare', S.inside ? 0.35 : 0.5];

export function ageOf(S) {
  if (S.age !== undefined) return S.age;
  if (STYLE[S.id]) return STYLE[S.id][1];
  if (S.mood === 'ruin') return 0.9;
  if (S.mood === 'crater') return 0.8;
  if (S.inside) return ['dim', 'dark', 'alarm'].includes(S.mood) ? 0.6 : 0.3;
  return ['garden', 'porch', 'lake'].includes(S.id) ? 0.35 : 0.55;
}

// ---------------------------------------------------------------- free space
class Space {
  constructor(S) {
    this.S = S; this.boxes = []; this.keep = [];
    const kits = [S.k, ...Object.values(S.layers).map(l => l.k)];
    for (const k of kits) {
      for (const b of k.boxes) this.boxes.push({ lo: b.lo, hi: b.hi, b });
      for (const b of k.slabs) if (!b.slab) this.boxes.push({ lo: b.lo, hi: b.hi });
      for (const b of k.sheets) if (!/^d:(stain|grime)/.test(b.mat)) this.boxes.push(b);
    }
    for (const p of S.props) {
      const B = BOUNDS[p.name], s = p.s, c = Math.abs(Math.cos(p.ry)), n = Math.abs(Math.sin(p.ry)), co = Math.cos(p.ry), si = Math.sin(p.ry);
      const cx = (B[0] + B[3]) / 2 * s, cz = (B[2] + B[5]) / 2 * s, hx = (B[3] - B[0]) / 2 * s, hz = (B[5] - B[2]) / 2 * s;
      const x = p.x + cx * co + cz * si, z = p.z - cx * si + cz * co; let ex = hx * c + hz * n, ez = hx * n + hz * c;
      if (p.rx || p.rz) ex = ez = Math.max(ex, ez, B[4] * s * 0.5);
      this.boxes.push({ lo: [x - ex, p.y + B[1] * s, z - ez], hi: [x + ex, p.y + B[4] * s, z + ez], flat: p.name === 'rug' });
    }
    for (const q of Object.values(S.L.spots)) this.keep.push({ x: q.x, z: q.z, r: q.a === undefined ? 1.3 : 0.9 });
    for (const e of S.L.extras) this.keep.push({ x: e.x, z: e.z, r: e.clip === 'lie' ? 1.3 : 0.8 });
    for (const c of Object.values(S.L.cams)) this.keep.push({ x: c.p[0], z: c.p[2], r: 0.6, cam: c.p[1] });
    for (const path of Object.values(S.L.paths)) if (Array.isArray(path)) for (const q of path) if (Array.isArray(q)) this.keep.push({ x: q[0], z: q[q.length - 1], r: 1 });
  }
  free(lo, hi, skip) { for (const b of this.boxes) { if (b === skip || (b.flat && skip === 'flat')) continue; if (lo[0] < b.hi[0] && hi[0] > b.lo[0] && lo[1] < b.hi[1] && hi[1] > b.lo[1] && lo[2] < b.hi[2] && hi[2] > b.lo[2]) return false; } return true; }
  take(lo, hi) { this.boxes.push({ lo, hi }); }
  clear(x, z, r = 0) { for (const q of this.keep) if (Math.hypot(q.x - x, q.z - z) < q.r + r) return false; return true; }
}

// A stretch of wall seen from inside a room.
function sides(S, R) {
  const { r, holes, open } = R, out = [];
  for (const s of 'nswe') {
    if (open.includes(s)) continue;
    const len = s === 'n' || s === 's' ? r.w : r.d, [ox, oz, a] = S.side(r, s, 0), [ex, ez] = S.side(r, s, 1), nx = Math.sin(a), nz = Math.cos(a);
    const at = (t, off = 0) => [ox + (ex - ox) * t + nx * off, oz + (ez - oz) * t + nz * off];
    const span = (t0, t1, y0, y1, d0, d1) => { const [ax, az] = at(t0, d0), [bx, bz] = at(t1, d1); return [[Math.min(ax, bx), r.y + y0, Math.min(az, bz)], [Math.max(ax, bx), r.y + y1, Math.max(az, bz)]]; };
    const gaps = (holes[s] || []).map(h => ({ t0: h.at - h.w / 2, t1: h.at + h.w / 2, y0: h.y0 ?? 0, y1: h.y1 ?? 2.2 }));
    out.push({ s, len, a, at, span, gaps, nx, nz, solid: (t0, t1, y0, y1, m = 0.1) => t0 > 0.05 && t1 < len - 0.05 && !gaps.some(g => t0 < g.t1 + m && t1 > g.t0 - m && y0 < g.y1 + m && y1 > g.y0 - m) });
  }
  return out;
}

// ---------------------------------------------------------------- small things
const CARD = [0x9a7a55, 0x8a6c4a, 0xa88a64, 0x7d6448], BOOK = [0x6a2a24, 0x24406a, 0x2e5a3a, 0x8a6a34, 0x3a3430, 0x7a5a6a];
const ITEMS = {
  cartons(k, R, x, y, z, a) {
    let h = 0; const n = R.int(1, 3);
    for (let i = 0; i < n; i++) {
      const w = R.range(0.36, 0.5) * (1 - i * 0.12), d = w * R.range(0.7, 0.9), t = R.range(0.25, 0.36), r = a + R.range(-0.2, 0.2);
      k.at(x, y + h, z, r, () => { k.box('matte', R.pick(CARD), 0, 0, 0, w, t, d); k.box('satin', 0xb09a70, 0, t, 0, w + 0.004, 0.003, 0.05, { skip: 'b' }); k.box('matte', 0xd8d4c8, w * 0.15, t * 0.4, d / 2, 0.12, 0.08, 0.004, { skip: 'k' }); });
      h += t;
    }
  },
  files(k, R, x, y, z, a) {
    for (let i = 0, n = R.int(1, 3); i < n; i++) k.at(x, y + i * 0.27, z, a + R.range(-0.12, 0.12), () => { k.box('matte', 0xb8b0a0, 0, 0, 0, 0.4, 0.25, 0.32); k.box('matte', 0x8a8478, 0, 0.22, 0, 0.415, 0.05, 0.335, { skip: '' }); k.box('matte', 0x222222, 0, 0.13, 0.16, 0.09, 0.03, 0.004, { skip: 'k' }); });
  },
  books(k, R, x, y, z, a) {
    let h = 0; for (let i = 0, n = R.int(3, 7); i < n; i++) { const t = R.range(0.03, 0.06), w = R.range(0.2, 0.28), d = w * 0.72; k.at(x + R.range(-0.02, 0.02), y + h, z + R.range(-0.02, 0.02), a + R.range(-0.5, 0.5), () => { k.box('matte', R.pick(BOOK), 0, 0, 0, w, t, d); k.box('matte', 0xcfc8b4, 0.004, 0.005, 0, w, t - 0.01, d - 0.012, { skip: 'tb' }); }); h += t; }
  },
  bin(k, R, x, y, z) { k.cyl('satin', R.pick([0x3a3e44, 0x55585c, 0x2c3a4a]), x, y, z, 0.13, 0.34, { r2: 0.16, n: 12, open: true }); k.cyl('matte', 0x111111, x, y + 0.28, z, 0.15, 0.01, { n: 12 }); k.ball('matte', 0xd0ccc0, x + 0.04, y + 0.3, z, 0.05); },
  extinguisher(k, R, x, y, z, a) { k.at(x, y, z, a, () => { k.cyl('gloss', 0xa01810, 0, 0, 0, 0.08, 0.45, { n: 12 }); k.ball('gloss', 0xa01810, 0, 0.45, 0, 0.08, { half: true, sy: 0.6 }); k.cyl('metal', 0x888888, 0, 0.49, 0, 0.02, 0.06); k.box('satin', 0x151515, 0.02, 0.55, 0, 0.12, 0.02, 0.03, { skip: '' }); k.rod('matte', 0x111111, [0.03, 0.53, 0], [0.11, 0.2, 0.02], 0.012, 5); k.box('matte', 0xdddddd, 0, 0.2, 0.08, 0.07, 0.12, 0.004, { skip: 'k' }); }); },
  bucket(k, R, x, y, z) { k.cyl('satin', R.pick([0xb89a20, 0x6a7078, 0x8a3020]), x, y, z, 0.12, 0.3, { r2: 0.16, n: 12, open: true }); k.cyl('gloss', 0x1a1c1a, x, y + 0.22, z, 0.145, 0.01, { n: 12 }); },
  cans(k, R, x, y, z) { for (let i = 0, n = R.int(2, 4); i < n; i++) { const cx = x + R.range(-0.2, 0.2), cz = z + R.range(-0.15, 0.15), c = R.pick([0x8a8c8e, 0x7a6a5a, 0x5a6a7a]); k.cyl('metal', c, cx, y, cz, 0.09, 0.2, { n: 10 }); k.cyl('satin', R.pick(BOOK), cx, y + 0.04, cz, 0.092, 0.11, { n: 10, open: true }); } },
  pallet(k, R, x, y, z, a) { k.at(x, y, z, a, () => { for (let i = 0; i < 3; i++) k.box('matte', 0x6a5236, -0.4 + i * 0.4, 0, 0, 0.08, 0.1, 0.8); for (let i = 0; i < 5; i++) k.box('matte', R.pick([0x8a6c48, 0x7a5e40, 0x94764f]), 0, 0.1, -0.34 + i * 0.17, 0.95, 0.025, 0.12, { skip: '' }); }); if (R() < 0.7) ITEMS.cartons(k, R, x, y + 0.125, z, a); },
  drum(k, R, x, y, z) { const c = R.pick([0x2a4a6a, 0x6a2a20, 0x4a5a3a, 0x8a7020]); k.cyl('satin', c, x, y, z, 0.28, 0.88, { n: 16 }); for (const h of [0.01, 0.3, 0.58, 0.86]) k.cyl('satin', c, x, y + h, z, 0.292, 0.025, { n: 16, open: true }); k.cyl('metal', 0x777777, x + 0.15, y + 0.88, z, 0.03, 0.015); },
  debris(k, R, x, y, z) { for (let i = 0, n = R.int(5, 10); i < n; i++) { const s = R.range(0.03, 0.11), g = R.int(90, 150); k.geo('matte', (g << 16) | ((g - 4) << 8) | (g - 10), rockGeo(0, 1), x + R.range(-0.4, 0.4), y + s * 0.3, z + R.range(-0.3, 0.3), { s, ry: R() * 6 }); } },
  planks(k, R, x, y, z, a) { for (let i = 0; i < 3; i++) k.box('matte', R.pick([0x6a5236, 0x5a4630, 0x7a6244]), x + R.range(-0.1, 0.1), y + i * 0.03, z + R.range(-0.1, 0.1), R.range(0.7, 1.1), 0.03, 0.12, { ry: a + R.range(-0.3, 0.3), skip: '' }); },
  basket(k, R, x, y, z) { k.cyl('matte', 0x8a7048, x, y, z, 0.17, 0.36, { r2: 0.21, n: 14, open: true }); k.ball('matte', R.pick([0x8a8478, 0x6a5a6a, 0x5a6a70]), x, y + 0.33, z, 0.19, { sy: 0.5 }); },
  shoes(k, R, x, y, z, a) { const c = R.pick([0x2a1e18, 0x1a1a1a, 0x5a3a24]); k.at(x, y, z, a + R.range(-0.4, 0.4), () => { for (const s of [-0.07, 0.07]) { k.box('satin', c, s, 0, 0, 0.09, 0.06, 0.26, { ry: s * 2 }); k.box('satin', c, s, 0.05, -0.07, 0.085, 0.05, 0.11, { ry: s * 2 }); } }); },
  case(k, R, x, y, z, a) { k.at(x, y, z, a, () => { k.box('satin', R.pick([0x2a2c2e, 0x3c4430, 0x8a6a20]), 0, 0, 0, 0.6, 0.24, 0.4); k.box('satin', 0x1a1a1a, 0, 0.15, 0, 0.61, 0.02, 0.41, { skip: 'tb' }); for (const s of [-0.18, 0.18]) k.box('metal', 0x999999, s, 0.12, 0.205, 0.05, 0.07, 0.015, { skip: 'k' }); }); },
  reel(k, R, x, y, z, a) { k.at(x, y + 0.25, z, a, () => { for (const s of [-0.14, 0.14]) k.cyl('matte', 0x7a5e40, s + 0.015, 0, 0, 0.25, 0.03, { rz: PI / 2, n: 14 }); k.rod('matte', 0x1a1a1a, [-0.13, 0, 0], [0.13, 0, 0], 0.17, 12); }); },
};
// footprint radius of each
const SIZE = { cartons: 0.36, files: 0.3, books: 0.2, bin: 0.2, extinguisher: 0.14, bucket: 0.2, cans: 0.32, pallet: 0.62, drum: 0.32, debris: 0.45, planks: 0.55, basket: 0.24, shoes: 0.18, case: 0.38, reel: 0.3 };
const STOCK = {
  office: ['bin', 'files', 'bin', 'extinguisher', 'files'], clinic: ['bin', 'bucket', 'extinguisher', 'cartons', 'case'], home: ['books', 'basket', 'shoes', 'books'],
  works: ['cartons', 'files', 'case', 'extinguisher', 'drum', 'cans', 'pallet', 'reel', 'bucket'], ruin: ['debris', 'debris', 'books', 'planks', 'cartons', 'bin'], lab: ['case', 'files', 'extinguisher', 'cartons', 'case'], hall: ['pallet', 'drum', 'case', 'debris'], study: ['books', 'files', 'books'],
};

// ---------------------------------------------------------------- interiors
function dressRoom(S, R, sp, style, age, room) {
  const { r, wall, wc, floor, ceil, cc } = room, k = S.k, fine = !k.lo, W = sides(S, room);
  const masonry = ['concrete', 'block', 'precast', 'brick'].includes(wall), soft = ['carpet', 'hex'].includes(floor);
  const shade = (c, f) => new THREE.Color(c).multiplyScalar(f);
  const onWall = (w, t, y, wd, ht, d) => { const [lo, hi] = w.span(t - wd / 2, t + wd / 2, y, y + ht, 0.03, d); return w.solid(t - wd / 2, t + wd / 2, y, y + ht) && sp.free(lo, hi); };
  const claim = (w, t, y, wd, ht, d) => sp.take(...w.span(t - wd / 2, t + wd / 2, y, y + ht, 0, d));
  const put = (w, t, off, fn) => { const [x, z] = w.at(t, off); k.at(x, r.y, z, w.a, fn); };
  // runs of wall unbroken by openings over a band of height
  const runs = (w, y0, y1) => { const out = []; let t = 0; for (const g of w.gaps.filter(g => g.y0 < y1 && g.y1 > y0).sort((a, b) => a.t0 - b.t0)) { if (g.t0 - t > 0.2) out.push([t, g.t0 - 0.02]); t = Math.max(t, g.t1 + 0.02); } if (w.len - t > 0.2) out.push([t, w.len]); return out; };
  const strip = (w, y, h, d, mat, c) => { for (const [a, b] of runs(w, y, y + h)) put(w, (a + b) / 2, d / 2, () => k.box(mat, c, 0, y, 0, b - a, h, d, { skip: 'k' })); };

  if (style !== 'bare' && style !== 'clean' && style !== 'hall') for (const w of W) {
    // mouldings
    if (ceil && (style === 'home' || (style === 'ruin' && !masonry))) { const c = wall === 'panel' ? 0x2a1a10 : shade(cc, 1.05); strip(w, r.h - 0.07, 0.07, 0.09, 'satin', c); strip(w, r.h - 0.13, 0.06, 0.045, 'satin', c); if (fine) strip(w, r.h - 0.16, 0.03, 0.02, 'satin', c); }
    if (room.trim !== null && fine && (style === 'home' || style === 'office')) strip(w, 0.1, 0.025, 0.035, 'satin', room.trim);
    if (masonry && room.trim === null && style === 'works') strip(w, 0, 0.18, 0.04, 'concrete', shade(wc, 0.7));
    // architraves around doorways
    for (const g of w.gaps) if (g.y0 === 0 && g.y1 < r.h - 0.15 && g.t1 - g.t0 < 3) {
      const c = room.trim ?? shade(wc, 0.6), m = (g.t0 + g.t1) / 2, wd = g.t1 - g.t0;
      put(w, m, 0.015, () => { for (const s of [-1, 1]) k.box('satin', c, s * (wd / 2 + 0.04), 0, 0, 0.08, g.y1, 0.03, { skip: 'bk' }); k.box('satin', c, 0, g.y1, 0, wd + 0.16, 0.09, 0.035, { skip: 'k' }); });
    }
    for (const g of w.gaps) if (g.y0 > 0.2) put(w, (g.t0 + g.t1) / 2, 0.05, () => k.box('satin', shade(wc, 0.9), 0, g.y0 - 0.04, 0, g.t1 - g.t0 + 0.12, 0.04, 0.12, { skip: 'k' }));
  }

  // structure overhead
  if (ceil && (style === 'works' || style === 'hall') && r.h >= 3 && !['museum', 'hall30', 'hall30dark'].includes(S.id)) {
    const alongZ = r.d >= r.w, L = alongZ ? r.d : r.w, span = alongZ ? r.w : r.d, step = style === 'hall' ? 8 : 3, dep = clamp(span * 0.03, 0.16, 0.6), bw = dep * 0.9;
    const ix = alongZ ? 0.9 : 0, iz = alongZ ? 0 : 0.9;
    for (let t = step / 2 + 0.4; t < L - 0.5; t += step) {
      const x = alongZ ? r.cx : r.x0 + t, z = alongZ ? r.z0 + t : r.cz, hw = alongZ ? span / 2 : bw / 2, hd = alongZ ? bw / 2 : span / 2;
      if (S.lampsAt.some(l => Math.abs(l.x - x) < hw + l.w / 2 + 0.15 && Math.abs(l.z - z) < hd + l.d / 2 + 0.15)) continue;
      if (!sp.free([x - hw + ix, r.y + r.h - dep, z - hd + iz], [x + hw - ix, r.y + r.h - 0.02, z + hd - iz])) continue;
      k.box(masonry && wall !== 'brick' ? 'concrete' : 'satin', wall === 'brick' ? 0x3a2e26 : shade(cc, 1.1), x, r.y + r.h - dep, z, hw * 2, dep, hd * 2, { skip: 't' });
      sp.take([x - hw, r.y + r.h - dep, z - hd], [x + hw, r.y + r.h, z + hd]);
      // pilasters carry the beam down
      if (style === 'works' && r.h > 3.3) for (const w of W) if ((alongZ ? 'we' : 'ns').includes(w.s) && onWall(w, t, 0.2, bw + 0.2, r.h - dep - 0.25, 0.2)) {
        const [px, pz] = w.at(t, 0.3); if (!sp.clear(px, pz)) continue;
        put(w, t, 0.06, () => k.box(wall === 'brick' ? 'brick' : 'concrete', shade(wc, 0.92), 0, 0, 0, bw + 0.1, r.h - dep, 0.12, { skip: 'bkt' })); claim(w, t, 0, bw + 0.1, r.h, 0.12);
      }
    }
  }
  // a run of conduit or ducting under the ceiling
  if (ceil && fine && (style === 'works' || (style === 'clinic' && age > 0.5) || (style === 'ruin' && masonry)) && r.h >= 3) {
    const w = W.slice().sort((a, b) => b.len - a.len).find(w => w.len > 5 && sp.free(...w.span(0.5, w.len - 0.5, r.h - 0.75, r.h - 0.62, 0.05, 0.5)) && sp.free(...w.span(0.5, w.len - 0.5, r.h - 1.1, r.h - 0.4, 0.005, 0.1)));
    if (w) {
      const y = r.h - 0.68; put(w, w.len / 2, 0.25, () => {
        k.box('metal', 0x7c7e80, 0, y, 0, w.len - 0.6, 0.02, 0.3, { skip: '' });
        for (let i = 0; i < 3; i++) k.rod('matte', [0x151515, 0x6a2a1a, 0x2a3a5a][i], [-w.len / 2 + 0.3, y + 0.04, -0.08 + i * 0.08], [w.len / 2 - 0.3, y + 0.04, -0.08 + i * 0.08], 0.018, 5);
        for (let t = -w.len / 2 + 1; t < w.len / 2 - 0.5; t += 2) k.box('metal', 0x555555, t, y - 0.03, -0.05, 0.04, 0.03, 0.4, { skip: 'k' });
      });
      claim(w, w.len / 2, y - 0.05, w.len, 0.15, 0.45);
    }
  }

  // fittings
  const fit = (n, tries, f) => { for (let i = 0, got = 0; i < tries && got < n; i++) { const w = R.pick(W); if (w && f(w, R.range(0.4, w.len - 0.4))) got++; } };
  const per = W.reduce((s, w) => s + w.len, 0);
  if (['office', 'clinic', 'home', 'works', 'ruin', 'study'].includes(style) && W.length) {
    if (wall !== 'panel' && wall !== 'brick') fit(Math.round(per / 9), 30, (w, t) => { // sockets
      const y = room.dado ? 1.1 : 0.3; if (!onWall(w, t, y - 0.05, 0.3, 0.25, 0.15)) return false;
      put(w, t, 0.008, () => { k.box('satin', 0xd8d6cc, 0, y, 0, 0.14, 0.085, 0.016, { skip: 'k' }); for (const s of [-0.035, 0.035]) k.box('matte', 0x222222, s, y + 0.03, 0.009, 0.025, 0.025, 0.003, { skip: 'k' }); }); claim(w, t, y, 0.2, 0.1, 0.05); return true;
    });
    if (style !== 'home') fit(Math.max(1, Math.round(per / 16)), 30, (w, t) => {
      const y = Math.min(r.h - 0.95, 2.3), kind = style === 'works' && R() < 0.5 ? 'hatch' : 'vent', yy = kind === 'hatch' ? 1.2 : y;
      if (!onWall(w, t, yy - 0.1, 0.9, 0.8, 0.3)) return false;
      const [x, z] = w.at(t); if (!sp.clear(x, z, -0.3)) return false;
      if (kind === 'hatch' && fine && !onWall(w, t, yy, 0.5, r.h - yy - 0.85, 0.1)) return false;
      if (kind === 'hatch' && fine) { put(w, t, 0.06, () => { k.box('satin', 0x7a7e80, 0, yy, 0, 0.5, 0.65, 0.12, { skip: 'k' }); k.box('satin', 0x6a6e70, 0, yy + 0.04, 0.062, 0.42, 0.57, 0.01, { skip: 'k' }); k.box('metal', 0xaaaaaa, 0.15, yy + 0.28, 0.075, 0.02, 0.1, 0.02, { skip: 'k' }); k.box('satin', 0xc8a020, -0.05, yy + 0.42, 0.069, 0.12, 0.08, 0.004, { skip: 'k' }); k.rod('metal', 0x888888, [0.1, yy + 0.65, -0.02], [0.1, r.h, -0.02], 0.018, 6); k.rod('metal', 0x888888, [-0.1, yy + 0.65, -0.02], [-0.1, r.h, -0.02], 0.014, 6); }); claim(w, t, yy, 0.6, r.h - yy, 0.15); }
      else { wallMark(k, kind, x, r.y + yy + 0.3, z, 0.75, 0.75, w.a); claim(w, t, yy, 0.7, 0.6, 0.05); if (age > 0.4) wallMark(k, 'leak', x, r.y + yy - 0.35, z, 0.6, 0.9, w.a, age * 0.6); }
      return true;
    });
    if (style === 'home' || style === 'office') fit(1, 20, (w, t) => { if (!onWall(w, t, 1.2, 0.3, 0.4, 0.2)) return false; put(w, t, 0.015, () => { k.box('satin', 0xe0ded6, 0, 1.35, 0, 0.12, 0.12, 0.03, { skip: 'k' }); k.box('gloss', 0x20262a, 0, 1.39, 0.016, 0.07, 0.04, 0.004, { skip: 'k' }); }); claim(w, t, 1.3, 0.2, 0.2, 0.05); return true; });
    // radiators under windows, or on a free wall at home
    if (style === 'home' || style === 'office' || style === 'ruin') for (const w of W) for (const g of w.gaps) if (g.y0 > 0.75 && g.t1 - g.t0 < 4 && fine) {
      const t = (g.t0 + g.t1) / 2, wd = Math.min(1.4, (g.t1 - g.t0) * 0.7); if (!sp.free(...w.span(t - wd / 2, t + wd / 2, 0.15, 0.7, 0.04, 0.3))) continue;
      put(w, t, 0.08, () => { for (let i = 0; i < wd / 0.07; i++) k.box('satin', 0xa8a498, -wd / 2 + i * 0.07, 0.18, 0, 0.05, 0.5, 0.08, { skip: '' }); k.rod('metal', 0x999999, [-wd / 2 - 0.05, 0.22, 0], [wd / 2, 0.22, 0], 0.015, 5); }); claim(w, t, 0.1, wd, 0.6, 0.15);
    }
  }
  if (ceil === 'ceiling' && fine) for (let i = 0, n = Math.min(6, Math.round(r.w * r.d / 25)); i < n * 3 && n > 0; i++) {
    const x = R.range(r.x0 + 1, r.x1 - 1), z = R.range(r.z0 + 1, r.z1 - 1);
    if (S.lampsAt.some(l => Math.abs(l.x - x) < l.w / 2 + 0.6 && Math.abs(l.z - z) < l.d / 2 + 0.6) || !sp.free([x - 0.4, r.y + r.h - 0.3, z - 0.4], [x + 0.4, r.y + r.h, z + 0.4])) continue;
    if (i % 2) { k.cyl('satin', 0xdddddd, x, r.y + r.h - 0.04, z, 0.06, 0.04, { r2: 0.07, n: 10 }); } else { ceilMark(k, 'vent', x, r.y + r.h, z, 0.7, 0.9); }
    sp.take([x - 0.5, r.y + r.h - 0.3, z - 0.5], [x + 0.5, r.y + r.h, z + 0.5]); if (i > n) break;
  }

  // wear
  if (W.length && style !== 'bare') {
    const nW = Math.round(per / 5 * age * 1.6 * (0.5 + S.dens * 0.5));
    fit(nW, nW * 4, (w, t) => {
      const q = R(); let kind, y, s = R.range(0.9, 1.8) * (style === 'hall' ? 3 : 1), h = s, o = clamp(age * 1.1, 0.2, 0.9);
      if (q < 0.3) { kind = wall === 'steel' || (masonry && R() < 0.3) ? 'rustleak' : 'leak'; h = Math.min(r.h * 0.7, s * 1.5); y = r.h - h / 2 - 0.02; }
      else if (q < 0.55) { if (wall === 'steel' || wall === 'gloss' || wall === 'panel' || wall === 'tile') return false; kind = 'crack'; y = R.range(s / 2 + 0.2, Math.max(s / 2 + 0.3, r.h - s / 2)); o *= 0.8; }
      else if (q < 0.8) { kind = 'scuff'; y = R.range(0.35, 0.9); s *= 0.8; h = s; }
      else { kind = 'damp'; y = R.range(0.6, r.h - 0.6); }
      if (y + h / 2 > r.h || !w.solid(t - s / 2, t + s / 2, y - h / 2, y + h / 2, 0.02) || !sp.free(...w.span(t - s * 0.4, t + s * 0.4, y - h * 0.4, y + h * 0.4, 0.03, 0.08))) return false;
      const [x, z] = w.at(t, room.dado && y < 1.4 ? 0.004 : 0); wallMark(k, kind, x, r.y + y, z, s, h, w.a, o); return true;
    });
  }
  if (floor && style !== 'bare') {
    const area = r.w * r.d, nF = Math.min(60, Math.round(area / 7 * age * (0.5 + S.dens * 0.5)));
    const kinds = soft ? ['dirt', 'dirt'] : style === 'works' || style === 'hall' ? ['oil', 'dirt', 'crack2', 'scuff', 'crack', 'chips'] : style === 'ruin' ? ['dirt', 'chips', 'crack2', 'soot', 'damp'] : style === 'home' ? ['scuff', 'dirt'] : ['scuff', 'dirt', 'scuff'];
    for (let i = 0; i < nF; i++) {
      const s = R.range(0.8, 2.2) * (style === 'hall' ? 2.2 : 1); if (r.w < s + 0.4 || r.d < s + 0.4) continue;
      const x = R.range(r.x0 + s / 2, r.x1 - s / 2), z = R.range(r.z0 + s / 2, r.z1 - s / 2);
      if (!sp.free([x - s * 0.4, r.y - 0.01, z - s * 0.4], [x + s * 0.4, r.y + 0.03, z + s * 0.4])) continue;
      floorMark(k, R.pick(kinds), x, r.y + 0.002 + (i % 5) * 0.0006, z, s, s, R() * 6.28, clamp(age * (soft ? 0.5 : 0.75), 0.15, 0.65));
    }
    if ((style === 'works' || style === 'clinic') && !soft && area > 30) for (let i = 0; i < 6; i++) { const x = R.range(r.x0 + 1, r.x1 - 1), z = R.range(r.z0 + 1, r.z1 - 1); if (sp.clear(x, z) && sp.free([x - 0.3, r.y - 0.01, z - 0.3], [x + 0.3, r.y + 0.2, z + 0.3])) { floorMark(k, 'drain', x, r.y + 0.004, z, 0.4); break; } }
    if (ceil && age > 0.45) for (let i = 0; i < Math.min(8, area / 15); i++) { const x = R.range(r.x0 + 1, r.x1 - 1), z = R.range(r.z0 + 1, r.z1 - 1); if (!S.lampsAt.some(l => Math.hypot(l.x - x, l.z - z) < 1.6)) ceilMark(k, R() < 0.6 ? 'damp' : 'crack', x, r.y + r.h, z, R.range(1.2, 2), undefined, R() * 6, age); }
  }

  // clutter gathers along the walls and in corners
  const stock = STOCK[style === 'works' && age < 0.4 ? 'lab' : style];
  if (stock && W.length) {
    const narrow = Math.min(r.w, r.d) < 4.5, n = Math.round(clamp(per / (style === 'ruin' ? 4 : style === 'works' ? 5 : 8), 1, 18) * (0.4 + S.dens * 0.6));
    fit(n, n * 8, (w, t) => {
      const kind = R.pick(stock), s = SIZE[kind]; if (narrow && s > 0.33) return false; if (s > 0.5 && r.w * r.d < 60) return false;
      if (R() < 0.35) t = R() < 0.5 ? s + 0.08 : w.len - s - 0.08;
      const off = s + 0.04, [x, z] = w.at(t, off);
      if (!w.solid(t - s, t + s, 0, 1.2, 0.5) || !sp.clear(x, z, s * 0.5) || !sp.free([x - s, r.y + 0.02, z - s], [x + s, r.y + 1.1, z + s])) return false;
      ITEMS[kind](k, R, x, r.y, z, w.a); sp.take([x - s, r.y, z - s], [x + s, r.y + 1, z + s]); return true;
    });
  }
}

// Odds and ends on desks and tables that the story leaves alone.
function dressTops(S, R, sp, style) {
  if (!['office', 'works', 'home', 'ruin', 'clinic', 'study'].includes(style)) return;
  const k = S.k, tops = { desk: [0.76, 0.7, 0.32], table: [0.76, 0.7, 0.36], trestle: [0.76, 0.8, 0.3], cabinet: [1.32, 0.15, 0.2], drawers: [0.9, 0.45, 0.18] };
  let budget = Math.round(26 * S.dens);
  for (const p of S.props) {
    const T = tops[p.name]; if (!T || p.layer || p.live || p.s !== 1 || p.rx || p.rz || budget <= 0) continue;
    if (Object.values(S.L.spots).some(q => q.a === undefined && Math.hypot(q.x - p.x, q.z - p.z) < 1.4)) continue;
    if (S.id === 'canteen' && R() < 0.6) continue;
    const co = Math.cos(p.ry), si = Math.sin(p.ry);
    for (let i = 0; i < 3; i++) {
      const lx = R.range(-T[1], T[1]) * 0.85, lz = R.range(-T[2], T[2]) * 0.7, x = p.x + lx * co + lz * si, z = p.z - lx * si + lz * co, y = p.y + T[0];
      const near = S.props.some(q => q !== p && Math.abs(q.y - y) < 0.2 && Math.hypot(q.x - x, q.z - z) < 0.32) || sp.boxes.some(b => b.b && x > b.lo[0] - 0.1 && x < b.hi[0] + 0.1 && z > b.lo[2] - 0.1 && z < b.hi[2] + 0.1 && y + 0.05 > b.lo[1] && y < b.hi[1]) || (sp.top || []).some(q => Math.hypot(q[0] - x, q[1] - z) < 0.3);
      if (near) continue; (sp.top ||= []).push([x, z]); budget--;
      const q = R();
      if (S.id === 'canteen') { if (q < 0.5) { k.cyl('gloss', 0xdddddd, x, y, z, 0.03, 0.1, { r2: 0.04, n: 10 }); } else { k.cyl('gloss', 0x8a1a14, x, y, z, 0.03, 0.16, { n: 8 }); k.cyl('gloss', 0xc8a020, x + 0.08, y, z, 0.03, 0.16, { n: 8 }); } }
      else if (q < 0.3) { let h = 0; for (let j = 0, n = R.int(2, 4); j < n; j++) { const t = R.range(0.025, 0.045); k.box('matte', R.pick(BOOK), x, y + h, z, 0.22, t, 0.16, { ry: p.ry + R.range(-0.4, 0.4) }); h += t; } }
      else if (q < 0.5) { k.cyl('satin', 0x2a2c30, x, y, z, 0.035, 0.1, { n: 10 }); for (let j = 0; j < 4; j++) k.rod('satin', R.pick([0xc8a020, 0x2040a0, 0xa02020, 0x111111]), [x, y + 0.05, z], [x + R.range(-0.03, 0.03), y + 0.17, z + R.range(-0.03, 0.03)], 0.005, 4); }
      else if (q < 0.7) k.at(x, y, z, p.ry + R.range(-0.5, 0.5), () => { for (let j = 0; j < 4; j++) k.box('matte', R.pick([0xc8a868, 0xd8d4c8, 0x6a7a8a]), 0, j * 0.015, 0, 0.24, 0.014, 0.31, { ry: R.range(-0.15, 0.15) }); });
      else if (q < 0.85) { k.cyl('gloss', R.pick([0x3a6a4a, 0x6a4a2a, 0x8aa0b0]), x, y, z, 0.035, 0.18, { n: 10 }); k.cyl('gloss', 0x555555, x, y + 0.18, z, 0.035, 0.08, { r2: 0.013, n: 10 }); }
      else { k.cyl('matte', 0x9a5a3a, x, y, z, 0.05, 0.1, { r2: 0.065, n: 10 }); k.ball('matte', 0x3e5a2a, x, y + 0.15, z, 0.08, { sy: 0.9 }); }
    }
  }
}

// ---------------------------------------------------------------- outdoors
function dressOutside(S, R, sp, age) {
  const k = S.k, Z = S.L.zones; if (!Z.length || S.L.scale > 1 || S.L.boat || S.mood === 'void' || S.mood === 'ideatic') return;
  const boxes = k.boxes.concat(k.slabs.filter(b => !b.slab));
  const slabs = k.slabs.filter(b => b.slab === 1).sort((a, b) => b.y - a.y);
  const under = (x, z) => {
    for (const b of boxes) if (x > b.lo[0] && x < b.hi[0] && z > b.lo[2] && z < b.hi[2] && b.hi[1] > S.L.ground(x, z) - 0.5 && b.lo[1] < S.L.ground(x, z) + 2) return null;
    for (const s of slabs) if (x > s.lo[0] && x < s.hi[0] && z > s.lo[2] && z < s.hi[2] && Math.abs(s.y - S.L.ground(x, z)) < 0.5 && s.mat !== 'matte') return { y: s.y, mat: s.mat, flat: true };
    const l = k.landAt(x, z); return isFinite(l) && Math.abs(l - S.L.ground(x, z)) < 0.3 ? { y: l, mat: k.lands[0].mat, flat: Math.abs(k.landAt(x + 1, z) - l) < 0.02 && Math.abs(k.landAt(x, z + 1) - l) < 0.02 } : null;
  };
  const ribbons = []; for (const b of k.b.values()) if (b.g && ['path', 'asphalt', 'gravel', 'dirt'].includes(b.mat) && k.lands.length) ribbons.push(b);
  const onPath = (x, z) => ribbons.some(b => { for (let i = 0; i < b.p.length; i += 3) if (Math.abs(b.p[i] - x) < 3 && Math.abs(b.p[i + 2] - z) < 3) return true; return false; });
  const ruin = S.mood === 'ruin' || S.mood === 'crater', wet = S.water ? (S.water.y || 0) + 0.3 : -1e9;
  let area = 0; for (const q of Z) area += (q.x1 - q.x0) * (q.z1 - q.z0);
  const n = Math.round(clamp(area / 12, 10, 160) * S.dens);
  const pickZone = () => { let a = R() * area; for (const q of Z) { a -= (q.x1 - q.x0) * (q.z1 - q.z0); if (a <= 0) return q; } return Z[0]; };
  for (let i = 0; i < n; i++) {
    const q = pickZone(), x = R.range(q.x0 - 6, q.x1 + 6), z = R.range(q.z0 - 6, q.z1 + 6), u = under(x, z);
    if (!u || u.y < wet) continue;
    const hard = ['asphalt', 'hangar', 'concrete', 'floor', 'paving'].includes(u.mat), free = sp.clear(x, z, 0.5) && sp.free([x - 0.4, u.y + 0.03, z - 0.4], [x + 0.4, u.y + 1, z + 0.4]);
    const roll = R(), s = R.range(1.5, 4);
    if (hard) {
      if (roll < 0.6) floorMark(k, R.pick(ruin ? ['crack2', 'soot', 'chips', 'crack', 'crack', 'dirt'] : ['crack', 'crack2', 'oil', 'tyre', 'dirt', 'chips']), x, u.y + 0.004, z, s, s, R() * 6.28, 0.55);
      else if (roll < 0.63 && !S.L.track) floorMark(k, 'drain', x, u.y + 0.006, z, 0.8);
      else if (roll > 0.8 && free && (ruin || !S.L.zoneAt(x, z))) ITEMS.debris(k, R, x, u.y, z);
    } else if (u.mat === 'gravel') { if (roll < 0.3) floorMark(k, 'dirt', x, u.y, z, s, s, R() * 6, 0.6); }
    else if (u.mat === 'sand') { if (free && roll < 0.4) for (let j = 0; j < 4; j++) { const px = x + R.range(-0.6, 0.6), pz = z + R.range(-0.6, 0.6), c = R.range(0.02, 0.06); k.geo('matte', R.pick([0xcfc4b0, 0x9a9080, 0xb0a090]), rockGeo(0, 1), px, k.landAt(px, pz) + c * 0.2, pz, { s: c, ry: R() * 6 }); } else if (free && roll < 0.46) k.rod('bark', 0xb0a898, [x, u.y + 0.04, z], [x + 0.9, k.landAt(x + 0.9, z + 0.4) + 0.04, z + 0.4], 0.04, 6); }
    else if (['grass', 'drygrass', 'dirt', 'forest', 'needles'].includes(u.mat)) {
      if (onPath(x, z)) continue;
      if (u.flat && roll < 0.3) floorMark(k, ruin ? R.pick(['soot', 'dirt', 'chips']) : R.pick(['leaves', 'dirt', 'leaves']), x, u.y + 0.01, z, s * 0.7, s * 0.7, R() * 6.28, 0.6);
      else if (free && roll < 0.6) for (let j = 0, m = R.int(2, 6); j < m; j++) { const px = x + R.range(-0.7, 0.7), pz = z + R.range(-0.7, 0.7), c = R.range(0.04, 0.16), g = k.landAt(px, pz); if (isFinite(g)) k.geo('matte', R.pick([0x6e6a64, 0x5c5852, 0x7a746a]), rockGeo(0, 1), px, g + c * 0.15, pz, { s: c, ry: R() * 6 }); }
      else if (free && roll < 0.75) { const a = R() * 6.28, L = R.range(0.6, 1.6), ex = x + Math.cos(a) * L, ez = z + Math.sin(a) * L, g = k.landAt(ex, ez); if (isFinite(g)) { k.rod('bark', 0x8a7a6a, [x, u.y + 0.03, z], [ex, g + 0.05, ez], R.range(0.02, 0.05), 5); k.rod('bark', 0x8a7a6a, [(x + ex) / 2, u.y + 0.04, (z + ez) / 2], [(x + ex) / 2 + Math.cos(a + 0.7) * 0.5, u.y + 0.08, (z + ez) / 2 + Math.sin(a + 0.7) * 0.5], 0.015, 4); } }
      else if (free && u.mat === 'grass' && !ruin) tuft(k, R, x, z, R.range(0.4, 0.7), u.y);
    }
  }
  // streaks and moss on the walls of buildings nearby
  let left = Math.round(50 * S.dens);
  for (const b of k.boxes) {
    if (left <= 0) break;
    if (b.h[1] < 1.2 || b.ax[1][1] < 0.99 || !['concrete', 'precast', 'brick', 'plaster', 'corrugated', 'block', 'siding'].includes(b.mat) || !S.L.zoneAt(b.c[0], b.c[2], 25 + Math.max(b.h[0], b.h[2]))) continue;
    for (const [ax, sg] of [[0, 1], [0, -1], [2, 1], [2, -1]]) {
      const o = 2 - ax, half = b.h[o]; if (half < 1.5) continue;
      const nx = b.ax[ax][0] * sg, nz = b.ax[ax][2] * sg, a = Math.atan2(nx, nz);
      for (let i = 0; i < Math.min(3, half / 2); i++) {
        const t = R.range(-half + 1.2, half - 1.2), s = R.range(1.5, 3), x = b.c[0] + nx * b.h[ax] + b.ax[o][0] * t, z = b.c[2] + nz * b.h[ax] + b.ax[o][2] * t;
        const g = Math.max(b.lo[1], S.L.ground(x, z)), top = b.hi[1];
        if (R() < 0.6) wallMark(k, b.mat === 'corrugated' ? 'rustleak' : 'leak', x, top - s * 0.75 - 0.1, z, s, s * 1.5, a, age);
        else if (!ruin && b.mat !== 'corrugated') wallMark(k, R() < 0.5 ? 'moss' : 'crack', x, g + 0.7, z, s, 1.6, a, 0.8);
        else wallMark(k, 'soot', x, g + R.range(1.5, Math.max(1.6, top - g - 1.5)), z, s, s, a, 0.8);
        left--;
      }
    }
  }
}

// ---------------------------------------------------------------- light in the air
function shafts(S) {
  const V = new Shafts(), M = S.M, el = M.el * PI / 180, az = M.az * PI / 180, sun = [Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az)];
  if (S.inside && S.id !== 'bedroom') for (const w of S.windows) {
    let nx = Math.sin(w.a), nz = Math.cos(w.a);
    if (!w.fake) { const room = S.rooms.find(({ r }) => w.x > r.x0 - 0.5 && w.x < r.x1 + 0.5 && w.z > r.z0 - 0.5 && w.z < r.z1 + 0.5); if (!room) continue; if ((room.r.cx - w.x) * nx + (room.r.cz - w.z) * nz < 0) { nx = -nx; nz = -nz; } }
    const tx = nz, tz = -nx; // along the wall
    let dx = -sun[0], dz = -sun[2]; const into = dx * nx + dz * nz, l = Math.hypot(dx, dz) || 1;
    // keep the sun's bearing when it shines in; otherwise let the light fall inward
    const drop = w.y + w.h - w.floor; let run = clamp(drop / Math.tan(clamp(el, 0.4, 0.7)), 2, 7);
    if (S.sunlit && !w.fake) { if (into / l < 0.1) continue; run = Math.min(14, drop / Math.tan(el)); }
    else if (w.fake || into / l < 0.35) { dx = nx + tx * 0.25; dz = nz + tz * 0.25; }
    const h = Math.hypot(dx, dz);
    const d = [dx / h * run, -drop, dz / h * run];
    V.add([w.x - tx * w.w / 2, w.y, w.z - tz * w.w / 2], [tx * w.w, 0, tz * w.w], [0, w.h, 0], d, w.c ?? M.sun, w.fake ? 0.08 : M.cloud > 0.6 ? 0.04 : 0.08, Math.max(1, Math.round(w.w / (w.fake ? 0.9 : 1.6))));
  }
  // dusty air under the lamps of old and industrial rooms
  const [style, age] = styleOf(S);
  if (S.inside && S.R.q.look !== 1 && (style === 'works' || style === 'ruin' || (style === 'clinic' && age > 0.5))) {
    const lamps = S.lampsAt.filter(l => l.y < 8), every = Math.ceil(lamps.length / (S.R.q.look === 3 || S.R.q.look === 4 ? 8 : 4)) || 1;
    lamps.forEach((l, i) => { if (i % every) return; const w = Math.max(l.w, 0.5) * 1.3, d = Math.max(l.d, 0.5) * 1.3; V.add([l.x - w / 2, l.y - 0.06, l.z - d / 2], [w, 0, 0], [0, 0, d], [0, -Math.min(l.y, 4), 0], l.c, 0.03); });
  }
  return V;
}

export function dress(S) {
  if (S.dry) return;
  const [style] = styleOf(S), age = ageOf(S), R = rng(hash(S.id) ^ 0x5bd1e995);
  S.dressed = { style, age };
  if ((S.R.q.look || 0) >= 1) {
    const sp = new Space(S); S.k.quiet = true;
    if (S.inside) { if (style !== 'none') { for (const room of S.rooms) dressRoom(S, R, sp, style, age, room); dressTops(S, R, sp, style); } }
    else dressOutside(S, R, sp, age);
    S.k.quiet = false; S.k.occ = null;
  }
  if ((S.R.q.look || 0) >= 1) { const m = shafts(S).build(S.R.q.look === 1 ? 4 : S.R.q.look === 3 || S.R.q.look === 4 ? 10 : 6); if (m) S.group.add(m); }
}

const rect = s => ({ x: s.c[0], z: s.c[2], hw: s.h[0], hd: s.h[2], a: Math.atan2(s.ax[2][0], s.ax[2][2]) });
const AIRY = new Set(['rug', 'canopy', 'fence', 'lamp', 'bollard', 'gantry', 'pendulum', 'keypad', 'trap', 'door', 'bicycle', 'telescope', 'dish', 'musicstand', 'floorlamp', 'sailboat', 'ferry', 'rib', 'spiderleg']);
const LEGGY = new Set(['desk', 'table', 'longtable', 'trestle', 'chair', 'officechair', 'gardenchair', 'parkbench', 'bench3', 'gurney', 'cot', 'seatrow', 'plant', 'workbench']);

export function lightSet(S, R) {
  const M = S.M, k = S.k, sc = S.L.scale, Z = S.L.zones;
  const age = ageOf(S);
  const moss = S.inside ? 0 : ['rain', 'gloom', 'overcast', 'crater'].includes(S.mood) ? 0.6 : S.mood === 'ruin' ? 0 : 0.25;
  U.uAgeW.value.set(age, moss, S.inside ? 0 : 1, 0);

  const boxes = k.built || k.boxes, floors = [];
  let base = [0.2, 0.2, 0.2], big = 0;
  for (const l of k.lands) { base = albedoOf(l.mat, l.col); big = Infinity; }
  const y0 = Z.length ? Math.min(...Z.map(q => Math.min(q.y0, q.y1))) : 0, y1 = Z.length ? Math.max(...Z.map(q => Math.max(q.y0, q.y1))) : 0;
  for (const s of [...k.slabs, ...boxes]) {
    if (!s.col || s.slab === -1 || s.ax[1][1] < 0.99) continue;
    const top = s.hi[1]; if (Math.abs(top - y0) > 0.3 * sc || (!s.slab && s.h[0] * s.h[2] < 4)) continue;
    const alb = albedoOf(s.top || s.mat, s.topC || s.col), area = s.h[0] * s.h[2];
    floors.push({ ...rect(s), alb, area, top });
    if (area > big) { big = area; base = alb; }
  }
  floors.sort((a, b) => a.top - b.top || b.area - a.area);
  const sun = new THREE.Color(M.sun).multiplyScalar(M.sunK * Math.max(0.2, Math.sin(M.el * Math.PI / 180)));
  const pad = 10 * sc; let b = [Infinity, Infinity, -Infinity, -Infinity];
  for (const q of Z) b = [Math.min(b[0], q.x0 - pad), Math.min(b[1], q.z0 - pad), Math.max(b[2], q.x1 + pad), Math.max(b[3], q.z1 + pad)];
  const level = Z.length && y1 - y0 < 1.5 * sc && !S.L.boat && Math.max(b[2] - b[0], b[3] - b[1]) < 400 * sc;
  if (!level) {
    applyBake(null); U.uOccP.value.z = y0; U.uOccP.value.w = sc;
    U.uBounce.value.set(sun.r * base[0], sun.g * base[1], sun.b * base[2]).multiplyScalar(Z.length ? 0.8 : 0);
  } else {
    U.uBounce.value.set(0, 0, 0);
    const ground = (x, z) => S.L.ground(x, z);
    const blocks = [];
    for (const s of [...boxes, ...k.slabs]) {
      if (s.slab || s.ax[1][1] < 0.9) continue;
      const g = ground(s.c[0], s.c[2]), h = s.hi[1] - g;
      if (s.lo[1] > g + 0.25 * sc || h < 0.12 * sc) continue;
      blocks.push({ ...rect(s), h, k: Math.min(1, 0.4 + h / sc) });
    }
    for (const c of k.rounds) { const g = ground(c.x, c.z); if (c.y < g + 0.3 && c.h > 0.5 && c.r > 0.08) blocks.push({ x: c.x, z: c.z, hw: c.r * 0.8, hd: c.r * 0.8, h: c.h, k: 0.8 }); }
    for (const p of S.props) {
      if (p.layer || p.live || AIRY.has(p.name) || p.rx || p.rz) continue;
      const B = BOUNDS[p.name], s = p.s, h = B[4] * s, g = ground(p.x, p.z);
      if (h < 0.25 || p.y > g + 0.3 * sc + 0.2 || p.y < g - 3 * s) continue;
      const cx = (B[0] + B[3]) / 2 * s, cz = (B[2] + B[5]) / 2 * s, co = Math.cos(p.ry), si = Math.sin(p.ry), leg = LEGGY.has(p.name), f = leg ? 0.8 : 0.92;
      blocks.push({ x: p.x + cx * co + cz * si, z: p.z - cx * si + cz * co, hw: (B[3] - B[0]) / 2 * s * f, hd: (B[5] - B[2]) / 2 * s * f, a: p.ry, h, k: leg ? 0.55 : 0.95 });
    }
    const sunIn = S.inside ? 0.5 : 0.8;
    applyBake({ bounds: b, y: y0, scale: sc, floors, blocks, lights: k.lights, base, gain: (S.over.field ?? M.field) * 1.6, sun: [sun.r * sunIn, sun.g * sunIn, sun.b * sunIn], res: R.q.detail ? 512 : 256 }, 1, 0.75);
  }
  // how much the air shows the light passing through it
  const fog = M.fog;
  R.air = S.inside
    ? { lamps: 0.0007 * Math.min(1.6, 0.6 + fog * 30) * (S.id === 'stage' ? 0.3 : 1), gi: 0.6, y: y0 }
    : { sun: M.sunK > 1.5 && (M.disc ?? 1) > 0.3 && sc === 1 ? Math.min(0.0009, 0.0004 + fog * 0.1) : 0, lamps: S.night ? 0.0005 : 0, gi: 0.4, y: y0, outside: 1 };
}
