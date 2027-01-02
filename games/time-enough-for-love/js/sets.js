// Every place in the story. Interiors come from Blender; exteriors are laid out here.
import { Layout, land, yawTo, fbm } from './world.js';
import { ROOMS } from './rooms.js';
import { smooth } from './util.js';
import { COURSES, buildCourse, row, TWO_MOONS } from './courses.js';

const PI = Math.PI, E = PI / 2, W_ = -PI / 2;
const HOUSES = ['house1', 'house2', 'house3', 'house4'];
const STORES = ['store1', 'store2', 'store3', 'store4'];
const BLOCKS = ['block1', 'block2', 'block3', 'block4'];

const flat = (L, a, o = {}) => { L.ground = { a, b: o.b || a, inner: 60, ...o }; };
const skyline = (L, n, r0, r1, list, o = {}) => {
  for (let i = 0; i < n; i++) {
    const a = L.r.range(o.a0 ?? 0, o.a1 ?? PI * 2), d = L.r.range(r0, r1), x = (o.x || 0) + Math.cos(a) * d, z = (o.z || 0) + Math.sin(a) * d;
    L.put(L.r.pick(list), x, z, { ry: o.face ? yawTo(x, z, 0, 0) : L.r() * 6, s: L.r.range(o.s0 ?? 1, o.s1 ?? 1.5), solid: false, many: true, y: o.y });
  }
};
const lamps = (L, x, z0, z1, step, m = 'lantern') => { for (let z = z0; z <= z1; z += step) for (const s of [-1, 1]) L.put(m, s * x, z + (s > 0 ? step / 2 : 0), { ry: s > 0 ? W_ : E }); };
const near = (x, z, r, f = 6) => (px, pz) => 1 - smooth((Math.hypot(px - x, pz - z) - r) / f);
const GRASS = { color: 0x3e5a1e, tip: 0x8aa048, tall: 0.4 };
const DRY = { color: 0x6a6a30, tip: 0xd0bc70, tall: 0.55 };

function country(L, o = {}) {
  const R = o.R || 30;
  L.area(-R, R, -R, R);
  L.height = land({ amp: 2, flat: [0, 0, R * 0.7, 30], seed: L.seed % 50, mtn: 0, from: 200, to: 1400, hills: 50, ...o.land });
  L.ground = { a: 'turf', b: 'dirt', inner: R + 30, cap: 300, ...o.ground };
  L.green = true;
  if (o.grass !== false) L.grass = { ...GRASS, ...o.grass, mask: L.ground.mask ? (x, z) => 1 - L.ground.mask(x, z) : undefined };
}
const woods = (L, list, n, r0, r1, o = {}) => L.scatter(list, n, [-r1, r1, -r1, r1], { skip: (x, z) => Math.hypot(x, z) < r0 || (o.skip && o.skip(x, z)), pad: 2, ...o.s });
const farWoods = (L, m = 'farOak', n = 160, r0 = 90) => L.scatter(m, n, [-400, 400, -400, 400], { skip: (x, z) => Math.hypot(x, z) < r0, s0: 1.2, s1: 2.2, shadow: false, dy: -1 });
// A street along z with a row of buildings on each side.
function street(L, list, half, len, o = {}) {
  L.area(-half, half, -len, len * 0.6).cluster(0, 0).look(0, 12, -len * 2);
  row(L, list, half + 1.5, -len * 2.2, len * 1.4, o.gap ?? 1, o);
}
const streetFolk = (L, n, bodies, half, len) => { for (let i = 0; i < n; i++) L.folk(1, -half + 1, half - 1, -len, len * 0.5, { walk: 1, f: { body: bodies[i % bodies.length] } }); };

