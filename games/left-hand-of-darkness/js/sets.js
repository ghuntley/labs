// Every place in the story. Interiors come from Blender; exteriors are laid out here.
import { Layout, land, yawTo, fbm } from './world.js';
import { ROOMS } from './rooms.js';
import { smooth, clamp } from './util.js';
import { COURSES, buildCourse } from './courses.js';

const PI = Math.PI, E = PI / 2, W_ = -PI / 2;
const HOUSES = ['house1', 'house2', 'house3', 'house4'];
const DEPTH = { house1: 5, house2: 6, house3: 4.5, house4: 7, cottage: 4, cottage2: 5.5, block1: 9, block2: 11, block3: 7, lodge1: 3, lodge2: 7 };
const WIDTH = { house1: 8, house2: 10, house3: 7, house4: 12, cottage: 6, cottage2: 7, block1: 14, block2: 18, block3: 12, lodge1: 5, lodge2: 8 };
const DYES = [0x8a2a24, 0x2e4a6a, 0x3a5a3a, 0xb08a30, 0x5a3a5a, 0x7a5a3a, 0xc8c0b0];

// A row of buildings facing a street that runs along z.
function row(L, list, x, z0, z1, gap = 2, o = {}) {
  for (const s of o.side ? [o.side] : [-1, 1]) {
    let z = z0 + L.r() * 3;
    while (z < z1) {
      const m = L.r.pick(list), w = WIDTH[m] || 8, d = DEPTH[m] || 5;
      if (!(o.skip && o.skip(s, z + w / 2))) {
        L.put(m, s * (x + d), z + w / 2, { ry: s > 0 ? W_ : E, y: o.y });
        if (o.smoke && L.r() < 0.3) L.emit('chimney', s * (x + d), L.height(s * (x + d), z) + (o.smoke || 14), z + w / 2, 1.5);
      }
      z += w + gap + L.r() * gap;
    }
  }
}
const flat = (L, a, o = {}) => { L.ground = { a, b: o.b || a, inner: 60, ...o }; };
const skyline = (L, n, r0, r1, list = ['tower1', 'tower2', 'house4', 'house2'], o = {}) => {
  for (let i = 0; i < n; i++) {
    const a = L.r.range(o.a0 ?? 0, o.a1 ?? PI * 2), d = L.r.range(r0, r1), x = (o.x || 0) + Math.cos(a) * d, z = (o.z || 0) + Math.sin(a) * d;
    L.put(L.r.pick(list), x, z, { ry: L.r() * 6, s: L.r.range(o.s0 ?? 1, o.s1 ?? 1.5), solid: false, many: true });
  }
};
const lamps = (L, x, z0, z1, step, m = 'lantern') => { for (let z = z0; z <= z1; z += step) for (const s of [-1, 1]) L.put(m, s * x, z + (s > 0 ? step / 2 : 0), { ry: s > 0 ? W_ : E }); };

function country(L, o) {
  const R = o.R || 30;
  L.area(-R, R, -R, R);
  L.height = land({ amp: 2, flat: [0, 0, R * 0.6, 30], seed: L.seed % 50, mtn: 500, from: 250, to: 1400, hills: 60, ...o.land });
  L.ground = { a: 'snow', b: 'drift', inner: R + 30, ...o.ground };
  if (o.green) L.green = true; else L.snowy = true;
}

