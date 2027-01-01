// Habitat geometry shared by the browser and the hub: colliders, surfaces,
// forage spots and hazard lanes. The renderer dresses each collider by `kind`.
import { T, rng, clamp } from './tuning.js';

export const HALF = 110;

const box = (kind, x, z, w, d, h, o = {}) => ({ shape: 'box', kind, x, z, hw: w / 2, hd: d / 2, y0: o.y0 ?? 0, y1: (o.y0 ?? 0) + h, climb: o.climb ?? true, ...o.extra });
const cyl = (kind, x, z, r, h, o = {}) => ({ shape: 'cyl', kind, x, z, r, y0: o.y0 ?? 0, y1: (o.y0 ?? 0) + h, climb: o.climb ?? true, ...o.extra });
const zone = (kind, x, z, rx, rz = rx) => ({ kind, x, z, rx, rz });

function glasshouse() {
  const solids = [
    cyl('fountain', 0, -52, 17, 9),
    cyl('fountainTop', 0, -52, 5, 40, { climb: false }),
    // brick planter walls
    box('planter', -92, -40, 30, 90, 12),
    box('planter', 92, 30, 30, 100, 12),
    box('planter', 70, -88, 70, 26, 10),
    // potting bench: shelter underneath
    box('bench', 58, 52, 44, 22, 2.5, { y0: 16 }),
    cyl('benchLeg', 39, 44, 1.6, 16), cyl('benchLeg', 77, 44, 1.6, 16),
    cyl('benchLeg', 39, 60, 1.6, 16), cyl('benchLeg', 77, 60, 1.6, 16),
    // terracotta pots
    cyl('pot', 34, 8, 8, 13), cyl('pot', 50, -6, 6, 10), cyl('pot', 44, 22, 4.5, 7),
    cyl('pot', -70, 62, 9, 14), cyl('pot', -52, 74, 5, 8),
    cyl('pot', -48, -62, 7, 11),
    // brick steps up to the left planter
    box('bricks', -70, -20, 12, 20, 4), box('bricks', -73, -4, 8, 10, 8),
    box('bricks', 72, 0, 10, 16, 5),
    // watering can
    cyl('can', 62, -40, 8, 16),
    // stone lantern plinth and stepping stones
    box('plinth', -40, -86, 18, 14, 6),
    box('slab', 22, -22, 14, 10, 1),
    box('slab', -8, 44, 12, 9, 0.8),
    // fallen log arch over the path: shelter
    box('log', -62, 36, 30, 9, 6, { y0: 4 }),
    cyl('stump', -80, 36, 5, 10), cyl('stump', -45, 36, 4, 10),
    // nest stones
    cyl('rock', -16, 92, 6, 7), cyl('rock', 17, 94, 7, 8), cyl('rock', 0, 106, 9, 12),
  ];
  const pads = [[-44, 4, 6], [-32, -4, 6.5], [-20, 6, 6], [-30, 16, 5.5], [-12, -8, 5.5], [-46, -10, 5]];
  for (const [x, z, r] of pads) solids.push(cyl('pad', x, z, r, 0.5));
  return {
    id: 'glasshouse', name: 'The Glasshouse', sub: 'Morning under the ferns',
    crumb: 'seeds', feast: 'fig', hunter: 'toad', slam: 'trowel', sweep: 'sprinkler', snare: 'sap', drop: 'dew',
    nest: { x: 0, z: 86 }, exit: { x: 0, z: -94 },
    solids,
    water: [zone('pond', -30, 4, 30, 24)],
    snares: [zone('sap', 24, 30, 7, 6), zone('sap', -22, -40, 6, 7)],
    slicks: [],
    cover: [zone('fern', -30, 56, 11), zone('fern', 22, 62, 9), zone('fern', 70, -18, 10), zone('fern', -58, -40, 10), zone('fern', 30, -70, 10), zone('fern', -84, 84, 12)],
    feasts: [[-62, -62], [56, -62], [8, -14], [-78, 10]],
    drops: [[-14, 30], [40, -24], [-60, -8], [14, -76]],
    secret: { x: -94, z: -70, y: 12 },
    patrol: [[-10, -20], [50, -30], [20, 30], [-60, 50], [-60, -30]],
    lanes: [{ axis: 'x', at: -26, from: -100, to: 100, width: 12, speed: 45, every: 13, push: true }],
    hunters: 1,
  };
}

