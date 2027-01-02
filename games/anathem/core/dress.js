// Dresses a place with the small signs of use: clutter gathered along walls and
// around furniture, things left on tables, fittings on walls, crests on rooflines
// and decals of wear. Pure and seeded by the place, so it can be tested.
// Nothing here collides. Anything tall enough to trip over stays where no one walks:
// tight against walls and obstacles, or beyond the bounds.
import { rng, hash, clamp } from './util.js';
import { hit } from './layouts.js';
import { Probes } from './relief.js';
import { ARENA } from './field.js';

// Cells of grime.webp, in reading order.
export const GRIME = ['crack', 'split', 'dirt', 'stain', 'oil', 'scorch', 'moss', 'leak', 'rust', 'leaves', 'grit', 'sand', 'snow', 'scuff', 'hazard', 'chalk'];

// Clutter: [radius, height, how it sits]. 'back' turns its back to the wall; 'flat' may lie anywhere.
export const CLUTTER = {
  tomes: [0.35, 0.28], rolls: [0.3, 0.17], papers: [0.5, 0.02, 'flat'], stubs: [0.12, 0.17], stool: [0.22, 0.46], chest: [0.5, 0.5, 'back'], sacks: [0.6, 0.53, 'back'],
  amphora: [0.45, 0.7], basket: [0.3, 0.39], logs: [0.48, 0.44, 'back'], coil: [0.35, 0.11], ladder: [0.3, 3.1, 'lean'], broom: [0.15, 1.5, 'lean'], bottles: [0.3, 0.4],
  urn: [0.38, 1.1], votive: [0.42, 1.0, 'back'], pebbles: [0.5, 0.12, 'flat'], pebbles2: [0.55, 0.21, 'flat'], scree: [0.7, 0.21, 'flat'], debris: [0.6, 0.34], branch: [1.0, 0.15, 'flat'],
  stump: [0.5, 0.46], shrooms: [0.3, 0.19, 'flat'], fern: [0.8, 0.33, 'flat'], reeds: [0.35, 1.3], shards: [0.6, 0.5], drift: [1.3, 0.2, 'flat'], cairn: [0.4, 0.8],
  pallet: [0.75, 0.14], scrap: [0.6, 0.18, 'flat'], spool: [0.5, 0.8], gas: [0.45, 1.35, 'back'], toolbox: [0.4, 0.28], ingots: [0.35, 0.24], dustbin: [0.33, 0.9],
  cone: [0.2, 0.58], boxes: [0.6, 0.7, 'back'], litter: [0.6, 0.07, 'flat'], cargo: [0.55, 0.62, 'back'], canister: [0.45, 0.92], cable: [1.0, 0.05], greeble: [1.0, 1.6],
  bookstack: [0.25, 0.35], bucket: [0.18, 0.45], crate: [0.7, 0.6, 'back'], pot: [0.42, 0.5], tuft: [0.3, 0.5, 'flat'], drytuft: [0.3, 0.6, 'flat'], bloom: [0.3, 0.5, 'flat'],
};
// Things for tabletops: radius.
const TOP = { tomes: 0.3, rolls: 0.25, inkwell: 0.12, jug: 0.2, bread: 0.22, stubs: 0.1, scroll: 0.25, book: 0.3, bookstack: 0.22, vials: 0.2, toolbox: 0.3, bottles: 0.25, ingots: 0.3, tablet: 0.26, bowl: 0.15 };
// Fittings for walls: [width, height, mounting height].
const FIT = { sconce: [0.3, 0.6, 2.3], vent: [1.1, 0.8, 0.9], conduit: [4.1, 0.7, 3.2], ivy: [2.4, 3.2, 0] };

const STUDY = { wall: 'tomes tomes rolls chest stool bookstack ladder broom', flat: 'papers', top: 'tomes rolls inkwell stubs scroll book bookstack', fit: 'sconce', floor: 'scuff scuff dirt', face: 'crack split leak', n: 1 };
const STORE = { wall: 'sacks amphora basket logs crate coil broom bottles chest', flat: '', top: 'jug bread stubs bottles', fit: 'sconce', floor: 'dirt stain crack grit scuff', face: 'leak crack split stain', n: 1.2 };
const GRAND = { wall: 'urn votive stubs', flat: '', top: 'stubs rolls', fit: '', floor: 'scuff crack split', face: 'crack leak', n: 0.5, faint: 0.6 };
const WORKS = { wall: 'gas spool toolbox ingots pallet crate boxes cable', flat: 'scrap', top: 'toolbox ingots', fit: 'vent conduit conduit', floor: 'oil scorch scuff crack grit hazard', face: 'rust leak crack stain', n: 1.4 };
const SHIP = { wall: 'cargo cargo canister cable', flat: '', top: 'vials tablet', fit: 'vent', floor: 'scuff oil hazard scuff scuff', face: 'scuff rust', n: 1, faint: 0.8 };
const GARDEN = { wall: 'urn basket amphora stool broom', flat: 'tuft', top: 'jug tomes', fit: 'ivy', floor: 'leaves leaves moss crack dirt', face: 'leak moss crack', n: 0.7, wild: 'fern' };
const WILD = { wall: 'logs basket sacks stump', flat: 'pebbles pebbles2 branch shrooms fern', top: 'jug bread', fit: 'ivy', floor: 'leaves dirt leaves', face: 'moss leak crack', n: 1, wild: 'fern pebbles pebbles2 branch stump shrooms' };
const STREET = { wall: 'boxes dustbin crate pallet cone spool', flat: 'litter litter pebbles', top: 'toolbox bottles', fit: 'vent', floor: 'oil crack split dirt stain grit', face: 'rust leak crack stain', n: 1.2 };
const DRY = { wall: 'amphora debris sacks cairn', flat: 'pebbles pebbles2 drift', top: 'jug rolls', fit: '', floor: 'sand crack grit sand', face: 'crack split', n: 1, wild: 'pebbles pebbles2 drytuft debris', tint: 0xf0b890, swap: { snow: 'sand' } };