const S = {
  // ------------------------------------------------------------ Erhenrang
  street(L, o) {
    flat(L, o.snow ? 'trodden' : 'cobble', { b: o.snow ? 'snow' : 'flag', mask: x => smooth((Math.abs(x) - 5) / 3), inner: 40, innerZ: 130, cz: -50 });
    if (o.snow) L.snowy = true;
    L.area(-7, 7, -150, 30).cluster(0, 0).look(0, 20, -160);
    row(L, HOUSES, 9, -190, 50, 1, { smoke: 16 });
    lamps(L, 7.6, -170, 40, 16);
    L.put('remny', 14, -215, { s: 1.3, solid: false }); L.put('gatehouse', 0, -185, { solid: false });
    skyline(L, 26, 60, 160, undefined, { z: -60 });
    for (let z = -160; z < 30; z += 12) for (const s of [-1, 1]) {
      if (o.parade) { L.put(z % 24 ? 'pennant' : 'standard', s * 6.6, z, { ry: s * E, tint: z % 24 ? undefined : L.r.pick(DYES), solid: false }); }
      else if (L.r() < 0.4) L.put(L.r.pick(['barrels', 'crates', 'cart', 'sacks']), s * 7.8, z + 5, { ry: L.r() * 3 });
    }
    L.spots(-6.5, -14, 5, 8, 5.6, -24, 6.2, -25).ends(0, 14, -7, -34);
    L.marks.s3.yaw = yawTo(5.6, -24, 6.2, -25); L.marks.s4.yaw = yawTo(6.2, -25, 5.6, -24);
    if (!o.parade) { L.put('car', 5.5, 6, { ry: 0.1 }); L.put('bush', 7.5, -27); L.put('noticeBoard', -7.6, -14, E); L.box('mud', 6.8, -0.05, -25, 3, 0.1, 8); }
    if (!o.parade) L.folk(10, -6, 6, -60, 20, { walk: 1 });
  },
  port(L) {
    L.height = (x, z) => (z < -34 ? -8 : 0) ;
    flat(L, 'flag', { b: 'cobble', mask: (x, z) => smooth((z + 20) / 10), inner: 70 });
    L.water = { y: -3, color: 0x101c22, shallow: 0x2a3a40, wave: 0.08, chop: 0.8, flow: [1.5, 0] };
    L.area(-26, 26, -30, 22).cluster(0, -6).look(0, 16, -30);
    for (let x = -90; x <= 90; x += 20) L.put('quay', x, -34, { ry: PI, y: 0, solid: false });
    L.put('greatArch', 0, -26, { solid: false });
    for (const s of [-1, 1]) L.solid(s * 13, -26, [5, 3.6]);
    L.put('keystone', 0, -26, { tag: 'keystone', solid: false });
    L.mark('top', -2.2, -26 + 4.7, E, 22.55); L.mark('top2', 2.2, -26 + 4.7, W_, 22.55);
    L.cams = { arch: [[14, 8, 10], [0, 19, -26]] };
    L.put('dais', -14, -12, { ry: 0.5 });
    L.put('oldBridge', 150, -90, { ry: E, y: -9, s: 1.1, solid: false });
    for (let i = 0; i < 12; i++) { const x = (i < 6 ? -1 : 1) * (8 + (i % 6) * 3.2); L.put('standard', x, -18 + (i % 2), { tint: DYES[i % 7] }); }
    for (let i = 0; i < 8; i++) L.put('serem', -70 + i * 20 + (i > 3 ? 20 : 0), -31, { s: 1.1 });
    L.put('launch', -40, -48, { y: -3.6, ry: 1.4, solid: false }); L.put('launch', 45, -60, { y: -3.6, ry: 1.8, solid: false });
    for (let x = -80; x <= 80; x += 13) L.put(L.r.pick(HOUSES), x, 34 + L.r() * 4, { ry: PI });
    for (let x = -200; x <= 200; x += 16) L.put(L.r.pick([...HOUSES, 'tower1']), x, -170 - L.r() * 20, { y: 0, s: 1.4, solid: false, many: true });
    L.box('castle', 0, -8, -260, 900, 8, 200, { tile: 8 });
    L.put('remny', -50, 60, { s: 1.4, solid: false });
    L.spots(18, -29, -16, -28).ends(0, 16, 0, 20);
    L.folk(46, -24, 24, -16, 14, { at: [0, -26] });
  },
  palace(L, o) {
    flat(L, 'paving', { b: o.snow || o.mood === 'moon' || o.mood === 'snow' ? 'snow' : 'grass', mask: (x, z) => smooth((Math.min(Math.abs(x), Math.abs(z + 4)) - 3) / 2), inner: 70 });
    L.snowy = o.mood !== 'overcast';
    L.area(-30, 30, -34, 30).cluster(0, 6).look(0, 25, -90);
    L.put('royalHouse', 0, -80, { solid: false });
    for (let x = -60; x <= 60; x += 20) if (x) L.put('palaceWall', x, -42); L.put('gatehouse', 0, -42, { solid: [12, 3] });
    // the walled garden of the Corner Red Dwelling
    L.put('redHouse', 30, -14, { ry: W_ });
    L.put('gardenWall', 12, -14, { ry: W_, solid: false }); for (const s of [-1, 1]) L.solid(12, -14 + s * 5.2, [0.5, 3.6]);
    for (const s of [-1, 1]) L.put('wallRun', 18, -14 + s * 8.6);
    L.put('lantern', 13.4, -16.6); L.put('bench', 20, -7.2, PI); L.put('hedge', 21, -6.2); L.put('hedge', 15.5, -6.2);
    L.light(17, 4, -12, 0x90a8e0, 8, 14);
    L.put('pool', 18, -18); L.put('serem', 20, -21, { s: 0.9 }); L.put(L.snowy ? 'vate' : 'serem', 15, -21, { s: 0.6 });
    L.mark('garden', 17, -12.5, W_); L.mark('garden2', 15.6, -12.2, E);
    L.spots(-8, -30, 10.5, -10).ends(0, 26, 0, -30);
    L.put('noticeBoard', 11.2, -8.5, W_);
    L.put('tower1', -26, -20); L.put('house2', -30, 6, E); L.put('house4', -28, 26, E); L.put('tower2', 34, 14);
    L.put('house1', 24, 16, W_);
    L.scatter(['vate'], 14, [-30, 30, -38, 30], { skip: (x, z) => Math.abs(x) < 10 || Math.abs(z + 4) < 5 || (x > 10 && z < -4 && z > -24) });
    for (const z of [-24, -6, 12, 24]) for (const s of [-1, 1]) L.put('brazier', s * 4.5, z);
    for (const z of [-30, -18, 4, 18]) { L.put('hedge', -7, z, E); if (z > 0) L.put('hedge', 7, z, E); }
    for (const z of [-12, 8]) L.put('bench', -6, z, E);
    skyline(L, 20, 70, 150);
    L.folk(5, -3, 3, -30, 20, { f: { body: 'guard', dye: 0x6a1a1a } });
  },
  rer(L) {
    country(L, { R: 34, green: 1, land: { amp: 0.5, mtn: 1100, from: 1200, to: 2800, span: 4500, range: 'karakoram', mask: x => smooth((-x - 300) / 900), hills: 10 }, ground: { a: 'mud', b: 'cobble', cap: 500, tintA: 0xb0a090 } });
    L.cluster(0, 0).look(40, 60, -160);
    L.put('unpalace', 50, -170, { s: 1.3, solid: false });
    const P = [[-18, -14, 0.4], [16, -18, -0.5], [-20, 12, 1.9], [20, 10, -1.8], [-4, -30, 0.2], [30, -4, -1.2], [-32, -4, 1.4], [8, 26, 2.8], [-14, 30, 2.6]];
    for (const [x, z, r] of P) L.put('rerHouse', x, z, r);
    L.put('tunnel', -8, 14, { ry: 0.3, solid: false }); L.put('tunnel', 10, -6, { ry: 1.3, solid: false });
    L.spots(-12, -9, 6, -12).ends(0, 8, 4, 30); L.marks.end.z = 20; L.marks.end.x = -2;
    L.put('barrels', -11, -12); L.put('cart', 8, 8, 0.7); L.put('well', -6, -6); L.put('stall', 12, 2, W_);
    for (let i = 0; i < 40; i++) { const a = L.r() * 6.28, d = L.r.range(45, 150); L.put('rerHouse', Math.cos(a) * d, Math.sin(a) * d, { ry: L.r() * 6, s: L.r.range(1, 1.6), solid: false, many: true }); }
    L.folk(8, -10, 10, -10, 14, { walk: 1 });
  },
  fastness(L) {
    // path winds north to a sunlit glade
    const path = z => Math.sin(z * 0.08) * 5;
    country(L, { R: 40, green: 1, land: { amp: 1.5, flat: [0, -22, 12, 20], mtn: 900, from: 500, base: (x, z) => -z * 0.06 }, ground: { a: 'needles', b: 'grass', tintB: 0x90b070, mask: (x, z) => 1 - smooth((Math.hypot(x, z + 22) - 13) / 6) } });
    L.grass = { color: 0x3a5a1c, tip: 0x8a9a40, tall: 0.55, mask: (x, z) => 1 - smooth((Math.hypot(x, z + 22) - 12) / 5) };
    L.area(-26, 26, -38, 34).cluster(path(10), 10).look(0, 4, -30);
    L.mark('glade', 1.5, -22, 0.3); L.mark('glade2', -9, -32, 1.2);
    L.spots(path(18) + 1.5, 18, path(2) - 2, 2, 8, 6, 9.6, 6.5, -9, 12).ends(path(30), 30, 0, -10);
    L.marks.s3.yaw = E; L.marks.s4.yaw = W_ + 0.4;
    L.keep = (x, z) => Math.abs(x - path(z)) < 6 || Math.hypot(x, z + 22) < 18;
    L.put('lodge1', 14, 16, W_); L.put('lodge2', -17, 0, E); L.put('lodge1', 16, -4, -1.9); L.put('hallOut', -26, -26, 1.2); L.put('hutOut', 20, -30, -0.8);
    L.put('chopBlock', -10, 11.5); L.put('woodpile', -12, 13, E); L.put('brazier', 9, 3.5);
    L.emit('chimney', -17, 12, 0, 1.5);
    L.scatter(['hemmen', 'hemmen2', 'hemmen'], 110, [-70, 70, -80, 70], { pad: 2.5, s0: 0.9, s1: 1.5 });
    L.scatter(['fern', 'fern', 'bush', 'tuftGrass'], 90, [-40, 40, -40, 40], { ghost: 1, pad: 0.3 });
    L.scatter(['rock1', 'log', 'stump'], 16, [-60, 60, -60, 60], { skip: (x, z) => Math.abs(x) < 24 && Math.abs(z) < 36 });
    L.scatter('farTree', 160, [-250, 250, -250, 250], { skip: (x, z) => Math.hypot(x, z) < 70, s0: 1.4, s1: 2.2, shadow: false });
    L.wood = true; L.extras.push({ k: 'shafts', n: 7, x: 0, z: 5, r: 22 });
  },
  heartwood(L) {
    country(L, { R: 26, green: 1, land: { amp: 1, mtn: 0, hills: 30 }, ground: { a: 'needles', b: 'grass', tintB: 0x90a080 } });
    L.grass = { color: 0x3a4a1c, tip: 0x7a8a40, tall: 0.35, mask: (x, z) => smooth((Math.hypot(x, z) - 5) / 6) * 0.7 };
    L.cluster(0, 14).look(0, 12, 0);
    L.put('greatHemmen', 0, 0, { s: 1 });
    L.spots(7, 6, -8, 3, 0, 9, 3, -8.5).ends(0, 20, 0, 12);
    L.light(3, 3, -8, 0xffd890, 12, 10); L.emit('sparkle', 3, 2, -7.5, 1, 0xffd890);
    L.keep = (x, z) => Math.hypot(x, z) < 13;
    L.scatter(['hemmen', 'hemmen2'], 90, [-70, 70, -70, 70], { pad: 3, s1: 1.6 });
    L.scatter(['fern', 'bush'], 50, [-30, 30, -30, 30], { ghost: 1, pad: 0.3 });
    L.wood = true; L.extras.push({ k: 'shafts', n: 8, x: 0, z: 0, r: 20 });
  },

  // ------------------------------------------------------------ country
  domain(L) {
    country(L, { R: 30, land: { mtn: 700, from: 300 }, ground: { a: 'snow', b: 'trodden', mask: (x, z) => 1 - smooth((Math.hypot(x, z) - 8) / 8) } });
    L.cluster(0, 0).look(0, 14, -26);
    L.put('keep', 0, -22); L.put('cottage', -18, -6, E); L.put('cottage2', 18, -2, W_); L.put('cottage', -16, 14, 2);
    for (const s of [-1, 1]) { L.put('brazier', s * 3.5, -12); L.put('standard', s * 6, -13, { tint: 0x6a2a2a }); }
    L.put('woodpile', -12, -8); L.put('sledgeOld', 10, -10, 0.6); L.put('well', 9, 8);
    L.scatter(['thore', 'thore2', 'vate'], 60, [-90, 90, -90, 90], { skip: (x, z) => Math.hypot(x, z) < 28 });
    L.folk(6, -8, 8, -10, -5, { at: [0, 0] });
  },
  village(L, o) {
    const night = o.mood === 'night';
    country(L, { R: 30, green: !night, land: { mtn: 600, from: 300, amp: 1.5 }, ground: night ? { a: 'snow', b: 'trodden', mask: x => 1 - smooth((Math.abs(x) - 3) / 3) } : { a: 'grass', b: 'mud', tintA: 0xa0b080, cap: 250, mask: (x, z) => Math.max(1 - smooth((Math.abs(x) - 2) / 2), 1 - smooth((Math.hypot(x, z) - 6) / 6)) } });
    if (!night) L.grass = { color: 0x4a5a24, tip: 0x9a9a50, tall: 0.4, mask: (x, z) => smooth((Math.abs(x) - 3) / 2) * smooth((Math.hypot(x, z) - 9) / 4) };
    L.cluster(0, 4).spots(-7, -4, 8, -10, -8, 12, 7, 8).ends(0, 24, 0, -26);
    row(L, ['cottage', 'cottage2'], 11, -34, 30, 6, { smoke: 10 });
    L.put('keep', 10, -60, { solid: false });
    L.put('woodpile', 10, -12, E); L.put('chopBlock', 9.5, -9); L.put('well', -4, -14); L.put('cart', 9, 12, 0.4); L.put('mapTable', 8.4, 8, W_);
    L.put('haystack', -22, 40); L.put('barn', 26, -44, 0.3);
    for (let i = 0; i < 4; i++) L.put('stoneWall', -40 + i * 8.2, 36);
    L.scatter(night ? ['thore', 'vate'] : ['hemmen2', 'serem', 'vate'], 70, [-120, 120, -120, 120], { skip: (x, z) => Math.abs(x) < 30 && Math.abs(z) < 45 });
    if (!night) L.folk(6, -6, 6, -20, 20, { walk: 1 });
    else {
      L.put('lantern', 5, -2); L.put('lantern', -5, 14);
      L.cover = [[-6, 4], [6, 6], [-6, -12], [6, -14], [9, 12], [-4, -14]];
      L.put('woodpile', -6, 4, 0.4); L.put('sacks', 6, 6); L.put('crates', -6, -12, 0.3); L.put('barrels', 6, -14);
      L.put('sacks', -9.5, 10); L.put('crates', -9.5, -8, 0.2);
    }
  },
  coast(L) {
    country(L, { R: 30, green: 1, land: { amp: 2, mtn: 400, range: 'fjord', from: 400, mask: x => smooth((-x) / 400), base: x => -smooth((x - 30) / 40) * 40 }, ground: { a: 'grass', b: 'mud', tintA: 0x98a878, mask: (x, z) => 1 - smooth((Math.hypot(x + 6, z) - 6) / 8) } });
    L.water = { y: -30, color: 0x1a2428, shallow: 0x3a4a50, wave: 0.4 };
    L.grass = { color: 0x4a5a2a, tip: 0x8a8a50, tall: 0.45, mask: (x, z) => smooth((Math.hypot(x + 6, z) - 8) / 5) * (x < 40 ? 1 : 0) };
    L.cluster(-4, 4).spots(-12, -6, 10, 10, 4, -12, 24, -2).ends(-4, 22, -6, 26).look(80, -10, 0);
    L.put('keep', -26, -22, 0.6); L.put('cottage', 6, -24); L.put('cottage2', -24, 14, E);
    L.put('stoneWall', 27, 8, E); L.put('stoneWall', 27, -12, E); L.put('cairn', 25, -5);
    L.scatter(['rock1', 'rock2', 'rock3'], 26, [-60, 40, -60, 60], { skip: (x, z) => x > -20 && x < 22 && z > -18 && z < 34 });
    L.scatter(['scrub', 'stones'], 40, [-40, 40, -40, 40], { ghost: 1 });
    L.scatter(['thore', 'serem'], 30, [-100, 0, -100, 100], { skip: (x, z) => Math.hypot(x, z) < 35 });
    for (let i = 0; i < 6; i++) L.emit('mist', 60 + i * 10, -22, -60 + i * 25, 6, 0xc0c8d0);
    L.folk(4, -10, 10, -10, 15, { f: { body: 'child' }, walk: 1 });
  },
  plains(L) {
    country(L, { R: 30, green: 1, land: { amp: 1.5, freq: 0.01, mtn: 900, from: 1200, to: 3000, span: 8000, hills: 15, mask: (x, z) => smooth((-z - 500) / 800) }, ground: { a: 'stubble', b: 'grass', tintA: 0xd0b080, cap: 300, mask: x => 0 } });
    L.grass = { color: 0x6a5a28, tip: 0xc8a860, tall: 0.5 };
    L.cluster(0, 0).look(0, 60, -1500);
    L.put('cottage', -16, -14, 0.5); L.put('haystack', 10, -12); L.put('haystack', 16, -20); L.put('cairn', 4, -5); L.put('serem', -8, -8, { s: 1.3 });
    for (let i = 0; i < 6; i++) L.put('fence', -20 + i * 6, 10);
  },
  harbor(L) {
    L.height = (x, z) => (z < -20 ? -6 : Math.max(0, z - 10) * 0.12) + smooth((Math.hypot(x, z) - 150) / 600) * (z > -20 ? 200 * fbm(x * 0.004, z * 0.004, 4) : 0);
    flat(L, 'cobble', { b: 'flag', inner: 60 });
    L.water = { y: -1.6, color: 0x0a141c, shallow: 0x1a2c38, wave: 0.15, chop: 1 };
    L.area(-24, 24, -40, 26).cluster(0, 14).look(0, 4, -80);
    for (let x = -80; x <= 80; x += 20) L.put('quay', x, -20, { ry: PI, y: 0, solid: false });
    L.put('pier', 6, -32, { y: -0.2, solid: false }); L.floors.push([4, -44, 8, -19, 0]);
    L.solid(-10, -32, [14, 12]); L.solid(20, -32, [12, 12]);
    L.mark('dock', 6, -38, PI); L.spots(-10, -18, -4, -17);
    L.put('rowboat', 9.4, -38, { y: -1.8, solid: false }); L.put('launch', 13, -36, { y: -2.4, solid: false }); L.put('launch', -6, -24, { y: -2.4, ry: E, solid: false }); L.put('launch', -30, -50, { y: -2.4, ry: 0.8, solid: false });
    L.put('lantern', 7.6, -43, { y: 0 }); L.put('lantern', -12, -18.5); L.put('lantern', 14, -18.5);
    L.put('sacks', -8, -16); L.put('barrels', 12, -15); L.put('crates', -16, -14); L.put('crates', 18, -12, 1);
    L.put('gatehouse', 0, 30, { solid: false });
    row(L, ['house1', 'house3', 'cottage2'], 12, -8, 60, 2, { smoke: 12 });
    L.scatter('vate', 40, [-120, 120, 40, 140]);
    skyline(L, 14, 60, 120, HOUSES, { a0: 0.2, a1: 2.9 });
  },
  estre(L) {
    country(L, { R: 26, land: { amp: 1, mtn: 900, from: 120, to: 700, base: (x, z) => clamp(-z - 10, -60, 200) * 0.35 * smooth((Math.abs(z) - 12) / 20) }, ground: { a: 'snow', b: 'trodden', mask: (x, z) => 1 - smooth((Math.hypot(x, z) - 5) / 6) } });
    L.cluster(0, 0).look(0, 12, -20);
    L.put('keep', 0, -20); L.put('brazier', -3, -10); L.put('brazier', 3, -10);
    L.scatter(['thore', 'thore2', 'rock1', 'rock2'], 70, [-90, 90, -60, 90], { skip: (x, z) => Math.hypot(x, z + 8) < 24 });
  },
  sassinoth(L) {
    country(L, { R: 30, land: { amp: 0.6, mtn: 600, from: 400, base: (x, z) => -z * 0.08 }, ground: { a: 'snow', b: 'trodden', mask: x => 1 - smooth((Math.abs(x) - 4) / 3) } });
    L.cluster(0, 10).spots(-6, 6, 5, -4, 0, -22).ends(0, 22, 0, -26).look(0, 14, -40);
    row(L, ['house1', 'house3', 'cottage2'], 9, -20, 40, 3, { smoke: 13 });
    L.put('house4', 0, -36); L.put('beacon', 9, -30, { s: 1.6 }); L.put('transmitter', 0, -24.5);
    L.put('stall', -8, 6, E); L.put('stove', -7.8, 6.3, { dy: 0.9 });
    lamps(L, 7.5, -16, 30, 14);
    L.put('packer', 4, 18, 0.2);
    skyline(L, 24, 50, 130, ['house1', 'house2', 'house3', 'tower1']);
    L.folk(8, -5, 5, -15, 20, { walk: 1, f: { body: 'trekker' } });
  },

  // ------------------------------------------------------------ Orgoreyn
  mishnory(L) { city(L, true); },
  city(L) { city(L, false); },
  farm(L, o) {
    country(L, { R: 40, land: { amp: 0.8, mtn: 800, from: 500, mask: (x, z) => smooth((x + 200) / 600) }, ground: { a: 'snow', b: 'trodden', mask: (x, z) => 1 - smooth((Math.max(Math.abs(x) - 26, Math.abs(z) - 30)) / 4) } });
    L.cluster(0, 14).spots(-14, -8, 24, -10, 12, -18, -6, -22).ends(0, 30, 0, -24).look(0, 6, -30);
    L.mark('gate', 0, 30, PI); L.mark('gate2', 1.5, 28, 0);
    for (let i = -4; i <= 4; i++) { L.put('wire', i * 9, -36); if (i) L.put('wire', i * 9, 36); L.put('wire', -40, i * 8, E); L.put('wire', 40, i * 8, E); }
    for (const [x, z] of [[-38, -34], [38, -34], [-38, 34], [38, 34]]) L.put('watchtower', x, z, { ry: yawTo(x, z, 0, 0) });
    L.put('barracksOut', -26, 8); L.put('barracksOut', -8, -30, E); L.put('sawmill', -16, -16); L.put('lumber', -11, -6); L.put('lumber', -18, -5, 0.2); L.put('vat', 12, -21); L.put('vat', 16, -22);
    L.put('warehouse', 28, 14, { s: 0.8 }); L.put('truck', 8, 22, 0.3);
    L.cover = [[-11, -6], [-18, -5], [12, -21], [8, 22], [-4, 4], [6, -6], [-6, -14], [14, 6]];
    for (const [x, z] of L.cover.slice(4)) L.put(L.r() < 0.5 ? 'lumber' : 'crates', x, z, { ry: L.r() * 3, s: 1.2 });
    L.scatter(['thore', 'thore2'], 260, [-160, 160, -160, 160], { skip: (x, z) => Math.abs(x) < 46 && Math.abs(z) < 42, s1: 1.5 });
    if (o.mood !== 'night') { L.folk(8, -20, 20, -20, 10, { f: { dye: 0x55565a }, walk: 1 }); L.emit('chimney', 28, 12, 14, 3); }
  },

  // ------------------------------------------------------------ wilderness
  ice(L) {
    country(L, { R: 40, land: { amp: 1.2, freq: 0.015, mtn: 0, hills: 25, from: 300 }, ground: { a: 'drift', b: 'snow' } });
    L.cluster(0, 0).look(0, 30, -600);
    L.put('crag', -260, -900, { s: 3, solid: false }); L.put('crag2', 120, -1100, { s: 4, ry: 2, solid: false }); L.put('crag', 420, -800, { s: 2.2, ry: 4, solid: false });
    L.cams = { reveal: [[-6, 3, 10], [60, 60, -900]] };
    L.scatter(['sastruga', 'drift'], 40, [-80, 80, -80, 80], { ghost: 1, pad: 3 });
  },
  camp(L, o) {
    country(L, { R: 20, land: { amp: 1.5, mtn: 500, from: 500, to: 1800, hills: 30, mask: (x, z) => smooth((z + 300) / 900) } });
    L.cluster(0, 2).spots(-3, 0, 3.5, -3).ends(0, 10, 0, -14).look(0, 20, -400);
    L.put('tent', 4, -6, -0.4); L.put('sledge', -1, -4, 1.2); L.put('stove', -3.6, -0.8); L.put('mapTable', 4.6, -1.6, -0.5); L.put('supplies', -2.5, -6);
    L.light(-3.6, 0.6, -0.8, 0xff8030, 6, 8, true); L.put('snowWall', 4, -7, 0.3);
    L.marks.s1.x = -3; L.marks.s1.z = 0.2;
    const open = o.mood === 'dawn';
    L.scatter(open ? ['sastruga', 'drift', 'sastruga'] : ['sastruga', 'drift', 'rock1'], 40, [-70, 70, -70, 70], { skip: (x, z) => Math.hypot(x, z) < 14 });
    if (open) { L.put('crag', -400, -1000, { s: 3, solid: false }); L.put('crag2', 300, -1200, { s: 3.5, solid: false }); }
    else L.scatter(['thore', 'thore2'], 60, [-120, 120, 30, 120]);
  },
  lake(L, o) {
    country(L, { R: 36, land: { amp: 0, mtn: 700, from: 200, to: 900, base: (x, z) => smooth((Math.hypot(x, z) - 70) / 60) * 12 }, ground: { a: 'snow', b: 'ice', gloss: 0.9, mask: (x, z) => (1 - smooth((Math.hypot(x, z) - 60) / 10)) * smooth((fbm(x * 0.05, z * 0.05, 3) - 0.4) * 4) } });
    L.cluster(0, 0).look(0, 40, -600);
    L.scatter(['thore', 'thore2'], 160, [-160, 160, -160, 160], { skip: (x, z) => Math.hypot(x, z) < 75, s1: 1.6 });
    L.scatter(['iceBlock', 'drift'], 14, [-60, 60, -60, 60], { skip: (x, z) => Math.hypot(x, z) < 16 });
    if (o.hole) { L.put('iceHole', 0, 0.6, { solid: false }); L.mark('a', 0, 0.9, PI); L.cams = { rite: [[3.2, 1.5, -3.6], [0, 0.3, 0.3]] }; }
    L.put('hutOut', 30, -95, { solid: false }); L.light(30, L.height(30, -92) + 2, -92, 0xffa050, 30, 30);
  },
  white(L) {
    country(L, { R: 40, land: { amp: 1.5, freq: 0.015, mtn: 0, hills: 20, from: 200 }, ground: { a: 'drift', b: 'snow' } });
    L.grass = { color: 0xc8d4e8, tip: 0xffffff, tall: 0.3, mask: (x, z) => smooth((fbm(x * 0.08, z * 0.08, 2) - 0.4) * 4) };
    L.cluster(0, 0).look(0, 30, -200); L.mark('far', 0, -16, 0);
    L.put('whiteTower', 10, -220, { s: 1.3, solid: false });
    L.keep = (x, z) => Math.abs(x) < 6;
    L.scatter('whiteTree', 70, [-70, 70, -120, 40], { pad: 4, s1: 1.5 });
    L.light(0, 6, -6, 0xc8d8ff, 20, 30);
  },
  moraine(L, o) {
    country(L, { R: 30, land: { amp: 2.5, freq: 0.04, flat: [0, 0, 14, 20], mtn: 900, from: 150, to: 800, range: 'karakoram' }, ground: { a: 'scree', b: 'snow', cap: 150, mask: (x, z) => smooth((fbm(x * 0.04, z * 0.04, 8) - 0.5) * 5) } });
    L.cluster(0, 4).spots(14, -8, -3, 8, -14, -10).ends(0, 16, 0, -20).look(-200, 150, -700);
    L.put('cairn', 15.5, -9);
    if (o.mood === 'golden') L.put('hoard', -15, -11.5, { tag: 'hoard' }); else { L.put('sledge', 5, 8, 0.5); L.put('tent', 8, 12, -0.6); }
    L.scatter(['rock1', 'rock2', 'rock3', 'basalt1'], 70, [-90, 90, -90, 90], { s0: 0.5, s1: 1.8, skip: (x, z) => Math.abs(x) < 18 && z > -14 && z < 26 });
    L.scatter(['stones', 'rock1'], 30, [-18, 18, -14, 20], { s0: 0.3, s1: 0.5, ghost: 1 });
    for (const [x, z] of [[22, 10], [-24, 14], [8, -30]]) { L.put('vent', x, z); }
    L.put('iceWall', 160, -160, { ry: -0.8, s: 1.5, solid: false });
    L.put('cone', -420, -800, { s: 1.4, solid: false, y: 0 }); L.put('cone', -150, -950, { s: 1.6, solid: false, y: 0 });
    L.emit('plume', -420, 430, -800, 0.8, 0x55504e);
  },
  firehills(L) {
    country(L, { R: 30, land: { amp: 2, freq: 0.03, flat: [0, 0, 10, 20], mtn: 700, from: 200, to: 900, range: 'karakoram', mask: (x, z) => smooth((Math.abs(x) - 250) / 500), base: (x, z) => -smooth((-z - 25) / 80) * 90 }, ground: { a: 'snow', b: 'scree', rock: 'basalt', mask: (x, z) => smooth((fbm(x * 0.05, z * 0.05, 5) - 0.5) * 5) } });
    L.cluster(0, -8, 0).look(0, 0, -800);
    L.cams = { reveal: [[-5, 4, -2], [0, 10, -700]] };
    for (let i = -7; i <= 7; i++) L.put('iceWall', i * 190, -760 + Math.abs(i) * 20, { y: -95, s: 3, ry: -i * 0.04, solid: false, many: true });
    L.box('snow', 0, -95, -1850, 4000, 105, 2100, { tile: 40 });
    L.put('volcano', -480, -560, { y: -110, s: 0.75, solid: false }); L.emit('plume', -480, 190, -560, 1);
    L.put('cone', 430, -560, { y: -100, s: 0.9, solid: false }); L.emit('plume', 430, 180, -560, 0.8, 0x4a4646);
    L.put('cone', 250, -1500, { y: 0, s: 1.3, solid: false });
    L.scatter(['basalt1', 'basalt2', 'rock1'], 40, [-60, 60, -24, 60], { s1: 2 });
    L.scatter('spire', 6, [-250, 250, -450, -250], { s0: 1, s1: 2, skip: x => Math.abs(x) < 60 });
    L.area(-25, 25, -22, 25);
  },
  cliffs(L) {
    country(L, { R: 24, land: { amp: 1.5, freq: 0.05, flat: [0, 0, 8, 10], mtn: 600, from: 200, range: 'karakoram' }, ground: { a: 'snow', b: 'ice', tintA: 0xa8a0a0, rock: 'basalt', gloss: 0.6 } });
    L.cluster(0, 0).look(0, 20, -40);
    for (let i = -2; i <= 2; i++) L.put('iceWall', i * 75, -40 - Math.abs(i) * 6, { ry: -i * 0.15, solid: false, tint: 0xc8c0c0 });
    L.solid(0, -32, [100, 6]);
    L.put('sledge', 3, 3, 0.4);
    L.scatter(['serac1', 'serac2', 'iceBlock', 'ridge'], 26, [-70, 70, -25, 60], { skip: (x, z) => Math.hypot(x, z) < 10 });
  },
  thore(L) {
    country(L, { R: 30, land: { amp: 2, mtn: 600, from: 400 } });
    L.cluster(0, 0).look(0, 20, -500);
    L.scatter(['thore', 'thore2'], 200, [-100, 100, -100, 100], { skip: (x, z) => Math.hypot(x, z) < 7, pad: 1.5, s1: 1.4 });
  },
  abyss(L) {
    // a cleft in the primordial ice, with the three shapes standing in its far wall
    const cleft = (x, z) => Math.abs(z + 34 + Math.sin(x * 0.03) * 5);
    country(L, { R: 30, land: { amp: 1, mtn: 0, hills: 20, from: 200, shape: (x, z, h) => h - (1 - smooth((cleft(x, z) - 12) / 4)) * 70 }, ground: { a: 'drift', b: 'ice', rock: 'ice', gloss: 0.7, inner: 80, mask: (x, z) => 1 - smooth((cleft(x, z) - 16) / 14), shade: (x, z, y) => clamp(1 + y / 60, 0.3, 1) } });
    L.area(-20, 20, -12, 25).cluster(0, -6, 0).look(0, 10, -60);
    L.mark('a', 0, -9, 0.2); L.mark('c', -2.2, -8, 0.9); L.mark('d', 2.2, -8, -0.9);
    for (const [x, s, ry] of [[-24, 1.1, 0.35], [2, 1.35, 0], [28, 1.0, -0.4]]) L.put('iceGiant', x, -50, { y: -8, s, ry, solid: false });
    for (let i = -4; i <= 4; i++) L.put('iceWall', i * 70, -75, { y: -30, s: 0.9, ry: -i * 0.05, solid: false, many: true });
    L.scatter(['serac1', 'serac2', 'iceBlock'], 26, [-90, 90, -14, 60], { skip: (x, z) => Math.abs(x) < 16 && z < 30, s1: 2 });
    L.scatter('iceBlock', 10, [-40, 40, -17, -13], { ghost: 1, s0: 0.5, s1: 1 });
    for (let i = -2; i <= 2; i++) { L.emit('mist', i * 20, -12, -34, 5, 0x90b8e8); L.light(i * 25, -10, -34, 0x60a0ff, 300, 60); }
    L.cams = { rite: [[6, 2.5, 2], [0, 10, -50]], wide: [[-8, 2.5, 4], [4, 12, -50]] };
    L.grade = { az: 2.3, el: 0.3, minEl: 0.3 };
  },
  dawnice(L) {
    country(L, { R: 30, land: { amp: 0.8, mtn: 300, from: 600, to: 2000 } });
    L.cluster(0, 8).spots(-6, -2, 6, -4, 0, -12).ends(0, 14, 0, -20).look(0, 20, -600);
    const near = [[-6, -3.6], [6, -5.6], [0, -13.6]];
    for (const [x, z] of near) { L.put('sleeper', x, z, { ry: E }); L.emit('sparkle', x, 0.6, z, 0.8, 0xffe0b0); }
    let n = 3;
    for (let i = 0; n < 39 && i < 200; i++) {
      const a = i * 2.4, d = 4 + Math.sqrt(i) * 3, x = Math.cos(a) * d, z = -8 + Math.sin(a) * d;
      if (near.some(([u, v]) => Math.hypot(u - x, v - z - 1) < 4) || Math.hypot(x, z - 8) < 6) continue;
      L.put('sleeper', x, z, { ry: a + (i % 3) * 0.4, many: true }); n++;
    }
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.28; L.put(i % 2 ? 'serac1' : 'serac2', Math.cos(a) * 48, -8 + Math.sin(a) * 48, { s: 1.5 + (i % 3) * 0.5, ry: a, solid: false }); }
    L.put('crag', -300, -900, { s: 3, solid: false }); L.put('crag2', 350, -1000, { s: 3.5, ry: 2, solid: false });
  },
  house(L) {
    country(L, { R: 20, land: { amp: 0.8, mtn: 0, hills: 20 } });
    L.cluster(0, 0).look(0, 3, 0);
    L.put('boneHouse', 0, 0, { solid: false });
    L.put('hearthRing', 0, -0.5); L.fire(0, 0.2, -0.5, 0.8);
    L.mark('b', 1.5, -1.2, yawTo(1.5, -1.2, 0, -0.5)); L.mark('a', -1.6, 0.6, yawTo(-1.6, 0.6, 1.5, -1.2));
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.4; if (Math.sin(a) > 0.6) continue; L.put('sleeper', Math.cos(a) * 4.6, Math.sin(a) * 4.6, { ry: -a }); }
    L.light(0, 5, 0, 0x8098d0, 10, 14);
    L.cams = { rite: [[0.5, 2.2, 4.6], [0, 0.9, -0.8]] };
  },
  seeing(L) {
    L.area(-10, 10, -10, 10).cluster(0, 0).look(0, 10, -50);
    L.void = true;
    L.extras.push({ k: 'disc', r: 6 });
  },
  fen(L) {
    country(L, { R: 40, land: { amp: 0.4, freq: 0.01, mtn: 500, from: 1800, to: 3400, span: 4000, hills: 0 }, ground: { a: 'snow', b: 'ice', gloss: 0.8, mask: (x, z) => 1 - smooth((Math.hypot(x, z + 90) - 30) / 15) } });
    L.cluster(0, 0, 0.5).look(0, 40, -90);
    L.put('starship', 0, -90, { tag: 'ship', solid: false });
    L.mark('ramp', 0, -55, 0); L.mark('ramp2', 3, -57, -0.2);
    L.mark('meet', 0, -40, PI); L.mark('meet2', 2, -39, PI - 0.3); L.mark('greet', 0, -43, 0); L.mark('greet2', 2.2, -44, -0.4);
    L.light(25, 40, -55, 0xffe0c0, 150, 120);
    L.put('beacon', -40, -60, { s: 1.5 }); L.put('beacon', 45, -70, { s: 1.5 }); L.put('packer', -14, 12, 2.6); L.put('packer', 16, 16, -2.4);
    for (let i = 0; i < 8; i++) L.put('standard', (i < 4 ? -1 : 1) * (6 + (i % 4) * 4), -8 - (i % 4) * 2, { tint: i % 2 ? 0xc8a030 : 0x8a1a1a });
    for (const s of [-1, 1]) L.put('brazier', s * 5, -6);
    L.folk(14, -16, 16, 4, 12, { at: [0, -90], f: { body: 'guard', dye: 0x7a1a1a } });
    L.scatter(['scrub', 'drift'], 50, [-100, 100, -100, 60], { ghost: 1, skip: (x, z) => Math.hypot(x, z + 90) < 40 });
  },
};

