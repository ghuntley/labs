// The life a place has had: how worn each kind of room is, the joints in its walls,
// the marks on its surfaces, the small things left lying about and the fittings
// that break up the outline of walls and ceilings. All of it is for the eye only.
import { Mesh } from './mesh.js';
import { BEAMS, PIPED } from './house.js';
import { MATS } from './mats.js';
import { STYLES, BIOMES } from '../themes.js';
import { DIMS } from '../propdims.js';
import { rng, clamp } from '../util.js';

const PI = Math.PI;

// wear 0..1 | seams on wall, floor, ceiling, wainscot | decals on walls, on floors | clutter | fittings
const HOME = { wear: 0.22, wall: ['scuffs'], floor: ['scuffs', 'dirt'], bits: ['book', 'shoe', 'block'], n: 0.5, fit: 'home' };
const OLD = { wear: 0.7, seams: ['strips'], wall: ['crack', 'leak', 'damp', 'peel', 'scuffs'], floor: ['dirt', 'scuffs', 'damp', 'litter'], bits: ['book', 'bottle', 'can', 'scrap', 'box'], n: 1.6, fit: 'old' };
const WORK = { wear: 0.6, seams: ['formwork', 'slab'], wall: ['crack', 'leak', 'scuffs', 'rust'], floor: ['oil', 'crack2', 'dirt', 'scuffs'], bits: ['can', 'offcut', 'bolt', 'box', 'cable'], n: 1.4, fit: 'works' };
const PUB = { wear: 0.5, wall: ['scuffs', 'damp'], floor: ['scuffs', 'damp', 'dirt'], bits: ['bottle', 'can', 'cup'], n: 0.9, fit: 'pub' };
const INST = { wear: 0.25, seams: [null, null, 'tiles'], wall: ['scuffs'], floor: ['scuffs'], bits: ['scrap', 'cup', 'binder'], n: 0.5, fit: 'inst' };
const GRAND = { wear: 0.2, seams: [null, null, 'coffer'], wall: ['crack'], floor: ['scuffs'], bits: [], n: 0, fit: 'grand' };
const ROT = { wear: 1, wall: ['crack', 'crack2', 'leak', 'damp', 'peel', 'moss'], floor: ['dirt', 'crack2', 'litter', 'damp', 'leaves'], bits: ['chunk', 'chunk', 'offcut', 'scrap', 'bottle', 'can'], n: 2.4, fit: 'rot' };
const TIMBER = { wear: 0.6, wall: ['damp', 'soot'], floor: ['dirt', 'scuffs', 'damp'], bits: ['offcut', 'bottle', 'log', 'cup'], n: 1, fit: 'timber' };

export const AGE = {
  ash: { wear: 0.3, wall: ['claws'], floor: ['dirt'], bits: [], n: 0, rare: 0.025 },
  home: HOME, living: { ...HOME, seams: [null, null, null, 'moulded'] }, command: { ...HOME, wear: 0.35, seams: [null, null, null, 'moulded'], bits: ['cable', 'scrap', 'can', 'book'], n: 1.2, floor: ['scuffs', 'dirt'] },
  kitchen: { ...HOME, bits: ['cup'], n: 0.2, floor: ['scuffs', 'damp'] }, bedroom: { ...HOME, seams: ['strips'], bits: ['shoe', 'book', 'cloth'] },
  kids: { ...HOME, seams: [null, null, null, 'boards'], bits: ['block', 'block', 'ball', 'book', 'crayon'], n: 1.6 },
  study: { ...HOME, bits: ['book', 'scrap'], n: 0.8 }, empty: { ...HOME, wear: 0.5, wall: ['crack', 'scuffs', 'damp'], floor: ['dirt', 'scuffs'], bits: ['scrap', 'box'], n: 0.8 },
  foyer: { ...GRAND, seams: [null, null, 'coffer', 'moulded'], fit: 'home' },
  garage: WORK, store: { ...WORK, bits: ['box', 'can', 'scrap', 'cable'] },
  flat: OLD, studio: { ...OLD, wear: 0.85, seams: [], bits: ['scrap', 'book', 'bottle', 'can', 'tape'], n: 2.2 },
  hallway: { ...OLD, wear: 0.55, bits: ['scrap', 'can'], n: 0.5 },
  bar: PUB, club: { ...PUB, seams: ['formwork', 'slab'], fit: 'works' }, tavern: { ...TIMBER, bits: ['cup', 'bottle', 'log'] },
  diner: { ...PUB, wear: 0.35, seams: [null, null, 'tiles'], bits: ['cup'], n: 0.3, fit: 'inst' },
  tattoo: { ...PUB, bits: ['bottle', 'cup', 'scrap'] }, records: { ...PUB, wear: 0.4, bits: ['record', 'box'], fit: 'home' },
  market: { ...INST, seams: [null, 'terrazzo', 'tiles'], bits: ['can', 'box'] }, office: { ...INST, bits: ['scrap', 'binder', 'cup', 'cable'], n: 0.8 },
  lab: { ...INST, wear: 0.2, seams: ['lining', 'terrazzo', 'tiles'], bits: ['binder', 'cable', 'vial'], fit: 'lab' },
  hospital: { ...INST, wear: 0.3, seams: ['lining', null, 'tiles'], bits: ['cup', 'binder'], n: 0.3, fit: 'ward' },
  school: { ...INST, wear: 0.4, bits: ['scrap', 'book', 'crayon'], n: 0.8, fit: 'ward' },
  asylum: { ...ROT, floor: ['dirt', 'crack2', 'litter', 'damp'] }, ward: { ...OLD, seams: [], bits: ['scrap', 'book', 'cup'], n: 0.8, fit: 'ward' }, ruin: ROT,
  motel: { ...OLD, wear: 0.45, seams: [], bits: ['can', 'shoe', 'cloth'], n: 0.6 },
  museum: GRAND, library: { ...GRAND, wear: 0.3, seams: [], bits: ['book'], n: 0.7 },
  church: { ...GRAND, wear: 0.55, seams: ['ashlar', null, 'ashlar'], wall: ['crack', 'leak', 'damp'], floor: ['crack2', 'dirt'] },
  pearl: { wear: 0.1, seams: ['flags', null, 'coffer'], wall: [], floor: [], bits: [], n: 0 },
  edit: { ...INST, wear: 0.4, seams: ['acoustic'], bits: ['tape', 'cable', 'cup', 'scrap'], n: 1.2 },
  loft: { ...HOME, wear: 0.4, bits: ['book', 'can', 'cable', 'offcut'], n: 0.7, fit: 'works' },
  gym: { ...WORK, wear: 0.4, floor: ['scuffs'], bits: ['bottle', 'cloth'], n: 0.4 },
  hull: { wear: 0.9, seams: ['rivets', 'plate', 'rivets'], wall: ['rust', 'rust', 'leak'], floor: ['oil', 'damp', 'dirt'], bits: ['bolt', 'can', 'cable', 'offcut'], n: 1.2, fit: 'hull' },
  concrete: { wear: 0.5, seams: ['formwork', 'slab', 'formwork'], wall: ['crack', 'leak'], floor: ['crack2', 'damp'], bits: [], n: 0 },
  cabin: TIMBER, attic: { ...TIMBER, wear: 0.75, bits: ['box', 'book', 'offcut', 'cloth'], n: 1.5 },
  cinema: { wear: 0.3, wall: [], floor: ['litter'], bits: ['cup'], n: 0.5 },
};
export const ageOf = style => AGE[style] || HOME;

