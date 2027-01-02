// Procedural dressing for every place: clutter gathered along walls and in corners, debris
// underfoot, fittings overhead and decals worn into floors and walls. Pure data, seeded by place.
import { rng, clamp } from './util.js';

// Cells of assets/tex/decals.webp, in the order of tests/howling-dark/art/decals.py.
export const DECALS = ['crack', 'stain', 'oil', 'scorch', 'puddle', 'scuff', 'hazard', 'chevron', 'grate', 'moss', 'leaves', 'frost', 'drips', 'sigil', 'drift', 'glyph'];

// Clutter built in Blender: [half width, half depth, height, centre x, centre z].
export const CLUTTER = {
  k_cases: [0.83, 0.35, 0.88, 0.36, 0.02], k_canisters: [0.36, 0.37, 1.21, 0.18, 0.1], k_cart: [0.51, 0.28, 1.14, 0, 0], k_coil: [1.04, 0.36, 0.14, 0.68, 0],
  k_urn: [0.34, 0.32, 1.65, 0, 0], k_chest: [0.76, 0.33, 0.92, 0.14, 0], k_tomes: [0.55, 0.41, 0.53, 0.07, 0.15], k_candelabra: [0.35, 0.35, 1.96, 0, 0],
  k_plant: [0.4, 0.4, 2.1, 0, 0], k_arms: [0.6, 0.25, 2.65, 0, 0], k_crates: [0.74, 0.42, 1.25, 0.38, -0.05], k_sacks: [0.91, 0.54, 0.62, 0.01, -0.25],
  k_jars: [0.68, 0.5, 0.78, 0.02, 0.1], k_scrap: [0.74, 0.81, 0.69, -0.04, 0.19], k_bin: [1.05, 0.48, 1.24, 0.27, 0], k_rubble: [0.88, 0.68, 0.55, 0.05, -0.31],
  k_pebbles: [0.58, 0.58, 0.2, 0.15, -0.05], k_branch: [1.07, 0.5, 0.26, 0.06, 0], k_stump: [0.52, 0.51, 0.55, 0.02, 0], k_flowers: [0.35, 0.3, 0.5, 0, 0],
  k_embers: [0.62, 0.59, 0.35, 0, 0], k_wreck: [1.14, 0.82, 0.97, -0.1, -0.17],
};
export const FITTINGS = ['k_vent', 'k_duct'];

// How far wall panels stand proud of the wall, and the clear span between their ribs: [depth, face, from, to, height].
const PANELS = { bulkhead: [0.5, 0.265, -1.0, 1.5, 4], impwall: [0.6, 0.3, -1.5, 1.9, 6], concwall: [1.1, 0.36, -1.2, 1.9, 6], demwall: [1.5, 0.9, -1.9, 2.6, 14], gantry: [2, 0.46, -3.1, 3.9, 16] };

