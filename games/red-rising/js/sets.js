// Every place in the story. Interiors come from Blender; caverns and open country are laid out here.
import { Layout, land, yawTo, fbm } from './world.js';
import { ROOMS } from './rooms.js';
import { smooth } from './util.js';
import { COURSES, buildCourse, street, TURF, MEADOW, SNOW, RED_EARTH } from './courses.js';
import { HOUSE } from './cast.js';

const PI = Math.PI, E = PI / 2, W_ = -PI / 2;
const FIRS = ['fir', 'fir2', 'spruce'], OAKS = ['oak', 'oak2'], ROCKS = ['rock1', 'rock2', 'rock3', 'rock4'];
const far = (L, m, x, z, o = {}) => L.put(m, x, z, { solid: false, ...o });

// ---------------------------------------------------------------- helpers
function country(L, o) {
  const R = o.R || 30, snow = !!o.snow;
  L.area(-R, R, -R, R);
  L.height = land({ amp: 2, flat: [0, 0, R * 0.8, 30], seed: L.seed % 50, mtn: 600, range: 'glen', from: 300, to: 1500, hills: 50, ...o.land });
  L.ground = { ...(snow ? { ...SNOW, b: 'trodden', mask: (x, z) => (1 - smooth((Math.hypot(x, z) - 8) / 10)) * 0.35 } : { ...TURF, mask: (x, z) => smooth((fbm(x * 0.06, z * 0.06, 3) - 0.55) * 5) * 0.7 }), inner: R + 30, ...o.ground };
  if (snow) L.snowy = true; else { L.green = true; if (o.grass !== false) L.grass = { ...MEADOW, mask: (x, z) => 1 - L.ground.mask(x, z) * 0.9, ...o.grass }; }
}
const arena = (L, x, z, r) => { L.arena = { x, z, r }; L.clear.push([x, z, r + 1]); };
// Trees and rocks ringing the play area.
function ring(L, list, n, r0, r1, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = L.r.range(o.a0 ?? 0, o.a1 ?? PI * 2), d = r0 + (r1 - r0) * L.r() ** (o.k || 1.3), x = (o.x || 0) + Math.cos(a) * d, z = (o.z || 0) + Math.sin(a) * d;
    if (o.skip && o.skip(x, z)) continue;
    L.put(L.r.pick(list), x, z, { ry: L.r() * 6.28, s: L.r.range(o.s0 ?? 0.8, o.s1 ?? 1.4), solid: false, many: true, dy: o.dy ?? -0.2, shadow: o.shadow });
  }
}
const woods = (L, snow, r0 = 40, o = {}) => { ring(L, snow ? FIRS : o.list || [...OAKS, 'fir', 'autumn'], o.n ?? 70, r0, r0 + 70, o); ring(L, snow ? ['farPine'] : ['farTree', 'farPine'], 160, r0 + 60, r0 + 300, { ...o, shadow: false, dy: -0.5 }); };
const low = (L, list, n, R = 30, o = {}) => L.scatter(list, n, [-R, R, -R, R], { ghost: true, shadow: false, pad: 0.2, dy: -0.05, ...o });
const olympusFar = (L, x = 400, z = -1500, y = 650) => far(L, 'olympus', x, z, { y, s: 1.3 });
// A curtain wall with a gate, facing +z.
function front(L, house, x, z, n = 2, o = {}) {
  L.put('gate' + house, x, z, { ry: o.ry || 0 });
  const c = Math.cos(o.ry || 0), s = Math.sin(o.ry || 0);
  for (const k of [-1, 1]) for (let i = 0; i < n; i++) { const d = k * (23 + i * 20); L.put('wall' + house, x + d * c, z - d * s, { ry: o.ry || 0 }); }
  for (const k of [-1, 1]) L.put('brazier', x + k * 5 * c + 7 * s, z - k * 5 * s + 7 * c);
}
function walls(L, house, R, tower) {
  const n = Math.ceil(R * 2 / 20);
  for (let q = 0; q < 4; q++) {
    const a = q * E, c = Math.cos(a), s = Math.sin(a);
    for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * 20; far(L, 'wall' + house, d * c - R * s, -d * s - R * c, { ry: a }); }
    far(L, tower || 'towerMars', R * c - R * s, -R * s - R * c);
  }
}
function cover(L, pts, list) { L.cover = pts; pts.forEach(([x, z], i) => { const m = list[i % list.length]; L.put(m, x, z, { ry: L.r() * 3, s: /crates|barrels|sacks|drums/.test(m) ? 1.4 : 1, solid: m === 'bush' || m === 'fern' ? false : undefined }); if (m === 'fern') for (let k = 0; k < 5; k++) far(L, 'fern', x + L.r.range(-1.5, 1.5), z + L.r.range(-1.5, 1.5), { s: 1.6, ry: k, many: true }); }); }
// A standard stealth ground: three errands zigzagging away from the start, a patrol crossing each leg.
function sneak(L, o = {}) {
  const w = o.w || 12, z0 = o.z0 ?? 24, len = o.len || 48, q = len / 3;
  const tasks = o.tasks || [[-w * 0.6, z0 - q], [w * 0.6, z0 - q * 2], [0, z0 - len]];
  const routes = o.routes || [0, 1, 2].map(i => { const z = z0 - q * (i + 0.55); return i % 2 ? [[w * 0.7, z + 2], [-w * 0.7, z - 2]] : [[-w * 0.7, z], [w * 0.7, z]]; });
  L.sneak = { start: o.start || [0, z0], tasks, routes };
  for (const [x, z] of [L.sneak.start, ...tasks]) L.clear.push([x, z, 3]);
  return L.sneak;
}

// A cavern: floor, walls of rock and a roof lost in the dark.
function cavern(L, rx, rz, h, o = {}) {
  L.under = true; L.void = true;
  L.height = (x, z) => smooth((Math.hypot(x / rx, z / rz) - 0.85) / 0.3) * 8;
  L.ground = { ...RED_EARTH, inner: Math.max(rx, rz) + 10, size: 600, n: 120, mask: (x, z) => smooth((fbm(x * 0.08, z * 0.08, 2) - 0.5) * 4), ...o.ground };
  L.extras.push({ k: 'cavern', rx: rx * 1.15, rz: rz * 1.15, h, mat: 'cave', tint: 0xe8d0c0 });
  if (o.hives !== false) {
    const n = Math.round((rx + rz) * 3.14 / 23);
    for (let i = 0; i < n; i++) { const a = i / n * PI * 2, x = Math.cos(a) * rx, z = Math.sin(a) * rz; far(L, i % 2 ? 'hive' : 'hive2', x, z, { ry: yawTo(x, z, 0, 0), y: 0, s: o.hs || 1 }); }
  }
  for (let i = 0; i < (o.lamps ?? 5); i++) { const z = (i / ((o.lamps ?? 5) - 1) - 0.5) * rz * 1.2; far(L, 'lamps', 0, z, { y: 2 + (i % 2) * 2, ry: (i % 2 ? 0.3 : -0.3), s: rx / 16 }); L.light((i % 2 ? 6 : -6), 7, z, 0xffa050, 40, 30); }
}

