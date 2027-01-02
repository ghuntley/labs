// Every place in the campaign. Builders lay out ground, scenery, colliders
// and named anchors. The player usually travels toward +z.
import { World } from './world.js';
import { smooth, clamp } from './util.js';
import { DRESS } from './dressing.js';

const ROCKS = ['rock1', 'rock2', 'rock3', 'rock4', 'rock5'];
const M = {};
const def = (id, o, build) => { M[id] = { id, ...o, build }; };
export const MAPS = M;
export function makeWorld(id) {
  const d = M[id]; if (!d) throw new Error('unknown map ' + id);
  const W = new World(d); W.at('start', 0, d.bounds ? d.bounds[1] + 8 : 0, 0); d.build(W, W.rand); DRESS[id]?.(W);
  // scenery never buries an anchor
  const A = Object.values(W.anchors);
  W.props = W.props.filter(p => { if (p.deco && p.c && A.some(a => Math.hypot(a.x - p.x, a.z - p.z) < (p.c.r || 1) + 2)) { p.c.off = true; return false; } return true; });
  W.cols = W.cols.filter(c => !c.off);
  return W;
}
const ring = (n, r, f, cx = 0, cz = 0, a0 = 0) => { for (let i = 0; i < n; i++) { const a = a0 + i / n * Math.PI * 2; f(cx + Math.sin(a) * r, cz + Math.cos(a) * r, a, i); } };
const row = (n, f) => { for (let i = 0; i < n; i++) f(i); };
const outer = (W, models, n, o = {}) => { const [x0, z0, x1, z1] = W.bounds, e = o.e || 160; W.scatter(models, n, [x0 - e, z0 - e, x1 + e, z1 + e], { col: 0, ...o, ok: (x, z) => (x < x0 - 4 || x > x1 + 4 || z < z0 - 4 || z > z1 + 4) && (!o.ok || o.ok(x, z)) }); };
const craters = (W, n, r0, r1, avoid = []) => { const [x0, z0, x1, z1] = W.bounds; for (let i = 0; i < n; i++) { const x = W.rand.range(x0 - 60, x1 + 60), z = W.rand.range(z0 - 60, z1 + 60), r = W.rand.range(r0, r1); if (!avoid.some(([ax, az, ar]) => Math.hypot(x - ax, z - az) < ar + r)) W.crater(x, z, r, r * 0.22); } };
const marks = (W, o) => { for (const k in o) W.at(k, ...o[k]); };
const lampPost = (W, x, z, r = 0, c = 0xffd8a0) => { W.prop('lamp', x, z, { r }); W.light(x, 5, z, c, 60, 28); };

// ================================================================== 1997
def('classroom', { indoor: true, env: 'barracks' }, W => {
  W.room(14, 18, 3.6, { wall: 'plaster', wc: 0xb8b8a0, floor: 'floor', trim: 'planks', strip: 0xfff0d8, li: 14 });
  for (let r = 0; r < 4; r++) for (let c = 0; c < 4; c++) { const x = -4.5 + c * 3, z = -4 + r * 2.6; W.prop('desk', x, z, { r: Math.PI }); W.prop('chair', x, z - 0.7); }
  W.prop('podium', 3, 6.5, { r: Math.PI }); W.prop('screenwall', -1, 8.6, { r: Math.PI });
  W.prop('door', 0, -8.9); W.prop('locker', -6.7, 4, { r: Math.PI / 2 }); W.prop('locker', -6.7, 5.5, { r: Math.PI / 2 });
  marks(W, { start: [0, -6, 0], front: [0.5, 6.8, Math.PI], door: [0, -7.5], seat: [3, 3.8] });
});
def('barracks', { indoor: true, env: 'barracks' }, W => {
  W.room(12, 24, 3.6, { wall: 'wall', wc: 0xa0a890, floor: 'concrete', trim: 'plate', strip: 0xffe0b0, li: 12 });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) { W.prop('bunk', s * 4.8, -9 + i * 3.4, { r: Math.PI / 2 }); W.prop('locker', s * 5.7, -7.4 + i * 3.4, { r: -s * Math.PI / 2 }); }
  W.prop('table', 0, 9.5); W.prop('vending', 4, 11.5, { r: Math.PI }); W.prop('console', -4, 11.4, { r: Math.PI }); W.prop('door', 0, -11.9);
  marks(W, { start: [0, -9], bunk: [3, 1.2, Math.PI / 2], news: [-4, 10], mess: [0, 8], door: [0, -10.5] });
});
def('missouri', { env: 'missouri', bounds: [-45, -60, 45, 60], terrain: { amp: 1.5, freq: 0.03, rim: 25, rimAt: 120, fn: (x, z) => -3.5 * (1 - smooth((Math.abs(z - 10) - 5) / 4)) },
  ground: { a: { m: 'mud', s: 4 }, b: { m: 'slush', s: 5 }, c: { m: 'rock', s: 5 }, d: { m: 'dirt', s: 4, c: 0x8a8078 }, bt: 0.5 }, water: -2.6, sea: { c: 0x1a2024, c2: 0x30383c, amp: 0.15 },
  grass: { cards: ['dry', 'grass2'], d: 0.5, h: 0.6, c: 0xb0a890 } }, W => {
  W.path([[0, -60], [0, 0]], 5).path([[0, 20], [0, 60]], 5);
  W.flat(0, -30, 14, 0).flat(0, 35, 12, 0);
  W.deck(-1.8, -1, 1.8, 21, 0.3);
  for (let i = 0; i < 4; i++) W.prop('bridge', 0, 2 + i * 6 - 0.5, { y: 0.3, abs: true, tag: 'br' + i, hide: true });
  for (let i = 0; i < 4; i++) W.prop('bridge', 22, 2 + i * 6 - 0.5, { y: 0.3, abs: true, tag: 'rv' + i, hide: true });
  for (let i = 0; i < 5; i++) W.prop('girder', -14, -36 + i * 1.2, { y: 0, r: 0.1 * i });
  W.prop('girder', -14, -34, { y: 0.4 });
  for (let i = 0; i < 4; i++) W.prop('slab', 12, -30 + i * 0.1, { y: i * 0.2 });
  row(4, i => W.prop('tent', -30 + (i % 2) * 6, -50 + (i >> 1) * 8, { r: 0.3 }));
  W.prop('truck', 28, -45, { r: 0.6 }); W.prop('crate2', 8, -48); W.prop('crate', 9.5, -47, { r: 0.4 }); W.prop('barrel', -8, -50); W.prop('barrel', -8.7, -49.4);
  lampPost(W, -10, -20, 1.5); lampPost(W, 10, -8, -1.5); lampPost(W, 14, -40, -1.5);
  W.prop('sandbags', -20, -6); W.prop('sandbags', 30, -4, { r: 0.3 });
  W.clear(0, -30, 18).clear(0, 10, 16).clear(22, 5, 14).clear(0, 35, 12);
  W.scatter(['bare', 'pine', 'pine'], 40, [-45, -60, 45, 60], { ok: (x, z) => Math.abs(z - 10) > 12 });
  outer(W, ['farpine', 'pine'], 260, { s: [0.9, 1.6], e: 120, ok: (x, z) => Math.abs(z - 10) > 12 });
  W.scatter(ROCKS, 25, [-45, -60, 45, 60], { s: [0.4, 1.2] });
  marks(W, { start: [0, -48], stack: [-11, -33], slabs: [10, -30], site: [0, -2], site2: [3, -2], rival: [22, -3], across: [0, 26], home: [0, 45], form: [-6, -44] });
});

// ================================================================== Charon
const CHARON = { a: { m: 'gravel', s: 6, k: 2.2, c: 0xc0c8d8 }, b: { m: 'regolith', s: 6, c: 0xa0a4ac }, c: { m: 'rock', s: 10, c: 0x808088, k: 1.4 }, d: { m: 'snow', s: 8, c: 0xa8c8ff, r: 0.15, b: 0.3 }, bt: 0.5 };
def('armory', { indoor: true, env: 'ship' }, W => {
  W.room(16, 20, 4.5, { wall: 'paint', wc: 0x9098a0, floor: 'tread', trim: 'iron', tc: 0x707880, ribs: 5, strip: 0xd8ecff, line: 0x40ff80 });
  for (let i = 0; i < 4; i++) { W.prop('rack', -7.5, -6 + i * 4, { r: Math.PI / 2 }); W.prop('locker', 7.6, -6 + i * 4, { r: -Math.PI / 2 }); }
  W.prop('console', 5, 9.3, { r: Math.PI }); W.prop('table', -3, 8.5); W.prop('crate2', 6, -8.5);
  W.prop('door', 0, 9.9, { r: Math.PI }); W.glow(0xff3010, 0, 3, 9.8, 3, 0.3, 0.1, { k2: 5 }); W.light(0, 3, 8, 0xff4020, 30, 12);
  marks(W, { start: [0, -8], suit: [-5.5, -2, -Math.PI / 2], smith: [-3, 7, Math.PI], lock: [0, 8.5], panel: [5, 8] });
});
def('hall', { indoor: true, env: 'ship' }, W => {
  W.room(24, 30, 7, { wall: 'wall', floor: 'concrete', trim: 'plate', tc: 0x9098a0, ribs: 6, strip: 0xe8f0ff, line: 0x60a0ff, li: 40 });
  W.box('plate', 0, 0, 12, 12, 0.6, 4, { col: false }); W.deck(-6, 10, 6, 14, 0.6);
  W.prop('podium', 0, 11, { y: 0.6, r: Math.PI }); W.prop('screenwall', 0, 14.6, { y: 1.5, s: 1.8, r: Math.PI });
  W.prop('door', 0, -14.9); for (const s of [-1, 1]) for (let i = 0; i < 3; i++) W.prop('crate2', s * 10.5, -10 + i * 1.4);
  marks(W, { start: [0, -10], stage: [1.5, 11.5, Math.PI], stage2: [-2, 11.5, Math.PI], crowd: [0, 0], door: [0, -13] });
});
def('charon', { env: 'charon', g: 0.75, bounds: [-70, -70, 70, 90], terrain: { amp: 3, freq: 0.02, rim: 35, rimAt: 200 }, ground: CHARON, rockTint: 0x90949c }, W => {
  W.flat(0, -50, 22, 0).flat(0, 10, 26, 0, 16).flat(30, 60, 10, 0);
  craters(W, 14, 5, 14, [[0, -50, 25], [0, 10, 28], [30, 60, 12]]);
  W.crater(-35, 55, 12, 4);
  W.prop('hall', 0, -78 + 0, { r: 0, col: 0 }); W.prop('hut', -30, -55, { r: 1.2 }); W.prop('crawler', 20, -52, { r: -0.6 });
  W.box('concrete', 0, -0.2, -30, 4, 0.3, 40, { abs: true, col: false, c: 0x999999 });
  W.prop('oxybin', 14, -38); W.prop('mast', -40, -70, { s: 2 });
  row(5, i => W.prop(i % 2 ? 'crate' : 'crate2', -12 - (i % 3) * 1.4, -44 + (i >> 1) * 1.5, { r: i }));
  lampPost(W, -6, -40, 1.57, 0xc0d8ff); lampPost(W, 6, -20, -1.57, 0xc0d8ff);
  W.zone('ice', 0, 12, 20);
  W.clear(0, -45, 26).clear(0, 10, 26).clear(-35, 55, 16).clear(30, 60, 12).clear(0, 60, 8);
  W.scatter(ROCKS, 70, [-70, -70, 70, 90], { s: [0.5, 2.5], y: -0.2 });
  W.scatter(['cliff1'], 14, [-70, -70, 70, 90], { s: [4, 8], y: -1 });
  outer(W, ['cliff1'], 30, { s: [10, 30], y: -3 });
  for (const [x, z] of [[0, 60], [30, 60], [-35, 55]]) W.prop('beacon', x + 2, z);
  marks(W, { start: [0, -58], walk: [0, -14], ice: [0, 12], across: [0, 36], range: [0, 55], dig1: [0, 60], dig2: [30, 60], dig3: [-35, 55], safe: [0, -5], cairn: [-20, 40], base: [0, -62, Math.PI] });
});
def('course', { env: 'charon', g: 0.75, bounds: [-60, -90, 60, 90], terrain: { amp: 2.5, freq: 0.03, rim: 35, rimAt: 200 }, ground: CHARON, rockTint: 0x90949c }, W => {
  W.flat(0, -80, 12, 0).flat(0, 70, 16, 1);
  craters(W, 10, 4, 9, [[0, -80, 14], [0, 70, 18]]);
  for (const [x, z, r] of [[-10, -55, 0.2], [12, -40, -0.3], [-4, -20, 0], [18, -5, 0.4], [-18, 5, -0.2], [2, 20, 0.1], [-12, 38, 0], [14, 40, -0.3]]) { W.prop('barrier', x, z, { r }); W.prop('rock2', x + 3, z + 1, { s: 1.6, r: x }); }
  W.prop('bunker', -22, 78, { r: 0.3 }); W.prop('mast', 20, 82, { s: 2 });
  W.clear(0, 70, 20).clear(0, -80, 14);
  W.path([[0, -80], [0, 60]], 30);
  W.scatter(ROCKS, 60, [-60, -90, 60, 90], { s: [0.6, 2.5], y: -0.2 });
  W.paths.length = 0;
  outer(W, ['cliff1'], 30, { s: [10, 25], y: -3 });
  marks(W, { start: [0, -82], c1: [-10, -58], c2: [-4, -23], c3: [2, 17], c4: [-12, 35], bunker: [0, 68, Math.PI], left: [-30, 30], right: [30, 30] });
});
def('darkside', { env: 'darkside', g: 0.75, bounds: [-70, -70, 70, 70], terrain: { amp: 2, freq: 0.025, rim: 40, rimAt: 120 },
  ground: { a: { m: 'gravel', s: 6, k: 2.4, c: 0xa0b0d0 }, b: { m: 'regolith', s: 6, c: 0x8090b0 }, c: { m: 'rock', s: 10, c: 0x707888 }, d: { m: 'snow', s: 10, c: 0xb0c8ff, r: 0.1, b: 0.2 }, web: 0.5, webC: 0x80b0ff, webK: 0.5 },
  water: -1.6, sea: { c: 0x101828, c2: 0x203050, r: 0.03, amp: 0.02, e: 0x0a1830, ei: 1 }, rockTint: 0x808ca0 }, W => {
  W.flat(0, 0, 20, 0.5).flat(0, -50, 10, 0.5).flat(35, -10, 14, 0.5);
  for (const [x, z, r] of [[-35, -10, 11], [-30, 35, 12], [30, 40, 10], [-40, -45, 8]]) W.crater(x, z, r, 4);
  W.zone('ice', 35, -10, 13);
  W.box('plate', 0, 0.4, 0, 22, 0.2, 16, { abs: true, col: false, c: 0x888890 });
  W.prop('bunker', 0, 4, { tag: 'bunker' }); W.prop('turret', 0, 4, { y: 4.8, s: 1.3, tag: 'bunker', col: 0 });
  W.prop('mast', -14, 12, { s: 3 });
  for (let i = 0; i < 6; i++) W.prop('slab', 8 + (i % 3) * 2.5, -14 + (i > 2 ? 1.3 : 0), { tag: 'coffin', hide: true });
  for (let i = 0; i < 3; i++) { W.prop('slab', 8 + i * 2.5, -14.7, { rx: -1.57, tag: 'coffin', hide: true }); W.prop('slab', 8 + i * 2.5, -12, { rx: 1.57, tag: 'coffin', hide: true }); W.prop('slab', 8 + i * 2.5, -13.4, { y: 1.2, tag: 'coffin', hide: true }); }
  W.prop('lsu', 15, -13, { tag: 'coffin', hide: true });
  W.prop('flyer', -12, -55, { r: 0.5 }); W.prop('scout', 25, -40, { r: -0.8, tag: 'ship', hide: true, tint: 0x303030 });
  for (const [x, z] of [[-27, -8], [-23, 30], [24, 35]]) { W.prop('crate2', x, z, { col: 0 }); W.prop('girder', x + 1, z + 2, { r: x }); }
  W.prop('lsu', -8, -10); W.prop('gen', -10, -4);
  W.clear(0, 0, 24).clear(0, -50, 14).clear(35, -10, 16).clear(25, -40, 12);
  W.scatter(ROCKS, 50, [-70, -70, 70, 70], { s: [0.5, 2], y: -0.2 });
  outer(W, ['cliff1'], 24, { s: [10, 25], y: -3 });
  marks(W, { start: [0, -52], site: [0, -10], h1: [-25, -8], h2: [-21, 29], h3: [22, 34], singer: [6, -16], coffin: [10.5, -13.4], lake: [35, -10], door: [11, 4], n: [0, 55], s: [0, -60], e: [60, 0], w: [-60, 10] });
});

