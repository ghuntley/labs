// Dresses a layout for the eye only: decals, scattered clutter, trim that breaks up plain outlines,
// and soft shadows under furniture. Pure data; nothing here touches collision or play.
import { rng, clamp, lerp } from './util.js';
import { SOLID } from './world.js';

// Order of the 4x4 atlas painted by tests/hyperion/art/wear.py.
export const DECALS = ['stain', 'crack', 'scorch', 'puddle', 'oil', 'leaves', 'drip', 'moss', 'prints', 'grime', 'hazard', 'scuff', 'wallcrack', 'dust', 'papers', 'chips'];

// Small procedural props and how tall each stands at scale 1.
export const PROPS = {
  pebble: 0.1, stone: 0.22, chunk: 0.2, slab: 0.12, twig: 0.06, tuft: 0.4, plank: 0.05, scrap: 0.08, pipe: 0.14, cable: 0.05, coil: 0.12,
  books: 0.22, paper: 0.01, cup: 0.11, bottle: 0.3, candle: 0.25, box: 0.35, canister: 0.4, sack: 0.35, pot: 0.45, bucket: 0.32, urn: 0.8, drum: 0.9, vent: 0.05, planter: 0.9,
};

// What gathers in each kind of place.
// low: scattered anywhere; edge: taller things against walls and beyond the walkable edge; top: set on tables.
const THEMES = {
  wild: { age: 1, low: ['pebble', 'pebble', 'stone', 'tuft', 'tuft', 'twig'], edge: ['stone', 'tuft', 'tuft'], kit: ['bush', 'fern', 'rock1'], decals: ['leaves', 'chips', 'moss', 'prints'], n: 1 },
  wood: { age: 1, low: ['twig', 'twig', 'pebble', 'tuft', 'stone'], edge: ['tuft', 'stone'], kit: ['fern', 'bush', 'log'], decals: ['leaves', 'leaves', 'moss', 'prints'], n: 1.1 },
  desert: { age: 1, low: ['pebble', 'pebble', 'pebble', 'stone', 'slab'], edge: ['stone', 'slab'], kit: ['rock1', 'rock3', 'rock2'], decals: ['prints', 'chips', 'dust', 'crack'], n: 0.9 },
  mud: { age: 1.1, low: ['pebble', 'twig', 'plank', 'stone', 'tuft'], edge: ['plank', 'sack', 'bucket'], kit: [], decals: ['puddle', 'prints', 'prints', 'stain'], n: 0.8 },
  ash: { age: 1.2, low: ['chunk', 'pebble', 'twig', 'stone', 'slab'], edge: ['chunk', 'stone'], kit: ['rock1'], decals: ['scorch', 'chips', 'crack', 'prints'], n: 1 },
  snow: { age: 0.6, low: ['pebble', 'stone', 'twig'], edge: ['stone'], kit: ['rock1'], decals: ['prints', 'chips'], n: 0.6 },
  town: { age: 0.8, low: ['pebble', 'pebble', 'tuft', 'chunk', 'pebble', 'paper'], edge: ['pot', 'sack', 'bucket', 'box', 'planter', 'bottle'], kit: ['barrel', 'crate'], top: ['cup', 'bottle'], decals: ['stain', 'leaves', 'crack', 'chips', 'moss', 'dust'], n: 0.4 },
  ruin: { age: 1.2, low: ['chunk', 'chunk', 'slab', 'pebble', 'stone', 'tuft'], edge: ['slab', 'urn', 'pot', 'chunk'], kit: ['pillar2'], decals: ['crack', 'chips', 'dust', 'moss', 'stain'], n: 1.1 },
  yard: { age: 1, low: ['scrap', 'scrap', 'cable', 'vent', 'pipe', 'chunk'], edge: ['drum', 'canister', 'box', 'pipe', 'cable'], kit: ['cargo', 'barrel'], decals: ['oil', 'crack', 'stain', 'scuff', 'hazard', 'chips'], wall: ['drip', 'grime', 'wallcrack'], n: 0.4 },
  war: { age: 1.2, low: ['scrap', 'chunk', 'pebble', 'pipe', 'plank'], edge: ['drum', 'canister', 'sack', 'chunk'], kit: ['cargo'], decals: ['scorch', 'scorch', 'chips', 'oil', 'crack', 'prints'], n: 0.6 },
  deck: { age: 0.7, low: ['coil', 'plank'], edge: ['coil', 'bucket', 'sack', 'box', 'pot'], kit: [], top: ['cup', 'bottle', 'books'], decals: ['stain', 'scuff', 'dust'], n: 0.35 },
  hall: { age: 0.9, low: ['chunk', 'pebble', 'chunk', 'candle'], edge: ['candle', 'urn', 'chunk', 'slab', 'books'], kit: [], top: ['candle', 'books', 'cup'], decals: ['crack', 'dust', 'chips', 'stain', 'moss'], wall: ['drip', 'grime', 'wallcrack', 'grime'], n: 0.35 },
  fine: { age: 0.25, low: [], edge: ['urn', 'planter', 'urn'], kit: [], top: ['cup', 'books', 'candle'], decals: ['scuff', 'dust'], wall: [], n: 0.15 },
  clean: { age: 0.3, low: ['vent'], few: 0.3, edge: ['planter', 'books', 'planter', 'canister'], kit: [], top: ['cup', 'paper', 'books'], decals: ['scuff', 'scuff', 'stain'], wall: [], n: 0.25 },
  tavern: { age: 0.9, low: ['bottle'], edge: ['bottle', 'sack', 'box', 'bucket', 'pot'], kit: [], top: ['cup', 'cup', 'bottle', 'candle'], decals: ['stain', 'stain', 'scuff', 'papers'], wall: ['drip', 'grime', 'wallcrack'], n: 0.5, few: 0.15 },
  study: { age: 0.8, low: ['paper', 'paper', 'books'], edge: ['books', 'box', 'bottle', 'canister'], kit: [], top: ['cup', 'paper', 'books', 'bottle'], decals: ['papers', 'stain', 'scuff'], wall: ['drip', 'grime', 'wallcrack'], n: 0.5 },
  bare: { age: 0.3, low: [], edge: [], kit: [], top: ['cup', 'paper'], decals: ['scuff'], n: 0.2 },
  works: { age: 1.1, low: ['scrap', 'scrap', 'cable', 'pipe', 'vent'], edge: ['drum', 'canister', 'box', 'pipe', 'cable'], kit: [], top: ['cup', 'canister'], decals: ['oil', 'scorch', 'scuff', 'stain', 'hazard', 'chips'], wall: ['drip', 'grime', 'drip', 'scorch'], n: 0.6 },
};
const BY_GROUND = {
  grass: 'wild', dirt: 'wood', gravel: 'desert', sand: 'desert', cracked: 'desert', pale: 'desert', rock: 'desert', mud: 'mud', ash: 'ash', snow: 'snow',
  cobble: 'town', tiles: 'town', flag: 'ruin', floor: 'yard', concrete: 'yard', metal: 'yard', deck: 'deck', planks: 'deck', wood: 'deck', marble: 'fine', gloss: 'fine',
};
const BY_PLACE = {
  swamp: 'bare', transline: 'bare', shipcabin: 'fine', treeship: 'deck', table: 'fine', pod: 'wild', spinship: 'clean', clinic: 'clean', cubicle: 'clean', webhouse: 'fine', palace: 'fine',
  sanctum: 'hall', bar: 'tavern', dive: 'tavern', office: 'study', wreck: 'works', dregs: 'works', olympus: 'yard', cleft: 'wild', village: 'wild', hebron: 'desert',
  bressia: 'war', gate: 'war', qom: 'war', concourse: 'yard', ruins: 'ruin', dream: 'ash', festival: 'town', oldearth: 'wild', crawford: 'wild', edge: 'wild',
  romance: 'deck', courtyard: 'ruin', madhya: 'desert', firstsite: 'wild',
};