// Outdoors: wear | decals on the ground | clutter
const LANDS = {
  yard: [0.4, ['leaves', 'dirt'], ['leaf', 'pebble'], 0.25], autumn: [0.5, ['leaves', 'leaves', 'dirt'], ['twig', 'pebble', 'leaf'], 1],
  woods: [0.7, ['leaves', 'moss', 'dirt', 'tracks'], ['twig', 'pebble', 'stone', 'cone', 'leaf'], 1.2], winter: [0.5, ['tracks', 'dirt'], ['twig', 'stone'], 0.5],
  alaska: [0.7, ['moss', 'dirt', 'tracks'], ['pebble', 'stone', 'twig', 'cone'], 1.2], swamp: [0.9, ['moss', 'damp', 'leaves'], ['twig', 'log'], 0.8],
  desert: [0.7, ['dirt', 'tracks'], ['pebble', 'stone', 'twig'], 1], pines: [0.7, ['dirt', 'leaves', 'tracks'], ['pebble', 'cone', 'twig', 'stone'], 1],
  beach: [0.6, ['tracks', 'damp'], ['shell', 'twig', 'pebble'], 0.8], field: [0.6, ['dirt', 'tracks'], ['pebble', 'stone', 'twig'], 0.6],
  park: [0.4, ['leaves', 'litter'], ['leaf', 'twig', 'pebble'], 0.5], ruins: [0.9, ['moss', 'dirt'], ['chunk', 'stone', 'pebble', 'pebble'], 0.8],
  dream: [0.3, [], ['pebble'], 0.3], ashland: [0.6, ['soot', 'crack2'], ['chunk', 'stone'], 0.8],
  la: [0.6, ['oil', 'crack2', 'litter', 'dirt', 'dirt', 'grate', 'oil'], ['can', 'scrap', 'cup', 'butt'], 0.8], nyc: [0.7, ['oil', 'crack2', 'litter', 'damp', 'dirt', 'grate', 'litter'], ['can', 'scrap', 'cup', 'butt', 'leaf'], 1],
  town: [0.5, ['oil', 'crack2', 'leaves', 'grate'], ['scrap', 'leaf', 'can'], 0.6], euro: [0.6, ['damp', 'leaves', 'moss', 'grate', 'dirt'], ['leaf', 'pebble', 'scrap'], 0.5],
  road: [0.6, ['crack2', 'oil', 'tracks', 'dirt'], ['pebble', 'can', 'twig'], 0.7], docks: [0.9, ['oil', 'rust', 'crack2', 'damp', 'tracks'], ['bolt', 'offcut', 'can', 'cable'], 1],
  colonial: [0.8, ['tracks', 'dirt', 'damp'], ['pebble', 'twig', 'offcut', 'stone'], 1],
};
export const landAge = b => (LANDS[b] || LANDS.yard)[0];

// The colour a surface gives back to the light that strikes it.
export function albedoOf(d) {
  const m = d && MATS[d[0]]; if (!m) return [0.2, 0.2, 0.2];
  let t = [1, 1, 1];
  if (d[1]) { const h = d[1].length === 4 ? d[1].slice(1).replace(/./g, '$&$&') : d[1].slice(1), n = parseInt(h, 16); t = [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255].map(v => v * v * 2); }
  return m.avg.map((v, i) => Math.min(0.8, v * t[i] * (d[2] || 1)));
}

// ------------------------------------------------------------------ decals
export const DECALS = ['crack', 'crack2', 'leak', 'damp', 'scuffs', 'dirt', 'oil', 'leaves', 'litter', 'moss', 'grate', 'tracks', 'peel', 'rust', 'soot', 'claws'];
// size in metres, opacity, roughness, 1 for a stain that darkens the surface beneath
const LOOK = {
  crack: [1.8, 0.6, 0.9, 1], crack2: [2.2, 0.45, 0.9, 1], leak: [2.2, 1, 0.8, 1], damp: [1.8, 0.8, 0.6, 1], scuffs: [1.5, 0.9, 0.8, 1], dirt: [2.6, 0.7, 0.9, 1],
  oil: [1.6, 0.85, 0.15, 0], leaves: [1.8, 1, 0.8, 0], litter: [1.5, 1, 0.7, 0], moss: [1.6, 0.8, 0.95, 0], grate: [0.9, 1, 0.5, 0], tracks: [2.2, 0.6, 0.8, 1],
  peel: [1.3, 0.85, 0.9, 0], rust: [1.8, 0.9, 0.9, 0], soot: [2.2, 1, 0.95, 1], claws: [1.7, 1, 0.8, 1],
};
const HANGS = new Set(['leak', 'rust']); // run down from the top

export class Decals {
  constructor() { this.chunks = new Map(); this.count = 0; }
  at(x, z, stain) { const k = Math.floor(x / 24) + ',' + Math.floor(z / 24) + ',' + stain; let m = this.chunks.get(k); if (!m) { this.chunks.set(k, m = new Mesh(128)); m.pass = stain ? 2 : 1; } return m; }
  // centre c, half axes u (right) and v (up the picture)
  put(kind, c, u, v, n, alpha = 1, tint) {
    const i = DECALS.indexOf(kind), L = LOOK[kind]; if (i < 0) return;
    const m = this.at(c[0], c[2], L[3]); m.set(null, '#ffffff');
    if (tint) { const e = q => Math.min(255, Math.round(Math.sqrt(q / 2) * 255)); m.cr = e(tint[0]); m.cg = e(tint[1]); m.cb = e(tint[2]); }
    m.rough = L[2] * 255; m.ao = clamp(L[1] * alpha, 0, 1);
    const e = 0.004, u0 = (i % 4) / 4 + e, v0 = ((i / 4) | 0) / 4 + e, s = 0.25 - 2 * e;
    const P = (a, b, s1, t1) => m.v(c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b, c[2] + u[2] * a + v[2] * b, n[0], n[1], n[2], u0 + s1 * s, v0 + t1 * s);
    m.quadI(P(-1, -1, 0, 1), P(1, -1, 1, 1), P(1, 1, 1, 0), P(-1, 1, 0, 0)); this.count++;
  }
  floor(kind, x, y, z, size, rot, alpha, tint) { const c = Math.cos(rot) * size / 2, s = Math.sin(rot) * size / 2; this.put(kind, [x, y + 0.006, z], [c, 0, s], [s, 0, -c], [0, 1, 0], alpha, tint); }
  ceil(kind, x, y, z, size, rot, alpha) { const c = Math.cos(rot) * size / 2, s = Math.sin(rot) * size / 2; this.put(kind, [x, y - 0.006, z], [c, 0, s], [-s, 0, c], [0, -1, 0], alpha); }
  wall(kind, x, y, z, nx, nz, w, h, alpha, off = 0.006, flip = false) { const k = (flip ? -1 : 1) * w / 2; this.put(kind, [x + nx * off, y, z + nz * off], [nz * k, 0, -nx * k], [0, h / 2, 0], [nx, 0, nz], alpha); }
}