// ================================================================== Stargate
def('stargate', { env: 'stargate', g: 0.8, bounds: [-60, -60, 60, 60], terrain: { amp: 3, freq: 0.02, rim: 40, rimAt: 150 }, ground: { a: { m: 'regolith', s: 6, c: 0xb0a090 }, b: { m: 'gravel', s: 5, k: 1.5 }, c: { m: 'rock', s: 10 }, d: { m: 'dirt', s: 5 } }, rockTint: 0xa89888 }, W => {
  W.flat(0, 0, 35, 0, 20); craters(W, 12, 5, 15, [[0, 0, 45]]);
  W.prop('hut', -14, 10, { r: 0.5 }); W.prop('hut', 14, 12, { r: -0.5 });
  W.prop('hut', -16, -12, { r: 2.4, tag: 'hut3', hide: true }); W.prop('hut', 16, -12, { r: -2.4, tag: 'hut4', hide: true });
  W.prop('mast', 0, 28, { s: 2.5 }); W.prop('crawler', 30, 0, { r: -1.5 }); W.prop('scout', -5, -48, { r: 0.3 });
  row(8, i => W.prop(i % 2 ? 'crate' : 'crate2', 24 + (i % 4) * 1.5, -28 + (i >> 2) * 1.6, { r: i * 0.3 }));
  lampPost(W, -5, 20, 3); lampPost(W, 8, -22, 0);
  W.prop('cruiser', 500, 900, { y: 380, s: 1.2, r: 2, col: 0 }); W.prop('hope', -600, 800, { y: 300, s: 1.2, r: 1, col: 0 });
  W.clear(0, 0, 45).clear(0, -48, 14);
  W.scatter(ROCKS, 50, [-60, -60, 60, 60], { s: [0.5, 2.2], y: -0.2 });
  outer(W, ['cliff1'], 24, { s: [10, 25], y: -3 });
  marks(W, { start: [0, -32], mid: [0, 0], hut3: [-11, -8], hut4: [11, -8], pile: [24, -25], mast: [0, 25] });
});

// ================================================================== Aleph Aurigae
const ALEPH = { a: { m: 'meadow', s: 5, c: 0x90b0c0, k: 1.3 }, b: { m: 'moss', s: 5, c: 0x90a8b8, k: 1.3 }, c: { m: 'rock', s: 8, c: 0x707880 }, d: { m: 'gravel', s: 4, k: 1.6 } };
const AGRASS = { cards: ['grass2', 'reeds', 'grass'], d: 0.9, h: 0.8, c: 0x6aa8a8, hue: 0.85, k: 1.5 };
const AFOL = { c: 0x5a98a0, hue: 0.85, k: 1.3, bark: 0x808890 };
def('beach', { env: 'aleph', bounds: [-60, -50, 60, 70], terrain: { amp: 2, freq: 0.03, rim: 30, rimAt: 120, rimMask: (x, z) => z < -20, fn: (x, z) => -clamp((-z - 15) * 0.15, 0, 8) }, water: -0.8,
  sea: { c: 0x30383c, c2: 0x50585c, r: 0.12, amp: 0.2, speed: 0.5 }, ground: { ...ALEPH, fn: (x, y, z, o) => { o[2] = Math.max(o[1], 1 - smooth((z + 5) / 15)); } }, grass: { ...AGRASS, ok: (x, y, z, k) => z > 1 + k * 9 + Math.sin(x * 0.3) * 2 }, foliage: AFOL, rockTint: 0x606468 }, W => {
  W.flat(0, -10, 14, 0.2);
  W.prop('scout', -14, -14, { r: 0.4, tag: 'scout' }); W.prop('scout', 30, -18, { r: -0.5, tag: 'scout' });
  W.scatter(['bramble'], 70, [-60, 5, 60, 70], { s: [0.7, 1.4] });
  W.scatter(['thorn'], 16, [-60, 25, 60, 70], { s: [0.8, 1.3] });
  W.scatter(['palm', 'tree'], 14, [-60, 35, 60, 70], { s: [0.9, 1.5] });
  W.scatter(ROCKS, 30, [-60, -25, 60, 60], { s: [0.4, 1.5], y: -0.2 });
  outer(W, ['thorn', 'far'], 60, { s: [1, 2], ok: (x, z) => z > 10 });
  row(8, i => W.emit('steam', -50 + i * 14, 0, -22, { s: 1.5, rate: 1.5 }));
  marks(W, { start: [0, -12], cover: [0, 16], inland: [0, 60] });
});
def('jungle', { env: 'aleph', bounds: [-55, -110, 55, 110], terrain: { amp: 3, freq: 0.02, rim: 35, rimAt: 100, pathFlat: 0.7 }, ground: { ...ALEPH, d: { m: 'forest', s: 5, c: 0x8098a0, k: 1.2 }, turf: [0x80b0b0, 1.3] }, grass: { ...AGRASS, h: 0.75, creep: 2 }, foliage: AFOL, rockTint: 0x707880 }, W => {
  W.path([[0, -110], [10, -60], [-10, -10], [5, 40], [0, 110]], 5);
  W.flat(0, 30, 22, 0.5, 15); W.clear(0, 30, 24).clear(0, -100, 8);
  for (const [x, z] of [[-25, -70], [28, -30], [-28, 0], [30, 75]]) { W.prop('thorn', x, z, { s: 1.3 }); W.clear(x, z, 6, true); }
  W.scatter(['thorn'], 40, [-55, -110, 55, 110], { s: [0.7, 1.4], gap: 5 });
  W.scatter(['bramble'], 120, [-55, -110, 55, 110], { s: [0.6, 1.3] });
  W.scatter(['palm', 'tree'], 40, [-55, -110, 55, 110], { s: [1, 1.8], gap: 6 }); W.scatter(['bush'], 60, [-55, -110, 55, 110], { s: [1, 1.8] });
  W.scatter(ROCKS, 40, [-55, -110, 55, 110], { s: [0.5, 2], y: -0.2 });
  outer(W, ['thorn', 'far'], 90, { s: [1, 2.2] });
  marks(W, { start: [0, -102], t1: [-20, -66], t2: [8, -55], edge: [-6, 8], herd: [0, 26], ho: [-12, 18], end: [0, 100], mid: [-10, -10] });
});
def('camp', { env: 'alephNight', bounds: [-60, -60, 60, 60], terrain: { amp: 2.5, freq: 0.025, rim: 30, rimAt: 100, fn: (x, z) => 4 * (1 - smooth(Math.hypot(x, z) / 30)) }, ground: ALEPH, grass: { ...AGRASS, h: 0.8 }, foliage: AFOL, rockTint: 0x707880 }, W => {
  W.clear(0, 0, 26); W.flat(0, 0, 10, 4, 10);
  ring(6, 14, (x, z) => { W.prop('beacon', x, z); });
  W.light(0, 3, 0, 0x60ff90, 25, 20);
  row(4, i => W.prop('crate', -3 + i * 1.5, 2 + (i % 2), { r: i }));
  W.scatter(['thorn'], 30, [-60, -60, 60, 60], { s: [0.8, 1.4] }); W.scatter(['bramble'], 80, [-60, -60, 60, 60]); W.scatter(['palm', 'tree'], 20, [-60, -60, 60, 60], { s: [1, 1.6] });
  W.scatter(ROCKS, 25, [-60, -60, 60, 60], { s: [0.5, 2], y: -0.2 });
  outer(W, ['thorn', 'far'], 70, { s: [1, 2] });
  marks(W, { start: [0, -4], post: [0, 14], post2: [14, 0], post3: [-14, 0], mid: [0, 0], back: [0, -8], out: [0, 50] });
});
def('flower', { env: 'aleph', bounds: [-110, -190, 110, 110], terrain: { amp: 1.2, freq: 0.015, rim: 40, rimAt: 140 }, ground: { ...ALEPH, turf: [0x80b0b0, 1.3], d: { m: 'dirt', s: 6, c: 0xa0a0a0 }, fn: (x, y, z, o) => { o[2] = Math.max(o[2], 1 - smooth((Math.hypot(x, z) - 70) / 15)); } }, grass: { ...AGRASS, ok: (x, y, z, k) => Math.hypot(x, z) > 73 + k * 8 }, foliage: AFOL, rockTint: 0x707880 }, W => {
  W.flat(0, 0, 85, 0, 25);
  W.prop('flower', 0, 0, { col: 10 });
  // huts on the near arc are targets, the rest are scenery
  ring(24, 62, (x, z, a, i) => { if (Math.cos(a) > -0.45) W.prop('egg', x, z, { r: a + Math.PI }); }, 0, 0, 0.13);
  W.prop('salami', 30, 25, { r: 0.8 });
  for (let i = 0; i < 3; i++) W.prop('tank', 55 + i * 14, -5 + i * 12, { r: -1.2 });
  W.scatter(ROCKS, 40, [-100, -185, 100, -70], { s: [0.8, 1.6], y: -0.3, ok: x => Math.abs(x) > 6 });
  W.scatter(['bramble'], 70, [-110, -190, 110, 110], { ok: (x, z) => Math.hypot(x, z) > 80 && Math.abs(x) > 25 });
  outer(W, ['thorn', 'far'], 80, { s: [1, 2.2] });
  marks(W, { start: [0, -180], line: [0, -150], adv: [0, -78], ringS: [0, -60], dish: [-35, -25], mid: [0, -24], tanks: [45, -20], east: [100, 0], core: [0, 0] });
});