// Ground taken by the models a place is built from: [x0, x1, z0, z1, y0, y1].
const FOOT = {
  angel:[-1.1,1.1,-1,1,0,6.7], armchair:[-0.5,0.5,-0.5,0.4,0.2,1.5], banner:[-0.7,0.7,0,0.1,0.8,4], barrel:[-0.3,0.3,-0.3,0.3,0,0.9], barrier:[-1.5,1.5,-0.4,0.4,0,1.1], blackpillar:[-1,1,-1,1,0,12],
  blastdoor:[-2.3,2.3,0,0.8,0,4], block1:[-6.4,6.4,-5.2,5.4,0,46.3], block2:[-5.4,5.4,-5.2,5.4,0,34.3], block3:[-7.4,7.4,-6.2,6.4,0,62.3], bones:[-2.6,2.1,-3,1.5,-0.2,2.1],
  books:[-0.6,0.7,-0.5,0.6,0,1], booth:[-0.7,0.7,-0.6,0.6,0,2.8], brazier:[-0.5,0.5,-0.5,0.5,0,1.1], bunk:[-0.5,0.5,-1,1,0,0.6], bust:[-0.3,0.3,-0.3,0.3,0,2], cables:[-1.5,1.5,-10,0,0,1],
  cage:[-0.5,0.5,-0.5,0.5,0,2.4], candle:[-0.2,0.2,-0.2,0.2,0,1.8], cargo:[-0.8,0.8,-0.5,0.5,0,1], cargostack:[-0.8,2.7,-1.7,0.5,0,2], catwalk:[-2,2,-6,6,-0.8,1.1], cellbars:[-2,2,-0.1,0.1,0,3.6],
  chair:[-0.2,0.2,-0.2,0.2,0,1.1], charred:[-0.4,0.4,-0.5,0.4,-0.3,11.2], colonnade:[-8.7,8.7,-0.7,0.7,0,9.6], console:[-0.9,0.9,-0.4,0.5,0,1.7], container:[-1.3,1.3,-3,3.1,0,2.6],
  cot:[-0.4,0.4,-0.9,0.9,0,0.5], council:[-3.2,3.2,-1.3,1.3,-0.1,0.8], creche:[-0.7,0.7,-0.8,0.6,0,5], cushions:[-1.7,1.7,-1.5,1.5,0,1], deadtree:[-0.3,0.4,-0.3,0.6,-0.3,10.2],
  demarch:[-5.4,5.4,-1,1.6,0,18.3], dempillar:[-1.6,1.6,-1.6,1.6,0,22.5], desk:[-1,1,-0.5,0.5,0,1.2], drape:[-1.2,1.2,0.1,0.3,0,7.1], dummy:[-0.3,0.3,-0.3,0.3,0,1.8], elm:[-0.8,1,-0.9,0.9,-0.4,15.7],
  fountain:[-4.4,4.4,-4.4,4.4,0,3.9], greattree:[-5.9,6.5,-6.5,6.4,-0.5,30.3], holo:[-1.2,1.2,-1.2,1.2,0,1], hulk1:[-6.1,6.1,-4.1,4.6,-0.7,11.1], hulk2:[-4.5,4.5,-4.1,4.6,-0.9,13.1],
  idol:[-1.3,1.3,-1.3,1.3,0,6], impdoor:[-2,2,0,0.6,0,6], lamp:[-0.2,0.2,-0.2,0.2,0,4], locker:[-0.9,0.9,-0.2,0.3,0,2], log:[-3,3,-0.5,0.5,-0.1,0.8], machine:[-1.5,2.2,-1,1,0,3.4],
  manor1:[-7.3,7.3,-5.2,5.6,0,21.4], manor2:[-5.8,5.8,-5.2,5.6,0,37.5], masks:[-1.1,1.1,0,0.1,0.9,2.7], mat:[-4,4,-4,4,0,0], medbed:[-0.8,0.7,-1,1,0,2], megalith:[-0.6,0.8,-0.5,0.5,0.2,3.1],
  monitors:[-2.5,2.5,0,0.2,1,3.6], neon:[-0.5,0.5,-0.1,0.1,0,4], oak:[-1,1.2,-1.1,1.1,-0.4,12], olive:[-0.6,0.7,-0.7,0.7,-0.3,5.7], painting:[-1.2,1.2,-0.1,0.1,0,1.7], pavilion:[-8,8,-8,8,-0.6,12.1],
  perch:[-0.4,0.4,-0.4,0.3,0,2], pillar:[-0.8,0.8,-0.8,0.8,0,9], pine:[-0.5,0.5,-0.5,0.5,0,15], pipes:[-3,3,-0.2,0.2,-0.2,0.8], planter:[-1.5,1.6,-1,0.9,0,1.7], rack:[-0.8,0.8,-0.2,0.2,0,2],
  railing:[-2,2,0,0,0,1.1], relic:[-0.3,0.3,-0.3,0.3,0,1], relief:[-3,3,-0.3,0.6,0,7], rock1:[-1.6,2.2,-1.6,1.4,-0.2,1.4], rock2:[-1.6,2.1,-1.4,1.5,-0.3,2.3], rock3:[-3.2,3.3,-2.4,2.4,-0.3,1],
  rug:[-2,2,-3,3,0,0], ruinwall:[-6,6,-0.5,3.4,-1,6.3], scaffold:[-3,3,-1,1,0,10], screen:[-1.2,1.2,-0.3,0.1,0,1.9], seat:[-0.4,0.4,-0.5,0.3,0,1.4], serpdoor:[-6,6,-1.5,1.3,0,10],
  shelf:[-1.1,1.1,-0.2,0.2,0,2.6], shuttle:[-2.7,2.7,-8.7,8,0,7], sink:[-0.3,0.3,-0.2,0.2,0,1.2], sofa:[-1.2,1.2,-0.5,0.4,0.1,0.9], stall:[-1.5,1.5,-1.1,0.9,0,2.7], standard:[-0.3,0.3,0,0,-1.2,2.6],
  stonelamp:[-0.5,0.5,-0.6,0.6,0,2.3], stoneseat:[-0.8,0.8,-0.3,0.3,0,0.4], stump:[-0.8,0.8,-0.8,0.8,0,3.7], suitstand:[-0.4,0.4,-0.4,0.4,0,2.3], table:[-1,1,-0.5,0.5,0,0.8],
  tank:[-1.1,1.1,-1.1,1.2,0,5.2], teahut:[-5,5,-3,3,0,6.6], teatable:[-0.6,0.6,-0.6,0.6,0,0.9], terrace:[-8,8,-4,0.2,-1,4.9], throne:[-4.2,4.2,-4.2,4.2,0,20], trophy:[-0.4,0.4,-0.1,0.8,0,0.9],
  vitrine:[-0.5,0.5,-0.5,0.5,0,1.7]
};
const DOORS = new Set(['blastdoor', 'impdoor', 'demarch', 'serpdoor']);

// Decal sizes in metres, and how strongly each shows.
const SIZE = { crack: [2, 3.6, 0.6], stain: [1.8, 4, 0.6], oil: [1.2, 2.6, 0.8], scorch: [2.5, 4.5, 0.85], puddle: [2, 4.5, 0.8], scuff: [1.8, 3.2, 0.7], hazard: [2.2, 3, 0.5],
  chevron: [1.6, 2.2, 0.3], grate: [1, 1.4, 0.9], moss: [1.6, 3.4, 0.85], leaves: [1.8, 3.2, 0.95], frost: [3, 6, 0.5], drips: [2, 3.2, 1], sigil: [4, 6, 0.45], drift: [2.5, 5, 0.45], glyph: [4, 7, 0.22] };
const SQUARE = new Set(['hazard', 'chevron', 'grate']);