const S = {
  // ------------------------------------------------------------ Secundus
  oldtown(L) {
    flat(L, 'cobble', { b: 'paving', mask: x => smooth((Math.abs(x) - 9) / 2), inner: 50, innerZ: 90 });
    street(L, HOUSES, 13, 48, { smoke: 16 });
    lamps(L, 11.5, -90, 50, 16);
    skyline(L, 22, 150, 420, ['tower1', 'tower2', 'tower3'], { s0: 1, s1: 2 });
    L.put('dome', -40, -260, { s: 2, solid: false }); L.put('parthenon', 30, -200, { s: 1.6, solid: false });
    L.cover = [[-8, 10], [7, 0], [-6, -12], [8, -22], [-9, -30], [3, -36]];
    L.cover.forEach(([x, z], i) => { const m = ['kiosk', 'planter', 'crates', 'stall', 'planter', 'barrels'][i]; L.put(m, x, z, { s: m === 'crates' || m === 'barrels' ? 1.4 : 1, ry: x > 0 ? W_ : E }); });
    // strung from house to house, well above the follow camera
    for (let z = -70; z < 30; z += 22) for (const x of [-7.3, 7.3]) L.put('lanterns', x, z, { s: 1.22, dy: 4, solid: false, shadow: false });
    L.put('skimmer', 10, 22, { ry: PI, y: 0.8 }); L.put('skimmer', -10, -44, { y: 0.8 });
    L.put('statue', 0, -62, { s: 1.5 });
    L.sneak = { who: 'watcher', tasks: [['Duck behind the arcade stalls', -9, -14], ['Double back past the corner', 8, -26], ['Slip away down the side street', -4, -42]], routes: [[[-4, -4], [10, -2]], [[10, -36], [0, -30]]] };
    streetFolk(L, 8, ['colonist', 'watcher', 'robed2'], 12, 45);
    L.grade = { bodies: [[-1.3, 0.3, 0.07, [0.8, 0.75, 0.7], 0]] };
  },

  garden(L, o) {
    // Ira's garden on the roof of the Executive Palace
    const pond = (x, z) => Math.hypot((x - 12) / 1.3, z + 6);
    const path = (x, z) => Math.abs(z - 2 - Math.sin(x * 0.15) * 2);
    L.height = (x, z) => (Math.max(Math.abs(x), Math.abs(z)) > 28 ? -200 : -1.2 * (1 - smooth((pond(x, z) - 3) / 3)));
    L.ground = { a: 'turf', b: 'flag', inner: 30, size: 400, mask: (x, z) => Math.max(1 - smooth((path(x, z) - 1.2) / 0.8), near(0, 2, 4, 1.5)(x, z), near(-6, -10, 5, 1)(x, z)) };
    L.grass = { ...GRASS, tall: 0.25, mask: (x, z) => (Math.abs(x) < 27 && Math.abs(z) < 27 && pond(x, z) > 6.5 ? 1 - L.ground.mask(x, z) : 0) };
    L.water = { y: -0.35, x: 12, z: -6, w: 20, d: 16, color: 0x0a2a30, shallow: 0x2a6a70, wave: 0.02, chop: 0.15 };
    L.green = true;
    L.area(-24, 24, -24, 24).cluster(0, 2).look(0, 30, -300);
    L.box('concrete', 0, -200, 0, 57, 199, 57, { tile: 10 });
    for (let i = -25; i <= 25; i += 10) { L.put('parapet', i, -27.5, { s: 1, y: 0 }); L.put('parapet', i, 27.5, { y: 0 }); L.put('parapet', -27.5, i, { ry: E, y: 0 }); L.put('parapet', 27.5, i, { ry: E, y: 0 }); }
    L.put('roofCottage', -8, -17);
    L.put('bookcase', -14, -10.5, 0.5); L.put('tomcat', 6, 9, 2.6);
    L.put('hammock', -15, 6, { ry: 0.5, solid: false });
    for (const s of [-1, 1]) L.put('olive', -15 + Math.sin(0.5) * 2.6 * s, 6 + Math.cos(0.5) * 2.6 * s, { s: 1.1, ry: s });
    L.mark('hammock', -15, 6, 0.5, 0.62);
    if (o.v === 'holo') { const b = L.marks.b, on = o.mood === 'dawn'; L.put('holo', b.x, on ? b.z : b.z + 1.8, { solid: false }); if (on) L.mark('b', b.x, b.z, b.yaw, 0.1); }
    L.put('supper', 4.5, -1.5); L.put('gardenChair', 3.5, -1.5, { ry: E, solid: false });
    L.mark('seat1', 3.5, -1.5, E, 0);
    L.put('holo', 15, 14, { solid: false, light: false });
    L.spots(-13, -9, 6.5, 7.5, -13, 7).ends(-2, 16, 13.5, 12.5);
    L.mark('start', -3, 12, PI);
    for (const [x, z, r] of [[-20, -4, E], [20, 4, W_], [8, -20, 0], [-8, 20, PI], [20, -18, -0.8]]) L.put('flowers', x, z, r);
    for (const [x, z] of [[20, -12], [-21, 16], [4, 21], [10, -22], [-22, -20], [22, 20]]) L.put(L.r.pick(['olive', 'oak', 'palm']), x, z, { s: 0.8, ry: x });
    L.scatter(['bush', 'shrub', 'fern'], 26, [-25, 25, -25, 25], { ghost: 1, skip: (x, z) => (Math.max(Math.abs(x), Math.abs(z)) < 17 && pond(x, z) > 9) || pond(x, z) < 6.5 || (x < -2 && x > -14 && z < -10), s0: 0.6, s1: 1 });
    for (let i = 0; i < 10; i++) { const a = i * 0.63; L.put('reeds', 12 + Math.cos(a) * 7.6, -6 + Math.sin(a) * 5.8, { s: 0.6, many: true, solid: false }); }
    L.solid(12, -6, [6, 4.5]);
    for (const [x, z] of [[-6, 5], [8, 4], [-10, -6], [10, 12]]) L.put('lantern', x, z);
    for (let x = -18; x <= 18; x += 6) if (Math.abs(x) > 3) L.put('hedge', x, 24);
    skyline(L, 46, 420, 1300, ['tower1', 'tower2', 'tower3'], { y: -200, s0: 1.8, s1: 3.2 });
    L.box('floor', 0, -201, 0, 4000, 1, 4000, { tile: 40, tint: 0x606060 });
    L.cams = { wide: [[18, 9, 22], [-6, 1, -8]] };
    if (o.mood === 'night' || o.mood === 'dusk') L.grade = { bodies: TWO_MOONS };
    if (o.v === 'hammock') {
      // gather round the hammock
      L.mark('b', -13.0, 4.6); L.mark('c', -14.6, 3.4); L.mark('d', -16.9, 4.6);
      for (const n of 'bcd') { const m = L.marks[n]; m.yaw = yawTo(m.x, m.z, -15, 6); }
      L.put('cake', -13.6, 6.2, { solid: false, tag: 'cake' });
      L.cams.rite = [[-12.2, 1.8, 8.4], [-14.4, 1.0, 5.6]]; L.grade = { az: 0.9, exp: 1.0 }; L.bedCams = [[[-11.2, 2.3, 10.2], [-14.8, 1, 5]], [[-17.5, 2.2, 10], [-14.6, 1, 5.2]]];
      L.items = L.items.filter(i => !(i.many && Math.hypot(i.x + 14, i.z - 6) < 5));
    }
    if (o.v === 'supper') { L.mark('b', 5.8, -1.5, W_); L.put('holo', 5.8, -1.5, { solid: false }); L.cams.rite = [[4.2, 1.8, 3], [4.7, 1.2, -1.5]]; }
  },

  // ------------------------------------------------------------ David Lamb
  hills(L, o) {
    const field = (x, z) => 1 - smooth(Math.max(Math.abs(x - 2) - 6, Math.abs(z + 4) - 12) / 2);
    const late = o.v === 'hammock';
    country(L, { R: 24, land: { amp: 2, hills: 120, from: 120, mtn: 300, to: 1600 }, ground: { a: 'turf', b: 'dirt', mask: late ? near(-10, -12, 5) : field } });
    L.cluster(0, 0).look(0, 30, -400);
    if (!late) { L.put('furrows', 2, -4, { solid: false }); L.grade = { az: 0.6, exp: 1.3 }; L.put('plow', 0, -1.4, { ry: PI, solid: false, tag: 'plow' }); L.beast('mule', 0, -4.8, PI, { plow: 1, keep: 1 }); L.mark('a', 0, 0, PI); }
    else {
      L.put('hammock', 0, 0, { ry: 0.6, solid: false }); L.mark('hammock', 0, 0, 0.6, 0.62); L.bedCams = [[[4, 1.8, 1.5], [0, 0.9, 0]], [[3, 2.4, -3], [0, 0.9, 0]]];
      for (const s of [-1, 1]) L.put('oak', Math.sin(0.6) * 2.7 * s, Math.cos(0.6) * 2.7 * s, { s: 0.9, ry: s * 2 });
    }
    L.put('cabin', -16, -16, 0.6); L.emit('chimney', -13, 7, -17, 1.2);
    L.put('barn', 22, -22, -0.5); L.put('haystack', 14, -18); L.put('woodpile', -11, -13, 0.6); L.put('well', -9, -20);
    for (let i = 0; i < 6; i++) L.put('fence', 10, -20 + i * 6, E);
    L.beast('cow', 16, -4, 1, { graze: 1 }).beast('cow', 19, 4, 3, { graze: 1 }).beast('goat', 14, 8, 2, { graze: 1 });
    woods(L, ['oak', 'elm', 'pine'], 70, 32, 130); farWoods(L, 'farOak', 200, 120);
    L.scatter(['bush', 'fern'], 30, [-40, 40, -40, 40], { ghost: 1, skip: (x, z) => Math.hypot(x, z) < 16 });
  },
  academy(L) {
    const path = (x, z) => 1 - smooth((Math.min(Math.abs(x), Math.abs(z + 2)) - 2.5) / 1);
    country(L, { R: 26, land: { amp: 0, hills: 20, from: 400 }, ground: { a: 'turf', b: 'paving', mask: (x, z) => Math.max(path(x, z), near(0, -2, 7, 1)(x, z)) }, grass: { tall: 0.15 } });
    L.cluster(0, -2).look(0, 14, -50);
    L.put('college', 0, -40, { s: 1.4 });
    for (const s of [-1, 1]) { L.put('college', s * 42, 0, { ry: -s * E, s: 1.1 }); L.put('statue', s * 9, -20); for (let z = -24; z <= 20; z += 11) { L.put('elm', s * 16, z, { s: 0.8, ry: z }); L.put('lamp', s * 4, z + 5); } }
    L.put('flagpole', 0, -22); L.put('bench', -6, 8, PI); L.put('bench', 6, 8, PI);
    for (let i = 0; i < 4; i++) L.crowd.push({ x: (i < 2 ? -9 : 9) + (i % 2) * 2, z: 12, yaw: i % 2 ? W_ : E, body: 'fencer', clip: 'guard', keep: true });
    streetFolk(L, 4, ['officer'], 8, 20);
    L.arena = [0, -2];
    woods(L, ['elm', 'oak'], 40, 60, 160);
  },
  airfield(L) {
    country(L, { R: 26, land: { amp: 0, hills: 30, from: 500, mask: (x, z) => smooth((z + 200) / 300), base: (x, z) => -smooth((-z - 80) / 60) * 20 }, ground: { a: 'turf', b: 'dirt', mask: (x, z) => Math.max(1 - smooth((Math.abs(x - 30) - 8) / 3), near(0, 0, 12, 6)(x, z)) } });
    L.water = { y: -8, color: 0x0c2a3a, shallow: 0x2a5a6a, wave: 0.3 };
    L.cluster(0, 4).look(0, 8, -200);
    L.put('hangar', -30, -10, E); L.put('hangar', -30, 30, E);
    L.put('biplane', 6, -6, { y: 1.68, ry: 0.7, solid: [3, 3] }); L.put('biplane', 18, -18, { y: 1.68, ry: 0.3, solid: false }); L.put('biplane', 28, 6, { y: 1.68, ry: -0.4, solid: false });
    L.put('windsock', 14, 10); L.put('barrels', -8, -4); L.put('crates', -9, 2, 0.4); L.put('tourer', -10, 14, 0.8); L.put('flagpole', -12, -20);
    L.put('carrier', 150, -900, { y: -10, ry: 1.2, solid: false });
    L.cams = { signal: [[-3, 2, 9], [5, 2, -6]] };
    woods(L, ['oak', 'elm'], 40, 60, 200, { skip: (x, z) => z < 20 });
  },

  // ------------------------------------------------------------ the tales
  bazaar(L, o) {
    flat(L, 'paving', { b: 'sand', tintA: 0xe0c8a8, inner: 60 });
    L.area(-18, 18, -24, 20).cluster(0, 0).look(0, 20, -80);
    row(L, ['souk', 'souk', 'adobe'], 20, -50, 40, 1);
    L.put('souk', -7, -32); L.put('souk', 7, -32); L.put('gate', 0, -44, { s: 1.6, solid: false });
    L.put('dome', 10, -110, { s: 1.8, solid: false }); L.put('minaret', -30, -60, { solid: false }); L.put('minaret', 34, -70, { s: 1.2, solid: false }); L.put('minaret', -50, 20, { solid: false });
    L.put('fountain', 0, -16);
    for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, z = -20 + (i >> 1) * 10; L.put(i % 3 ? 'stall2' : 'stall', s * 13, z, { ry: -s * E, tint: [0xffffff, 0xffc0a0, 0xa0c0ff, 0xc0ffa0][i % 4] }); L.put(i % 2 ? 'pots' : 'sacks', s * 12.5, z + 3.5, i); }
    for (const z of [-8, 6]) L.put('awning', 0, z, { s: 1.6, dy: 0, solid: false });
    if (o.v === 'bowl') { L.put('brassBowl', -1.3, 0, { ry: E, solid: false }); L.mark('a', -1.6, 0, E, 0.12); L.mark('c', 1.4, -0.8, -1.2); L.mark('b', 1.2, 1.4, -2.1); }
    for (const [x, z] of [[-8, -22], [8, -22], [-16, 18], [16, 16], [9, -10]]) L.put('palm', x, z, { ry: x });
    for (const [x, z] of [[-6, -6], [6, -6], [-6, 8], [6, 8]]) L.put('brazier', x, z);
    L.put('crates', 9, 12); L.put('barrels', -9, 13); L.put('cart', 10, -2, 0.3);
    skyline(L, 30, 60, 160, ['adobe', 'souk', 'minaret'], { s0: 1.2, s1: 2 });
    for (let i = 0; i < 12; i++) L.folk(1, -9, 9, -12, 14, { walk: i % 2, at: [0, 0], f: { body: i % 3 ? 'robed' : 'robed2' } });
    if (o.v === 'bowl') for (let i = 0; i < 6; i++) { const a = 0.4 + i * 0.45, x = -1.6 + Math.sin(a) * 4.2, z = Math.cos(a) * 4.2; L.crowd.push({ x, z, yaw: yawTo(x, z, -1.6, 0), body: i % 2 ? 'robed' : 'robed2', clip: 'listen', keep: true }); }
    L.beast('mule2', 11, 2, 0.4);
    L.grade = { bodies: [[-1.2, 0.35, 0.12, [0.9, 0.7, 0.5], 1]] };
  },
  torheim(L) {
    country(L, { R: 28, grass: false, land: { amp: 1, mtn: 900, from: 300, range: 'fjord', hills: 40 }, ground: { a: 'snow', b: 'trodden', cap: 0, mask: (x, z) => Math.max(near(0, 0, 9, 8)(x, z), 1 - smooth((Math.abs(x) - 3) / 3)) } });
    L.green = false; L.snowy = true;
    L.cluster(0, 4).look(0, 10, -30);
    L.put('exchange', 0, -24);
    L.put('lodge1', -18, -6, E); L.put('lodge2', 20, -8, W_); L.put('lodge1', 18, 14, W_); L.put('cottage', -18, 14, E);
    L.emit('chimney', 5, 14, -26, 2); L.emit('chimney', -18, 8, -6, 1.5);
    L.mark('b', 0, -14, 0); L.mark('a', -1, 6, PI);
    L.put('workbench', -13, -4, E); L.put('stoveOut', 11, 6, W_); L.put('crates', 12, -12); L.put('cargo', -10, -14, 0.3); L.put('cargo', 8, -16); L.put('woodpile', 14, 9, E);
    L.put('libbyParked', -6, 60, { ry: 0.4, solid: false });
    L.spots(0, -14, -11, -4, 9.5, 6).ends(0, 18, 0, 26);
    for (const [x, z] of [[-5, -16], [5, -16], [-6, 10], [6, 14]]) L.put('lantern', x, z);
    L.put('brazier', 6, -12);
    woods(L, ['pine'], 90, 36, 150, { skip: (x, z) => Math.abs(x) < 20 && z > 20 && z < 90 }); farWoods(L, 'farFir', 200, 140);
    L.scatter('drift', 20, [-60, 60, -60, 60], { ghost: 1, skip: (x, z) => Math.hypot(x, z) < 26 });
    for (let i = 0; i < 4; i++) L.folk(1, -8, 8, -10, 12, { walk: 1, f: { body: 'trader', tint: [0xa0b0d0, 0xc0d0a0, 0xd0d0d0, 0xe0c0a0][i] } });
  },
  landfall(L) {
    country(L, { R: 24, land: { amp: 1, mtn: 500, from: 500, hills: 40 }, ground: { a: 'turf', b: 'gravel', mask: near(0, -2, 16, 8) } });
    L.cluster(0, 2).look(0, 10, -40);
    L.put('diner', 2, -12); L.put('griddle', 0, -1.2, { solid: false }); L.mark('a', -0.9, -2.1, 0.2); L.mark('b', 0.9, -2.1, -0.3);
    L.cams = { rite: [[0.6, 1.75, 2.6], [0, 1.25, -2]] };
    L.put('habitat', -20, -8, E); L.put('habitat', 20, -14, W_); L.put('shack', 18, 10, W_); L.put('habitat', -20, 14, E);
    L.put('landingpad', 30, -80, { solid: false }); L.put('libbyParked', 30, -80, { y: 1, ry: -0.5, s: 1.5, solid: false });
    L.put('dropship', -60, -110, { s: 1.5, ry: 0.6, solid: false }); L.put('machine', -14, -30); L.put('container', 16, -30, 0.4); L.put('cargo', 8, -6, 0.3); L.put('cargo', -7, -7); L.put('beacon', 12, -40);
    for (const [x, z] of [[-5, 4], [6, 5], [-8, 0]]) { L.put('supper', x, z); L.crowd.push({ x: x + 0.9, z, yaw: W_, body: 'colonist', clip: 'listen' }); }
    L.put('lamp', -10, 8); L.put('lamp', 11, 2);
    woods(L, ['acacia', 'palm', 'elm'], 50, 34, 140, { skip: (x, z) => Math.hypot(x - 30, z + 80) < 30 });
    L.scatter(['flameplant', 'bush'], 20, [-40, 40, -40, 40], { ghost: 1, skip: (x, z) => Math.hypot(x, z) < 18 });
    streetFolk(L, 5, ['colonist', 'settler2'], 12, 14);
    L.grade = { bodies: [[-1.8, 0.4, 0.16, [0.5, 0.7, 1], 1]] };
  },

  // ------------------------------------------------------------ New Beginnings
  topdollar(L, o) {
    country(L, { R: 30, land: { amp: 0.6, flat: [0, 0, 60, 40], mtn: 900, from: 1200, to: 2600, hills: 15, mask: (x, z) => smooth((-z - 600) / 600) }, ground: { a: 'stubble', b: 'dirt', tintA: 0xd8c090, mask: (x, z) => 1 - smooth((Math.abs(x) - 9) / 3) }, grass: DRY });
    L.area(-9, 9, -50, 30).cluster(0, 0).look(0, 60, -1500);
    L.put('bankFront', 18.5, -6, W_);
    row(L, STORES, 12.5, -90, 60, 2, { skip: (s, z) => s > 0 && z > -16 && z < 4 });
    L.put('hitch', 4, -3.5, 0.2); L.mark('b', 2.2, -1.5, -1.2); L.mark('c', 0.5, -3.2, 0); L.mark('far', 4, -22, 0);
    L.put('trough', 8.5, 6, E); L.put('wagon', -7, -16, 0.1); L.put('wagonOpen', 7, 18, PI); L.put('barrels', 9, -14); L.put('crates', -9, 8); L.put('haybale', -8.5, 12, E); L.put('sacks', 9, 10);
    L.put('waterTower', -30, -70, { solid: false }); L.put('windmill', 40, -110, { solid: false }); L.put('sails', 40, -109.3, { y: 10.25, tag: 'spin', solid: false });
    L.beast('mule', -6, 14, 2.5).beast('mule2', 7, -26, 1).beast('dog', -4, 6, 1, { walk: 1 });
    streetFolk(L, 8, ['settler', 'settler2'], 9, 40);
    if (o.v === 'land') { L.put('lander', 8, -130, { tag: 'ship', solid: false, s: 2.2 }); L.mark('b', 1.3, 0.2, W_); L.mark('c', -0.5, -3.5, 0.2); L.items = L.items.filter(i => i.m !== 'hitch'); }
    L.grade = { bodies: TWO_MOONS };
  },
  separation(L) {
    country(L, { R: 26, land: { amp: 1, mtn: 900, from: 1000, to: 2400, hills: 20, mask: (x, z) => smooth((-z - 500) / 600) }, ground: { a: 'stubble', b: 'dirt', tintA: 0xd8c090, mask: near(0, 0, 12, 8) }, grass: DRY });
    L.cluster(0, 4).look(0, 60, -1500);
    L.put('wagon', -7, -2, { ry: PI + 0.2 }); L.put('wagon2', -11, 6, { ry: PI + 0.3 });
    L.put('mapTable', -4, -1); L.put('crates', -5, 3, 0.4); L.put('sacks', -9, -7); L.put('woodpile', -14, -6, { s: 1.4 });
    L.put('pump', 8, -6, -0.6); L.put('trough', 11, -3, W_); L.put('barrels', 10, -9);
    L.put('store3', 26, 6, W_); L.put('cabin', 24, 22, -2); L.put('waterTower', 30, -24, { solid: false });
    L.mark('b', 3, -10, 0.3);
    for (let i = 0; i < 8; i++) L.beast(i % 3 ? 'mule' : 'mule2', -4 + (i % 4) * 3.2 + L.r(), -15 - (i >> 2) * 4, L.r() * 6, { graze: i % 2 });
    for (let i = 0; i < 4; i++) L.put('fence', -8 + i * 6, -24);
    L.beast('dog', 6, 8, 2).beast('dog2', 7.5, 9, 4).beast('goat', -3, 10, 1, { graze: 1 }).beast('goat', -1.5, 12, 3, { graze: 1 });
    L.put('campfire', 3, 11);
    L.spots(-3, -1, 6.5, -5, 5.5, 7).ends(0, 16, -2, -20);
    L.put('signpost', 1, -22);
    woods(L, ['acacia', 'oak'], 24, 40, 160); L.scatter(['boulder', 'shrub'], 30, [-80, 80, -80, 80], { skip: (x, z) => Math.hypot(x, z) < 28 });
    L.grade = { bodies: TWO_MOONS };
  },
  waterhole(L) {
    const pond = (x, z) => Math.hypot(x, z + 16);
    country(L, { R: 24, land: { amp: 1, mtn: 900, from: 800, hills: 25, mask: (x, z) => smooth((-z - 400) / 600), shape: (x, z, h) => h - 2.5 * (1 - smooth((pond(x, z) - 6) / 5)) }, ground: { a: 'stubble', b: 'turf', tintA: 0xd8c090, mask: near(0, -16, 18, 8) } });
    L.water = { y: -1, x: 0, z: -16, w: 30, d: 30, color: 0x10302a, shallow: 0x3a6a50, wave: 0.02, chop: 0.2 };
    L.cluster(0, 0).look(0, 2, -20);
    L.put('brush', -0.6, -2.8, { solid: false, s: 0.7 }); L.put('bush', -2.6, -3.4, { solid: false, s: 0.6 }); L.put('bush', 1.2, -3.8, { solid: false, s: 0.5 }); L.mark('a', -0.8, -0.9, PI); L.mark('b', -3.6, 0.2, PI - 0.6);
    L.cams = { rite: [[3.4, 2.0, 1.6], [-1, 0.9, -2.6]] };
    for (let i = 0; i < 30; i++) { const a = i * 0.21; if (Math.abs(a - 1.57) < 0.3) continue; L.put(i % 3 ? 'reeds' : 'bush', Math.cos(a) * 10.5, -16 + Math.sin(a) * 10.5, { ry: a, many: true, solid: false }); }
    for (let i = 0; i < 9; i++) { const a = 2.4 + i * 0.4; L.put(i % 2 ? 'oak' : 'acacia', Math.cos(a) * 15, -16 + Math.sin(a) * 15, { ry: a, s: 0.9 }); }
    L.put('wagon', -8, 10, PI + 0.3); L.put('wagon2', -12, 18, PI + 0.3);
    L.beast('dog', 1, -5, 0.5).beast('mule', -5, 6, 2.8, { graze: 1 }).beast('mule2', 7, 8, 3.5, { graze: 1 });
    L.scatter(['boulder', 'shrub', 'slab'], 30, [-80, 80, -80, 80], { skip: (x, z) => Math.hypot(x, z + 8) < 26 });
    L.grade = { bodies: TWO_MOONS };
  },
  gorge(L) {
    // a ledge above a steep drop, with the way down ahead
    const drop = (x, z) => { const t = Math.max(0, -z - 4); return 60 * (1 - Math.exp(-t * 0.6 * smooth(t / 10) / 60)); };
    country(L, { R: 20, grass: false, land: { amp: 1.5, freq: 0.05, flat: [0, 2, 10, 10], mtn: 900, from: 200, range: 'karakoram', hills: 30, base: (x, z) => -drop(x, z) + smooth((Math.abs(x) - 25) / 50) * 60 * (0.6 + fbm(x * 0.02, z * 0.02, 3)) }, ground: { a: 'scree', b: 'dirt', cap: 250, inner: 70, tintA: 0xd8c8b8, mask: (x, z) => 1 - smooth((Math.abs(x - 1 - Math.sin((z + 10) * 0.05) * 4 * smooth((-z - 30) / 20)) - 3) / 3) } });
    L.cluster(0, 0).look(0, -20, -200);
    L.put('pine', -7, 3, { s: 0.6 }); L.put('ropeCoil', -2.6, -0.8, { solid: false });
    L.put('wagon', 1, -9, { ry: PI, tag: 'lower', solid: false }); L.lower = { x: 1, z0: -8, z1: -18 };
    L.mark('a', -0.8, -2.6, PI - 0.3); L.mark('b', -3.8, -1.5, PI - 0.8);
    L.cams = { reveal: [[4, 6, 9], [0, -12, -70]] };
    L.scatter(['rock1', 'rock2', 'rock3', 'rock4'], 50, [-50, 50, -70, 40], { s0: 0.6, s1: 2, skip: (x, z) => Math.abs(x) < 18 && z > -50 && z < 16 });
    L.scatter('stones', 20, [-20, 20, -30, 20], { ghost: 1, skip: x => Math.abs(x - 1) < 4 });
    L.scatter('pine', 50, [-120, 120, -300, -60], { s0: 1, s1: 1.8 });
    for (const [x, z, s] of [[-40, -60, 1.5], [45, -90, 2], [-60, -160, 2.5]]) L.put('cragSpire', x, z, { s, solid: false, dy: -4 });
  },
  valley(L, o) {
    const river = z => 48 + Math.sin(z * 0.02) * 10;
    const wild = o.v === 'wild';
    const yard = near(-8, -8, 9, 6), field = (x, z) => 1 - smooth(Math.max(Math.abs(x - 16) - 10, Math.abs(z + 14) - 11) / 2);
    country(L, { R: 30, land: { amp: 1.2, flat: [0, 0, 34, 30], mtn: 900, from: 400, to: 1600, hills: 40, mask: (x, z) => 0.35 + 0.65 * smooth((Math.abs(x) - 200) / 500) },
      ground: { a: 'turf', b: 'dirt', inner: 80, cap: 260, mask: wild ? () => 0 : (x, z) => Math.max(yard(x, z), field(x, z)) }, grass: { tall: 0.5 } });
    const hills0 = L.height;
    L.height = (x, z) => { const h = hills0(x, z), d = Math.abs(x - river(z)), k = 1 - smooth((d - 6) / 8), bank = Math.max(h, 0.3) * (1 - smooth((d - 14) / 30)) + h * smooth((d - 14) / 30); return bank * (1 - k) - 4 * k; };
    L.water = { y: -1.8, x: 48, z: 0, w: 30, d: 1600, course: river, color: 0x0c2a30, shallow: 0x2a5a60, wave: 0.05, chop: 0.3, flow: [0, 1.5] };
    L.cluster(0, 4).look(-150, 250, -1500);
    // Mount Hope
    L.put('crag', -250, -1700, { s: 5, y: -20, solid: false }); L.put('crag2', 900, -1900, { s: 4, y: -20, ry: 2, solid: false });
    L.cams = { reveal: [[-14, 9, 22], [60, 10, -200]] };
    const keep = (x, z) => Math.abs(x - river(z)) < 16 || (x > 0 && x < 40 && z > -60 && z < 45);
    woods(L, ['oak', 'elm', 'pine'], 80, 45, 180, { skip: keep }); farWoods(L, 'farFir', 220, 170);
    for (let i = 0; i < 40; i++) { const z = -80 + i * 4; L.put('reeds', river(z) - 10.5, z, { many: true, solid: false, ry: i }); }
    L.grade = { bodies: TWO_MOONS };
    if (wild) {
      L.put('wagon', -6, 12, PI - 0.3); L.put('wagon2', -10, 20, PI - 0.3);
      L.beast('mule', -3, 14, 2, { graze: 1 }).beast('mule2', 6, 12, 4, { graze: 1 }).beast('dog', 3, 0, 3);
      L.scatter(['bush', 'rock1'], 20, [-40, 30, -40, 40], { ghost: 1, skip: (x, z) => Math.hypot(x, z) < 14 });
      return;
    }
    L.put('homestead', -12, -16, 0.3); L.emit('chimney', -15, 7, -18, 1.2);
    L.put('windmill', -22, 6, 0.8); L.put('sails', -22 + Math.sin(0.8) * 0.7, 6 + Math.cos(0.8) * 0.7, { y: 10.25, ry: 0.8, tag: 'spin', solid: false });
    for (const [x, z] of [[11, -20], [21, -20], [11, -8], [21, -8]]) L.put('cornfield', x, z, { solid: false });
    for (let i = 0; i < 4; i++) L.put('fence', 5, -24 + i * 6, E);
    L.put('posts', 12, -1.5); L.put('treadmill', 14, 16); L.put('adobeWall', -22, -6, E); L.put('trough', -18, 10, 0.5);
    L.put('wagon', -2, -22, 1.2); L.put('woodpile', -4, -12, 0.3); L.put('haystack', 24, 8); L.put('haybale', 20, 12);
    L.spots(12, 0.5, -19, 7, -19.5, -6).ends(0, 14, 4, 28);
    L.mark('b', 9, 12, -1.2); L.arena = [0, 14];
    L.beast('mule', 14, 13.6, E, { graze: 0 }).beast('mule2', 18, 20, 2, { graze: 1 }).beast('mule', 22, 16, 4, { graze: 1 }).beast('goat', -6, -4, 1, { graze: 1 }).beast('dog', -8, -8, 0.5);
    if (o.v === 'dragons') { L.beast('dragon', 22, -32, -2.0, { keep: 1 }).beast('dragon', 85, -60, -1.2, { graze: 1, s: 1.2, keep: 1 }); L.mark('b', 2.4, 3.4, W_); L.cams.dragon = [[11.5, 1.8, -29.5], [22, 2.0, -32.5]]; L.mark('end', 2, 16); }
    else {
      L.put('buckStone', 28, 24, { ry: -1.9, s: 1.2 });
      if (o.v === 'stone') {
        L.mark('a', 27.0, 22.3, yawTo(27.0, 22.3, 28, 24)); L.look(60, 10, 40);
        const g0 = L.grass.mask; L.grass.mask = (x, z) => (Math.hypot(x - 28, z - 23.5) < 2.2 ? 0.15 : g0(x, z));
        L.talkCams = [[[23.6, 1.5, 24.6], [27.5, 0.95, 23.2]], [[24.8, 1.2, 26.2], [27.6, 1.0, 23.4]]];
      }
    }
    if (o.v === 'raid') {
      L.mark('b', 1.3, 4, W_); L.mark('c', 2.2, 2.4, -1.2);
      L.put('wagon2', -10, 24, 1.4); L.put('campfire', -4, 22);
      L.beast('mule', -16, 26, 1).beast('mule2', -14, 29, 2).beast('mule', -18, 22, 0.5);
      L.cover = [[-6, 14], [6, 10], [-12, 0], [2, -6], [-2, 16]];
      L.cover.forEach(([x, z], i) => L.put(['haybale', 'crates', 'haystack', 'barrels', 'haybale'][i], x, z, { s: i === 2 ? 0.6 : 1.3, ry: i }));
      L.sneak = { who: 'raider', home: [-8, -9], tasks: [['Cut the picket line', -14, 24], ['Loose the lead mule', -17, 20], ['Spook the rest of the team', -6, 27]], routes: [[[-10, 10], [0, 12]], [[-12, 18], [-2, 20]], [[4, 0], [-8, 2]]] };
    }
  },

  // ------------------------------------------------------------ Tertius
  boondock(L) {
    country(L, { R: 28, land: { amp: 1, mtn: 600, from: 600, hills: 50 }, ground: { a: 'turf', b: 'gravel', mask: (x, z) => Math.max(near(0, 0, 8)(x, z), 1 - smooth((Math.abs(x) - 2.5) / 2)) } });
    L.cluster(0, 4).look(0, 12, -40);
    L.put('lodge', 0, -30);
    L.put('habitat', -22, -10, E); L.put('habitat', 22, -14, W_); L.put('roofCottage', 22, 12, W_); L.put('habitat', -22, 16, E);
    L.put('yachtParked', 70, -120, { ry: -0.7, s: 1.5, solid: false }); L.put('landingpad', 70, -120, { solid: false });
    L.put('gormtree', -40, -40); L.put('gormtree', 40, -50, 2); L.put('gormtree', -45, 30, 4); L.put('gormtree', 48, 20, 1);
    L.put('cargo', 8, -14, 0.4); L.put('cargo', 9.5, -12.5); L.put('skimmer', -10, -14, { y: 0.8, ry: 0.5 }); L.put('flowers', 6, -18); L.put('flowers', -6, -18); L.put('lamp', 12, -22);
    L.put('lamp', -5, -8); L.put('lamp', 5, 12); L.put('bench', 8, 6, W_);
    L.mark('far', 1, -18, 0);
    woods(L, ['jungle', 'elm', 'oak', 'gormtree'], 50, 50, 180, { skip: (x, z) => Math.hypot(x - 70, z + 120) < 40 }); farWoods(L);
    L.scatter(['fern', 'bush', 'flameplant'], 40, [-40, 40, -40, 40], { ghost: 1, skip: (x, z) => Math.hypot(x, z) < 14 || Math.abs(x) < 5 });
    streetFolk(L, 6, ['colonist', 'settler2', 'settler'], 14, 20);
    L.grade = { bodies: [[-1.9, 0.45, 0.1, [0.8, 0.8, 0.9], 0]] };
  },
  atrium(L, o) {
    const court = (x, z) => 1 - smooth((Math.max(Math.abs(x), Math.abs(z)) - 13) / 1);
    country(L, { R: 20, land: { amp: 0, hills: 40, from: 300 }, ground: { a: 'turf', b: 'tiles', mask: court }, grass: { tall: 0.3 } });
    L.cluster(0, 9).look(0, 4, -20);
    L.put('villa', 0, -22); L.put('villa', -22, 0, E); L.put('villa', 22, 0, W_);
    L.put('fountain', 0, -3, { s: 0.8 });
    for (let i = -1; i <= 1; i++) L.put('gardenWall', i * 8, 21, PI);
    for (const [x, z] of [[-10, -11], [10, -11], [-10, 12], [10, 12]]) { L.put('flowers', x, z, x * z > 0 ? 0.7 : -0.7); L.put('olive', x * 1.2, z * 1.2, { s: 0.9 }); }
    L.put('statue', -11, -2, E); L.put('statue', 11, -2, W_);
    L.spots(-8, -6, 4, 18.5, 8, -8).ends(0, 16, 0, 2);
    L.mark('d', 3.5, 1.5, -0.5); L.mark('e', -4, 6, 1.2);
    if (o.mood === 'lamp') { L.mark('d', 0.8, 7.5, 0); L.mark('b', 1.2, 9, W_); L.put('supper', 0, 7.2, { solid: false }); }
    for (const [x, z] of [[-6, 4], [6, 4], [-6, -10], [6, -10]]) L.put('brazier', x, z);
    L.put('bench', -6, 14, PI); L.put('bench', 7, 14, PI);
    for (let i = 0; i < 10; i++) { const a = i * 0.63; L.put('gormtree', Math.cos(a) * 50, Math.sin(a) * 50, { ry: a, s: 1.2 + (i % 3) * 0.3, solid: false }); }
    woods(L, ['jungle', 'elm'], 40, 60, 160); farWoods(L);
  },

  // ------------------------------------------------------------ 1916
  smalltown(L, o) {
    country(L, { R: 30, land: { amp: 0.5, flat: [0, 0, 60, 40], hills: 30, from: 300 }, ground: { a: 'turf', b: 'dirt', mask: x => 1 - smooth((Math.abs(x) - 9) / 3) } });
    L.area(-9, 9, -40, 30).cluster(0, 0).look(0, 6, -100);
    L.put('smithy', 16, -8, { ry: W_, solid: false }); L.solid(18, -8, [3, 4.5]);
    L.put('forge', 11.5, -8, { ry: W_, solid: false }); L.solid(12, -8, [1, 1.8]);
    L.mark('forge', 9.6, -6.6, -1.9);
    L.put('modelT', 7, -12.5, { ry: 0.3 });
    L.mark('byCar', 6.2, -9.2, 2.6); L.riteAt = { engine: { x: 7.8, z: -9.9, yaw: PI + 0.3 } };
    L.cams = { engine: [[4.2, 1.8, -7.2], [7.6, 1, -10.6]] };
    row(L, STORES, 12.5, -80, 60, 3, { skip: (s, z) => s > 0 && z > -18 && z < 2 });
    for (let z = -80; z < 60; z += 24) L.put('telegraph', -10, z, E);
    L.put('hitch', -9, 4, E); L.put('barrels', -9.5, -14); L.put('wagonOpen', -7, 18, 0.1); L.put('tourer', 7, 14, PI); L.put('waterTower', 30, -80, { solid: false }); L.put('mailbox', -9.5, -4, E);
    L.beast('mule', -7.5, 4, 1.5).beast('dog2', 4, 8, 3, { walk: 1 });
    streetFolk(L, 7, ['townsman', 'townswoman', 'settler'], 9, 36);
    woods(L, ['oak', 'elm'], 60, 40, 160, { skip: x => Math.abs(x) < 30 }); farWoods(L);
  },
  kc(L, o) {
    flat(L, 'cobble', { b: 'paving', mask: x => smooth((Math.abs(x) - 8) / 0.6), inner: 50, innerZ: 100 });
    street(L, BLOCKS, 11, 40, { gap: 0.5 });
    L.items = L.items.filter(i => !(i.x < 0 && Math.abs(i.z + 10) < 16)); L.solids = L.solids.filter(s => !(s.x < 0 && Math.abs(s.z + 10) < 16));
    L.put('block2', -20, -10, E);
    for (const s of [-0.75, 0.75]) L.box('metal', -3 + s, 0, -40, 0.08, 0.04, 400);
    L.put('streetcar', -3, -34);
    lamps(L, 8.6, -100, 50, 18, 'lamp');
    L.put('tourer', 6.5, -14, PI); L.put('modelT', 6.5, 10, PI); L.put('tourer', -6.8, 18); L.put('wagonOpen', 6.8, -28, PI);
    L.put('mailbox', 9.5, 4, W_); L.put('noticeBoard', -10.5, 8, E); L.put('bench', 10, -6, W_);
    L.put('coaster', 60, -330, { s: 1.6, ry: 0.3, solid: false });
    skyline(L, 30, 90, 260, ['block4', 'block2'], { s0: 1.2, s1: 2.2 });
    L.items = L.items.filter(i => !(i.many && Math.abs(i.x) < 40));
    L.spots(4, -24, 8.3, 4).ends(0, 18, -6, 22);
    L.mark('s1', 4, -24, PI + 0.2);
    if (o.mood !== 'rain') streetFolk(L, 12, ['townsman', 'townswoman', 'townsman', o.mood === 'overcast' || o.mood === 'dusk' ? 'soldier' : 'townsman'], 11, 40);
    else streetFolk(L, 4, ['townsman'], 11, 40);
  },

  // ------------------------------------------------------------ France
  trench(L) {
    L.height = (x, z) => (Math.abs(x) < 3.4 ? 0 : 2.0 + fbm(x * 0.1, z * 0.1, 2) * 0.8 * smooth((Math.abs(x) - 5) / 6));
    L.ground = { a: 'mud', b: 'mud', inner: 20, innerZ: 50, n: 200, gloss: 0.12, mask: (x, z) => smooth((fbm(x * 0.3, z * 0.3, 4) - 0.5) * 4) };
    L.area(-1.6, 1.6, -20, 20).look(0, 3, -60);
    for (let z = -45; z <= 45; z += 6) for (const s of [-1, 1]) {
      if (s > 0 && z === -9) L.put('dugout', 2.3, z, { ry: W_, y: 0, solid: false });
      else L.put('revetment', s * 2.2, z, { ry: -s * E, y: 0, solid: false });
    }
    for (let z = -40; z <= 40; z += 4.2) L.put('duckboard', 0, z, { solid: false, many: true });
    L.mark('a', -0.6, 0.8, PI - 0.4); L.mark('b', 0.5, -1.2, -0.3); L.mark('c', -0.9, -2.6, 0.3); L.mark('d', 0.9, -3.4, -0.4);
    L.light(1.2, 1.8, -9, 0xffa050, 10, 12, true); L.light(0, 2.2, 1.5, 0xffb070, 6, 10, true); L.light(0, 12, -20, 0x8098d0, 30, 40);
    L.put('crates', 1.3, 6, { s: 0.7 }); L.put('sandbags', -1.4, -8, { ry: E, s: 0.7, solid: false }); L.put('barrels', -1.4, 10, { s: 0.8 });
    for (let i = 0; i < 6; i++) L.crowd.push({ x: (i % 2 ? 1 : -1) * 1.1, z: -10 - i * 4 + (i > 3 ? 30 : 0), yaw: i % 2 ? W_ : E, body: 'trench', dye: 0x6e6446, clip: ['hunker', 'stand', 'listen'][i % 3] });
    L.scatter(['charred', 'wire', 'hedgehog'], 40, [-80, 80, -80, 80], { skip: x => Math.abs(x) < 8 });
    L.emit('smoke', 60, 3, -80, 4); L.emit('smoke', -70, 3, -40, 4);
    L.extras.push({ k: 'barrage' });
  },
  noman(L) {
    country(L, { R: 20, grass: false, land: { amp: 0.8, freq: 0.08, flat: [0, 0, 5, 6], hills: 10, from: 300 }, ground: { a: 'mud', b: 'mud', gloss: 0.12, tintB: 0x807060, mask: (x, z) => smooth((fbm(x * 0.15, z * 0.15, 4) - 0.55) * 5) } });
    L.cluster(0, 0).look(0, 10, -100);
    L.mark('a', -1, 0.5, PI - 0.9); L.mark('c', 1.2, -1.2, -0.8);
    L.riteAt = { rope: { x: 0.6, z: -0.2, yaw: 2.2 } }; L.drag = { who: 'dinkowski', to: [-6.5, 4] };
    L.put('crater', 8, -6, { solid: false }); L.put('crater', -11, 6.5, { solid: false, s: 0.8 });
    for (let i = -4; i <= 4; i++) if (i) L.put('wire', i * 6.2, -12 - (i & 1), { ry: i * 0.05 });
    L.scatter(['charred', 'hedgehog', 'stump'], 40, [-70, 70, -70, 70], { skip: (x, z) => Math.hypot(x, z) < 12 });
    L.scatter('crater', 14, [-70, 70, -70, 70], { ghost: 1, skip: (x, z) => Math.hypot(x, z) < 16 });
    L.light(0, 14, -10, 0x90a8e0, 30, 40);
    L.emit('smoke', 40, 0, -90, 4); L.emit('smoke', -50, 0, -70, 3);
    L.extras.push({ k: 'barrage' });
  },
  void(L) {
    L.area(-10, 10, -10, 10).cluster(0, 0).look(0, 10, -50);
    L.mark('a', 0, 0, 0.3);
    L.void = true;
    L.extras.push({ k: 'disc', r: 6 });
  },
};

