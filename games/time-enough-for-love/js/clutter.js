// Procedural clutter and placed decals for each place. Pure data: the same seed always
// lays the same stones, leaves and scraps. Nothing here blocks movement.
import { rng, hashStr, noise, clamp } from './util.js';
import { SIZES } from './sizes.js';
import { SOLID, solidOf } from './world.js';

// Cells of assets/tex/decals.webp, painted by tests/time-enough-for-love/art/decals.py.
export const DECALS = ['crack', 'stain', 'drips', 'scorch', 'puddle', 'scuffs', 'prints', 'leaves', 'moss', 'ruts', 'enlist', 'land', 'stencil', 'hazard', 'manhole', 'vent'];
export const PAINTED = new Set(['leaves', 'moss', 'enlist', 'land', 'stencil', 'hazard', 'manhole', 'vent']);

// What lies about in each kind of place.
// bits: small things strewn over open ground. edge: larger things gathered at the foot of walls and props.
// wall: decals stuck to bare wall. age, moss: how weathered the place is. dust: how dirty boots get.
export const THEMES = {
  meadow: { bits: ['pebble', 'twig', 'bloom', 'tuft', 'bloom', 'leaf'], edge: ['tuft', 'pebble', 'rock', 'twig'], wall: [], age: 0.9, moss: 0.8, dust: 0.35, dens: 1 },
  farm: { bits: ['pebble', 'twig', 'straw', 'tuft', 'bloom'], edge: ['straw', 'bucket', 'crate', 'plank', 'tuft', 'sack'], wall: [], age: 1, moss: 0.6, dust: 0.5, dens: 1 },
  prairie: { bits: ['pebble', 'pebble', 'twig', 'tuft', 'rock'], edge: ['rock', 'pebble', 'tuft'], wall: [], age: 1, moss: 0.1, dust: 0.6, dens: 0.8 },
  frontier: { bits: ['pebble', 'straw', 'twig', 'pebble', 'pebble'], edge: ['crate', 'sack', 'bucket', 'straw', 'plank', 'keg'], wall: ['land'], age: 1.2, moss: 0, dust: 0.7, dens: 1 },
  smalltown: { bits: ['pebble', 'straw', 'twig', 'leaf', 'pebble'], edge: ['crate', 'bucket', 'keg', 'plank', 'sack', 'tuft'], wall: [], age: 1, moss: 0.3, dust: 0.5, dens: 1 },
  city: { bits: ['leaf', 'leaf', 'pebble', 'leaf', 'paper'], edge: ['crate', 'paper', 'can', 'sack', 'keg'], wall: ['enlist'], age: 0.9, moss: 0.1, dust: 0.1, dens: 0.3 },
  oldtown: { bits: ['leaf', 'leaf', 'pebble', 'leaf'], edge: ['jar', 'crate', 'can', 'sack'], wall: ['stencil'], age: 0.9, moss: 0.3, dust: 0.1, dens: 0.4 },
  bazaar: { bits: ['pebble', 'shard', 'straw', 'pebble', 'leaf'], edge: ['jar', 'jar', 'sack', 'crate', 'shard'], wall: [], age: 1.1, moss: 0, dust: 0.5, dens: 0.6 },
  garden: { bits: ['leaf', 'bloom', 'petal', 'leaf', 'pebble'], edge: ['jar', 'bloom', 'tuft'], wall: [], age: 0.4, moss: 0.4, dust: 0, dens: 0.7 },
  colony: { bits: ['pebble', 'leaf', 'bloom', 'twig'], edge: ['case', 'can', 'jar', 'case'], wall: ['stencil', 'vent'], age: 0.6, moss: 0.4, dust: 0.2, dens: 0.8 },
  airfield: { bits: ['pebble', 'tuft', 'twig'], edge: ['drum', 'crate', 'can', 'plank'], wall: ['stencil'], age: 1, moss: 0.3, dust: 0.4, dens: 0.7 },
  camp: { bits: ['pebble', 'pebble', 'straw', 'pebble'], edge: ['crate', 'drum', 'sack', 'bucket'], wall: ['enlist'], age: 1, moss: 0, dust: 0.6, dens: 0.5 },
  snow: { bits: ['twig', 'pebble', 'twig'], edge: ['crate', 'keg', 'plank', 'twig'], wall: [], age: 0.8, moss: 0, dust: 0, dens: 0.25 },
  scree: { bits: ['pebble', 'rock', 'pebble', 'twig'], edge: ['rock', 'pebble'], wall: [], age: 1, moss: 0.2, dust: 0.6, dens: 1.6 },
  war: { bits: ['clod', 'plank', 'casing', 'clod', 'can', 'twig'], edge: ['clod', 'plank', 'crate', 'can', 'casing'], wall: [], age: 1.4, moss: 0, dust: 1, dens: 1.3 },
  // indoors
  parlour: { bits: ['paper', 'scrap'], edge: ['books', 'scrap', 'books'], wall: [], age: 0.7, moss: 0, dust: 0, dens: 1 },
  tavern: { bits: ['scrap', 'cork', 'scrap'], edge: ['bottle', 'crate', 'keg', 'bottle'], wall: [], age: 1, moss: 0, dust: 0, dens: 1 },
  office: { bits: ['paper', 'scrap'], edge: ['books', 'crate', 'paper'], wall: ['enlist'], age: 0.7, moss: 0, dust: 0, dens: 1 },
  lab: { bits: ['scrap'], edge: ['case', 'can'], wall: ['vent'], age: 0.25, moss: 0, dust: 0, dens: 0.5 },
  ship: { bits: ['scrap'], edge: ['case', 'can', 'case'], wall: ['vent', 'stencil', 'hazard'], age: 0.5, moss: 0, dust: 0, dens: 0.6 },
};