// edge: bulky things along the walls. low: things one steps over. floor, wall: decals.
// every: metres of wall per bulky piece. age: [grime, dust].
const STYLES = {
  ship: { edge: ['k_cases', 'k_canisters', 'k_cases', 'k_cart'], low: ['k_coil'], floor: ['scuff', 'stain', 'oil', 'grate', 'hazard', 'scuff'], wall: ['drips', 'stain'], duct: true, every: 7, age: [0.9, 0.4] },
  bridge: { edge: ['k_cases', 'k_canisters'], low: ['k_coil'], floor: ['scuff', 'grate', 'stain'], wall: [], every: 10, age: [0.5, 0.2] },
  med: { edge: ['k_cart', 'k_canisters', 'k_cart', 'k_cases'], low: ['k_coil'], floor: ['scuff', 'grate', 'stain', 'chevron'], wall: ['stain'], vent: true, every: 7, age: [0.35, 0.1] },
  works: { edge: ['k_cases', 'k_canisters', 'k_crates', 'k_scrap', 'k_cases', 'k_bin'], low: ['k_coil'], floor: ['oil', 'scuff', 'hazard', 'grate', 'chevron', 'stain', 'oil', 'crack'], wall: ['drips', 'stain', 'crack'], duct: true, vent: true, every: 7, age: [1.2, 0.7] },
  alarm: { edge: ['k_cases', 'k_wreck', 'k_scrap', 'k_canisters'], low: ['k_coil', 'k_embers'], floor: ['scorch', 'oil', 'scuff', 'crack', 'hazard', 'scorch'], wall: ['scorch', 'drips', 'crack'], every: 7, age: [1.2, 0.6] },
  breach: { edge: ['k_wreck', 'k_scrap', 'k_rubble'], low: ['k_embers', 'k_coil'], floor: ['scorch', 'scuff', 'crack', 'scorch'], wall: [], every: 9, age: [0.9, 0.5] },
  cell: { edge: ['k_jars'], low: ['k_coil'], floor: ['stain', 'grate', 'scuff', 'crack'], wall: ['drips', 'stain'], every: 12, age: [1.2, 0.6] },
  dungeon: { edge: ['k_rubble', 'k_jars'], low: ['k_pebbles'], floor: ['crack', 'stain', 'puddle', 'moss', 'grate'], wall: ['drips', 'crack', 'moss'], every: 8, age: [1.4, 0.8] },
  gym: { edge: ['k_arms', 'k_chest', 'k_cases'], low: [], floor: ['scuff', 'scuff', 'stain'], wall: [], every: 8, age: [0.6, 0.3] },
  court: { edge: ['k_urn', 'k_plant', 'k_candelabra', 'k_arms', 'k_chest'], low: [], floor: ['scuff'], mark: 'sigil', wall: [], every: 7, age: [0.3, 0.15], tidy: true },
  study: { edge: ['k_tomes', 'k_chest', 'k_candelabra', 'k_plant', 'k_urn', 'k_tomes'], low: [], floor: ['scuff', 'stain'], wall: [], every: 4, age: [0.5, 0.4] },
  home: { edge: ['k_chest', 'k_tomes', 'k_plant', 'k_cases'], low: [], floor: ['scuff', 'stain'], wall: [], every: 4, age: [0.6, 0.4] },
  den: { edge: ['k_jars', 'k_chest', 'k_candelabra', 'k_sacks', 'k_urn'], low: [], floor: ['stain', 'scuff', 'drift'], wall: ['drips', 'stain'], every: 4, age: [1.1, 0.6] },
  tea: { edge: ['k_urn', 'k_plant', 'k_jars', 'k_candelabra'], low: [], floor: ['leaves', 'scuff'], wall: [], every: 5, age: [0.4, 0.2], tidy: true },
  terrace: { edge: ['k_plant', 'k_jars', 'k_urn', 'k_plant'], low: [], floor: ['leaves', 'leaves', 'stain'], wall: [], every: 7, age: [0.6, 0.3], tidy: true },
  gothic: { edge: ['k_candelabra', 'k_urn', 'k_arms'], low: [], floor: ['crack', 'scuff'], mark: 'glyph', wall: [], every: 12, age: [0.6, 0.4], tidy: true, big: 1.3 },
  ruin: { edge: ['k_rubble', 'k_rubble', 'k_wreck'], low: ['k_pebbles', 'k_embers', 'k_pebbles'], floor: ['crack', 'scorch', 'stain', 'crack'], mark: 'glyph', wall: [], every: 7, age: [1.3, 0.9], big: 1.3 },
  oracle: { edge: ['k_rubble', 'k_tomes', 'k_candelabra'], low: ['k_coil', 'k_pebbles'], floor: ['crack', 'stain', 'moss'], mark: 'glyph', wall: [], every: 9, age: [1.2, 0.7] },
  bay: { edge: ['k_cases', 'k_canisters', 'k_cases'], low: ['k_coil'], floor: ['hazard', 'chevron', 'scuff', 'oil', 'grate'], wall: [], every: 14, age: [0.7, 0.3], big: 1.4 },
  frost: { edge: ['k_cases', 'k_canisters'], low: ['k_coil'], floor: ['frost', 'frost', 'frost', 'crack', 'hazard'], wall: [], every: 12, age: [0.6, 0.8], big: 1.4 },
  market: { edge: ['k_crates', 'k_sacks', 'k_jars', 'k_scrap', 'k_canisters', 'k_crates'], low: ['k_pebbles', 'k_coil'], floor: ['drift', 'crack', 'stain', 'oil', 'drift'], wall: [], every: 6, age: [1.4, 1], out: 1.2 },
  street: { edge: ['k_bin', 'k_crates', 'k_cases', 'k_scrap', 'k_bin', 'k_canisters'], low: ['k_coil'], floor: ['puddle', 'puddle', 'crack', 'grate', 'oil', 'stain', 'chevron'], wall: [], every: 6, age: [1.3, 0.3], out: 1.2 },
  dock: { edge: ['k_crates', 'k_cases', 'k_canisters', 'k_sacks'], low: ['k_coil'], floor: ['puddle', 'crack', 'oil', 'hazard', 'stain', 'grate'], wall: [], every: 10, age: [1.3, 0.4], sides: true },
  bazaar: { edge: ['k_crates', 'k_jars', 'k_cases', 'k_chest', 'k_urn', 'k_sacks', 'k_canisters'], low: ['k_coil'], floor: ['scuff', 'stain', 'grate', 'hazard', 'oil'], wall: [], every: 6, age: [0.9, 0.4], sides: true, out: 1 },
  city: { edge: ['k_urn', 'k_rubble', 'k_candelabra', 'k_crates'], low: ['k_pebbles'], floor: ['crack', 'moss', 'puddle', 'stain', 'leaves'], wall: [], every: 10, age: [1.1, 0.5], out: 2, big: 1.2 },
  keep: { edge: ['k_urn', 'k_candelabra', 'k_arms', 'k_plant'], low: [], floor: ['crack', 'moss', 'leaves'], wall: [], every: 8, age: [0.8, 0.4], tidy: true },
  garden: { wild: ['k_flowers', 'k_flowers', 'k_flowers', 'k_pebbles', 'k_branch'], floor: ['leaves', 'moss', 'leaves'], age: [0.8, 0.3] },
  wild: { wild: ['k_flowers', 'k_pebbles', 'k_branch', 'k_flowers', 'k_stump', 'k_pebbles'], floor: ['leaves', 'moss', 'leaves'], age: [0.9, 0.4] },
  burnt: { wild: ['k_embers', 'k_branch', 'k_stump', 'k_pebbles', 'k_wreck', 'k_branch'], floor: ['scorch', 'scorch', 'stain'], age: [1.4, 1] },
  strand: { wild: ['k_pebbles', 'k_pebbles', 'k_rubble'], floor: ['crack', 'drift'], mark: 'glyph', age: [1, 0.5], few: 0.4 },
  dream: { edge: ['k_rubble'], low: ['k_pebbles'], floor: ['crack'], mark: 'glyph', wall: [], every: 22, few: 1, age: [0.6, 0.3] },
  arena: { edge: ['k_rubble', 'k_wreck'], low: ['k_pebbles', 'k_embers'], floor: ['crack', 'scorch', 'scuff'], mark: 'sigil', wall: [], every: 18, age: [0.9, 0.5] },
  deck: { edge: [], low: [], floor: [], mark: 'sigil', faint: 0.4, wall: [], every: 99, age: [0.3, 0.1] },
};

