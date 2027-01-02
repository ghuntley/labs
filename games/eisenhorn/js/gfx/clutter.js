// The last pass over a place: how weathered it is, the colour its floor throws back,
// decals laid over floors and walls, and small clutter gathered along the margins.
import { rng } from '../../core/util.js';
import { TEX } from './manifest.js';

const D = { grime: 0, cracks: 1, scorch: 2, leak: 3, oil: 4, moss: 5, leaves: 6, papers: 7, hazard: 8, sigil: 9, poster: 10, rust: 11, tyres: 12, frost: 13, grate: 14, scuffs: 15 };

// age: [weathering, moss, soot, dust]; floor and wall: decals; bits: kinds of clutter.
const LOOKS = {
  cathedral: { age: [0.35, 0, 0, 0.2], floor: ['grime', 'cracks', 'scuffs'], wall: ['leak', 'grime'], bits: ['wax', 'chips'], sigil: 1 },
  tomb: { age: [0.9, 0.35, 0.2, 0.6], floor: ['grime', 'cracks', 'cracks', 'moss'], wall: ['leak', 'cracks', 'moss'], bits: ['chips', 'chips', 'wax'] },
  manor: { age: [0.2, 0, 0, 0.1], floor: ['scuffs'], wall: [], bits: ['books'] },
  study: { age: [0.25, 0, 0, 0.15], floor: ['scuffs', 'papers'], wall: [], bits: ['books', 'books'] },
  ship: { age: [0.5, 0, 0.1, 0.15], floor: ['oil', 'scuffs', 'scuffs', 'grate', 'grime'], wall: ['rust', 'leak', 'grime'], bits: ['cable', 'cans', 'scrap'] },
  cryo: { age: [0.45, 0, 0, 0.1], floor: ['frost', 'grate', 'scuffs', 'grime'], wall: ['leak', 'frost', 'rust'], bits: ['cable', 'cans'] },
  prison: { age: [0.9, 0.3, 0.3, 0.5], floor: ['grime', 'cracks', 'grate', 'scuffs'], wall: ['leak', 'cracks', 'grime'], bits: ['chips', 'straw', 'cans'] },
  industry: { age: [0.9, 0, 0.4, 0.5], floor: ['oil', 'oil', 'grime', 'grate', 'tyres', 'scorch', 'hazard'], wall: ['rust', 'leak', 'poster'], bits: ['cable', 'cans', 'scrap', 'pipe'] },
  train: { age: [0.2, 0, 0, 0.1], floor: ['grime'], wall: [], bits: [] },
  cavern: { age: [0.8, 0.5, 0, 0.4], floor: ['grime', 'cracks', 'moss'], wall: [], bits: ['chips', 'chips', 'stones'], hdri: 'cave' },
  ice: { age: [0.6, 0, 0, 0], floor: ['frost', 'cracks'], wall: ['frost', 'leak'], bits: ['stones', 'shards'] },
  mountain: { age: [0.6, 0, 0, 0], floor: ['frost'], wall: [], bits: ['stones', 'shards'] },
  wild: { age: [0.7, 0.8, 0, 0.1], floor: ['leaves', 'leaves', 'moss'], wall: ['moss', 'leak'], bits: ['twigs', 'stones', 'twigs'] },
  swamp: { age: [0.8, 0.9, 0, 0], floor: ['leaves', 'grime', 'leaves'], wall: ['moss'], bits: ['twigs', 'stones'] },
  waste: { age: [0.9, 0, 0.1, 0.9], floor: ['cracks', 'grime', 'tyres'], wall: ['cracks', 'leak'], bits: ['stones', 'chips', 'scrap'] },
  xeno: { age: [0.5, 0, 0, 0.2], floor: ['cracks', 'grime'], wall: [], bits: ['shards', 'stones'] },
  coast: { age: [0.6, 0.3, 0, 0.2], floor: ['grime', 'cracks', 'grate'], wall: ['leak', 'cracks'], bits: ['stones', 'chips'] },
  street: { age: [0.6, 0.15, 0.15, 0.3], floor: ['grime', 'cracks', 'grime', 'leaves', 'grate', 'cracks'], wall: ['leak', 'poster', 'cracks'], bits: ['chips', 'cans'] },
  slum: { age: [1, 0.2, 0.4, 0.4], floor: ['oil', 'grime', 'papers', 'cracks', 'tyres', 'grime', 'grate'], wall: ['poster', 'leak', 'rust', 'grime'], bits: ['cans', 'scrap', 'pipe', 'cable'] },
  dome: { age: [0.15, 0, 0, 0], floor: ['scuffs'], wall: [], bits: [], sigil: 1 },
  arena: { age: [0.7, 0.1, 0, 0.6], floor: ['grime', 'scuffs', 'cracks'], wall: ['leak', 'cracks'], bits: ['chips', 'stones'] },
  ruins: { age: [1, 0.6, 0.3, 0.6], floor: ['cracks', 'moss', 'scorch', 'grime'], wall: ['cracks', 'leak', 'moss'], bits: ['chips', 'bricks', 'stones'] },
  battle: { age: [1, 0, 0.7, 0.6], floor: ['scorch', 'scorch', 'cracks', 'tyres', 'oil'], wall: ['scorch', 'cracks', 'leak'], bits: ['bricks', 'scrap', 'shells', 'chips'] },
  den: { age: [0.7, 0, 0.3, 0.3], floor: ['grime', 'scuffs', 'grime', 'papers'], wall: ['leak', 'grime'], bits: ['cans', 'straw', 'cans'] },
  fields: { age: [0.7, 0.2, 0, 0.5], floor: ['tyres', 'grime', 'cracks'], wall: [], bits: ['straw', 'stones', 'straw'] },
  dream: { age: [0.15, 0, 0, 0], floor: ['cracks'], wall: [], bits: ['shards'] },
};