// ------------------------------------------------------------------ small things
const MUTED = ['#6a3a30', '#34506a', '#4a5a3a', '#7a6a40', '#5a4a5a', '#8a8478', '#3a3a3a'];
const TOY = ['#a83a2a', '#2a5a9a', '#c8a02a', '#3a7a4a'];
function chunk(m, R, s, flat = 0.6) {
  // an irregular lump: a squat ring of points drawn to a rough crown
  const n = 6, base = [], mid = [], h = s * flat;
  for (let i = 0; i < n; i++) { const a = i / n * PI * 2 + R() * 0.5, r = s * R.range(0.7, 1.1); base.push([Math.cos(a) * r, -0.01, Math.sin(a) * r]); mid.push([Math.cos(a) * r * 0.75, h * R.range(0.5, 0.9), Math.sin(a) * r * 0.75]); }
  const top = [R.range(-0.2, 0.2) * s, h, R.range(-0.2, 0.2) * s];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, o = [base[i][0] + base[j][0], s * 0.5, base[i][2] + base[j][2]]; m.face(base[i], base[j], mid[j], mid[i], o); m.face3(mid[i], mid[j], top, [0, 1, 0]); }
}
const BITS = {
  book(m, R) { const k = R.int(1, 3); let y = 0; for (let i = 0; i < k; i++) { const w = R.range(0.08, 0.11), d = R.range(0.11, 0.15), h = R.range(0.025, 0.05); m.at(R.range(-0.02, 0.02), y, 0, R.range(-0.5, 0.5)); m.set(null, R.pick(MUTED), { rough: 0.6 }); m.box(-w, 0, -d, w, h, d); m.set(null, '#a89e88', { rough: 0.9 }); m.box(-w + 0.006, 0.005, -d + 0.006, w + 0.002, h - 0.005, d - 0.006, 12); m.pop(); y += h; } },
  binder(m, R) { m.set(null, R.pick(['#2a3a5a', '#5a2a2a', '#3a3a3a', '#8a7a5a']), { rough: 0.5 }); m.box(-0.14, 0, -0.16, 0.14, 0.06, 0.16); m.set(null, '#9a968a'); m.box(-0.13, 0.008, -0.15, 0.142, 0.052, 0.15, 12); },
  shoe(m, R) { m.set(null, R.pick(['#3a2a20', '#222222', '#6a5a4a', '#5a3030']), { rough: 0.5 }); for (const s of [-1, 1]) { m.at(s * 0.08, 0, R.range(-0.05, 0.05), R.range(-0.4, 0.4)); m.box(-0.045, 0, -0.13, 0.045, 0.06, 0.13); m.box(-0.04, 0.06, -0.13, 0.04, 0.11, -0.02); m.pop(); } },
  block(m, R) { for (let i = R.int(2, 5); i > 0; i--) { m.set(null, R.pick(TOY), { rough: 0.5 }); m.at(R.range(-0.25, 0.25), 0, R.range(-0.25, 0.25), R() * 3); m.box(-0.03, 0, -0.03, 0.03, 0.06, 0.03); m.pop(); } },
  ball(m, R) { const r = R.range(0.06, 0.12); m.set(null, R.pick(TOY), { rough: 0.4 }); m.sphere(0, r, 0, r, 10); },
  crayon(m, R) { for (let i = 0; i < 5; i++) { m.set(null, R.pick(TOY)); m.at(R.range(-0.15, 0.15), 0, R.range(-0.15, 0.15), R() * 3); m.box(-0.006, 0, -0.045, 0.006, 0.012, 0.045); m.pop(); } },
  cloth(m, R) { m.set('cloth', R.pick(MUTED)); m.sphere(0, 0, 0, 0.22, 8, 0.3); m.sphere(0.12, 0, 0.08, 0.14, 6, 0.35); },
  bottle(m, R, lie = R() < 0.5) { m.set(null, R.pick(['#1e3a22', '#3a2210', '#4a5a50']), { rough: 0.12 }); if (lie) m.at(0, 0.035, -0.12, 0, 1, PI / 2); m.cyl(0, 0, 0, 0.035, 0.035, 0.17, 8, 0); m.cyl(0, 0.17, 0, 0.035, 0.013, 0.05, 8, 0); m.cyl(0, 0.22, 0, 0.013, 0.013, 0.07, 6); if (lie) m.pop(); },
  can(m, R) { m.set(null, R.pick(['#8a2a24', '#8a8c90', '#2a4a7a', '#6a6a3a']), { rough: 0.35, metal: 0.7 }); const lie = R() < 0.6; if (lie) m.at(0, 0.033, -0.06, 0, 1, PI / 2); m.cyl(0, 0, 0, 0.033, 0.033, 0.12, 8, 3); if (lie) m.pop(); },
  cup(m, R) { m.set(null, R.pick(['#a89a88', '#7a3a30', '#b0aca4']), { rough: 0.6 }); const lie = R() < 0.5; if (lie) m.at(0, 0.04, -0.06, 0, 1, PI / 2 - 0.1); m.cyl(0, 0, 0, 0.03, 0.042, 0.12, 8, 2); if (lie) m.pop(); },
  vial(m, R) { for (let i = 0; i < 3; i++) { m.set(null, '#8aa0a8', { rough: 0.1 }); m.cyl(i * 0.05, 0, R.range(-0.04, 0.04), 0.015, 0.015, 0.1, 6); } },
  scrap(m, R) { for (let i = R.int(2, 4); i > 0; i--) { m.set(null, R.pick(['#8a8272', '#7a7060', '#6e6a60']), { rough: 0.95 }); m.at(R.range(-0.3, 0.3), 0, R.range(-0.3, 0.3), R() * 3); if (R() < 0.5) chunk(m, R, 0.035, 1.4); else m.face([-0.06, 0.004, -0.05], [0.06, 0.004, -0.04], [0.05, 0.02, 0.05], [-0.05, 0.008, 0.05], [0, 1, 0]); m.pop(); } },
  box(m, R) { const w = R.range(0.12, 0.22), h = R.range(0.12, 0.3), d = R.range(0.12, 0.2); m.set(null, '#7a6044', { rough: 0.9 }); m.box(-w, 0, -d, w, h, d); m.set(null, '#8a7454', { rough: 0.5 }); m.box(-w - 0.002, h - 0.04, -0.02, w + 0.002, h + 0.002, 0.02); },
  tape(m, R) { for (let i = R.int(1, 4), y = 0; i > 0; i--, y += 0.026) { m.set(null, '#1a1a1a', { rough: 0.4 }); m.at(0, y, 0, R.range(-0.6, 0.6)); m.box(-0.095, 0, -0.052, 0.095, 0.025, 0.052); m.pop(); } },
  record(m, R) { m.set(null, R.pick(MUTED)); m.box(-0.155, 0, -0.155, 0.155, 0.008, 0.155); m.set(null, '#111111', { rough: 0.3 }); m.cyl(0.08, 0.008, 0.03, 0.15, 0.15, 0.004, 14); },
  offcut(m, R) { for (let i = R.int(1, 3); i > 0; i--) { m.set('planks', '#7a6a58', { gain: 1.3 }); const l = R.range(0.15, 0.45), w = R.range(0.03, 0.06); m.at(R.range(-0.2, 0.2), (i - 1) * 0.012, R.range(-0.2, 0.2), R() * 3); m.box(-l, 0, -w, l, 0.025, w); m.pop(); } },
  log(m, R) { m.set('bark'); for (let i = 0; i < 3; i++) m.tube([[-0.25, 0.06 + (i === 2 ? 0.1 : 0), (i - 0.5) * 0.13 * (i === 2 ? 0 : 1)], [0.25, 0.06 + (i === 2 ? 0.1 : 0), (i - 0.5) * 0.13 * (i === 2 ? 0 : 1) + 0.02]], 0.06, 6); },
  bolt(m, R) { m.set(null, '#5a5650', { rough: 0.5, metal: 0.8 }); for (let i = 0; i < 6; i++) m.cyl(R.range(-0.25, 0.25), 0, R.range(-0.25, 0.25), 0.012, 0.012, 0.012, 5); },
  cable(m, R) { m.set(null, '#161616', { rough: 0.5 }); const pts = []; let a = R() * 6, x = 0, z = 0; for (let i = 0; i < 12; i++) { pts.push([x, 0.012, z]); a += R.range(-0.2, 0.9); x += Math.cos(a) * 0.14; z += Math.sin(a) * 0.14; } m.tube(pts, 0.011, 4); },
  chunk(m, R) { m.set('concrete', '#8a847a', { gain: 1.8 }); for (let i = R.int(3, 6); i > 0; i--) { m.at(R.range(-0.35, 0.35), 0, R.range(-0.35, 0.35), R() * 3); chunk(m, R, R.range(0.03, 0.11), 0.8); m.pop(); } },
  pebble(m, R) { m.set(null, R.pick(['#8a8478', '#7c766a', '#948a7a', '#857c70']), { rough: 0.9 }); for (let i = R.int(2, 5); i > 0; i--) { m.at(R.range(-0.6, 0.6), 0, R.range(-0.6, 0.6), R() * 3); chunk(m, R, R.range(0.02, 0.05), 0.5); m.pop(); } },
  stone(m, R) { m.set('rock', '#a09888', { gain: 1.4 }); chunk(m, R, R.range(0.1, 0.22), R.range(0.45, 0.7)); },
  twig(m, R) { m.set(null, '#5e4c3a', { rough: 0.9 }); const l = R.range(0.2, 0.5); m.tube([[-l, 0.015, 0], [0, 0.03, 0.04], [l, 0.015, -0.03]], [0.018, 0.014, 0.006], 4); m.tube([[0, 0.03, 0.04], [l * 0.5, 0.02, 0.25]], [0.009, 0.004], 3); },
  cone(m, R) { m.set(null, '#4a3220', { rough: 0.9 }); for (let i = 0; i < 3; i++) { m.at(R.range(-0.4, 0.4), 0.03, R.range(-0.4, 0.4), R() * 3, 1, 0, PI / 2); m.sphere(0, 0, 0, 0.03, 6, 1.7); m.pop(); } },
  leaf(m, R) { for (let i = 0; i < 6; i++) { m.set(null, R.pick(['#7a4a1a', '#8a6a22', '#5a3418', '#6a2a14']), { rough: 0.8 }); m.at(R.range(-0.5, 0.5), 0.01, R.range(-0.5, 0.5), R() * 6); m.face3([-0.05, 0, 0], [0, 0.012, 0.03], [0.05, 0.005, 0], [0, 1, 0]); m.face3([-0.05, 0, 0], [0.05, 0.005, 0], [0, 0.012, -0.03], [0, 1, 0]); m.pop(); } },
  shell(m, R) { m.set(null, R.pick(['#b8aa98', '#a89888', '#c0b8b0']), { rough: 0.5 }); for (let i = 0; i < 4; i++) { m.at(R.range(-0.4, 0.4), 0, R.range(-0.4, 0.4)); chunk(m, R, R.range(0.015, 0.035), 0.5); m.pop(); } },
  butt(m, R) { m.set(null, '#a87a48'); for (let i = 0; i < 5; i++) { m.at(R.range(-0.3, 0.3), 0, R.range(-0.3, 0.3), R() * 3); m.box(-0.015, 0, -0.004, 0.015, 0.008, 0.004); m.pop(); } },
};