// ================================================================== ships
def('mess', { indoor: true, env: 'ship' }, W => {
  W.room(14, 18, 3.4, { wall: 'paint', wc: 0xb0b0a0, floor: 'tread', trim: 'iron', tc: 0x606860, ribs: 4.5, strip: 0xfff0e0, line: 0xffa040 });
  for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { W.prop('table', s * 3.8, -4 + i * 4, { r: Math.PI / 2 }); W.prop('stool', s * 2.9, -4.5 + i * 4); W.prop('stool', s * 4.7, -3.5 + i * 4); }
  W.prop('counter', 0, 8, { r: Math.PI }); W.prop('vending', -4, 8.5, { r: Math.PI }); W.prop('vending', 4, 8.5, { r: Math.PI }); W.prop('door', 0, -8.9);
  marks(W, { start: [0, -7], coffee: [-4, 7.3], table: [-2.2, 0, -1.57], table2: [2.2, 4, 1.57], counter: [0, 7], door: [0, -7.8] });
});
def('bay', { indoor: true, env: 'ship' }, W => {
  W.room(12, 26, 4, { wall: 'paint', wc: 0x98a080, floor: 'tread', uv: 2, trim: 'iron', tc: 0x505848, ribs: 4, strip: 0xc8e0ff, line: 0x40c0ff });
  for (let i = 0; i < 6; i++) for (const s of [-1, 1]) W.prop('couch', s * 4.6, -9 + i * 3.6, { r: -s * Math.PI / 2 });
  W.prop('console', 0, 12.4, { r: Math.PI }); W.prop('door', 0, -12.9);
  marks(W, { start: [0, -11], shell: [-3, -1.8, -1.57], shell2: [3, 5.4, 1.57], shell3: [-3, 9, -1.57], panel: [0, 11], door: [0, -11.8] });
});
def('corridor', { indoor: true, env: 'alert' }, W => {
  W.room(8, 60, 3.6, { wall: 'paint', wc: 0x909090, floor: 'tread', trim: 'iron', tc: 0x606060, ribs: 6, strip: 0xff5030, line: 0xff3020, li: 14 });
  for (const [x, z] of [[-3, -15], [3, -2], [-3, 12], [3, 20]]) { W.prop('crate2', x, z, { r: z }); W.emit('sparks', x * 1.2, 2.8, z + 3); W.emit('steam', x, 0.2, z - 2, { s: 0.4, rate: 2, a: 0.25, c: 0x806860 }); }
  for (let i = 0; i < 4; i++) W.prop('door', i % 2 ? 3.9 : -3.9, -22 + i * 13, { r: i % 2 ? -1.57 : 1.57 });
  W.prop('door', 0, 29.9, { r: Math.PI }); W.shape('sign', '', 0, 3, 29.8, { r: Math.PI, text: 'SURGERY A', w: 3, h: 0.5, fg: '#80ff90' });
  W.prop('console', 3.4, 6, { r: -1.57 });
  marks(W, { start: [0, -27], mid: [0, 0], panel: [2.2, 6], end: [0, 27.5], d1: [-2.8, -22], d2: [2.8, -9] });
});
def('wreck', { indoor: true, env: 'alert' }, W => {
  W.room(24, 30, 7, { wall: 'burnt', wc: 0xffffff, floor: 'tread', fc: 0x808080, trim: 'iron', tc: 0x404040, ribs: 6, strip: 0xff6030, li: 30 });
  W.box('iron', 0, 1, 14.9, 10, 5, 0.2, { col: false, c: 0x909090 });
  for (let i = 0; i < 14; i++) { const x = W.rand.range(-10, 10), z = W.rand.range(-10, 13); W.box('iron', x, 0, z, W.rand.range(0.5, 2.5), W.rand.range(0.2, 0.8), W.rand.range(0.5, 2), { r: i, c: 0x505050, col: false }); }
  row(5, i => W.prop('couch', -10, -10 + i * 5, { r: 1.57 + (i % 2) * 0.4, tint: 0x504840 }));
  W.emit('sparks', 4, 5, 14); W.emit('sparks', -6, 4, 10); W.emit('smoke', 6, 0, 8, { s: 0.4, rate: 2 }); W.emit('fire', 8, 0, 10, { s: 0.8 }); W.light(8, 2, 10, 0xff6020, 60, 20);
  W.prop('door', 0, -14.9);
  marks(W, { start: [0, -12], a: [-6, -4], b: [5, 2], c: [-4, 9], d: [2, 13], e: [8, -6] });
});
def('sickbay', { indoor: true, env: 'clinic' }, W => {
  W.room(14, 18, 3.4, { wall: 'plaster', wc: 0xd0dcd8, floor: 'tiles', uv: 1.5, trim: 'iron', strip: 0xf0ffff, line: 0x40ffa0 });
  for (let i = 0; i < 4; i++) for (const s of [-1, 1]) W.prop('medbed', s * 5.5, -6 + i * 4, { r: s * Math.PI / 2 });
  W.prop('shelf', -3, 8.7, { r: Math.PI }); W.prop('console', 3, 8.4, { r: Math.PI }); W.prop('door', 0, -8.9);
  marks(W, { start: [0, -7], bed: [-3.8, 2, -1.57], bedAt: [-5.5, 2, 1.57], bed2: [5.5, -2, -1.57], shelf: [-3, 7.6], panel: [3, 7.2], door: [0, -7.8] });
});
def('bridge', { indoor: true, env: 'ship' }, W => {
  W.room(18, 18, 5, { wall: 'paint', wc: 0x8090a0, floor: 'tread', trim: 'iron', tc: 0x404850, ribs: 4.5, strip: 0x90c0ff, line: 0x40a0ff });
  W.prop('holo', 0, 2, { s: 1.4 }); W.shape('holo', '', 0, 2.6, 2, { rad: 0.8 });
  for (let i = -2; i <= 2; i++) W.prop('console', i * 3, 8 - Math.abs(i) * 0.8, { r: Math.PI - i * 0.25 });
  W.prop('screenwall', 0, 8.8, { y: 1.8, r: Math.PI, s: 1.1 });
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) W.prop('server', s * 8.4, -5 + i * 1.2, { r: -s * 1.57 });
  W.prop('door', 0, -8.9);
  marks(W, { start: [0, -7], holo: [0, -0.8], cmd: [0, 5, Math.PI], c1: [-3, 5.8], c2: [3, 5.8], door: [0, -7.8] });
});