function interior(L, id) {
  const R = ROOMS[id];
  L.indoor = true; L.room = R; L.items.push({ m: 'r_' + id, x: 0, y: 0, z: 0, ry: 0, s: 1, room: true });
  const [hw, hd] = R.room; L.area(-hw + 0.3, hw - 0.3, -hd + 0.3, hd - 0.3);
  for (const [x, z, w, d, a] of R.solid || []) L.solid(x, z, [w, d], 1, a);
  for (const [n, [x, y, z, yaw]] of Object.entries(R.marks)) L.marks[n] = { x, y, z, yaw: yaw ?? 0 };
  for (const [x, y, z, c, i, f] of R.lights || []) L.light(x, y, z, c, i, Math.max(8, Math.min(30, Math.sqrt(i) * 5)), !!f);
  for (const [k, x, y, z, s] of R.fx || []) L.emit(k === 'fire' ? 'hearth' : k, x, y, z, s);
  L.floors = R.steps || [];
  const a = L.marks.a, b = L.marks.b || a; L.cx = (a.x + b.x) / 2; L.cz = (a.z + b.z) / 2;
  L.look(0, 1.5, -hd);
  L.cams = R.cams; L.bedCams = R.bedCams; L.cover = R.cover;
  (R.seats || []).forEach(([x, y, z, yaw], i) => L.crowd.push({ x, y, z, yaw, clip: 'seated', keep: true, body: ['settler', 'colonist', 'trader', 'settler2'][i % 4] }));
  if (id === 'poolhall') { L.riteAt = { pool: { x: -1.95, z: -1.2, yaw: W_ } }; L.cams = { ...L.cams, pool: [[-0.6, 2.3, -4.3], [-2.6, 0.9, -1.3]] }; }
  if (id === 'bridge') L.cams = { mend: [[-1.0, 2.5, 2.9], [-3.2, 0.8, 0.5]] };
  if (id === 'mars') L.cams = { song: [[0.6, 1.5, 2.0], [1.9, 1.2, -0.2]] };
  if (id === 'ward') {
    const t = (n, label) => [label, L.marks[n].x, L.marks[n].z];
    L.sneak = { who: 'tech1', tasks: [t('t1', 'Unplug the bedside recorder'), t('t2', 'Unplug the wall monitor'), t('t3', 'Unplug the archive link')], routes: [[[-1, 5], [6, 8]], [[-6, -5], [1, -4]], [[0, -12], [6, -11]]] };
  }
}

export const SETS = [...Object.keys(S), ...Object.keys(ROOMS), ...new Set(Object.values(COURSES).map(c => c.set))];

// o: { course, len, mood, v }
export function buildLayout(id, o = {}) {
  const L = new Layout(id, o);
  if (o.course && COURSES[o.course]) buildCourse(L, o.course, o);
  else if (ROOMS[id]) interior(L, id);
  else if (S[id]) S[id](L, o);
  else {
    const c = Object.keys(COURSES).find(k => COURSES[k].set === id);
    if (!c) throw new Error(`Unknown set ${id}`);
    buildCourse(L, c, { ...o, len: o.len || 200 });
  }
  return L.finish();
}