// ------------------------------------------------------------------ fittings on walls and ceilings
// Each works in wall space: x along the wall, y up, z out into the room.
function outlet(m, x, y, col = '#cfc8b8', sw = false) { m.set(null, col, { rough: 0.4 }); m.box(x - 0.036, y - 0.058, 0, x + 0.036, y + 0.058, 0.008, 16); m.set(null, sw ? col : '#2a2826', { rough: 0.5 }); if (sw) m.box(x - 0.007, y - 0.015, 0.008, x + 0.007, y + 0.015, 0.02, 16); else for (const s of [-1, 1]) m.box(x - 0.012, y + s * 0.02 - 0.01, 0.008, x + 0.012, y + s * 0.02 + 0.01, 0.011, 16); }
function vent(m, x, y, w = 0.5, h = 0.25, col = '#a8a69e') {
  m.set(null, '#141414', { rough: 1 }); m.box(x - w / 2, y, 0, x + w / 2, y + h, 0.006, 16);
  m.set(null, col, { rough: 0.5, metal: 0.3 }); const t = 0.025;
  m.box(x - w / 2 - t, y - t, 0, x + w / 2 + t, y, 0.02, 16); m.box(x - w / 2 - t, y + h, 0, x + w / 2 + t, y + h + t, 0.02, 16);
  m.box(x - w / 2 - t, y, 0, x - w / 2, y + h, 0.02, 16); m.box(x + w / 2, y, 0, x + w / 2 + t, y + h, 0.02, 16);
  for (let v = y + 0.015; v < y + h - 0.02; v += 0.035) m.quad([x - w / 2, v, 0.018], [w, 0, 0], [0, 0.025, -0.012]);
}
function conduit(m, x, h, col = '#5e6060') {
  m.set(null, col, { rough: 0.6, metal: 0.3 }); m.cyl(x, 0, 0.03, 0.014, 0.014, h, 6, 0);
  m.box(x - 0.06, 1.2, 0, x + 0.06, 1.34, 0.06, 16); for (let y = 0.6; y < h; y += 1.1) m.box(x - 0.03, y, 0, x + 0.03, y + 0.02, 0.048, 16);
}
function extinguisher(m, x) {
  m.set(null, '#8a1a14', { rough: 0.35 }); m.cyl(x, 0.75, 0.1, 0.07, 0.07, 0.42, 10, 3); m.sphere(x, 1.17, 0.1, 0.07, 8, 0.6);
  m.set(null, '#1a1a1a', { rough: 0.5 }); m.cyl(x, 1.2, 0.1, 0.02, 0.02, 0.07, 6); m.box(x - 0.01, 1.26, 0.08, x + 0.1, 1.28, 0.12, 0); m.tube([[x, 1.24, 0.1], [x + 0.1, 1.2, 0.12], [x + 0.1, 0.9, 0.12]], 0.01, 4);
  m.box(x - 0.04, 0.95, 0, x + 0.04, 1.05, 0.04, 16);
}
function pipeRun(m, len, y, r, col, o = 0.1) {
  m.set(null, col, { rough: 0.6, metal: 0.3 }); m.tube([[0, y, o], [len, y, o]], r, 8);
  for (let x = 0.7; x < len; x += 2.2) { m.tube([[x, y, o], [x + 0.05, y, o]], r * 1.35, 8); m.box(x + 0.3, y - 0.015, 0, x + 0.33, y + 0.015, o, 16); }
}
function swag(m, len, y, sag, col = '#151515') { // a cable drooping between hooks
  m.set(null, col, { rough: 0.6 }); const n = Math.max(1, Math.round(len / 2.5)), pts = [];
  for (let i = 0; i <= n * 6; i++) { const t = i / 6; pts.push([t / n * len, y - Math.sin((t % 1) * PI) * sag, 0.03]); }
  m.tube(pts, 0.01, 4);
}
function shelfRun(m, x, y, w, R) {
  m.set('wood', '#6a4a30', { gain: 1.2 }); m.box(x - w / 2, y, 0, x + w / 2, y + 0.03, 0.24, 16);
  m.set(null, '#2a2a2a', { metal: 0.6, rough: 0.5 }); for (const s of [-0.35, 0.35]) m.box(x + s * w - 0.01, y - 0.15, 0, x + s * w + 0.01, y, 0.16, 16);
  for (let u = x - w / 2 + 0.08; u < x + w / 2 - 0.08; u += R.range(0.09, 0.2)) { if (R() < 0.3) continue; m.at(u, y + 0.03, 0.12, R() * 3); R() < 0.6 ? BITS.bottle(m, R, false) : (m.set(null, R.pick(MUTED)), m.cyl(0, 0, 0, 0.05, 0.05, R.range(0.08, 0.16), 8)); m.pop(); }
}

