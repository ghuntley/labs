// Procedural clutter, wear and contact shade laid over every set once its furniture is placed.
// Everything here is small or hugs a wall, so it never blocks the way.
import { MODELS } from './models.js';
import { SIZE } from '../../core/world.js';
import { rng, hashStr } from '../../core/util.js';

const F = { flat: 1, seg: 1e9 };
const PAPER = ['#c8c0ac', '#b8ae98', '#d0c8b4', '#a89c84', '#c0b090'];
const SPINE = ['#5a2a20', '#2a3a4a', '#3a4a30', '#6a5028', '#4a3040', '#7a6a50', '#30302e'];
const TIN = ['#8a3a2a', '#7a7a70', '#3a5a6a', '#8a7a30', '#4a6a40'];

// What gathers in each kind of room: [floor items, items per 10 m of wall, tabletop items, wall fittings]
const MIX = {
  home: [['book', 'paper'], 0.8, ['mug', 'books', 'bottle', 'vase', 'paper'], ['socket', 'grille']],
  bedroom: [['books', 'shoes', 'case'], 1.5, ['mug', 'books'], ['socket']],
  kitchen: [['bin'], 1, ['mug', 'jar', 'bottle', 'bowl', 'jar', 'tin'], ['socket', 'grille']],
  flat: [['paper', 'books', 'tin', 'bottle', 'shoes', 'wad'], 3, ['mug', 'tin', 'books', 'bottle', 'paper'], ['socket', 'grille', 'conduit']],
  flatk: [['tin', 'bottle', 'bin'], 3, ['tin', 'jar', 'mug', 'bowl', 'tin', 'bottle'], ['socket', 'conduit']],
  hall: [['paper', 'wad', 'tin', 'rubble', 'box'], 2.2, [], ['grille', 'conduit', 'ext']],
  lobby: [['paper', 'rubble', 'wad', 'tin', 'plank'], 3, ['paper', 'files', 'mug'], ['grille', 'ext']],
  ruin: [['paper', 'wad', 'rubble', 'tin', 'bottle', 'plank', 'books', 'box', 'shoes'], 5, [], ['conduit', 'socket']],
  office: [['bin', 'files', 'box'], 1.6, ['paper', 'files', 'mug', 'pens', 'phone'], ['grille', 'ext', 'socket']],
  chief: [['bin', 'books'], 1, ['pens', 'mug', 'paper'], ['grille']],
  rosen: [[], 0, ['vase', 'book'], ['grille']],
  rosen2: [[], 0, ['books'], []],
  proving: [['case', 'cable', 'drum'], 1.5, [], ['conduit', 'pbox', 'ext', 'duct']],
  vet: [['bin'], 1, ['jar', 'paper', 'pens', 'bottle'], ['grille', 'socket']],
  shop: [['tin', 'box', 'cable', 'drum', 'parts', 'toolbox'], 4, [], ['conduit', 'pbox', 'ext', 'duct']],
  back: [['plank', 'box', 'cable', 'bucket', 'paper', 'drum'], 3, [], ['conduit', 'pbox', 'ext']],
  dressing: [['shoes', 'case', 'paper'], 2, ['bottle', 'jar', 'vase'], ['socket']],
  mission: [['bin', 'paper'], 0.8, ['paper', 'files', 'pens'], []],
  mission2: [['bin', 'files', 'box', 'paper'], 1.6, ['paper', 'files', 'mug', 'pens', 'phone'], ['grille', 'ext']],
  chief2: [['books'], 1, ['pens', 'bottle'], []],
  freight: [['box', 'drum', 'plank', 'cable', 'cement', 'parts'], 5, [], ['conduit', 'pbox', 'ext', 'duct']],
  museum: [[], 0, [], ['grille']], giftshop: [[], 0, ['books', 'paper'], []],
  hotel: [['shoes', 'case'], 1, ['bottle', 'glass', 'vase'], ['socket']],
  hcorr: [[], 0, ['vase'], ['ext']],
};
MIX.ruin2 = MIX.ruin3 = MIX.ruin;
// Height of the usable top of each piece of furniture.
const TOP = { desk: 0.79, ctable: 0.39, stable: 0.55, nstand: 0.62, cab: 0.68, cab2: 1.18, cconsole: 0.95, rtable: 0.78, wtable: 0.77 };

