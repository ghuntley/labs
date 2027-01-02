// Where loose clutter and stains go in each set. Pure data and placement; view/dress.js builds it.
// Clutter is visual only. Placement keeps it off anchors, props, cover and the routes people take.
import { rng } from '../../core/util.js';
import { OFFICE as O, LOBBY as L, ROOF as F, AIR } from './layout.js';

// Footprint radius and height of each kind, in metres. Flat kinds lie on the floor and may sit nearer to paths.
export const KINDS = {
  grit: { r: 0.3, h: 0.03, flat: true }, leaf: { r: 0.25, h: 0.02, flat: true }, butt: { r: 0.15, h: 0.01, flat: true }, paper: { r: 0.2, h: 0.02, flat: true },
  offcut: { r: 0.35, h: 0.06, flat: true },
  can: { r: 0.08, h: 0.13 }, bucket: { r: 0.2, h: 0.36 }, coil: { r: 0.3, h: 0.1 }, toolbox: { r: 0.3, h: 0.24 },
  pallet: { r: 0.7, h: 0.14 }, block: { r: 0.28, h: 0.2 }, cone: { r: 0.2, h: 0.5 }, pipe: { r: 0.6, h: 0.12 },
  bin: { r: 0.18, h: 0.34 }, files: { r: 0.25, h: 0.3 }, briefcase: { r: 0.26, h: 0.34 }, extinguisher: { r: 0.12, h: 0.55 },
  trays: { r: 0.3, h: 0.4 }, stanchion: { r: 0.2, h: 0.95 }, urn: { r: 0.18, h: 0.7 }, sign: { r: 0.2, h: 0.6 },
};
// Share of the clutter kept per quality tier.
export const DENSITY = [0, 0.4, 0.75, 1, 1];
export const density = q => (DENSITY[q.detail] ?? 1) * (q.handheld && q.detail === 2 ? 0.7 : 1);

const L0 = AIR.land, AX = (L0.x0 + L0.x1) / 2, AZ = (L0.z0 + L0.z1) / 2;
const air = (x0, z0, x1, z1) => [AX + x0, AZ + z0, AX + x1, AZ + z1];