const BY_SET = {
  oldtown: 'oldtown', garden: 'garden', hills: 'farm', academy: 'garden', airfield: 'airfield', bazaar: 'bazaar', torheim: 'snow', landfall: 'colony',
  topdollar: 'frontier', separation: 'frontier', waterhole: 'prairie', gorge: 'scree', valley: 'farm', boondock: 'colony', atrium: 'garden',
  smalltown: 'smalltown', kc: 'city', trench: 'war', noman: 'war', prairie: 'prairie', pasture: 'meadow', road: 'farm', camp: 'camp',
  bank: 'parlour', poolhall: 'tavern', mars: 'tavern', office: 'office', clinic: 'lab', ward: 'lab', bridge: 'ship',
};
export function themeOf(L) {
  if (L.void || L.air) return null;
  const k = L.course?.C.town ? 'bazaar' : L.o?.v === 'wild' ? 'meadow' : BY_SET[L.id] || 'meadow';
  // recruiting posters only go up once the country is at war
  return { key: k, ...THEMES[k], ...(k === 'city' && L.o?.mood === 'summer' ? { wall: [] } : null) };
}

// Footprint of a placed model: centre, half extents and turn.
export function footprint(it) {
  if (it.prim) return it.w < 100 && it.h > 0.3 ? { x: it.x, z: it.z, hw: it.w / 2, hd: it.d / 2, ry: it.ry, h: it.h } : null;
  const s = SIZES[it.m]; if (!s || it.tag) return null;
  const sol = solidOf(it.m), c = Math.cos(it.ry), n = Math.sin(it.ry);
  let hw = s[0], hd = s[1], off = s[2];
  if (typeof sol === 'number') { hw = hd = sol; off = 0; } else if (SOLID[it.m]) { hw = sol[0]; hd = sol[1]; off = 0; }
  return { x: it.x + n * off * it.s, z: it.z + c * off * it.s, hw: hw * it.s, hd: hd * it.s, ry: it.ry, h: s[3] * it.s, round: typeof sol === 'number' };
}
const toWorld = (f, lx, lz) => { const c = Math.cos(f.ry), s = Math.sin(f.ry); return [f.x + lx * c + lz * s, f.z - lx * s + lz * c]; };
const inside = (f, x, z, pad = 0) => { const dx = x - f.x, dz = z - f.z, c = Math.cos(f.ry), s = Math.sin(f.ry); return Math.abs(dx * c - dz * s) < f.hw + pad && Math.abs(dx * s + dz * c) < f.hd + pad; };