// ================================================================== Earth, 2024
const towers = (W, n, r0, r1, h0, h1, o = {}) => { for (let i = 0; i < n; i++) { const a = W.rand() * 6.28, r = W.rand.range(r0, r1), w = W.rand.range(20, 50); W.bldg(Math.cos(a) * r, Math.sin(a) * r, w, w * W.rand.range(0.7, 1.3), W.rand.range(h0, h1), { col: false, r: W.rand() * 0.3, c: o.c ?? W.rand.pick([0x8a8478, 0x9a9080, 0x707478, 0xa09888]), fl: 4, y: o.y || 0, abs: true, style: o.style }); } };
def('port', { env: 'city', bounds: [-40, -50, 40, 50], terrain: { none: true }, ground: { a: { m: 'concrete', s: 6 }, b: { m: 'asphalt', s: 6 }, c: 'concrete', d: { m: 'paving', s: 4 }, ext: 900 }, city: { lit: 0.15, litK: 1 } }, W => {
  W.zone('paint', 0, 0, 0, { box: [-8, -50, 8, 50] });
  W.prop('scout', -22, -35, { r: 0.6 }); W.prop('scout', 24, -38, { r: -0.6 });
  for (let z = -20; z < 30; z += 3.2) for (const s of [-1, 1]) W.prop('barrier', s * 9, z, { r: 1.57 });
  W.box('carpet', 0, 0, 5, 4, 0.03, 50, { col: false, c: 0xc03030 });
  W.box('concrete', 0, 0, 34, 14, 0.8, 6, { col: false }); W.deck(-7, 31, 7, 37, 0.8); W.prop('podium', 0, 32, { y: 0.8, r: Math.PI });
  W.shape('sign', '', 0, 13.5, 44.9, { r: Math.PI, text: 'WELCOME HOME, HEROES', w: 24, h: 3, fg: '#ffd070', bg: '#402010', tag: 'welcome' });
  W.shape('sign', '', 0, 13.5, 44.9, { r: Math.PI, text: 'TRANS-WORLD AIRWAYS', w: 24, h: 3, fg: '#e0ecff', bg: '#183050', tag: 'airways', hide: true });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) { const z = -18 + i * 11; W.cyl('plain', s * 20, 0, z, 0.1, 10, { c: 0xb0b0b0, metal: 0.7, rough: 0.3, seg: 8 }); W.box('carpet', s * 20, 7.8, z + 1.4, 0.05, 1.8, 2.8, { col: false, c: i % 2 ? 0x284890 : 0x903028, k2: 2.5 }); }
    for (let i = 0; i < 4; i++) W.box('concrete', s * (24 + i * 1.2), 0, 5, 1.2, 0.5 + i * 0.5, 30, { c: 0x8a8680 }); // bleachers
    W.prop('streetlamp', s * 11, -24, { r: -s * 1.57 }); W.prop('streetlamp', s * 11, 30, { r: -s * 1.57 });
    W.box('plain', s * 30, 0, -5, 0.4, 0.02, 80, { col: false, c: 0xc0a040 });
  }
  W.box('plain', 0, 0.8, 36.8, 14, 5, 0.3, { col: false, c: 0x203050 }); W.box('plain', 0, 6.2, 34, 15, 0.4, 7, { col: false, c: 0x303438 });
  for (const s of [-1, 1]) { W.box('plain', s * 7, 0.8, 31, 0.3, 5.4, 0.3, { col: false, c: 0x303438 }); W.box('plain', s * 6, 0.8, 32, 0.8, 1.6, 0.7, { col: false, c: 0x151515 }); }
  for (let x = -270; x <= 270; x += 60) W.cyl('concrete', x, 0, 80, 1.2, 14, { col: false, seg: 10 });
  W.prop('truck', -32, 36, { r: 0.4 }); W.prop('truck', -28, 40, { r: 0.5 });
  W.bldg(0, 60, 80, 30, 20, { style: 0.8 }); W.bldg(-60, 10, 30, 80, 14); W.bldg(60, 10, 30, 80, 14);
  W.box('concrete', 0, 14, 80, 600, 1.5, 3, { col: false }); W.prop('monorail', 40, 80, { y: 15.5, s: 2, r: 1.57 });
  towers(W, 50, 180, 600, 120, 450);
  // terminal frontage, a control tower and traffic overhead
  W.box('slab', 0, 20, 58, 96, 1.6, 40, { col: false, c: 0xc8c4bc }); W.box('slab', 0, 0, 44.6, 82, 1, 1, { col: false });
  for (let x = -40; x <= 40; x += 8) if (Math.abs(x) > 12) W.box('slab', x, 0, 43, 1.2, 20, 4, { col: false, c: 0xb8b4ac });
  W.glow(0xffe0b0, 0, 19.6, 40, 90, 0.3, 0.6, { k2: 2 });
  W.cyl('concrete', -110, 0, 130, 7, 70, { col: false, top: 5, seg: 16 }); W.cyl('plain', -110, 70, 130, 8, 8, { col: false, top: 14, seg: 16, c: 0x203040, metal: 0.7, rough: 0.15 });
  W.cyl('slab', -110, 78, 130, 15, 2, { col: false, seg: 16 }); W.cyl('plain', -110, 80, 130, 0.6, 22, { col: false, seg: 6, c: 0x808080 }); W.shape('ball', 'glow', -110, 102, 130, { rad: 1.2, c: 0xff3020, k2: 5 });
  W.prop('airship', 160, 420, { y: 150, s: 4, r: 1.2, col: 0 });
  for (const [x, y, z, r] of [[-150, 90, 300, 0.6], [90, 70, 220, -1.2], [-60, 130, 380, 2], [240, 110, 150, -0.4]]) W.prop('flyer', x, z, { y, s: 2, r, col: 0 });
  for (const s of [-1, 1]) for (let z = -40; z <= 40; z += 20) W.prop('planter', s * 38, z, { s: 2, col: 0 });
  marks(W, { start: [0, -40], stage: [0, 29], podium: [0, 34, Math.PI], mother: [-5, 40, 2.5], exit: [30, 40], cab: [34, 44] });
  W.prop('cab', 35, 45, { r: 1.57 });
});
def('mall', { indoor: true, env: 'barracks' }, W => {
  W.room(24, 50, 8, { wall: 'concrete', wc: 0xc0b0a0, floor: 'terrazzo', frough: 0.5, trim: 'marble', strip: 0xffe8c0, li: 40 });
  const shops = [['RATIONS', '#ffd080'], ['ARMS & ARMOUR', '#ff8060'], ['EMPLOYMENT BOARD', '#80c0ff'], ['FAX & PHONE', '#80ff90']];
  shops.forEach(([t, fg], i) => {
    const s = i % 2 ? 1 : -1, z = -14 + (i >> 1) * 18 + (i % 2) * 6;
    W.box('brick', s * 11.5, 0, z, 1, 5, 10, { col: false }); W.shape('pane', '', s * 10.97, 2.2, z, { r: -s * 1.57, w: 7, h: 2.8, kind: 'shop', c: 0xffd8a0, k2: 0.8 });
    W.prop('counter', s * 9, z, { r: -s * 1.57, s: 1.3 }); W.shape('sign', '', s * 10.9, 4.4, z, { r: -s * 1.57, text: t, w: 7, h: 1, fg });
    W.at('shop' + i, s * 7.5, z, s * 1.57); W.at('keep' + i, s * 10.2, z, -s * 1.57);
  });
  for (let i = 0; i < 4; i++) { W.prop('planter', 0, -16 + i * 10); W.prop('pillar', -6, -20 + i * 13, { s: 2 }); W.prop('pillar', 6, -20 + i * 13, { s: 2 }); }
  W.prop('kiosk', 0, 20, { r: Math.PI }); W.prop('bench', 3, -6, { r: 1.57 }); W.prop('bench', -3, 4, { r: -1.57 });
  W.prop('door', -3, 24.9, { r: Math.PI }); W.prop('door', 3, 24.9, { r: Math.PI }); W.prop('door', 0, -24.9);
  marks(W, { start: [0, -22], lift: [3, 23], kiosk: [0, 17.5], mid: [3, 0] });
});
def('flat', { indoor: true, env: 'flat' }, W => {
  W.room(10, 12, 3, { wall: 'plaster', wc: 0xc8b8a0, floor: 'carpet', fc: 0xc0a080, trim: 'floor', strip: 0xffd8a0, li: 10 });
  W.prop('sofa', -4.2, 0, { r: 1.57 }); W.prop('rtable', -2.4, 0, { s: 0.8 }); W.prop('books', -4.7, 4, { r: 1.57 }); W.prop('floorlamp', -4.4, -2); W.light(-4.2, 1.7, -2, 0xffc080, 8, 8);
  W.prop('counter', 2, 5.5, { r: Math.PI }); W.prop('shelf', 4.7, 3, { r: -1.57 }); W.prop('bed', 3.8, -3.5, { r: -1.57 });
  W.prop('phone', 4.6, 0, { r: -1.57 }); W.prop('table', 1, 2.5, { s: 0.8 }); W.prop('chair', 1, 1.7);
  W.prop('door', 0, -5.9);
  marks(W, { start: [0, -4.5], sofa: [-3.4, 0.8, 1.57], table: [1, 1.2], phone: [3.8, 0, 1.57], bed: [2.2, -3.5, 1.57], kitchen: [2, 4.6], door: [0, -5] });
});
def('range', { indoor: true, env: 'ship' }, W => {
  W.room(14, 40, 4, { wall: 'concrete', floor: 'concrete', trim: 'iron', tc: 0x505050, ribs: 8, strip: 0xffffff, li: 25 });
  for (let i = -2; i <= 2; i++) W.box('planks', i * 2.8, 0, -12, 0.1, 2.2, 2);
  W.box('hessian', 0, 0, 19.5, 14, 4, 1, { col: false });
  marks(W, { start: [0, -15], t1: [-4, 0, Math.PI], t2: [0, 8, Math.PI], t3: [4, 14, Math.PI], t4: [-3, 16, Math.PI], t5: [3, 4, Math.PI] });
});
def('slum', { env: 'slum', bounds: [-30, -60, 30, 60], terrain: { none: true }, ground: { a: { m: 'asphalt', s: 6 }, b: { m: 'concrete', s: 5, c: 0x908880 }, c: 'concrete', d: { m: 'cobble', s: 4 }, ext: 600 }, city: { m: 'brick', lit: 0.25, litK: 1.8 } }, W => {
  W.zone('paint', 0, 0, 0, { box: [-14, -70, -8, 70] }); W.zone('paint', 0, 0, 0, { box: [8, -70, 14, 70] });
  for (let z = -70; z < 70; z += 16) for (const s of [-1, 1]) {
    if (s === 1 && z === 26) continue;
    W.bldg(s * 24, z, 16, 15, W.rand.range(8, 22), { c: W.rand.pick([0xa08070, 0x807870, 0x907060]), style: 0.1 });
    W.box('concrete', s * 14.5, 0, z, 0.5, 2.6, 12, { c: 0x908880 });
  }
  W.bldg(24, 26, 16, 15, 9, { c: 0x806050, style: 0.5 }); W.shape('sign', '', 15.9, 4.5, 26, { r: -1.57, text: "TOM & JERRY'S", w: 8, h: 1.6, fg: '#ff5040', k2: 3 }); W.light(13, 4, 26, 0xff4030, 60, 20);
  W.prop('door', 15.9, 26, { r: -1.57 });
  for (let z = -50; z < 60; z += 25) { W.prop('streetlamp', -9, z, { r: 1.57 }); W.light(-7, 6, z, 0xffb060, 80, 30); }
  for (const [m, x, z, r] of [['car', 6, -30, 0.1], ['car2', -6, 5, 3], ['car', 6, 45, 0.3], ['dumpster', 12.5, -10, 1.57], ['dumpster', -12.5, 30, -1.57], ['barrel', 11, -40], ['barrel', -11, -20]]) W.prop(m, x, z, { r });
  W.emit('fire', 11, 0.9, -40, { s: 0.5 }); W.light(11, 2, -40, 0xff7020, 30, 14);
  W.prop('cab', -3, -52, { r: 0.2 });
  for (let i = 0; i < 30; i++) W.box('plain', (i % 2 ? 1 : -1) * W.rand.range(9, 13.5), 0, W.rand.range(-60, 60), W.rand.range(0.3, 0.8), W.rand.range(0.2, 0.5), W.rand.range(0.3, 0.8), { r: i, col: false, c: 0x2a2a28, rough: 0.5 });
  towers(W, 30, 200, 500, 100, 350);
  marks(W, { start: [0, -50], bar: [14, 26, 1.57], mid: [0, 0], alley: [-12, 14], end: [0, 52] });
});
def('tavern', { indoor: true, env: 'bar' }, W => {
  W.room(16, 18, 3.6, { wall: 'brick', wc: 0x907060, floor: 'planks', trim: 'floor', tc: 0x806050, li: 8, strip: undefined });
  W.prop('bar', -3, 6.5, { r: Math.PI, s: 1.3 }); W.prop('bottles', -3, 8.7, { r: Math.PI, s: 1.2 });
  for (let i = 0; i < 4; i++) W.prop('stool', -5 + i * 1.4, 5.3);
  for (const [x, z] of [[4, 3], [5, -3], [-4, -3], [-5, 1.5], [1, -5]]) { W.prop('rtable', x, z); W.prop('chair', x + 0.9, z, { r: -1.57 }); W.prop('chair', x - 0.9, z, { r: 1.57 }); W.light(x, 2.4, z, 0xffa050, 10, 9); }
  W.glow(0xff3060, 7.95, 2.2, 0, 0.05, 0.1, 8, { k2: 5 }); W.glow(0x30c0ff, -7.95, 2.2, 0, 0.05, 0.1, 8, { k2: 5 });
  W.prop('door', 0, -8.9);
  marks(W, { start: [0, -7.5], bar: [-3, 4.8], keeper: [-3, 7.7, Math.PI], t1: [4, 1.8], t2: [-4, -1.8], t3: [5, -4.2], t4: [-5, 2.7], door: [0, -8] });
});
def('london', { env: 'london', bounds: [-30, -50, 30, 50], terrain: { none: true }, ground: { a: { m: 'cobble', s: 4 }, b: { m: 'asphalt', s: 6 }, c: 'concrete', d: { m: 'paving', s: 4 }, ext: 500 }, city: { m: 'ashlar', lit: 0.25, litK: 1.6 } }, W => {
  W.zone('paint', 0, 0, 0, { box: [-12, -60, -8, 60] }); W.zone('paint', 0, 0, 0, { box: [8, -60, 12, 60] });
  for (let z = -60; z < 60; z += 20) for (const s of [-1, 1]) { if (s === -1 && z === 20) continue; W.bldg(s * 22, z, 18, 19, W.rand.range(14, 24), { c: W.rand.pick([0xc0b090, 0xa09080, 0xb0a8a0]), style: 0.1, fl: 4 }); }
  W.bldg(-40, 20, 10, 30, 20, { style: 0.1, fl: 4, c: 0xa09080 }); W.bldg(-22, 6, 18, 8, 16, { style: 0.1, fl: 4, c: 0xb0a8a0 }); W.bldg(-22, 34, 18, 8, 16, { style: 0.1, fl: 4, c: 0xc0b090 });
  W.shape('sign', '', 12.9, 5, -20, { r: -1.57, text: 'CAFÉ ROYAL', w: 8, h: 1.5, fg: '#ffd890', k2: 3 }); W.light(10, 4, -20, 0xffc080, 60, 22);
  W.shape('sign', '', -12.9, 5, -40, { r: 1.57, text: 'HILTON', w: 6, h: 1.5, fg: '#a0d0ff', k2: 3 });
  for (let z = -45; z < 50; z += 22) for (const s of [-1, 1]) { W.prop('streetlamp', s * 8.5, z + s * 5, { r: -s * 1.57 }); W.light(s * 6.5, 6, z + s * 5, 0xffc890, 90, 30); }
  W.prop('trike', 6, -28); W.prop('trike', 6, -32, { r: 0.2 }); W.prop('trike', -6, 0, { r: 3 }); W.prop('dumpster', -26, 14);
  W.bldg(0, 90, 60, 30, 40, { col: false, c: 0xc0b090, style: 0.1, fl: 6 }); W.cyl('ashlar', 0, 40, 90, 12, 10, { col: false, uv: 6 }); W.shape('ball', 'plain', 0, 50, 90, { rad: 12, half: true, c: 0x5a6468, rough: 0.6, metal: 0.3 });
  towers(W, 25, 150, 400, 40, 150);
  marks(W, { start: [0, -42], cafe: [11, -20, 1.57], alley: [-20, 20, -1.57], mouth: [-10, 20], end: [0, 42] });
});
const PRAIRIE = { a: { m: 'grass', s: 5 }, b: { m: 'meadow', s: 6 }, c: { m: 'rock', s: 8 }, d: { m: 'dirt', s: 5 }, turf: [0xa0c060, 1.1] };
const farm = (W, night) => {
  W.flat(0, 0, 40, 0, 25); W.path([[0, -120], [5, -60], [0, -20], [0, 0]], 4);
  W.prop('farmhouse', 0, 8, { r: Math.PI }); W.prop('tower', 14, -6); W.prop('greenhouse', -22, 6, { r: 0.2 });
  W.prop('dome', 26, 14, { r: -1 }); W.prop('sodhouse', -30, -22, { r: 1.2 }); W.prop('dome', 34, -30, { r: -2 }); W.prop('well', -8, -6);
  for (let i = 0; i < 12; i++) for (let j = 0; j < 10; j++) W.prop('crop', -40 + i * 1.6, 22 + j * 1.8, { s: 1.6, r: i + j, deco: true });
  W.zone('paint', 0, 0, 0, { box: [-42, 20, -20, 42] }); W.zone('paint', 0, 0, 0, { box: [10, 25, 40, 50] });
  for (let i = 0; i < 10; i++) if (i !== 4 && i !== 5) W.prop('fence', -16 + i * 3.2, -20);
  row(6, i => W.prop('hay', 20 + (i % 3) * 2, 30 + (i >> 1) * 2.5, { r: i }));
  W.prop('plow', 25, 40, { r: 0.5 }); W.prop('bike', 5, 0, { r: 1 }); W.prop('bike', 6, 0.5, { r: 1.2 });
  W.prop('grave', -3, 20, { tag: 'graves', hide: true }); W.prop('grave', 0, 20, { tag: 'graves', hide: true });
  W.clear(0, 5, 30).clear(-30, 30, 16).clear(25, 38, 20).clear(-30, -22, 8).clear(34, -30, 8);
  W.scatter(['tree'], 18, [-70, -100, 70, 80], { s: [0.9, 1.4], gap: 6 }); W.scatter(['bush'], 40, [-70, -100, 70, 80]);
  outer(W, ['far'], 120, { s: [0.8, 1.5] });
  for (const [x, z] of [[-120, -150], [130, -120], [150, 60], [-140, 100]]) { W.prop('farmhouse', x, z, { r: x, col: 0 }); W.prop('dome', x + 15, z + 5, { col: 0 }); if (night) { W.emit('fire', x, 4, z, { s: 6, rate: 10, far: 400 }); W.emit('smoke', x, 10, z, { s: 4, rate: 3, far: 400 }); } }
  marks(W, { start: [0, -90], gate: [0, -20], door: [0, 0], tower: [12, -8], house: [-16, 6], field: [25, 38], crops: [-30, 30], well: [-8, -8], graves: [-1.5, 17], road: [5, -60], east: [60, 0], west: [-60, -40], north: [0, 70] });
};
def('freehold', { env: 'prairie', bounds: [-70, -100, 70, 80], terrain: { amp: 4, freq: 0.01, rim: 30, rimAt: 300 }, ground: PRAIRIE, grass: { cards: ['grass', 'grass2', 'dry'], d: 0.9, h: 0.7 } }, W => farm(W, false));
def('raid', { env: 'raid', bounds: [-70, -100, 70, 80], terrain: { amp: 4, freq: 0.01, rim: 30, rimAt: 300 }, ground: PRAIRIE, grass: { cards: ['grass', 'grass2', 'dry'], d: 0.6, h: 0.7 } }, W => {
  farm(W, true);
  W.emit('fire', -30, 3, -22, { s: 3, rate: 12 }); W.light(-28, 5, -18, 0xff6020, 300, 50); W.emit('fire', 34, 3, -30, { s: 3, rate: 12 }); W.light(32, 5, -26, 0xff6020, 300, 50);
  W.light(0, 4, 0, 0xffc080, 40, 20);
});
def('park', { env: 'autumn', bounds: [-60, -60, 60, 60], terrain: { amp: 1.5, freq: 0.02, fn: (x, z) => -4 * (1 - smooth((Math.hypot(x - 30, z - 20) - 15) / 12)) }, water: -1, sea: { c: 0x14282c, c2: 0x24403a, r: 0.12, amp: 0.12 },
  ground: { a: { m: 'grass', s: 5, c: 0xb8d080 }, b: { m: 'leaves', s: 4 }, bt: 0.6, c: { m: 'rock', s: 6 }, d: { m: 'paving', s: 4 }, ext: 900, turf: [0xb0c070, 1] }, grass: { d: 1.3, h: 0.5, c: 0xc8c890, th: 0.1 }, foliage: { c: 0xd07030, hue: 0.8 }, city: { m: 'rock', lit: 0.06 } }, W => {
  W.path([[0, -60], [-5, -20], [-10, 20], [0, 60]], 4);
  // the fullerdome: shops and schools under a geodesic shell
  W.flat(-35, 30, 17, 0, 6); W.clear(-35, 30, 19, true);
  W.shape('dome', '', -35, 0, 30, { rad: 16, c: 0xc8d4e0, k2: 1.2, a: 0.9, geo: true }); W.post(-35, 30, 15, 16);
  W.cyl('concrete', -35, -1, 30, 16.4, 1.8, { col: false, seg: 48 });
  W.bldg(-37, 31, 12, 12, 9, { round: true, col: false, c: 0xc8c0b0, style: 0.5 }); W.bldg(-28, 26, 6, 6, 5, { col: false, c: 0xb0a090, style: 0.8, r: 0.5 }); W.bldg(-33, 39, 7, 5, 4, { col: false, c: 0xa8b0b8, style: 0.5 });
  for (const [x, z] of [[-27, 35], [-44, 24], [-36, 20]]) W.prop('bush', x, z, { s: 2.2, y: 0.8, col: 0 });
  for (let i = 0; i < 5; i++) W.prop('bench', 2 - i * 2.5, -40 + i * 14, { r: -1.57 });
  for (let i = 0; i < 10; i++) for (let j = 0; j < 8; j++) W.prop('crop', 15 + i * 1.8, -50 + j * 1.8, { s: 1.5, deco: true });
  W.zone('paint', 0, 0, 0, { box: [13, -52, 34, -35] });
  W.scatter(['tree'], 40, [-60, -60, 60, 60], { s: [0.9, 1.5], gap: 4, ok: (x, z) => !(x > 10 && x < 36 && z < -32) });
  W.crag(10, 260, 65, 300);
  for (let i = 0; i < 16; i++) { const a = i * 0.3927 + 0.5, r = 280 + (i * 97) % 260; if (Math.abs(Math.sin(a)) < 0.3 && Math.cos(a) > 0) continue; W.crag(Math.sin(a) * r, Math.cos(a) * r, 45 + (i * 13) % 30, 180 + (i * 71) % 200, { trees: 2, ts: 1.3 }); }
  outer(W, ['far', 'tree'], 120, { s: [1, 1.8], e: 120 });
  marks(W, { start: [0, -52], bench: [-5, -12], lake: [5, 15], dome: [-17, 28], end: [0, 52] });
});
def('office', { indoor: true, env: 'clinic' }, W => {
  W.room(12, 14, 3.4, { wall: 'plaster', wc: 0xb8c0c8, floor: 'terrazzo', trim: 'iron', tc: 0x808890, strip: 0xf0f4ff });
  W.prop('desk', 0, 3, { r: Math.PI, s: 1.3 }); W.prop('chair', 0, 4, { r: Math.PI }); W.prop('chair', -0.6, 1.8); W.prop('chair', 0.6, 1.8);
  W.prop('server', -5.3, 5, { r: 1.57 }); W.prop('server', -5.3, 4, { r: 1.57 }); W.prop('books', 5.7, 2, { r: -1.57 }); W.prop('planter', 5, 6);
  W.prop('screenwall', 0, 6.8, { r: Math.PI, y: 0.3 }); W.prop('door', 0, -6.9);
  marks(W, { start: [0, -5], desk: [0, 1.2], boss: [0, 4.6, Math.PI], side: [3, 0, -1.57], door: [0, -6] });
});