const TECH = new Set(['metal', 'steel', 'rust', 'iron', 'concrete', 'gloss']);
const STONE = new Set(['blocks', 'castle', 'old', 'brick', 'pale', 'adobe', 'marble', 'plaster']);
const TREES = new Set(['oak', 'elm', 'olive', 'pine', 'acacia', 'palm', 'jungle', 'redwood']);
const MACHINES = new Set(['cargo', 'container', 'machine', 'tank', 'dropship', 'skimmer', 'pipes', 'console', 'rack', 'device']);
const RUINS = new Set(['ruinwall', 'rubble', 'pillar2', 'pillar', 'colonnade', 'arcade']);
const FLAT = new Set(['rug', 'mat', 'lanterns', 'banner', 'chandelier', 'cruciform', 'corn', 'fern', 'bush', 'shrub', 'reeds', 'flameplant']);
// height, and free spots [x0, x1, z0, z1] on each side
const TABLE = { table: [0.78, [0.15, 0.9, -0.35, 0.35], [-0.9, -0.15, -0.35, 0.35]], desk: [0.77, [0.2, 0.75, 0.1, 0.3], [-0.78, -0.52, -0.3, 0.3]] };

export function themeOf(L, ground) {
  if (L.roomSize && L.id === 'firstsite') return 'fine';
  if (L.vista && L.id === 'keep') return 'bare';
  if (BY_PLACE[L.id]) return BY_PLACE[L.id];
  if (L.shell) return TECH.has(L.shell.wall) ? 'works' : L.shell.wall === 'marble' ? 'fine' : 'hall';
  return BY_GROUND[ground] || 'wild';
}

const level = it => !it.rx && !it.rz;
const inside = (it, x, z, pad = 0) => {
  const dx = x - it.x, dz = z - it.z;
  if (it.prim === 'cyl') return Math.hypot(dx, dz) < Math.max(it.r, it.r2) + pad;
  if (it.prim === 'ball') return Math.hypot(dx / (it.r * it.sx + pad), dz / (it.r * it.sz + pad)) < 1;
  const c = Math.cos(it.ry || 0), s = Math.sin(it.ry || 0);
  return Math.abs(dx * c - dz * s) < it.w / 2 + pad && Math.abs(dx * s + dz * c) < it.d / 2 + pad;
};

// The floor under the player: a built slab, or the land.
export function floorOf(L) {
  const b = L.bounds, at = L.stage || (L.path ? L.spawn : { x: clamp(L.spawn.x, b.x0, b.x1), z: clamp(L.spawn.z, b.z0, b.z1) }), y = L.ground(at.x, at.z);
  const slabs = L.items.filter(it => (it.prim === 'box' || (it.prim === 'cyl' && !it.open)) && level(it) && it.m !== 'glow' && Math.abs(it.y + it.h / 2 - y) < 0.08 && (it.w ? it.w * it.d : it.r * it.r * 3) > 30);
  const slab = slabs.find(it => inside(it, at.x, at.z)) || null;
  const land = !!L.terrain && !L.walk && !(slab && !L.zones);
  return { slab, slabs, land, y, m: land ? L.terrain.a || 'grass' : slab?.m || null, tint: land ? L.terrain.tintA : slab?.tint };
}