function avenue() {
  const solids = [
    // sidewalk along the left, curb at x = -30
    box('sidewalk', -75, 0, 90, 260, 5),
    box('hydrantBase', -44, 20, 12, 12, 2, { y0: 5 }),
    cyl('hydrant', -44, 20, 5, 30, { y0: 7 }),
    cyl('bin', -96, -30, 11, 34, { y0: 5 }),
    cyl('pole', -38, -60, 2.5, 80, { y0: 5, climb: false }),
    box('newsbox', -98, 50, 16, 16, 30, { y0: 5 }),
    box('papers', -70, 62, 18, 13, 6, { y0: 5 }),
    box('papers', -72, 60, 14, 11, 3, { y0: 11 }),
    // bench shelter on the sidewalk
    box('cityBench', -92, 6, 14, 44, 2, { y0: 20 }),
    box('benchLeg', -92, -12, 12, 2, 15, { y0: 5 }), box('benchLeg', -92, 24, 12, 2, 15, { y0: 5 }),
    // planter tree pit
    box('treePit', -46, -22, 18, 18, 3, { y0: 5 }),
    cyl('trunk', -46, -22, 4, 80, { y0: 8, climb: false }),
    // road clutter
    box('crate', 16, 62, 20, 16, 12),
    box('crate', 24, 78, 12, 12, 7),
    box('pallet', 96, 30, 30, 34, 3, { y0: 4.5 }),
    box('palletFoot', 83, 30, 4, 34, 4.5), box('palletFoot', 109, 30, 4, 34, 4.5),
    cyl('cone', 24, -56, 6, 4), cyl('coneTop', 24, -56, 3, 18, { y0: 4, climb: false }),
    cyl('cone', 86, -70, 6, 4), cyl('coneTop', 86, -70, 3, 18, { y0: 4, climb: false }),
    box('pizza', -8, -30, 26, 26, 3.5),
    cyl('cup', 92, -16, 5, 12),
    box('barrier', 98, -98, 28, 8, 10),
    box('brick', -18, 8, 10, 5, 3.5),
    box('carton', 100, 82, 18, 22, 14),
    cyl('tyre', -6, 106, 14, 10),
  ];
  return {
    id: 'avenue', name: 'Sunset Avenue', sub: 'Golden hour in the gutter',
    crumb: 'fries', feast: 'doughnut', hunter: 'pigeon', slam: 'shoe', sweep: 'traffic', snare: 'gum', drop: 'soda',
    nest: { x: -12, z: 84 }, exit: { x: -14, z: -96 },
    solids,
    water: [zone('puddle', 14, 6, 13, 11)],
    snares: [zone('gum', -62, 36, 6), zone('gum', 22, -34, 6, 5), zone('gum', -64, -62, 6)],
    slicks: [zone('oil', 54, -20, 12, 10)],
    cover: [zone('bags', -100, 86, 10), zone('bags', 100, 60, 9), zone('leaves', -22, -56, 8), zone('bags', 14, -88, 9)],
    feasts: [[-70, -84], [92, -44], [-70, -6], [96, 2]],
    drops: [[-60, 80], [24, 28], [0, -64], [100, -30]],
    secret: { x: 16, z: 62, y: 12 },
    patrol: [[-60, 0], [-60, -70], [8, -60], [22, 20], [-70, 40]],
    lanes: [
      { axis: 'z', at: 54, from: -420, to: 420, width: 34, len: 44, speed: 260, every: 8, offset: 0 },
    ],
    hunters: 1,
  };
}

