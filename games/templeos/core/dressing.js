// Procedural set dressing: clutter, decals and trim laid over a finished world.
// Nothing here touches the simulation. Larger things keep to walls, the sides of
// existing scenery and the margin around the play area; only ankle-high cover
// is scattered where players walk.
import { rng, hashStr, fbm, clamp, TAU } from './util.js';
import { LOOK } from './tuning.js';
import { AXES, FREE, INNER } from './masonry.js';
import { HALL } from './hub.js';

// small: ankle-high cover [model, weight, scale]. big: things that stand against walls or beside scenery.
// near: what gathers beside a given prop.
export const THEMES = {
  desert: { small: [['stones', 5, 1.3], ['straw', 4, 1.2], ['twigs', 1.5, 1.3], ['shards', .4, 1.2]], per: 9, tint: '#b89a78', big: ['amphorae', 'sacks', 'basket', 'rubble'], decals: ['grit', 'stain', 'grit', 'print'] },
  grass: { small: [['blades', 10, 1.3], ['stones', 1.5, 1.2], ['fern', 1, 1], ['twigs', 1, 1.2], ['mushrooms', .2, 1.6]], per: 22, tint: '#8a8478', big: ['woodpile', 'crate', 'barrel', 'hay'], decals: ['leaves', 'grit', 'earth'] },
  dry: { small: [['straw', 7, 1.3], ['blades', 2, 1.1], ['stones', 3, 1.3], ['twigs', 1.5, 1.3]], per: 14, tint: '#a08c70', big: ['hay', 'woodpile', 'barrel', 'sacks'], decals: ['grit', 'stain', 'leaves'] },
  snow: { small: [['stones', 1, 1.2], ['twigs', 3, 1.4]], per: 4, tint: '#7a7c84', big: ['woodpile', 'barrel', 'crate'], decals: ['grit', 'print'] },
  temple: { small: [['stones', 1, 1], ['straw', 1, .8]], per: 0, tint: '#c8b090', big: ['amphorae', 'amphorae', 'basket', 'sacks', 'urn', 'woodpile', 'bench'], decals: ['grit', 'earth', 'crack', 'leaves', 'grit'] },
  sanctum: { small: [], per: 0, tint: '#c8b090', big: ['urn', 'scrolls', 'candles', 'urn'], decals: ['scuff'] },
  dungeon: { small: [['rubble', 2, .6], ['bones', .6, 1], ['shards', 1.5, 1.2], ['stones', 3, 1.4], ['coins', .3, 1.3]], per: 5, tint: '#77706a', big: ['barrel', 'crate', 'sacks', 'amphorae', 'bucket', 'candles', 'rubble'], decals: ['crack', 'stain', 'moss', 'puddle', 'grit', 'crack2', 'stain2'] },
  garden: { small: [['blades', 3, .8], ['stones', 1, 1]], per: 4, tint: '#9a948a', big: ['potted', 'fern', 'blades'], decals: ['leaves', 'moss', 'moss2', 'grit'] },
  study: { small: [], per: 0, tint: '#a89880', big: ['books', 'scrolls', 'candles', 'urn', 'amphorae'], decals: ['stain', 'crack', 'scuff'] },
  table: { small: [], per: 0, tint: '#a89880', big: ['dice', 'mug', 'coins', 'books', 'candles'], decals: ['stain2', 'scuff'] },
  studio: { small: [], per: 0, tint: '#808890', big: ['case', 'cable', 'case', 'drum'], decals: ['vent', 'hazard', 'scuff'] },
  works: { small: [['stones', 2, 1.2]], per: 3, tint: '#8a8a88', big: ['drum', 'pallet', 'cone', 'crate', 'tyres'], decals: ['crack', 'stain', 'oil', 'grit'] },
  pitch: { small: [], per: 0, tint: '#8a8a88', big: [], decals: [] },
  space: { small: [], per: 0, tint: '#888888', big: ['debris'], decals: [] },
};
// model -> [things found beside it, distance from its centre]
const BESIDE = {
  tent: [['amphorae', 'basket', 'sacks', 'woodpile', 'bucket'], 3.4], cabin: [['woodpile', 'barrel', 'sacks'], 4.2], barn: [['hay', 'barrel', 'crate', 'bucket'], 7.5],
  bunker: [['crate', 'drum', 'sacks'], 5], campfire: [['woodpile', 'stones'], 1.8], oak: [['fern', 'twigs', 'blades', 'stones', 'fern', 'blades', 'mushrooms'], 1.3], oak2: [['fern', 'twigs', 'blades', 'stones'], 1.5],
  pine: [['fern', 'twigs', 'stones', 'twigs', 'fern', 'stones', 'mushrooms'], 1.6], deadtree: [['twigs', 'stones', 'bones', 'twigs', 'stones'], 1.2], olive: [['stones', 'straw'], 1], palm: [['stones', 'straw'], 1],
  acacia: [['stones', 'twigs'], 1.2], snowpine: [['twigs', 'twigs', 'stones'], 2.2], boulder: [['stones', 'rubble'], 2.8], rock1: [['stones'], 1.3], rock2: [['stones'], 1.7], rock3: [['stones'], 1.2],
  grave: [['candles', 'stones', 'blades'], .8], obelisk: [['stones', 'stones', 'rubble'], 2.4], tower: [['rubble', 'barrel', 'crate'], 4.5], apartments: [['drum', 'pallet', 'rubble'], 12],
  hay: [['straw', 'bucket'], 1.4], altar: [['woodpile', 'amphorae', 'urn'], 4.6], laver: [['bucket', 'amphorae'], 2],
};
const MODERN = new Set(['bunker', 'apartments', 'tank', 'racer', 'sedan', 'warthog', 'rocket']);
// footprints of scenery, for keeping clutter out of it (metres at scale 1)
const FOOT = { tent: 2.8, cabin: 3.4, barn: 6, bunker: 4, tower: 3.4, apartments: 10, pyramid: 32, obelisk: 1.6, altar: 3.6, sea: 3.8, pillar: 1.7, laver: 1.2, portal: 2.4, column: .7, desk: 1.3, stand: 8, boulder: 2.2, hay: .9, disc: 1, ring: 1, pylon: .5 };
const foot = p => (FOOT[p.m] ?? (p.m === 'fence' ? 1.8 : /^(oak|pine|palm|olive|acacia|deadtree|snowpine)/.test(p.m) ? .5 : /tuft|flowers|pebble|fig/.test(p.m) ? 0 : .7)) * (p.s ?? 1);