// zones: [x0, z0, x1, z1, count, kinds, y]. put: hand-placed [kind, x, z, yaw, y].
// keep: extra rectangles nobody's clutter may enter. stains: [x0, z0, x1, z1, count, marks, size0, size1, y].
const ROOFY = ['grit', 'grit', 'grit', 'leaf', 'leaf', 'butt', 'offcut'];
const YARD = ['bucket', 'coil', 'toolbox', 'block', 'block', 'can', 'pipe', 'cone'];
export const DRESS = {
  'gov-roof': {
    seed: 11, clear: 1.2,
    zones: [
      [-15.9, -11.5, -15.2, 15.5, 26, ROOFY], [-15.5, 15.2, 15.5, 15.9, 26, ROOFY], [15.2, -11.5, 15.9, 15.5, 18, ROOFY], [-15, -11.9, 15, -11.4, 14, ROOFY],
      [-14, -10, 14, 14, 16, ['leaf', 'grit', 'butt']],
      [-15.6, 7.5, -14, 12.5, 6, YARD], [-2.4, 12.6, 1.2, 15, 4, YARD], [10.5, 12.4, 14, 13.8, 3, YARD], [13.8, -8, 15.6, -5.4, 3, YARD],
      [-12.5, -31.5, 12.5, -30.5, 8, ROOFY, F.pad.y], [-12.5, -30, -11.5, -14, 6, ROOFY, F.pad.y], [11.5, -30, 12.5, -15, 6, ROOFY, F.pad.y],
    ],
    put: [['pallet', -14.6, 9.2, 0.1], ['cone', -11.6, -30.6, 0, F.pad.y], ['cone', 11.6, -30.6, 0.5, F.pad.y], ['coil', -11.8, -28.8, 0, F.pad.y], ['toolbox', 11.9, -15, 1.4, F.pad.y]],
    keep: [[-9, -12, -5, 11], [2.5, -12, 7.5, -7], [-6, -5, 9, 2], [-8, -26, 8, -12]],
    stains: [[-14, -10, 14, 14, 22, ['grit', 'scuff', 'crack', 'damp', 'grit'], 0.8, 2.2], [-11, -30, 11, -14, 10, ['grit', 'crack', 'damp', 'scuff'], 1, 2.6, F.pad.y]],
  },
  'gov-air': {
    seed: 23, clear: 1.2,
    zones: [
      [...air(-6.3, -16, -5.6, 16), 22, ROOFY, L0.y], [...air(-6, 15.6, 6.5, 16.3), 12, ROOFY, L0.y], [...air(6.2, -8.5, 6.9, 8.5), 12, ROOFY, L0.y],
      [...air(-6, -6, -4.6, 0.5), 4, YARD, L0.y], [...air(-2, 14.8, 2.5, 16.2), 4, YARD, L0.y], [...air(3.5, -16.2, 6.8, -15.6), 2, YARD, L0.y],
    ],
    put: [['pallet', AX - 4.8, AZ + 7, 0.05, L0.y]],
    keep: [air(-3.6, -17, 3.6, 14.5), air(-7, -17, 7, -10), air(0, -6.5, 7, -1.5)],
    stains: [[...air(-5.5, -15.5, 6, 15.5), 20, ['grit', 'scuff', 'crack', 'damp'], 0.8, 2.2, L0.y]],
  },
  'gov-office': {
    seed: 5, clear: 0.6,
    zones: [[-4.4, 1.0, -3.9, 2.5, 2, ['files', 'paper']], [O.corr.x1 - 0.5, 5.6, O.corr.x1 - 0.1, 8, 2, ['files']]],
    put: [['bin', -3.5, -2.0, 0.4], ['briefcase', -4.25, -1.2, 1.5], ['extinguisher', O.corr.x1 - 0.15, 3.3, 0], ['files', O.corr.x0 + 0.3, 10.6, 1.6]],
    keep: [[-2.9, -7.4, 4.6, 2.6], [O.corr.x0 + 0.6, O.corr.z0, O.corr.x1 - 0.6, O.corr.z1]],
    stains: [[-4, -5, 4, 2.5, 5, ['scuff'], 0.6, 1.1], [5.2, -5, 6.8, 11, 5, ['scuff'], 0.6, 1.1]],
    faint: 0.35,
  },
  'gov-lobby': {
    seed: 31, clear: 1.0,
    zones: [],
    // Kept to the entrance hall, clear of the fight and the wall runs.
    put: [['urn', -7.9, 22.6, 0], ['urn', 7.9, 22.6, 0], ['stanchion', -6.6, 13, 0], ['stanchion', -6.6, 14.8, 0], ['stanchion', -6.6, 16.6, 0], ['trays', -3.9, 11.0, 0.1], ['sign', 7.6, 12, -0.6], ['bin', 4.1, 10.6, 0]],
    keep: [[-3, 10, 3, 24]],
    stains: [[-7, 11, 7, 23, 8, ['scuff', 'grit'], 0.8, 1.6]],
    faint: 0.3,
  },
};

// Plan rectangle [x0, z0, x1, z1] and height span of a collider.
function span(c) {
  if (c.min) return [c.min[0], c.min[2], c.max[0], c.max[2], c.min[1], c.max[1]];
  if (c.box) { const [x, y, z, w, h, d] = c.box; return [x - w / 2, z - d / 2, x + w / 2, z + d / 2, y - h / 2, y + h / 2]; }
  if (c.cyl) { const [x, y, z, r, h] = c.cyl; return [x - r, z - r, x + r, z + r, y, y + h]; }
  if (c.ramp) { const [x, y, z, w, h, d] = c.ramp, e = Math.max(w, d) / 2; return [x - e, z - e, x + e, z + e, y, y + h]; }
  return null;
}
const gap = (x, z, b) => Math.hypot(Math.max(b[0] - x, 0, x - b[2]), Math.max(b[1] - z, 0, z - b[3]));