// ================================================================== Tet-2
def('tet', { env: 'tet', g: 0.6, bounds: [-80, -110, 80, 110], terrain: { amp: 4, freq: 0.02, ridge: 3, rim: 70, rimAt: 140 },
  ground: { a: { m: 'basalt', s: 7, k: 3 }, b: { m: 'burnt', s: 6, k: 1.6 }, c: { m: 'rock', s: 10, c: 0x908888, k: 1.4 }, d: { m: 'burnt', s: 5, c: 0x806050, g: 1 }, web: 0.8, webC: 0xff5010, webK: 2.5, glow: 0xff4a10, glowK: 4 }, rockTint: 0x807878 }, W => {
  W.flat(0, -95, 14, 1).flat(0, -40, 20, 1).flat(0, 20, 22, 1).flat(0, 80, 28, 1, 16);
  W.zone('hurt', -30, -10, 9, { dps: 15, why: 'Molten rock', paint: true }); W.zone('hurt', 32, 50, 10, { dps: 15, why: 'Molten rock', paint: true }); W.zone('hurt', 35, -60, 8, { dps: 15, why: 'Molten rock', paint: true });
  W.prop('frame', -8, -104, { y: 1.5, r: 0.3, col: 0 }); W.prop('frame', 25, -100, { y: 1.2, r: -0.4, rz: 0.2, col: 0 });
  for (const [x, z] of [[-8, -50], [10, -35], [-12, 10], [12, 25], [0, 45]]) W.prop('cliff1', x, z, { s: 2.2, r: x, y: -0.5 });
  ring(5, 22, (x, z, a) => W.prop('egg', x, z, { r: a, tint: 0x807870 }), 0, 85, 0.6);
  W.prop('tcarrier', -40, 85, { r: 1 });
  W.clear(0, -95, 16).clear(0, -40, 20).clear(0, 20, 22).clear(0, 80, 32);
  W.scatter(ROCKS, 80, [-80, -110, 80, 110], { s: [0.6, 3], y: -0.3 }); W.scatter(['cliff1'], 16, [-80, -110, 80, 110], { s: [3, 7], y: -1 });
  outer(W, ['cliff1'], 30, { s: [12, 30], y: -4 });
  marks(W, { start: [0, -98], f1: [0, -40], f2: [0, 20], f3: [0, 75], l: [-50, 0], r: [50, 0], l2: [-45, 60], r2: [50, 70] });
});