export const THEMES = {
  library: STUDY, chalkhall: { ...STUDY, floor: 'scuff scuff dirt', chalk: 2 }, cell: { ...STUDY, wall: 'tomes chest stool amphora broom rolls', floor: 'scuff dirt crack chalk', chalk: 1 },
  refectory: { ...STORE, top: 'jug bread bread stubs bowl', fit: 'sconce' }, cellar: { ...STORE, wall: 'bottles bottles amphora sacks crate coil broom', n: 1.4 }, belfry: { ...STORE, wall: 'coil coil chest crate stool broom logs ladder', flat: 'papers', top: '', floor: 'scuff dirt grit', face: 'stain leak' },
  messal: { ...STUDY, wall: 'logs urn tomes chest', top: 'jug bread stubs', n: 0.7, faint: 0.6 }, chancel: { ...GRAND, wall: 'votive urn stubs', n: 0.6 }, rotunda: GRAND,
  foundry: WORKS, hedron: SHIP,
  cloister: { ...GARDEN, edge: 0 }, tredegarh: { ...GARDEN, wall: 'basket sacks chest stool tomes', wild: 'pebbles fern', top: 'jug bread tomes rolls' }, gate: { ...GARDEN, wall: 'debris sacks crate basket', flat: 'pebbles tuft', wild: 'pebbles fern' },
  meadow: { ...WILD, wall: 'basket sacks logs bucket', flat: 'pebbles pebbles branch', wild: 'pebbles pebbles2 branch stump', n: 0.7 }, grove: { ...WILD, n: 1.3 }, wilds: { ...WILD, wall: 'logs sacks crate toolbox', n: 1.3 },
  crater: { ...WILD, wall: 'sacks logs debris crate coil bucket', flat: 'pebbles pebbles2', wild: 'pebbles pebbles2 debris reeds', floor: 'dirt grit crack' },
  starhenge: { ...GRAND, wall: 'chest rolls tomes debris', flat: 'pebbles', floor: 'crack split moss grit', n: 0.7, faint: 0.8 },
  town: STREET, harbor: { ...STORE, wall: 'sacks crate coil logs boxes spool', flat: 'litter pebbles', fit: 'vent', floor: 'stain oil dirt crack moss grit', face: 'leak rust crack moss', n: 1.3 },
  desert: DRY, orithena: { ...DRY, wall: 'debris debris amphora sacks', wild: 'pebbles pebbles2 debris', tint: 0xe8e0d8, swap: { snow: 'sand', ashlar: 'marble' } },
  elkhazg: { ...DRY, wall: 'amphora amphora basket cargo sacks urn', flat: '', floor: 'sand sand crack scuff', wild: '', tint: undefined, swap: undefined, n: 0.9 },
  ice: { wall: 'cargo sacks crate logs gas shards', flat: 'drift', top: '', fit: '', floor: 'snow', face: 'crack', n: 1, wild: 'drift shards shards' },
  orb: { ...GARDEN, wall: 'urn', flat: '', fit: '', floor: 'leaves scuff', wild: 'fern pebbles', n: 0.5, faint: 0.5 },
  periklyne: { ...GRAND, wall: 'urn debris', flat: '', floor: 'crack split leaves grit', n: 0.6, faint: 0.7 },
  orbit: { ...SHIP, wall: 'greeble cargo canister', flat: '', floor: '', face: '', n: 1 },
  hull: { wall: 'greeble', flat: 'scree', top: '', fit: '', floor: 'grit', face: '', n: 1, wild: 'scree scree' },
};

const words = s => (s ? s.split(' ') : []);
const TAU = Math.PI * 2;
const MASONRY = new Set(['ashlar', 'block', 'brick', 'concrete', 'plaster', 'wall', 'marble', 'planks', 'panel', 'rust', 'metal', 'wood']);
const HARD = new Set(['flag', 'cobble', 'concrete', 'asphalt', 'planks', 'wood', 'marble', 'mosaic', 'panel', 'metal', 'ashlar', 'block', 'rubble', 'basalt']);
const SOFTMARK = new Set(['dirt', 'leaves', 'sand', 'snow', 'scorch', 'grit', 'moss', 'stain']);
const TREES = /^(tree|pine|deadtree|palm)/;
const WEIGHT = { dirt: 0.6, oil: 0.8, scuff: 0.8, sand: 0.8, snow: 0.85, scorch: 0.85 };
const SIZE = { crack: [1.2, 2.4], split: [1.5, 3], dirt: [2, 4], stain: [1.2, 2.6], oil: [1, 2.2], scorch: [2.4, 3.2], moss: [1, 2.2], leak: [1.4, 2.4], rust: [1, 1.8], leaves: [1.4, 2.6], grit: [1, 2], sand: [2, 4], snow: [1.6, 3], scuff: [1.2, 2.2], hazard: [2.4, 3], chalk: [1.6, 2.2] };