// ------------------------------------------------------------------ laying it all out
const sidesOf = r => [[r.x0, r.z0, 1, 0, r.w, 0, 1], [r.x0, r.z1, 1, 0, r.w, 0, -1], [r.x0, r.z0, 0, 1, r.d, 1, 0], [r.x1, r.z0, 0, 1, r.d, -1, 0]];

// Returns meshes of decals and of small things. `at(x,z)` gives the static mesh for fittings; `taken` lists wall spots already used;
// `busy` lists places on the floor that play needs kept clear.
export function dress(L, q, at, land, taken = [], busy = []) {
  const R = rng(L.w * 7919 + L.h * 31 + L.rooms.length), D = new Decals(), bits = new Map();
  const dk = q.decals ?? 1, ck = (q.detail ?? 1) * (q.clutter ?? 1), fk = q.detail ?? 1;
  const bit = (kind, x, y, z, s = 1, wear = 0.5) => {
    const k = Math.floor(x / 20) + ',' + Math.floor(z / 20); let m = bits.get(k);
    if (!m) { m = new Mesh(1024); if (q.surf) m.shaped(wear); bits.set(k, m); }
    if (m.shell) m.age(wear);
    m.at(x, y, z, R() * 6.283, s); BITS[kind](m, R); m.pop();
  };
  const propsIn = new Map();
  for (const p of L.props) { if (p.cover || p.far) continue; const i = L.at(p.x, p.z); if (i < 0) continue; let a = propsIn.get(i); if (!a) propsIn.set(i, a = []); a.push(p); }
  const rad = p => { const d = DIMS[p.name]; return d ? Math.max(d[3] - d[0], d[5] - d[2]) * p.s / 2 : 0.3; };
  const kept = (x, z, m = 0) => (L.keep || []).some(k => Math.hypot(k.x - x, k.z - z) < k.r * 0.7 + m) || busy.some(k => Math.hypot(k.x - x, k.z - z) < k.r + m);

  for (const r of L.rooms) {
    if (r.out || r.void || r.ramp || r.own || r.open || r.hidden || r.round) continue;
    const S = STYLES[r.style]; if (!S) continue;
    const A = ageOf(r.style), here = propsIn.get(r.i) || [], area = r.w * r.d, ash = r.style === 'ash';
    const solidBehind = (x, z, nx, nz) => { const o = L.roomAt(x - nx * 0.5, z - nz * 0.5); return !o || o.out; };
    const wallFree = (x, z, ax, az, nx, nz, half, y0, y1) => {
      for (let u = -half; u <= half + 1e-3; u += Math.max(0.25, half / 2)) { const px = x + ax * u, pz = z + az * u; if (!solidBehind(px, pz, nx, nz) || L.at(px + nx * 0.5, pz + nz * 0.5) !== r.i) return false; }
      if (r.wins?.some(w => Math.hypot(w.x - x, w.z - z) < half + 1.0)) return false;
      if (taken.some(t => Math.hypot(t.x - x, t.z - z) < half + t.r)) return false;
      for (const p of here) { const d = DIMS[p.name]; if (!d) continue; const top = p.y + d[4] * p.s - r.y, bot = p.y - r.y; if (top < y0 || bot > y1) continue; if (Math.hypot(p.x - x, p.z - z) < half + Math.min(rad(p), 1.5) * 0.9) return false; }
      return true;
    };
    const strength = clamp(0.5 + A.wear * 0.7, 0, 1), rate = (A.rare ?? 0.5 + A.wear * 1.3) * dk;
    const low = S.wains ? 1.05 : S.trim ? 0.16 : 0.02;

    // marks on the floor
    if (A.floor.length && !r.isDoor) for (let i = Math.round(area / 14 * rate + R() * 0.8); i > 0; i--) {
      const kind = R.pick(A.floor), size = Math.min(LOOK[kind][0] * R.range(0.7, 1.3), Math.min(r.w, r.d) - 0.2); if (size < 0.6) continue;
      const h = size / 2, x = R.range(r.x0 + h, r.x1 - h), z = R.range(r.z0 + h, r.z1 - h);
      if (L.at(x - h * 0.7, z - h * 0.7) !== r.i || L.at(x + h * 0.7, z + h * 0.7) !== r.i) continue;
      if (here.some(p => p.name === 'rug' && Math.hypot(p.x - x, p.z - z) < rad(p) + h * 0.5)) continue;
      D.floor(kind, x, r.y, z, size, R() * 6.283, strength * R.range(0.5, 0.9));
    }
    // feet wear a path through every doorway
    if (r.isDoor && !ash && dk > 0.4 && R() < 0.4 + A.wear) D.floor(A.wear > 0.5 ? 'dirt' : 'scuffs', r.cx, r.y, r.cz, Math.min(1.8, Math.max(r.w, r.d)), R() * 6.283, strength * 0.8);
    if (r.isDoor) continue;

    for (const [x0, z0, ax, az, len, nx, nz] of sidesOf(r)) {
      // marks on the walls
      if (A.wall.length) for (let i = Math.floor(len / 5 * rate + R()); i > 0; i--) {
        const kind = R.pick(A.wall), size = Math.min(LOOK[kind][0] * R.range(0.7, 1.25), r.h - low - 0.2, len - 0.4); if (size < 0.6) continue;
        const h = size / 2, t = R.range(h + 0.1, len - h - 0.1), x = x0 + ax * t, z = z0 + az * t;
        const y = HANGS.has(kind) ? r.h - h - (S.trim ? 0.12 : 0) : kind === 'scuffs' ? low + h * 0.8 : kind === 'moss' ? low + h : clamp(R.range(1.0, 2.0), low + h, r.h - h - 0.1);
        if (y - h < low - 0.2 || !wallFree(x, z, ax, az, nx, nz, h * 0.6, y - h * 0.3, y + h)) continue;
        D.wall(kind, x, r.y + y, z, nx, nz, size, size, strength * R.range(0.6, 1) * (kind === 'scuffs' ? clamp(A.wear * 1.8, 0.4, 1) : 1), 0.006, R() < 0.5);
      }
      // things left along the foot of the wall
      if (A.bits.length && !r.empty) for (let i = Math.floor(len / 4 * A.n * ck + R()); i > 0; i--) {
        const t = R() < 0.4 ? (R() < 0.5 ? R.range(0.3, 1.2) : len - R.range(0.3, 1.2)) : R.range(0.3, len - 0.3), off = R.range(0.25, 0.4) + R() * R() * 1.2;
        const x = x0 + ax * t + nx * off, z = z0 + az * t + nz * off;
        if (L.at(x, z) !== r.i || !solidBehind(x0 + ax * t, z0 + az * t, nx, nz) || kept(x, z)) continue;
        if (r.doors.some(d => Math.hypot(d.x - x, d.z - z) < Math.max(d.w, d.d) / 2 + 1.0)) continue;
        if (here.some(p => p.y - r.y < 0.5 && Math.hypot(p.x - x, p.z - z) < rad(p) * 0.8 + 0.2)) continue;
        bit(R.pick(A.bits), x, r.y, z, 1, A.wear);
      }
      if (fk > 0 && A.fit && !r.empty && len >= 3) fittings(at(x0 + ax * len / 2, z0 + az * len / 2), A, S, r, R, fk, { x0, z0, ax, az, len, nx, nz, wallFree });
    }
    // stains spreading over old ceilings
    if (A.wear > 0.5 && !ash && r.h < 6) for (let i = Math.floor(area / 45 * rate * 0.7 + R() * 0.7); i > 0; i--) {
      const size = Math.min(R.range(1.6, 3), Math.min(r.w, r.d) - 0.4), h = size / 2; if (size < 0.8) continue;
      D.ceil(R() < 0.75 ? 'damp' : 'crack', R.range(r.x0 + h, r.x1 - h), r.y + r.h, R.range(r.z0 + h, r.z1 - h), size, R() * 6.283, strength * 0.55);
    }
    if (fk > 0 && A.fit && !r.empty && !r.corr && r.w >= 5 && r.d >= 5) overhead(at(r.cx, r.cz), A, S, r, R, fk, here);
  }
  // soot around fires
  const hearth = r => (propsIn.get(r.i) || []).some(p => p.name === 'fireplace');
  for (const f of L.fx) if (f.k === 'fire') { const r = L.roomAt(f.x, f.z); if (r && !r.out && !r.own && !hearth(r)) D.floor('soot', f.x, r.y, f.z, 1.6 * Math.max(0.8, f.s), R() * 6, 0.8); else if (r?.out) D.floor('soot', f.x, (land ? land.height(f.x, f.z) : 0) + 0.01, f.z, 2.6 * f.s, R() * 6, 0.9); }

  // ---- outdoors
  const out = L.rooms.find(r => r.out);
  if (out) {
    const [wear, kinds, stuff, n] = LANDS[out.biome] || LANDS.yard, B = BIOMES[out.biome] || {}, St = L.street, H = L.house;
    const ground = (x, z) => {
      if (St && !land) return St.road && Math.abs(x - St.cx) < St.road ? 0.015 : 0.006;
      if (St && land && St.road && Math.abs(x - St.cx) < St.road && B.ground[0] !== 'dirt') return 0.015;
      if (H) for (const p of L.patches || []) if (!p.soft && x > p.x0 && x < p.x1 && z > p.z0 && z < p.z1) return 0.015;
      return land ? land.height(x, z) - 0.004 : -0.01;
    };
    const open = (x, z) => { const r = L.roomAt(x, z); if (!r || !r.out) return false; if (L.waterX && x > (land ? land.shore(z) : L.waterX) - 3) return false; if (H && x > H.x0 - 1 && x < H.x1 + 1 && z > H.z0 - 1 && z < H.porch.z1 + 0.5) return false; return true; };
    const blocked = (x, z, m) => L.blocks.some(b => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m);
    const area = Math.min(out.w * out.d, 9000);
    const spot = () => {
      if (St) return [St.cx + R.range(-St.half, St.half), R.range(6, L.h - 6)];
      if (L.trail?.length && R() < 0.75) { const [a, b] = R.pick(L.trail), t = R(), o = R.range(-9, 9), l = Math.hypot(b.x - a.x, b.z - a.z) || 1; return [a.x + (b.x - a.x) * t - (b.z - a.z) / l * o, a.z + (b.z - a.z) * t + (b.x - a.x) / l * o]; }
      return [R.range(out.x0 + 2, out.x1 - 2), R.range(out.z0 + 2, out.z1 - 2)];
    };
    if (kinds.length) for (let i = Math.min(120, area / (St ? 40 : 60) * dk); i > 0; i--) {
      let kind = R.pick(kinds), [x, z] = spot();
      const onRoad = St && St.road && Math.abs(x - St.cx) < St.road;
      if (St && !B.rural && St.road) {
        if (kind === 'grate') { x = St.cx + (R() < 0.5 ? -1 : 1) * 1.6; if (R() < 0.6) continue; }
        else if (kind === 'oil' || kind === 'crack2') x = St.cx + R.range(-St.road + 1, St.road - 1);
        else if (onRoad && kind !== 'damp') x = St.cx + Math.sign(x - St.cx || 1) * R.range(St.road + 0.8, St.half - 0.6);
      } else if (kind === 'grate' && R() < 0.7) continue;
      if (!open(x, z)) continue;
      const size = LOOK[kind][0] * (kind === 'grate' ? 1 : R.range(0.8, St ? 1.3 : 1.6));
      if (St && St.road && Math.abs(Math.abs(x - St.cx) - St.road) < size * 0.4) continue; // not across the kerb
      D.floor(kind, x, ground(x, z) + (land ? 0.012 : 0.004), z, size, R() * 6.283, R.range(0.6, 1) * (0.5 + wear * 0.6));
    }
    // oil where cars stand
    if (St && dk > 0.4) for (const p of L.props) if (/^(sedan|wagon|truck|bronco|bus)$/.test(p.name) && R() < 0.6) D.floor('oil', p.x + R.range(-0.3, 0.3), ground(p.x, p.z) + 0.004, p.z + R.range(-1, 1.5), R.range(1.2, 2), R() * 6, 0.9);
    for (let i = Math.min(320, area / (St ? 14 : 24) * n * ck); i > 0; i--) {
      let [x, z] = spot();
      if (St && St.road && !B.rural) x = St.cx + (R() < 0.5 ? -1 : 1) * (R() < 0.6 ? St.road - R.range(0.15, 0.5) : St.half - R.range(0.1, 0.6)); // gathered in the gutter and against walls
      if (!open(x, z) || kept(x, z, 0.5) || blocked(x, z, 0.2)) continue;
      const kind = R.pick(stuff);
      if ((kind === 'stone' || kind === 'log') && L.trail?.some(([a, b]) => segD(x, z, a, b) < 1.5)) continue;
      bit(kind, x, ground(x, z), z, R.range(0.8, 1.3), wear);
    }
  }
  return { decals: [...D.chunks.values()], count: D.count, bits: [...bits.values()] };
}
function segD(px, pz, a, b) { const dx = b.x - a.x, dz = b.z - a.z, t = clamp(((px - a.x) * dx + (pz - a.z) * dz) / (dx * dx + dz * dz || 1), 0, 1); return Math.hypot(px - a.x - dx * t, pz - a.z - dz * t); }