// Small things lying about. Each is built around the origin, low enough to walk over.
const FAINT = { frost: 0.5, hazard: 0.5, grate: 0.7, moss: 0.7, cracks: 0.75 };

const BITS = {
  chips(B, R, c) { B.mat('rock', c, { size: [0.8, 0.8] }); for (let i = 0; i < 7; i++) { const s = R.range(0.03, 0.11); B.push(R.range(-0.5, 0.5), -0.01, R.range(-0.5, 0.5), R() * 6, 1, R.range(-0.3, 0.3)); B.lathe(0, 0, 0, [[s, 0], [s * 0.9, s * 0.5], [s * 0.45, s * 0.9], [0, s]], 5, { flat: true, sz: 0.65 }); B.pop(); } },
  stones(B, R, c) { B.mat('rock', c, { size: [1.2, 1.2] }); for (let i = 0; i < 5; i++) { const s = R.range(0.06, 0.2); B.at(R.range(-0.6, 0.6), 0, R.range(-0.6, 0.6), R() * 6, () => B.lathe(0, -0.03, 0, [[s, 0], [s * 0.85, s * 0.5], [s * 0.4, s * 0.8], [0, s * 0.85]], 6, { sz: 0.8 })); } },
  bricks(B, R) { B.mat('concrete', [2.2, 1.2, 0.9], { size: [1, 1], seam: 0 }); for (let i = 0; i < 6; i++) { B.push(R.range(-0.5, 0.5), i > 3 ? 0.08 : 0, R.range(-0.5, 0.5), R() * 6, 1, 0, R.range(-0.2, 0.2)); B.blk(0, 0, 0, 0.24, 0.08, 0.12); B.pop(); } },
  shards(B, R, c) { B.mat('xeno', c); for (let i = 0; i < 4; i++) { const s = R.range(0.05, 0.12); B.push(R.range(-0.4, 0.4), -0.02, R.range(-0.4, 0.4), R() * 6, 1, R.range(-0.6, 0.6)); B.lathe(0, 0, 0, [[s, 0], [s * 0.7, s * 2], [0, s * 3.2]], 4, { flat: true }); B.pop(); } },
  twigs(B, R) { B.mat('bark', 0x8a7a70); for (let i = 0; i < 4; i++) { const x = R.range(-0.5, 0.5), z = R.range(-0.5, 0.5), a = R() * 6, l = R.range(0.3, 0.8); B.beam([x, 0.03, z], [x + Math.cos(a) * l, 0.05, z + Math.sin(a) * l], 0.025, 5, 0.012); } },
  straw(B, R) { B.plain(0x6a5a30, { rough: 0.95 }); for (let i = 0; i < 14; i++) B.at(R.range(-0.5, 0.5), 0, R.range(-0.5, 0.5), R() * 6, () => B.blk(0, 0, 0, 0.3, 0.012, 0.012)); },
  wax(B, R) { for (let i = 0; i < 4; i++) { const x = R.range(-0.3, 0.3), z = R.range(-0.3, 0.3), h = R.range(0.05, 0.2); B.plain(0xb8a888, { rough: 0.5 }).cyl(x, 0, z, 0.09, 0.015, 7).cyl(x, 0, z, 0.035, h, 6); } },
  books(B, R) { let y = 0; for (let i = 0, n = R.int(2, 5); i < n; i++) { const h = R.range(0.04, 0.08); B.plain(R.pick([0x4a1814, 0x1e2a1c, 0x3a2a1a, 0x1c2030]), { rough: 0.55 }); B.at(R.range(-0.03, 0.03), y, 0, R.range(-0.4, 0.4), () => { B.blk(0, 0, 0, 0.24, h, 0.32); B.plain(0x9a8c70, { rough: 0.9 }).blk(0.006, 0.008, 0, 0.235, h - 0.016, 0.3); }); y += h; } },
  cable(B, R) { B.plain(0x151515, { rough: 0.5 }); const pts = [], ph = R() * 6; for (let i = 0; i <= 40; i++) { const t = i / 40; pts.push([Math.sin(t * 11) * 0.35 * (1 - t) + t * 1.4 - 0.6, 0.025 + t * 0.06 * (1 - t), Math.cos(t * 11) * 0.35 * (1 - t) + Math.sin(t * 5 + ph) * 0.15 * t]); } B.tube(pts, 0.022, 5); },
  cans(B, R) { for (let i = 0; i < 3; i++) { const x = R.range(-0.4, 0.4), z = R.range(-0.4, 0.4); B.plain(R.pick([0x5a5e60, 0x6a3a20, 0x3a4a3a]), { metal: 0.8, rough: 0.45 }); if (i) B.beam([x, 0.05, z], [x + 0.14, 0.05, z + 0.06], 0.05, 8); else B.cyl(x, 0, z, 0.05, 0.15, 8); } },
  scrap(B, R) { B.mat('rust', 0x9a9a9a, { seam: 0 }); for (let i = 0; i < 4; i++) { B.push(R.range(-0.5, 0.5), 0.02, R.range(-0.5, 0.5), R() * 6, 1, R.range(-0.25, 0.25)); B.blk(0, 0, 0, R.range(0.2, 0.5), 0.02, R.range(0.15, 0.35)); B.pop(); } },
  pipe(B, R) { B.mat('rust', 0x8a8a8a, { seam: 0 }); for (let i = 0; i < 3; i++) { const y = i === 2 ? 0.19 : 0.07, z = i === 2 ? 0.08 : i * 0.16, o = R.range(-0.15, 0.15); B.beam([-0.6 + o, y, z], [0.6 + o, y, z], 0.07, 8); B.plain(0x0a0a0a, { rough: 1 }).beam([-0.605 + o, y, z], [0.605 + o, y, z], 0.055, 8); } },
  shells(B, R) { B.plain(0xa07a30, { metal: 1, rough: 0.35 }); for (let i = 0; i < 8; i++) { const x = R.range(-0.5, 0.5), z = R.range(-0.5, 0.5), a = R() * 6; B.beam([x, 0.02, z], [x + Math.cos(a) * 0.1, 0.02, z + Math.sin(a) * 0.1], 0.018, 5); } },
};