// k scales how much is placed.
export function dress(L, k = 1) {
  const out = { props: [], kit: [], decals: [], trim: [], shade: [], theme: null, age: 1, floor: null };
  if (L.flight || L.dress === false) return out;
  const F = out.floor = floorOf(L);
  if (!F.m) return out;
  const r = rng(L.seed ^ 0x5bd1e995), T = THEMES[out.theme = themeOf(L, F.m)];
  out.age = L.id === 'dream' ? 0.5 : T.age;
  const b = L.bounds, room = L.roomSize, round = L.circle, indoors = !!(room || (L.ceil && round));
  const wet = L.env?.wet || 0, trail = L.path && !room ? L.path : null;
  const margin = indoors || !F.land ? 0 : 10;

  // where a point lies relative to the walkable space: 0 in the middle, 1 at its edge, above 1 outside
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2;
  const edgeness = (x, z) => (trail ? Math.abs(x - trail.x(z)) / trail.w : round ? Math.hypot(x, z) / round : Math.max(Math.abs(x - cx) / hx, Math.abs(z - cz) / hz));
  const wallGap = (x, z) => (room ? Math.min(room.w / 2 - Math.abs(x), room.d / 2 - Math.abs(z - room.cz)) : round ? round + 0.6 - Math.hypot(x, z) : trail ? trail.w - Math.abs(x - trail.x(z)) : Math.min(hx - Math.abs(x - cx), hz - Math.abs(z - cz)));
  const area = trail ? trail.len * trail.w * 2 : round ? Math.PI * round * round : hx * hz * 4;

  // obstacles
  const blockers = L.items.filter(it => {
    if (!it.prim) return false;
    if (F.slabs.includes(it)) return false;
    const gy = L.ground(it.x, it.z);
    if (it.prim === 'ball') return it.y > gy - 0.5 && it.y - (it.half ? 0 : it.r * it.sy) < gy + 1.5;
    return it.y + it.h / 2 > gy + 0.005 && it.y - it.h / 2 < gy + 1.5 && (it.prim !== 'cyl' || !it.open);
  });
  const ghosts = [];
  for (const it of L.items) {
    if (it.prim || FLAT.has(it.m) || !SOLID[it.m]) continue;
    const sol = SOLID[it.m], s = it.s || 1;
    if (Math.abs(it.y - L.ground(it.x, it.z)) > 1.5) continue;
    if (Math.max(b.x0 - it.x, it.x - b.x1, b.z0 - it.z, it.z - b.z1) > 25) continue;
    if (edgeness(it.x, it.z) > 1 || !L.blocked(it.x, it.z)) ghosts.push(typeof sol === 'number' ? { x: it.x, z: it.z, r: sol * s } : { x: it.x, z: it.z, hw: sol[0] * s, hd: sol[1] * s, c: Math.cos(it.ry), s: Math.sin(it.ry) });
  }
  const hit = (s, x, z, pad) => { const dx = x - s.x, dz = z - s.z; return s.r !== undefined ? dx * dx + dz * dz < (s.r + pad) ** 2 : Math.abs(dx * s.c - dz * s.s) < s.hw + pad && Math.abs(dx * s.s + dz * s.c) < s.hd + pad; };
  const covered = L.items.filter(it => !it.prim && (it.m === 'rug' || it.m === 'mat'));
  const water = L.water;
  const under = (x, z, y) => water && y < (water.y ?? 0) + 0.05 && (!water.w || (Math.abs(x - (water.x || 0)) < water.w / 2 + 0.3 && Math.abs(z - (water.z || 0)) < water.d / 2 + 0.3));
  const groundAt = (x, z) => {
    let y = L.ground(x, z);
    if (F.land && L.zones) for (const s of F.slabs) if (inside(s, x, z)) y = Math.max(y, s.y + s.h / 2);
    return y;
  };
  const onFloor = (x, z, pad = 0) => {
    if (!F.land) return inside(F.slab, x, z, -pad) && (!round || Math.hypot(x, z) < round + 0.5 - pad) && (!room || wallGap(x, z) > pad);
    if (L.zones && F.slabs.some(s => inside(s, x, z, pad + 0.5))) return false;
    return true;
  };
  const slope = (x, z, d = 0.6) => (F.land ? Math.max(Math.abs(L.ground(x + d, z) - L.ground(x - d, z)), Math.abs(L.ground(x, z + d) - L.ground(x, z - d))) / (2 * d) : 0);
  const open = (x, z, pad = 0.2) => onFloor(x, z, pad) && !L.blocked(x, z, pad) && !ghosts.some(s => hit(s, x, z, pad)) && !blockers.some(it => inside(it, x, z, pad))
    && !covered.some(it => Math.hypot(it.x - x, it.z - z) < (it.m === 'rug' ? 3.2 : 1.5) * (it.s || 1)) && !under(x, z, groundAt(x, z)) && slope(x, z) < 0.45;
  const quiet = (x, z, pad) => Math.hypot(x - L.spawn.x, z - L.spawn.z) > pad + 1.5 && !L.stops.some(s => Math.hypot(s.x - x, s.z - z) < pad + 1.2)
    && !(L.stage && Math.hypot(x - L.stage.x, z - L.stage.z) < (L.stage.r || 2.5) * (L.stage.oval || 1) + pad + 0.8) && !(L.core && Math.hypot(x - L.core.x, z - L.core.z) < L.core.r);

  const sample = (m = margin) => {
    if (trail) { const z = r.range(-trail.len - 4, 6); return [trail.x(z) + r.range(-1, 1) * (trail.w + m), z]; }
    if (round) { const a = r() * 6.283, d = Math.sqrt(r()) * (round + 0.4); return [Math.cos(a) * d, Math.sin(a) * d]; }
    const e = room ? 0.5 : m; return [r.range(b.x0 - e, b.x1 + e), r.range(b.z0 - e, b.z1 + e)];
  };
  // a point close to the boundary, `gap` metres inside it
  const rim = gap => {
    if (trail) { const z = r.range(-trail.len, 4); return [trail.x(z) + (r() < 0.5 ? -1 : 1) * (trail.w - gap), z]; }
    if (round) { const a = r() * 6.283, d = round + 0.6 - gap; return [Math.cos(a) * d, Math.sin(a) * d]; }
    const W = room ? room.w / 2 : hx, D = room ? room.d / 2 : hz, X = room ? 0 : cx, Z = room ? room.cz : cz;
    const t = r() * 2 * (W + D), s = r() < 0.5 ? -1 : 1;
    return t < D * 2 ? [X + s * (W - gap), Z + r.range(-1, 1) * (D - gap)] : [X + r.range(-1, 1) * (W - gap), Z + s * (D - gap)];
  };
  const themeAt = (x, z) => {
    if (!F.land || !L.terrain.mask || (BY_PLACE[L.id] && !L.zones)) return T;
    const m = L.terrain.mask(x, z) > 0.5 ? L.terrain.b : L.terrain.a;
    return L.zones || (m !== F.m && ['grass', 'sand', 'mud', 'snow'].includes(m)) ? THEMES[BY_GROUND[m] || 'wild'] : T;
  };

  const prop = (kind, x, z, s = 1, o = {}) => out.props.push({ k: kind, x, y: o.y ?? groundAt(x, z), z, ry: o.ry ?? r() * 6.283, s, v: r(), lie: !!o.lie, tint: o.tint });
  const decal = (kind, x, z, size, o = {}) => out.decals.push({ k: kind, x, y: groundAt(x, z), z, w: size, h: o.h || size, ry: o.ry ?? r() * 6.283, a: o.a ?? r.range(0.6, 1) });

  // ---------------------------------------------------------------- decals on the ground
  const nd = Math.max(3, Math.round(clamp(area / 30, 8, 100) * T.n * k * 1.2));
  for (let i = 0, n = 0; i < nd * 6 && n < nd; i++) {
    const [x, z] = sample(4), th = themeAt(x, z);
    let kind = r.pick(th.decals);
    if (wet > 0.2 && !indoors && r() < wet * 0.6) kind = 'puddle';
    const size = kind === 'papers' ? r.range(0.8, 1.2) : kind === 'prints' ? r.range(1.6, 2.2) : kind === 'hazard' ? r.range(2, 3) : kind === 'puddle' ? r.range(1.5, 4) : r.range(1.4, 3.6) * (area < 400 ? 0.6 : 1);
    if (!open(x, z, size * 0.3) || (kind === 'puddle' && slope(x, z, 1) > 0.12)) continue;
    if (out.decals.some(d => Math.hypot(d.x - x, d.z - z) < (d.w + size) * 0.3)) continue;
    const ry = kind === 'prints' ? (trail ? Math.atan2(trail.x(z - 2) - trail.x(z), -2) : L.spawn.yaw) + r.range(-0.4, 0.4) : kind === 'hazard' ? (r() < 0.5 ? 0 : Math.PI / 2) : undefined;
    decal(kind, x, z, size, { ry, a: T.age < 0.5 ? r.range(0.3, 0.5) : undefined }); n++;
  }
  // marks that belong to what stands there
  for (const e of L.emitters) if (e.kind === 'fire' && e.y - groundAt(e.x, e.z) < 2.5 && onFloor(e.x, e.z, 0.5) && !under(e.x, e.z, groundAt(e.x, e.z))) decal('scorch', e.x, e.z, clamp(2.6 * e.s, 1.8, 9), { a: 0.8 });
  for (const e of L.extras) if (e.k === 'scorch') decal('scorch', e.x, e.z, e.r * 2, { a: 1 });
  let tied = 0;
  for (const it of L.items) {
    if (it.prim || tied > 40 * k || edgeness(it.x, it.z) > 1.6 || Math.abs(it.y - L.ground(it.x, it.z)) > 1) continue;
    const kind = TREES.has(it.m) ? 'leaves' : MACHINES.has(it.m) && T.age > 0.5 ? (r() < 0.6 ? 'oil' : 'scuff') : RUINS.has(it.m) ? 'chips' : it.m === 'fountain' ? 'puddle' : it.m === 'table' && out.theme === 'tavern' ? 'stain' : null;
    if (!kind || r() > 0.7) continue;
    const sol = SOLID[it.m] || 1, rad = (typeof sol === 'number' ? sol : Math.max(...sol)) * (it.s || 1), a = r() * 6.283, d = rad + r.range(0.4, 1.6);
    const x = it.x + Math.cos(a) * d, z = it.z + Math.sin(a) * d, size = r.range(1.5, 3);
    if (!onFloor(x, z, size * 0.4) || under(x, z, groundAt(x, z)) || slope(x, z) > 0.4 || blockers.some(q => inside(q, x, z, 0.5))) continue;
    decal(kind, x, z, size); tied++;
  }

  // ---------------------------------------------------------------- low clutter in drifts
  const nl = Math.round(clamp(area / 6, 20, 420) * T.n * (T.few ?? 1) * k);
  for (let i = 0, n = 0; i < nl * 2 && n < nl; i++) {
    const [x0, z0] = r() < 0.55 ? rim(r.range(0.2, F.land ? 5 : 1.5) - (F.land ? 3 : 0)) : sample();
    const th = themeAt(x0, z0); if (!th.low.length) { if (!L.zones) break; continue; }
    const kind = r.pick(th.low), many = ['paper', 'bottle', 'vent', 'cable', 'books', 'candle', 'pipe'].includes(kind) ? 1 : r.int(2, 6), spread = r.range(0.4, 1.6);
    for (let j = 0; j < many && n < nl; j++) {
      const x = x0 + (r() + r() - 1) * spread * 1.5, z = z0 + (r() + r() - 1) * spread * 1.5;
      if (!open(x, z, 0.15)) continue;
      const kk = r() < 0.8 || many === 1 ? kind : r.pick(th.low);
      let s = r.range(0.6, 1.4);
      const lie = kk === 'bottle' || kk === 'canister';
      if (edgeness(x, z) < 1 && !lie) s = Math.min(s, (kk === 'tuft' ? 0.4 : 0.22) / PROPS[kk]);
      if (L.grass && kk === 'tuft') continue;
      prop(kk, x, z, s, { lie }); n++;
    }
  }

  // ---------------------------------------------------------------- taller clutter at the edges
  const per = trail ? trail.len * 2 : round ? 6.283 * round : 4 * (hx + hz);
  const ne = T.edge.length ? Math.round(clamp(per / (F.land ? 6 : 4), 3, 40) * Math.max(0.5, T.n) * k) : 0;
  const taken = [];
  for (let i = 0, n = 0; i < ne * 6 && n < ne; i++) {
    const [x, z] = rim(F.land ? -r.range(0.3, 4) : r.range(0.3, 0.55));
    const th = themeAt(x, z), kind = r.pick(th.edge);
    if (!open(x, z, 0.3) || !quiet(x, z, 0.5) || taken.some(t => Math.hypot(t[0] - x, t[1] - z) < 1.6)) continue;
    taken.push([x, z]); n++;
    const s = r.range(0.85, 1.2);
    prop(kind, x, z, kind === 'stone' || kind === 'chunk' || kind === 'slab' ? s * 2 : s);
    for (let j = r.int(0, 3); j > 0; j--) {
      const a = r() * 6.283, d = r.range(0.45, 0.9), x2 = x + Math.cos(a) * d, z2 = z + Math.sin(a) * d;
      if (open(x2, z2, 0.2) && (F.land ? edgeness(x2, z2) > 1 : wallGap(x2, z2) < 0.9)) prop(r() < 0.5 ? kind : r.pick(th.edge), x2, z2, r.range(0.7, 1.1));
    }
  }
  // beside furniture and stores
  for (const it of L.items) {
    if (it.prim || !['crate', 'cargo', 'barrel', 'stall', 'cart', 'shelf', 'container', 'hut', 'tent', 'shack', 'machine', 'altar', 'brazier'].includes(it.m) || !T.edge.length || r() > 0.6 * k) continue;
    if (edgeness(it.x, it.z) > 1.5 || Math.abs(it.y - L.ground(it.x, it.z)) > 0.5) continue;
    const sol = SOLID[it.m], rad = (typeof sol === 'number' ? sol : Math.max(...sol)) * (it.s || 1);
    const kind = it.m === 'altar' || it.m === 'brazier' ? 'candle' : r.pick(themeAt(it.x, it.z).edge);
    for (let j = 0; j < 3; j++) {
      const a = r() * 6.283, x = it.x + Math.cos(a) * (rad + 0.35), z = it.z + Math.sin(a) * (rad + 0.35);
      if (open(x, z, 0.2) && quiet(x, z, 0)) prop(kind, x, z, Math.min(r.range(0.7, 1), (wallGap(x, z) < 1.5 ? 1 : 0.45) / PROPS[kind]));
    }
  }
  // on tables
  if (T.top) for (const it of L.items) {
    const t = !it.prim && TABLE[it.m]; if (!t || (it.s || 1) !== 1 || r() > 0.85) continue;
    const c = Math.cos(it.ry), s = Math.sin(it.ry);
    for (let j = r.int(1, it.m === 'desk' ? 2 : 4); j > 0; j--) {
      const q = t[1 + (j % 2)], half = it.m === 'desk' ? 0 : j > 2 ? 1 : -1, zm = (q[2] + q[3]) / 2;
      const lx = r.range(q[0], q[1]), lz = half ? r.range(half > 0 ? zm + 0.1 : q[2], half > 0 ? q[3] : zm - 0.1) : r.range(q[2], q[3]);
      prop(r.pick(T.top), it.x + lx * c + lz * s, it.z - lx * s + lz * c, r.range(0.9, 1.1), { y: it.y + t[0] });
    }
  }
  // larger pieces beyond the walkable edge
  if (F.land && T.kit.length) {
    const nk = Math.round(clamp(per / 14, 3, 24) * k);
    for (let i = 0, n = 0; i < nk * 6 && n < nk; i++) {
      const [x, z] = rim(-r.range(1.5, 7)), th = themeAt(x, z); if (!th.kit.length) continue;
      const m = r.pick(th.kit), sol = SOLID[m], rad = sol ? (typeof sol === 'number' ? sol : Math.max(...sol)) : 1.2;
      if (!open(x, z, rad * 0.6) || taken.some(t => Math.hypot(t[0] - x, t[1] - z) < rad + 1)) continue;
      taken.push([x, z]); n++;
      const s = m.startsWith('rock') ? r.range(0.3, 0.6) : m === 'log' || m === 'pillar2' ? r.range(0.5, 0.7) : m === 'bush' || m === 'fern' ? r.range(0.5, 0.9) : r.range(0.9, 1.1);
      out.kit.push({ m, x, y: groundAt(x, z) - (sol && typeof sol === 'number' && sol > 1 ? 0.1 : 0.02), z, ry: r() * 6.283, s });
    }
  }

  // ---------------------------------------------------------------- soft shadows under things
  for (const s of [...L.solids, ...ghosts.filter(g => edgeness(g.x, g.z) < 1.8).slice(0, 60)]) {
    const y = groundAt(s.x, s.z); if (under(s.x, s.z, y) || !onFloor(s.x, s.z, -1)) continue;
    if (s.r !== undefined) { if (s.r < 6) out.shade.push({ x: s.x, y, z: s.z, rx: s.r + 0.55, rz: s.r + 0.55, ry: 0, box: 0 }); }
    else if (Math.max(s.hw, s.hd) < 14) out.shade.push({ x: s.x, y, z: s.z, rx: s.hw + 0.6, rz: s.hd + 0.6, ry: Math.atan2(s.s, s.c), box: 1 });
  }

  trim(L, out, r, T, k);
  if (!indoors) rooftops(L, out, r, k);
  return out;
}