// ================================================================== Heaven
def('ward', { indoor: true, env: 'clinic' }, W => {
  W.room(20, 24, 5, { wall: 'plaster', wc: 0xe8ece8, floor: 'marble', frough: 0.5, trim: 'marble', strip: 0xf4fff8, line: 0x60ffc0, li: 25 });
  for (let i = 0; i < 4; i++) { W.prop('gtank', -7.5, -8 + i * 5.5); W.prop('medbed', 8, -8 + i * 5.5, { r: 1.57 }); }
  W.prop('console', 0, 11.3, { r: Math.PI }); W.prop('planter', -4, 11); W.prop('planter', 4, 11); W.prop('door', 0, -11.9);
  marks(W, { start: [0, -10], tank: [-5, -2.5, -1.57], bed: [6, 3, 1.57], bedAt: [8, 3, -1.57], panel: [0, 10], door: [0, -10.8] });
});
def('threshold', { env: 'heaven', bounds: [-70, -70, 70, 70], terrain: { amp: 3, freq: 0.02, rim: 80, rimAt: 200, rimMask: (x, z) => z > 50, fn: (x, z) => -clamp((z - 40) * 0.2, 0, 10) }, water: -1,
  sea: { c: 0x0a4a5a, c2: 0x20a0a0, r: 0.06 }, ground: { a: { m: 'meadow', s: 5, c: 0xa0d090 }, b: { m: 'forest', s: 5 }, c: { m: 'moss', s: 8 }, d: { m: 'sand', s: 6 }, fn: (x, y, z, o) => { o[2] = Math.max(o[2], smooth((z - 22) / 10)); } },
  grass: { d: 0.8, h: 0.6, c: 0xa0e090, ok: (x, y, z, k) => z < 27 - k * 6 }, foliage: { c: 0xb0e0a0 }, city: { m: 'plaster', lit: 0.1 } }, W => {
  W.flat(0, -20, 25, 0.5, 15);
  W.cyl('marble', 0, -0.5, -20, 16, 1.1, { col: false, abs: true, seg: 48 }); W.deck(-11, -31, 11, -9, 0.6);
  for (let i = 0; i < 5; i++) { const a = 2.2 + i * 0.45, x = Math.sin(a) * 45, z = -20 + Math.cos(a) * 45; W.cyl('plaster', x, -2, z, 7, 30 + i * 8, { top: 5, c: 0xf0f0e8 }); W.shape('ring', 'glow', x, 20 + i * 5, z, { rad: 6.2, t: 0.3, c: 0x60ffc0 }); }
  for (let i = 0; i < 12; i++) W.cyl('plaster', W.rand.range(-300, 300), -5, W.rand.range(-400, -150), W.rand.range(10, 20), W.rand.range(60, 180), { top: 6, col: false, c: 0xe8ece8 });
  W.shape('dome', '', 0, -20, 0, { rad: 260, c: 0x80c0ff, a: 0.35 });
  ring(8, 13, (x, z) => W.prop('planter', x, z, { y: 0.6, abs: true, s: 1.3 }), 0, -20, 0.4);
  W.prop('flyer', 30, -20, { r: -0.8 });
  W.clear(0, -20, 22).clear(30, -20, 10);
  W.scatter(['palm'], 40, [-70, -70, 70, 30], { s: [0.8, 1.4] }); W.scatter(['tree'], 25, [-70, -70, 70, 0], { s: [1.2, 2] }); W.scatter(['bush'], 80, [-70, -70, 70, 20], { s: [1, 2] });
  outer(W, ['far', 'palm'], 140, { s: [1.2, 2.5], ok: (x, z) => z < 30 });
  marks(W, { start: [0, -28], plaza: [0, -20], shore: [0, 36], flyer: [22, -20], west: [-40, 10] });
});
def('sea', { env: 'sea', bounds: [-60, -60, 60, 60], terrain: { amp: 4, freq: 0.03, base: -3, rim: 20, rimAt: 60 }, ground: { a: { m: 'sand', s: 6, c: 0xa0b0b0, k: 0.8 }, b: { m: 'rock', s: 6 }, c: { m: 'moss', s: 8 }, d: 'sand', caustic: true, bt: 0.58 }, grass: { cards: ['reeds', 'grass2'], d: 0.16, h: 3.2, c: 0x90a860, hue: 0.6, th: 0.55, sway: 3, fade: 50 }, rockTint: 0x809890 }, W => {
  W.scatter(ROCKS, 60, [-60, -60, 60, 60], { s: [1, 4], y: -0.5, col: 0 }); W.scatter(['cliff1'], 12, [-60, -60, 60, 60], { s: [4, 8], y: -1, col: 0 });
  W.scatter(['bramble'], 50, [-60, -60, 60, 60], { s: [0.8, 1.8], tint: 0xff9070 });
    marks(W, { start: [0, -30], mid: [0, 10] });
});
def('pinnacle', { env: 'desert', bounds: [-30, -30, 30, 30], terrain: { amp: 6, freq: 0.01, base: -60, rim: 120, rimAt: 400, fn: (x, z) => 60 * (1 - smooth((Math.hypot(x, z) - 22) / 14)) },
  ground: { a: { m: 'dune', s: 8, c: 0xe0b090, b: 0.6 }, b: { m: 'sand', s: 6, c: 0xd0a080 }, c: { m: 'cliff', s: 14 }, d: { m: 'dirt', s: 5 }, ext: 1400 }, rockTint: 0xc09070 }, W => {
  W.flat(0, 0, 18, 0, 6);
  W.prop('tent', -8, -6, { r: 0.8 }); W.prop('flyer', 10, -10, { r: 2.5 });
  W.emit('fire', -2, 0, -2, { s: 0.5 }); W.light(-2, 1.5, -2, 0xff8030, 25, 14);
  for (let i = 0; i < 12; i++) { const a = i * 0.52 + 0.2, r = 180 + (i * 97) % 400, s = 30 + (i * 13) % 30; W.prop(i % 2 ? 'rock2' : 'cliff1', Math.cos(a) * r, Math.sin(a) * r, { y: -72, abs: true, s: s * 1.2, sy: 1.3, r: i, col: 0 }); }
  W.scatter(ROCKS, 14, [-18, -18, 18, 18], { s: [0.4, 1.2], ok: (x, z) => Math.hypot(x, z) > 12 && Math.hypot(x, z) < 19 });
  W.prop('cruiser', -40, 400, { y: 115, abs: true, s: 1.0, r: -1.15, rx: -0.45, tag: 'leaving', hide: true, col: 0 });
  marks(W, { start: [0, -8], edge: [0, 16], fire: [-2, -4] });
});
def('skye', { env: 'skye', bounds: [-35, -35, 35, 35], terrain: { none: true }, foliage: { c: 0xc0e0a0 } }, W => {
  // an airborne pleasure dome: a glass floor over the sea, terraces and gardens around it
  const GOLD = { col: false, c: 0xc8a050, metal: 0.8, rough: 0.3 };
  W.shape('disc', 'marble', 0, -2, 0, { rad: 56, hole: 10, h: 2, rough: 0.45, uv: 5 });
  W.cyl('glass', 0, -0.06, 0, 10, 0.05, { col: false, c: 0x203038, seg: 48 });
  W.shape('ring', 'plain', 0, 0, 0, { rad: 10, t: 0.18, ...GOLD }); W.shape('ring', 'glow', 0, 0.03, 0, { rad: 10.6, t: 0.05, c: 0xffc060, k2: 2 });
  for (let i = 0; i < 4; i++) W.box('plain', 0, -0.2, 0, 20, 0.12, 0.12, { ...GOLD, r: i * Math.PI / 4 });
  W.shape('ring', 'plain', 0, -0.12, 0, { rad: 5, t: 0.08, ...GOLD });
  W.shape('lathe', 'plain', 0, -2, 0, { pts: [[10, -14], [24, -12], [44, -6], [56, 0]], c: 0xb0b4b8, metal: 0.5, rough: 0.4, seg: 48 });
  W.shape('lathe', 'plain', 0, -2, 0, { pts: [[10, 0], [10, -14]], c: 0x404850, metal: 0.5, seg: 48 });
  for (const r of [16, 26, 36]) W.shape('ring', 'marble', 0, -0.07, 0, { rad: r, t: 0.1, c: 0xa89880 });
  W.cyl('glass', 0, 0, 0, 55, 1.2, { col: false, c: 0xa0d0ff, seg: 64, open: true }); W.shape('ring', 'plain', 0, 1.2, 0, { rad: 55, t: 0.08, ...GOLD });
  W.shape('dome', '', 0, 0, 0, { rad: 62, c: 0xffe0b0, a: 0.35 });
  // a few slender towers around the rim, leaving the sky open ahead and behind
  const spire = (x, y, z, h, r, i) => {
    W.shape('lathe', 'plaster', x, y, z, { pts: [[r * 1.5, 0], [r, h * 0.12], [r * 0.7, h * 0.4], [r * 0.75, h * 0.6], [r * 0.5, h * 0.85], [0, h]], c: 0xf2ebe0, seg: 24, uv: 6 });
    for (let k = 0; k < 3; k++) {
      const t = 0.3 + k * 0.22 + (i % 2) * 0.05, R = r * (2.3 - k * 0.5), Y = y + h * t;
      W.shape('lathe', 'plain', x, Y, z, { pts: [[r * 0.5, -R * 0.35], [R, -0.2], [R, 0.3], [r * 0.5, 0.5]], c: 0xe8e0d4, seg: 32, rough: 0.4 });
      W.cyl('plain', x, Y + 0.4, z, R * 0.82, R * 0.4, { col: false, c: 0x2a3a48, metal: 0.8, rough: 0.12, seg: 32 });
      W.cyl('plain', x, Y + 0.4 + R * 0.4, z, R * 0.95, 0.4, { col: false, c: 0xf2ebe0, top: R * 0.6, seg: 32 });
      W.shape('ring', 'glow', x, Y + 0.05, z, { rad: R, t: 0.12 + r * 0.02, c: 0xffc070, k2: 2.5 });
    }
    W.cyl('plain', x, y + h - 1, z, r * 0.15, h * 0.25, { ...GOLD, top: 0.02, seg: 8 });
  };
  [[0.95, 44, 3.4], [1.75, 30, 3], [2.45, 36, 3], [-0.95, 36, 3], [-1.7, 46, 3.4], [-2.45, 28, 3]].forEach(([a, h, r], i) => spire(Math.sin(a) * 46, 0, Math.cos(a) * 46, h, r, i));
  // gaming tables under canopies
  for (const [x, z] of [[-18, 10], [-22, -4], [18, 12], [22, -6]]) {
    W.prop('casino', x, z, { r: x });
    W.cyl('carpet', x, 0, z, 3.6, 0.03, { col: false, c: 0x9a3040, k2: 2, seg: 32 });
    W.shape('lathe', 'plain', x, 3.6, z, { pts: [[3.8, 0], [3, 0.5], [1.2, 1.1], [0, 1.3]], c: 0xf0e6d8, seg: 24 });
    W.shape('lathe', 'plain', x, 3.6, z, { pts: [[0, 1.2], [1.2, 1.0], [3, 0.42], [3.8, 0]], c: 0xa08868, seg: 24 });
    W.shape('ring', 'glow', x, 3.6, z, { rad: 3.8, t: 0.06, c: 0xffb050, k2: 3 });
    const a = Math.atan2(x, z); for (const o of [-1.3, 0, 1.3]) W.cyl('plain', x + Math.sin(a + o) * 3.6, 0, z + Math.cos(a + o) * 3.6, 0.09, 3.7, { ...GOLD, seg: 8 });
  }
  W.prop('bar', 0, 24, { r: Math.PI, s: 1.4 }); W.prop('bottles', 0, 27, { r: Math.PI, s: 1.4 });
  W.box('marble', 0, 0, 27.6, 8, 4.2, 0.5, { c: 0x403838 }); W.box('plain', 0, 4.2, 25.6, 9, 0.25, 5, { col: false, c: 0xf0e6d8 }); W.glow(0xffc070, 0, 4.15, 23.3, 8.6, 0.06, 0.15, { k2: 3 });
  W.glow(0xffc070, 0, 3.5, 27.3, 7, 0.08, 0.08, { k2: 2.5 });
  for (let i = 0; i < 5; i++) W.prop('stool', -2.6 + i * 1.3, 22.9);
  for (const [x, z] of [[-3, 2], [4, -2], [0, -5]]) { W.prop('rtable', x, z); W.prop('chair', x + 1, z, { r: -1.57 }); W.prop('chair', x - 1, z, { r: 1.57 }); }
  // gardens
  ring(12, 31, (x, z, a, i) => {
    if (Math.abs(x) < 8) return;
    W.cyl('marble', x, 0, z, 2.2, 0.6, { c: 0xd8d0c4, seg: 24 }); W.cyl('soil', x, 0.6, z, 2, 0.03, { col: false, seg: 24 });
    W.prop('palm', x, z, { s: 0.8, v: i, y: 0.6, r: a }); for (let k = 0; k < 3; k++) W.prop('bush', x + Math.sin(k * 2.1 + i) * 1.2, z + Math.cos(k * 2.1 + i) * 1.2, { y: 0.5, s: 0.8, v: k + i, col: 0 });
  }, 0, 0, 0.26);
  for (const [x, z] of [[-12, -18], [12, -18], [-11, 20], [11, 20]]) { W.prop('sofa', x, z, { r: Math.atan2(-x, -z), s: 1.2 }); W.prop('planter', x * 1.2, z, { s: 1.2 }); }
  ring(16, 13, (x, z) => { W.cyl('plain', x, 0, z, 0.08, 0.9, { ...GOLD, seg: 8 }); W.shape('ball', 'glow', x, 1, z, { rad: 0.14, c: 0xffd090, k2: 2.5 }); }, 0, 0, 0.2);
  // sister platforms and the weather below
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + 0.3, r = 220 + (i % 4) * 90, x = Math.cos(a) * r, z = Math.sin(a) * r, y = -50 + (i * 23) % 70, k = 0.8 + (i % 3) * 0.4;
    W.shape('lathe', 'plain', x, y, z, { pts: [[0, -30 * k], [20 * k, -16 * k], [50 * k, -3], [50 * k, 0], [0, 0]], c: 0xc8c4c0, metal: 0.4, rough: 0.4, seg: 24 });
    W.shape('ring', 'glow', x, y - 2, z, { rad: 49 * k, t: 0.6, c: 0xffc070, k2: 2 });
    for (let j = 0; j < 3; j++) spire(x + Math.cos(j * 2.1 + i) * 22 * k, y, z + Math.sin(j * 2.1 + i) * 22 * k, (40 + ((i + j) * 17) % 40) * k, 5 * k, i + j);
    W.shape('dome', '', x, y, z, { rad: 50 * k, c: 0xffe0b0, a: 0.25 });
  }
  for (const [x, y, z, r] of [[90, 10, 120, 2], [-130, -10, 60, 0.5], [60, 30, -160, 1], [-70, 5, -110, 4]]) W.prop('flyer', x, z, { y, r, col: 0, s: 1.5 });
  W.shape('clouds', '', 0, -260, 0, { cover: 0.52, lit: 0xffe8cc, shade: 0x8890a8, sea: 0x0a3a50, k2: 1.5 });
  marks(W, { start: [0, -25], table: [-3, 0.5], c1: [-16, 8], c2: [16, 10], c3: [20, -4], bar: [0, 22] });
});