function city(L, market) {
  flat(L, market ? 'cobble' : 'floor', { b: 'flag', tintA: market ? 0xc0b8b0 : 0xd0d0d0, mask: x => smooth((Math.abs(x) - 9) / 2), inner: 60, innerZ: 100 });
  L.area(-14, 14, -50, 40).cluster(0, 0).look(0, 30, -200);
  row(L, ['block1', 'block2', 'block3'], 17, -150, 70, 5);
  lamps(L, 12, -120, 60, 24, 'lampPost');
  L.put('ministry', -50, -230, { s: 1.5, solid: false }); L.put('temple', 40, -210, { s: 1.4, solid: false }); L.put('prison', 150, -120, { ry: -1, s: 1.3, solid: false });
  skyline(L, 30, 90, 260, ['block1', 'block2', 'block3'], { s0: 1.2, s1: 2.2 });
  L.spots(-10, -20, 9, -8, -9, 14).ends(0, 24, 10, 30);
  if (market) {
    L.put('warehouse', -30, -24, { ry: E });
    for (let i = 0; i < 5; i++) L.put('stall', i % 2 ? 10 : -11, -34 + i * 9, i % 2 ? W_ : E);
    L.put('crates', 11, -10); L.put('barrels', -12, 16); L.put('sacks', 11, 20); L.put('well', -11, 12); L.put('cart', 8, 4, 0.3);
    L.folk(16, -10, 10, -40, 30, { walk: 1 });
  } else {
    for (let i = 0; i < 6; i++) L.put('car', i % 2 ? 13.5 : -13.5, -44 + i * 15, i % 2 ? PI : 0);
    L.cover = [[-8, 10], [7, 0], [-6, -12], [8, -22], [-9, -30], [3, -36]];
    L.cover.forEach(([x, z], i) => { const m = ['kiosk', 'planter', 'crates', 'kiosk', 'planter', 'barrels'][i]; L.put(m, x, z, { s: m === 'crates' || m === 'barrels' ? 1.4 : 1, ry: m === 'kiosk' ? (x > 0 ? W_ : E) : m === 'planter' ? E : L.r() * 3 }); });
    for (let z = -60; z < 50; z += 18) for (const s of [-1, 1]) { L.put('bench', s * 14.5, z + 6, s > 0 ? W_ : E); if (z < -50 || z > 40) L.put('planter', s * 11, z, E); }
    L.folk(8, -10, 10, -45, 35, { walk: 1 });
  }
}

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
  if (id === 'circle') for (const z of [-5, 0, 5]) L.extras.push({ k: 'shaft', a: [-7, 7, -z], b: [1, 0, -z + 2], r: 1.1, c: 0x8098e0, o: 0.12 });
  if (id === 'redhall') for (let i = 0; i < 6; i++) L.extras.push({ k: 'shaft', a: [8, 10, -14 + i * 4], b: [-2, 0, -12 + i * 4], r: 1.2, c: 0x8090c0, o: 0.06 });
  // where someone lies down to rest
  const bed = (n, x, y, z, yaw) => { L.marks[n] = { x, y, z, yaw }; };
  if (id === 'tent') { bed('bedA', -1.15, 0.08, 0.1, -0.1); bed('bedB', 1.15, 0.08, 0.1, 0.1); }
  if (id === 'tower') { bed('bedA', 2.7, 0.6, 2.2, 0); bed('byBed', 1.75, 0, 2.9, 2.2); L.bedCams = [[[0.2, 1.7, 0.6], [2.4, 0.9, 2.3]], [[1.2, 1.5, 0.5], [2.5, 0.9, 2.2]]]; }
  if (id === 'hut') { bed('bedA', -0.7, 0.04, -0.4, 0); bed('byBed', 0.25, 0, -0.7, W_); L.bedCams = [[[-0.9, 1.5, 2.2], [-0.2, 0.5, -0.6]], [[1.5, 1.4, 1.6], [-0.3, 0.5, -0.6]]]; }
  if (id === 'barracks') { bed('bedA', -2.5, 0.52, 1.0, PI); bed('byBed', -2.45, 0.52, -0.4, 0.6); L.bedCams = [[[0.8, 1.6, -1.6], [-2.4, 0.8, 0.5]], [[0.6, 1.4, 2.8], [-2.4, 0.8, 0.4]]]; }
  // an audience in the benches
  const order = (R.seats || []).map((s, i) => [s, (i * 13) % 33]).sort((a, b) => a[1] - b[1]);
  for (const [[x, y, z, yaw]] of order) L.crowd.push({ x, y, z, yaw, clip: 'seated', keep: true });
  if (id === 'banquet') for (const n of ['seat7', 'seat8', 'seat9']) { const m = L.marks[n]; L.crowd.push({ x: m.x, y: m.y, z: m.z, yaw: m.yaw, clip: 'table', keep: true }); }
  if (id === 'inn') for (const [x, z, yaw] of [[-2.8, -1.5, W_], [-4.8, 0.2, E], [2.8, -1.8, E], [4.8, -0.4, W_], [-2.8, 0.9, W_]]) L.crowd.push({ x, y: 0, z, yaw, clip: 'table', keep: true });
  if (id === 'factory') L.cams = { rite: [[1.9, 1.9, 1.2], [0, 1.1, -1.6]] };
  if (id === 'garret') L.cams = { rite: [[1.2, 1.3, 1.8], [0, 0.6, -0.2]] };
  if (id === 'estrehall') L.cams = { window: [[1, 1.8, 1], [-5.5, 2.6, -2.5]] };
}

export const SETS = [...Object.keys(S), ...Object.keys(ROOMS), 'road', 'hills', 'fields', 'burning', 'grain', 'pass', 'sea', 'volcano', 'bay', 'border', 'kerm'];

// o: { course, len, mood, parade, snow }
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