// Mean reflectance of the broadest floor.
export function floorColour(B) {
  let best = null, name = null;
  for (const [n, f] of B.floors) if (TEX[n] && (!best || f.area > best.area)) { best = f; name = n; }
  if (!best) return null;
  return [0, 1, 2].map(i => Math.min(0.7, Math.max(0.04, TEX[name][i + 1] ** 2.2 * best.tint[i])));
}

export function lookOf(env, mood) {
  const L = LOOKS[env] || LOOKS.dream, age = [...L.age];
  if (mood === 'fire') { age[2] = Math.max(age[2], 0.6); age[1] = 0; }
  if (mood === 'storm') age[0] = Math.min(1, age[0] + 0.15);
  return { ...L, age };
}

// Variants of a place that age differently.
function placeOf(S, light = S.light) {
  if (S.env === 'slum' && light.mode === 'in') return 'den';
  if (S.env === 'swamp' && (S.has?.('harvester') || /auction|clearing/.test(S.place || ''))) return 'fields';
  if (S.env === 'swamp' && S.has?.('garden')) return 'xeno';
  return S.env;
}

// Settles weathering and bounce for a place before its light is set.
export function season(S, light = S.light) {
  const L = lookOf(placeOf(S, light), S.mood);
  return { age: L.age, floor: floorColour(S.B) || undefined, hdri: L.hdri, ...light };
}