function mainframe() {
  const solids = [
    // CPU and heatsink
    box('socket', 0, -30, 56, 56, 3),
    box('cpu', 0, -30, 40, 40, 3, { y0: 3 }),
    // RAM bank on the right: parallel walls with gaps
    box('ram', 62, -50, 4, 50, 22), box('ram', 74, -50, 4, 50, 22), box('ram', 86, -50, 4, 50, 22),
    box('ram', 62, 22, 4, 40, 22), box('ram', 74, 22, 4, 40, 22),
    // capacitors
    cyl('cap', -50, 40, 6, 18), cyl('cap', -64, 44, 6, 18), cyl('cap', -56, 56, 6, 14),
    cyl('cap', 52, -88, 6, 18), cyl('cap', -40, -80, 6, 18), cyl('cap', 54, 62, 5, 12),
    cyl('cap', -84, -10, 7, 22), cyl('cap', -84, 8, 7, 22),
    // chokes
    box('choke', -48, -20, 14, 14, 10), box('choke', -48, -40, 14, 14, 10), box('choke', -48, 0, 14, 14, 10),
    // chips
    box('chip', -10, 40, 26, 18, 3), box('chip', 24, 32, 14, 14, 2.5), box('chip', -80, -70, 24, 24, 4),
    box('chip', 90, 70, 20, 16, 3),
    // elevated copper bus bars: bridges and shelter
    box('busbar', -70, -44, 60, 8, 3, { y0: 12 }),
    box('busPost', -98, -44, 5, 8, 12), 
    box('vrm', -66, -44, 10, 10, 6),
    box('busbar', 8, 8, 50, 7, 3, { y0: 9 }),
    box('busPost', -15, 8, 5, 7, 9), box('busPost', 31, 8, 5, 7, 9),
    // expansion slot
    box('slot', -62, 76, 44, 6, 7),
    cyl('cell', 88, -4, 10, 3),
    box('port', -96, 84, 22, 30, 16),
    box('fins', 0, -106, 80, 8, 30, { climb: false }),
  ];
  return {
    id: 'mainframe', name: 'The Mainframe', sub: 'Warm silicon, live copper',
    crumb: 'sugar', feast: 'gummy', hunter: 'centipede', slam: 'arc', sweep: 'surge', snare: 'paste', drop: 'coolant',
    nest: { x: 10, z: 88 }, exit: { x: 0, z: -88 },
    solids,
    water: [],
    snares: [zone('paste', 14, 20, 7, 4), zone('paste', -30, 20, 6)],
    slicks: [],
    cover: [zone('cables', -30, 84, 10), zone('cables', 60, 90, 9), zone('cables', -100, -20, 9), zone('cables', 100, -90, 10), zone('cables', 22, -78, 7)],
    feasts: [[-70, -90], [98, -40], [-70, 20], [68, 56]],
    drops: [[-36, 50], [28, 48], [-24, -76], [52, -20]],
    secret: { x: -90, z: -44, y: 15 },
    patrol: [[-30, 10], [-30, -66], [40, -66], [42, 20], [0, 54]],
    lanes: [
      { axis: 'x', at: -64, from: -130, to: 130, width: 10, speed: 80, every: 8, offset: 0 },
      { axis: 'z', at: 40, from: 130, to: -130, width: 9, speed: 70, every: 10, offset: 3 },
    ],
    hunters: 2,
  };
}

function reef() {
  const solids = [
    // rock arch mid-field
    cyl('reefRock', -22, -10, 10, 26), cyl('reefRock', 22, -14, 11, 28),
    box('arch', 0, -12, 50, 16, 7, { y0: 18 }),
    cyl('reefRock', -70, 40, 14, 16), cyl('reefRock', -78, 30, 8, 24),
    cyl('reefRock', 72, 20, 13, 12), cyl('reefRock', 80, 30, 8, 20),
    cyl('reefRock', -60, -66, 15, 18),
    cyl('reefRock', 64, -70, 12, 22),
    cyl('table', 40, 52, 3, 12), cyl('tableTop', 40, 52, 14, 2.5, { y0: 12 }),
    cyl('table', -40, 30, 2.5, 9), cyl('tableTop', -40, 30, 10, 2, { y0: 9 }),
    cyl('brain', 10, 40, 8, 7), cyl('brain', -84, -16, 10, 9), cyl('brain', 30, -60, 7, 6),
    box('chest', 84, 74, 20, 13, 11),
    cyl('amphora', -30, -84, 6, 14),
    box('ledge', 96, -24, 26, 50, 8),
    cyl('clam', -6, -48, 7, 4),
    cyl('reefRock', -18, 100, 8, 12), cyl('reefRock', 20, 102, 9, 14),
  ];
  return {
    id: 'reef', name: 'The Sunken Gallery', sub: 'Hold your breath beneath the manta',
    crumb: 'flakes', feast: 'prawn', hunter: 'crab', slam: 'tentacle', sweep: 'current', snare: 'anemone', drop: 'air',
    nest: { x: 0, z: 86 }, exit: { x: 0, z: -94 },
    swim: true,
    solids,
    water: [],
    snares: [zone('anemone', -14, 22, 6), zone('anemone', 48, -30, 7), zone('anemone', -50, -30, 6)],
    slicks: [],
    cover: [zone('kelp', -50, 70, 11), zone('kelp', 60, -6, 10), zone('kelp', -90, -50, 11), zone('kelp', 20, -80, 9), zone('kelp', 56, 84, 9)],
    feasts: [[-80, -88], [90, -80], [-60, 0], [70, 50]],
    drops: [[-20, 56], [30, 20], [-44, -44], [44, -50], [-90, 10], [0, -70]],
    secret: { x: 0, z: -12, y: 25 },
    patrol: [[-40, 10], [-30, -50], [40, -44], [50, 20], [0, 60]],
    lanes: [{ axis: 'x', at: -36, from: 140, to: -140, width: 18, speed: 60, every: 10, push: true }],
    hunters: 2,
  };
}