// ---------------------------------------------------------------- places
const S = {
  shaft(L) {
    L.under = true; L.void = true; L.seat = 'seated';
    L.height = () => -90;
    L.put('clawDrill', 0, 0, { y: 0, solid: false, tag: 'drill' });
    L.area(-1, 1, -1, 1); L.mark('a', 0, -0.1, 0, 0); L.cx = 0; L.cz = 0; L.air = true;
    L.floors.push([-1.2, -1.2, 1.2, 1.2, 0]);
    L.extras.push({ k: 'well', x: 0, z: -6, r: 30, y0: -95, y1: 200, mat: 'cave', tint: 0xe8d0c0 });
    for (let i = 0; i < 50; i++) { const a = L.r() * 6.28, y = L.r.range(-85, 120); far(L, 'vein', Math.cos(a) * 27, -6 + Math.sin(a) * 27, { y, ry: Math.atan2(-Math.cos(a), -Math.sin(a)), s: L.r.range(1.2, 2.5), many: true }); }
    for (let i = 0; i < 10; i++) { const a = i * 2.4; far(L, 'girder', Math.cos(a) * 25, -6 + Math.sin(a) * 25, { y: -60 + i * 16, ry: Math.atan2(Math.sin(a), -Math.cos(a)), s: 1.3, many: true }); }
    L.box('lava', 0, -92, -6, 80, 1, 80);
    L.light(0, -70, 14, 0xff6020, 400, 120, true); L.light(4, 3, 6, 0xffb070, 14, 20); L.light(-10, -30, 16, 0xff8040, 200, 80, true); L.light(12, 20, 10, 0x90a8c8, 80, 60);
    for (let i = 0; i < 5; i++) L.emit('embers', Math.cos(i * 1.3) * 14, -80, -6 + Math.sin(i * 1.3) * 14, 8);
    L.emit('steam', 6, -60, 8, 12, 0x806050); L.emit('steam', -8, -55, 6, 12, 0x806050);
    L.look(0, -40, -6);
    L.cams = { reveal: [[10, -10, 18], [0, -50, -6]], drill: [[8, -58, 16], [0, -76, -4]], wide: [[5, 2.5, 7], [0, 0.5, 0]] };
    L.shots = [[[2.2, 1.6, 3.4], [0, 1.0, 0]], [[-3.5, 3, 5], [0, -6, -2]], [[10, -25, 18], [0, -50, -6]], [[1.6, 1.3, 2.2], [0, 1.15, 0]]];
  },
  staging(L) {
    cavern(L, 34, 34, 60, { hives: false, lamps: 0, ground: { a: 'floor', b: 'mars', tintA: 0xc0a090, mask: (x, z) => smooth((Math.hypot(x, z) - 14) / 6) } });
    L.area(-20, 20, -20, 20).cluster(0, 4).look(0, 12, -16);
    far(L, 'gravLift', 0, -16); L.light(0, 6, -14, 0x60c0ff, 80, 40); L.extras.push({ k: 'shaft', a: [0, 40, -16], b: [0, 0, -16], r: 5, c: 0x60c0ff, o: 0.12 });
    L.mark('far', 2, -12, 0);
    far(L, 'tram', -24, 0, { y: 6 }); far(L, 'tram', -24, -40, { y: 6 }); far(L, 'tram', -24, 40, { y: 6 });
    L.put('cargo', 16, -8, W_); L.put('cargo', 18, 8, 2); L.put('cargo', -14, 14, 0.4); L.put('drums', 10, -4); L.put('drums', -10, 8, 1); L.put('crates', 12, 12);
    L.put('workLight', -8, -4, 1); L.put('workLight', 9, 10, -2.4); L.put('workLight', 12, -14, -0.8);
    far(L, 'gantry', 0, -28); far(L, 'gantry', 26, -4, { ry: W_ });
    L.light(0, 10, 6, 0xffc080, 50, 40);
    L.emit('steam', -12, 0, -12, 2); L.emit('steam', 14, 0, 0, 1.5);
    L.folk(14, -14, 14, -10, 16, { walk: 1 });
  },
  lykos(L, o) {
    cavern(L, 26, 52, 70, { lamps: 6 });
    L.area(-17, 17, -42, 40).cluster(0, 20).look(0, 25, -50);
    L.put('holoCan', 6, -6, -0.4);
    L.put('tavern', -20, 8, E);
    L.put('stall', 14, 18, W_); L.put('stall', -14, -14, E); L.put('barrels', -15, 14); L.put('crates', 15, 24); L.put('sacks', -13, -18); L.put('cart', 14, -24, 0.3);
    L.put('brazier', -8, 26); L.put('brazier', 9, 6); L.put('brazier', -7, -28);
    L.spots(-4, 12, 4, -1.5, -14, 8).ends(0, 34, 2, -40);
    far(L, 'pot', 0, -30, { y: 55, s: 0.7 });
    L.cams = { reveal: [[-6, 3, 36], [4, 22, -30]] };
    if (o.ch === 6) {
      L.grade = { exp: 1.1, glowK: 0.6 };
      sneak(L, { start: [0, 30], tasks: [[-10, 12], [3, -4], [0, -36]], routes: [[[-8, 20], [8, 22]], [[10, 4], [-8, 2]], [[-8, -20], [8, -22]]] });
      cover(L, [[-5, 24], [6, 14], [-4, 6], [8, -12], [-6, -14], [5, -28]], ['crates', 'barrels', 'sacks', 'crates', 'drums', 'barrels']);
    } else L.folk(18, -12, 12, -30, 30, { walk: 1 });
  },
  common(L, o) {
    cavern(L, 36, 36, 70, { lamps: 4 });
    L.area(-24, 24, -20, 24).look(0, 30, -20);
    far(L, 'pot', 0, -10, { y: 48 }); L.extras.push({ k: 'shaft', a: [0, 34, -10], b: [0, 0, -6], r: 6, c: 0xcfe0ff, o: 0.06 });
    L.put('balcony', 0, -24); L.mark('top', -1.5, -22.7, 0, 6); L.mark('top2', 1.5, -22.7, 0, 6); L.light(0, 9, -18, 0xffe0b0, 30, 20);
    const grim = o.ch >= 5;
    if (grim) {
      far(L, 'scaffold', 0, -10); L.floors.push([-4.5, -13, 4.5, -7, 1.6]);
      L.cluster(0, -10, 0, 1.1);
      for (const n of 'abcdef') L.marks[n].y = 1.6;
      L.light(0, 7, -4, 0xffd0a0, 40, 24);
      L.folk(40, -16, 16, -2, 18, { at: [0, -10] });
      L.cams = { reveal: [[3, 3.4, -4], [0, 7.5, -23]], rite: [[5, 5, 14], [0, 3, -8]] };
      L.mark('rite', 0, 4, PI); L.shots = [[[6, 4.5, 2], [0, 2.8, -10]], [[-7, 3.6, -3], [0, 3, -10]]];
    } else {
      far(L, 'scaffold', 14, -16, { ry: -0.6 }); L.solid(14, -16, [4.6, 3.1], 1, -0.6);
      L.cluster(0, 6); arena(L, 0, 2, 8);
      L.put('tavern', -28, -4, E); L.put('holoCan', 22, 10, -1);
      for (const [x, z, r] of [[-14, -10, 0.5], [14, 4, 1.4], [-13, 12, -0.4], [12, 16, 0.6], [-2, -14, 0]]) L.put('feastTable', x, z, r);
      L.put('brazier', -10, -2); L.put('brazier', 10, -6); L.put('barrels', -20, 4); L.put('stall', 20, -4, W_);
      for (const z of [-8, 8]) far(L, 'bunting', 0, z, { y: 1 });
      L.spots(-11, -7, -10, 9, 11.5, 4, 4, -10).ends(0, 18, 0, -16);
      L.folk(30, -20, 20, -14, 20, { at: [0, 2] });
    }
  },
  webbery(L, o) {
    L.under = true; L.void = true;
    L.ground = { a: 'floor', b: 'concrete', tintA: 0xa8a8b0, inner: 50, size: 400, n: 80 };
    L.area(-15, 15, -30, 30).cluster(0, 22).look(0, 5, -30);
    L.box('concrete', -17, 0, 0, 2, 14, 70, { tile: 4, tint: 0x908880 }); L.box('concrete', 17, 0, 0, 2, 14, 70, { tile: 4, tint: 0x908880 });
    L.box('concrete', 0, 0, -32, 36, 14, 2, { tile: 4, tint: 0x908880 }); L.box('concrete', 0, 0, 32, 36, 14, 2, { tile: 4, tint: 0x908880 });
    L.box('metal', 0, 13, 0, 36, 1, 70, { tile: 6 });
    for (let z = -24; z <= 24; z += 12) { far(L, 'worm', -7, z, { y: 3 }); far(L, 'worm', 7, z + 5, { y: 3 }); L.light(0, 9, z, 0xc0d0e8, 30, 26); }
    if (o.mood === 'harsh') {
      L.marks = {}; L.clear = []; L.cluster(0, 0);
      for (const [x, z] of [[-9, -8], [9, -8], [-9, 8], [9, 8], [0, -14]]) L.put('loom', x, z, 0);
      L.put('silk', -6, 4); L.put('workLight', 5, -5, -0.6); L.light(0, 5, 3, 0xe0ecff, 30, 20);
      return;
    }
    for (const [x, z] of [[-10, 14], [10, 14], [-11, -2], [11, 0], [-10, -16], [10, -16]]) L.put('loom', x, z, 0);
    far(L, 'gantry', 6, -22); L.put('duct', -8, -30.5);
    sneak(L, { start: [0, 26], tasks: [[-5, 12], [6, -19], [-8, -27]], routes: [[[-8, 20], [8, 19]], [[8, 6], [-8, 5]], [[-8, -10], [8, -9]]] });
    cover(L, [[4, 22], [-3, 8], [5, 2], [-4, -6], [3, -13], [-4, -20]], ['silk', 'crates', 'silk', 'drums', 'silk', 'crates']);
  },
  garden(L, o) {
    country(L, { R: 30, land: { amp: 1.5, mtn: 500, range: 'canyon', from: 400 }, ground: { mask: (x, z) => smooth((fbm(x * 0.1, z * 0.1, 3) - 0.62) * 5) * 0.5, tintR: 0xffb090 } });
    far(L, 'dome', 0, 0); L.cluster(0, 6).look(0, 20, -60);
    L.put('oak2', -4, -12, { s: 1.4 }); L.put('pool', 12, -6);
    L.spots(-8, 2, 8, 4, 2, -4).ends(0, 20, 0, 26);
    far(L, 'duct', 0, 30, { ry: PI });
    ring(L, OAKS, 16, 26, 48); low(L, ['flowers', 'flowers', 'tuftGrass'], 120, 30); low(L, ['haemanthus'], 30, 16); low(L, ['bush'], 14, 34, { skip: (x, z) => Math.hypot(x, z) < 18 });
    L.emit('sparkle', 8, 1.5, 4, 4, 0xd0ff60); L.emit('sparkle', -6, 1.5, -2, 5, 0xd0ff60);
    L.light(0, 8, 6, 0x90a8ff, 20, 30);
    L.grade = { weather: 'flies', stars: 2 };
    L.cams = { reveal: [[4, 1.5, 22], [0, 14, -30]] };
    if (o.ch === 6) { L.mark('rite', -3, -7.5, PI); far(L, 'graveMound', -3, -9); L.cams.rite = [[1.5, 1.8, -4], [-3, 0.8, -8.5]]; }
  },
  penthouse(L) {
    // the terrace faces -z over the city
    L.put('terrace', 0, 0, { ry: PI, solid: false });
    L.area(-11, 11, -8.2, 8.5).cluster(0, -4.5).look(0, -10, -400);
    L.solid(-7, -2, 1.2); L.solid(10, -7, 1.1); L.solid(-10, -7, 1.1); L.solid(8, 5.5, 1.2); L.solid(6, 7.6, [2, 0.6]); L.solid(-6, 7.6, [2, 0.6]);
    L.spots(3, -7.5, -4, -7.5).ends(0, 1.5, 0, 6);
    L.mark('c', 3.5, -6, -2.2);
    L.light(-4, 4, 6, 0xffd8a0, 14, 14); L.light(4, 4, 6, 0xffd8a0, 14, 14);
    const river = (x, z) => Math.abs(x - 120 - Math.sin(z * 0.004) * 120);
    L.height = land({ amp: 4, freq: 0.01, mtn: 700, range: 'alps', from: 1400, to: 3000, hills: 30, shape: (x, z, h) => -190 + h - 12 * (1 - smooth((river(x, z) - 30) / 30)) });
    L.ground = { ...TURF, inner: 100, n: 120, mask: (x, z) => (1 - smooth((Math.hypot(x, z) - 500) / 200)) * 0.6, b: 'paving' };
    L.water = { y: -196, color: 0x0a2a38, shallow: 0x1a5a68, wave: 0.2 };
    L.green = true; L.high = true;
    for (let i = 0; i < 70; i++) {
      const a = L.r() * 6.28, d = L.r.range(110, 900), x = Math.cos(a) * d, z = Math.sin(a) * d;
      if (river(x, z) < 70 || (Math.abs(x) < 60 && z < 0 && d < 400)) continue;
      far(L, L.r.pick(['sky1', 'sky2', 'sky3']), x, z, { y: -192, s: L.r.range(0.6, 1.3) * (d < 250 ? 0.8 : 1), ry: L.r() * 6, many: true });
    }
    ring(L, ['farTree'], 200, 300, 1200, { s0: 1.5, s1: 3, shadow: false, skip: (x, z) => river(x, z) < 60 });
    L.surface = L.height; L.height = () => 0; L.camBox = [-11.5, 11.5, -9.5, 8.5];
    L.flyers = [[-30, 6, -50], [25, 14, -80], [-60, -10, -120], [50, 0, -60]];
    L.traffic = [['yacht', 0, 40, -220, 160], ['yacht', 100, 80, -400, 240], ['shuttleCraft', -80, -20, -150, 120]];
    L.cams = { reveal: [[3, 2.4, 0], [0, -20, -300]] };
    L.shots = [[[4, 2.4, 1.5], [-1, 0.8, -12]], [[-4.5, 1.8, -8], [0, 1.3, -4]]];
  },
  yorkton(L) { city(L); },
  bazaar(L) { city(L, true); },
  meadow(L) {
    country(L, { R: 30, land: { mtn: 400, mask: (x, z) => smooth((z + 100) / 300), shape: (x, z, h) => h - smooth((-z - 40) / 50) * 30 } });
    L.water = { y: -14, color: 0x0a2a38, shallow: 0x1a6070, wave: 0.3, chop: 0.8 };
    L.cluster(0, 0).look(0, 0, -200);
    L.put('stable', -16, 4, E); for (let i = 0; i < 4; i++) L.put('fence', 12, -8 + i * 6, E);
    L.put('haystack', -12, 14); L.beast('horse2', -9, 2, 1.2); L.beast('horse', 16, 4, -1, { graze: 1 }); L.beast('horse2', 18, -4, 2, { graze: 1 });
    L.mark('far', 6, -20, 0.3);
    ring(L, OAKS, 30, 32, 90, { a0: 0.2, a1: 2.9 }); low(L, ['flowers'], 80);
    far(L, 'yacht', 80, -300, { y: 50, ry: 2 });
  },
  institute(L) {
    L.ground = { a: 'marble', b: 'paving', inner: 80, mask: (x, z) => smooth((Math.abs(x) - 30) / 4) * 0.8, tintA: 0xd8d0c8 };
    L.area(-26, 26, -14, 30).cluster(0, 8).look(0, 60, -160);
    L.put('rostrum', 0, -22); L.mark('top', 0, -21, 0, 4.03); L.light(0, 10, -14, 0xffd8a0, 60, 30); L.light(-3, 5, 4, 0xffc890, 14, 16);
    far(L, 'instituteFace', 0, -150);
    for (const s of [-1, 1]) {
      for (let z = -20; z <= 30; z += 10) { L.put('pillar', s * 28, z); L.put('brazier', s * 24, z + 5); }
      L.put('statue', s * 14, -20); far(L, 'shuttleCraft', s * 60, 10, { ry: s * 0.5 });
      for (let z = -10; z <= 30; z += 20) L.put('standard', s * 20, z, { tint: 0xa01c14 });
    }
    for (let i = 0; i < 6; i++) far(L, 'mesa', (i % 2 ? 1 : -1) * L.r.range(150, 300), L.r.range(-50, 300), { s: L.r.range(1.5, 3), ry: L.r() * 6 });
    L.folk(50, -18, 18, -10, 26, { at: [0, -22] });
    L.cams = { wide: [[10, 6, 26], [0, 8, -22]], reveal: [[-8, 2.5, 22], [0, 50, -150]] };
    L.grade = { dens: 0.0012, exp: 1.6, hemi: 0.8, hemiC: 0x8090c0, power: 1.0 };
  },

  // ------------------------------------------------------------ the valley of the Institute
  highlands(L) {
    country(L, { R: 34, land: { amp: 3, mtn: 800, shape: (x, z, h) => h - smooth((-z - 36) / 80) * 40 - smooth((x - 30) / 20) * 6 * (1 - smooth((Math.abs(z - 10) - 40) / 40)) }, ground: { a: 'grass', tintA: 0xa0c080 } });
    L.water = { y: -3, x: 110, z: 10, w: 160, d: 200, color: 0x0c2430, shallow: 0x2a5a60, wave: 0.05 };
    L.area(-30, 30, -32, 30).cluster(0, 6).look(100, 150, -800);
    L.put('watchKeep', -14, -22); L.mark('far', 0, -14);
    far(L, 'ruinFort', -20, 14, { ry: E }); for (let i = 0; i < 14; i++) { if (i === 10 || i === 11) continue; const a = i / 14 * 6.283; L.solid(-20 - Math.sin(a) * 6, 14 - Math.cos(a) * 6, 1.2); }
    far(L, 'cache', -19, 14, { s: 1.3 });
    L.spots(-17, 14, 8, -28, 26, 8).ends(0, 16, 0, -20);
    for (let i = 0; i < 4; i++) L.beast(i % 2 ? 'sheep' : 'goat', 24 + (i % 2) * 3, 13 + i * 2.5, i * 1.7, { graze: 1 });
    far(L, 'castleMars', -260, -420, { y: -10, s: 1.3, ry: 0.5 });
    olympusFar(L, 300, -1300, 520);
    ring(L, ['godtree', 'greatFir'], 14, 250, 450, { a0: -1.2, a1: -0.5, s0: 1.5, s1: 2.2 });
    ring(L, ['farTree'], 200, 200, 600, { a0: -1.4, a1: -0.3, s0: 1.5, s1: 2.5, shadow: false });
    L.scatter(['pine', 'pine2', ...ROCKS], 26, [-40, 30, -34, 40], { s0: 1, s1: 1.8, skip: (x, z) => Math.hypot(x, z - 4) < 10 || (Math.abs(x - 4) < 12 && z < 22) });
    low(L, ['scrub', 'tuftGrass', 'flowers'], 80, 32);
    L.cams = { reveal: [[4, 4, 14], [200, 260, -900]] };
  },
  plains(L) {
    country(L, { R: 30, land: { amp: 1, mtn: 500, from: 800, hills: 20 }, ground: { a: 'stubble', b: 'dirt', tintA: 0xd8c090 }, grass: { color: 0x7a6020, tip: 0xd8b050, tall: 0.5, mask: (x, z) => smooth((Math.hypot(x, z) - 14) / 6) } });
    L.cluster(0, 4).look(0, 10, -200); arena(L, 0, 0, 14);
    far(L, 'picnic', 0, -17); L.solid(0, -17, [1.5, 0.6]);
    far(L, 'skyTable', 0, -8, { y: 5, tag: 'table' }); L.mark('top', -1.6, -7, 0, 5); L.mark('top2', 1.6, -7, 0, 5);
    L.traffic = [['dropship', 0, 45, -80, 90]];
    far(L, 'castleCeres', 120, -320, { ry: -0.3 }); olympusFar(L, -400, -1400);
    ring(L, ['haystack'], 14, 30, 90); ring(L, ['grain'], 250, 18, 50, { shadow: false, s0: 1, s1: 1.4 });
    ring(L, OAKS, 60, 90, 160, { a0: 0.3, a1: 2.8 });
  },
  camp(L, o) {
    const snow = !!o.snow, ravine = o.ch === 32;
    country(L, { R: 30, snow, land: { amp: 1.5, shape: (x, z, h) => h + smooth((Math.abs(x) - (ravine ? 16 : 24)) / 25) * 18 }, ground: snow ? {} : { a: 'forest', b: 'dirt' }, grass: { tall: 0.35 } });
    L.area(ravine ? -15 : -22, ravine ? 15 : 22, -30, 30).look(0, 6, -60);
    if (ravine) {
      L.cluster(0, 20); L.mark('far', 2, 4, 0);
      sneak(L, { w: 11, z0: 20, len: 46 });
      cover(L, [[-6, 15], [6, 9], [-5, 2], [7, -6], [-7, -12], [5, -18], [-4, -22]], ['fern', 'bush', 'fern', 'rock1', 'fern', 'bush', 'fern']);
      L.put('cairn', 9, -26); L.wood = true;
    } else {
      L.cluster(0, 1.2, 0, 2.3); L.campfire(0, 1.2);
      L.put('leanTo', -7, -5, 0.8); L.put('leanTo', 7, -6, -0.8); L.put('log', 0, -5, { s: 0.7 }); L.put('woodpile', -6, 5, 1); L.put('rack', 8, 3, -1.2);
      if (snow) { L.put('tentWar', -12, 6, 1.2); L.put('tentWar', 12, -12, -0.5); far(L, 'castleApollo', 150, -500); }
      else L.put('houseStandard', 4, -7);
      L.mark('far', 2, -18, 0); L.mark('rite', -1.7, 2.6, yawTo(-1.7, 2.6, 0, 1.2));
    }
    ring(L, snow ? FIRS : [...OAKS, ...FIRS], 110, 26, 110, { skip: (x, z) => Math.abs(x) < 20 && Math.abs(z) < 40 });
    ring(L, ROCKS, 20, 22, 40);
    if (!snow) low(L, ['fern', 'bush', 'fern'], 60, 28, { skip: (x, z) => Math.hypot(x, z) < 6 });
  },
  gate(L, o) {
    if (o.ch === 35) return courtyard(L, 'Mars', o, true);
    const snow = o.ch >= 34;
    country(L, { R: 30, snow, land: { amp: 2, mtn: 700, shape: (x, z, h) => h + smooth((-z - 30) / 60) * 14 }, ground: snow ? {} : { b: 'mud', tintB: 0xffffff, mask: (x, z) => Math.max(1 - smooth((Math.abs(x) - 3) / 3), (1 - smooth((Math.hypot(x, z) - 12) / 6)) * 0.6) } });
    L.area(-26, 26, -20, 28).cluster(0, 6).look(0, 14, -28); arena(L, 0, 2, 14);
    front(L, 'Mars', 0, -28); L.mark('far', 0, -18, 0);
    far(L, 'castleMars', 0, -90, { y: 16 });
    for (const s of [-1, 1]) { L.put('palisade', s * 20, -8, s * 0.4); L.put('palisade', s * 22, 8, s * 1.2); L.put('standard', s * 9, -19, { tint: 0xa01c14 }); }
    if (o.ch === 43) { for (const [x, z] of [[-24, 18], [24, 16], [-30, -6]]) { far(L, 'tentWar', x, z, { tint: 0x504858 }); L.fire(x, L.height(x, z) + 1, z, 4); } L.emit('smoke', 10, 20, -60, 6); }
    woods(L, snow, 45, { a0: -0.2, a1: 3.3 });
    ring(L, ROCKS, 16, 30, 60, { a0: 0, a1: 3.1 });
  },
  tower(L, o) {
    if (o.ch === 29) {
      // on the battlements of Castle Mars
      country(L, { R: 20, grass: false, land: { amp: 4, flat: null, base: () => -30, mtn: 600 } });
      L.box('castle', 0, -32, 0, 40, 32, 8, { tile: 4, tint: 0xc8b8b0 });
      L.box('flag', 0, 0, 0, 40, 0.05, 8, { tile: 3 });
      for (let x = -19; x <= 19; x += 2.2) L.box('castle', x, 0, -3.7, 1.2, 1.5, 0.6, { tile: 3, tint: 0xc8b8b0 });
      L.box('castle', 0, 0, -3.7, 40, 0.8, 0.6, { tile: 3 }); L.box('castle', 0, 0, 3.7, 40, 1, 0.6, { tile: 3 });
      far(L, 'towerMars', -24, 0, { y: -12 }); far(L, 'towerMars', 24, 0, { y: -12 });
      L.surface = L.height; L.height = () => 0.05; L.high = true;
      L.area(-16, 16, -3, 3).cluster(0, 0).look(0, -10, -300);
      L.put('brazier', -5, 2); L.put('brazier', 6, 2); L.put('standard', 10, -2.5, { y: 0, tint: 0xa01c14 });
      ring(L, ['farPine', 'farTree'], 250, 60, 500, { shadow: false, dy: -30 });
      for (let i = 0; i < 6; i++) L.emit('fire', L.r.range(-200, 200), -28, L.r.range(-300, -120), 5);
      return;
    }
    country(L, { R: 26, land: { amp: 2, mtn: 600, shape: (x, z, h) => h - smooth((-z - 26) / 60) * 60 } });
    L.area(-22, 22, -24, 22).cluster(0, -6).look(40, -40, -350);
    L.put('crookedTower', -16, 6, 0.6); L.campfire(8, 6); L.put('leanTo', 13, 10, -2);
    L.spots(2, -22).ends(0, 10, 0, 18);
    L.cams = { reveal: [[-2, 7, -18], [45, -40, -360]] };
    far(L, 'castleCeres', 50, -380, { y: -60, s: 1.3 });
    for (let i = 0; i < 5; i++) { const x = -60 + i * 50, z = -300 - (i % 2) * 40; L.emit('smoke', x, -55, z, 10); L.emit('fire', x, -58, z, 12); }
    ring(L, ['oak', 'autumn'], 60, 40, 120, { x: 50, z: -380 });
    ring(L, [...FIRS, ...ROCKS], 40, 28, 80, { a0: 0.2, a1: 2.9 });
    olympusFar(L, -500, -1400, 500);
  },
  lake(L, o) {
    const shore = x => -16 + Math.sin(x * 0.05) * 4;
    country(L, { R: 30, land: { amp: 1.5, mtn: 800, shape: (x, z, h) => h - smooth((shore(x) - z) / 14) * 5 + smooth((-z - 250) / 100) * 20 }, ground: { b: 'mud', tintB: 0xffffff, mask: (x, z) => 1 - smooth((z - shore(x) - 2) / 5) } });
    L.water = { y: -1.2, color: 0x0c2430, shallow: 0x2a5a60, wave: 0.04, chop: 0.6 };
    L.area(-26, 26, -14, 26).cluster(0, 0).look(0, 10, -200); arena(L, 0, 4, 13);
    L.mark('far', 18, 14, -2);
    if (o.mood === 'dusk') {
      L.wade = true; L.mark('wade', -1, -25, 0.3, -2.5); L.mark('wade2', 1.2, -25.5, -0.3, -2.5);
      L.mark('far', 4, -12, PI); L.campfire(-10, -10); L.campfire(12, -9);
      L.cams = { rite: [[3.5, 0.2, -30], [0, -0.6, -20]] };
      L.shots = [[[-3, 0.3, -29], [0.5, -0.6, -22]], [[6, 2.5, -8], [0, -1, -25]]];
      for (let i = 0; i < 4; i++) L.beast(i % 2 ? 'horse' : 'horse2', -6 + i * 5 + (i > 1 ? 6 : -4), -9, PI + (i - 1.5) * 0.3);
    } else low(L, ['flowers'], 100, 28, { skip: (x, z) => z < shore(x) + 3 });
    for (let i = 0; i < 60; i++) { const x = L.r.range(-80, 80); if (Math.abs(x) > 8) far(L, 'reeds', x, shore(x) - L.r.range(2, 6), { many: true, s: L.r.range(0.8, 1.3), ry: i }); }
    woods(L, false, 40, { a0: 0.1, a1: 3.0, list: [...OAKS, ...FIRS] });
    ring(L, ['farPine'], 200, 300, 500, { a0: 3.4, a1: 6, shadow: false, s0: 1.5, s1: 2.5 });
  },
  minerva(L, o) { courtyard(L, 'Minerva', o, true); },
  yard(L, o) { courtyard(L, o.ch >= 36 ? 'Ceres' : 'Mars', o, false); },
  woods(L) {
    country(L, { R: 26, land: { amp: 1.5, mtn: 0, hills: 30 }, ground: { a: 'forest', b: 'mud', tintB: 0xffffff }, grass: { color: 0x2e4a18, tip: 0x6a8a38, tall: 0.35 } });
    L.cluster(0, 0).look(0, 15, -40); L.wood = true;
    ring(L, ['godtree'], 9, 22, 50, { s0: 0.9, s1: 1.3 }); ring(L, ['greatFir', 'godtree', 'oak2'], 40, 40, 130);
    ring(L, OAKS, 16, 14, 30);
    low(L, ['fern'], 140, 30, { s0: 1, s1: 1.8, skip: (x, z) => Math.hypot(x, z) < 4 }); low(L, ['bush'], 16, 26, { skip: (x, z) => Math.hypot(x, z) < 10 });
    L.put('log', -8, -6, 0.5); L.put('rock2', 9, -4);
    L.extras.push({ k: 'shafts', n: 8, x: 0, z: 0, r: 20 });
    L.emit('mist', 0, 1, -10, 3); L.emit('mist', 8, 1, 4, 2);
  },
  field(L, o) {
    if (o.ch === 32) return courtyard(L, 'Minerva', o, true);
    if (o.ch >= 36) return courtyard(L, 'Ceres', o, false);
    country(L, { R: 30, land: { amp: 1.5, mtn: 600 }, ground: { b: 'mud', tintB: 0xffffff, mask: (x, z) => 1 - smooth((Math.hypot(x, z) - 10) / 6) }, grass: { tall: 0.7, color: 0x5a5a20, tip: 0xb0a050 } });
    L.cluster(0, 2).look(0, 14, -60); arena(L, 0, 0, 11);
    far(L, 'ashRing', 0, 0, { s: 1.5 });
    front(L, 'Minerva', 0, -50, 2); far(L, 'castleMinerva', 0, -110);
    far(L, 'skyTable', 25, -25, { y: 22 }); olympusFar(L, 500, -1400);
    for (let i = 0; i < 10; i++) { const s = i < 5 ? -1 : 1; far(L, 'standard', s * 24, -12 + (i % 5) * 6, { tint: s < 0 ? 0xa01c14 : 0x2a4a9a, ry: -s * E }); }
    for (let i = 0; i < 8; i++) far(L, 'throng', (i < 4 ? -1 : 1) * 27, -9 + (i % 4) * 6, { ry: i < 4 ? E : W_, many: true });
    L.emit('smoke', -30, 0, -30, 5); L.emit('smoke', 35, 0, 20, 4);
    ring(L, ['olive', 'rock2'], 40, 45, 120, { a0: -0.3, a1: 3.4 }); low(L, ['flowers'], 60, 34, { skip: (x, z) => Math.hypot(x, z) < 16 });
  },
  river(L, o) {
    const snow = o.ch >= 35, bank = x => -18 + Math.sin(x * 0.04) * 3;
    const bed = (x, z) => 1 - smooth((Math.abs(z - bank(x) + 12) - 8) / 6);
    country(L, { R: 28, snow, land: { amp: 1.5, mtn: 700, shape: (x, z, h) => h - bed(x, z) * 4 }, ground: snow ? { b: 'mud', mask: (x, z) => Math.max(bed(x, z), (1 - smooth((Math.hypot(x, z) - 8) / 8)) * 0.4) } : { a: 'mud', b: 'snow', mask: (x, z) => smooth((fbm(x * 0.08, z * 0.08, 4) - 0.45) * 4) * (1 - bed(x, z)) }, grass: false });
    if (!snow) L.grade = { weather: 'snow', snow: 0.4 };
    L.water = { y: -1.8, color: 0x0a1a24, shallow: 0x1e3a48, wave: 0.05, chop: 1, flow: [2, 0] };
    L.area(-24, 24, -16, 24).cluster(0, 2).look(0, 4, -40); arena(L, 0, 2, 13);
    far(L, 'bridge', snow ? 0 : 30, bank(0) - 12, { ry: E, y: -5.3, s: 1.1 });
    L.mark('far', 0, -15, 0);
    if (snow) { L.put('brazier', -5, -16); L.put('brazier', 5, -16); L.put('tentWar', 20, -4, -1); L.put('palisade', -20, -8, 0.3); }
    else { L.beast('quietus', -16, 14, 0.8); L.beast('horse2', 16, 16, -1); }
    woods(L, true, 45, { skip: (x, z) => bed(x, z) > 0 || Math.abs(z + 30) < 20 });
    ring(L, ROCKS, 20, 26, 60, { skip: (x, z) => bed(x, z) > 0.2 });
  },
  snow(L, o) {
    country(L, { R: 28, snow: true, land: { amp: 2, mtn: 800, range: 'alps' } });
    L.cluster(0, 4).look(0, 6, -30); arena(L, 0, 2, 12);
    if (o.ch === 34) { L.put('caveMouth', 0, -16, { solid: false }); L.solid(0, -20, [6.5, 5]); L.light(0, 2, -13, 0xff9040, 20, 14, true); }
    if (o.mood === 'fire') { L.campfire(0, -1.5); L.put('log', 4, -4, { s: 0.6, ry: 0.6 }); L.marks = {}; L.cluster(0, 2.5, 0, 1.3); }
    if (o.ch === 38) { for (let i = 0; i < 4; i++) L.put('palisade', -12 + i * 8, -16, (i - 1.5) * 0.2); L.campfire(-6, 8); }
    L.mark('far', 6, -14, -0.3);
    if (o.ch === 37) far(L, 'castleJupiter', -200, -500, { s: 1.3 });
    woods(L, true, 24, { n: 110 }); ring(L, ROCKS, 12, 18, 40); ring(L, ['drift'], 10, 16, 40, { dy: -0.2 });
    if (o.ch === 34 && o.mood === 'overcast') L.beast('wolf', -20, -10, 1);
  },
  snowfield(L) {
    const ice = (x, z) => 1 - smooth((Math.abs(z + 22 + Math.sin(x * 0.03) * 5) - 9) / 3);
    country(L, { R: 28, snow: true, land: { amp: 1, mtn: 700, range: 'alps', shape: (x, z, h) => h * (1 - ice(x, z)) - ice(x, z) * 0.6 }, ground: { b: 'ice', gloss: 0.9, mask: ice } });
    L.cluster(0, 0).look(0, 10, -200);
    L.mark('rite', 0, -15, PI);
    far(L, 'castleApollo', 80, -450, { s: 1.3 });
    for (let i = 0; i < 4; i++) L.beast(i % 2 ? 'horse' : 'horse2', -8 + i * 5, -40 - (i % 2) * 3, 0.2 * i);
    for (const x of [-6, 6]) far(L, 'standard', x, -38, { tint: 0xe8e0f0 });
    woods(L, true, 60, { a0: 0.2, a1: 2.9 });
  },
  apollo(L, o) {
    country(L, { R: 32, snow: true, land: { amp: 1.5, mtn: 700 }, ground: { b: 'cobble', mask: (x, z) => Math.max(1 - smooth((Math.abs(x) - 4) / 2), o.ch === 38 && o.title !== 'Wolves at the door' ? (1 - smooth((Math.hypot(x, z) - 14) / 4)) * 0.8 : 0) } });
    far(L, 'castleApollo', 0, -80); L.look(0, 25, -80);
    L.light(0, 12, -38, 0xffd890, 200, 60);
    if (o.title === 'Wolves at the door') {
      L.area(-20, 20, -30, 30).cluster(0, 26);
      sneak(L, { start: [0, 26], tasks: [[-11, 10], [11, -6], [-4, -24]], routes: [[[-10, 18], [10, 18]], [[10, 2], [-10, 2]], [[-10, -15], [10, -15]]] });
      L.put('cart', -15, 10, 0.3); L.put('cart', -15, 6, -0.2); L.put('sacks', -13, 13); L.put('haystack', -17, 14);
      for (let i = 0; i < 3; i++) L.put('fence', 17, -12 + i * 6, E);
      for (let i = 0; i < 5; i++) L.beast('sheep', 14 + (i % 2) * 1.5, -11 + i * 2.4, i * 2, { graze: 1 });
      L.put('rack', -4, -27); L.put('rack', -7, -27); L.put('tentWar', 14, 14, -1); L.put('tentWar', -16, -12, 1); L.put('tentWar', 12, -24, -0.4);
      L.put('brazier', 6, 22); L.put('brazier', -6, -4); L.put('brazier', 6, -20);
      cover(L, [[-5, 21], [5, 13], [-7, 6], [5, -1], [-6, -10], [4, -11], [-9, -19], [3, -19]], ['crates', 'haystack', 'barrels', 'crates', 'lumber', 'sacks', 'crates', 'barrels']);
    } else {
      L.cluster(0, 4); arena(L, 0, 0, 14); L.mark('far', 0, -20, 0);
      for (const s of [-1, 1]) { for (let z = -24; z <= 16; z += 10) { L.put('brazier', s * 17, z); L.put('standard', s * 19, z + 5, { tint: 0xe8e0f0 }); } L.put('statue', s * 10, -34); }
    }
    woods(L, true, 45, { a0: -0.4, a1: 3.5 });
  },
  pass(L, o) {
    const walls_ = o.ch === 40;
    country(L, { R: 28, snow: true, land: { amp: 2, mtn: 900, range: 'dolomites', from: 200, shape: (x, z, h) => h + smooth((Math.abs(x) - 34) / 80) * 50 }, ground: { b: 'scree', mask: (x, z) => smooth((fbm(x * 0.07, z * 0.07, 5) - 0.55) * 5) * 0.7 } });
    L.cluster(0, 4).look(0, 20, -100); arena(L, 0, 2, 14);
    if (walls_) { front(L, 'Jupiter', 0, -30, 2); far(L, 'castleJupiter', 0, -120, { y: 10 }); L.mark('far', 0, -20, 0); L.emit('smoke', -20, 10, -40, 6); }
    else { far(L, 'castleJupiter', 60, 300, { ry: PI }); olympusFar(L, 0, -900, 450); L.look(0, 400, -900); }
    ring(L, ['outcrop', ...ROCKS, 'basalt1'], 30, 24, 60, { skip: (x, z) => Math.abs(x) < 18 });
    ring(L, FIRS, 50, 30, 90, { skip: (x, z) => Math.abs(x) < 22 || (walls_ && z < -20) });
    if (o.ch === 41) { L.arena.r = 14; for (let i = 0; i < 10; i++) { const a = i * 0.63; far(L, 'floatRock', Math.cos(a) * L.r.range(30, 60), Math.sin(a) * L.r.range(30, 60), { y: L.r.range(45, 75), s: L.r.range(0.6, 1.4) }); } }
  },
  siege(L) {
    country(L, { R: 30, land: { amp: 1.5, mtn: 700, range: 'alps' }, ground: { b: 'mud', tintB: 0xffffff, mask: (x, z) => (1 - smooth((Math.hypot(x, z) - 14) / 6)) * 0.7 } });
    L.cluster(0, 6).look(0, 14, -30); arena(L, 0, 0, 16);
    front(L, 'Jupiter', 0, -30, 2); far(L, 'castleJupiter', 0, -110, { y: 6 });
    for (const s of [-1, 1]) { L.put('palisade', s * 22, 0, E); L.put('standard', s * 20, 14, { tint: 0xc02a20 }); far(L, 'tentWar', s * 26, 20); }
    L.emit('smoke', 15, 14, -50, 6); L.fire(-24, 0.5, -14, 3);
    woods(L, false, 50, { a0: -0.2, a1: 3.3 }); olympusFar(L);
  },
  olympus(L) {
    L.height = land({ amp: 10, freq: 0.004, mtn: 800, range: 'alps', from: 900, to: 2500, base: () => -700, seed: 3 });
    L.ground = { ...TURF, inner: 200, n: 100, cap: -300 };
    L.high = true; L.green = true;
    L.box('marble', 0, -3, 0, 64, 3, 64, { tile: 4 }); far(L, 'floatRock', 0, -10, { y: -16, s: 7 });
    L.box('carpet', 0, 0, -6, 4, 0.03, 40, { tint: 0xff5040, tile: 2 });
    L.surface = L.height; L.height = () => 0;
    L.area(-26, 26, -22, 28).cluster(0, 4).look(0, 30, -50); arena(L, 0, 4, 14);
    far(L, 'olympusPalace', 0, -50, { y: 2, s: 1.2 }); L.box('marble', 0, -3, -50, 70, 3, 40, { tile: 4 });
    for (let i = -3; i <= 3; i++) { for (const s of [-1, 1]) far(L, 'balustrade', s * 31, i * 8, { ry: E }); far(L, 'balustrade', i * 8, 31); }
    for (const s of [-1, 1]) {
      for (let z = -16; z <= 20; z += 12) { L.put('pillar', s * 22, z); L.put('brazier', s * 18, z + 6); }
      L.put('statue', s * 12, -22); L.put('planter', s * 26, 0, E); L.put('standard', s * 8, -24, { tint: 0xd8a030 });
    }
    L.mark('far', 0, -18, 0);
    far(L, 'shuttleCraft', 60, 10, { y: 0, ry: -0.6 }); L.box('marble', 60, -3, 10, 30, 3, 30, { tile: 4 });
    for (let i = 0; i < 12; i++) { const a = i * 0.52; far(L, 'floatRock', Math.cos(a) * L.r.range(120, 300), Math.sin(a) * L.r.range(120, 300), { y: L.r.range(-80, 20), s: L.r.range(2, 5) }); }
    L.folk(24, -16, 16, -14, 22, { at: [0, 4] });
    L.grade = { dens: 0.0004, fogY: -700 };
  },
};