function fittings(m, A, S, r, R, fk, W) {
  const { x0, z0, ax, az, len, nx, nz, wallFree } = W, yaw = Math.atan2(nx, nz);
  if (m.shell) { m.built = 32; m.age(A.wear); }
  const off = S.wains ? 0.015 : 0;
  // find a clear place and build there
  const place = (half, y0, y1, make, tries = 6, o = 0) => {
    for (let i = 0; i < tries; i++) {
      const t = R.range(half + 0.4, len - half - 0.4); if (len < half * 2 + 0.8) return false;
      const x = x0 + ax * t, z = z0 + az * t; if (!wallFree(x, z, ax, az, nx, nz, half, y0, y1)) continue;
      m.at(x + nx * o, r.y, z + nz * o, yaw); make(); m.pop(); return true;
    }
    return false;
  };
  // a run along the whole wall, only where the wall is unbroken
  const whole = (y0, y1) => wallFree(x0 + ax * len / 2, z0 + az * len / 2, ax, az, nx, nz, len / 2 - 0.3, y0, y1);
  const along = make => { const sx = nz, sz = -nx, s = sx * ax + sz * az > 0 ? 0 : len; m.at(x0 + ax * s, r.y, z0 + az * s, yaw); make(); m.pop(); };
  const top = r.h, many = fk > 0.6;
  switch (A.fit) {
    case 'home': case 'old': {
      const col = A.fit === 'old' ? '#a89c80' : '#d0cabc';
      for (let i = 0; i < Math.ceil(len / 6); i++) place(0.1, 0.2, 0.5, () => outlet(m, 0, 0.32, col), 4, off);
      if (R() < 0.35) place(0.3, 0.15, 0.5, () => vent(m, 0, 0.2, 0.36, 0.16, col), 4, off);
      if (A.fit === 'old' && many && R() < 0.5) place(0.15, 0, top, () => { m.set(null, '#5a4a3c', { rough: 0.6, metal: 0.4 }); m.cyl(0, 0, 0.07, 0.035, 0.035, top, 8, 0); for (const y of [0.5, 1.8]) m.cyl(0, y, 0.07, 0.048, 0.048, 0.06, 8, 3); });
      if (many && S.trim && top > 2.8 && top < 4.5 && whole(2.3, 2.5)) along(() => { m.set(null, S.trim, { rough: 0.5 }); m.box(0, top - 0.62, 0, len, top - 0.58, 0.025, 16); }); // picture rail
      break;
    }
    case 'works':
      if (R() < 0.7) place(0.15, 0, top, () => conduit(m, 0, top));
      if (many && R() < 0.5) place(0.4, 1.8, 2.6, () => vent(m, 0, Math.min(top - 0.7, 2.3), 0.6, 0.35, '#6a6a66'));
      if (R() < 0.25) place(0.15, 0.7, 1.4, () => extinguisher(m, 0));
      if (whole(top - 0.8, top)) along(() => { if (R() < 0.5) pipeRun(m, len, top - 0.45, 0.04, '#6a5a50'); else swag(m, len, top - 0.3, 0.25); });
      break;
    case 'hull':
      if (whole(top - 1, top)) along(() => { pipeRun(m, len, top - 0.5, 0.06, '#5a4a40', 0.14); if (many) pipeRun(m, len, top - 0.75, 0.03, '#6a3a2a', 0.1); });
      place(0.2, 0.8, 1.6, () => { conduit(m, 0, top, '#4a4440'); m.set(null, '#7a2a1a', { rough: 0.6, metal: 0.4 }); m.at(0.0, 1.0, 0.12, 0, 1, PI / 2); m.cyl(0, 0, 0, 0.14, 0.14, 0.02, 10, 3); m.pop(); });
      break;
    case 'inst': case 'lab': case 'ward':
      for (let i = 0; i < Math.ceil(len / 7); i++) place(0.1, 0.2, 0.5, () => outlet(m, 0, 0.35, '#c8c8c0'), 4, off);
      if (R() < 0.3) place(0.15, 0.7, 1.4, () => extinguisher(m, 0));
      if (R() < 0.4) place(0.35, 2.2, 2.8, () => vent(m, 0, top - 0.6, 0.55, 0.25));
      if (A.fit === 'ward' && whole(0.8, 1.0)) along(() => { m.set(null, '#8a8e88', { rough: 0.5 }); m.box(0.1, 0.85, off, len - 0.1, 0.97, off + 0.03, 16); }); // bumper rail
      if (A.fit === 'lab') {
        if (whole(top - 0.6, top)) along(() => { // cable tray
          m.set(null, '#8a8e90', { rough: 0.45, metal: 0.6 }); m.box(0, top - 0.4, 0.05, len, top - 0.38, 0.4, 0); m.box(0, top - 0.4, 0.39, len, top - 0.32, 0.4, 0);
          for (let x = 0.5; x < len; x += 1.5) m.box(x, top - 0.43, 0, x + 0.03, top - 0.4, 0.42, 16);
          if (many) for (let k = 0; k < 4; k++) { m.set(null, ['#1a1a1a', '#2a4a8a', '#8a6a1a', '#3a3a3a'][k], { rough: 0.5 }); m.tube([[0, top - 0.365, 0.1 + k * 0.07], [len, top - 0.365, 0.12 + k * 0.07]], 0.014, 4); }
        });
        if (many) place(0.5, 1.1, 1.5, () => { m.set(null, '#b8bcbc', { rough: 0.4, metal: 0.3 }); m.box(-0.45, 1.15, 0, 0.45, 1.3, 0.06, 16); for (let k = 0; k < 5; k++) { m.set(null, ['#2a6a3a', '#2a4a8a', '#a88a1a', '#222222', '#8a2a2a'][k], { rough: 0.4 }); m.box(-0.36 + k * 0.17, 1.2, 0.06, -0.31 + k * 0.17, 1.25, 0.09, 16); } });
      }
      break;
    case 'pub':
      if (R() < 0.5) place(0.7, 1.5, 2.2, () => shelfRun(m, 0, 1.75, 1.3, R));
      if (many && R() < 0.5 && whole(top - 0.7, top)) along(() => swag(m, len, top - 0.35, 0.2));
      break;
    case 'rot':
      if (R() < 0.5) place(0.15, 0, top, () => conduit(m, 0, top, '#4e4a44'));
      if (R() < 0.6 && whole(top - 1.2, top)) along(() => swag(m, len, top - 0.25, R.range(0.3, 0.8)));
      if (many && R() < 0.4) place(0.3, 0.2, 0.6, () => vent(m, 0, 0.25, 0.4, 0.2, '#5a5650'));
      break;
    case 'timber':
      if (R() < 0.4) place(0.6, 1.4, 2.0, () => shelfRun(m, 0, 1.6, 1.1, R));
      for (const t of [0.08, len - 0.08]) { const x = x0 + ax * t, z = z0 + az * t; if (ax && wallFree(x + (t < 1 ? 0.2 : -0.2), z, ax, az, nx, nz, 0.1, 0, top)) { m.at(x, r.y, z, yaw); m.set('timber', '#5a4030'); m.box(-0.08, 0, 0, 0.08, top, 0.16, 20); m.pop(); } }
      break;
    case 'grand':
      if (many && whole(top - 1.2, top) && top > 4) along(() => { // dentils under the cornice
        m.set(null, S.trim || '#8a8070', { rough: 0.6, gain: 0.8 }); m.box(0, top - 0.5, 0, len, top - 0.42, 0.1, 16); m.box(0, top - 0.3, 0, len, top - 0.12, 0.2, 16);
        for (let x = 0.1; x < len - 0.1; x += 0.22) m.box(x, top - 0.42, 0, x + 0.11, top - 0.3, 0.15, 16 | 8);
      });
      break;
  }
}