// ------------------------------------------------------------ small things, standing on y=0 in the current frame
export const ITEM = {
  paper(g, r) { for (let i = r.int(1, 4); i--;) { g.push(r.range(-0.15, 0.15), 0.004 + i * 0.003, r.range(-0.15, 0.15), r() * 6); g.plain(r.pick(PAPER), 0.9).floor(-0.105, -0.148, 0.105, 0.148, 0, F); g.pop(); } },
  files(g, r) { const n = r.int(3, 9); for (let i = 0; i < n; i++) { g.push(r.range(-0.01, 0.01), i * 0.018, 0, r.range(-0.12, 0.12)); g.plain(i % 3 ? '#b8a070' : r.pick(PAPER), 0.9).box(-0.12, 0, -0.16, 0.12, 0.016, 0.16, 'y', F); g.pop(); } },
  wad(g, r) { g.plain(r.pick(PAPER), 0.95); for (let i = r.int(1, 3); i--;) g.sphere(r.range(-0.2, 0.2), 0.035, r.range(-0.2, 0.2), 0.04, 6, 0.85); },
  book(g, r) { const w = r.range(0.14, 0.2), d = w * 1.4, h = r.range(0.025, 0.05); g.plain(r.pick(SPINE), 0.7).box(-w / 2, 0, -d / 2, w / 2, h, d / 2, 'y', F); g.plain('#c8bca0', 0.9).box(-w / 2 + 0.006, 0.005, -d / 2 + 0.006, w / 2 + 0.002, h - 0.005, d / 2 + 0.002, 'yY', F); },
  books(g, r) { let y = 0; for (let i = r.int(2, 5); i--;) { g.push(0, y, 0, r.range(-0.3, 0.3)); ITEM.book(g, r); g.pop(); y += 0.04; } },
  mug(g, r) { g.plain(r.pick(['#c8c0b0', '#7a3a2a', '#3a5a6a', '#a89050']), 0.3).cyl(0, 0, 0, 0.04, 0.095, 10, 0.04, false).lathe(0, 0, 0, [[0.036, 0.02], [0.036, 0.095]], 10, { inside: true }); g.plain('#1a0e08', 0.2).disc(0, 0.07, 0, 0.037, 10); g.plain('#a09888', 0.4).tube([[0.04, 0.075, 0], [0.065, 0.07, 0], [0.068, 0.045, 0], [0.04, 0.025, 0]], 0.007, 4); },
  glass(g, r) { g.plain('#b8b0a0', 0.1, 0.5).cyl(0, 0, 0, 0.035, 0.1, 10, 0.038, false); g.plain('#8a4a14', 0.1).disc(0, 0.05, 0, 0.034, 10); },
  bottle(g, r) { const h = r.range(0.2, 0.3); g.plain(r.pick(['#2a3a20', '#4a2a10', '#6a7068', '#3a4a40']), 0.15, 0.3).lathe(0, 0, 0, [[0.036, 0], [0.038, h * 0.6], [0.014, h * 0.8], [0.013, h], [0.001, h]], 10); g.plain(r.pick(PAPER), 0.8).cyl(0, h * 0.2, 0, 0.039, h * 0.28, 10, 0.039, false); },
  tin(g, r) { const h = r.range(0.08, 0.14), lying = r() < 0.4; if (lying) g.push(0, 0.04, 0, r() * 6, 1, 1.5708); g.plain(r.pick(TIN), 0.5, 0.3).cyl(0, 0, 0, 0.04, h, 10, 0.04, false); g.chrome('#a0a0a0', 0.35).disc(0, h, 0, 0.04, 10); if (lying) { g.disc(0, 0, 0, 0.04, 10, -1); g.pop(); } },
  jar(g, r) { const h = r.range(0.12, 0.22), w = r.range(0.04, 0.06); g.plain(r.pick(['#8a7a60', '#a8a090', '#6a5040', '#707a70']), 0.25).cyl(0, 0, 0, w, h, 10, w, false); g.plain(r.pick(TIN), 0.4, 0.6).cyl(0, h, 0, w * 0.9, 0.025, 10); },
  bowl(g, r) { g.plain(r.pick(['#c8c0b0', '#8a6a50', '#5a6a70']), 0.3).lathe(0, 0, 0, [[0.04, 0], [0.08, 0.03], [0.1, 0.07]], 12).lathe(0, 0, 0, [[0.04, 0.005], [0.078, 0.032], [0.098, 0.07]], 12, { inside: true }); g.disc(0, 0.006, 0, 0.04, 10); },
  vase(g, r) { g.plain(r.pick(['#3a4a5a', '#8a8070', '#5a3a30']), 0.2).lathe(0, 0, 0, [[0.04, 0], [0.08, 0.1], [0.06, 0.2], [0.03, 0.26], [0.04, 0.3], [0.001, 0.29]], 12); g.plain('#5a4a34', 0.9); for (let i = 0; i < 4; i++) g.rod([0, 0.28, 0], [r.range(-0.12, 0.12), r.range(0.45, 0.6), r.range(-0.12, 0.12)], 0.004, 3); },
  pens(g, r) { g.plain('#2a2a2c', 0.5, 0.4).cyl(0, 0, 0, 0.035, 0.1, 8); for (let i = 0; i < 4; i++) g.plain(r.pick(['#c8a020', '#202020', '#8a2020']), 0.5).rod([0, 0.08, 0], [r.range(-0.04, 0.04), 0.17, r.range(-0.04, 0.04)], 0.004, 3); },
  phone(g, r) { g.plain(r.pick(['#1e1e1e', '#8a8070', '#6a2a20']), 0.35).box(-0.1, 0, -0.1, 0.1, 0.07, 0.1, 'y').box(-0.12, 0.07, -0.06, 0.12, 0.11, 0.0, 'y', F); },
  shoes(g, r) { g.plain(r.pick(['#2a1e16', '#1a1a1a', '#4a3424']), 0.5); for (const s of [-0.07, 0.07]) { g.push(s, 0, r.range(-0.03, 0.03), r.range(-0.3, 0.3)); g.box(-0.045, 0, -0.13, 0.045, 0.06, 0.13, 'y').box(-0.042, 0.06, -0.13, 0.042, 0.11, -0.02, 'y', F); g.pop(); } },
  bin(g, r) { g.plain(r.pick(['#3a3c3e', '#5a5040', '#4a5a50']), 0.5, 0.5).cyl(0, 0, 0, 0.12, 0.34, 12, 0.15, false).lathe(0, 0, 0, [[0.115, 0.01], [0.145, 0.34]], 12, { inside: true }); g.plain('#b8b0a0', 0.9).sphere(0.03, 0.3, 0, 0.07, 6).sphere(-0.05, 0.32, 0.04, 0.06, 6); },
  rubble(g, r) { for (let i = r.int(5, 10); i--;) { const s = r.range(0.03, 0.12); g.push(r.range(-0.35, 0.35), 0, r.range(-0.25, 0.25), r() * 6, 1, r.range(-0.3, 0.3)); g.plain(r.pick(['#8a8478', '#6e685e', '#a09888', '#7a5a48']), 0.95).box(-s, -0.01, -s * 0.7, s, s * 0.6, s * 0.7, 'y', F); g.pop(); } },
  plank(g, r) { for (let i = r.int(1, 3); i--;) { g.push(r.range(-0.2, 0.2), i * 0.03, r.range(-0.1, 0.1), r.range(-0.5, 0.5)); const l = r.range(0.4, 0.9); g.set('planks', '#a09080').box(-l / 2, 0, -0.06, l / 2, 0.03, 0.06, 'y', F); g.pop(); } },
  cable(g, r) { g.plain(r.pick(['#151515', '#6a3a14', '#2a2a30']), 0.6); const pts = []; for (let i = 0; i <= 22; i++) { const a = i * 0.55, R = 0.22 + Math.sin(i) * 0.03; pts.push([Math.cos(a) * R, 0.015 + i * 0.002, Math.sin(a) * R]); } pts.push([0.6, 0.012, 0.1], [0.9, 0.012, -0.1]); g.tube(pts, 0.012, 4); },
  drum(g, r) { g.plain(r.pick(['#6a2a20', '#3a4a5a', '#7a6a30', '#4a4e50']), 0.55, 0.5).cyl(0, 0, 0, 0.15, 0.36, 12); g.plain('#222', 0.5, 0.6).cyl(0, 0.12, 0, 0.155, 0.02, 12, 0.155, false).cyl(0, 0.25, 0, 0.155, 0.02, 12, 0.155, false); },
  parts(g, r) { for (let i = r.int(4, 8); i--;) { g.push(r.range(-0.3, 0.3), 0, r.range(-0.2, 0.2), r() * 6); g.plain(r.pick(['#5a5c60', '#6a4a34', '#3a3c40', '#7a6a50']), 0.5, 0.7); if (i % 2) g.cyl(0, 0, 0, r.range(0.03, 0.08), r.range(0.02, 0.1), 8); else g.box(-0.08, 0, -0.04, r.range(0.02, 0.12), r.range(0.02, 0.08), 0.04, 'y', F); g.pop(); } },
  pebble(g, r) { for (let i = r.int(2, 5); i--;) { const s = r.range(0.05, 0.16); g.set('rock', r.pick(['#7a7268', '#6a645c', '#857a6c']), { size: 1 }).sphere(r.range(-0.6, 0.6), s * 0.1, r.range(-0.6, 0.6), s, 7, 0.65); } },
  stick(g, r) { g.plain('#6a5a48', 0.95); const l = r.range(0.4, 1.1); g.tube([[-l / 2, 0.02, 0], [0, 0.03, 0.05], [l / 2, 0.02, -0.02]], 0.02, 4, 0.008).rod([0, 0.03, 0.05], [l * 0.25, 0.05, 0.25], 0.008, 3); },
};
const SCANNED = { box: 1, case: 0.9, bucket: 0.7, toolbox: 1, cement: 1, bag: 0.9, jerry: 1, crate: 1, propane: 1, tyre: 1 };

