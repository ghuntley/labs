// Dresses a finished set from the boxes and floors it was built with: decals,
// procedural clutter, trim and rooftop detail that break up silhouettes, and
// contact shadows. Nothing placed here collides, so bulky pieces stay against
// walls or outside the play area.
import * as THREE from '../gfx/three.js';
import { Decals, Contacts } from '../gfx/decals.js';
import { setAge, isPlain, dressing } from '../seam/materials.js';
import { MODELS, GROUPS } from '../gfx/models.js';
import { tuft, NEON } from '../gfx/scenery.js';
import { rng, hash } from '../../core/util.js';

const PI = Math.PI;

// age: weathering, rust, edge wear. floor/wall: decals. stuff: clutter. trim: architectural detail.
export const STYLES = {
  street: { age: [1, 0.6, 1], floor: ['oil', 'crack', 'crack', 'patch', 'stain', 'stain', 'skid', 'manhole', 'oil', 'crack'], kerb: 'litter', wall: ['leak', 'leak', 'crack', 'poster1', 'poster2', 'tag'], stuff: ['bags', 'boxes', 'bin', 'pallet', 'cone'], trim: 'city', dens: 1 },
  suburb: { age: [0.5, 0.3, 0.7], floor: ['leaves', 'stain', 'crack'], kerb: 'leaves', wall: ['leak'], stuff: ['bin', 'pot', 'mail'], trim: 'home', dens: 0.5 },
  works: { age: [1.3, 1, 1.2], floor: ['oil', 'oil', 'crack', 'stain', 'skid', 'hazard', 'scorch'], kerb: 'litter', wall: ['rustleak', 'rustleak', 'leak', 'hazard', 'tag', 'crack'], stuff: ['drum', 'pallet', 'crate', 'rubble', 'cable', 'bags'], trim: 'works', dens: 1.2 },
  field: { age: [0.8, 0.7, 0.8], floor: ['leaves', 'stain', 'leaves'], kerb: 'leaves', wall: ['leak'], stuff: ['stones', 'tuft', 'tuft', 'log'], trim: 'works', dens: 1 },
  camp: { age: [1.2, 0.8, 1], floor: ['litter', 'stain', 'leaves', 'scorch', 'stain'], kerb: 'litter', wall: ['leak', 'tag'], stuff: ['stones', 'tuft', 'bags', 'crate', 'drum'], trim: 'works', dens: 1 },
  air: { age: [0.8, 0.6, 1], floor: ['skid', 'skid', 'oil', 'crack', 'stain', 'hazard'], wall: ['leak', 'rustleak', 'hazard'], stuff: ['cone', 'crate', 'cable'], trim: 'works', dens: 0.7 },
  ship: { age: [1.2, 1, 1.2], floor: ['oil', 'stain', 'hazard', 'skid', 'scorch'], wall: ['rustleak', 'rustleak', 'leak', 'hazard'], stuff: ['drum', 'crate', 'rope', 'cable'], trim: 'works', dens: 1 },
  raft: { age: [1.4, 1, 1.2], floor: ['stain', 'oil', 'stain', 'scorch'], kerb: 'litter', wall: ['rustleak', 'leak', 'tag', 'poster1'], stuff: ['rope', 'drum', 'crate', 'bags', 'pallet'], trim: 'works', dens: 1.2 },
  yacht: { age: [0.2, 0.2, 0.5], floor: ['stain'], wall: [], stuff: ['rope'], trim: 'none', dens: 0.4 },
  // indoors
  grimy: { age: [1.2, 0.9, 1.1], floor: ['stain', 'oil', 'crack', 'stain'], kerb: 'litter', wall: ['leak', 'crack', 'poster1', 'tag', 'rustleak', 'poster2'], stuff: ['boxes', 'bags', 'can', 'crate'], trim: 'works', dens: 1.1, inside: 1 },
  hull: { age: [1, 0.9, 1.2], floor: ['oil', 'stain', 'hazard', 'arrow'], wall: ['rustleak', 'leak', 'hazard'], stuff: ['crate', 'cable', 'can'], trim: 'works', dens: 0.8, inside: 1 },
  pub: { age: [0.9, 0.5, 1], floor: ['stain'], kerb: 'stain', wall: ['poster1', 'poster2', 'leak', 'poster1'], stuff: ['keg', 'boxes', 'bottle'], trim: 'home', dens: 1, inside: 1, top: 'pub' },
  office: { age: [0.6, 0.3, 0.8], floor: ['stain'], wall: ['leak', 'crack'], stuff: ['files', 'boxes', 'bin'], trim: 'home', dens: 0.6, inside: 1, top: 'desk' },
  home: { age: [0.5, 0.3, 0.7], floor: ['stain'], wall: ['crack'], stuff: ['books', 'pot', 'boxes'], trim: 'home', dens: 0.7, inside: 1, top: 'desk' },
  fine: { age: [0.25, 0.2, 0.5], floor: [], wall: [], stuff: ['pot'], trim: 'fine', dens: 0.5, inside: 1, top: 'fine' },
  clinic: { age: [0.4, 0.3, 0.7], floor: ['stain'], wall: [], stuff: ['bin', 'boxes'], trim: 'home', dens: 0.5, inside: 1 },
  meta: { age: [0.1, 0, 0.4], floor: [], wall: [], stuff: [], trim: 'meta', dens: 0.8 },
  none: { age: [0.6, 0.5, 0.8], floor: [], wall: [], stuff: [], trim: 'none', dens: 0 },
};
export const STYLE_OF = {};
for (const [s, list] of Object.entries({
  street: 'strip chute hoosegow lot compton chinatown harbor freeway', suburb: 'burbclave pool columns gate hongkong dogyard',
  works: 'overpass zone docks', field: 'hops canyon delta alcan desert', camp: 'camp', air: 'lax runway', ship: 'core carrier hangar', raft: 'raft pier', yacht: 'deck',
  grimy: 'ustorit corridor clink', hull: 'truck galley passage gunship', pub: 'bar riverboat dome', office: 'fedoffice polygraph', home: 'home church', fine: 'office sicilia villa consulate dining', clinic: 'hospital',
  meta: 'street door blacksun babel flatland rifeland arena ngoffice void', none: 'liferaft copcar sea canals basin',
})) for (const n of list.split(' ')) STYLE_OF[n] = s;

export function styleOf(S, g) {
  let s = STYLE_OF[g.set] || 'street';
  if (g.set === 'ustorit' && !S.indoors) s = 'street';
  if (g.set === 'canyon') s = g.track ? 'field' : 'camp';
  if (g.set === 'ustorit' && S.indoors) return { ...STYLES.grimy, wall: ['leak', 'crack', 'poster1', 'poster2'] };
  return STYLES[s];
}