// ---------------------------------------------------------------- the surfaces of a built place
// Triangles in world space, each tagged with a material.
export class Site {
  constructor({ ground = null, base = 0, reach = 40, top = 14 } = {}) {
    this.G = new Probes(2); this.mats = []; this.matId = new Map(); this.ground = ground; this.base = base; this.reach = reach; this.top = top;
  }
  add(pos, idx, mat) {
    let m = this.matId.get(mat); if (m === undefined) this.matId.set(mat, m = this.mats.push(mat) - 1);
    const R = this.reach, y0 = this.base - 3, y1 = this.base + this.top;
    for (let i = 0; i < idx.length; i += 3) {
      const a = idx[i], b = idx[i + 1], c = idx[i + 2], ax = pos[a * 3], az = pos[a * 3 + 2], bx = pos[b * 3], bz = pos[b * 3 + 2], cx = pos[c * 3], cz = pos[c * 3 + 2];
      if ((ax > R && bx > R && cx > R) || (ax < -R && bx < -R && cx < -R) || (az > R && bz > R && cz > R) || (az < -R && bz < -R && cz < -R)) continue;
      const ay = pos[a * 3 + 1], by = pos[b * 3 + 1], cy = pos[c * 3 + 1];
      if ((ay > y1 && by > y1 && cy > y1) || (ay < y0 && by < y0 && cy < y0)) continue;
      this.G.add(pos, a, b, c, m);
    }
  }
  // { p, n, mat, t } of the first surface along a ray.
  cast(o, d, len) {
    const h = this.G.cast(o, d, len); if (!h) return null;
    const T = this.G.t, q = h.id * 9, ux = T[q + 3] - T[q], uy = T[q + 4] - T[q + 1], uz = T[q + 5] - T[q + 2], vx = T[q + 6] - T[q], vy = T[q + 7] - T[q + 1], vz = T[q + 8] - T[q + 2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
    if (h.back) { nx = -nx; ny = -ny; nz = -nz; }
    return { p: [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t], n: [nx, ny, nz], mat: this.mats[this.G.owner[h.id]], t: h.t, back: h.back };
  }
  // The floor under a point: { y, mat } or null.
  floor(x, z, from = this.base + 1.6) {
    const g = this.ground ? this.ground(x, z) : null, h = this.cast([x, from, z], [0, -1, 0], from - this.base + 3);
    if (h && (!g || h.p[1] > g.y + 0.004)) return h.n[1] > 0.9 && !h.back ? { y: h.p[1], mat: h.mat } : null;
    return g;
  }
  // Is a disc of floor clear up to height h?
  clear(x, y, z, r, h) {
    for (let i = 0; i < 5; i++) {
      const a = i * TAU / 4 + 0.6, d = i === 4 ? 0 : r * 0.8, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
      const f = this.floor(px, pz, y + Math.max(0.5, h + 0.1));
      if (!f || Math.abs(f.y - y) > 0.12) return false;
    }
    if (h > 0.25) for (let i = 0; i < 4; i++) { const a = i * TAU / 4; if (this.G.cast([x, y + Math.min(h * 0.6, 0.5), z], [Math.cos(a), 0, Math.sin(a)], r * 0.8)) return false; }
    return true;
  }
  // Does a rectangle lie wholly on one flat surface?
  flatOn(c, n, u, v, w, h) {
    const d = [-n[0], -n[1], -n[2]];
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 1], [0, -1], [-1, 0], [1, 0]]) {
      const o = [0, 1, 2].map(k => c[k] + u[k] * s * w * 0.4 + v[k] * t * h * 0.4 + n[k] * 0.3), q = this.cast(o, d, 0.6);
      if (!q || Math.abs(q.t - 0.3) > 0.04 || q.n[0] * n[0] + q.n[1] * n[1] + q.n[2] * n[2] < 0.97) return false;
    }
    return true;
  }
}

// How far outside the walkable area a point lies (negative inside).
export function outside(L, x, z) { const b = L.bounds; return b.r ? Math.hypot(x, z) - b.r : Math.max(Math.abs(x) - b.w, Math.abs(z) - b.d); }

// May something of this height stand here without being walked through?
export function tucked(L, x, z, r) {
  if (outside(L, x, z) > r * 0.5) return true;
  if (L.spots.some(s => Math.hypot(s.x - x, s.z - z) < 1.1 + r)) return false;
  if (Math.hypot(L.spawn[0] - x, L.spawn[1] - z) < 2.5) return false;
  if (L.seats?.some(s => Math.hypot(s[0] - x, s[1] - z) < 1)) return false;
  return outside(L, x, z) > -0.5 - r * 0.6 || L.cols.some(c => hit(c, x, z, 0.3 + r * 0.7));
}