const OF = {};
const use = (style, ids) => { for (const id of ids.split(' ')) OF[id] = style; };
use('ship', 'ship cabin hold'); use('bridge', 'bridge shuttle booth'); use('med', 'medica cubiculum clinic infirmary'); use('works', 'hangar bunker menagerie nursery arsenal');
use('alarm', 'hangar_alarm bay_dark'); use('breach', 'imperial_alarm impbridge'); use('cell', 'cell brig'); use('dungeon', 'prison'); use('gym', 'gym');
use('court', 'imperial council observatory observatory_dark stateroom supplicants throne palace'); use('study', 'office aquarium'); use('home', 'quarters cabinroom');
use('den', 'den'); use('tea', 'teahouse_low'); use('terrace', 'teahouse'); use('gothic', 'demiurge flames warroom hightower'); use('ruin', 'demiurge_dark'); use('oracle', 'oracle');
use('bay', 'bay'); use('frost', 'frost'); use('market', 'arslan'); use('street', 'station'); use('dock', 'docks'); use('bazaar', 'enigma'); use('city', 'vorgossos'); use('keep', 'delos');
use('garden', 'garden garden_night'); use('wild', 'meadow stream pavilion lakeshore'); use('burnt', 'pavilion_red lakeshore_red'); use('strand', 'sea');
use('dream', 'vision void'); use('arena', 'pit'); use('deck', 'orbit orbit_dark title');
export const styleOf = id => OF[id];

const TAU = Math.PI * 2;
// A turned rectangle on the ground.
const rect = (x, z, hw, hd, ry = 0, o) => ({ x, z, hw, hd, c: Math.cos(ry), s: Math.sin(ry), R: Math.hypot(hw, hd), ...o });
const local = (b, x, z) => { const dx = x - b.x, dz = z - b.z; return [dx * b.c - dz * b.s, dx * b.s + dz * b.c]; };
const world = (x, z, ry, lx, lz) => { const c = Math.cos(ry), s = Math.sin(ry); return [x + lx * c + lz * s, z - lx * s + lz * c]; };
const hits = (b, x, z, r) => { if (Math.abs(x - b.x) > b.R + r || Math.abs(z - b.z) > b.R + r) return false; const [lx, lz] = local(b, x, z); return Math.hypot(Math.max(Math.abs(lx) - b.hw, 0), Math.max(Math.abs(lz) - b.hd, 0)) < r || (Math.abs(lx) < b.hw && Math.abs(lz) < b.hd); };
function overlap(a, b, pad = 0) {
  if (Math.hypot(a.x - b.x, a.z - b.z) > a.R + b.R + pad) return false;
  for (const [ax, az] of [[a.c, -a.s], [a.s, a.c], [b.c, -b.s], [b.s, b.c]]) {
    const ext = q => Math.abs(q.c * ax - q.s * az) * q.hw + Math.abs(q.s * ax + q.c * az) * q.hd;
    if (Math.abs((b.x - a.x) * ax + (b.z - a.z) * az) > ext(a) + ext(b) + pad) return false;
  }
  return true;
}