const ALBEDO = { asphalt: 0x555555, concrete: 0x8a8884, floor: 0x8a8884, paving: 0x8a847c, hangar: 0x808080, grass: 0x5a7038, dirt: 0x8a7058, sand: 0xb8a080, mud: 0x5a4a3a, forest: 0x5a5038,
  planks: 0x8a6a4a, wood: 0x9a7450, tatami: 0xb0a070, tile: 0xa0a0a0, marble: 0xb0b0b0, carpet: 0x909090, plate: 0x707070, rust: 0x7a5040 };
const HARD = new Set(['asphalt', 'concrete', 'floor', 'paving', 'hangar', 'tile', 'plate']);
const SOFT = new Set(['grass', 'dirt', 'sand', 'forest', 'mud']);
const MASONRY = new Set(['concrete', 'stucco', 'brick', 'block', 'floor', 'hangar']);
const METAL = new Set(['corrugated', 'container', 'rust', 'plate', 'steel', 'shutter']);
const TIMBER = new Set(['planks', 'wood', 'siding', 'walnut', 'panel']);
const NO_FLOAT = new Set([...GROUPS.boats.split(' '), ...GROUPS.ships.split(' '), ...GROUPS.props.split(' '), 'lamp', 'drone', 'monorail', 'egg']);

// ---------------------------------------------------------------- occupancy
class Space {
  constructor(list) {
    this.G = 8; this.grid = new Map(); this.big = [];
    for (const b of list) this.add(b);
  }
  add(b) {
    b.cs = Math.cos(b.ry); b.sn = Math.sin(b.ry);
    const ex = Math.abs(b.cs) * b.w / 2 + Math.abs(b.sn) * b.d / 2, ez = Math.abs(b.sn) * b.w / 2 + Math.abs(b.cs) * b.d / 2, G = this.G;
    const i0 = Math.floor((b.x - ex) / G), i1 = Math.floor((b.x + ex) / G), j0 = Math.floor((b.z - ez) / G), j1 = Math.floor((b.z + ez) / G);
    if ((i1 - i0 + 1) * (j1 - j0 + 1) > 64) { this.big.push(b); return b; }
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const k = i * 65536 + j; let c = this.grid.get(k); if (!c) this.grid.set(k, c = []); c.push(b); }
    return b;
  }
  // First thing within r of the column at x,z between heights y0 and y1.
  hit(x, z, r, y0, y1, skip) {
    const test = b => b !== skip && b.y < y1 && b.y + b.h > y0 && inside(b, x, z, r);
    for (const b of this.big) if (test(b)) return b;
    const G = this.G;
    for (let i = Math.floor((x - r) / G); i <= Math.floor((x + r) / G); i++) for (let j = Math.floor((z - r) / G); j <= Math.floor((z + r) / G); j++) {
      const c = this.grid.get(i * 65536 + j); if (c) for (const b of c) if (test(b)) return b;
    }
    return null;
  }
}
function inside(b, x, z, r = 0) {
  const dx = x - b.x, dz = z - b.z;
  return Math.abs(dx * b.cs - dz * b.sn) < b.w / 2 + r && Math.abs(dx * b.sn + dz * b.cs) < b.d / 2 + r;
}
const toW = (b, lx, lz) => [b.x + lx * b.cs + lz * b.sn, b.z - lx * b.sn + lz * b.cs];
// The four sides of a box: centre, outward normal, length, and the yaw that faces out.
function sides(b) {
  return [['f', 0, 1, b.w, b.d / 2, 0], ['k', 0, -1, b.w, b.d / 2, PI], ['r', 1, 0, b.d, b.w / 2, PI / 2], ['l', -1, 0, b.d, b.w / 2, -PI / 2]]
    .filter(s => !b.sk.includes(s[0])).map(([n, lx, lz, len, off, a]) => {
      const ry = b.ry + a, nx = Math.sin(ry), nz = Math.cos(ry);
      return { n, b, len, ry, nx, nz, tx: nz, tz: -nx, x: b.x + nx * off, z: b.z + nz * off };
    });
}
const on = (f, u, out = 0) => [f.x + f.tx * u + f.nx * out, f.z + f.tz * u + f.nz * out];