// ---------------------------------------------------------------- the plan
// Returns { items: [{k, x, y, z, ry, s, tint, swap, cast}], decals: [{kind, c, n, u, v, w, h, a}] }.
// `amount` scales how much is placed.
export function dress(L, site, { amount = 1, snow = 0, age = 1, moss = 0, items = L.items } = {}) {
  const th = THEMES[L.id] || (L.indoor ? STUDY : WILD), r = rng(hash(L.key || L.id) + 101);
  const out = { items: [], decals: [] }, taken = [], seen = {}; let stood = 0;
  const b = L.bounds, W = b.r || b.w, D = b.r || b.d, area = b.r ? Math.PI * W * W : 4 * W * D;
  const k = amount * (th.n ?? 1), count = (per, lo, hi) => Math.round(clamp(area * per, lo, hi) * k);
  const base = site.base, faint = (th.faint ?? 1) * clamp(0.55 + age * 0.45, 0.5, 1.2);
  const anywhere = (m = 0) => { if (b.r) { const a = r() * TAU, d = Math.sqrt(r()) * (W + m); return [Math.cos(a) * d, Math.sin(a) * d]; } return [r.range(-W - m, W + m), r.range(-D - m, D + m)]; };
  const free = (x, z, rad) => !taken.some(t => Math.hypot(t[0] - x, t[1] - z) < t[2] + rad);
  const keep = L.id === 'periklyne' ? ARENA : L.id === 'orithena' || L.id === 'chancel' ? [[0, 0]] : [];
  const sacred = (x, z) => keep.some(([a, c]) => Math.hypot(a - x, c - z) < (L.id === 'periklyne' ? 2.2 : L.id === 'orithena' ? 10.5 : 9.5)) || (L.id === 'elkhazg' && Math.hypot(x, z + 2) < 6.5);
  const put = (kind, x, y, z, o = {}) => {
    const C = CLUTTER[kind], it = { k: kind, x, y, z, ry: r() * TAU, s: 1, cast: !!C && C[1] > 0.3, ...o };
    if (th.tint && /pebbles|debris|cairn/.test(kind)) it.tint = th.tint;
    if (th.swap) { const sw = {}; for (const [a, c] of Object.entries(th.swap)) if (a === 'snow' ? kind === 'drift' : /pebbles|debris/.test(kind)) sw[a] = c; if (Object.keys(sw).length) it.swap = sw; }
    out.items.push(it); return it;
  };
  const near = items.filter(i => !i.far && !i.dyn && i.k[0] !== '#' && Math.hypot(i.x, i.z) < Math.max(W, D) + 12);
  const rugs = near.filter(i => i.k === 'rug').map(i => { const s = Array.isArray(i.s) ? i.s : [i.s, 1, i.s]; return { x: i.x, z: i.z, hw: 2.5 * s[0], hd: 2.5 * s[2], ry: i.ry || 0 }; });
  const onRug = (x, z, m = 0) => rugs.some(c => hit(c, x, z, m));
  const doors = near.filter(i => i.k === 'wall_door' || i.k === 'valve');
  const byDoor = (x, z) => doors.some(d => Math.hypot(d.x - x, d.z - z) < 2.2);
  for (const i of near) if (i.ghost && !TREES.test(i.k) && i.y < 1 && !/wall|arcade|rampart|bulkhead|iwan|rug|decagon|analemma|trussdeck|canopy/.test(i.k)) taken.push([i.x, i.z, 0.5]);

  // ---- decals on the floor
  const mark = (kind, x, z, size, a = 1, rot = r() * TAU) => {
    const [s0, s1] = SIZE[kind]; size ||= r.range(s0, s1);
    const f = site.floor(x, z); if (!f || onRug(x, z, size * 0.35)) return false;
    if (!HARD.has(f.mat) && !SOFTMARK.has(kind)) return false;
    if (/planks|wood|marble|mosaic/.test(f.mat)) { if (kind === 'dirt' || kind === 'grit') kind = 'scuff'; if (kind === 'stain') a *= 0.6; }
      const u = [Math.cos(rot), 0, -Math.sin(rot)], v = [-Math.sin(rot), 0, -Math.cos(rot)];
    const drape = !HARD.has(f.mat) && !!site.ground;
    for (const [s, t] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      const q = site.floor(x + (u[0] * s + v[0] * t) * size * 0.36, z + (u[2] * s + v[2] * t) * size * 0.36);
      if (!q || Math.abs(q.y - f.y) > (drape ? 0.5 : 0.03) || (drape && HARD.has(q.mat))) return false;
    }
    out.decals.push({ kind, c: [x, f.y, z], n: [0, 1, 0], u, v, w: size, h: size, a: clamp(a * faint * r.range(0.75, 1) * (WEIGHT[kind] ?? 1), 0, 1), drape });
    return true;
  };
  let floorKinds = words(th.floor).filter(m => m !== 'chalk' && m !== 'hazard' && (m !== 'moss' || moss > 0));
  if (snow > 0.5 && !L.indoor) floorKinds = L.ground?.a === 'snow' ? [] : ['snow', 'snow', 'grit'];

  for (const f of L.fx) if (f.t === 'fire' && !L.space) mark('scorch', f.x, f.z + (f.y < 0.32 ? 0.8 : 0), f.s < 1 ? 1.8 : 3.2, 0.8);
  for (const i of near) {
    if (/^(stove|oven|kiln)$/.test(i.k)) mark('scorch', i.x + Math.sin(i.ry) * 1.6, i.z + Math.cos(i.ry) * 1.6, 3, 0.7);
    if (/^(mobe|fetch|drummon|car|machine|press)$/.test(i.k)) {
      mark('oil', i.x + r.range(-0.8, 0.8), i.z + r.range(-0.8, 0.8), 2.6, 1);
      const a = i.ry + (r() < 0.5 ? 0 : Math.PI / 2), d = i.k === 'machine' ? 3.2 : i.k === 'press' ? 1.4 : 2.6;
      mark(/machine|press/.test(i.k) ? 'hazard' : 'oil', i.x + Math.sin(a) * d, i.z + Math.cos(a) * d, 0, 0.9, i.ry);
    }
    if (i.k === 'console' && th.floor.includes('hazard')) mark('hazard', i.x + Math.sin(i.ry) * 1.1, i.z + Math.cos(i.ry) * 1.1, 1.8, 0.8, i.ry);
    if (i.k === 'fountain' || i.k === 'well') for (let j = 0; j < 3; j++) { const a = r() * TAU, d = (i.k === 'well' ? 2 : 3.8) * (i.s || 1); mark(j ? 'stain' : moss ? 'moss' : 'stain', i.x + Math.cos(a) * d, i.z + Math.sin(a) * d, 1.8, 0.8); }
    if (/^tree/.test(i.k) && snow < 0.5 && amount > 0.3 && r() < 0.6) for (let j = 0; j < 1; j++) { const a = r() * TAU, d = r.range(1, 3); mark('leaves', i.x + Math.cos(a) * d, i.z + Math.sin(a) * d, 0, 1); }
    if (i.k === 'wall_door') mark('scuff', i.x + Math.sin(i.ry) * 1.2, i.z + Math.cos(i.ry) * 1.2, 2.2, 1);
  }
  for (let j = 0, t = 0; j < (th.chalk || 0) && t < 40; t++) { const [x, z] = anywhere(-2); if (mark('chalk', x, z, 0, 0.8)) j++; }
  if (floorKinds.length) for (let j = 0, t = 0, n = count(0.035, 6, 30); j < n && t < n * 4; t++) {
    // wear gathers toward the edges
    let [x, z] = anywhere(L.indoor ? -0.8 : 2);
    if (r() < 0.5 && L.cols.length) { const c = r.pick(L.cols), a = r() * TAU, d = (c.r ?? Math.max(c.hw, c.hd)) + r.range(0.4, 1.4); x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d; }
    if (L.id === 'periklyne' && sacred(x, z)) continue;
    if (mark(r.pick(floorKinds), x, z)) j++;
  }

  // ---- walls: look outward from open floor
  const walls = [];
  const look = (x, z, dx, dz, len, y = 1.6) => {
    const h = site.cast([x, base + y, z], [dx, 0, dz], len);
    if (h && !h.back && Math.abs(h.n[1]) < 0.1 && MASONRY.has(h.mat) && h.mat !== 'wood') walls.push(h);
  };
  const tries = Math.round(50 + 50 * Math.min(1, amount));
  for (let i = 0; i < tries; i++) {
    const [x, z] = anywhere(-1.5); if (L.cols.some(c => hit(c, x, z, 0.2))) continue;
    const a = r() * TAU; look(x, z, Math.cos(a), Math.sin(a), L.indoor ? 14 : 16, r.range(1.3, 3.2));
  }
  const frame = n => { const l = Math.hypot(n[0], n[2]) || 1, N = [n[0] / l, 0, n[2] / l]; return { N, U: [N[2], 0, -N[0]], V: [0, 1, 0] }; };
  const hung = [];
  const room = (c, s) => !hung.some(h => Math.hypot(h[0] - c[0], h[1] - c[1], h[2] - c[2]) < (h[3] + s) * 0.5);

  // fittings
  const fits = words(th.fit).filter(f => !(f === 'ivy' && (snow > 0.5 || !moss)));
  if (fits.length) for (let i = 0, j = 0, n = Math.round(clamp(Math.sqrt(area) * 0.25, 2, 6) * Math.min(1.2, k)); i < walls.length && j < n; i++) {
    const w = walls[i], kind = r.pick(fits), [fw, fh, fy] = FIT[kind], { N, U, V } = frame(w.n);
    if (kind === 'ivy' && /metal|rust|panel|planks/.test(w.mat)) continue;
    if (kind === 'vent' && !L.indoor && !/concrete|plaster|brick/.test(w.mat)) continue;
    const y = base + fy, c = [w.p[0], y + fh / 2, w.p[2]];
    if (!room(c, Math.max(fw, 6))) continue;
    const probe = site.cast([c[0] + N[0], c[1], c[2] + N[2]], [-N[0], 0, -N[2]], 2); if (!probe) continue;
    const cc = probe.p;
    if (kind === 'ivy' ? !site.flatOn([cc[0], base + 2.2, cc[2]], N, U, V, 1.6, 2) : !site.flatOn(cc, N, U, V, fw, fh)) continue;
    if (kind !== 'ivy' && site.G.cast([cc[0] + N[0] * 0.05, cc[1], cc[2] + N[2] * 0.05], N, 0.8)) continue;
    hung.push([...cc, Math.max(fw, fh)]); j++;
    const lift = kind === 'ivy' ? 0.14 : 0;
    put(kind, cc[0] + N[0] * lift, kind === 'conduit' ? y + 0.15 : kind === 'sconce' ? y + 0.2 : y, cc[2] + N[2] * lift, { ry: Math.atan2(N[0], N[2]), s: kind === 'ivy' ? r.range(0.8, 1.2) : 1, cast: kind !== 'ivy' });
  }
  // marks on walls
  const faces = words(th.face).filter(m => m !== 'moss' || moss > 0);
  if (faces.length) for (let i = walls.length - 1, j = 0, n = count(0.03, 5, 26); i >= 0 && j < n; i--) {
    const w = walls[i], { N, U, V } = frame(w.n); let kind = r.pick(faces);
    if (/metal|rust|panel/.test(w.mat) && /crack|split|moss/.test(kind)) kind = 'rust';
    if (w.mat === 'planks' && /crack|split/.test(kind)) kind = 'stain';
    const [s0, s1] = SIZE[kind], s = r.range(s0, s1), tall = kind === 'leak' || kind === 'rust';
    const y = base + (kind === 'moss' ? s * 0.5 + 1 : tall ? r.range(2.2, 4) : r.range(1.8, 3.4));
    const q = site.cast([w.p[0] + N[0] * 0.5, y, w.p[2] + N[2] * 0.5], [-N[0], 0, -N[2]], 1); if (!q || !room(q.p, s)) continue;
    const ww = s, hh = tall ? s * 1.5 : s;
    if (!site.flatOn(q.p, N, U, V, ww, hh)) continue;
    hung.push([...q.p, s]); j++;
    const rot = tall ? 0 : r() * TAU, cs = Math.cos(rot), sn = Math.sin(rot);
    out.decals.push({ kind, c: q.p, n: N, u: [U[0] * cs, sn, U[2] * cs], v: [-U[0] * sn, cs, -U[2] * sn], w: ww, h: hh, a: clamp(faint * r.range(0.7, 1), 0, 1) });
  }

  // ---- clutter against walls and obstacles
  // nothing is heaped against vehicles, fires or growing things
  const shy = near.filter(i => /^(mobe|fetch|drummon|car|sledge|firepit|brazier|crop|trellis|hive|fountain|well|bench|chair|lamp|banner|candelabra|globe|orrery|telescope|capstan|coffin|roundtable|table)$/.test(i.k));
  const shyCols = new Set(L.cols.filter(c => shy.some(i => Math.hypot(i.x - c.x, i.z - c.z) < 0.8)));
  const shyList = [...shyCols], fires = L.fx.filter(f => f.t === 'fire');
  const stand = (kind, x, z, face, o = {}) => {
    const [rad, h, how] = CLUTTER[kind], s = o.s ?? (how === 'lean' || how === 'back' ? 1 : r.range(0.85, 1.15)), R = rad * s;
    if (!free(x, z, R) || byDoor(x, z) || sacred(x, z)) return false;
    if (how !== 'flat' && !tucked(L, x, z, R)) return false;
    if (how !== 'flat' && (fires.some(f => Math.hypot(f.x - x, f.z - z) < 1.6 + R) || shyList.some(c => hit(c, x, z, R + 0.2)))) return false;
    if (how === 'flat' && (onRug(x, z, R) || Math.hypot(L.spawn[0] - x, L.spawn[1] - z) < 1.5)) return false;
    const f = site.floor(x, z); if (!f || Math.abs(f.y - base) > (site.ground ? 2.5 : 0.3)) return false;
    if (L.cols.some(c => hit(c, x, z, how === 'flat' || kind === 'cable' ? 0.1 : R * 0.6))) return false;
    if (L.water && f.y < L.water.y + 0.2) return false;
    if (how === 'flat' || kind === 'cable' ? !site.clear(x, f.y, z, Math.min(R, 0.6) * 0.7, 0.2) : !site.clear(x, f.y, z, R, Math.min(h, 1.4))) return false;
    if (how === 'lean' && site.G.cast([x, f.y + 0.3, z], [0, 1, 0], h)) return false;
    taken.push([x, z, R]);
    const ry = how === 'back' || how === 'lean' || kind === 'cable' ? face + (how === 'back' ? r.range(-0.12, 0.12) : 0) : r() * TAU;
    put(kind, x, f.y - (how === 'flat' && !HARD.has(f.mat) ? 0.02 : 0), z, { ry, s });
    return true;
  };
  let stock = words(th.wall);
  if (snow > 0.5 && !L.indoor) stock = stock.filter(s => !/urn|basket|amphora/.test(s));
  const anchors = [];
  for (const w of walls) anchors.push({ x: w.p[0] + w.n[0] * 1.5, z: w.p[2] + w.n[2] * 1.5, dx: -w.n[0], dz: -w.n[2], wall: true });
  for (const c of L.cols) if (!shyCols.has(c)) for (let i = 0; i < 2; i++) {
    const a = r() * TAU, d = (c.r ?? Math.max(c.hw, c.hd)) + 1.5; anchors.push({ x: c.x + Math.cos(a) * d, z: c.z + Math.sin(a) * d, dx: -Math.cos(a), dz: -Math.sin(a), wall: false });
  }
  if (stock.length && !L.space) for (const A of r.shuffle(anchors).slice(0, 160)) {
    if (stood >= count(0.03, 5, L.indoor ? 18 : 14)) break;
    const h = site.cast([A.x, base + 0.3, A.z], [A.dx, 0, A.dz], 5); if (!h || h.back || h.t < 0.3) continue;
    const { N, U } = frame(Math.abs(h.n[1]) < 0.7 ? h.n : [-A.dx, 0, -A.dz]), face = Math.atan2(N[0], N[2]);
    const solidWall = A.wall && MASONRY.has(h.mat) && h.mat !== 'wood';
    // a little group: one larger thing and a companion or two
    let along = 0; const group = r.int(1, 3);
    for (let g = 0; g < group; g++) {
      const kind = r.pick(stock), [rad, , how] = CLUTTER[kind];
      if (how === 'lean' && (!solidWall || g)) continue;
      if (h.mat === 'bark' && !/logs|stump/.test(kind)) continue;
      if (/rock|basalt|ice|rubble/.test(h.mat) && !/debris|cairn|stump|logs/.test(kind)) continue;
      if (/cloth/.test(h.mat) && !/sacks|logs|crate|cargo|coil|chest|bucket/.test(kind)) continue;
      if ((seen[kind] || 0) >= 4) continue;
      const off = how === 'lean' ? (kind === 'ladder' ? 0.85 : 0.36) : kind === 'cable' ? 0.5 : rad * 0.85 + 0.08;
      if (g) along += (g % 2 ? 1 : -1) * (rad + 0.75) * g;
      const x = h.p[0] + N[0] * off + U[0] * along, z = h.p[2] + N[2] * off + U[2] * along;
      if (how === 'lean' && !site.G.cast([x, base + CLUTTER[kind][1] * 0.9, z], [-N[0], 0, -N[2]], off + 0.3)) continue;
      if (stand(kind, x, z, face)) { stood++; seen[kind] = (seen[kind] || 0) + 1; } else if (!g) break;
    }
  }

  // ---- things lying about
  let flats = words(th.flat);
  if (snow > 0.5 && !L.indoor && L.ground?.a !== 'snow') flats = ['drift', ...flats.filter(f => !/fern|shrooms|tuft|bloom/.test(f))];
  if (flats.length && !L.space) for (let j = 0, t = 0, n = Math.min(count(0.015, 3, 14), new Set(flats).size * 3 + 1); j < n && t < n * 6; t++) {
    const kind = r.pick(flats); let [x, z] = anywhere(L.indoor ? -0.6 : 4);
    if (L.indoor && r() < 0.7 && L.cols.length) { const c = r.pick(L.cols), a = r() * TAU, d = (c.r ?? Math.max(c.hw, c.hd)) + r.range(0.5, 1.5); x = c.x + Math.cos(a) * d; z = c.z + Math.sin(a) * d; }
    if (kind === 'drift' && L.spots.some(s => Math.hypot(s.x - x, s.z - z) < 1.5)) continue;
    if (stand(kind, x, z, 0, kind === 'drift' ? { s: r.range(0.5, 0.9) } : {})) j++;
  }

  // ---- the wild beyond and between
  let wild = words(th.wild);
  if (snow > 0.5 && L.ground?.a !== 'snow') wild = wild.length ? ['drift', 'pebbles2', 'branch'] : [];
  if (wild.length && site.ground) for (let j = 0, t = 0, n = Math.round((th.edge === 0 ? 10 : 32) * k); j < n && t < n * 5; t++) {
    const kind = r.pick(wild), [x, z] = anywhere(L.indoor ? 0 : th.edge ?? 12), f = site.floor(x, z);
    if (!f || HARD.has(f.mat) && f.mat !== 'rubble') continue;
    if (f.path && /fern|stump|branch|reeds|debris|drift|drytuft/.test(kind)) continue;
    const C = CLUTTER[kind];
    if (C[2] !== 'flat' && (seen[kind] || 0) >= 6) continue;
    if (stand(kind, x, z, r() * TAU, { s: r.range(0.7, 1.4) })) { j++; seen[kind] = (seen[kind] || 0) + 1; }
  }
  // roots at the foot of trees, weeds at the foot of walls
  for (const i of near) if (/^(tree|pine|deadtree)/.test(i.k) && amount > 0.3) {
    const s = (Array.isArray(i.s) ? i.s[0] : i.s || 1) * (i.k === 'tree2' ? 1.25 : i.k === 'tree3' || i.k === 'deadtree' || i.k === 'pine2' ? 0.75 : 1);
    put('roots', i.x, i.y - 0.04, i.z, { s: s * 0.9, cast: false });
  }
  if (!L.indoor && moss > 0.2 && snow < 0.5) for (let i = 0, j = 0; i < walls.length && j < 20 * amount; i++) {
    const w = walls[i], x = w.p[0] + w.n[0] * 0.25 + r.range(-0.3, 0.3), z = w.p[2] + w.n[2] * 0.25 + r.range(-0.3, 0.3), f = site.floor(x, z);
    if (f && Math.abs(f.y - base) < 1 && !byDoor(x, z) && outside(L, x, z) < 6) { put(r() < 0.7 ? 'tuft' : 'drytuft', x, f.y - 0.03, z, { s: r.range(0.5, 0.9), cast: false }); j++; }
  }

  // ---- on tables
  const tops = words(th.top);
  if (tops.length) for (const t of near) if (t.k === 'table') {
    const s = t.s || 1, y = t.y + 0.81 * s, cs = Math.cos(t.ry), sn = Math.sin(t.ry);
    const used = items.filter(i => i !== t && Math.abs(i.y - y) < 0.1 && Math.hypot(i.x - t.x, i.z - t.z) < 2 * s).map(i => [i.x, i.z, i.k === '#box' ? 0.9 : 0.3]);
    for (let j = 0, n = 0, want = Math.round(r.int(1, 3) * Math.min(1, amount + 0.3)); j < 16 && n < want; j++) {
      const kind = r.pick(tops), R = TOP[kind] * 0.8, lx = r.range(-1.5, 1.5) * s, lz = r.range(-0.45, 0.45) * s;
      if (Math.abs(lx) + R * 0.7 > 1.6 * s || Math.abs(lz) + R * 0.7 > 0.55 * s) continue;
      const x = t.x + lx * cs + lz * sn, z = t.z - lx * sn + lz * cs;
      if (used.some(u => Math.hypot(u[0] - x, u[1] - z) < u[2] + R)) continue;
      used.push([x, z, R]); n++; put(kind, x, y, z, { cast: false, s: kind === 'bowl' ? 0.6 : kind === 'toolbox' || kind === 'ingots' ? 0.8 : 1 });
    }
  }

  // ---- in orbit
  if (L.id === 'orbit') {
    for (const d of near.filter(i => i.k === 'trussdeck')) for (let j = 0; j < Math.round(4 * amount); j++) {
      const x = d.x + r.range(-3.2, 3.2), z = d.z + r.range(-3.2, 3.2);
      if (Math.hypot(x, z) < 3 || !free(x, z, 1) || near.some(i => i.k === 'dish' && Math.hypot(i.x - x, i.z - z) < 2)) continue;
      taken.push([x, z, 1]); put(r.pick(stock), x, d.y, z, { s: 0.8, cast: true });
    }
    for (let j = 0; j < 14 * amount; j++) { const a = r() * TAU, d = r.range(14, 34); put('flotsam', Math.cos(a) * d, r.range(-6, 10), Math.sin(a) * d, { s: r.range(0.6, 1.6), rx: r() * 3, cast: false }); }
  }
  if (L.id === 'hull') for (let j = 0; j < 8 * amount; j++) { const [x, z] = anywhere(8), f = site.floor(x, z); if (f) put('greeble', x, f.y - 0.1, z, { s: r.range(0.8, 1.6), cast: true }); }

  // ---- crests that break up plain rooflines
  for (const i of L.indoor ? [] : items) {
    if (i.k === '#box' && i.mat === 'marble' && i.y > 5 && i.w > 4) {
      const cs = Math.cos(i.ry), sn = Math.sin(i.ry), o = i.w / 2 - 0.4;
      put('spirelet', i.x + cs * o, i.y + i.h + 0.25, i.z - sn * o, { ry: i.ry, s: 0.8, swap: { ashlar: 'marble' }, cast: true });
    }
    if (i.k === '#box' && i.mat === 'block' && i.h > 3 && i.y === 0) {
      const cs = Math.cos(i.ry), sn = Math.sin(i.ry);
      for (const [sx, sz] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const lx = sx * (i.w / 2 - 0.3), lz = sz * (i.d / 2 - 0.3); put('spirelet', i.x + lx * cs + lz * sn, i.h + 0.3, i.z - lx * sn + lz * cs, { ry: i.ry, s: 0.7, cast: true }); }
    }
  }
  return out;
}