// ------------------------------------------------------------------ queries
export function inside(s, x, z, pad = 0) {
  if (s.shape === 'cyl') return (x - s.x) ** 2 + (z - s.z) ** 2 < (s.r + pad) ** 2;
  return Math.abs(x - s.x) < s.hw + pad && Math.abs(z - s.z) < s.hd + pad;
}
export const inZone = (q, x, z, pad = 0) => ((x - q.x) / (q.rx + pad)) ** 2 + ((z - q.z) / (q.rz + pad)) ** 2 < 1;

// Highest walkable top at or below y + step.
export function groundAt(L, x, z, y = 1e9, step = T.stepUpCm) {
  let g = 0;
  for (const s of L.solids) if (s.y1 > g && s.y1 <= y + step && inside(s, x, z)) g = s.y1;
  return g;
}
export function topAt(L, x, z) {
  let g = 0;
  for (const s of L.solids) if (s.y1 > g && inside(s, x, z)) g = s.y1;
  return g;
}
export function covered(L, x, y, z) {
  if (Math.hypot(x - L.nest.x, z - L.nest.z) < T.nestRadiusCm + 3) return true;
  for (const s of L.solids) if (s.y0 >= y + 2 && s.y0 < y + 30 && inside(s, x, z)) return true;
  if (y < 8) for (const q of L.cover) if (inZone(q, x, z)) return true;
  return false;
}
export function surfaceAt(L, x, y, z) {
  for (const q of L.snares) if (inZone(q, x, z) && y <= q.y + 1) return 'snare';
  for (const q of L.slicks) if (inZone(q, x, z) && y <= q.y + 1) return 'slick';
  if (y < 0.3) for (const q of L.water) if (inZone(q, x, z)) return 'water';
  return 'ground';
}

// Push a circle out of solids that block the body at height y.
// Returns the blocking contact normal, if any.
export function collide(L, p, r, height = T.bodyHeightCm, step = T.stepUpCm) {
  let hit = null;
  for (let iter = 0; iter < 2; iter++) {
    for (const s of L.solids) {
      if (s.y1 <= p.y + step || s.y0 >= p.y + height) continue;
      let nx, nz, pen;
      if (s.shape === 'cyl') {
        const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), min = s.r + r;
        if (d >= min) continue;
        nx = d > 1e-6 ? dx / d : 1; nz = d > 1e-6 ? dz / d : 0; pen = min - d;
      } else {
        const cx = clamp(p.x, s.x - s.hw, s.x + s.hw), cz = clamp(p.z, s.z - s.hd, s.z + s.hd);
        const dx = p.x - cx, dz = p.z - cz, d = Math.hypot(dx, dz);
        if (d >= r) continue;
        if (d > 1e-6) { nx = dx / d; nz = dz / d; pen = r - d; }
        else {
          const ox = s.hw - Math.abs(p.x - s.x), oz = s.hd - Math.abs(p.z - s.z);
          if (ox < oz) { nx = Math.sign(p.x - s.x) || 1; nz = 0; pen = ox + r; }
          else { nx = 0; nz = Math.sign(p.z - s.z) || 1; pen = oz + r; }
        }
      }
      p.x += nx * pen; p.z += nz * pen;
      if (!hit || pen > hit.pen) hit = { nx, nz, pen, s };
    }
  }
  p.x = clamp(p.x, -HALF, HALF); p.z = clamp(p.z, -HALF, HALF);
  return hit;
}

function clear(L, x, z, pad) {
  if (Math.abs(x) > HALF - 6 || Math.abs(z) > HALF - 6) return false;
  for (const s of L.solids) if (s.y1 - s.y0 > 0 && s.y1 > 1.2 && !(s.kind === 'sidewalk') && inside(s, x, z, pad)) return false;
  return true;
}