// ---------------------------------------------------------------- clutter
const CARD = [0xa88a60, 0x9a7c58, 0xb89a70], PAINT = [0x7a3020, 0x30507a, 0x8a7a20, 0x406040, 0x55585c];
let pebble;
function stone(k, R, x, y, z, s, c = 0x7a746c) {
  if (!pebble) { pebble = new THREE.IcosahedronGeometry(1, 0); const p = pebble.attributes.position; for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) * 0.6 + (p.getX(i) * 0.15)); pebble.computeVertexNormals(); }
  k.geo('matte', c, pebble, x, y + s * 0.2, z, { sx: s, sy: s * R.range(0.7, 1.2), sz: s * R.range(0.7, 1.1), ry: R() * 6 });
}
// Each piece sits with its back to the wall at local z=0, facing +z. Returns its radius.
const STUFF = {
  bags(k, R) { for (let i = R.int(1, 3); i--;) k.ball('satin', R.pick([0x15171a, 0x1c2420, 0x22252c]), R.range(-0.4, 0.4), 0.24, R.range(0.3, 0.5), 0.3, { sy: 0.85, sx: R.range(0.9, 1.2), n: 8 }); return 0.6; },
  boxes(k, R) { let y = 0; const s = R.range(0.4, 0.6); for (let i = R.int(1, 3); i--;) { const w = s * R.range(0.8, 1.1), h = s * R.range(0.6, 0.9); k.box('matte', R.pick(CARD), R.range(-0.05, 0.05), y, 0.35, w, h, w * 0.8, { ry: R.range(-0.2, 0.2) }); y += h; } if (R() < 0.5) k.box('matte', R.pick(CARD), 0.6, 0, 0.3, 0.4, 0.3, 0.35, { ry: 0.3 }); return 0.6; },
  bin(k, R) { const c = R.pick([0x2c4a34, 0x2a3a5a, 0x3a3a3c]); k.box('satin', c, 0, 0.05, 0.4, 0.6, 0.95, 0.65); k.box('satin', c, 0, 1, 0.42, 0.66, 0.06, 0.72); return 0.5; },
  pallet(k, R) { const n = R.int(1, 4); for (let i = 0; i < n; i++) { const y = i * 0.14; for (const x of [-0.5, 0, 0.5]) k.box('matte', 0x6a5238, x, y, 0.6, 0.1, 0.1, 1); for (let j = 0; j < 5; j++) k.box('matte', 0x8a6e4c, 0, y + 0.1, 0.18 + j * 0.21, 1.2, 0.03, 0.14); } return 0.8; },
  cone(k) { k.box('matte', 0x222222, 0, 0, 0.4, 0.36, 0.03, 0.36); k.cyl('satin', 0xe05a10, 0, 0.03, 0.4, 0.14, 0.6, { r2: 0.03 }); k.cyl('satin', 0xdddddd, 0, 0.3, 0.4, 0.095, 0.1, { r2: 0.077, open: true }); return 0.3; },
  pot(k, R) { k.cyl('matte', R.pick([0x8a4a30, 0x55585c, 0xb0a898]), 0, 0, 0.35, 0.2, 0.45, { r2: 0.27 }); for (let i = 0; i < 3; i++) k.ball('matte', 0x2e4a26, R.range(-0.12, 0.12), 0.6 + i * 0.14, 0.35 + R.range(-0.1, 0.1), 0.24 - i * 0.04, { n: 7 }); return 0.4; },
  mail(k, R) { k.box('matte', 0x5a4632, 0, 0, 0.3, 0.08, 1, 0.08); k.box('satin', R.pick([0x222222, 0x7a2a20, 0x2a3a5a]), 0, 1, 0.3, 0.2, 0.2, 0.45); return 0.3; },
  drum(k, R) { for (let i = R.int(1, 3); i--;) { const c = R.pick(PAINT), x = (i - 0.5) * 0.65; k.cyl('satin', c, x, 0, 0.4, 0.29, 0.9, { n: 10 }); for (const y of [0.3, 0.6]) k.cyl('metal', 0x555555, x, y, 0.4, 0.3, 0.03, { n: 10, open: true }); } return 0.8; },
  crate(k, R) { const s = R.range(0.5, 0.8); k.box('matte', 0x7a6040, 0, 0, s / 2 + 0.05, s, s, s); for (const y of [0.02, s - 0.1]) k.box('matte', 0x5a442c, 0, y, s / 2 + 0.05, s + 0.03, 0.08, s + 0.03); if (R() < 0.4) k.box('matte', 0x6a6a48, 0.05, s, s / 2, s * 0.6, s * 0.5, s * 0.6, { ry: 0.4 }); return 0.6; },
  rubble(k, R) { for (let i = 0; i < 7; i++) stone(k, R, R.range(-0.7, 0.7), 0, R.range(0.2, 0.9), R.range(0.08, 0.25)); return 0.8; },
  cable(k) { for (let i = 0; i < 3; i++) k.cyl('matte', 0x141414, 0, i * 0.05, 0.5, 0.4 - i * 0.03, 0.05, { n: 12, open: true }); k.cyl('matte', 0x141414, 0, 0.15, 0.5, 0.34, 0.01, { n: 12 }); return 0.5; },
  rope(k) { for (let i = 0; i < 3; i++) k.cyl('matte', 0x9a8458, 0, i * 0.06, 0.45, 0.35 - i * 0.04, 0.06, { n: 12 }); return 0.45; },
  stones(k, R) { for (let i = 0; i < 5; i++) stone(k, R, R.range(-0.8, 0.8), 0, R.range(-0.5, 0.8), R.range(0.1, 0.35), 0x80766a); return 0.8; },
  tuft(k, R) { for (let i = 0; i < 3; i++) tuft(k, R, R.range(-0.8, 0.8), R.range(-0.4, 0.8), R.range(0.5, 0.9), 0, 0xb8b090); return 0.6; },
  log(k, R) { k.cyl('matte', 0x5a4634, -0.9, 0.15, 0.4, 0.16, 1.8, { rz: -PI / 2, ry: R.range(-0.4, 0.4), n: 7 }); return 0.9; },
  can(k, R) { for (let i = 0; i < 4; i++) k.cyl('metal', R.pick([0xaa3030, 0xaaaaaa, 0x3060a0]), R.range(-0.3, 0.3), 0, R.range(0.1, 0.5), 0.033, 0.12, { n: 6 }); return 0.3; },
  keg(k, R) { for (let i = R.int(1, 2); i--;) { k.cyl('metal', 0x9a9a9a, i * 0.5, 0, 0.3, 0.21, 0.6, { n: 12 }); k.cyl('metal', 0x777777, i * 0.5, 0.6, 0.3, 0.21, 0.05, { n: 12, open: true }); } return 0.5; },
  bottle(k, R) { for (let i = 0; i < 5; i++) bottle(k, R, R.range(-0.3, 0.3), 0, R.range(0.08, 0.3)); return 0.3; },
  files(k, R) { k.box('satin', 0x7a7e78, 0, 0, 0.32, 0.5, 1.3, 0.6); for (let i = 0; i < 4; i++) { k.box('satin', 0x6c706a, 0, 0.06 + i * 0.31, 0.625, 0.44, 0.27, 0.02); k.box('metal', 0xaaaaaa, 0, 0.2 + i * 0.31, 0.64, 0.12, 0.02, 0.02); } if (R() < 0.6) papers(k, R, 0, 1.3, 0.3, 0.08); return 0.45; },
  books(k, R) { books(k, R, 0, 0, 0.25, R.int(3, 7)); if (R() < 0.6) books(k, R, 0.35, 0, 0.22, R.int(2, 5)); return 0.4; },
};
function bottle(k, R, x, y, z) { const c = R.pick([0x3a2008, 0x1a3a18, 0x6a7a70]); k.cyl('gloss', c, x, y, z, 0.035, 0.16, { n: 7 }); k.cyl('gloss', c, x, y + 0.16, z, 0.035, 0.09, { r2: 0.013, n: 7 }); }
function cup(k, R, x, y, z) { k.cyl('satin', R.pick([0xdddddd, 0x8a3a2a, 0x3a5a7a]), x, y, z, 0.035, 0.1, { r2: 0.042, n: 8 }); }
function papers(k, R, x, y, z, h = 0.02) { k.box('matte', 0xd8d6cc, x, y, z, 0.21, h, 0.29, { ry: R.range(-0.5, 0.5) }); k.box('matte', 0xc8b890, x + 0.03, y + h, z, 0.22, 0.005, 0.3, { ry: R.range(-0.6, 0.6) }); }
function books(k, R, x, y, z, n = 3) { for (let i = 0; i < n; i++) { const h = R.range(0.03, 0.06); k.box('matte', R.pick([0x6a2020, 0x203a5a, 0x2a4a2a, 0x8a7040, 0x40302a]), x, y, z, 0.17, h, 0.24, { ry: R.range(-0.3, 0.3) }); y += h; } }

// Small things lying where people walk.
function litter(k, R, x, y, z, soft) {
  if (soft) { for (let i = 0; i < 3; i++) stone(k, R, x + R.range(-0.6, 0.6), y - 0.01, z + R.range(-0.6, 0.6), R.range(0.03, 0.08), 0x6a5e50); return; }
  const r = R();
  if (r < 0.5) for (let i = 0; i < 2; i++) k.box('matte', R.pick([0x8a867c, 0x6e5a42, 0x5a4a44]), x + R.range(-0.5, 0.5), y, z + R.range(-0.5, 0.5), R.range(0.08, 0.18), 0.008, R.range(0.08, 0.22), { ry: R() * 3 });
  else if (r < 0.8) k.cyl('metal', R.pick([0x993333, 0x999999, 0x335588]), x, y + 0.033, z, 0.033, 0.12, { rz: PI / 2, ry: R() * 3, n: 6 });
  else k.box('matte', 0x6a5440, x, y, z, R.range(0.5, 1.1), 0.03, 0.12, { ry: R() * 3 });
}