function overhead(m, A, S, r, R, fk, here) {
  const top = r.y + r.h, alongX = r.w >= r.d, len = alongX ? r.w : r.d, span = alongX ? r.d : r.w;
  if (m.shell) { m.built = 32; m.age(A.wear); }
  // local x runs the length of the room, z across it
  m.at(alongX ? r.x0 : r.x1, top, r.z0, alongX ? 0 : -PI / 2);
  const clearOf = z => !here.some(p => p.y - r.y > r.h - 1.2 && Math.abs((alongX ? p.z - r.z0 : r.x1 - p.x) - z) < 0.8);
  if ((A.fit === 'works' || A.fit === 'lab' || A.fit === 'hull') && r.h >= 3.2 && !BEAMS[r.style]) { // not through ceiling beams
    let z = R() < 0.5 ? 0.9 : span - 0.9;
    if (PIPED.has(r.style)) z = alongX ? span - 0.9 : 0.9; // across from the pipes
    if (clearOf(z)) { // a duct with flanged joints and hangers
      const w = 0.25, h = Math.min(0.3, r.h - 2.9);
      m.set(null, A.fit === 'hull' ? '#4a403a' : '#7c8084', { rough: 0.55, metal: 0.35 }); m.box(0, -h - 0.08, z - w, len, -0.08, z + w, 8 | 1 | 2);
      m.set(null, '#6e7072', { rough: 0.5, metal: 0.6 });
      for (let x = 1.2; x < len - 0.3; x += 1.5) { m.box(x, -h - 0.1, z - w - 0.02, x + 0.04, -0.06, z + w + 0.02, 8); if (fk > 0.6) for (const s of [-1, 1]) m.box(x + 0.6, -h - 0.1, z + s * (w + 0.04) - 0.006, x + 0.612, 0, z + s * (w + 0.04) + 0.006, 12); }
    }
  } else if ((A.fit === 'inst' || A.fit === 'ward') && fk > 0.6) {
    for (let x = 2.1; x < len - 1.5; x += 4.2) { const z = span * 0.3; if (!clearOf(z)) continue; // diffusers
      m.set(null, '#b8b8b0', { rough: 0.5 }); m.box(x - 0.3, -0.02, z - 0.3, x + 0.3, 0, z + 0.3, 8); m.set(null, '#3a3a3a'); for (let k = 0; k < 3; k++) { const s = 0.24 - k * 0.07; m.set(null, k % 2 ? '#b8b8b0' : '#4a4a4a', { rough: 0.6 }); m.box(x - s, -0.025 - k * 0.012, z - s, x + s, -0.02, z + s, 8); } }
  } else if ((A.fit === 'home' || A.fit === 'old') && fk > 0.6 && R() < 0.5) {
    m.set(null, '#c8c4b8', { rough: 0.5 }); m.cyl(len * 0.3, -0.04, span * 0.3, 0.06, 0.07, 0.04, 10, 2); // smoke alarm
  }
  m.pop();
}