const TREE = /^(oak|elm|pine|olive|acacia|palm|jungle|gormtree)$/;
const SOFT = /^(far|fern|grain|tuft|scrub|bush|shrub|reeds|flowers|hedge|flameplant|brush|cornfield|furrows|crater|duckboard|track|lanterns|awning|drift|stones|marker|holo|landingpad|spring|crag|tower|bluff)/;
const MOTOR = /^(modelT|tourer|biplane|machine|maxwell)$/;
const WAGON = /^wagon/;
const TALL = new Set(['crate', 'keg', 'sack', 'bucket', 'jar', 'drum', 'case', 'books', 'bottle']);

// Returns { bits: [{ k, x, y, z, ry, s, c }], marks: [{ k, x, z, w, l, ry, a }], shade: [footprints] }.
export function clutterFor(L, density = 1) {
  const T = themeOf(L), out = { bits: [], marks: [], shade: [], theme: T };
  if (!T || density <= 0) return out;
  const r = rng(hashStr(L.id + (L.course?.id || '') + 'clutter'));
  const marks = Object.values(L.marks).filter(m => m);
  const nearMark = (x, z, d) => marks.some(m => Math.abs(m.x - x) < d && Math.abs(m.z - z) < d);
  const bit = (k, x, z, s = 1, y) => out.bits.push({ k, x, y: y ?? L.floorAt(x, z), z, ry: r() * 6.283, s: s * r.range(0.7, 1.35), c: r() });
  const mark = (k, x, z, w, l = w, ry = r() * 6.283, a = 1) => out.marks.push({ k, x, z, w, l, ry, a });

  if (L.indoor) {
    const [hw, hd] = L.room.room;
    const free = (x, z, pad) => Math.abs(x) < hw - 0.15 && Math.abs(z) < hd - 0.15 && !L.collide({ x, z }, pad) && L.floorAt(x, z) === 0;
    // along the walls and in the corners
    const n = Math.round((hw + hd) * 1.1 * T.dens * density);
    for (let i = 0; i < n; i++) {
      const side = r.int(0, 3), t = r.range(-1, 1), inset = r.range(0.25, 0.5);
      const x = side < 2 ? (side ? 1 : -1) * (hw - inset) : t * (hw - 0.4), z = side < 2 ? t * (hd - 0.4) : (side === 2 ? 1 : -1) * (hd - inset);
      if (!free(x, z, 0.2) || nearMark(x, z, 0.8) || (Math.abs(x) < 1.6 && z > hd - 1.5)) continue;
      const k = r.pick(T.edge); bit(k, x, z, k === 'crate' || k === 'keg' ? 0.8 : 1);
      if (r() < 0.6) bit(r.pick(T.bits), x * 0.93 + r.range(-0.3, 0.3), z * 0.93 + r.range(-0.3, 0.3));
    }
    for (let i = 0, m = Math.round(hw * hd * 0.12 * T.dens * density); i < m; i++) { const x = r.range(-hw, hw), z = r.range(-hd, hd); if (free(x, z, 0.1)) bit(r.pick(T.bits), x, z); }
    // wear where people walk in
    const st = L.marks.start;
    if (st) {
      if (T.key === 'lab' || T.key === 'ship') mark('hazard', 0, hd - 0.9, 2.2, 1.1, 0, 0.8);
      else for (let i = 0; i < 4; i++) { const z = Math.min(hd - 0.8, st.z - i * 1.3); mark(i % 2 ? 'prints' : 'scuffs', st.x + r.range(-0.6, 0.6), z, 1.4, 1.4, Math.PI + r.range(-0.3, 0.3), 0.35); }
    }
    for (const s of L.solids) if (s.hw !== undefined && Math.min(s.hw, s.hd) > 0.25) out.shade.push({ x: s.x, z: s.z, hw: s.hw, hd: s.hd, ry: Math.atan2(s.s, s.c), h: 1 });
    return out;
  }

  const K = L.course, b = L.bounds, H = L.surface || L.height;
  const wet = (x, z, y) => L.water && y < L.water.y + 0.15 && (!L.water.w || (Math.abs(x - (L.water.course ? L.water.course(z) : L.water.x || 0)) < L.water.w / 2 && Math.abs(z - (L.water.z || 0)) < L.water.d / 2));
  const grassy = (x, z) => (L.grass ? (L.grass.mask ? L.grass.mask(x, z) : 1) : 0);
  // the stretch of ground worth dressing
  const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, ex = Math.min(40, (b.x1 - b.x0) / 2 + 6), ez = Math.min(50, (b.z1 - b.z0) / 2 + 8);
  const inZone = (x, z) => (K ? -z > -30 && -z < K.len + 30 && Math.abs(x - K.cx(clamp(-z, 0, K.len))) < K.w + 14 : Math.abs(x - cx) < ex + 10 && Math.abs(z - cz) < ez + 10);

  const feet = [];
  for (const it of L.items) {
    if (SOFT.test(it.m) || !inZone(it.x, it.z)) continue;
    const f = footprint(it); if (!f || f.h < 0.4) continue;
    const g = H(f.x, f.z);
    if (!it.prim && it.y - g > 2.5) continue;
    if (it.prim && (it.y - it.h / 2 - g > 1 || it.y + it.h / 2 < g + 0.3)) continue;
    f.m = it.m; f.g = g; feet.push(f);
    if (Math.max(f.hw, f.hd) < 30 && L.id !== 'trench') out.shade.push(f);
  }
  const blocked = (x, z, pad) => feet.some(f => Math.abs(f.x - x) < f.hw + f.hd + pad && Math.abs(f.z - z) < f.hw + f.hd + pad && inside(f, x, z, pad));
  const ok = (x, z) => { const y = H(x, z); if (wet(x, z, y) || y < -100) return false; if (K && K.crevAt(x - K.cx(-z), -z)) return false; return Math.abs(H(x + 0.7, z) - y) < 0.5 && Math.abs(H(x, z + 0.7) - y) < 0.5; };

  // strewn in drifts rather than evenly
  const area = K ? (K.len + 40) * (K.w * 2 + 16) : ex * ez * 4;
  const count = Math.min(K ? 2600 : 1400, Math.round(area * 0.22 * T.dens * density));
  for (let i = 0, made = 0; i < count * 3 && made < count; i++) {
    let x, z;
    if (K) { const d = r.range(-25, K.len + 20); x = K.cx(clamp(d, 0, K.len)) + r.range(-1, 1) * (K.w + 8); z = -d; }
    else { x = cx + r.range(-ex, ex); z = cz + r.range(-ez, ez); }
    if (noise(x * 0.15, z * 0.15, 11) < 0.42 + r() * 0.2) continue;
    if (!ok(x, z) || blocked(x, z, 0.1)) continue;
    let k = r.pick(T.bits);
    const gr = grassy(x, z);
    if ((k === 'bloom' || k === 'tuft') && gr < 0.5 && T.key !== 'prairie') k = 'pebble';
    if (k === 'bloom' && T.key === 'garden' && gr < 0.5) k = 'petal';
    if ((k === 'straw' || k === 'paper') && gr > 0.6) k = 'twig';
    if (k === 'rock' && (K || nearMark(x, z, 2))) k = 'pebble';
    if (k === 'paper' && r() < 0.7) k = 'leaf';
    bit(k, x, z, k === 'bloom' && L.grass ? clamp(L.grass.tall / 0.3, 0.8, 1.6) : 1, H(x, z)); made++;
  }

  // gathered against walls, wheels and trunks
  for (const f of feet) {
    const tree = TREE.test(f.m), per = 2 * (f.hw + f.hd);
    const n = Math.min(14, Math.round((tree ? 3 : per * 0.7) * T.dens * density + r()));
    for (let i = 0; i < n; i++) {
      let x, z; const gap = r.range(0.15, 0.7);
      if (f.round) { const a = r() * 6.283; x = f.x + Math.cos(a) * (f.hw + gap + (tree ? 1 : 0)); z = f.z + Math.sin(a) * (f.hw + gap + (tree ? 1 : 0)); }
      else {
        const t = r.range(-1, 1), side = r.int(0, 3);
        [x, z] = side < 2 ? toWorld(f, (side ? 1 : -1) * (f.hw + gap), t * f.hd) : toWorld(f, t * f.hw, (side === 2 ? 1 : -1) * (f.hd + gap));
      }
      if (!ok(x, z) || blocked(x, z, 0.1)) continue;
      let k = tree ? r.pick(['leaf', 'twig', 'leaf', 'tuft', 'rock']) : /hay|trough|hitch/.test(f.m) ? 'straw' : MOTOR.test(f.m) ? r.pick(['can', 'pebble', 'bucket']) : WAGON.test(f.m) ? r.pick(['sack', 'bucket', 'straw', 'keg']) : r.pick(T.edge);
      if (T.key === 'snow' && tree) k = 'twig';
      if (TALL.has(k) || k === 'rock') {
        // keep the way clear: tall things only at the edges of where people walk
        const open = K ? Math.abs(x - K.cx(clamp(-z, 0, K.len))) < K.w + 1.5 : x > b.x0 + 1.5 && x < b.x1 - 1.5 && z > b.z0 + 1.5 && z < b.z1 - 1.5 && !(SOLID[f.m] === undefined && !f.round);
        if (open || nearMark(x, z, 1.5) || L.id === 'trench' || (L.arena && Math.hypot(x - L.arena[0], z - L.arena[1]) < 10)) k = r.pick(T.bits.filter(q => q !== 'rock'));
      }
      bit(k, x, z, 1, H(x, z));
    }
    if (tree && T.key !== 'snow' && r() < 0.8) mark('leaves', f.x + r.range(-1, 1), f.z + r.range(-1, 1), r.range(3, 5), undefined, undefined, 0.9);
    if (MOTOR.test(f.m)) mark('puddle', f.x + r.range(-0.4, 0.4), f.z + r.range(-0.6, 0.6), r.range(1.4, 2.2), undefined, undefined, 0.6);
    if (WAGON.test(f.m) && ok(...toWorld(f, 0, -5))) { const [x, z] = toWorld(f, 0, -5.5); mark('ruts', x, z, 3.4, 8, f.ry, 0.3); }
    if (/^(trough|pump|well|fountain)$/.test(f.m)) mark('puddle', f.x + 0.8, f.z + 0.8, f.m === 'fountain' ? 11 : 3.5, undefined, undefined, 0.4);
    if (/^(campfire|forge|stoveOut|brazier)$/.test(f.m)) mark('scorch', f.x, f.z, f.m === 'brazier' ? 1.8 : 3.4, undefined, undefined, 0.8);
  }
  for (const it of L.items) if (it.m === 'crater' && inZone(it.x, it.z)) mark('scorch', it.x, it.z, 13 * it.s, undefined, undefined, 0.7);

  // marks that belong to the street or the road
  if (T.key === 'city' || T.key === 'oldtown') for (let z = -60; z < 40; z += r.range(16, 26)) { const x = r.range(1, 5) * (r() < 0.5 ? -1 : 1) + (T.key === 'city' ? 2 : 0); if (!blocked(x, z, 1)) mark('manhole', x, z, 1.1); }
  if (T.key === 'frontier' || T.key === 'smalltown') if (!K && b.x1 - b.x0 < 25) for (let z = -50; z < 35; z += 7) for (const x of [-3.5, 3]) mark('ruts', x + Math.sin(z * 0.05) * 0.8, z, 3.4, 10, 0, 0.3);
  if (K && (K.C.road || K.C.camp)) for (let d = -10; d < K.len; d += K.C.camp ? 14 : 7) for (const o of K.C.camp ? [-2, 2] : [-1.8, 1.8]) mark(K.C.camp ? 'prints' : 'ruts', K.cx(d) + o, -d, K.C.camp ? 3 : 3.2, K.C.camp ? 3 : 10, Math.atan2(K.cx(d + 3) - K.cx(d), -3), 0.3);
  if (T.key === 'colony') for (const it of L.items) if (it.m === 'cargo' && inZone(it.x, it.z)) mark('hazard', it.x, it.z + 1.4, 2.4, 1.2, 0, 0.7);
  if (L.id === 'trench') for (let z = -20; z < 20; z += 5) mark('puddle', r.range(-1.2, 1.2), z, 1.6, 2.4, 0, 0.5);
  return out;
}