// ---------------------------------------------------------------- rooftop and wall detail
function rooftop(k, R, b, y, big, st) {
  const s = big ? Math.min(4, Math.max(1.2, Math.min(b.w, b.d) / 10)) : 1;
  k.at(b.x, y, b.z, b.ry, () => {
    const hw = b.w / 2 - 1.2 * s, hd = b.d / 2 - 1.2 * s;
    if (hw < 0.5 || hd < 0.5) return;
    const at = () => [R.range(-hw, hw), R.range(-hd, hd)];
    // parapet
    if (st.trim !== 'meta') { const ph = 0.5 * s, t = 0.25 * s, c = 0x6a6864; for (const q of [-1, 1]) { k.box('matte', c, 0, 0, q * (b.d / 2 - t / 2), b.w, ph, t); k.box('matte', c, q * (b.w / 2 - t / 2), 0, 0, t, ph, b.d - t * 2); } }
    const n = Math.min(4, 1 + Math.floor(b.w * b.d / (80 * s * s)));
    for (let i = 0; i < n; i++) {
      const [x, z] = at(), r = R();
      if (st.trim === 'meta') { const h = R.range(4, 20) * s, c = R.pick(NEON); k.box('gloss', 0x15151c, x, 0, z, 0.6 * s, h, 0.6 * s); k.box(4, c, x, h, z, 0.8 * s, 0.8 * s, 0.8 * s); continue; }
      if (r < 0.3) { // air handler with a fan cowl and duct
        k.box('satin', 0x8a8e92, x, 0, z, 1.8 * s, 1.1 * s, 1.2 * s); k.cyl('matte', 0x2a2c2e, x - 0.4 * s, 1.1 * s, z, 0.4 * s, 0.12 * s, { n: 10 });
        k.box('satin', 0x70747a, x + 1.5 * s, 0.2 * s, z, 1.4 * s, 0.45 * s, 0.45 * s);
      } else if (r < 0.5) { // vent stacks
        for (let j = 0; j < 3; j++) { const h = R.range(0.8, 2.2) * s; k.cyl('metal', 0x888888, x + j * 0.5 * s, 0, z, 0.12 * s, h, { n: 6 }); k.cyl('metal', 0x777777, x + j * 0.5 * s, h, z, 0.25 * s, 0.15 * s, { r2: 0.02, n: 6 }); }
      } else if (r < 0.65) { // mast
        const h = R.range(3, 7) * s; k.cyl('metal', 0x777777, x, 0, z, 0.06 * s, h, { r2: 0.02 * s, n: 5 });
        for (let j = 1; j < 4; j++) k.box('metal', 0x777777, x, h * (0.5 + j * 0.12), z, (1.4 - j * 0.3) * s, 0.04 * s, 0.04 * s, { ry: j });
        if (big && k.night) k.box(6, 0xff2010, x, h, z, 0.3 * s, 0.3 * s, 0.3 * s);
      } else if (r < 0.78) { // water tank on legs
        for (const [a, c] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.box('matte', 0x3a3a3a, x + a * 0.7 * s, 0, z + c * 0.7 * s, 0.12 * s, 1.6 * s, 0.12 * s);
        k.cyl('matte', 0x6a5444, x, 1.6 * s, z, 1.2 * s, 2 * s, { n: 10 }); k.cyl('matte', 0x4a4a4a, x, 3.6 * s, z, 1.3 * s, 0.7 * s, { r2: 0.05, n: 10 });
      } else if (r < 0.9) { // stair head
        k.box('matte', 0x77736c, x, 0, z, 2.4 * s, 2.4 * s, 3 * s); k.box('matte', 0x555555, x, 2.4 * s, z, 2.7 * s, 0.15 * s, 3.3 * s);
      } else { // dish
        k.cyl('metal', 0x777777, x, 0, z, 0.08 * s, 1 * s, { n: 5 }); k.ball('satin', 0xc8c8c8, x, 1.4 * s, z, 0.8 * s, { half: true, rx: 2.2, ry: R() * 6, sy: 0.4, n: 10 });
      }
    }
  });
}

// ---------------------------------------------------------------- the pass
export function dress(S, g) {
  const st = styleOf(S, g), k = S.k, R = rng(hash(g.set || '') + (g.seed || 1) * 7 + 3);
  setAge(st.age[0], st.age[1], st.age[2]);
  const budget = dressing(), dens = budget.density * st.dens;
  const D = new Decals(), C = new Contacts(g.track ? 1500 : 500);
  const boxes = k.boxes.slice(), marks = k.marks.slice();
  k.record = false; k.bevels = Math.min(budget.bevels, g.track ? 0 : 400);

  // floors, including the tops of broad slabs
  const floors = k.floors.filter(f => Math.min(f.w, f.d) > 1).map(f => ({ ...f, cs: Math.cos(f.ry), sn: Math.sin(f.ry) }));
  const solid = [];
  for (const b of boxes) {
    const top = b.y + b.h;
    if (top < 0.35 && top > -0.6 && Math.min(b.w, b.d) > 2.5 && !b.sk.includes('t')) floors.push({ mat: b.top || b.mat, x: b.x, y: top, z: b.z, w: b.w, d: b.d, ry: b.ry, cs: Math.cos(b.ry), sn: Math.sin(b.ry) });
    else solid.push(b);
  }
  const floorAt = (x, z, r = 0) => { let best = null; for (const f of floors) if ((!best || f.y > best.y) && inside(f, x, z, -r) && f.y < 0.5 && f.y > -0.6) best = f; return best; };
  const props = [];
  for (const p of S.props) {
    const M = MODELS[p.name]; if (!M || p.live || NO_FLOAT.has(p.name) || p.rx) continue;
    const cs = Math.cos(p.ry), sn = Math.sin(p.ry), cx = (M.lo[0] + M.hi[0]) / 2 * p.s, cz = (M.lo[2] + M.hi[2]) / 2 * p.s;
    props.push({ name: p.name, mat: 'prop', x: p.x + cx * cs + cz * sn, y: p.y + M.lo[1] * p.s, z: p.z - cx * sn + cz * cs, w: M.size[0] * p.s, h: M.size[1] * p.s, d: M.size[2] * p.s, ry: p.ry, sk: '', air: GROUPS.air.includes(p.name) });
  }
  const space = new Space([...solid, ...marks.filter(m => m.h > 0.05 || m.w > 0.3), ...props]);

  // contact shadows
  const groundY = (x, z, y) => { if (g.track) return Math.abs(y) < 0.4 && g.kind !== 'fly' && !S.water ? y : null; const f = floorAt(x, z); return f && Math.abs(f.y - y) < 0.4 ? f.y : null; };
  for (const p of props) {
    const y = groundY(p.x, p.z, p.y); if (y === null) continue;
    const m = p.air ? 0.4 : 0.88;
    C.add(p.x, y, p.z, p.w / 2 * m, p.d / 2 * m, p.ry, Math.min(1.5, 0.25 + Math.min(p.w, p.d) * 0.25), p.air ? 0.4 : 0.7);
  }
  for (const b of solid) {
    if (b.h < 0.25 || Math.min(b.w, b.d) < 0.15) continue;
    const y = groundY(b.x, b.z, b.y); if (y === null) continue;
    C.add(b.x, y, b.z, b.w / 2, b.d / 2, b.ry, Math.min(1.4, 0.3 + b.h * 0.25), 0.5);
  }
  for (const m of marks) {
    if (m.sk !== 'round' || m.h < 0.3 || m.w < 0.15 || typeof m.mat === 'number') continue;
    const y = groundY(m.x, m.z, m.y); if (y === null) continue;
    C.add(m.x, y, m.z, m.w * 0.4, m.d * 0.4, 0, Math.min(1.2, 0.25 + m.w * 0.4), 0.5);
  }

  if (dens > 0) {
    if (g.track) route(S, g, st, R, dens, D, C, space, solid);
    else place(S, g, st, R, dens, D, C, space, solid, marks, props, floorAt);
  }
  k.record = true;
  D.build(S.group); C.end();
  if (C.n) S.group.add(C.mesh); else C.dispose();
  S.dressed = { decals: D.k / 4, contacts: C.n };
  // the ground's colour feeds the bounce light
  const main = g.track ? S.road && { mat: S.road.mat, c: 0xaaaaaa } : floorAt(...(S.mark || [0, 0])) || floors[0];
  if (main) { const a = new THREE.Color(ALBEDO[main.mat] ?? (isPlain(main.mat) ? 0xffffff : 0x707070)).multiply(new THREE.Color(main.c)); S.R.setBounce?.(a); }
}

function floorDecal(D, R, st, name, x, y, z, ry, scale = 1) {
  const a = R.range(0.5, 0.9) * Math.min(1, 0.3 + st.age[0] * 0.6), spin = R() * 6.28;
  switch (name) {
    case 'manhole': return D.floor(name, x, y, z, 1.1, 1.1, spin, 1);
    case 'skid': return D.floor(name, x, y, z, 4.2 * Math.min(1, scale), 9 * scale, ry + R.range(-0.25, 0.25), a);
    case 'patch': return D.floor(name, x, y, z, R.range(2, 4) * scale, R.range(2, 5) * scale, ry, a);
    case 'hazard': return D.floor(name, x, y, z, 3 * scale, 3 * scale, Math.round(ry / (PI / 2)) * (PI / 2), a);
    case 'arrow': return D.floor(name, x, y, z, 1.6, 2.4, ry, a);
    case 'litter': case 'leaves': return D.floor(name, x, y, z, R.range(1.6, 2.6) * scale, undefined, spin, 0.8);
    default: return D.floor(name, x, y, z, R.range(1.4, 3.6) * scale, undefined, spin, a);
  }
}
const fits = (name, mat) => {
  if (SOFT.has(mat)) return ['leaves', 'stain', 'litter', 'scorch', 'skid', 'oil'].includes(name) && !(mat === 'grass' && !['leaves', 'stain'].includes(name));
  if (mat === 'carpet' || mat === 'tatami') return name === 'stain' || name === 'litter';
  if (TIMBER.has(mat)) return ['stain', 'oil', 'litter', 'scorch', 'leaves'].includes(name);
  if (METAL.has(mat) || mat === 'tile') return !['crack', 'patch', 'manhole', 'leaves'].includes(name);
  return HARD.has(mat);
};

function wallDecal(D, R, st, f, u, base, H, space) {
  const mat = f.b.mat; let name = R.pick(st.wall);
  if (METAL.has(mat) && name === 'crack') name = 'rustleak';
  if (METAL.has(mat) && name === 'leak') name = 'rustleak';
  if (!METAL.has(mat) && name === 'rustleak') name = 'leak';
  if (TIMBER.has(mat) && name === 'crack') return false;
  if (name === 'hazard' && MASONRY.has(mat) && st.trim === 'city') return false;
  let w, h, y, a = R.range(0.6, 1);
  if (name.endsWith('leak')) { w = R.range(1.5, 3.5); h = Math.min(H - 0.2, R.range(1.8, 4.5)); y = base + H - h / 2 - 0.05; if (H > 12) y = base + R.range(4, 10); }
  else if (name.startsWith('poster')) { w = h = R.range(1, 1.3); y = base + R.range(1.4, 1.8); a = 1; }
  else if (name === 'tag') { if (st.inside && R() < 0.7) return false; w = h = st.inside ? 1.4 : R.range(1.8, 3); y = base + Math.min(H / 2, 1.4); a = 0.7; }
  else if (name === 'hazard') { w = h = 2.4; y = base + 0.5; }
  else { w = h = R.range(1.2, 2.4); y = base + R.range(h / 2, Math.max(h / 2, Math.min(H, 5) - h / 2)); }
  if (h > H || w > f.len - 0.4 || y + h / 2 > base + H + 0.01) return false;
  u = Math.max(-f.len / 2 + w / 2 + 0.2, Math.min(f.len / 2 - w / 2 - 0.2, u));
  for (const o of [-0.4, 0, 0.4]) { const [x, z] = on(f, u + o * w, 0.2); if (space.hit(x, z, 0.17, y - h / 2, y + h / 2, f.b)) return false; }
  const [x, z] = on(f, u);
  const tint = name === 'tag' ? R.pick([0xffffff, 0x80c0ff, 0xa0ffa0, 0xffd080]) : 0xffffff;
  D.wall(name, x, y, z, f.nx, f.nz, w, h, a, tint);
  if (name.startsWith('poster') && R() < 0.5 && Math.abs(u + 0.9) < f.len / 2 - 0.8) { const [x2, z2] = on(f, u + 0.9); D.wall(name === 'poster1' ? 'poster2' : 'poster1', x2, y + R.range(-0.1, 0.1), z2, f.nx, f.nz, w, h, 1); }
  return true;
}

// Pipes, vents, ledges and pilasters on a bare stretch of wall.
function wallTrim(k, R, st, f, u, base, H, space) {
  const clear = (w, y0, y1, out = 0.25) => { for (const o of [-0.5, 0, 0.5]) { const [x, z] = on(f, u + o * w, out); if (space.hit(x, z, 0.2, y0, y1, f.b)) return false; } return true; };
  const [x, z] = on(f, u);
  const put = fn => { k.at(x, base, z, f.ry, fn); return true; };
  const r = R();
  if (st.trim === 'fine' || st.trim === 'home') {
    if (st.inside) {
      if (r < 0.45 && H > 2.4 && clear(1.1, base + 1.1, base + 2.2)) return put(() => { // framed picture
        const w = R.range(0.5, 1), h = R.range(0.5, 0.8);
        k.box('satin', st.trim === 'fine' ? 0x8a6a30 : 0x2a2420, 0, 1.3, 0.02, w, h, 0.04, { skip: 'k' });
        k.box('matte', R.pick([0x5a6a7a, 0x8a6a50, 0x6a7a5a, 0xa89880]), 0, 1.36, 0.045, w - 0.12, h - 0.12, 0.01);
        k.box('matte', R.pick([0x3a4a3a, 0x7a4a3a, 0x4a4a6a]), 0, 1.36, 0.052, w - 0.12, (h - 0.12) * R.range(0.3, 0.5), 0.006);
      });
      if (r < 0.7 && clear(0.3, base + 0.2, base + 0.5)) return put(() => k.box('satin', 0xd8d4c8, 0, 0.3, 0.006, 0.08, 0.12, 0.012));
      return false;
    }
  }
  if (st.trim === 'none' || st.trim === 'meta') return false;
  if (r < 0.3 && H > 2.5 && clear(0.4, base, base + Math.min(H, 12))) return put(() => { // downpipe with brackets
    const top = Math.min(H, 14), c = R.pick([0x6a6e72, 0x5a4a40, 0x8a8a84]);
    k.cyl('metal', c, 0, 0.15, 0.12, 0.06, top - 0.15, { n: 7, open: true });
    for (let y = 0.8; y < top; y += 1.8) k.box('metal', 0x444444, 0, y, 0.07, 0.18, 0.05, 0.14);
    k.rod('metal', c, [0, 0.2, 0.12], [0, 0.06, 0.35], 0.06);
  });
  if (r < 0.55 && H > 2.6 && clear(1, base + 1.8, base + 2.6)) return put(() => { // louvred vent
    const y = Math.min(H - 0.8, R.range(1.9, 3.2));
    k.box('satin', 0x6a6e72, 0, y, 0.04, 0.9, 0.6, 0.08, { skip: 'k' });
    for (let i = 0; i < 5; i++) k.box('matte', 0x1e2022, 0, y + 0.08 + i * 0.1, 0.085, 0.76, 0.05, 0.01);
  });
  if (r < 0.75 && clear(0.8, base + 0.8, base + 2.6)) return put(() => { // junction box and conduit
    k.box('satin', R.pick([0x7a8088, 0x6a7060, 0x8a8478]), 0, 1.2, 0.1, 0.5, 0.65, 0.2, { skip: 'k' });
    k.box('metal', 0x333333, 0.17, 1.48, 0.21, 0.03, 0.1, 0.03);
    k.cyl('metal', 0x888888, -0.1, 1.85, 0.05, 0.025, Math.min(H, 6) - 1.85, { n: 5, open: true });
    k.cyl('metal', 0x888888, 0.1, 0, 0.05, 0.025, 1.2, { n: 5, open: true });
  });
  if (!st.inside && H > 4 && clear(1.1, base + 2.4, base + 3.4, 0.4)) return put(() => { // wall-hung air conditioner
    const y = R.range(2.6, Math.min(H - 1, 5));
    k.box('satin', 0xb8b8b0, 0, y, 0.25, 0.9, 0.6, 0.4); k.cyl('matte', 0x222222, -0.12, y + 0.3, 0.45, 0.22, 0.02, { rx: PI / 2, n: 10 });
    for (const s of [-0.35, 0.35]) k.box('metal', 0x444444, s, y - 0.05, 0.22, 0.04, 0.05, 0.44);
  });
  return false;
}

function place(S, g, st, R, dens, D, C, space, solid, marks, props, floorAt) {
  const k = S.k, L = S.L, walk = L && !L.stage, [cx, cz] = S.mark || [0, 0];
  const room = S.indoors;
  const hw = room ? room[0] : walk ? L.hw + 14 : 26, hl = room ? room[1] : walk ? L.hl + 14 : 26;
  const ox = room || walk ? 0 : cx, oz = room || walk ? 0 : cz;
  const inArea = (x, z, m = 0) => Math.abs(x - ox) < hw + m && Math.abs(z - oz) < hl + m;
  const keep = S.clearR || (room ? 3 : 6);
  const goals = walk ? [...(g.items || []), g.exit, g.me].filter(Boolean) : [];
  const nearGoal = (x, z, r) => goals.some(o => Math.hypot(o.x - x, o.z - z) < r);
  // may a bulky piece stand here?
  const bulky = (x, z) => {
    if (nearGoal(x, z, 2.5)) return false;
    if (S.crowd.some(c => Math.hypot(c.x - x, c.z - z) < 0.8)) return false;
    if (walk) return true;
    return Math.hypot(x - cx, z - cz) > keep;
  };
  const area = hw * hl * 4, budget = Math.round(Math.min(160, 20 + area / 12) * dens);

  // ---- floor decals
  if (st.floor.length) {
    const n = Math.round(Math.min(110, 5 + area / 40) * dens), sc = room ? 0.6 : 1;
    for (let i = 0, made = 0; i < n * 3 && made < n; i++) {
      const x = ox + R.range(-hw, hw), z = oz + R.range(-hl, hl), name = R.pick(st.floor);
      const f = floorAt(x, z, name === 'skid' ? 3 : 1); if (!f || !fits(name, f.mat)) continue;
      if (!walk && Math.hypot(x - cx, z - cz) < 2.5 && name !== 'stain' && name !== 'crack') continue;
      if (space.hit(x, z, 0.3, f.y + 0.05, f.y + 1)) continue;
      floorDecal(D, R, st, name, x, f.y, z, 0, sc); made++;
    }
    for (const f of S.fires) { const fl = floorAt(f.x, f.z, 1); if (fl && f.y < 1.5) D.floor('scorch', f.x, fl.y, f.z, 3.5 * f.s, 3.5 * f.s, R() * 6, 0.9); }
  }

  // ---- walls
  let left = budget, decals = Math.round(60 * dens);
  const order = solid.filter(b => b.h >= 2 && Math.max(b.w, b.d) >= 1.8 && b.y < 1 && b.y > -1).sort((a, b) => Math.hypot(a.x - ox, a.z - oz) - Math.hypot(b.x - ox, b.z - oz));
  for (const b of order) {
    const real = MASONRY.has(b.mat) || METAL.has(b.mat) || TIMBER.has(b.mat);
    if (!real) continue;
    for (const f of sides(b)) {
      if (f.len < 1.8) continue;
      const [mx, mz] = on(f, 0, 0.6);
      if (!inArea(mx, mz, 4)) continue;
      // only the stretch of a long wall that lies in the area
      const span = Math.min(f.len, 2 * Math.max(hw, hl) + 8);
      let mid = 0; if (f.len > span) mid = Math.max(-f.len / 2 + span / 2, Math.min(f.len / 2 - span / 2, (ox - f.x) * f.tx + (oz - f.z) * f.tz));
      const [px, pz] = on(f, mid, 0.6), fl = floorAt(px, pz);
      if (!fl) continue;
      const base = fl.y, H = Math.min(b.y + b.h - base, room ? room[2] : 99);
      if (H < 1.8) continue;
      // skirting and cornice indoors, a plinth outdoors
      if (f.len < 80 && f.len > 3 && Math.abs(b.y - base) < 0.1) {
        if (st.inside && (st.trim === 'home' || st.trim === 'fine') && b.mat !== 'panel') {
          const c = st.trim === 'fine' ? 0x4a3222 : 0x6a645a;
          k.at(f.x, base, f.z, f.ry, () => { k.box('satin', c, 0, 0, 0.012, f.len, 0.12, 0.024, { skip: 'bk' }); if (H < 6) k.box('matte', st.trim === 'fine' ? 0x4a3222 : 0xb8b4aa, 0, H - 0.1, 0.04, f.len, 0.1, 0.08, { skip: 'tk' }); });
        } else if (!st.inside && MASONRY.has(b.mat) && H > 3) k.at(f.x, base, f.z, f.ry, () => k.box('matte', 0x55524e, 0, 0, 0.03, f.len + 0.06, 0.4, 0.06, { skip: 'bk' }));
      }
      const slots = Math.max(1, Math.floor(span / (room ? 2.2 : 3.5)));
      for (let i = 0; i < slots; i++) {
        const u = mid - span / 2 + (i + R.range(0.25, 0.75)) * span / slots;
        const [x, z] = on(f, u, 0.5);
        if (!inArea(x, z, 4) || space.hit(x, z, 0.3, base + 0.2, base + 1.8, b)) continue;
        const r = R() / Math.max(0.3, dens);
        // debris gathers along the foot of walls
        if (st.kerb && R() < 0.4 * dens && fits(st.kerb, fl.mat)) { const [kx, kz] = on(f, u, 0.8); if (floorAt(kx, kz, 0.6)) floorDecal(D, R, st, st.kerb, kx, base, kz, 0, room ? 0.6 : 0.9); }
        if (r < 0.3 && st.wall.length && decals > 0) { if (wallDecal(D, R, st, f, u, base, H, space)) decals--; }
        else if (r < 0.55 && left > 0) { if (wallTrim(k, R, st, f, u, base, H, space)) { left--; space.add({ x: x - f.nx * 0.3, y: base, z: z - f.nz * 0.3, w: 1, h: 3, d: 0.5, ry: f.ry, sk: '' }); } }
        else if (r < 0.9 && left > 0 && st.stuff.length) {
          const [sx, sz] = on(f, u, 0.55);
          if (!bulky(sx, sz) || space.hit(sx, sz, 0.5, base + 0.05, base + 1.2, b) || !floorAt(sx, sz, 0.5)) continue;
          if (walk && Math.abs(sx) < L.hw - 1.2 && Math.abs(sz) < L.hl - 1.2) continue; // keep walkways open
          const [wx, wz] = on(f, u, 0.02);
          k.at(wx, base, wz, f.ry, () => STUFF[R.pick(st.stuff)](k, R));
          C.add(sx, base, sz, 0.4, 0.3, f.ry, 0.35, 0.5);
          space.add({ x: sx, y: base, z: sz, w: 1.2, h: 1, d: 1, ry: f.ry, sk: '' }); left--;
        }
      }
    }
  }

  // ---- roofs
  if (st.trim !== 'none' && !st.inside) {
    let roofs = Math.round(40 * dens);
    for (const b of solid) {
      if (roofs <= 0) break;
      const top = b.y + b.h, fac = b.mat.startsWith('fac');
      if (top < 3.5 || Math.min(b.w, b.d) < 4 || b.sk.includes('t') || !(fac || MASONRY.has(b.mat) || METAL.has(b.mat))) continue;
      const dist = Math.hypot(b.x - ox, b.z - oz); if (dist > (fac ? 260 : 120)) continue;
      if (space.hit(b.x, b.z, Math.min(b.w, b.d) * 0.3, top + 0.05, top + 3, b)) continue;
      if (b.h < 1 && !space.hit(b.x, b.z, 0, top - b.h - 1, top - b.h - 0.1, b)) continue; // a canopy, not a roof
      if (b.mat === 'container' || (st.trim === 'meta' && b.mat !== 'fac3')) continue;
      if (dist > 150 && R() < 0.5) continue;
      rooftop(k, R, b, top, top > 14, st); roofs--;
    }
  }

  // ---- tabletops
  if (st.top) {
    const tops = [...solid.filter(b => b.y + b.h > 0.6 && b.y + b.h < 1.25 && Math.min(b.w, b.d) > 0.5 && b.w * b.d < 12 && b.mat !== 'fabric' && b.mat !== 'glass').map(b => ({ ...b, top: b.y + b.h }))];
    for (const m of marks) if (m.sk === 'round' && m.w > 1 && m.y + m.h > 0.6 && m.y + m.h < 1.2 && TIMBER.has(m.mat)) tops.push({ ...m, w: m.w * 0.65, d: m.d * 0.65, top: m.y + m.h });
    let n = Math.round(50 * dens);
    for (const t of tops) {
      for (let i = 0; i < 3 && n > 0; i++) {
        const [x, z] = toW(t, R.range(-0.38, 0.38) * t.w, R.range(-0.35, 0.35) * t.d);
        if (space.hit(x, z, 0.2, t.top + 0.02, t.top + 0.5)) continue;
        if (S.globe && Math.hypot(x - S.globe[0], z - S.globe[2]) < 0.8) continue;
        const r = R();
        if (st.top === 'pub') r < 0.6 ? bottle(k, R, x, t.top, z) : cup(k, R, x, t.top, z);
        else if (st.top === 'desk') r < 0.5 ? papers(k, R, x, t.top, z, R.range(0.01, 0.06)) : r < 0.75 ? cup(k, R, x, t.top, z) : books(k, R, x, t.top, z);
        else r < 0.5 ? books(k, R, x, t.top, z, 2) : cup(k, R, x, t.top, z);
        n--;
      }
    }
  }

  // ---- scatter over open ground
  if (st.stuff.length) {
    const open = st.stuff.includes('tuft');
    const n = Math.round(Math.min(open ? 140 : 30, area / (open ? 20 : 80)) * dens);
    for (let i = 0; i < n; i++) {
      const x = ox + R.range(-hw, hw), z = oz + R.range(-hl, hl), f = floorAt(x, z, 0.5);
      if (!f || space.hit(x, z, 0.4, f.y + 0.05, f.y + 1.5) || nearGoal(x, z, 1.5)) continue;
      const soft = SOFT.has(f.mat);
      if (open && soft) {
        const out = walk ? Math.abs(x) > L.hw + 0.5 || Math.abs(z) > L.hl + 0.5 : Math.hypot(x - cx, z - cz) > keep + 3;
        if (out && R() < 0.35) k.at(x, f.y, z, R() * 6, () => STUFF[R.pick(st.stuff)](k, R));
        else if (R() < 0.6 && (f.mat === 'grass' || f.mat === 'dirt' || f.mat === 'forest')) tuft(k, R, x, z, R.range(0.25, 0.45), f.y, 0xb0b088);
        else if (R() < 0.4) litter(k, R, x, f.y, z, true);
      } else if (!room || st.age[0] > 0.8) { if (Math.hypot(x - cx, z - cz) > 4 || walk) litter(k, R, x, f.y, z, soft); }
    }
    // weeds along the foot of walls outdoors
    if (!room && st.trim !== 'none' && st !== STYLES.yacht) for (const b of order.slice(0, 30)) for (const f of sides(b)) {
      for (let u = -Math.min(f.len, 40) / 2; u < Math.min(f.len, 40) / 2; u += R.range(1.5, 5) / dens) {
        const [x, z] = on(f, u, 0.15), fl = floorAt(x, z);
        if (fl && inArea(x, z) && (SOFT.has(fl.mat) || (HARD.has(fl.mat) && R() < 0.3)) && !space.hit(x, z, 0.1, fl.y + 0.1, fl.y + 1, b)) tuft(k, R, x, z, R.range(0.25, 0.45), fl.y, 0xa8a880);
      }
    }
  }
}

function route(S, g, st, R, dens, D, C, space, solid) {
  const k = S.k, tr = g.track, h = tr.half, rd = S.road;
  const P = {};
  const end = tr.len + 150;
  if (rd) {
    // wear on the carriageway
    const names = st.floor.filter(n => fits(n, rd.mat));
    const list = names.length ? names : HARD.has(rd.mat) ? ['crack', 'patch', 'oil', 'skid'] : ['skid', 'stain'];
    const gap = Math.max(7, (end + 50) / 350) / dens;
    for (let s = -50; s < end; s += gap * R.range(0.5, 1.5)) {
      let name = R.pick(list); if (name === 'litter' || name === 'leaves' || name === 'hazard') name = HARD.has(rd.mat) ? 'crack' : 'stain';
      const lane = tr.lane ? tr.lane(R.int(0, Math.max(0, tr.lanes - 1))) : 0;
      tr.at(s, Math.max(-h + 1, Math.min(h - 1, lane + R.range(-1, 1))), P);
      floorDecal(D, R, st, name, P.x, 0.006, P.z, PI - P.h, 1);
    }
    // debris in the gutter and beyond the kerb
    const edge = h + rd.edge, wild = st === STYLES.field || SOFT.has(rd.land || '');
    const step = Math.max(5, end / 400) / dens;
    for (const sd of [-1, 1]) for (let s = -50; s < end; s += step * R.range(0.5, 1.5)) {
      const r = R();
      if (r < 0.35) { tr.at(s, sd * (edge - 0.3), P); if (rd.walk || R() < 0.5) litter(k, R, P.x, 0, P.z, SOFT.has(rd.mat)); }
      else if (r < 0.5 && rd.walk) { tr.at(s, sd * (edge + R.range(1, 3)), P); floorDecal(D, R, st, R.pick(['stain', 'crack', st.kerb || 'stain']), P.x, 0.15, P.z, 0, 0.7); }
      else if (r < 0.62 && rd.walk && st.stuff.length) {
        tr.at(s, sd * (edge + 3.4), P);
        if (!space.hit(P.x, P.z, 1, 0, 2)) { const kind = R.pick(st.stuff.filter(n => n !== 'pallet' && n !== 'mail').concat('bin')); k.at(P.x, 0.15, P.z, sd > 0 ? -PI / 2 - P.h : PI / 2 - P.h, () => STUFF[kind](k, R)); }
      } else if (wild || S.hillH) {
        const x = sd * (edge + (rd.walk ? 4.5 : rd.verge || 0.6) + (sd < 0 ? rd.skipL || 0 : 0) + R() * 8); tr.at(s, x, P);
        const y = S.hillH && rd.land === undefined ? S.hillH(s, x) : rd.landY ?? 0;
        if (space.hit(P.x, P.z, 0.8, y, y + 2)) continue;
        if (st === STYLES.works) { if (R() < 0.3) k.at(P.x, y, P.z, R() * 6, () => STUFF[R.pick(st.stuff)](k, R)); else litter(k, R, P.x, y, P.z, true); }
        else if (g.set === 'desert') for (let i = 0; i < 3; i++) stone(k, R, P.x + R.range(-1, 1), y - 0.05, P.z + R.range(-1, 1), R.range(0.1, 0.4), 0xa08060);
        else if (R() < 0.75) tuft(k, R, P.x, P.z, R.range(0.5, 1.1), y - 0.08, 0xb0b088);
        else stone(k, R, P.x, y - 0.05, P.z, R.range(0.15, 0.45));
      }
    }
  }
  // buildings near the road
  const near = [];
  for (let s = -100; s < end + 200; s += 40) near.push(tr.at(s, 0, {}));
  const distTo = b => { let m = 1e9; for (const p of near) m = Math.min(m, Math.hypot(p.x - b.x, p.z - b.z)); return m; };
  let roofs = Math.round(110 * dens), walls = Math.round(200 * dens);
  for (const b of solid) {
    const top = b.y + b.h, fac = b.mat.startsWith('fac');
    if (top < 3 || Math.min(b.w, b.d) < 2) continue;
    const d = distTo(b);
    if (d > (fac ? 180 : 100)) continue;
    if (roofs > 0 && top > 4 && Math.min(b.w, b.d) > 5 && !b.sk.includes('t') && (fac || MASONRY.has(b.mat) || METAL.has(b.mat)) && b.mat !== 'container' && !space.hit(b.x, b.z, Math.min(b.w, b.d) * 0.3, top + 0.05, top + 3, b)) {
      if (b.h > 1 || space.hit(b.x, b.z, 0, b.y - 1, b.y - 0.1, b)) { rooftop(k, R, b, top, top > 14, st); roofs--; }
    }
    if (walls > 0 && d < 70 && b.y < 0.5 && b.h > 2.2 && (MASONRY.has(b.mat) || METAL.has(b.mat) || TIMBER.has(b.mat))) for (const f of sides(b)) {
      if (f.len < 2) continue;
      for (let i = 0; i < Math.min(4, f.len / 5); i++) {
        const u = R.range(-0.4, 0.4) * f.len, [x, z] = on(f, u, 0.6);
        if (space.hit(x, z, 0.4, 0.3, 2, b)) continue;
        if (st.wall.length && R() < 0.5) wallDecal(D, R, st, f, u, 0, b.h, space);
        else if (R() < 0.5) wallTrim(k, R, st, f, u, 0, b.h, space);
        else if (st.stuff.length && d > h + 8) { const [wx, wz] = on(f, u, 0.02); k.at(wx, rd?.landY ?? 0, wz, f.ry, () => STUFF[R.pick(st.stuff)](k, R)); }
        walls--;
      }
    }
  }
}