export function clutter(S, map) {
  const B = S.B; if (!B.solids || !map) return;
  const L = lookOf(placeOf(S), S.mood), R = rng(S.L.seed + ':clutter'), fire = S.mood === 'fire';
  const indoor = S.light.mode === 'in';
  const over = (q, x, z, r = 0) => x > q[0] - r && x < q[2] + r && z > q[1] - r && z < q[3] + r;
  // height of whatever can be stood on here, or null over a drop or under water
  const foot = (x, z) => {
    const slab = B.slabs.find(q => over(q, x, z)), y = slab ? Math.max(slab[4], S.bed ? S.bed(x, z) : -1) : S.bed ? S.bed(x, z) : null;
    return y === null || (S.pools || []).some(q => over(q, x, z) && y < q[4] + 0.05) ? null : y;
  };
  const ground = S.bed ? (x, z) => foot(x, z) ?? S.bed(x, z) : null;
  const search = S.L.kind === 'search', area = Math.min(3, (S.hw * 2 * S.len) / 500 + 0.4);
  const clear = (x, z, r) => S.L.obs.every(o => Math.hypot(o.x - x, o.z - z) > o.r + r) && (S.L.spots || []).every(o => Math.hypot(o.x - x, o.z - z) > 1.5 + r);
  const level = (x, z, r) => { const y = foot(x, z); return y !== null && [[r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => { const h = foot(x + a, z + b); return h !== null && Math.abs(h - y) < 0.25; }); };
  const inside = (x, z, r) => S.X === undefined || (Math.abs(x) < S.X - r && z > S.Z0 + r && z < S.Z1 - r);
  const lay = (k, x, z, r, a = R() * 6.283, alpha = 1) => {
    const c = Math.cos(a) * r, s = Math.sin(a) * r;
    B.decal(map, D[k], [x, ground ? 0.03 : 0.025, z], [c, 0, -s], [-s, 0, -c], { alpha, ground });
  };

  // floors
  const kinds = L.floor.filter(k => !(search && k === 'papers')).concat(fire ? ['scorch', 'scorch'] : []);
  if (!S.has('barque') && !S.has('trainroof')) {
    for (let i = 0, n = Math.round(S.n(14) * area * (0.4 + L.age[0])); i < n; i++) {
      const k = R.pick(kinds), x = R.range(-S.hw - 1.5, S.hw + 1.5), z = R.range(S.z0 - 2, S.z1 + 4);
      const r = k === 'grate' ? 0.5 : k === 'papers' ? 0.8 : k === 'hazard' ? 1.2 : k === 'tyres' ? 3 : k === 'cracks' ? R.range(0.8, 1.6) : R.range(0.9, 2.4);
      if (!inside(x, z, r) || !level(x, z, r) || B.rugs.some(q => over(q, x, z, r * 0.7))) continue;
      const square = k === 'grate' || k === 'hazard' || k === 'tyres';
      lay(k, x, z, r, square ? (R() < 0.5 ? 0 : Math.PI / 2) : R() * 6.283, R.range(0.5, 0.9) * (FAINT[k] ?? (L.age[0] < 0.3 ? 0.5 : 1)));
    }
    if (L.sigil && !S.long && !search) {
      // inlaid in the middle of the floor, or either side of a runner
      const run = B.rugs.find(q => over(q, 0, S.cz));
      if (!run) lay('sigil', 0, S.cz, Math.min(3.5, S.hw * 0.5), 0, 0.7);
      else { const r = Math.min(2.4, (S.hw - run[2]) / 2 - 0.2); if (r > 1) for (const s of [-1, 1]) lay('sigil', s * (run[2] + r + 0.4), S.cz, r, 0, 0.7); }
    }
  }

  // walls that face the play area
  if (L.wall.length) {
    const walls = B.walls.filter(w => {
      const mx = (w.A[0] + w.B[0]) / 2, mz = (w.A[2] + w.B[2]) / 2, dx = -mx, dz = S.cz - mz, d = Math.hypot(dx, dz);
      return w.h > 2 && w.A[1] < 3 && d < 45 && (w.N[0] * dx + w.N[2] * dz) / (d || 1) > 0.3 && !['glass', 'pane', 'books', 'velvet'].includes(w.name);
    });
    for (let i = 0, n = walls.length ? Math.round(S.n(12) * Math.min(2, area) * L.age[0]) : 0; i < n; i++) {
      const k = R.pick(L.wall), drip = k === 'leak' || k === 'rust', size = k === 'poster' ? 0.7 : R.range(0.8, 1.8);
      // a few tries, shrinking, to find bare wall between windows and trim
      for (let go = 0; go < 5; go++) {
        const w = R.pick(walls), ux = w.B[0] - w.A[0], uz = w.B[2] - w.A[2], len = Math.hypot(ux, uz);
        const r = Math.min(len / 2 - 0.1, w.h / 2 - 0.1, size * (1 - go * 0.12)); if (r < 0.4) continue;
        const t = (r + R() * (len - 2 * r)) / len;
        const y = w.A[1] + (k === 'poster' ? Math.max(r, 1.7) : drip ? Math.min(w.h - r, Math.max(r, R.range(2, 5))) : r + R() * Math.max(0, Math.min(w.h - 2 * r, 3)));
        if (y + r > w.A[1] + w.h + 0.01) continue;
        const x = w.A[0] + ux * t, z = w.A[2] + uz * t, reach = k === 'poster' ? 0.55 : 0.7;
        if ([[0, 0], [1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0]].some(([a, b]) => [0.03, 0.1].some(o => B.solids.inside(x + ux / len * a * r * reach + w.N[0] * o, y + b * r * 0.8, z + uz / len * a * r * reach + w.N[2] * o, w.owner)))) continue;
        B.decal(map, D[k], [x + w.N[0] * 0.012, y, z + w.N[2] * 0.012], [ux / len * r, 0, uz / len * r], [0, r, 0], { alpha: R.range(0.6, 1) });
        break;
      }
    }
  }

  // clutter gathers at the margins and around cover, leaving the middle of the floor clear
  if (L.bits.length && !S.has('barque') && !S.has('trainroof')) {
    const tint = S.env === 'ice' || S.env === 'mountain' ? 0xb0b8c4 : S.env === 'xeno' ? 0x707878 : 0xc8c0b4, cast = B.cast; B.cast = false;
    const put = (x, z, k) => {
      if (!inside(x, z, 0.6) || !level(x, z, 0.6) || B.solids.inside(x, 0.1, z, -1)) return;
      B.at(x, ground ? ground(x, z) : 0, z, R() * 6.283, () => BITS[k](B, R, tint));
    };
    for (let i = 0, n = Math.round(S.n(16) * area); i < n; i++) {
      let x, z;
      if (S.L.round) { const a = R() * 6.283, d = S.hw + R.range(-1, 1.5); x = Math.sin(a) * d; z = Math.cos(a) * d; }
      else if (R() < 0.75) { x = (R() < 0.5 ? -1 : 1) * (S.hw + R.range(-1.2, indoor ? 2.5 : 4)); z = R.range(S.z0 - 2, S.z1 + 3); }
      else { x = R.range(-S.hw, S.hw); z = S.z0 - R.range(-0.5, indoor ? 3 : 4); }
      let k = R.pick(L.bits);
      // long pipes lie only at the foot of a wall
      if (k === 'pipe' && ![[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]].some(([a, b]) => B.solids.inside(x + a, 0.5, z + b, -1)) && !(indoor && !inside(x, z, 1.3))) k = 'scrap';
      if (clear(x, z, 0.3)) put(x, z, k);
    }
    for (const o of S.L.obs) if (o.k === 'cover' && R() < 0.7 * S.det) {
      const a = R() * 6.283, k = R.pick(L.bits); if (k === 'pipe' || k === 'books' || k === 'cable') continue;
      put(o.x + Math.sin(a) * (o.r + 0.5), o.z + Math.cos(a) * (o.r + 0.5), k);
    }
    B.cast = cast;
  }
}