function city(L, door) {
  L.ground = { a: 'floor', b: 'paving', tintA: 0xc0c8d8, inner: 50, mask: x => smooth((Math.abs(x) - 7) / 1.5) };
  L.area(-7, 7, -12, 30).cluster(0, door ? -6 : 0).look(0, 6, -14);
  street(L, L.r, 50, -14, 10, { solid: true });
  L.put('dragonDoor', 0, -14); L.light(0, 6, -9, 0xc040ff, 40, 24); if (door) L.light(1.5, 3.5, -11.5, 0xffc0a0, 10, 12);
  for (const s of [-1, 1]) far(L, 'shop2', s * 14, -22);
  if (door) { L.marks = {}; L.mark('a', -0.6, -7, PI - 0.2); L.mark('b', 0.4, -9.6, -0.2); L.mark('c', 1.4, -7.4, PI + 0.4); L.mark('d', -2.2, -6.6, PI - 0.5); L.cx = 0; L.cz = -8; L.clear.push([0, -8, 5]); }
  L.folk(14, -6, 6, -4, 30, { walk: 1 });
}

// Inside the walls of a castle.
function courtyard(L, house, o, stealth) {
  const snow = o.ch >= 35 || o.mood === 'snow', R = 30, tower = house === 'Mars' ? 'towerMars' : 'towerMinerva';
  const dye = HOUSE[house.toLowerCase()];
  L.height = () => 0;
  L.ground = { a: snow ? 'snow' : 'cobble', b: snow ? 'cobble' : 'dirt', tintA: snow ? 0xffffff : 0xe0d0c0, tintB: snow ? 0xffffff : 0x908478, inner: 50, mask: (x, z) => smooth((fbm(x * 0.1, z * 0.1, 2) - (snow ? 0.5 : 0.55)) * 4) * 0.8 };
  if (snow) L.snowy = true; else L.green = true;
  L.walled = true; walls(L, house, R, tower);
  L.area(-26, 26, -26, 26).look(0, 12, -30);
  far(L, 'castle' + house, 0, -75, { y: house === 'Mars' ? 6 : 0 });
  for (const [x, z] of [[-24, -24], [24, -24], [-24, 24], [24, 24]]) L.put('brazier', x, z);
  for (const x of [-12, 12]) L.put('standard', x, -26, { tint: dye });
  if (stealth) {
    L.cluster(0, 22);
    sneak(L, { start: [0, 23], tasks: [[-12, 8], [12, -8], [-6, -22]], routes: [[[-12, 15], [12, 15]], [[12, 0], [-12, 0]], [[-12, -15], [12, -15]]] });
    if (house === 'Minerva') {
      L.put('fountain', 0, 7.5, { s: 0.8 }); L.put('stable', -20, -24, 0.3); L.put('colonnade', 22, -10, W_); L.put('colonnade', -22, 10, E);
      L.put('mapTable', 13.5, -9, { s: 1.6 }); L.put('well', 16, -4); L.put('sacks', 14, -11);
      for (const [x, z] of [[-18, -6], [18, 12], [8, 20]]) L.put('olive', x, z);
      cover(L, [[-6, 19], [6, 11], [-8, 3], [7, 4], [-5, -5], [4, -11], [-10, -11], [6, -19]], ['hedge', 'hedge', 'crates', 'hedge', 'barrels', 'hedge', 'haystack', 'crates']);
      L.blaze = [-20, 3, -23];
    } else {
      L.put('well', 0, 7.5); L.put('lodge2', 22, -12, W_); L.put('lodge1', -22, 12, E); L.put('lodge1', 21, 14, W_);
      L.put('mapTable', 13.5, -9, { s: 1.6 }); L.put('houseStandard', -6, -25); L.box('castle', -6, 0, -25.5, 1.6, 2.4, 0.8, { solid: true });
      cover(L, [[-6, 19], [6, 11], [-8, 3], [7, 4], [-5, -5], [4, -11], [-10, -11], [6, -19]], ['crates', 'barrels', 'lumber', 'cart', 'crates', 'woodpile', 'barrels', 'crates']);
      L.blaze = [0, 0, -260]; L.cams = { fire: [[0, 60, -120], [0, 0, -260]] };
    }
    return;
  }
  L.cluster(0, 4); arena(L, 0, 2, 13);
  if (house === 'Mars') {
    if (o.mood === 'fire') { L.put('pyre', 0, -3); L.fire(0, 0.6, -3, 3); L.put('feastTable', -9, -6, 0.6); L.put('feastTable', 9, -6, -0.6); L.put('feastTable', -10, 10, -0.5); }
    else far(L, 'ashRing', 0, 2);
    L.put('well', -18, -14); L.put('rack', 20, -10, W_); L.put('rack', 20, -6, W_); L.put('dummyPost', 18, 12); L.put('dummyPost', 20, 16); L.put('houseStandard', 0, -20);
    L.put('lodge2', -23, 6, E); L.put('cart', 16, -20, 0.5); L.put('barrels', -14, -22); L.put('woodpile', 22, 4, E);
  } else {
    L.put('barn', -21, -12, E); L.put('lodge2', 22, -8, W_); L.put('lodge1', 21, 14, W_); L.put('well', -18, 14); L.put('haystack', -20, 2); L.put('cart', 14, -21, 0.4); L.put('sacks', -14, -20); L.put('sacks', 15, 20);
    L.emit('chimney', -21, 12, -12, 3);
    if (o.mood === 'snow') far(L, 'ashRing', 0, 4);
  }
  for (let i = 0; i < 36; i++) { const a = i / 36 * PI * 2 + L.r() * 0.1, d = L.r.range(10, 15); L.crowd.push({ x: Math.cos(a) * d, z: 3 + Math.sin(a) * d, yaw: yawTo(Math.cos(a) * d, 3 + Math.sin(a) * d, 0, 3) }); }
  for (let i = L.crowd.length - 1; i > 0; i--) { const j = L.r.int(0, i); [L.crowd[i], L.crowd[j]] = [L.crowd[j], L.crowd[i]]; }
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
  if (R.arena) L.arena = { x: R.arena[0], z: R.arena[1], r: R.arena[2] };
  const a = L.marks.a, b = L.marks.b || a; L.cx = (a.x + b.x) / 2; L.cz = (a.z + b.z) / 2;
  L.look(0, 1.5, -hd);
  const order = (R.seats || []).map((s, i) => [s, (i * 7) % 23]).sort((p, q) => p[1] - q[1]);
  for (const [[x, y, z, yaw]] of order) L.crowd.push({ x, y, z, yaw: R.standing ? yawTo(x, z, 0, 0) : yaw, clip: R.standing ? 'stand' : 'table', keep: true });
  if (id === 'draft') { L.cx = 0; L.cz = 0; L.shots = [[[4, 8, 6], [0, 7.2, 0]], [[-9, 11, 9], [0, 6.5, 0]], [[1.5, 7.6, 2.6], [0, 7.5, 0]]]; L.extras.push({ k: 'shaft', a: [0, 16, 0], b: [0, 6, 0], r: 1.6, c: 0xffe0a0, o: 0.1 }); }
  if (id === 'hall') for (let i = 0; i < 3; i++) L.extras.push({ k: 'shaft', a: [7.5, 7, -6 + i * 6], b: [0, 0, -4 + i * 6], r: 1, c: 0xffd0a0, o: 0.05 });
  if (id === 'olympian') for (let i = 0; i < 4; i++) L.extras.push({ k: 'shaft', a: [9.5, 9, -9 + i * 6], b: [0, 0, -6 + i * 6], r: 1.3, c: 0xd8e4ff, o: 0.07 });
  if (id === 'cell') L.extras.push({ k: 'shaft', a: [0, 4.5, 0], b: [0, 0, 0], r: 1.8, c: 0xd0d8f0, o: 0.08 });
  if (id === 'cave') { L.shots = [[[0, 1.4, 3.2], [0, 0.6, -0.4]], [[2.6, 1.3, 2], [-0.6, 0.6, 0]]]; }
  if (id === 'grave') { L.put('graveMound', -1.3, -1.2, { solid: false }); }
  if (id === 'shuttle') L.shots = [[[0, 1.5, 3.6], [0, 1.1, -0.5]], [[0, 1.5, -3.4], [0, 1.1, 0]]];
}

export const SETS = [...Object.keys(S), ...Object.keys(ROOMS)];

// o: { course, len, pace, mood, snow, ch, title }
export function buildLayout(id, o = {}) {
  const L = new Layout(id, o);
  if (o.course && COURSES[o.course]) buildCourse(L, o.course, o);
  else if (ROOMS[id]) interior(L, id);
  else if (S[id]) S[id](L, o);
  else throw new Error(`Unknown set ${id}`);
  return L.finish();
}