// ------------------------------------------------------------ wall fittings, in wall space (z out of the wall)
const FIT = {
  socket(g) { g.plain('#b8b0a0', 0.5).box(-0.04, 0.28, 0, 0.04, 0.4, 0.012, 'z', F); g.plain('#222').box(-0.012, 0.35, 0.012, 0.012, 0.37, 0.014, 'z', F).box(-0.012, 0.31, 0.012, 0.012, 0.33, 0.014, 'z', F); },
  grille(g, r, h) { const y = Math.min(h - 0.6, 2.5); g.plain('#6a6862', 0.6, 0.4).box(-0.25, y, 0, 0.25, y + 0.25, 0.03, 'z'); g.plain('#151515', 0.8); for (let i = 0; i < 5; i++) g.box(-0.21, y + 0.04 + i * 0.038, 0.03, 0.21, y + 0.06 + i * 0.038, 0.033, 'z', F); },
  conduit(g, r, h) { g.plain('#4a4c4e', 0.5, 0.7).rod([0, 0, 0.03], [0, h, 0.03], 0.018, 6).rod([0.07, 1.3, 0.03], [0.07, h, 0.03], 0.012, 5); g.plain('#5a5c58', 0.5, 0.6).box(-0.1, 1.2, 0, 0.14, 1.5, 0.09, 'z'); g.plain('#333', 0.5, 0.6); for (let y = 0.5; y < h; y += 1.1) g.box(-0.04, y, 0, 0.1, y + 0.03, 0.055, 'z', F); },
  ext(g) { g.plain('#8a1e16', 0.35, 0.2).lathe(0, 0.75, 0.11, [[0.07, 0], [0.075, 0.02], [0.075, 0.4], [0.04, 0.46], [0.02, 0.48]], 12); g.plain('#151515', 0.5).box(-0.015, 1.23, 0.09, 0.015, 1.3, 0.13, '', F).box(-0.012, 1.29, 0.08, 0.012, 1.31, 0.22, '', F).tube([[0, 1.26, 0.13], [0.08, 1.2, 0.16], [0.1, 0.95, 0.15]], 0.012, 4); g.plain('#c8c0b0', 0.8).cyl(0, 0.9, 0.11, 0.077, 0.14, 12, 0.077, false); },
  duct(g, r, h) { g.plain('#5e6266', 0.45, 0.7).box(-0.3, 0, 0, 0.3, h, 0.25, 'zyY'); g.plain('#44484c', 0.5, 0.7); for (let y = 0.6; y < h; y += 1.2) g.box(-0.32, y, 0, 0.32, y + 0.05, 0.27, 'z', F); },
};
const WALLSCAN = { pbox: [1.3, 1] };