export function themeOf(sim) {
  const W = sim.world, g = W.ground;
  if (W.env === 'arena') return 'pitch';
  if (W.env === 'space') return 'space';
  if (W.set === 'temple') return 'temple';
  if (W.env === 'dungeon') return 'dungeon';
  if (W.env === 'studio') return 'studio';
  if (W.env === 'indoor') return g?.y < -1 ? 'table' : 'study';
  if (!g) return null;
  if (g.flat) return g.flat === 'cobble' ? 'garden' : g.flat === 'grass' ? 'grass' : g.flat === 'dirt' ? 'dry' : g.flat === 'asphalt' ? 'works' : 'study';
  return { desert: 'desert', grass: 'grass', alpine: 'grass', dry: 'dry', dirt: 'dry', snow: 'snow', stone: 'garden' }[g.kind || 'grass'];
}

/** Spatial hash of things to keep clear of. */
class Keep {
  constructor(c = 8) { this.c = c; this.m = new Map(); this.wide = []; }
  add(x, z, r) {
    const o = { x, z, r }; if (r > this.c * 2) { this.wide.push(o); return; }
    for (let i = Math.floor((x - r) / this.c); i <= Math.floor((x + r) / this.c); i++) for (let j = Math.floor((z - r) / this.c); j <= Math.floor((z + r) / this.c); j++) { const k = i * 73856093 ^ j * 19349663; (this.m.get(k) || this.m.set(k, []).get(k)).push(o); }
  }
  hit(x, z, r = 0) {
    for (const o of this.wide) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2) return true;
    const i0 = Math.floor((x - r) / this.c), i1 = Math.floor((x + r) / this.c), j0 = Math.floor((z - r) / this.c), j1 = Math.floor((z + r) / this.c);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) { const l = this.m.get(i * 73856093 ^ j * 19349663); if (l) for (const o of l) if ((o.x - x) ** 2 + (o.z - z) ** 2 < (o.r + r) ** 2) return true; }
    return false;
  }
}

const pickW = (r, list) => { let t = 0; for (const e of list) t += e[1]; t *= r(); for (const e of list) if ((t -= e[1]) <= 0) return e; return list[0]; };
const shade = (hex, k) => '#' + [1, 3, 5].map(i => clamp(Math.round(parseInt(hex.slice(i, i + 2), 16) * k), 0, 255).toString(16).padStart(2, '0')).join('');
const TINTED = new Set(['stones', 'rubble', 'finial']);

/** The rectangle of ground a fixed or framing camera watches. */
export function arena(cam) {
  if (cam.mode === 'frame') {
    const [x, , z] = cam.at, side = !cam.d;
    return side ? { x0: x - cam.w / 2, x1: x + cam.w / 2, z0: z - 6, z1: z + 8, side: true, w: cam.w } : { x0: x - cam.w / 2, x1: x + cam.w / 2, z0: z - cam.d / 2, z1: z + cam.d / 2, w: Math.max(cam.w, cam.d) };
  }
  if (cam.mode === 'fixed') {
    const [x, , z] = cam.at, d = Math.hypot(cam.pos[0] - x, cam.pos[2] - z), h = Math.max(3, Math.hypot(d, cam.pos[1] - cam.at[1]) * .45);
    return { x0: x - h, x1: x + h, z0: z - h, z1: z + h, w: h * 2, eye: cam.pos };
  }
  return null;
}