// ---------------------------------------------------------------- walls and outlines
function trim(L, out, r, T, k) {
  const box = (m, x, y, z, w, h, d, o = {}) => out.trim.push({ prim: 'box', m, x, y: y + h / 2, z, w, h, d, ry: o.ry || 0, tint: o.tint, tile: o.tile });
  const cyl = (m, x, y, z, rad, h, o = {}) => out.trim.push({ prim: 'cyl', m, x, y: o.rx || o.rz ? y : y + h / 2, z, r: rad, r2: o.r2 ?? rad, h, n: o.n || 12, ry: o.ry || 0, rx: o.rx, rz: o.rz, tint: o.tint, tile: o.tile });
  const room = L.roomSize, S = L.shell;
  const others = L.items.filter(it => it.prim && it !== out.floor.slab);

  if (room && S) {
    const { w, d, h, cz } = room, tech = TECH.has(S.wall), stone = STONE.has(S.wall);
    const walls = others.filter(it => it.prim === 'box' && it.m === S.wall && level(it) && !it.ry && (Math.abs(Math.abs(it.x) - (w / 2 + 0.3)) < 0.05 || Math.abs(Math.abs(it.z - cz) - (d / 2 + 0.3)) < 0.05));
    const roof = others.find(it => it.prim === 'box' && Math.abs(it.y - it.h / 2 - h) < 0.05 && it.w >= w);
    const rest = others.filter(it => !walls.includes(it) && it !== roof && !(it.h <= 0.31 && (it.d >= d - 0.1 || it.w >= w - 0.1)));
    // faces: origin, inward normal, half length
    const faces = [{ x: -w / 2, z: cz, nx: 1, nz: 0, len: d / 2 }, { x: w / 2, z: cz, nx: -1, nz: 0, len: d / 2 }, { x: 0, z: cz - d / 2, nx: 0, nz: 1, len: w / 2 }, { x: 0, z: cz + d / 2, nx: 0, nz: -1, len: w / 2 }];
    const P = (f, u, o) => [f.x + f.nz * u + f.nx * o, f.z - f.nx * u + f.nz * o];
    const hung = L.items.filter(it => !it.prim && it.y > 0.3 && !['chandelier'].includes(it.m));
    // is this patch of wall bare?
    const bare = (f, u, y, hw, hh, depth = 0.8) => {
      if (Math.abs(u) + hw > f.len + 0.01 || y - hh < -0.01 || y + hh > h + 0.01) return false;
      for (const [du, dy] of [[0, 0], [-1, -1], [1, -1], [-1, 1], [1, 1]]) {
        const [qx, qz] = P(f, u + du * hw, -0.3), qy = clamp(y + dy * hh, 0.02, h - 0.02);
        if (!walls.some(it => inside(it, qx, qz) && Math.abs(qy - it.y) <= it.h / 2)) return false;
      }
      const [mx, mz] = P(f, u, depth / 2), ex = f.nx ? depth / 2 + 0.1 : hw, ez = f.nx ? hw : depth / 2 + 0.1;
      for (const it of rest) {
        const iw = it.prim === 'box' ? (it.ry ? Math.max(it.w, it.d) : it.w) / 2 : it.r, id = it.prim === 'box' ? (it.ry ? Math.max(it.w, it.d) : it.d) / 2 : it.r, ih = (it.h ?? it.r * 2) / 2;
        if (Math.abs(it.x - mx) < iw + ex && Math.abs(it.z - mz) < id + ez && Math.abs(it.y - y) < ih + hh) return false;
      }
      for (const it of hung) if (Math.abs(it.x - mx) < ex + 0.8 && Math.abs(it.z - mz) < ez + 0.8 && Math.abs(it.y - y) < hh + 1.5) return false;
      for (const e of L.extras) if (e.k === 'field' && Math.abs(e.x - mx) < ex + 1 && Math.abs(e.z - mz) < ez + 1 + e.w / 2) return false;
      return true;
    };
    const put = (f, m, u, y, len, hh, depth, o = {}) => { const [x, z] = P(f, u, depth / 2 + (o.o || 0)); box(m, x, y, z, f.nx ? depth : len, hh, f.nx ? len : depth, o); };
    const busy = hung.length > 40; // walls already covered
    const tm = tech ? 'steel' : S.wall === 'plaster' || S.wall === 'brick' ? (S.trim || 'wood') : S.wall, tt = tech ? (S.ttint ?? 0x55585c) : tm === S.wall ? S.wtint : S.ttint ?? (tm === 'wood' ? 0x806050 : undefined);
    const big = clamp(h / 8, 0.6, 2.2);

    if (!busy) {
      // skirting and cornice on the end walls
      if (S.trim !== false) for (const f of faces.slice(2)) {
        if (bare(f, 0, 0.13, f.len - 0.05, 0.12, 0.3)) put(f, S.trim || 'wood', 0, 0, f.len * 2, 0.25, 0.11, { tint: S.ttint });
        if (bare(f, 0, h - 0.15, f.len - 0.05, 0.14, 0.3)) put(f, S.trim || 'wood', 0, h - 0.3, f.len * 2, 0.3, 0.17, { tint: S.ttint });
      }
      // pilasters or ribs, with plinths and capitals
      const step = clamp(h * 0.9, 3.5, 9);
      for (const f of faces) {
        const n = Math.max(1, Math.round(f.len * 2 / step)), sp = f.len * 2 / n, pw = (tech ? 0.3 : 0.55) * big, pd = (tech ? 0.14 : 0.22) * big;
        for (let i = 1; i < n; i++) {
          const u = -f.len + i * sp, [x, z] = P(f, u, 0.4);
          if (!bare(f, u, h / 2, pw, h / 2 - 0.05, 0.6) || L.blocked(x, z, 0.5)) continue;
          put(f, tm, u, 0, pw, h, pd, { tint: tt, tile: S.tile });
          put(f, tm, u, 0, pw * 1.4, 0.45 * big, pd * 1.5, { tint: tt, tile: S.tile });
          put(f, tm, u, h - 0.5 * big, pw * 1.4, 0.5 * big, pd * 1.6, { tint: tt, tile: S.tile });
          if (tech) put(f, 'glow', u, h * 0.55, pw * 0.25, 0.5, 0.02, { o: pd, tint: out.theme === 'works' ? 0x803010 : 0x305060 });
          if (f.nx > 0 && roof && w < 40 && k > 0.6) {
            const clear = !rest.some(it => it.y + (it.h || 0) / 2 > h - 0.8 && Math.abs(it.z - z) < (it.d || it.r * 2 || 1) / 2 + 0.5);
            if (clear) box(tm, 0, h - 0.35 * big, z, w, 0.35 * big, pw * 0.8, { tint: tt, tile: S.tile });
          }
        }
        // between them: conduits and vents, or a string course
        for (let i = 0; i < n; i++) {
          const u = -f.len + (i + 0.5) * sp, span = sp - pw * 1.6;
          if (span < 1) continue;
          if (tech) {
            const y = h - 0.9 * big;
            if (bare(f, u, y, span / 2, 0.25, 0.4)) for (let j = 0; j < 2; j++) {
              const [x, z] = P(f, u, 0.16), rad = j ? 0.05 : 0.09;
              cyl(j ? 'rust' : 'steel', x, y - j * 0.22, z, rad * Math.min(big, 1.3), span, f.nx ? { rx: Math.PI / 2, tint: 0x707478, n: 8 } : { rz: Math.PI / 2, tint: 0x707478, n: 8 });
            }
            if (r() < (d > 60 ? 0.2 : 0.5) && bare(f, u, 1.5, 0.6, 0.5, 0.4)) {
              const [x, z] = P(f, u, 0.3);
              if (!L.blocked(x, z, 0.3)) {
                put(f, 'steel', u, 1.1, 1.1, 0.8, 0.08, { tint: 0x3a3d42 });
                for (let j = 0; j < 5; j++) put(f, 'plain', u, 1.2 + j * 0.13, 0.9, 0.06, 0.03, { o: 0.08, tint: 0x0c0c0e });
              }
            }
          } else if (stone && h > 6 && T.age > 0.5 && bare(f, u, 3.2, span / 2, 0.2, 0.4)) put(f, tm, u, 3.1, span, 0.22, 0.12, { tint: tt, tile: S.tile });
        }
      }
    }
    // window sill and lintel
    if (S.window) {
      const [ww, y0, y1] = S.window, f = faces[2];
      if (y0 > 0.2) put(f, tm, 0, y0 - 0.1, ww + 0.3, 0.12, 0.5, { o: -0.3, tint: tt });
      if (y1 < h - 0.2) put(f, tm, 0, y1, ww + 0.3, 0.14, 0.4, { o: -0.3, tint: tt });
    }
    // stains on the walls
    if (T.wall?.length && !busy) {
      const n = Math.round(clamp((w + d) / 4, 4, 40) * k * T.age);
      for (let i = 0, c = 0; i < n * 5 && c < n; i++) {
        const f = r.pick(faces), kind = r.pick(T.wall), size = r.range(1.4, 2.6) * clamp(h / 6, 0.8, 2);
        const dw = kind === 'grime' ? size * 1.6 : size, dh = Math.min(h - 0.4, kind === 'drip' || kind === 'wallcrack' ? size * 1.5 : kind === 'grime' ? size * 0.7 : size);
        const y = kind === 'grime' ? dh / 2 + 0.02 : kind === 'drip' ? Math.min(h - dh / 2 - 0.35, r.range(h * 0.5, h)) : r.range(dh / 2 + 0.3, Math.max(dh / 2 + 0.31, Math.min(h - dh / 2 - 0.3, 5)));
        const u = r.range(-f.len + dw / 2, f.len - dw / 2);
        if (f.len < dw / 2 + 0.1 || !bare(f, u, y, dw / 2, dh / 2 - 0.01, 0.25)) continue;
        const [x, z] = P(f, u, 0);
        if (out.decals.some(q => q.wall && Math.hypot(q.x - x, q.z - z, q.y - y) < dw * 0.7)) continue;
        out.decals.push({ k: kind, x, y, z, w: dw, h: dh, ry: 0, wall: [f.nx, f.nz], a: r.range(0.6, 1) }); c++;
      }
    }
    return;
  }
  if (S?.round) {
    if (S.wall === 'gloss') for (let i = 0; i < 16; i++) { // ribs around a cabin
      const a = i / 16 * Math.PI * 2 + 0.2, x = Math.cos(a) * (S.round - 0.08), z = Math.sin(a) * (S.round - 0.08);
      if (!L.blocked(x * 0.95, z * 0.95, 0.5)) box('steel', x, 0.15, z, 0.25, L.ceil - 0.3, 0.16, { ry: -a + Math.PI / 2, tint: 0x30333a });
    }
    return;
  }

  // ---------------------------------------------------------------- outdoors: break up plain blocks and columns
  const F = out.floor, b = L.bounds;
  let budget = Math.round(260 * k);
  for (const it of L.items) {
    if (budget <= 0) break;
    if (!it.prim || !level(it) || it.m === 'glow' || it.m === 'cloth' || it === F.slab || it.ry) continue;
    const far = Math.max(b.x0 - it.x, it.x - b.x1, b.z0 - it.z, it.z - b.z1, 0);
    if (far > 120) continue;
    const top = it.y + it.h / 2, base = it.y - it.h / 2, o = { tint: it.tint, tile: it.tile };
    const capped = L.items.some(q => q !== it && q.prim && Math.abs(q.y - (q.h || 0) / 2 - top) < 0.4 && inside(it, q.x, q.z, 0.2));
    if (it.prim === 'box') {
      const thin = Math.min(it.w, it.d), long = Math.max(it.w, it.d);
      if (it.h < 0.8 || thin < 0.4 || long < 2 || top < F.y + 0.5) continue;
      const c = clamp(thin * 0.12, 0.06, 0.5), ch = clamp(it.h * 0.06, 0.1, 0.8);
      if (!capped) { box(it.m, it.x, top - ch, it.z, it.w + c * 2, ch, it.d + c * 2, o); budget--; }
      if (base > F.y - 1 && base < F.y + 0.3 && it.h > 1.5) { box(it.m, it.x, base, it.z, it.w + c * 1.6, Math.min(0.6, it.h * 0.15), it.d + c * 1.6, o); budget--; }
      if (it.h > 3 && thin > 2) {
        // buttresses or fins down the long faces, and clutter on the roof
        const alongX = it.w >= it.d, n = clamp(Math.floor(long / 5), 1, 8), fh = Math.min(it.h, 40) - ch;
        for (let i = 0; i <= n; i++) for (const s of [-1, 1]) {
          const u = lerp(-long / 2 + 0.3, long / 2 - 0.3, i / n), x = alongX ? it.x + u : it.x + s * it.w / 2, z = alongX ? it.z + s * it.d / 2 : it.z + u;
          if (L.items.some(q => q.prim && q.m === 'glow' && Math.hypot(q.x - x, q.z - z) < 2.2)) continue;
          box(it.m, x, top - ch - fh, z, alongX ? 0.5 : c * 3, fh, alongX ? c * 3 : 0.5, o); budget--;
        }
        if (!capped && thin > 5) for (let i = 0; i < 4; i++) {
          const x = it.x + r.range(-0.35, 0.35) * it.w, z = it.z + r.range(-0.35, 0.35) * it.d, s = r.range(0.8, 2.2);
          if (TECH.has(it.m)) { if (i === 0) cyl('steel', x, top, z, 0.08, r.range(4, 9), { tint: 0x444444, n: 6 }); else box('steel', x, top, z, s * 1.4, s, s, { tint: 0x66686c }); }
          else box(it.m, x, top, z, s, s * r.range(0.6, 1.6), s, o);
          budget--;
        }
      }
    } else if (it.prim === 'cyl' && !it.open && it.r > 0.25 && it.h > 2 && it.m !== 'bark') {
      const n = clamp(Math.floor(it.h / Math.max(3, it.r * 2.5)), 1, 4), bh = clamp(it.r * 0.25, 0.08, 2);
      for (let i = 1; i <= n; i++) {
        const t = i / (n + (capped ? 1 : 0)), rad = lerp(it.r, it.r2, t);
        const y = Math.min(top - bh, base + it.h * t - bh / 2);
        if (y < F.y - 30 || y > F.y + 60) continue;
        cyl(it.m === 'wood' || TECH.has(it.m) ? 'steel' : it.m, it.x, y, it.z, rad * 1.08 + 0.03, bh, { r2: rad * 1.08 + 0.03, n: Math.min(it.n, 24), tint: it.m === 'wood' ? 0x333333 : it.tint, tile: it.tile }); budget--;
      }
    }
  }
}