// ================================================================== 2458
def('courtyard', { env: 'courtyard', bounds: [-22, -22, 22, 22], terrain: { none: true }, ground: { a: { m: 'cobble', s: 4 }, b: { m: 'paving', s: 5 }, c: 'stone', d: { m: 'gravel', s: 4, k: 2.2, c: 0xd0c0a0 }, ext: 200 }, city: { m: 'plaster', lit: 0 } }, W => {
  W.zone('paint', 0, 0, 12);
  const ST = { col: false, c: 0xd8ccb4, uv: 2 };
  for (const [x, z, w, d] of [[0, 32, 76, 12], [0, -32, 76, 12], [32, 0, 12, 52], [-32, 0, 12, 52]]) {
    W.bldg(x, z, w, d, 12, { c: 0xe0c8a0, style: 0.1, fl: 4, base: 4, cap: false });
    W.shape('roof', 'brick', x, 12, z, { ...(w > d ? { w: d + 1.5, h: 5, d: w, r: 1.5708 } : { w: w + 1.5, h: 5, d }), c: 0xa06048, uv: 3 });
  }
  // a cloister on every side
  for (let q = 0; q < 4; q++) {
    const a = q * Math.PI / 2, cs = Math.cos(a), sn = Math.sin(a), P = (u, v) => [u * cs + v * sn, -u * sn + v * cs];
    const at = (u, v, y, w, h, d, mat = 'stone', o = ST) => { const [x, z] = P(u, v); W.box(mat, x, y, z, w, h, d, { ...o, r: a }); };
    at(0, 24.4, 4.1, 52, 0.5, 3.6); at(0, 22.75, 4.6, 46, 0.8, 0.3); at(0, 22.75, 5.4, 46.2, 0.15, 0.45);
    at(0, 22.9, 3.7, 46, 0.4, 0.6); at(0, 24.4, 0, 46, 0.12, 3.4, 'slab', { col: false, c: 0xc0b8a8 });
    for (let i = -6; i <= 6; i++) {
      const [x, z] = P(i * 3.8, 22.9);
      W.cyl('stone', x, 0, z, 0.28, 2.1, { ...ST, seg: 12, top: 0.24 }); W.cyl('stone', x, 0, z, 0.42, 0.35, { ...ST, seg: 12 }); W.box('stone', x, 2.0, z, 0.7, 0.25, 0.7, { ...ST, r: a }); at(i * 3.8, 22.9, 2.2, 0.5, 1.6, 0.5);
      if (i < 6) { const [ax, az] = P(i * 3.8 + 1.9, 22.9); W.shape('ring', 'stone', ax, 2.2, az, { rad: 1.7, t: 0.22, arc: Math.PI, r: a, c: 0xd8ccb4 }); }
      if (i % 3 === 0 && i) at(i * 3.8 + 1.9, 25.95, 0, 1.8, 2.8, 0.1, 'planks', { col: false, c: 0x604030 });
      if (Math.abs(i) % 4 === 2) at(i * 3.8, 25.8, 6.4, 1.3, 4, 0.06, 'carpet', { col: false, c: i < 0 ? 0x8a2020 : 0x203a70, k2: 2.5 });
    }
    at(0, 25.9, 8, 52, 0.3, 0.3); at(0, 25.8, 11.7, 52, 0.4, 0.6);
  }
  // clock tower over the far range
  W.bldg(0, 34, 9, 9, 24, { c: 0xd8c098, style: 0.1, fl: 4, base: 13, col: false, cap: false });
  W.cyl('brick', 0, 24, 34, 6.6, 9, { top: 0.2, seg: 4, r: 0.785, col: false, c: 0x506068 });
  W.cyl('plain', 0, 19.5, 29.5, 2.2, 0.2, { rx: -Math.PI / 2, col: false, c: 0xe8e0c8, seg: 32 });
  W.box('plain', 0, 19.4, 29.25, 0.18, 1.7, 0.1, { col: false, c: 0x151515 }); W.box('plain', 0, 19.4, 29.25, 0.18, 1.2, 0.1, { col: false, c: 0x151515, rz: 2 });
  for (const [x, z] of [[-17, -17], [17, -17], [-17, 17], [17, 17]]) {
    W.prop('tree', x, z, { s: 0.8, v: x + z + 40 }); W.cyl('stone', x, 0, z, 1.8, 0.5, { col: false, seg: 24 });
    for (let k = 0; k < 4; k++) W.prop('bush', x + Math.sin(k * 1.57) * 1.1, z + Math.cos(k * 1.57) * 1.1, { y: 0.4, s: 0.7, v: k, col: 0 });
  }
  W.shape('ring', 'stone', 0, 0, 0, { rad: 12.3, t: 0.25, c: 0xb0a898 });
  for (const s of [-1, 1]) for (const z of [-8, 8]) { W.prop('bench', s * 20.5, z, { r: -s * 1.57 }); W.prop('bench', z, s * 20.5, { r: s > 0 ? Math.PI : 0 }); }
  for (const [x, z] of [[-20, 0], [20, 0]]) { W.cyl('stone', x, 0, z, 2.2, 0.6, { seg: 24 }); W.cyl('plain', x, 0.6, z, 1.9, 0.02, { col: false, c: 0x203840, rough: 0.05, metal: 0.5, seg: 24 }); W.shape('lathe', 'stone', x, 0.6, z, { pts: [[0.5, 0], [0.25, 0.4], [0.2, 1.2], [1, 1.5], [1, 1.65], [0.15, 1.6], [0.12, 2.3], [0, 2.5]], c: 0xd8ccb4 }); }
  marks(W, { start: [0, -10], mid: [0, 4], l: [-12, 8], r: [12, 8], far: [0, 16] });
});
def('simfield', { env: 'courtyard', bounds: [-50, -50, 50, 50], terrain: { amp: 3, freq: 0.03, rim: 30, rimAt: 100 }, ground: { a: { m: 'grass', s: 5 }, b: { m: 'meadow', s: 6 }, c: { m: 'rock', s: 8 }, d: { m: 'mud', s: 5 } }, grass: { d: 0.9, h: 0.6, cards: ['grass', 'grass2', 'dry'] } }, W => {
  W.flat(0, -35, 10, 0).flat(0, 30, 16, 3);
  for (let i = -4; i <= 4; i++) if (i) W.prop('sandbags', i * 3.4, 18);
  for (const [x, z] of [[-15, -10], [12, -5], [-5, 5], [20, 8]]) W.prop('hay', x, z, { s: 1.4 });
  W.scatter(['tree'], 20, [-50, -50, 50, 50], { ok: x => Math.abs(x) > 25 }); outer(W, ['far'], 100, { s: [1, 1.6] });
  // earthworks and a camp
  W.path([[0, -50], [3, -10], [-2, 20], [0, 50]], 5); W.zone('paint', 0, 17, 0, { box: [-16, 15, 16, 21] });
  for (const s of [-1, 1]) {
    for (let i = 0; i < 5; i++) W.prop('fence', s * (8 + i * 3.2), -22 + i * 0.8, { r: -s * 0.25 });
    for (let i = 0; i < 6; i++) W.prop('tent', s * (22 + (i % 3) * 6), -44 + Math.floor(i / 3) * 8, { r: s * 0.3 + i * 0.1 });
    for (let i = 0; i < 4; i++) W.prop('sandbags', s * (20 + i * 3.3), 30 - i, { r: s * 0.3 });
    W.prop('tower', s * 34, 36, { r: s });
    W.cyl('planks', s * 6, 0, 34, 0.08, 7, { col: false, seg: 6 }); W.box('carpet', s * 6 + 1, 5.6, 34, 2, 1.3, 0.04, { col: false, c: s < 0 ? 0x803030 : 0x304080, k2: 2.5 });
  }
  for (const [x, z] of [[-4, -44], [-5.5, -43], [5, -45]]) W.prop('barrel', x, z);
  W.prop('crate', 7, -43, { r: 0.4 }); W.prop('plow', -24, 0, { r: 1 });
  W.scatter(ROCKS, 20, [-50, -50, 50, 50], { s: [0.4, 1.2], y: -0.2, ok: x => Math.abs(x) > 18 });
  marks(W, { start: [0, -38], mid: [0, 0], far: [0, 28], l: [-25, 20], r: [25, 20] });
});
def('club', { indoor: true, env: 'bar' }, W => {
  W.room(18, 20, 4.5, { wall: 'planks', wc: 0xa08070, floor: 'carpet', fc: 0xc06060, trim: 'marble', tc: 0x806040, strip: 0xffc080, stripK: 1.5, li: 14, lamps: false });
  W.prop('bar', 5, 7, { r: Math.PI, s: 1.3 }); W.prop('bottles', 5, 9.6, { r: Math.PI, s: 1.3 });
  W.prop('sofa', -6, 6, { r: 2.4 }); W.prop('sofa', -7.5, -2, { r: 1.57 }); W.prop('rtable', -4.5, 4.5); W.prop('rtable', -5.8, -2);
  W.prop('rtable', 4, -2); W.prop('chair', 5, -2, { r: -1.57 }); W.prop('chair', 3, -2, { r: 1.57 });
  for (const [x, z] of [[-8, 9], [8, -9], [-8, -9]]) { W.prop('planter', x, z, { s: 1.3 }); W.prop('floorlamp', x * 1.05, z * 0.78); }
  W.prop('door', 0, -9.9);
  marks(W, { start: [0, -8], kynock: [-4.5, 3.2], t1: [-3.5, 4.5, -1.57], t2: [4, -3.2], bar: [5, 5.5], door: [0, -8.8] });
});
def('hold', { indoor: true, env: 'ship' }, W => {
  W.room(40, 50, 14, { wall: 'plate', wc: 0x707880, floor: 'tread', trim: 'iron', tc: 0x404850, ribs: 10, strip: 0xc0d8ff, line: 0xffa020, li: 200, uv: 4, wuv: 6, fc: 0x9098a0 });
  W.prop('fighter', -8, 6, { r: 0.3 });
  for (let i = 0; i < 4; i++) W.prop('gtank', 16, -15 + i * 6);
  W.prop('still', 14, 20, { s: 1.3 }); W.prop('rackw', -19.8, -15, { r: 1.57 }); W.prop('rack', 10, 22, { r: Math.PI });
  row(8, i => W.prop(i % 2 ? 'crate' : 'crate2', -16 + (i % 4) * 1.5, -20 + (i >> 2) * 1.5));
  W.prop('console', 0, 24.3, { r: Math.PI }); W.prop('door', 0, -24.9);
  marks(W, { start: [0, -22], tank: [13.5, -9, 1.57], still: [13, 18], rack: [-18.5, -15, -1.57], fighter: [2, -6], panel: [0, 23] });
});