/** What the temple asks of its dressing. */
function templeHints(sim) {
  const { w, front, back, veil } = HALL, crown = [], decals = [], coping = [];
  const stone = sim.blocks.find(b => b.mat === 'ashlar')?.o, gold = { mat: '#c8963a', metal: 1, rough: .32 };
  const block = (x, y, z, W, H, D, o = { mat: 'ashlar', o: stone }) => coping.push({ x, y: y + H / 2, z, w: W, h: H, d: D, ...o });
  for (const s of [-1, 1]) {
    // a stepped pier head over each buttress of the court wall, and a low parapet between
    for (let z = -40; z <= 64; z += 8) {
      block(s * 30, 6.4, z, 2.2, .7, 1.8); block(s * 30, 7.1, z, 1.5, .5, 1.2);
      crown.push({ m: 'finial', x: s * 30, y: 7.6, z, s: 1.3, tint: '#c9a45a' });
      if (z < 64) block(s * 30.9, 6.4, z + 4, .5, .45, 6.2);
    }
    // parapet along the side chambers
    block(s * (w + 5.9), 8.4, (front + back) / 2 - 2, .5, .6, front - back - 6);
    for (let z = back + 4; z <= front - 8; z += 12) block(s * (w + 5.9), 9, z, .8, .5, .8);
    // corner piers and a stepped crown on the porch
    for (const z of [front + .5, front + 8.5]) { block(s * 10.5, 22.8, z, 1.8, 1, 1.8, gold); crown.push({ m: 'finial', x: s * 10.5, y: 23.8, z, s: 2.2, tint: '#e8b04a' }); }
    for (const gt of sim.gates || []) if (Math.sign(gt.x) === s) decals.push({ k: 'inlay', x: gt.x - s * 3.2, y: 0, z: gt.z, s: 3.6, c: gt.c, o: .7 });
    for (let z = veil + 5; z < front - 3; z += 7.8) if (Math.abs(z + 6) > 4) decals.push({ k: 'inlay', x: s * 3.6, y: .03, z, s: 2.4, o: .4 });
    decals.push({ k: 'puddle', x: s * 15, y: 0, z: 30, s: 4.5, o: .4 });
  }
  block(0, 22.8, front + 4.5, 15, .9, 7, gold); block(0, 23.7, front + 4.5, 9, .8, 5, gold);
  decals.push({ k: 'inlay', x: 0, y: .04, z: 45, s: 5, o: .7 }, { k: 'inlay', x: 0, y: .04, z: 60, s: 4, o: .6 }, { k: 'puddle', x: 12, y: 0, z: 44, s: 12, o: .45 }, { k: 'soot', x: -11, y: 0, z: 44, s: 13, o: .7 });
  return {
    crown, coping, decals, area: [-28, 28, -42, 66], ancient: true,
    inner: (x, z) => Math.abs(x) < w + .5 && z < front && z > back - .5,
    within: (x, z) => Math.abs(x) < 29.5 && z > -43.5 && z < 67.5 && !(Math.abs(x) < w && z < veil + 1),
    noCover: [[-3.4, 3.4, front, 70], [-14, 14, front, front + 13]],
  };
}

/**
 * Plan the dressing of a world.
 * patches: output of layout() for sim.blocks. density: 0..1.3.
 * Returns { theme, props, decals, trim, cover(i, j) }.
 * A decal is { k, x, y, z, s, sy, n: [nx,ny,nz], a (spin), o (opacity) }.
 */