export function clutter(k) {
  const L = k.L, g = k.g, A = k.atlas, r = rng(hashStr(L.id + (L.variant || '')) + 31), dens = k.d > 1 ? 1 : k.d ? 0.55 : 0.25;
  const marks = Object.values(L.marks);
  const clearOfMarks = (x, z, d = 0.7) => !marks.some(m => Math.hypot(m.x - x, m.z - z) < d || (m.t && Math.hypot(m.t[0] - x, m.t[2] - z) < d));
  const nearGap = (x, z, d = 0.9) => L.gaps.some(q => { const [a, c] = q.ax === 'x' ? [z, x] : [x, z]; return Math.abs(c - q.c) < d && a > q.a - 0.4 && a < q.b + 0.4; });
  const put = (kind, x, y, z, ry = r() * 6.28) => {
    if (SCANNED[kind]) { const md = MODELS[kind]; if (!md) return; const s = SCANNED[kind] * r.range(0.85, 1.1); k.m(kind, x, y, z, ry, s); if (!L.terrain) k.contact(x, y, z, md.size[0] * s, md.size[2] * s, ry); return; }
    g.push(x, y, z, ry); ITEM[kind](g, r); g.pop();
  };

  // contact shade under everything that stands on a floor
  if (!L.terrain) {
    for (const p of L.props) {
      if (p.tag || p.lift > 0.05 || p.rx || ['deadtree', 'antenna', 'slamp', 'floodlight'].includes(p.kind)) continue;
      const md = MODELS[p.kind], s = SIZE[p.kind]; if (!md) continue;
      k.contact(p.x, L.floorAt(p.x, p.z), p.z, (s ? s[0] : md.size[0]) * p.s, (s ? s[1] : md.size[2]) * p.s, p.ry);
    }
    for (const s of L.solids) if (!['prop', 'door', 'fence'].includes(s.kind) && !s.lift) k.contact((s.x0 + s.x1) / 2, s.y0, (s.z0 + s.z1) / 2, s.x1 - s.x0, s.z1 - s.z0);
  }

  // along the walls
  for (const f of k.faces || []) {
    const mix = MIX[f.room.style]; if (!mix || f.room.open) continue;
    const [items, per, , fits] = mix, tx = Math.cos(f.ry), tz = -Math.sin(f.ry), nx = Math.sin(f.ry), nz = Math.cos(f.ry);
    const at = (u, o) => [f.x + tx * u + nx * o, f.z + tz * u + nz * o];
    if (items.length && f.len > 1) for (let n = f.len / 10 * per * dens + r() * 0.8; n >= 1; n--) {
      const kind = r.pick(items), big = !!SCANNED[kind] || kind === 'bin' || kind === 'drum', [x, z] = at(r.range(-f.len / 2 + 0.4, f.len / 2 - 0.4), big ? 0.32 : r.range(0.2, 0.6));
      if (!k.isFree(x, z, big ? 0.3 : 0.15) || !clearOfMarks(x, z) || nearGap(x, z)) continue;
      put(kind, x, f.y, z, big ? f.ry + r.range(-0.3, 0.3) : undefined); if (big) k.reserve(x, z, 0.3);
    }
    if (fits.length && f.len > 2.5 && k.d) for (let n = Math.min(3, Math.floor(f.len / 7)) + (r() < 0.5 ? 1 : 0); n > 0; n--) {
      const kind = r.pick(fits), u = r.range(-f.len / 2 + 0.6, f.len / 2 - 0.6), [x, z] = at(u, 0), [ox, oz] = at(u, 0.35);
      if (!k.isFree(ox, oz, 0.3) || !clearOfMarks(x, z, 1) || (k.hung || []).some(h => Math.hypot(h[0] - x, h[1] - z) < h[2] + 0.4)) continue;
      if (WALLSCAN[kind]) { const [y, s] = WALLSCAN[kind], md = MODELS[kind]; if (md) { const [px, pz] = at(u, md.size[2] * s / 2 + 0.01); k.m(kind, px, f.y + y, pz, f.ry, s); } }
      else { g.push(x, f.y, z, f.ry); FIT[kind](g, r, f.h); g.pop(); }
      (k.hung ||= []).push([x, z, 0.4]);
    }
    // wear on the walls
    if (k.age > 0.35 && f.len > 1.5) for (let n = f.len / 4 * k.age * k.age * dens + r() * 0.7; n >= 1; n--) {
      const [x, z] = at(r.range(-f.len / 2 + 0.7, f.len / 2 - 0.7), 0.012), s = r.range(0.8, 1.6);
      if (r() < 0.5) k.smudge(A.stain(r.int(0, 1)), x, f.y + f.h - s * 0.75 - 0.05, z, s, s * 1.5, f.ry);
      else k.smudge(A.crack(r.int(0, 2)), x, f.y + r.range(1.2, Math.max(1.3, f.h - 0.8)), z, s, s, f.ry);
    }
  }

  // across the floors
  for (const rm of L.rooms) {
    if (rm.ramp || rm.st?.floor === null) continue;
    const area = (rm.x1 - rm.x0) * (rm.z1 - rm.z0), soft = rm.st?.floor?.[0] === 'carpet' || rm.st?.floor?.[0] === 'dust';
    const n = Math.min(rm.open ? 40 : 14, Math.round(area / (rm.open ? 40 : 8) * k.age * k.age * 2 * dens));
    for (let i = 0; i < n; i++) {
      const s = rm.open ? r.range(1.5, 4) : r.range(0.7, 1.8), m = Math.min(s / 2, 1), x = r.range(rm.x0 + m, rm.x1 - m), z = r.range(rm.z0 + m, rm.z1 - m);
      if (!soft && r() < 0.45) k.spill(A.crack(r.int(0, 2)), x, rm.y + 0.008, z, s, s, r() * 6);
      else k.spill(A.spill(r.int(0, 1)), x, rm.y + 0.008, z, s, s, r() * 6, soft ? 1 : 0.5);
    }
  }

  // on tables and counters
  const tops = [];
  for (const p of L.props) if (TOP[p.kind] && !p.tag && !p.rx) { const s = SIZE[p.kind]; tops.push({ x: p.x, y: p.y + TOP[p.kind] * p.s, z: p.z, w: s[0] * p.s, d: s[1] * p.s, ry: p.ry }); }
  for (const s of L.solids) if ((s.kind === 'counter' || s.kind === 'desk') && s.mat !== 'plain') tops.push({ x: (s.x0 + s.x1) / 2, y: s.y1, z: (s.z0 + s.z1) / 2, w: s.x1 - s.x0, d: s.z1 - s.z0, ry: 0 });
  const busy = L.props.filter(p => p.lift > 0.2).map(p => [p.x, p.z, 0.4]);
  for (const m of marks) if (m.t) busy.push([m.t[0], m.t[2], 0.35]);
  for (const b of k.busy || []) busy.push(b);
  for (const t of tops) {
    const rm = L.roomAt(t.x, t.z), items = MIX[rm?.style]?.[2]; if (!items?.length) continue;
    const c = Math.cos(t.ry), s = Math.sin(t.ry), n = Math.round(Math.min(6, t.w * t.d * 2.2) * dens + r() * 0.6);
    for (let i = 0, tries = 0; i < n && tries < n * 4; tries++) {
      const u = r.range(-0.5, 0.5) * Math.max(0, t.w - 0.35), v = r.range(-0.5, 0.5) * Math.max(0, t.d - 0.3), x = t.x + u * c + v * s, z = t.z - u * s + v * c;
      if (busy.some(b => Math.hypot(b[0] - x, b[1] - z) < b[2])) continue;
      put(r.pick(items), x, t.y, z); busy.push([x, z, 0.28]); i++;
    }
  }

  // books on the shelves of lived-in rooms
  for (const p of L.props) {
    if (p.kind !== 'shelf' || p.tint || p.tag) continue;
    const fill = L.base === 'conapt' ? 0.45 : 0.85; g.push(p.x, p.y, p.z, p.ry, p.s);
    for (const [y, room] of [[0.1, 0.24], [0.4, 0.22], [0.68, 0.24], [0.96, 0.28], [1.28, 0.34], [1.66, 0.3]]) {
      let x = -0.6; while (x < 0.56) {
        if (r() > fill) { if (r() < 0.3 && x < 0.3) { g.push(x + 0.12, y, 0.05, 1.57); ITEM.books(g, r); g.pop(); x += 0.26; } else x += r.range(0.1, 0.3); continue; }
        const run = r.int(4, 10), hh = Math.min(room - 0.03, r.range(0.17, 0.26)), c = r.pick(SPINE);
        for (let i = 0; i < run && x < 0.58; i++) { const w = r.range(0.025, 0.05) * (k.d ? 1 : 3), h = hh * r.range(0.9, 1.05); g.plain(i % 4 ? c : r.pick(SPINE), 0.7).box(x, y, -0.05, x + w - 0.002, y + h, 0.14 + r() * 0.02, 'zy', F); x += w; }
        x += r.range(0, 0.08);
      }
    }
    g.pop();
  }

  // outdoors
  const out = k.litter; if (!out) return;
  const [x0, z0, x1, z1] = out.box || L.bounds;
  for (let i = Math.round(out.n * dens); i--;) {
    let x, z;
    if (out.edge && r() < 0.7) { const t = r(), o = r.range(0.4, 1.4), side = r.int(0, 3); x = side < 2 ? x0 + (x1 - x0) * t : side === 2 ? x0 + o : x1 - o; z = side >= 2 ? z0 + (z1 - z0) * t : side === 0 ? z0 + o : z1 - o; }
    else { x = r.range(x0 + 0.5, x1 - 0.5); z = r.range(z0 + 0.5, z1 - 0.5); }
    if (out.skip?.(x, z) || !clearOfMarks(x, z, 1.2)) continue;
    let kind = r.pick(out.kinds);
    const edge = Math.min(x - x0, x1 - x, z - z0, z1 - z) < 1.6;
    if (SCANNED[kind] && !edge) kind = out.kinds.find(q => ITEM[q]) || 'wad';
    if (!k.isFree(x, z, 0.4)) continue;
    put(kind, x, L.floorAt(x, z) + (out.lift?.(x, z) || 0), z);
    if (SCANNED[kind]) k.reserve(x, z, 0.5);
  }
}