// Returns a test (kind, x, y, z) -> true when that spot is free.
export function clearance(def, D) {
  const solids = (def.colliders || []).filter(c => !c.clip && c.tag !== 'floor' && c.tag !== 'ceiling' && c.tag !== 'tower').map(c => ({ b: span(c), cover: c.tag === 'cover' || c.tag === 'vault' })).filter(s => s.b);
  const spots = Object.values(def.anchors || {});
  const props = Object.values(def.props || {}).filter(p => p.pos && !p.hidden3d && p.kind !== 'pane');
  return (kind, x, y, z, placed = false) => {
    const K = KINDS[kind];
    for (const s of solids) {
      if (s.b[5] <= y + 0.05 || s.b[4] >= y + Math.max(K.h, 0.1)) continue;
      if (gap(x, z, s.b) < K.r * 0.8 + (s.cover && !K.flat && !placed ? 0.5 : 0)) return false;
    }
    if (K.flat) return true;
    const need = D.clear + K.r;
    for (const a of spots) if (Math.abs(a[1] - y) < 2 && Math.hypot(a[0] - x, a[2] - z) < need) return false;
    for (const p of props) if (Math.abs(p.pos[1] - y) < 2.5 && Math.hypot(p.pos[0] - x, p.pos[2] - z) < need) return false;
    for (const k of D.keep || []) if (gap(x, z, k) < K.r) return false;
    return true;
  };
}

// -> { items: [{kind, x, y, z, yaw, s, v}], stains: [{mark, x, y, z, size, rot}] }
// Lower densities keep a prefix of the same layout, so tiers agree.
export function scatter(id, def, share = 1) {
  const D = DRESS[id], items = [], stains = [];
  if (!D || share <= 0) return { items, stains };
  const r = rng(D.seed), free = clearance(def, D);
  for (const [kind, x, z, yaw = 0, y = 0] of D.put || []) items.push({ kind, x, y, z, yaw, s: 1, v: r(), put: true });
  for (const [x0, z0, x1, z1, n, kinds, y = 0] of D.zones) {
    let got = 0;
    for (let t = 0; t < n * 8 && got < n; t++) {
      const kind = r.pick(kinds), x = r.range(x0, x1), z = r.range(z0, z1), yaw = r() * 6.283, s = r.range(0.85, 1.15), v = r(), K = KINDS[kind];
      if (!free(kind, x, y, z)) continue;
      if (!K.flat && items.some(o => !KINDS[o.kind].flat && o.y === y && Math.hypot(o.x - x, o.z - z) < K.r + KINDS[o.kind].r)) continue;
      got++;
      if (got <= Math.ceil(n * share)) items.push({ kind, x, y, z, yaw, s, v });
    }
  }
  for (const [x0, z0, x1, z1, n, marks, a, b, y = 0] of D.stains || []) for (let i = 0; i < n; i++) {
    const st = { mark: r.pick(marks), x: r.range(x0, x1), y, z: r.range(z0, z1), size: r.range(a, b), rot: r() * 6.283 };
    if (i < Math.ceil(n * share)) stains.push(st);
  }
  return { items, stains };
}

// What the shared dressing toolkit (dress/) may add on top, as `env.dress`. The sets bring their own
// clutter and stains, so it mostly adds weathering and stays off the floors where people fight.
const clear = (...boxes) => boxes.map(box => ({ box, what: 'solid' }));
export const SHARED = {
  'gov-roof': { theme: 'deck', density: 0.7, layers: { open: false, top: false },
    keepOut: [...DRESS['gov-roof'].keep, ...clear([-11.5, F.z0, 11.5, 12], [-F.pad.x, F.pad.z0, F.pad.x, F.pad.z1])] },
  'gov-office': { theme: 'office', density: 0.5, layers: { base: false, corner: false, litter: false, top: false, wall: false, ceil: false },
    keepOut: DRESS['gov-office'].keep },
  'gov-lobby': { theme: 'lobby', density: 0.5, layers: { base: false, corner: false, top: false },
    keepOut: [...DRESS['gov-lobby'].keep, ...clear([-L.x, L.bank.z0, L.x, L.gate])] },
  // After the gunfight: stone chips, dust and soot. The hall has no paper or ceiling tiles to shed.
  'gov-lobby:wrecked': { theme: 'wreck', density: 0.5, layers: { open: false, ceil: false }, avoid: ['sheet', 'sheets', 'ceiling_tile', 'scraps'],
    keepOut: clear([-L.bank.x, L.bank.z0, L.bank.x, L.z0]) },
  'gov-shaft': false,
  'gov-air': false,
};