export function plan(sim, { patches = [], density = 1 } = {}) {
  const W = sim.world.set === 'temple' ? { ...sim.world, ...templeHints(sim) } : sim.world, g = W.ground, theme = themeOf(sim), out = { theme, props: [], decals: [], trim: [], cover: null, cell: LOOK.clutterCellM };
  if (!theme) return out;
  const T = THEMES[theme], amount = density * LOOK.clutter;
  const seed = hashStr(theme + (W.env || '') + sim.props.length + ':' + sim.blocks.length) ^ (sim.seed || 1);
  const r = rng(seed), A = arena(sim.cam);
  const base = g ? (g.flat ? () => g.y || 0 : (x, z) => g.h ? g.h(x, z) : 0) : null;
  const modern = !W.ancient && (sim.props.some(p => MODERN.has(p.m)) || sim.ents.some(e => MODERN.has(e.m)) || !!W.road), graves = sim.props.some(p => p.m === 'grave');
  const distant = A ? A.w > 200 : false;
  const blocks = sim.blocks.filter(b => !b.ry && b.opacity === undefined);
  // floors laid as slabs
  const slabs = blocks.filter(b => b.h <= 1.01 && b.w > 4 && b.d > 4 && base && b.y + b.h / 2 - base(b.x, b.z) < .5);
  const inB = (b, x, z, m = 0) => Math.abs(x - b.x) < b.w / 2 + m && Math.abs(z - b.z) < b.d / 2 + m;
  const floor = (x, z) => { let y = base(x, z); for (const b of slabs) if (inB(b, x, z)) y = Math.max(y, b.y + b.h / 2); return y; };
  const walls = blocks.filter(b => !slabs.includes(b) && base && b.y - b.h / 2 < base(b.x, b.z) + 1.5);
  const blocked = (x, z, m = 0) => walls.some(b => inB(b, x, z, m));
  const wat = W.water, wet = (x, z, y) => wat && y < (wat.y || 0) + .25 && (wat.follow !== false || (Math.abs(x - (wat.x || 0)) < wat.size / 2 && Math.abs(z - (wat.z || 0)) < wat.size / 2));
  const keep = new Keep(), clear = new Keep();
  for (const p of sim.props) { const f = foot(p); if (f && base && p.y - base(p.x, p.z) < 1.5) keep.add(p.x, p.z, f); }
  if (W.road) { const { pts, half } = W.road; for (let i = 0; i < pts.length; i++) { const a = pts[i], b = pts[i + 1] || (W.road.loop ? pts[0] : a), n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 4)); for (let k = 0; k < n; k++) clear.add(a.x + (b.x - a.x) * k / n, a.z + (b.z - a.z) * k / n, half + 3.5); } }
  for (const s of sim.stations || []) clear.add(s.x, s.z, 2.6);
  const zones = W.noCover || [];
  const open = (x, z) => !zones.some(q => x > q[0] && x < q[1] && z > q[2] && z < q[3]);
  const grid = sim.g?.free ? sim.g : null;
  const walkable = (x, z) => !grid || grid.free(x, z);
  const special = (x, z) => grid && 'wt'.includes(grid.at(grid.ci(x), grid.cj(z)));
  const inArena = (x, z, m = 0) => A && x > A.x0 - m && x < A.x1 + m && z > A.z0 - m && z < A.z1 + m;

  const put = (m, x, z, o = {}) => {
    const y = o.y ?? floor(x, z), p = { m, x, y, z, ry: o.ry ?? r() * TAU, s: o.s ?? 1, ...o };
    if (TINTED.has(m) && !p.tint) p.tint = shade(T.tint, r.range(.85, 1.1));
    if (m === 'drum' && !p.tint) p.tint = r.pick(['#7a3a2a', '#3a5a7a', '#6a6a50', '#8a7a3a']);
    out.props.push(p); return p;
  };
  const room = (x, z, rad) => base && !keep.hit(x, z, rad) && !clear.hit(x, z, rad) && !blocked(x, z, rad) && walkable(x, z) && !wet(x, z, base(x, z));
  const place = (m, x, z, o = {}, rad = .45) => { if (!room(x, z, rad * (o.s || 1))) return null; keep.add(x, z, rad * (o.s || 1)); return put(m, x, z, o); };
  const decal = (k, x, y, z, s, o = {}) => { if (LOOK.decals > 0) out.decals.push({ k, x, y, z, s, sy: s, n: [0, 1, 0], a: r() * TAU, o: 1, ...o }); };
  const many = n => Math.round(n * amount), some = (lo, n) => (amount > 0 ? Math.max(lo, many(n)) : 0);

  // ---- marks placed by hand come first
  for (const d of W.decals || []) decal(d.k, d.x, d.y ?? (base ? floor(d.x, d.z) : 0), d.z, d.s, d);

  // ---- soot and scorch around fires
  for (const e of [...sim.ents, ...(sim.emitters || [])]) {
    const k = e.emit?.k; if (!base || !(k === 'fire' || k === 'burn' || k === 'holy')) continue;
    const y = floor(e.x, e.z), s = clamp((e.emit.s || 1) * 3.2, 1.6, 12);
    if (e.y - y < 6 && !grid && !(W.decals || []).some(d => d.k === 'soot' && Math.hypot(d.x - e.x, d.z - e.z) < 2)) decal(r() < .5 ? 'soot' : 'soot2', e.x, y, e.z, s * (e.m || k === 'burn' ? 1.6 : 1), { o: .8 });
  }
  for (const p of sim.props) if (p.m === 'torch' && sim.cam.mode === 'fps') decal('soot', p.x, p.y + 1.4, p.z, 1.4, { sy: 2, n: [0, 0, 1], a: 0, o: .8 });

  // ---- along walls
  const faces = [];
  for (const p of patches) {
    if (p.ax === 1 || p.b.ry || p.b.opacity !== undefined || !base) continue;
    const [ua] = AXES[p.ax], len = p.u1 - p.u0, ht = p.v1 - p.v0, y0 = p.c[1] + p.v0;
    if (len < 1.2 || ht < 1.2) continue;
    const n = [0, 0, 0]; n[p.ax] = p.sg;
    const at = (u, v, d = 0) => { const q = [0, 0, 0]; q[ua] = p.c[ua] + u; q[1] = p.c[1] + v; q[p.ax] = p.c[p.ax] + p.sg * (p.half[p.ax] + d); return q; };
    const mid = at((p.u0 + p.u1) / 2, p.v0, .5);
    faces.push({ p, len, ht, n, at, y0, grounded: p.edge[2].k === INNER || y0 - floor(mid[0], mid[2]) < .3, stone: /ashlar|castle|concrete/.test(p.b.mat || 'castle') });
  }
  const zoneTheme = (x, z) => (W.inner && W.inner(x, z) ? 'sanctum' : theme);
  const inSight = f => { const q = f.at((f.p.u0 + f.p.u1) / 2, f.p.v0, .6); return walkable(q[0], q[2]) && (!W.within || W.within(q[0], q[2])); };
  const spacing = (theme === 'temple' ? 16 : 10) / (.3 + density * .7);
  let wallLen = 0; for (const f of faces) if (f.stone && inSight(f)) wallLen += f.len;
  const perM = Math.min(1 / spacing, (40 + 50 * density) / Math.max(wallLen, 1)); // keep the whole within budget
  for (const f of faces) {
    const { p, len, ht, n, at } = f, ry = Math.atan2(n[0], n[2]);
    const probe = at((p.u0 + p.u1) / 2, p.v0, .6);
    if (!inSight(f)) continue;
    const th = THEMES[zoneTheme(probe[0], probe[2])], holy = th === THEMES.sanctum;
    // decals on the wall
    if (f.stone && !holy) for (let i = 0, c = Math.floor(len * perM + r()); i < c; i++) {
      const u = r.range(p.u0 + .8, p.u1 - .8), kind = r();
      if (kind < .4 && p.edge[3].k !== 0) { const s = Math.min(r.range(1.5, 3), ht); const q = at(u, p.v1 - s * .6, .015); decal(r() < .5 ? 'drip' : 'drip2', ...q, s, { sy: s * 1.3, n, a: 0, o: .7 }); }
      else if (kind < .7) { const s = Math.min(r.range(1.2, 2.6), ht * .8, len * .8); const q = at(u, p.v0 + r.range(.3, .7) * ht, .015); decal(r() < .5 ? 'crack' : 'crack2', ...q, s, { n, o: .8 }); }
      else if (f.grounded && (theme === 'dungeon' || theme === 'grass' || theme === 'temple')) { const s = Math.min(r.range(1.5, 3), len); const q = at(u, p.v0 + s * .25, .015); decal(theme === 'temple' ? 'stain' : 'moss', ...q, s, { sy: s * .6, n, a: 0, o: .7 }); }
      else if (p.b.mat === 'concrete') { const q = at(u, p.v0 + Math.min(ht * .5, 3), .015); decal(r() < .5 ? 'vent' : 'hazard', ...q, Math.min(2.5, len * .5), { n, a: 0, o: .9 }); }
      else if (p.b.mat === 'ashlar' && theme === 'desert' && ht > 3 && len > 3) { const q = at(u, p.v0 + 2.2, .015); decal('glyph', ...q, 2.2, { n, a: 0, o: .55 }); }
    }
    // things left at the foot of the wall
    if (!f.grounded || !th.big.length) continue;
    const gap = theme === 'dungeon' ? 13 : theme === 'garden' ? 30 : holy ? 10 : 12;
    for (let d = r() * gap; d < len; d += gap * r.range(.6, 1.5) / Math.max(amount, .2)) {
      if (amount <= 0) break;
      const m = r.pick(modern && !grid ? THEMES.works.big : th.big), off = m === 'bench' ? .45 : grid ? .38 : .6, q = at(clamp(p.u0 + d, p.u0 + .5, p.u1 - .5), p.v0, off);
      if (A && !A.side && inArena(q[0], q[2]) && !grid) continue;
      if ((!holy && !open(q[0], q[2])) || special(q[0], q[2])) continue;
      if (A?.side && q[2] > sim.cam.at[2] - 6) continue;
      if (W.road || (sim.cam.mode === 'fixed' && theme === 'study' && Math.abs(q[0] - sim.cam.at[0]) < 4.5)) continue;
      const s = grid ? .75 : holy ? (m === 'urn' ? 1 : 1.4) : 1;
      const big = place(m, q[0], q[2], { s: s * r.range(.9, 1.15), ry: m === 'bench' || m === 'woodpile' ? ry : r() * TAU, y: floor(q[0], q[2]) }, .3);
      if (big && !grid && !holy && r() < .6) { const q2 = at(clamp(p.u0 + d + r.sign() * 1.1, p.u0 + .4, p.u1 - .4), p.v0, off * .8); place(r.pick(th.small.length && r() < .4 ? ['shards', 'stones'] : th.big.filter(b => b !== 'bench')), q2[0], q2[2], { s: s * .85 }, .25); }
    }
  }

  // ---- trim that breaks the outline of plain blocks
  if (LOOK.trim > 0 && base && !W.coping) for (const p of patches) {
    if (p.ax !== 1 || p.sg < 0 || p.b.ry) continue;
    const b = p.b, w = p.u1 - p.u0, d = p.v1 - p.v0, top = p.c[1] + p.half[1], cx = p.c[0] + (p.u0 + p.u1) / 2, cz = p.c[2] + (p.v0 + p.v1) / 2;
    const tall = top - base(cx, cz), free = p.edge.filter(e => e.k === FREE).length;
    if (tall < 3 || Math.min(w, d) < .4 || free < 2) continue;
    if (/^(ashlar|castle|concrete)$/.test(b.mat || 'castle') && theme !== 'dungeon') {
      const o = Math.min(.18, Math.min(w, d) * .12), e = p.edge.map(q => (q.k === FREE ? o : 0));
      const x0 = cx - w / 2 - e[0], x1 = cx + w / 2 + e[1], z0 = cz - d / 2 - e[2], z1 = cz + d / 2 + e[3];
      out.trim.push({ x: (x0 + x1) / 2, y: top - .12, z: (z0 + z1) / 2, w: x1 - x0, h: .3, d: z1 - z0, mat: b.mat, o: b.o });
      if (b.mat === 'concrete' && free === 4) for (let i = 0; i < 4; i++) { const sx = i & 1 ? 1 : -1, sz = i & 2 ? 1 : -1; out.trim.push({ x: cx + sx * (w / 2 - .1), y: (top + base(cx, cz)) / 2 - .5, z: cz + sz * (d / 2 - .1), w: .4, h: tall + 1, d: .4, mat: '#6a645c', metal: .6, rough: .5 }); }
    }
  }
  if (LOOK.trim > 0) { for (const t of W.crown || []) out.props.push({ ry: 0, s: 1, ...t }); for (const t of W.coping || []) out.trim.push(t); }

  // ---- beside existing scenery
  if (base && amount > 0 && !distant && theme !== 'pitch') {
    let budget = many(120);
    const list = sim.props.filter(p => BESIDE[p.m]);
    const stepN = Math.max(1, list.length / 220);
    for (let i = 0; i < list.length && budget > 0; i += stepN) {
      const p = list[Math.floor(i)], [kinds, dist] = BESIDE[p.m], s = p.s ?? 1;
      if (p.y - base(p.x, p.z) > 1) continue;
      const tree = /oak|pine|tree|olive|palm|acacia|rock|boulder/.test(p.m);
      for (let k = 0, c = tree ? 1 + (r() < .4) : 2 + (r() < .5); k < c; k++) {
        let m = r.pick(kinds); const a = r() * TAU, dd = (tree ? dist : Math.max(dist, (FOOT[p.m] || 0) + .6)) * s + r() * .6, x = p.x + Math.sin(a) * dd, z = p.z + Math.cos(a) * dd;
        if (theme === 'snow' && /fern|mushrooms|blades/.test(m)) m = 'twigs';
        if ((theme === 'desert' || theme === 'dry') && /fern|mushrooms/.test(m)) m = 'stones';
        if ((m === 'candles' || m === 'bones') && !graves) m = 'stones';
        if (theme === 'works' && tree) m = 'stones';
        if (theme === 'temple' && tree) { if (k === 0 && W.within(x, z) && r() < .4 + amount * .5) decal('leaves', x, floor(x, z), z, 3, { o: .8 }); continue; }
        const small = /stones|twigs|fern|mushrooms|straw|blades|rubble|candles/.test(m);
        if (!small && (inArena(x, z, 2.5) || (A?.side && z > sim.cam.at[2] - 7))) continue;
        if (!open(x, z) && !small) continue;
        if (tree) { if (!clear.hit(x, z) && !wet(x, z, base(x, z)) && !blocked(x, z)) { put(m, x, z, { s: r.range(1, 1.6) * (m === 'rubble' ? .7 : 1), noShadow: true }); budget--; } }
        else if (place(m, x, z, { s: r.range(.9, 1.2) * (p.m === 'apartments' || p.m === 'stand' ? 1.6 : 1) })) budget--;
      }
    }
  }

  // ---- set pieces for each kind of place
  if (theme === 'space' && A) for (let i = 0; i < many(26); i++) {
    const a = r() * TAU, k = r.range(1.05, 1.6), x = Math.cos(a) * A.w * .6 * k, z = Math.sin(a) * A.w * .45 * k;
    out.props.push({ m: r() < .6 ? 'debris' : 'asteroid', x, y: r.range(-30, -8), z, s: r.range(.8, 2.5), rx: r() * 3, ry: r() * 3, noShadow: true });
  }
  if (theme === 'table') {
    const t = amount > 0 && sim.blocks[0];
    if (t) {
      // widen the table so that there is somewhere to put things down
      const ext = Math.max(t.w * .45, 8), top = t.y + t.h / 2, k = clamp(t.w / 12, 1.2, 2.6);
      for (const sx of [-1, 1]) {
        out.trim.push({ x: t.x + sx * (t.w / 2 + ext / 2), y: t.y - .02, z: t.z, w: ext, h: t.h, d: t.d, mat: t.mat, o: t.o });
        const kinds = ['mug', 'dice', 'books', 'coins', 'candles'].sort(() => r() - .5);
        for (let i = 0; i < some(2, 4); i++) {
          const m = kinds[i % kinds.length], x = t.x + sx * (t.w / 2 + k * r.range(.7, 1.8)), z = t.z + (i / 3 - .5) * t.d * .75 + r.sym(k * .4);
          put(m, x, z, { y: top - .02, s: k * ({ mug: 1.1, dice: 1.3, books: 3.2, coins: 3, candles: 3 }[m]) });
        }
        decal('stain2', t.x + sx * (t.w / 2 + k * 1.2), top - .02, t.z + r.sym(t.d * .3), k * 1.6, { o: .5 });
      }
      for (const sz of [-1, 1]) out.trim.push({ x: t.x, y: t.y - .02, z: t.z + sz * (t.d / 2 + ext / 2), w: t.w + ext * 2, h: t.h, d: ext, mat: t.mat, o: t.o });
    }
  }
  if (theme === 'study' && base && amount > 0) {
    const cx = sim.cam.at?.[0] || 0, cz = sim.cam.at?.[2] || 0;
    if (A && sim.cam.mode === 'frame') { // around a drawing on the floor
      const kinds = ['candles', 'books', 'scrolls', 'candles'];
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].forEach(([sx, sz], i) => put(kinds[i], (sx < 0 ? A.x0 : A.x1) + sx * 1.3, (sz < 0 ? A.z0 : A.z1) * .7, { s: 3.5 }));
    } else for (const sx of [-1, 1]) for (let i = 0; i < some(2, 4); i++) {
      const m = r.pick(T.big), x = cx + sx * r.range(4.2, 7.5), z = cz + r.range(-5, -.5);
      if (!keep.hit(x, z, .5) && !blocked(x, z, .5)) { keep.add(x, z, .6); put(m, x, z, { s: /books|scrolls|candles/.test(m) ? 1.4 : 1.05 }); }
    }
  }
  if (theme === 'studio' && A) {
    const k = clamp(A.w / 14, .8, 2.2), hw = (A.x1 - A.x0) / 2, hd = (A.z1 - A.z0) / 2, cx = (A.x0 + A.x1) / 2, cz = (A.z0 + A.z1) / 2;
    const fixed = sim.cam.mode === 'fixed';
    for (let i = 0; i < some(3, 8); i++) {
      const sx = i % 2 ? 1 : -1, m = r.pick(T.big);
      const x = cx + sx * (fixed ? r.range(3.2, 6) : hw + k * r.range(1.5, 4)), z = fixed ? cz - r.range(1, 5) : cz + r.sym(hd);
      put(m, x, z, { s: k * (m === 'drum' ? .8 : 1.2) });
    }
    for (const sz of [-1, 1]) if (!fixed) for (let x = -hw + 3; x < hw - 2; x += 8 * k) decal('hazard', cx + x, base(0, 0), cz + sz * (hd + 1.5 * k), 2.4 * k, { a: 0, o: .22 });
    for (let i = 0; i < 4; i++) decal('vent', cx + (i % 2 ? 1 : -1) * (hw + 2.5 * k), base(0, 0), cz + (i < 2 ? -1 : 1) * hd * .8, 1.6 * k, { a: 0, o: .6 });
  }
  if (A && base && ['desert', 'grass', 'dry', 'snow', 'works'].includes(theme) && A.w < 200) {
    // a loose ring of larger things outside the field of play
    const kinds = modern ? THEMES.works.big : theme === 'works' ? ['tyres', 'cone', 'drum'] : T.big, k = clamp(A.w / 40, 1, 2.5);
    const hw = (A.x1 - A.x0) / 2, hd = (A.z1 - A.z0) / 2, cx = (A.x0 + A.x1) / 2, cz = (A.z0 + A.z1) / 2;
    for (let i = 0; i < many(modern || theme === 'works' ? 9 : 5); i++) {
      let x, z;
      if (A.side) { x = cx + r.sym(hw * 1.1); z = cz - r.range(8, 16); }
      else if (A.eye) continue;
      else { const a = r() * TAU, c = Math.cos(a), s = Math.sin(a), e = 1 / Math.max(Math.abs(c), Math.abs(s)); x = cx + c * e * (hw + 4 * k + r() * 4); z = cz + s * e * (hd + 4 * k + r() * 4); if (z > A.z1) continue; }
      const m = r.pick(kinds);
      if (place(m, x, z, { s: k }, .7)) for (let j = 0; j < 2; j++) place(r() < .6 ? m : r.pick(kinds), x + r.sym(1.6) * k, z + r.sym(1.2) * k, { s: k * r.range(.8, 1.1) }, .5);
    }
  }
  if (W.road) {
    const { pts, half, kerb } = W.road;
    for (let i = 3; i < pts.length - 1; i += Math.max(2, Math.round(7 / Math.max(amount, .3)))) {
      const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1, ry = Math.atan2(dx, dz);
      if (r() < .55) { const o = r.sym(half * .6); decal(r.pick(kerb ? ['tyre', 'tyre', 'crack', 'oil'] : ['crack', 'crack2', 'oil', 'stain2']), a.x - dz / l * o, (a.y || 0) + .03, a.z + dx / l * o, r.range(3, 5), { a: ry, o: .7, road: 1 }); }
      if (amount > 0 && r() < .3) { const sd = r.sign(), o = sd * (half + r.range(5, 8)), x = a.x - dz / l * o, z = a.z + dx / l * o; if (!keep.hit(x, z, 1) && !clear.hit(x, z, .5)) { keep.add(x, z, 1.5); const m = kerb ? r.pick(['tyres', 'tyres', 'cone', 'hay']) : r.pick(['drum', 'cone', 'rubble', 'woodpile']); put(m, x, z, { s: 1.3 }); if (r() < .7) put(m, x + dx / l * 1.4, z + dz / l * 1.4, { s: 1.3 }); } }
    }
  }
  // decals over the floor of built places
  if (base && (g.flat || W.area) && T.decals.length && theme !== 'studio' && theme !== 'table') {
    const R = grid ? null : A ? [A.x0 - 6, A.x1 + 6, A.z0 - 6, A.z1 + 6] : W.area;
    const n = Math.round((grid ? 45 : W.area ? 50 : theme === 'study' ? 8 : 24) * (.3 + .7 * density));
    for (let i = 0; i < n; i++) {
      let x, z;
      if (grid) { const i = r.int(0, grid.W - 1), j = r.int(0, grid.H - 1); x = grid.wx(i) + r.sym(grid.c * .3); z = grid.wz(j) + r.sym(grid.c * .3); if (!grid.open(i, j) || 'wt'.includes(grid.at(i, j))) continue; }
      else if (R) { x = r.range(R[0], R[1]); z = r.range(R[2], R[3]); } else break;
      if (blocked(x, z, .5) || (A && !A.eye && !A.side && inArena(x, z, 1)) || slabs.some(b => b.mat?.startsWith('#') && inB(b, x, z, 1))) continue;
      decal(r.pick(T.decals), x, floor(x, z), z, r.range(1.2, 2.8) * (grid ? .8 : 1.2), { o: r.range(.5, .9) });
    }
  }
  // worn patches, litter and tracks on open ground
  if (base && !g.flat && !W.area && !W.road && T.decals.length && !distant) {
    const cx = A ? (A.x0 + A.x1) / 2 : sim.cam.e?.x || 0, cz = A ? (A.z0 + A.z1) / 2 : sim.cam.e?.z || 0, R = A ? clamp(A.w * .6, 10, 80) : 60, k = A ? clamp(A.w / 35, 1, 3) : 1;
    for (let i = 0, n = Math.round(36 * (.4 + .6 * density)); i < n; i++) {
      const a = r() * TAU, d = Math.sqrt(r()) * R, x = cx + Math.sin(a) * d, z = cz + Math.cos(a) * d, y = base(x, z);
      let kind = r.pick(modern && r() < .3 ? ['tyre', 'oil', 'soot'] : T.decals); if (kind === 'stain') kind = 'earth';
      if (wet(x, z, y) || blocked(x, z, 1) || Math.abs(base(x + 1.5, z) - y) + Math.abs(base(x, z + 1.5) - y) > .8) continue;
      decal(kind, x, y, z, r.range(1.5, 3.5) * k * (kind === 'print' ? .5 : 1), { o: r.range(.35, .65) * (theme === 'snow' ? .6 : 1) });
    }
  }

  // ---- ground cover, made cell by cell around the viewer
  const coverTheme = T;
  if (base && coverTheme.per > 0 && amount > 0 && !(A && A.w > 260)) {
    const C = out.cell, scale = A ? clamp(A.w / 45, 1, 2.2) : sim.cam.dist > 15 ? 1.3 : 1;
    out.scale = scale; out.cell = C * scale;
    const per = coverTheme.per * amount * (A ? (A.eye ? 1.1 : .6) : 1.5);
    out.cover = (i, j) => {
      const q = rng((seed ^ Math.imul(i, 73856093) ^ Math.imul(j, 19349663)) >>> 0), res = [], S = out.cell;
      // cover grows in drifts
      const cx = (i + q()) * S, cz = (j + q()) * S, lush = fbm(cx * .05, cz * .05, 2, 7);
      const n = Math.round(per * clamp((lush - .25) * 2.2, .15, 1.4));
      for (let k = 0; k < n; k++) {
        const [m, , s] = pickW(q, coverTheme.small), clump = q() < .6;
        const x = clump ? cx + q.sym(S * .2) : (i + q()) * S, z = clump ? cz + q.sym(S * .2) : (j + q()) * S, sc = s * scale * q.range(.7, 1.4), ry = q() * TAU, v = q.range(.8, 1.15);
        if (clear.hit(x, z) || !open(x, z) || !walkable(x, z) || special(x, z) || blocked(x, z, .1) || keep.hit(x, z)) continue;
        const y = floor(x, z); if (wet(x, z, y)) continue;
        if (!g.flat && Math.abs(base(x + 1, z) - base(x, z)) + Math.abs(base(x, z + 1) - base(x, z)) > .9) continue;
        if (g.over?.sand !== undefined && y < g.over.sand && m !== 'stones') continue;
        if (g.mask && m !== 'stones' && m !== 'twigs' && g.mask(x, z) > .5) continue;
        const o = { m, x, y: y - .02, z, ry, s: sc };
        if (TINTED.has(m)) o.tint = shade(coverTheme.tint, v);
        res.push(o);
      }
      return res;
    };
  }
  return out;
}