function finish(L, index) {
  L.index = index;
  const base = (x, z) => (L.id === 'avenue' && x < -30 ? 5 : 0);
  L.base = base;
  for (const q of [...L.snares, ...L.slicks, ...L.cover, ...L.water]) q.y = base(q.x, q.z);
  // Forage trails: strings of crumbs that lead outward from the nest.
  const r = rng(1013 + index * 77);
  const spots = [];
  const ok = (x, z) => clear(L, x, z, 3) && Math.hypot(x - L.nest.x, z - L.nest.z) > 16 &&
    !L.snares.some(q => inZone(q, x, z, 2)) && !spots.some(s => Math.hypot(s.x - x, s.z - z) < 5);
  // An opening trail straight out of the nest.
  const hx = L.exit.x - L.nest.x, hz = L.exit.z - L.nest.z, hl = Math.hypot(hx, hz);
  for (let i = 0; i < 6; i++) {
    const d = 18 + i * 6, o = Math.sin(i * 0.8) * 2;
    const x = L.nest.x + (hx / hl) * d - (hz / hl) * o, z = L.nest.z + (hz / hl) * d + (hx / hl) * o;
    if (ok(x, z)) spots.push({ x, y: groundAt(L, x, z), z, v: 1 });
  }
  L.trail = spots.length;
  // Rich pickings on top of climbable things.
  for (const s of L.solids) {
    const size = s.shape === 'cyl' ? s.r : Math.min(s.hw, s.hd);
    if (!s.climb || size < 4.5 || s.y1 > 30 || s.kind === 'sidewalk' || s.y1 - base(s.x, s.z) < 2.5) continue;
    if (spots.length > 22) break;
    const n = size > 11 ? 2 : 1;
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = n > 1 ? size * 0.55 : 0;
      const x = s.x + Math.cos(a) * d, z = s.z + Math.sin(a) * d;
      if (Math.abs(x) > HALF - 4 || Math.abs(z) > HALF - 4 || topAt(L, x, z) !== s.y1) continue;
      spots.push({ x, y: s.y1, z, v: 2 });
    }
  }
  for (const s of L.solids) if (s.kind === 'pad') spots.push({ x: s.x, y: s.y1, z: s.z, v: 1 });
  let guard = 0;
  while (spots.length < 96 && guard++ < 2000) {
    let x = (r() * 2 - 1) * (HALF - 10), z = (r() * 2 - 1) * (HALF - 10);
    let a = r() * 6.283;
    const turn = (r() - 0.5) * 0.5;
    if (!ok(x, z) || L.water.some(q => inZone(q, x, z))) continue;
    for (let i = 0; i < 5 && spots.length < 96; i++) {
      if (!ok(x, z) || L.water.some(q => inZone(q, x, z))) break;
      const risky = L.lanes.some(l => !l.push && Math.abs((l.axis === 'z' ? x : z) - l.at) < l.width);
      spots.push({ x, y: groundAt(L, x, z), z, v: risky ? 2 : 1 });
      a += turn; x += Math.cos(a) * 7; z += Math.sin(a) * 7;
    }
  }
  L.spots = spots.map(s => ({ x: +s.x.toFixed(1), y: s.y, z: +s.z.toFixed(1), v: s.v }));
  L.feasts = L.feasts.map(([x, z]) => ({ x, z, y: base(x, z) }));
  L.drops = L.drops.map(([x, z]) => ({ x, z, y: base(x, z) }));
  L.patrol = L.patrol.map(([x, z]) => ({ x, z }));
  return L;
}

export const HABITATS = [glasshouse(), avenue(), mainframe(), reef()].map(finish);
export const habitat = i => HABITATS[clamp(i | 0, 0, HABITATS.length - 1)];

// ------------------------------------------------------------------ sweeps
// Deterministic hazard fronts travelling along lanes. `t` is seconds into the stage.
export function sweepAt(lane, t, i = 0) {
  const len = Math.abs(lane.to - lane.from), dur = len / lane.speed;
  const period = Math.max(lane.every, dur + T.sweepWarnSec + 0.5);
  const local = t - 6 - (lane.offset ?? i * 2);
  if (local < 0) return null;
  const n = Math.floor(local / period), u = local - n * period;
  const dir = Math.sign(lane.to - lane.from);
  if (u < T.sweepWarnSec) return { n, warn: u / T.sweepWarnSec, pos: lane.from, dir, live: false };
  const k = (u - T.sweepWarnSec) * lane.speed;
  if (k > len) return null;
  return { n, warn: 1, pos: lane.from + dir * k, dir, live: true };
}
export const SWEEP_HALF_LEN = 14;
export function inSweep(lane, sw, x, z, pad = 0) {
  if (!sw || !sw.live) return false;
  const across = lane.axis === 'z' ? x : z, along = lane.axis === 'z' ? z : x;
  return Math.abs(across - lane.at) < lane.width / 2 + pad && Math.abs(along - sw.pos) < (lane.len ?? SWEEP_HALF_LEN) + pad;
}