// ================================================================== Sade-138
const SADE = { a: { m: 'snow', s: 7, k: 1.5, c: 0xf0f4ff }, b: { m: 'slush', s: 7, c: 0xe0e8f0 }, c: { m: 'rock', s: 10, c: 0x8090a8 }, d: { m: 'regolith', s: 6, c: 0xa0a4ac, r: 0.7 } };
const sadeBase = (W, war) => {
  W.flat(0, 0, 45, 0, 25); W.zone('paint', 0, -10, 12);
  W.prop('hatch', 0, -10); W.prop('gen', 0, 15); W.shape('dome', '', 0, 0, 15, { rad: 16, c: war ? 0x8a8484 : 0x9aa0a8, k2: war ? 0.5 : 0.42, a: 0.92, field: true });
  W.prop('fighter', 0, 22, { s: 0.6, r: 1.57, col: [5, 9, 5] });
  ring(10, 55, (x, z, a) => { W.prop('pylon', x, z, { r: a }); W.prop('turret', x, z, { y: 6, r: a, s: 1.2, col: 0 }); }, 0, 0, 0.31);
  ring(16, 42, (x, z, a, i) => { if (i % 4) W.prop('barrier', x, z, { r: a }); });
  W.prop('mast', -25, -15, { s: 2.5 }); W.prop('hut', 25, -20, { r: -0.8 }); W.prop('crawler', -22, 20, { r: 0.7 });
  row(6, i => W.prop(i % 2 ? 'crate' : 'crate2', 12 + (i % 3) * 1.5, -25 + (i >> 1) * 1.5));
  lampPost(W, -8, -14, 1, 0xa0c0ff); lampPost(W, 10, -5, -1, 0xa0c0ff);
  W.clear(0, 0, 60);
  W.scatter(ROCKS, 60, [-100, -100, 100, 130], { s: [0.6, 2.5], y: -0.3 }); W.scatter(['cliff1'], 14, [-100, -100, 100, 130], { s: [3, 6], y: -1 });
  outer(W, ['cliff1'], 30, { s: [12, 30], y: -4 });
  if (war) {
    for (const [x, z] of [[-40, 110], [10, 120], [55, 105]]) { W.prop('tcarrier', x, z, { r: Math.PI + x * 0.01 }); W.emit('smoke', x, 6, z, { s: 2, rate: 2, far: 300 }); }
    for (const [x, z] of [[-30, 60], [35, 70], [-60, 30]]) { W.emit('fire', x, 0, z, { s: 2.5 }); W.light(x, 4, z, 0xff6020, 200, 40); }
    craters(W, 16, 4, 10, [[0, 0, 50]]);
  }
  marks(W, { start: [0, -18], hatch: [0, -14.5, Math.PI], gen: [0, 12], pile: [10, -23], hut: [20, -16], mast: [-23, -13], line: [0, 40], line2: [-28, 30], line3: [28, 30], out: [0, 75], f1: [-35, 95], f2: [10, 105], f3: [50, 92], east: [90, 20], west: [-90, 30], ditch: [-24, -26] });
};
def('sade', { env: 'sade', bounds: [-100, -100, 100, 130], terrain: { amp: 3, freq: 0.015, rim: 70, rimAt: 200 }, ground: SADE, rockTint: 0x90a0b8 }, W => sadeBase(W, false));
def('sadewar', { env: 'sadeWar', bounds: [-100, -100, 100, 130], terrain: { amp: 3, freq: 0.015, rim: 70, rimAt: 200 }, ground: { ...SADE, a: { m: 'slush', s: 7, r: 1.6 }, b: { m: 'burnt', s: 7 }, d: { m: 'regolith', s: 6, c: 0x807878 } }, rockTint: 0x807070 }, W => sadeBase(W, true));
def('stasis', { env: 'stasis', bounds: [-40, -40, 40, 40], terrain: { amp: 0.6, freq: 0.05 }, ground: { a: { m: 'snow', s: 6, k: 1.2 }, b: { m: 'regolith', s: 6 }, c: 'rock', d: { m: 'regolith', s: 6 }, ext: 100 } }, W => {
  W.flat(0, 0, 40, 0); W.prop('gen', 0, 0); W.prop('fighter', 0, -14, { s: 0.6, r: 0 });
  W.shape('dome', '', 0, 0, 0, { rad: 48, c: 0x9a9ea4, a: 0.85, solid: true });
  W.prop('rackw', 9, -8, { r: -0.5 }); W.prop('crate', -9, -6); W.prop('nova', 1.5, 8, { tag: 'nova', hide: true, col: 0 }); W.prop('nova', -1.5, 8, { tag: 'nova', hide: true, col: 0 });
  marks(W, { start: [0, -4], gen: [0, -2.5], rack: [8.5, -7], tail: [0, -22.5], n: [0, 34], e: [34, 0], w: [-34, 0], s: [0, -36], ne: [24, 24], nw: [-24, 24], ring: [0, 10] });
});
def('crater', { env: 'glass', bounds: [-25, -25, 25, 25], terrain: { amp: 5, freq: 0.02, base: -40, rim: 80, rimAt: 300, fn: (x, z) => 40 * (1 - smooth((Math.hypot(x, z) - 24) / 8)) }, ground: { a: { m: 'basalt', s: 8, r: 0.35, k: 2 }, b: { m: 'basalt', s: 5, r: 0.45, c: 0x9080a0, k: 2 }, c: { m: 'rock', s: 10, r: 0.5, c: 0x706878 }, d: { m: 'regolith', s: 6 } } }, W => {
  W.flat(0, 0, 22, 0, 3); W.zone('paint', 0, 0, 20);
  W.prop('fighter', 0, 8, { s: 0.7 }); W.prop('gen', -10, -8); W.prop('fighter', 60, 120, { y: 40, abs: true, r: 3.6, col: 0, tag: 'second', hide: true });
  marks(W, { start: [0, -15], ship: [0, -3], gen: [-8, -8], edge: [15, -10] });
});

// ================================================================== 3138
def('return', { env: 'man', bounds: [-60, -60, 60, 60], terrain: { none: true }, ground: { a: { m: 'concrete', s: 8, c: 0x9098a0 }, b: { m: 'slab', s: 8, c: 0x808890 }, c: 'concrete', d: { m: 'slab', s: 6, c: 0xd0d8e0 }, ext: 1200 }, city: { m: 'plaster', lit: 0.3, litK: 1.2, wa: 0xc0e0ff, wb: 0xe0ecff } }, W => {
  W.zone('paint', 0, 0, 0, { box: [-5, -60, 5, 60] });
  W.prop('fighter', -20, -45, { r: 0.4 });
  // dozens of cruisers stand on the field, two of them captured Tauran hulls
  const fleet = [[-125, 60, 0.5, 'cruiser'], [130, 50, -0.6, 'tcruiser'], [-150, 250, 1.1, 'tcruiser'], [170, 250, -1.2, 'masaryk'], [-330, -120, 0.8, 'masaryk'], [340, -90, -0.9, 'cruiser'], [-60, 420, 1.2, 'cruiser'], [120, 520, 1.7, 'cruiser'], [-380, 180, 0.2, 'cruiser'], [400, 200, 0.1, 'cruiser'], [-200, -300, 2.5, 'cruiser'], [150, -320, -2.6, 'masaryk'], [0, -480, 1.5, 'cruiser'], [-520, 420, 0.6, 'masaryk'], [520, 450, -0.6, 'cruiser']];
  fleet.forEach(([x, z, r, m], i) => {
    const lift = { cruiser: 11, masaryk: 30, tcruiser: 21 }[m] + 6; W.prop(m, x, z, { y: lift, r, col: 0 });
    W.cyl('concrete', x, 0, z, 70, 0.4, { col: false, c: 0x606870, seg: 32 }); W.shape('ring', 'glow', x, 0.5, z, { rad: 68, t: 0.4, c: m === 'tcruiser' ? 0xff9040 : 0x80c0ff, k2: 2 });
    for (let k = 0; k < 4; k++) { const a = r + k * 1.57 + 0.78; W.cyl('iron', x + Math.sin(a) * 14, 0, z + Math.cos(a) * 14, 2.5, lift - 4, { col: false, top: 1.5, c: 0x707880, seg: 8 }); }
    if (i < 4) W.prop('mast', x * 0.6, z + 50, { s: 1.5, col: 0 });
  });
  for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 500 + (i * 173) % 900; W.prop(i % 3 ? 'cruiser' : 'masaryk', Math.cos(a) * r, Math.sin(a) * r, { y: 350 + (i * 97) % 500, s: 1.2, r: a, col: 0 }); }
  // the terminal
  const WH = { c: 0xe8ecf0, uv: 4 };
  W.box('plaster', 0, 0, 66, 44, 10, 16, WH); W.box('plaster', 0, 10, 68, 34, 5, 12, { ...WH, col: false }); W.box('plaster', 0, 15, 70, 20, 4, 9, { ...WH, col: false });
  W.shape('ball', 'plaster', 0, 19, 70, { rad: 6, half: true, c: 0xe8ecf0 });
  for (const s of [-1, 1]) {
    W.bldg(s * 40, 72, 36, 14, 8, { style: 0.5, c: 0xd8dce0, fl: 4, col: false });
    W.shape('lathe', 'plaster', s * 30, 0, 86, { pts: [[9, 0], [6, 10], [4, 30], [2.5, 44], [0, 52]], c: 0xe8ecf0, seg: 24, uv: 6 });
    for (const [y, r] of [[14, 5.8], [26, 4.6], [38, 3.4]]) W.shape('ring', 'glow', s * 30, y, 86, { rad: r, t: 0.25, c: 0x80c0ff, k2: 2 });
    for (let i = 0; i < 4; i++) { W.glow(0x90b8e0, s * (8 + i * 3.6), 3, 57.95, 1.2, 4, 0.1, { k2: 0.7 }); W.box('concrete', s * (6.2 + i * 3.6), 0, 57.6, 0.6, 10, 0.8, { col: false, c: 0xa0a8b0 }); }
    W.glow(0x80c0ff, s * 40, 8.6, 65, 36, 0.2, 0.2, { k2: 2 });
  }
  W.box('concrete', 0, 0, 57.5, 9, 7, 1.2, { col: false, c: 0x808890 }); W.glow(0xc0e0ff, 0, 0, 56.85, 6, 5, 0.1, { k2: 2 });
  W.box('plaster', 0, 7, 55, 14, 0.6, 7, { ...WH, col: false }); W.glow(0x80c0ff, 0, 6.95, 51.6, 13.6, 0.1, 0.2, { k2: 2.5 });
  W.shape('sign', '', 0, 8.8, 57.9, { r: Math.PI, text: 'RETURNEES', w: 12, h: 1.8, fg: '#c0e0ff', bg: '#101820', k2: 1.6 });
  W.light(0, 5, 53, 0xc0e0ff, 80, 30);
  for (let z = -40; z < 50; z += 15) for (const s of [-1, 1]) {
    W.glow(0x80c0ff, s * 5.5, 0, z, 0.2, 0.1, 8, { k2: 3 });
    if (z < -30) continue;
    W.shape('lathe', 'plaster', s * 16, 0, z + 5, { pts: [[0.9, 0], [0.5, 1], [0.25, 6], [0, 7]], c: 0xe8ecf0, seg: 12 }); W.post(s * 16, z + 5, 0.7, 6);
    W.shape('ring', 'glow', s * 16, 4.5, z + 5, { rad: 0.7, t: 0.06, c: 0x80c0ff, k2: 3 });
  }
  for (const [x, z, r] of [[30, -30, -0.5], [38, 10, -1.2], [-36, 0, 1.1], [-34, 36, 2]]) { W.prop(x > 0 && z > 0 ? 'scout' : 'fighter', x, z, { r, s: 0.8 }); }
  for (const [x, z] of [[-24, 22], [24, -8], [26, 34]]) row(5, i => W.prop(i % 2 ? 'crate' : 'crate2', x + (i % 3) * 1.5, z + Math.floor(i / 3) * 1.5, { r: i * 0.2 }));
  for (const s of [-1, 1]) for (let z = -300; z < 300; z += 20) W.glow(0xffb060, s * 75, 0, z, 0.6, 0.3, 0.6, { k2: 3 });
  marks(W, { start: [0, -45], greet: [0, -20], lock: [0, 52] });
});
def('archive', { indoor: true, env: 'clinic' }, W => {
  W.room(16, 22, 5, { wall: 'plaster', wc: 0xe0e4e8, floor: 'marble', frough: 0.5, trim: 'marble', strip: 0xe8f0ff, line: 0x80c0ff, li: 20 });
  for (let i = 0; i < 5; i++) for (const s of [-1, 1]) W.prop('books', s * 7.7, -8 + i * 4, { r: -s * 1.57, s: 1.4 });
  W.prop('table', 0, 4); W.prop('desk', 0, 9, { r: Math.PI, s: 1.3 }); for (const s of [-1, 1]) { W.prop('books', s * 4, 10.6, { r: Math.PI, s: 1.4 }); W.prop('books', s * 3.5, -5, { r: s * 1.57, s: 1.2 }); W.prop('planter', s * 6.5, -9.5); W.prop('chair', s * 0.8, 5, { r: Math.PI }); } W.prop('door', 0, -10.9);
  marks(W, { start: [0, -9], table: [0, 2.8], clerk: [0, 7.6, Math.PI], s1: [-6.5, -4, -1.57], s2: [6.5, 0, 1.57], s3: [-6.5, 8, -1.57] });
});
def('home', { env: 'home', bounds: [-60, -80, 60, 80], terrain: { amp: 5, freq: 0.012, rim: 90, rimAt: 350, pathFlat: 0.6 }, ground: PRAIRIE, grass: { cards: ['grass', 'grass2'], d: 1, h: 0.7, creep: 1.2 } }, W => {
  W.path([[0, -80], [-8, -40], [4, 0], [0, 30]], 3); W.flat(0, 40, 18, 0, 15);
  W.prop('farmhouse', 0, 46, { r: Math.PI }); W.prop('well', 10, 34); W.prop('greenhouse', -24, 44, { r: 0.4 });
  for (let i = 0; i < 8; i++) W.prop('fence', 8 + i * 3.2, 24); for (let i = 0; i < 6; i++) W.prop('fence', -8 - i * 3.2, 24);
  for (let i = 0; i < 10; i++) for (let j = 0; j < 8; j++) W.prop('crop', 20 + i * 1.7, 32 + j * 1.8, { s: 1.6, deco: true });
  W.zone('paint', 0, 0, 0, { box: [18, 30, 38, 48] });
  W.prop('flyer', 14, -70, { r: -0.5 });
  W.clear(0, 40, 20).clear(28, 39, 14).clear(14, -70, 10).clear(-24, 44, 10);
  W.scatter(['tree'], 35, [-60, -80, 60, 80], { s: [1, 1.6], gap: 6 }); W.scatter(['bush'], 50, [-60, -80, 60, 80]);
  outer(W, ['far', 'farpine'], 200, { s: [1, 1.8] });
  marks(W, { start: [0, -72], mid: [4, 0], meet: [0, 28, Math.PI], door: [0, 38] });
});