// Chimneys, finials, aerials and stowed gear break the rooflines of buildings.
// ridge height, half length of the ridge, whether it runs along z, eave height
const ROOFS = { house1: [13.4, 4, false, 9.5], house2: [10.6, 3, false, 7], house3: [16.2, 3.4, false, 13.5], house4: [15.3, 3.5, true, 11.5] };
function rooftops(L, out, r, k) {
  const b = L.bounds; let budget = Math.round(160 * k);
  for (const it of L.items) {
    if (budget <= 0) break;
    if (it.prim || it.rx || it.rz) continue;
    const s = it.s || 1, c = Math.cos(it.ry), sn = Math.sin(it.ry), far = Math.max(b.x0 - it.x, it.x - b.x1, b.z0 - it.z, it.z - b.z1, 0);
    const at = (x, z) => [it.x + (x * c + z * sn) * s, it.z + (-x * sn + z * c) * s];
    const box = (m, x, y, z, w, h, d, tint) => { const [X, Z] = at(x, z); out.trim.push({ prim: 'box', m, x: X, y: it.y + (y + h / 2) * s, z: Z, w: w * s, h: h * s, d: d * s, ry: it.ry, tint, far: far > 60 }); budget--; };
    const cyl = (m, x, y, z, rad, h, tint, r2 = rad) => { const [X, Z] = at(x, z); out.trim.push({ prim: 'cyl', m, x: X, y: it.y + (y + h / 2) * s, z: Z, r: rad * s, r2: r2 * s, h: h * s, n: 6, ry: 0, tint, far: far > 60 }); budget--; };
    const roof = ROOFS[it.m];
    if (roof && far < 70) {
      const [top, half, alongZ, eave] = roof, P = (u, v = 0) => (alongZ ? [v, u] : [u, v]);
      if (r() < 0.7) {
        const [x, z] = P(r.range(-0.8, 0.8) * half, r.range(-0.6, 0.6)), h = top - eave + r.range(0.8, 1.8);
        box('brick', x, eave, z, 0.8, h, 0.8, 0x9a8a80); box('blocks', x, eave + h, z, 1, 0.18, 1);
        for (const o of [-0.2, 0.2]) cyl('plain', x + o, eave + h + 0.18, z, 0.12, 0.4, 0x7a4030, 0.09);
      }
      if (r() < 0.5) for (const e of [-1, 1]) { const [x, z] = P(e * half); cyl('steel', x, top - 0.3, z, 0.07, 1.3, 0x222222, 0.01); }
      else if (r() < 0.5) { const [x, z] = P(r.range(-0.6, 0.6) * half); cyl('steel', x, top - 0.3, z, 0.03, 3, 0x333333); box('steel', x, top + 2.2, z, 1.2, 0.04, 0.04, 0x333333); box('steel', x, top + 1.8, z, 0.8, 0.04, 0.04, 0x333333); }
    } else if (it.m.startsWith('tower') && r() < 0.6) {
      const [y, w] = { tower1: [117, 5], tower2: [167, 4], tower3: [77, 7] }[it.m] || [0, 0]; if (!y) continue;
      const x = r.range(-w, w), z = r.range(-w, w), h = r.range(12, 30);
      cyl('steel', x, y, z, 0.5, h, 0x444448, 0.15); box('glow', x, y + h, z, 1, 1, 1, 0xc01010);
    } else if (it.m === 'bunker' && far < 60) {
      cyl('steel', 2, 3.3, -1.5, 0.05, 5, 0x333333, 0.02); cyl('steel', -2, 3.3, -1, 0.3, 0.8, 0x444444); box('steel', -2, 4.1, -1, 0.9, 0.1, 0.9, 0x444444);
    } else if (it.m === 'container' && far < 30 && r() < 0.6) {
      for (let i = r.int(1, 3); i > 0; i--) { const [x, z] = at(r.range(-0.6, 0.6), r.range(-2.2, 2.2)); out.props.push({ k: r.pick(['box', 'drum', 'canister', 'coil']), x, y: it.y + 2.6 * s, z, ry: r() * 6.283, s: r.range(1, 1.4), v: r() }); }
    }
  }
}