// ---------------------------------------------------------------- contact shade on the floor
// A top-down map of how much of the sky nearby things hide from the floor.
// Returns { data: Uint8Array (255 = open), n, half }.
export function contactMap(chunks, { half = 32, n = 256, base = 0 } = {}) {
  const occ = new Float32Array(n * n), s = n / (2 * half);
  for (const { pos, idx } of chunks) for (let i = 0; i < idx.length; i += 3) {
    const a = idx[i] * 3, b = idx[i + 1] * 3, c = idx[i + 2] * 3;
    const ya = pos[a + 1] - base, yb = pos[b + 1] - base, yc = pos[c + 1] - base, lo = Math.min(ya, yb, yc), hi = Math.max(ya, yb, yc);
    if (hi < 0.12 || lo > 2.2) continue;
    const ax = (pos[a] + half) * s, az = (pos[a + 2] + half) * s, bx = (pos[b] + half) * s, bz = (pos[b + 2] + half) * s, cx = (pos[c] + half) * s, cz = (pos[c + 2] + half) * s;
    const x0 = Math.max(0, Math.floor(Math.min(ax, bx, cx))), x1 = Math.min(n - 1, Math.floor(Math.max(ax, bx, cx))), z0 = Math.max(0, Math.floor(Math.min(az, bz, cz))), z1 = Math.min(n - 1, Math.floor(Math.max(az, bz, cz)));
    if (x0 > x1 || z0 > z1) continue;
    const w = clamp(1.15 - Math.max(0, lo) * 0.45, 0, 1) * clamp((hi - 0.1) * 3, 0.3, 1);
    // walk the edges, so that upright faces mark their footprint
    const edge = (px, pz, py, qx, qz, qy) => {
      const m = Math.min(400, Math.ceil(Math.max(Math.abs(qx - px), Math.abs(qz - pz))));
      for (let j = 0; j <= m; j++) { const t = m ? j / m : 0, y = py + (qy - py) * t; if (y > 2.4) continue; const X = Math.floor(px + (qx - px) * t), Z = Math.floor(pz + (qz - pz) * t); if (X >= 0 && Z >= 0 && X < n && Z < n && occ[Z * n + X] < w) occ[Z * n + X] = w; }
    };
    edge(ax, az, ya, bx, bz, yb); edge(bx, bz, yb, cx, cz, yc); edge(cx, cz, yc, ax, az, ya);
    const det = (bx - ax) * (cz - az) - (cx - ax) * (bz - az);
    if (Math.abs(det) > 1 && lo < 2.2) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) {
      const px = x + 0.5 - ax, pz = z + 0.5 - az, u = (px * (cz - az) - (cx - ax) * pz) / det, v = ((bx - ax) * pz - px * (bz - az)) / det;
      if (u >= 0 && v >= 0 && u + v <= 1 && ya + (yb - ya) * u + (yc - ya) * v < 2.4 && occ[z * n + x] < w) occ[z * n + x] = w;
    }
  }
  const blur = (src, rad) => {
    let A = src.slice(), B = new Float32Array(n * n); const w = 1 / (2 * rad + 1);
    for (let pass = 0; pass < 2; pass++) for (const [step, line] of [[1, n], [n, 1]]) {
      for (let l = 0; l < n; l++) {
        const o = l * line; let acc = A[o] * (rad + 1);
        for (let j = 1; j <= rad; j++) acc += A[o + Math.min(n - 1, j) * step];
        for (let j = 0; j < n; j++) { B[o + j * step] = acc * w; acc += A[o + Math.min(n - 1, j + rad + 1) * step] - A[o + Math.max(0, j - rad) * step]; }
      }
      [A, B] = [B, A];
    }
    return A;
  };
  const tight = blur(occ, Math.max(1, Math.round(0.3 * s))), wide = blur(occ, Math.max(2, Math.round(1.1 * s)));
  const data = new Uint8Array(n * n);
  for (let i = 0; i < n * n; i++) data[i] = Math.round(255 * (1 - clamp(tight[i] * 0.75 + wide[i] * 0.6, 0, 0.85)));
  return { data, n, half };
}