export function dress(L) {
  const S = STYLES[OF[L.id]] || (L.terrain && !L.walk ? STYLES.wild : L.ceil ? STYLES.ship : STYLES.city);
  const r = rng(L.seed ^ 0x5bd1e995), B = L.bounds, room = L.roomSize;
  const out = { props: [], decals: [], solids: [], age: S.age, floor: null };
  const near = (x, z, m = 16) => x > B.x0 - m && x < B.x1 + m && z > B.z0 - m && z < B.z1 + m;

  // What already stands here, what lies flat on the floor, and the slabs one walks on.
  const taken = [], covers = [], slabs = [], panels = [];
  let inset = 0.12;
  for (const it of L.items) {
    if (it.prim) {
      if (it.rx || it.rz) continue;
      const top = it.y + (it.h || 0) / 2, bot = it.y - (it.h || 0) / 2;
      const b = it.prim === 'box' ? rect(it.x, it.z, it.w / 2, it.d / 2, it.ry) : rect(it.x, it.z, it.r, it.r, 0, { round: it.r });
      if (it.prim === 'ball' || it.open) continue;
      const g = L.ground(clamp(it.x, B.x0, B.x1), clamp(it.z, B.z0, B.z1));
      if (Math.abs(top - g) < 0.12 && bot < g - 0.1 && b.hw > 2 && b.hd > 2) slabs.push({ ...b, top, m: it.m, tint: it.tint });
      else if (top > g && top < g + 0.15 && bot > g - 0.1) covers.push(b);
      else if (bot < g + 2 && top > g + 0.15 && !(room && (Math.abs(it.x) > room.w / 2 || Math.abs(it.z - room.cz) > room.d / 2))) taken.push({ ...b, y0: bot - g, y1: top - g });
      continue;
    }
    if (!near(it.x, it.z)) continue;
    const s = it.s || 1, P = PANELS[it.m];
    if (P) { panels.push({ it, P, s }); inset = Math.max(inset, P[0] * s + 0.05); continue; }
    const F = FOOT[it.m]; if (!F) continue;
    const g = L.ground(it.x, it.z), y0 = it.y + F[4] * s - g, y1 = it.y + F[5] * s - g;
    const [x, z] = world(it.x, it.z, it.ry, (F[0] + F[1]) / 2 * s, (F[2] + F[3]) / 2 * s);
    const b = rect(x, z, (F[1] - F[0]) / 2 * s, (F[3] - F[2]) / 2 * s, it.ry, { y0, y1, m: it.m });
    if (y1 < 0.1 && y0 > -0.1) covers.push(b);
    else if (y0 < 2.2 && y1 > 0.1) taken.push(DOORS.has(it.m) ? { ...b, door: true } : b);
    else if (y0 < 4) taken.push({ ...b, high: true });
  }
  slabs.sort((a, b) => b.top - a.top);
  const natural = L.terrain && !L.walk;
  const slabAt = (x, z) => slabs.find(b => (b.round ? Math.hypot(x - b.x, z - b.z) < b.round : Math.abs(local(b, x, z)[0]) < b.hw && Math.abs(local(b, x, z)[1]) < b.hd));
  // Height of the ground under a point, or null where there is none to stand on.
  const floorAt = (x, z) => {
    const b = slabAt(x, z); if (b) return b.top;
    if (!L.terrain || (L.walk && L.height(x, z) < L.ground(x, z) - 0.5)) return null;
    const h = L.height(x, z);
    if (L.water && h < L.water.y + 0.1 && (!L.water.w || (Math.abs(x - L.water.x) < L.water.w / 2 && Math.abs(z - L.water.z) < L.water.d / 2))) return null;
    return h;
  };
  const main = slabAt(L.spawn.x, L.spawn.z) || slabs[0];
  out.floor = main ? { m: main.m, tint: main.tint } : L.terrain ? { m: L.terrain.a, tint: L.terrain.tintA } : null;

  // Where people gather.
  const keep = [{ ...L.spawn, r: 3.5 }, { x: L.spawn.x - Math.sin(L.spawn.yaw) * 4, z: L.spawn.z - Math.cos(L.spawn.yaw) * 4, r: 4 }, ...L.stops.map(s => ({ ...s, r: 2.6 })), ...L.extrasCast.map(e => ({ ...e, r: 1.3 }))];
  for (const a of Object.values(L.anchors)) { keep.push({ x: a.x, z: a.z, r: 3 }); if (a.alt) keep.push({ ...a.alt, r: 3 }); }
  for (const e of L.emitters) if (e.kind === 'fire' && e.y - L.ground(e.x, e.z) < 1) keep.push({ x: e.x, z: e.z, r: 1.5 * e.s });
  const clearOf = (x, z, k = 1) => keep.every(p => Math.hypot(p.x - x, p.z - z) > p.r * k) && !(L.ring && Math.hypot((x - L.ring.x) / (L.ring.rx + 1.5), (z - L.ring.z) / (L.ring.rz + 1.5)) < 1);
  const placed = [];
  const free = (b, pad = 0.15) => !taken.some(t => !t.high && overlap(b, t, t.door ? 1.2 : pad)) && !placed.some(t => overlap(b, t, 0.1)) && !L.solids.some(s => (s.r !== undefined ? hits(b, s.x, s.z, s.r + pad) : overlap(b, { ...s, R: Math.hypot(s.hw, s.hd) }, pad)));
  const covered = (x, z, rad) => covers.some(c => (c.round ? Math.hypot(x - c.x, z - c.z) < c.round + rad : hits(c, x, z, rad)));

  // Put a piece with its footprint centred on x, z.
  const put = (m, x, z, ry, s, solid) => {
    const [hw, hd, h, cx, cz] = CLUTTER[m], b = rect(x, z, hw * s, hd * s, ry);
    const y = floorAt(x, z); if (y === null) return false;
    if (!slabAt(x, z) && Math.abs(L.height(x + 0.6, z) - L.height(x - 0.6, z)) + Math.abs(L.height(x, z + 0.6) - L.height(x, z - 0.6)) > 0.6) return false;
    const [ox, oz] = world(x, z, ry, -cx * s, -cz * s), v = r.range(0.85, 1.1);
    out.props.push({ m, x: ox, y: y - (natural ? 0.03 : 0), z: oz, ry, s, tint: [v, v, v], rank: solid ? 0 : r(), low: h * s < 0.4 });
    placed.push(b);
    if (solid) out.solids.push({ x, z, hw: hw * s * 0.9, hd: hd * s * 0.9, c: b.c, s: b.s, top: y + h * s });
    return b;
  };
  const tryPut = (m, x, z, ry, s, solid, k = 1) => {
    const [hw, hd] = CLUTTER[m], b = rect(x, z, hw * s, hd * s, ry);
    if (!clearOf(x, z, k) || !free(b) || (solid && covered(x, z, 0.2))) return false;
    for (const [i, j] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { const [px, pz] = world(x, z, ry, i * hw * s, j * hd * s); if (floorAt(px, pz) === null) return false; }
    return put(m, x, z, ry, s, solid);
  };
  const decal = (kind, x, z, o = {}) => {
    const [a, b, alpha] = SIZE[kind], size = o.size || r.range(a, b) * (S.big ? 1.3 : 1);
    const y = floorAt(x, z); if (y === null) return false;
    const slab = slabAt(x, z);
    if (slab) for (let i = 0; i < 4; i++) { const t = i * 1.571 + 0.785; if (slabAt(x + Math.cos(t) * size * 0.5, z + Math.sin(t) * size * 0.5) !== slab) return false; }
    if (covered(x, z, size * 0.4)) return false;
    if (out.decals.some(d => !d.wall && Math.hypot(d.x - x, d.z - z) < (d.size + size) * (SQUARE.has(kind) || SQUARE.has(d.kind) ? 0.6 : 0.35))) return false;
    if (SQUARE.has(kind) && (taken.some(t => !t.high && hits(t, x, z, size * 0.5)) || placed.some(t => hits(t, x, z, size * 0.5)))) return false;
    out.decals.push({ kind, x, y, z, size, ry: o.ry ?? (SQUARE.has(kind) ? r.int(0, 3) * Math.PI / 2 : r() * TAU), a: o.a ?? alpha, drape: !slab, rank: o.rank ?? r(), tint: o.tint });
    return true;
  };

  const W = B.x1 - B.x0, D = B.z1 - B.z0, area = L.circle ? Math.PI * L.circle ** 2 : W * D;
  const anywhere = (m = 0) => {
    if (L.circle) { const a = r() * TAU, d = Math.sqrt(r()) * (L.circle + m); return [Math.cos(a) * d, Math.sin(a) * d]; }
    return [r.range(B.x0 - m, B.x1 + m), r.range(B.z0 - m, B.z1 + m)];
  };

  // A single great mark in the middle of the floor.
  if (S.mark) {
    const c = L.circle ? { x: 0, z: 0 } : { x: (B.x0 + B.x1) / 2, z: (B.z0 + B.z1) / 2 };
    const size = clamp(Math.min(W, D) * 0.3, 3.5, 9);
    const spots = L.id === 'sea' ? [[0, -64]] : [[c.x, c.z], [c.x, c.z + D * 0.22], [c.x, c.z - D * 0.22], [c.x, c.z + D * 0.32], [c.x + W * 0.25, c.z], [c.x - W * 0.25, c.z]];
    for (const k of [1, 0.7, 0.5]) if (spots.some(([x, z]) => Math.hypot(x - L.spawn.x, z - L.spawn.z) > size * k * 0.5 + 1 && !taken.some(t => !t.high && hits(t, x, z, size * k * 0.3)) && decal(S.mark, x, z, { size: size * k, rank: 0, ry: 0, a: SIZE[S.mark][2] * (S.faint || 1) }))) break;
  }

  if (S.wild) {
    // Growth gathers in clumps off the beaten path.
    const path = (x, z) => (L.terrain.mask ? L.terrain.mask(x, z) : 0);
    const n = Math.round(clamp(area / 28, 30, 110) * (S.few || 1));
    let made = 0;
    for (let i = 0; i < n * 6 && made < n; i++) {
      const [cx, cz] = anywhere(8), m = r.pick(S.wild), big = CLUTTER[m][2] > 0.52;
      const inside = cx > B.x0 - 0.5 && cx < B.x1 + 0.5 && cz > B.z0 - 0.5 && cz < B.z1 + 0.5;
      if (big && inside && Math.min(cx - B.x0, B.x1 - cx, cz - B.z0, B.z1 - cz) > 3) continue;
      const k = big || m === 'k_embers' ? 1 : r.int(1, m === 'k_flowers' ? 5 : 3);
      for (let j = 0; j < k; j++) {
        const x = cx + (j ? r.range(-1.8, 1.8) : 0), z = cz + (j ? r.range(-1.8, 1.8) : 0);
        if (natural && L.grass && path(x, z) > 0.25 && !(m === 'k_pebbles' && path(x, z) < 0.8)) continue;
        if (S.few && slabAt(x, z) && Math.abs(x) < 8) continue; // the landing is kept clear
        if (tryPut(m, x, z, r() * TAU, r.range(0.8, 1.3), big && inside, big ? 1 : 0.7)) made++;
      }
    }
  } else {
    // The line that bulky things stand against: [x, z, inward x, inward z] along each side.
    const sides = [];
    if (L.circle) {
      const R = L.ceil ? L.circle + 0.8 - 0.25 : L.circle + 0.2;
      sides.push({ len: TAU * R, at: t => { const a = t / R; return [Math.cos(a) * R, Math.sin(a) * R, -Math.cos(a), -Math.sin(a)]; } });
    } else {
      const o = S.out || 0;
      let x0 = B.x0 - o, x1 = B.x1 + o, z0 = B.z0 - (S.sides || o ? 0 : o), z1 = B.z1 + (S.sides || o ? 0 : o);
      if (room) { x0 = -room.w / 2 + inset; x1 = room.w / 2 - inset; z0 = room.cz - room.d / 2 + inset; z1 = room.cz + room.d / 2 - inset; }
      sides.push({ len: z1 - z0, at: t => [x0, z0 + t, 1, 0] }, { len: z1 - z0, at: t => [x1, z0 + t, -1, 0] });
      if (!S.sides && !o) sides.push({ len: x1 - x0, at: t => [x0 + t, z0, 0, 1], far: true }, { len: x1 - x0, at: t => [x0 + t, z1, 0, -1] });
    }
    const open = (x, z, y) => room && !L.items.some(it => it.prim === 'box' && it.m !== 'glow' && Math.abs(x - it.x) < it.w / 2 + 0.05 && Math.abs(z - it.z) < it.d / 2 + 0.05 && Math.abs(y - it.y) < it.h / 2);
    const ring = L.circle && L.items.find(it => it.prim === 'cyl' && it.open);
    const walled = (x, z, nx, nz) => {
      if (room) return !open(x - nx * (inset + 0.3), z - nz * (inset + 0.3), 1);
      if (ring && ring.arc) { const a = ((Math.atan2(x, z) - ring.ry) % TAU + TAU) % TAU; return a > 0.1 && a < ring.arc - 0.1; }
      return true;
    };
    const most = clamp(Math.round(area / 40), 5, 22);
    for (const sd of sides) {
      if (!S.edge.length) break;
      for (let t = r.range(0.8, S.every); t < sd.len - 0.8; t += S.every * r.range(0.6, 1.4)) {
        const [x, z, nx, nz] = sd.at(t);
        if (!walled(x, z, nx, nz) || out.solids.length >= most) continue;
        const face = Math.atan2(nx, nz), group = S.tidy ? 1 : r.int(1, area < 1500 ? 2 : 3);
        let along = 0;
        for (let g = 0; g < group; g++) {
          const m = r.pick(S.edge), s = (S.big || 1) * (S.tidy ? 1 : r.range(0.9, 1.15)), [hw, hd] = CLUTTER[m];
          const tt = t + along + (g ? hw * s : 0); if (tt > sd.len - hw * s) break;
          const [px, pz, qx, qz] = sd.at(tt), d = hd * s + 0.08;
          const ry = (L.circle ? Math.atan2(qx, qz) : face) + (S.tidy ? 0 : r.range(-0.18, 0.18));
          if (!tryPut(m, px + qx * d, pz + qz * d, ry, s, true)) break;
          along += hw * s * 2 + 0.25;
          const soft = S.floor.filter(f => !SQUARE.has(f));
          if (g === 0 && soft.length && r() < 0.3) decal(r.pick(soft), px + qx * 1.6, pz + qz * 1.6);
        }
      }
      // things dropped a little further out
      if (S.low.length) for (let t = r.range(1, 6); t < sd.len - 1; t += r.range(8, 16)) {
        const [x, z, nx, nz] = sd.at(t), d = r.range(0.8, 2.6);
        if (walled(x, z, nx, nz)) tryPut(r.pick(S.low), x + nx * d, z + nz * d, Math.atan2(nx, nz) + r.range(-0.5, 0.5) + (r() < 0.5 ? Math.PI : 0), r.range(0.8, 1.2) * (S.big || 1), false, 0.8);
      }
    }
    // cramped rooms: look along every wall for a gap that will take something small
    if (S.edge.length && out.solids.length < 3) {
      const small = [...new Set(S.edge)].sort((a, b) => CLUTTER[a][0] * CLUTTER[a][1] - CLUTTER[b][0] * CLUTTER[b][1]);
      for (let i = 0; i < 200 && out.solids.length < 3; i++) {
        const sd = r.pick(sides), [x, z, nx, nz] = sd.at(r.range(0.6, sd.len - 0.6)), m = small[i % Math.min(3, small.length)], d = CLUTTER[m][1] * 0.85 + 0.08;
        if (walled(x, z, nx, nz)) tryPut(m, x + nx * d, z + nz * d, Math.atan2(nx, nz), 0.85, true, 0.7);
      }
    }
    // and beside whatever already stands in the open
    if (S.edge.length && !S.tidy) for (const t of taken) {
      if (t.high || t.door || t.R > 6 || t.R < 0.8 || r() > 0.45 || out.solids.length >= most + 4) continue;
      const m = r.pick(S.edge), s = (S.big || 1) * 0.95, [hw, hd] = CLUTTER[m], ry = Math.atan2(t.s, t.c), sg = r() < 0.5 ? 1 : -1;
      const [x, z] = world(t.x, t.z, ry, sg * (t.hw + hw * s + 0.25), 0);
      const inside = L.circle ? Math.hypot(x, z) < L.circle : x > B.x0 && x < B.x1 && z > B.z0 && z < B.z1;
      if (inside && Math.hypot(x - L.arena.x, z - L.arena.z) > L.arena.r * 0.8) tryPut(m, x, z, ry + r.range(-0.3, 0.3), s, true);
    }
  }

  // Wear across the open floor.
  if (S.floor.length) {
    const n = Math.round(clamp(area / (S.tidy ? 220 : S.wild ? 110 : S.few ? 120 : 45), 3, S.tidy ? 10 : 32));
    let made = 0;
    const used = {};
    for (let i = 0; i < n * 5 && made < n; i++) {
      const [x, z] = anywhere(natural ? 4 : -0.5), k = r.pick(S.floor);
      if ((k === 'hazard' || k === 'chevron') && (used[k] || 0) >= 2) continue;
      if (decal(k, x, z)) { made++; used[k] = (used[k] || 0) + 1; }
    }
    // scorching under every fire on the ground
    for (const e of L.emitters) if (e.kind === 'fire' && Math.abs(e.y - L.ground(e.x, e.z)) < 0.6) decal('scorch', e.x, e.z, { size: 3 + e.s * 2, rank: 0 });
  }

  // Stains and cracks on walls, and fittings.
  if (room) {
    const wallSpots = [];
    if (panels.length) for (const { it, P, s } of panels) {
      const [x, z] = world(it.x, it.z, it.ry, (P[2] + P[3]) / 2 * s, P[1] * s);
      wallSpots.push({ x, z, ry: it.ry, w: (P[3] - P[2]) * s, h: P[4] * s, m: it.m });
    } else {
      const hw = room.w / 2, hd = room.d / 2;
      for (let t = 1.5; t < room.d - 1; t += 3) wallSpots.push({ x: -hw, z: room.cz - hd + t, ry: Math.PI / 2, w: 3, h: room.h }, { x: hw, z: room.cz - hd + t, ry: -Math.PI / 2, w: 3, h: room.h });
      for (let t = 1.5; t < room.w - 1; t += 3) wallSpots.push({ x: -hw + t, z: room.cz - hd, ry: 0, w: 3, h: room.h, far: true }, { x: -hw + t, z: room.cz + hd, ry: Math.PI, w: 3, h: room.h });
    }
    for (const p of wallSpots) {
      if (p.m === 'impwall' || p.m === 'demwall') continue;
      const nx = Math.sin(p.ry), nz = Math.cos(p.ry);
      const backed = (y, half) => p.m || [-half, 0, half].every(o => [-half, half].every(v => L.items.some(it => it.prim === 'box' && it.m !== 'glow' && Math.abs(p.x - nx * 0.3 + nz * o - it.x) < it.w / 2 && Math.abs(p.z - nz * 0.3 - nx * o - it.z) < it.d / 2 && Math.abs(y + v - it.y) < it.h / 2)));
      const hidden = (y, half) => taken.some(t => t.y0 < y + half && t.y1 > y - half && t.hw + t.hd > 0.3 && !(t.m === undefined && Math.min(t.hw, t.hd) < 0.1) && hits(t, p.x + nx * 0.2, p.z + nz * 0.2, half));
      if (S.vent && (!p.m || p.m === 'concwall') && p.w > 2.4 && r() < 0.3 && backed(2.2, 1.1) && !hidden(1.8, 1.1)) {
        const y = p.m ? 1.6 : 1.9;
        if (!p.m || room.h > 6) { out.props.push({ m: 'k_vent', x: p.x, y, z: p.z, ry: p.ry, s: 1, rank: 0, low: true }); continue; }
      }
      if (!S.wall?.length || r() > 0.55) continue;
      let kind = r.pick(S.wall); const [a, b, alpha] = SIZE[kind];
      let size = Math.min(r.range(a, b) * (p.h > 8 ? 1.6 : 1), p.w * 0.95, room.h * 0.6);
      let y = kind === 'drips' ? Math.min(p.h, room.h) * 0.72 - size / 2 : kind === 'moss' ? size / 2 : r.range(size / 2, Math.max(size / 2, Math.min(room.h - size / 2, 4)));
      if (p.m === 'bulkhead') { const s = p.h / 4; size = 1.0 * s; y = 2.02 * s; kind = kind === 'crack' ? 'stain' : kind; } // the clear plate above the grille
      if (!backed(y, size / 2) || hidden(y, size * 0.4)) continue;
      // a skin laid over the wall, such as tiling, carries the mark on its face
      const skin = taken.find(t => t.m === undefined && Math.min(t.hw, t.hd) < 0.1 && hits(t, p.x, p.z, 0.2));
      if (skin && y - size / 2 < skin.y1) continue;
      out.decals.push({ kind, wall: true, x: p.x, y, z: p.z, size, ry: p.ry, spin: kind === 'drips' ? 0 : r() * TAU, a: Math.min(1, alpha * 1.5), rank: r() });
    }
    // services slung under the ceiling
    if (S.duct && room.h <= 12 && room.d >= 12) {
      const s = room.h > 8 ? 1.6 : 1, len = 6 * s, n = Math.floor((room.d - 2) / len);
      for (const sg of [-1, 1]) {
        const x = sg * Math.max(room.w * 0.28, Math.min(room.w * 0.2, 3) + 1.2 * s);
        if (Math.abs(x) > room.w / 2 - inset - 0.8 * s) continue;
        for (let i = 0; i < n; i++) out.props.push({ m: 'k_duct', x, y: room.h, z: room.cz + (i - (n - 1) / 2) * len, ry: sg * Math.PI / 2, s, rank: 0, low: true });
      }
    }
  }
  return out;
}
