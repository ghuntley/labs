// Every place in the story, laid out from the kit built in Blender.
import { Layout, land, yawTo, fbm } from './world.js';
import { ROOMS } from './rooms.js';
import { smooth } from './util.js';
import { COURSES, buildCourse } from './courses.js';
import { SQUALL } from './looks.js';
import { SIGHTS, sightDir } from './modes.js';

const PI = Math.PI, E = PI / 2, W_ = -PI / 2;
const flat = (L, a, o = {}) => { L.ground = { a, b: o.b || a, inner: 60, ...o }; };
const far = { solid: false, many: true, shadow: false };
const GRASS = { color: 0x3a5a1c, tip: 0x8aa048, tall: 0.25 };

// Floating households and towers on the horizon.
function suburbs(L, n = 18, r0 = 90, r1 = 500, y0 = 30, y1 = 160, o = {}) {
  for (let i = 0; i < n; i++) {
    const a = L.r.range(o.a0 ?? 0, o.a1 ?? PI * 2), d = L.r.range(r0, r1);
    L.put(i % 2 ? 'podFar' : 'podFar2', (o.x || 0) + Math.cos(a) * d, (o.z || 0) + Math.sin(a) * d, { ...far, y: L.r.range(y0, y1), ry: L.r() * 6, s: L.r.range(0.9, 1.4) });
  }
}
function traffic(L, n = 8, y0 = 40, y1 = 90, span = 400, o = {}) {
  for (let i = 0; i < n; i++) {
    const dir = i % 2 ? 1 : -1, z = L.r.range(o.z0 ?? -200, o.z1 ?? -60);
    L.mover('farCar', L.r.range(-span, span), L.r.range(y0, y1), z, { k: 'lane', vx: dir * L.r.range(18, 35), span, ry: dir > 0 ? E : W_, tint: L.r.pick([0xffffff, 0xff8080, 0x80c0ff, 0xffe080]) });
  }
}
function craters(seed, depth = 6) {
  const C = []; for (let i = 0; i < 40; i++) C.push([(fbm(i, 1, seed) - 0.5) * 2400, (fbm(i, 7, seed) - 0.5) * 2400, 20 + fbm(i, 3, seed) * 160]);
  return (x, z) => {
    let h = (fbm(x * 0.004, z * 0.004, seed, 4) - 0.5) * depth * 6 + (fbm(x * 0.03, z * 0.03, seed + 1, 2) - 0.5) * 2;
    for (const [cx, cz, r] of C) {
      const d = Math.hypot(x - cx, z - cz) / r;
      if (d < 1.6) h += r * 0.18 * (d < 1 ? (d * d - 1) + 0.25 * d ** 4 : 0.25 * (1 - (d - 1) / 1.6) ** 2);
    }
    return h;
  };
}
function moonscape(L, y, o = {}) {
  const f = craters(o.seed || 3);
  L.surface = (x, z) => y + f(x, z) * (o.flat ? smooth((Math.hypot(x, z) - o.flat) / 100) : 1);
  L.ground = { a: 'moon', b: 'moondust', rock: 'moonrock', inner: 200, size: 5000, scale: 2, tintA: 0xa0a0a0, tintB: 0x909090 };
  return L.surface;
}

const S = {
  // ------------------------------------------------------------ inside the feed
  void(L) {
    L.void = true; L.area(-20, 20, -20, 20).cluster(0, 0);
    L.alone = true;
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4, d = 14 + (i % 5) * 9, w = L.r.range(4, 9);
      L.sign(Math.sin(a) * d, L.r.range(-8, 14), -Math.cos(a) * d - 10, w, w * 0.56, PI - a, i % 12);
    }
    ['gift', 'sneaker', 'sodaCan', 'doughnut', 'gryphon', 'swarp'].forEach((m, i) => {
      const a = i * 1.05 + 0.4, big = i > 3;
      L.mover(m, Math.sin(a) * 12, (i % 3) * 3 - 2, -Math.cos(a) * 12 - 6, { k: 'spin', s: big ? 1.2 : 6, rate: 0.4 + i * 0.07 });
    });
    L.cam('wide', [[0, 1.6, 6], [0, 2, -20]]).cam('rite', [[0, 1.6, 6], [0, 2, -20]]);
  },

  dream(L, o) {
    L.void = true; L.area(-14, 14, -50, 14).cluster(0, 0);
    const r = L.r;
    L.extras.push({ k: 'disc', r: 60, c: o.mood === 'nightmare' ? 0xff4020 : o.mood === 'memory' ? 0xffd8a0 : 0xffa0e0 });
    if (o.mood === 'nightmare') {
      L.alone = true;
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2, d = r.range(60, 140); L.put(i % 3 ? 'stack' : 'cooler', Math.cos(a) * d, Math.sin(a) * d, { ...far, s: 0.5, y: -10, ry: r() * 6 }); }
      for (let i = 0; i < 4; i++) L.put('shanty', Math.cos(i * 1.6) * 45, Math.sin(i * 1.6) * 45, { ...far, s: 0.6, y: -2, ry: i });
      for (let i = 0; i < 8; i++) L.mover('cubeTall', r.range(-25, 25), r.range(6, 25), r.range(-40, -12), { k: 'fall', s: r.range(2, 4), rate: r.range(0.1, 0.25) });
      for (let i = 0; i < 5; i++) L.emit('smoke', r.range(-30, 30), 0, r.range(-40, -10), 3);
    } else if (o.mood === 'memory') {
      // a half-remembered street that dissolves into the light
      L.ground = { a: 'mud', b: 'paving', inner: 50, innerZ: 70, cz: -18, mask: (x, z) => (z > -30 ? 1 : 0) * (Math.abs(x) < 9 ? 1 : 0), tintA: 0xd0c0b0 };
      L.height = (x, z) => -smooth((Math.max(Math.abs(x) - 12, Math.abs(z + 18) - 45)) / 20) * 30;
      for (let i = 0; i < 6; i++) for (const s of [-1, 1]) {
        const z = 10 - i * 7, m = ['shop1', 'shop3', 'shop4'][(i + (s > 0)) % 3];
        if (z < -26) continue;
        const it = L.put(m, s * 13, z, { ry: s > 0 ? W_ : E, s: 0.6, y: 0 }); L.front(it, 4.35, 5.3, 8, 1.8);
      }
      for (let i = 0; i < 8; i++) L.mover('head', (i % 2 ? 1 : -1) * r.range(5, 9), r.range(3, 6), 8 - i * 5, { k: 'spin', s: 1, rate: 1.2 });
      for (let i = 0; i < 10; i++) L.put(i % 2 ? 'ranch' : 'ranch2', (i % 2 ? 1 : -1) * r.range(40, 90), r.range(-120, 20), { ...far, y: r.range(5, 30), ry: r() * 6 });
      for (let i = 0; i < 6; i++) L.put('oak', (i % 2 ? 1 : -1) * 16, -34 - i * 4, { ...far, y: -1 });
      L.mark('start', 0, 10, PI); L.mark('a', 0, 8, PI);
      L.path = [[0, 10], [-4, -6], [4, -22], [0, -40]];
      L.cam('wide', [[3, 2.5, 14], [0, 3, -20]]);
      L.alone = true;
    } else {
      L.alone = true;
      for (let i = 0; i < 18; i++) {
        const a = i / 18 * PI * 2, d = r.range(14, 30);
        L.mover(['gift', 'ball', 'doughnut', 'sneaker', 'sodaCan'][i % 5], Math.cos(a) * d, r.range(-2, 12), Math.sin(a) * d, { k: 'spin', s: r.range(4, 8), rate: r.range(0.2, 0.6) });
      }
      for (let i = 0; i < 12; i++) { const a = i / 12 * PI * 2; L.sign(Math.sin(a) * 40, 4 + (i % 3) * 6, -Math.cos(a) * 40, 12, 7, PI - a, i); }
    }
    if (!L.cams.wide) L.cam('wide', [[0, 1.6, 6], [0, 2, -20]]);
  },

  // ------------------------------------------------------------ the moon strip
  strip(L) {
    flat(L, 'pavers', { b: 'floor', inner: 50, innerZ: 80, cz: -20, mask: x => smooth((Math.abs(x) - 8) / 2), tintA: 0xc0b8d0 });
    L.area(-11, 11, -62, 16).cluster(0, 6).look(0, 8, -70);
    L.put('bigDome', 0, -20, { y: 0, solid: false });
    const W = { shop1: 10, shop2: 12, shop3: 9, shop4: 11 };
    let i = 0;
    for (const s of [-1, 1]) for (let z = 24; z > -60;) {
      const m = Object.keys(W)[i++ % 4], w = W[m], c = z - w / 2;
      if (s > 0 && c < -10 && c > -30) { z = -30; continue; }
      const it = L.put(m, s * 16, c, { ry: s > 0 ? W_ : E }); L.front(it, 4.3, 5.3, w - 2, 1.9, i % 12);
      L.light(s * 10.5, 3.5, c, [0xff40a0, 0x40c0ff, 0xffb040, 0x60ff90][i % 4], 18, 16);
      z -= w + 1.5;
    }
    const mall = L.put('stuccoMall', 0, -72); L.front(mall, 6.15, 10, 9, 2.6, 3); L.light(0, 5, -62, 0xffa060, 40, 26);
    L.put('beetle', -8.5, -8, { ry: E }); L.light(-6, 4, -8, 0x60ff90, 14, 10);
    L.put('foamPool', 14, -20, { ry: PI }); L.emit('spray', 10.4, 2.8, -20, 0.8, 0x80ff60); L.light(13, 4, -20, 0x60ff80, 24, 14);
    L.solid(16, -20, [0.5, 12]);
    for (let z = 10; z > -60; z -= 14) for (const s of [-1, 1]) if (!(s < 0 && Math.abs(z + 8) < 5)) L.put('neonPost', s * 10.5, z + (s > 0 ? 6 : 0));
    for (let k = 0; k < 8; k++) L.sign(L.r.range(-6, 6), L.r.range(9, 16), -k * 9, 6, 3.4, L.r.range(-0.4, 0.4), k);
    L.spots(-5.8, -8, 8.8, -20, 0, -60, -9.8, -40);
    L.marks.s1.yaw = W_; L.marks.s2.yaw = E; L.marks.s3.yaw = PI; L.marks.s4.yaw = W_;
    L.ends(0, 12, 0, 14);
    L.folk(18, -9, 9, -55, 10, { walk: 1, skip: (x, z) => Math.hypot(x, z - 6) < 5 });
    L.folk(6, 9, 11, -24, -16, { at: [14, -20], f: { dance: 1 } });
    L.grade = { bodies: [[-1.3, 0.45, 0.12, [1, 1, 1], 1]] };
  },

  // ------------------------------------------------------------ Quendy's porch
  porch(L) {
    // the house sits on the rim of its own floating island
    L.height = () => -0.6;
    L.floors.push([-6, -2, 6, 2.1, 0]);
    L.put('porchSet', 0, 0, { y: 0, ry: PI, solid: false });
    L.box('grass', 0, -1.6, 6, 60, 1, 44); L.box('hullp', 0, -8, 6, 58, 6.5, 42);
    L.area(-5.5, 5.5, -1.8, 1.6);
    L.mark('a', -4.6, -1.5, PI, 0).mark('b', -3.2, -1.55, PI, 0); L.cx = -3.9; L.cz = -1.5;
    L.look(-4, 20, -200);
    L.light(-3, 2, 1, 0xc070ff, 6, 8); L.light(3, 2, 1, 0xff70a0, 6, 8); L.light(-4, 2.8, -1.6, 0xffc080, 3, 6); L.light(-4, 3, -6, 0x7090ff, 6, 12);
    for (let i = 0; i < 7; i++) L.crowd.push({ x: -5 + i * 1.6 + L.r(), y: 0, z: 1.6, yaw: L.r() * 6, dance: 1, keep: true });
    for (const x of [-12, -8, 9, 14]) L.put(x < 0 ? 'oak' : 'maple', x, -8 - Math.abs(x) * 0.3, { s: 0.9 });
    for (let x = -24; x <= 24; x += 4) L.put('hedge', x, -15.5, { many: true, solid: false });
    suburbs(L, 40, 70, 600, -60, 120, { a0: -PI, a1: 0 });
    L.put('estate', 120, -260, { ...far, y: -40 }); L.put('pylon', -160, -300, { ...far, y: -40 });
    for (let i = 0; i < 6; i++) L.put('tower' + (1 + i % 3), -300 + i * 120, -700 - (i % 2) * 150, { ...far, y: -250, s: 2 });
    traffic(L, 10, 10, 60, 300);
    L.cam('wide', [[-1.0, 1.7, 0.8], [-8, 6, -60]]);
    L.grade = { sky: 'grad', hor: [0.05, 0.12, 0.35], zen: [0.01, 0.03, 0.14], ground: [0.02, 0.04, 0.12], stars: 1, glow: 0.2, fog: 0x0c1a40, dens: 0.0015, hemiC: 0x5070c0 };
  },

  // ------------------------------------------------------------ the dealership
  dealer(L) {
    L.height = land({ amp: 1, flat: [0, 0, 60, 40], hills: 30, from: 300, seed: 4 });
    flat(L, 'asphalt', { b: 'grass', inner: 70, mask: (x, z) => smooth((Math.max(Math.abs(x) - 32, Math.abs(z) - 30)) / 3) });
    L.area(-28, 28, -16, 26).cluster(0, 4).look(0, 6, -24);
    const sr = L.put('showroom', 0, -26); L.front(sr, 10.65, 9.5, 13, 3, 1);
    for (const [x, z, m, t] of [[-8, -6, 'gryphon', 'spin'], [8, -6, 'swarp', 'spin2']]) {
      L.put('turntable', x, z); L.mover(m, x, 1.5, z, { k: 'spin', rate: 0.25, tag: t });
    }
    for (let i = 0; i < 8; i++) for (const s of [-1, 1]) {
      L.put(i % 3 ? 'trafficCar' : 'familyCar', s * (16 + (i % 2) * 7), -10 + (i >> 1) * 7, { y: 1.0, ry: s * 2.4, tint: [0xff6060, 0x60a0ff, 0xffd060, 0xffffff, 0x70e0a0][i % 5] });
    }
    for (const x of [-20, 0, 20]) for (const z of [-12, 14]) L.put('flagPole', x, z);
    for (const z of [-12, 14]) for (const x of [-10, 10]) L.put('bunting', x, z, { y: 0, solid: false });
    for (const x of [-20, 20]) L.put('bunting', x, 1, { y: 0, ry: E, s: 1.3, solid: false });
    L.mark('far', 9, 12, -2.4);
    L.marks.focus = { x: -8, y: 1.5, z: -6, yaw: 0 }; L.cam('rite', [-3.2, 1.9, 0.2], [-8, 1.3, -6]);
    L.scatter(['oak', 'oak2', 'maple'], 40, [-120, 120, -120, 120], { skip: (x, z) => Math.abs(x) < 36 && Math.abs(z) < 38 });
    suburbs(L, 20, 150, 600, 60, 200); traffic(L, 10, 50, 100);
    L.mover('blimp', 80, 120, -350, { k: 'lane', vx: 3, span: 600, ry: E });
  },

  // ------------------------------------------------------------ Creville Heights
  creville(L) {
    L.height = () => 0;
    flat(L, 'lawn', { b: 'asphalt', inner: 70, mask: (x, z) => 1 - smooth((Math.abs(z - 16) - 4) / 0.8), tintA: 0xc8c0a0 });
    L.grass = { ...GRASS, color: 0x5a5a24, tip: 0xa09858, tall: 0.22, mask: (x, z) => (Math.abs(z - 16) < 5.5 || (Math.abs(x) < 0.9 && z < 12 && z > 0) ? 0 : 1) };
    L.area(-40, 30, -1, 22).cluster(5, 6).look(0, 3, -6);
    L.put('durnHouse', 0, -6);
    L.put('hoops', -5, 6); L.mover('spikyBall', -5, 1.8, 6, { k: 'bob' });
    L.light(0.9, 2.2, -1.5, 0xffb060, 6, 8);
    for (const [x, m] of [[-22, 'ranch'], [22, 'ranch2'], [-44, 'ranch2'], [44, 'ranch'], [-66, 'ranch'], [66, 'ranch2']]) { L.put(m, x, -6 - (x % 3)); L.put('mailbox', x + 3, 11); }
    for (let x = -70; x <= 70; x += 22) L.put(x % 44 ? 'ranch' : 'ranch2', x + 8, 38, PI);
    for (let x = -60; x <= 60; x += 20) { L.put('pole', x + 10, 11); if (x % 40 === 0) L.put('streetLamp', x + 12, 21.5, PI); }
    for (let x = -10; x <= 10; x += 4) if (Math.abs(x) > 3 && x !== 6) L.put('picket', x - 1 + (x > 0 ? 2 : 0), 11);
    L.put('mailbox', 2, 11.3);
    L.put('gryphon', -14, 14, { y: 1.1, ry: E });
    L.put('bare', 11, 3); L.put('oak2', -13, 2, { s: 1.1 }); L.put('oak', 14, -2);
    L.scatter(['oak', 'oak2', 'bare'], 40, [-120, 120, -90, -16], { ghost: true });
    L.scatter(['oak', 'oak2'], 20, [-100, 100, 48, 90], { ghost: true });
    L.scatter(['bush', 'scrub', 'tuftGrass'], 30, [-40, 40, -1, 10], { ghost: true, skip: x => Math.abs(x) < 8 });
    for (let i = 0; i < 4; i++) L.put('bush', 2.5 + i * 1.1, -1.2, { s: 0.7, solid: false });
    L.spots(-26, 16, -5, 8).ends(-34, 13, 0, 0.2);
    L.marks.s2.yaw = PI; L.marks.end.yaw = PI;
    L.mark('far', 3.6, -1.3, 0.2);
    L.mark('a', 4, 6.5, 2.2).mark('b', 5.6, 5.8, -1.0);
    // the underside of the richer levels hangs over everything
    for (let i = 0; i < 14; i++) L.put('estate', L.r.range(-900, 900), L.r.range(-1200, -400), { ...far, y: L.r.range(250, 500), s: 1.5 });
    L.grades = { dusk: { dome: 0.8 } };
  },

  // ------------------------------------------------------------ the filet farm
  farm(L) {
    L.height = land({ amp: 1.5, flat: [0, -10, 45, 40], hills: 40, from: 300, seed: 8 });
    flat(L, 'grass', { b: 'gravel', inner: 70, cz: -10, mask: (x, z) => 1 - smooth(Math.max(Math.abs(x) - 17, Math.abs(z + 22) - 17) / 2) });
    L.grass = { ...GRASS, tall: 0.3, mask: (x, z) => (Math.max(Math.abs(x), Math.abs(z + 22)) < 18 ? 0 : 1) };
    L.area(-22, 22, -40, 16).cluster(0, 6).look(0, 3, -30);
    maze(L, 0, -22, 9);
    L.put('farmStand', -12, 6, { ry: 0.5 });
    L.put('picnicTable', 6, 8, { ry: 0.3 });
    const c = Math.cos(0.3), s = Math.sin(0.3), at = (lx, lz) => [6 + lx * c + lz * s, 8 - lx * s + lz * c];
    L.seat('a', ...at(-0.3, 0.78), 0.3 + PI).seat('b', ...at(0.3, -0.78), 0.3);
    L.marks.focus = { x: 6, y: 0.85, z: 8, yaw: 0 };
    const cp = at(2.6, 1.6); L.cam('rite', [[cp[0], 1.7, cp[1]], [6, 1.0, 8]]);
    L.put('barn', -48, -20, { ry: 0.6, solid: false });
    for (let i = 0; i < 4; i++) L.put('vatTank', 30 + (i % 2) * 7, -10 - (i >> 1) * 8, { solid: false });
    L.put('lookout', 40, -60, { solid: false });
    for (let i = 0; i < 40; i++) { const x = (i % 2 ? 1 : -1) * (70 + (i % 5) * 45), z = -160 + Math.floor(i / 2) * 12; L.put('meatRow', x, z, { ...far }); }
    for (let i = 0; i < 16; i++) L.put('meatRow', -20 + (i % 2) * 44, -60 - (i >> 1) * 10, { ...far });
    for (let x = -22; x <= 22; x += 4) L.put('fence', x, 17, { many: true });
    L.put('gryphon', 14, 12, { y: 1.1, ry: -2 });
    L.scatter(['oak', 'oak2', 'maple'], 30, [-150, 150, 25, 120], { ghost: true });
    L.scatter(['oak', 'maple'], 12, [-120, -60, -60, 20], { ghost: true });
    L.mark('start', 0, 0, PI);
    L.cam('wide', [[14, 9, 16], [0, 1, -22]]);
  },

  tower(L) {
    const Z = 14;
    L.height = land({ amp: 2, flat: [0, 0, 30, 60], hills: 50, from: 500, mtn: 300, seed: 12 });
    flat(L, 'meat', { b: 'grass', inner: 120, mask: (x, z) => 1 - smooth((Math.hypot(x, z) - 14) / 8), scale: 3 });
    L.put('lookout', 0, 0, { y: 0, solid: false });
    L.floors.push([-4, -4, 4, 4, Z]); L.area(-3.5, 3.5, -3.5, 3.5);
    L.mark('a', -0.9, -3.4, PI + 0.3, Z).mark('b', 0.9, -3.45, PI, Z); L.cx = 0; L.cz = -3;
    L.look(0, 0, -150);
    for (let i = 0; i < 160; i++) {
      const row = i % 32, col = Math.floor(i / 32), z = -24 - row * 9, x = (col - 2) * 46 + (row % 2) * 10;
      L.put('meatRow', x, z, { ...far, s: 1 });
    }
    for (let i = 0; i < 40; i++) L.put('meatRow', (i % 2 ? 1 : -1) * (40 + (i % 4) * 44), 10 + (i >> 1) * 5, { ...far });
    for (let i = 0; i < 8; i++) { const x = L.r.range(-60, 60), z = L.r.range(-90, -28); L.put(i % 2 ? 'horn' : 'bigEye', x, z, { ...far, s: L.r.range(2, 3.5), ry: yawTo(x, z, 0, 0), dy: 1.5 }); }
    // one mutation waits wherever the gaze is sent
    const eye = [0, Z + 2.2, -4.6], aim = [0, Z - 12, -50]; L.cam('rite', eye, aim);
    L.sights = SIGHTS.map(([sx, sy], i) => {
      const d = sightDir(eye, aim, sx, sy), k = (eye[1] - 4) / -d[1], x = eye[0] + d[0] * k, z = eye[2] + d[2] * k, s = 1.5 + k / 22;
      const it = L.put(i % 2 ? 'horn' : 'bigEye', x, z, { solid: false, shadow: false, s, ry: yawTo(x, z, 0, 0), dy: 1.5 });
      return { x, y: it.y + s * 1.1, z, s };
    });
    for (let i = 0; i < 10; i++) L.mover('gull', L.r.range(-20, 20), Z + L.r.range(2, 14), L.r.range(-50, -15), { k: 'circle', r: L.r.range(8, 20), rate: L.r.range(0.2, 0.4), s: 1.6 });
    L.put('barn', 90, -120, { ...far, s: 1.5 }); for (let i = 0; i < 5; i++) L.put('vatTank', -80 - i * 9, -100, { ...far, s: 1.6 });
    L.cam('reveal', [[2.5, Z + 2.2, -1.5], [-6, Z - 6, -60]]);
    L.grade = { sky: 'sunset', az: -1.9, minEl: 0.2, power: 2.8, sun: 0xffa868, fogSun: 0.8, shadowR: 20 };
  },

  // ------------------------------------------------------------ the dead sea
  shore(L) {
    const edge = x => -14 + Math.sin(x * 0.05) * 3;
    L.height = (x, z) => { const d = z - edge(x); return (d < 0 ? d * 0.08 : Math.min(d * 0.06, 2) + smooth((d - 40) / 60) * 8) + (fbm(x * 0.05, z * 0.05, 5, 2) - 0.5) * 0.5 * smooth(d / 10); };
    flat(L, 'sand', { b: 'wet', inner: 70, mask: (x, z) => 1 - smooth((z - edge(x) - 2) / 4), tintA: 0xc8c0b0 });
    L.water = { y: 0, color: 0x1a2a18, shallow: 0x4a5a20, wave: 0.12, chop: 0.5, slick: 1 };
    L.area(-30, 30, -17, 20).cluster(0, 4).look(0, 4, -100);
    L.put('lifeguard', -18, 8, { ry: PI - 0.3 }); L.put('pipeOut', 26, -8, { y: -0.3, ry: PI + 0.4, solid: false });
    L.solid(28, -3, [2, 6], 1, 0.4);
    for (const [x, z] of [[-8, -6], [10, -8], [18, 4], [-24, -4]]) L.put('warnSign', x, z, { ry: L.r.range(-0.4, 0.4) });
    L.put('barrels', 20, 0); L.put('barrels', -26, 2, 1); L.put('umbrella', 12, 10); L.put('umbrella', -12, 14, 1);
    L.scatter(['driftwood', 'rock2', 'junk'], 10, [-40, 40, -10, 22], { ghost: true, skip: (x, z) => Math.abs(x) < 14 && z < 12, s0: 0.5, s1: 0.9 });
    L.scatter(['scrub', 'tuftGrass'], 40, [-60, 60, 22, 50], { ghost: true });
    for (let i = 0; i < 8; i++) L.put(i % 3 ? 'stack' : 'cooler', -500 + i * 60, -500 - (i % 3) * 80, { ...far, y: 0, s: 1.2 });
    L.emit('stack', -440, 140, -580, 2); L.emit('stack', -260, 140, -500, 2);
    L.put('airFactory', 400, -600, { ...far, y: 0, s: 1.5 });
    L.mover('freighter', -100, 160, -500, { k: 'lane', vx: 8, span: 1200, ry: E });
    L.mover('needle', 200, 220, -400, { k: 'lane', vx: -60, span: 1500, ry: W_ });
    L.mover('needle', -600, 280, -700, { k: 'lane', vx: 70, span: 1500, ry: E });
    L.spots(2, edge(2) + 0.5, -14, 2, 12, -2).ends(0, 14, 0, 16);
    L.marks.s1.yaw = PI; L.marks.s2.yaw = PI;
    L.cam('wide', [[-6, 4, 14], [4, 2, -40]]);
  },

  // ------------------------------------------------------------ the School plaza
  plaza(L) {
    flat(L, 'slab', { b: 'asphalt', inner: 60, mask: (x, z) => 1 - smooth(Math.max(Math.abs(x - 16) - 8, Math.abs(z + 2) - 13) / 0.6) });
    L.area(-20, 26, -18, 18).cluster(0, 2).look(0, 5, -30);
    const sb = L.put('schoolBlock', 0, -34); L.front(sb, 12.35, 5.6, 11, 2.4, 7);
    L.put('cube', -0.7, 2, { s: 1 }); L.put('cube', 0.7, 2, { s: 1 });
    L.seat('a', -0.75, 2.56, 0.45, -0.04).seat('b', 0.75, 2.56, -0.45, -0.04);
    L.mark('a', -1, 4.2, 1.7).mark('b', 1, 4.0, -1.5);
    for (const [x, z, m] of [[-6, -2, 'cubeTall'], [-8, 1, 'cube'], [-5, 9, 'cube'], [5, -8, 'cubeTall'], [-12, -10, 'cubeTall'], [4, 11, 'cube'], [-14, 8, 'cube']]) L.put(m, x, z, { ry: L.r() * 0.6 });
    L.put('hoop', 16, -14.5); L.put('hoop', 16, 10.5, PI);
    L.marks.focus = { x: 16, y: 3.05, z: -14.2, yaw: 0 };
    L.mark('court', 15.4, -9.6, PI).mark('court2', 18.6, -11.4, -1.9); L.cam('rite', [12.6, 2.1, -6.2], [16.2, 2.3, -12.5]);
    for (const x of [8, 24]) L.box('plain', x, 0, -2, 0.1, 0.02, 26, { tint: 0xe0e0e0 });
    for (const z of [-15, -2, 11]) L.box('plain', 16, 0, z, 16, 0.02, 0.1, { tint: 0xe0e0e0 });
    for (const z of [-12, 0, 12]) { L.put('planter', -18, z, E); L.put('bench', -16, z + 4, E); }
    for (let i = 0; i < 10; i++) L.put(i % 2 ? 'maple' : 'oak', i < 5 ? -26 - (i % 2) * 6 : 32 + (i % 2) * 6, -24 + (i % 5) * 11);
    for (let i = 0; i < 6; i++) L.put('trafficCar', -20 + i * 5, 24, { y: 1, ry: PI, tint: [0xff8080, 0x80a0ff, 0xffffff][i % 3] });
    L.scatter(['oak', 'oak2', 'maple'], 30, [-100, 100, -100, 100], { ghost: true, skip: (x, z) => Math.abs(x) < 40 && z > -50 && z < 35 });
    suburbs(L, 16, 150, 500, 60, 180); traffic(L, 6);
    L.folk(6, -16, 4, -16, -6, { walk: 1 });
  },

  // ------------------------------------------------------------ Link's pool
  pool(L, o) {
    const summer = o.mood === 'summer';
    L.height = () => 0;
    L.surface = (x, z) => (!summer && Math.abs(x) < 9 && Math.abs(z + 6) < 6 ? -2.5 : 0);
    flat(L, 'grass', { b: 'lawn', inner: 50 });
    L.grass = { ...GRASS, tall: 0.18, mask: (x, z) => (summer ? (Math.hypot(x, z + 6) < 5 ? 0 : 1) : Math.abs(x) < 11.5 && Math.abs(z + 6) < 8.5 ? 0 : 1) };
    L.area(-16, 16, -16, 12).cluster(-2, 6).look(0, 2, -10);
    if (summer) { L.put('captain', 0, -6); L.mark('s2', 0, -0.8, PI); }
    else {
      L.put('poolDeck', 0, -6, { y: 0, solid: [6.2, 3.2] }); L.floors.push([-11, -14, 11, 2, 0.05]);
      for (let i = 0; i < 4; i++) L.put('lounger', -9 + (i % 2) * 18, -8 + (i >> 1) * 3, { ry: i % 2 ? W_ : E, y: 0.05 });
      L.cluster(-2, 0.2); L.mark('s2', 2, -2.4, PI);
      L.mover('ball', 0, 2.5, -6, { k: 'volley', tag: 'volley' }); L.cam('rite', [0, 2.0, 7.6], [0, 1.7, 0]);
    }
    L.put('modern', -4, -26);
    for (let z = -14; z <= 10; z += 8) L.put('gardenWall', 17, z, W_);
    for (let z = -14; z <= 10; z += 4) L.put('hedge', -17, z, { ry: E, many: true });
    L.mark('s1', 15.4, -6, E); L.emit('bees', 16.5, 1.4, -5, 1.2);
    for (const [x, z] of [[-14, -14], [13, -15], [-14, 8], [14, 10], [8, -17]]) L.put('palm', x, z, { s: 1.1, ry: x });
    L.put('umbrella', 9, 5); L.put('lounger', 10.5, 5.5, -0.4); L.put('lounger', 7.5, 6, 0.3);
    if (summer) { L.mark('e', -10, -2, 0.6).mark('f', -11.2, -1.2, 1.2); }
    L.ends(0, 10, 0, 11);
    L.scatter(['oak', 'oak2', 'maple', 'palm'], 40, [-80, 80, -80, 60], { ghost: true, skip: (x, z) => Math.abs(x) < 20 && z > -34 && z < 16 });
    L.scatter(['flowers', 'bush'], 20, [-16, 16, -16, 12], { ghost: true, skip: (x, z) => Math.abs(x) < 13 && z > -14 });
    suburbs(L, 16, 120, 500, 50, 160); traffic(L, 6);
  },

  // ------------------------------------------------------------ the mountain town
  mountain(L) {
    // a shelf on the mountainside; the valley drops away to the north
    const base = land({ amp: 0, mtn: 900, range: 'rockies', from: 400, to: 1800, seed: 21, mask: (x, z) => smooth((z + 900) / 600) * 0.8 + 0.2 });
    L.height = (x, z) => {
      const drop = smooth((-z - 22) / 160) * 220, rise = smooth((z - 30) / 200) * 120 + smooth((Math.abs(x) - 50) / 200) * 40;
      return base(x, z) * smooth((Math.hypot(x, z) - 300) / 600) - drop + rise + (fbm(x * 0.02, z * 0.02, 3, 3) - 0.5) * 10 * smooth((Math.hypot(x, z) - 40) / 40);
    };
    flat(L, 'snow', { b: 'gravel', inner: 70, mask: (x, z) => 1 - smooth((Math.min(Math.abs(z - 2), Math.abs(x + 2)) - 2.5) / 1.5) * (z > -20 ? 1 : 0) });
    L.area(-30, 30, -20, 22).cluster(0, 4).look(0, -60, -400);
    for (let x = -14; x <= 14; x += 4) L.put('railing', x, -21);
    const mo = L.put('motel', -24, 8, { ry: E }); L.front(mo, 8.25, 4.7, 3, 1, 5);
    L.light(-18, 3, 8, 0xffb060, 14, 14); L.light(-16, 4.5, 14, 0xff4040, 8, 10);
    L.put('cocoaStand', 7, 9, { ry: -0.6 }); L.light(5.5, 2.5, 10.5, 0xffb060, 10, 10);
    L.put('cabinOut', 22, 14, { ry: -2.2 }); L.light(18.5, 2.6, 11.5, 0xffb060, 12, 12); L.emit('chimney', 25, 7, 15, 1);
    L.put('college', 48, -6, { ry: W_, solid: [18, 10] }); L.put('protest', 30, -6, { ry: W_ });
    L.light(34, 5, -6, 0xffc080, 30, 26); L.emit('smoke', 33, 1, -12, 1, 0x404048);
    L.folk(10, 31, 35, -12, 0, { at: [45, -6], f: { pose: 'up' } });
    for (const [x, z] of [[-10, -1], [12, -1], [-5, -14]]) L.put('streetLamp', x, z);
    L.put('gryphon', -12, 14, { y: 1.1, ry: 0.4 });
    L.spots(0, -19.6, 27.5, -6).ends(-6, 6, 17.6, 11);
    L.marks.s1.yaw = PI; L.marks.s2.yaw = E; L.marks.end.yaw = 0.9;
    L.mark('c', 2.2, 2.2, -0.8);
    L.scatter(['pine', 'pine2'], 70, [-90, 90, -15, 90], { skip: (x, z) => (Math.abs(x) < 34 && z < 26) || (x > 28 && Math.abs(z + 6) < 24) });
    L.scatter(['farPine'], 200, [-500, 500, 40, 500], { ghost: true, shadow: false, s0: 1, s1: 1.8 });
    L.scatter(['rock1', 'rock2'], 10, [-40, 40, -18, 30], { skip: (x, z) => Math.abs(x) < 32 && z < 22 });
    L.put('pylonLift', -120, 60, { solid: false, ry: 0.3 }); L.put('pylonLift', 140, 120, { solid: false, ry: -0.4 });
    L.put('lights', 0, -650, { ...far, y: -216 }); L.put('lights', 300, -1200, { ...far, y: -216, ry: 1 });
    L.cam('wide', [[3, 3, -16], [0, -80, -400]]);
    L.grade = { snow: 0.7, exp: 1.05, power: 0.6, amb: 1.3, dens: 0.0008, weather: 'snow', wlight: 0.5, fall: 0.002 };
  },

  // ------------------------------------------------------------ the corporate whale hunt
  whaler(L) {
    L.height = () => 0;
    L.water = { y: -0.35, color: 0x0a1a22, shallow: 0x1c3440, wave: 0.55, chop: 0.6, flow: [0, 3] };
    L.area(-1, 1, -3, 3);
    L.put('whaleboat', 0, 0, { y: 0, ry: PI, solid: false, tag: 'boat' });
    L.mark('a', -0.3, 1.2, 0, 0).mark('b', 0.2, -2.9, 0, 0.05); L.cx = 0; L.cz = 0;
    L.seat('a', -0.3, 1.2, 0, 0.05);
    for (const [x, z] of [[0.35, 2.4], [0.3, -1.2], [-0.3, 2.4]]) L.crowd.push({ x, y: 0.05, z, yaw: 0, pose: 'row', body: x > 0 ? 'clerk' : 'man', keep: true });
    L.mover('whale', 10, -0.4, -28, { k: 'whale', ry: 2.2 });
    L.mover('whale', -30, -0.6, -60, { k: 'whale', ry: -2.0, s: 1.2 });
    L.put('whaleboat', -16, -20, { y: 0, ry: PI + 0.3, solid: false });
    L.look(9, 2, -26);
    L.cam('rite', [[-3.5, 2.6, 6], [5, 1, -20]]).cam('wide', [[-5, 3, 8], [6, 1, -22]]);
    L.light(0, 4, 2, 0xa8c0ff, 8, 14);
    L.grade = { shift: 0.25, dens: 0.006 };
  },
};

// A hedge maze of cultured beef. The way in is on the south side and the goal is the middle.
function maze(L, cx, cz, n) {
  const C = 3.2, half = n * C / 2, r = L.r, mid = n >> 1;
  const key = (a, b, c, d) => (a < c || b < d ? `${a},${b},${c},${d}` : `${c},${d},${a},${b}`), D4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  let open, longest = 0;
  // of several mazes keep the one with the longest way in
  for (let tries = 0; tries < 30; tries++) {
    const seen = new Set([`${mid},${n - 1}`]), o = new Set(), stack = [[mid, n - 1]];
    while (stack.length) {
      const [i, j] = stack[stack.length - 1];
      const nb = D4.map(([a, b]) => [i + a, j + b]).filter(([a, b]) => a >= 0 && b >= 0 && a < n && b < n && !seen.has(`${a},${b}`));
      if (!nb.length) { stack.pop(); continue; }
      const [a, b] = r.pick(nb); o.add(key(i, j, a, b)); seen.add(`${a},${b}`); stack.push([a, b]);
    }
    const dist = new Map([[`${mid},${n - 1}`, 0]]), q = [[mid, n - 1]];
    for (const [i, j] of q) for (const [a, b] of D4) { const k = `${i + a},${j + b}`; if (!dist.has(k) && o.has(key(i, j, i + a, j + b))) { dist.set(k, dist.get(`${i},${j}`) + 1); q.push([i + a, j + b]); } }
    const d = dist.get(`${mid},${mid}`); if (d > longest && d < 40) { longest = d; open = o; }
  }
  const X = i => cx - half + i * C, Z = j => cz - half + j * C;
  const wall = (x, z, ry) => { L.put('meatWall', x, z, { ry, y: 0, many: true, solid: [C / 2, 0.5] }); };
  let mirrors = 0;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    L.put('meatPost', X(i), Z(j), { y: 0, many: true, solid: false, ry: i + j });
    if (i < n && (j === 0 || j === n ? !(j === n && i === mid) : !open.has(key(i, j - 1, i, j)))) {
      wall(X(i) + C / 2, Z(j), 0);
      if (j > 0 && j < n && (i * 7 + j * 3) % 11 === 0 && mirrors++ < 8) L.put('mirror', X(i) + C / 2, Z(j) + 0.72, { y: 0, solid: false });
    }
    if (j < n && (i === 0 || i === n || !open.has(key(i - 1, j, i, j)))) wall(X(i), Z(j) + C / 2, E);
  }
  L.maze = { start: { x: X(mid) + C / 2, z: Z(n) + 2 }, goal: { x: X(mid) + C / 2, z: Z(mid) + C / 2 }, x0: X(0), z0: Z(0), x1: X(n), z1: Z(n) };
  L.fine = true;
}

// ---------------------------------------------------------------- interiors
const mk = ([x, y, z, yaw]) => ({ x, y, z, yaw: yaw ?? 0 });
function interior(L, id, o) {
  const R = ROOMS[id];
  L.indoor = true; L.room = R; L.items.push({ m: 'r_' + id, x: 0, y: 0, z: 0, ry: 0, s: 1, room: true });
  const [hw, hd] = R.room; L.area(-hw + 0.3, hw - 0.3, -hd + 0.3, hd - 0.3);
  L.round = R.round || (R.drum ? R.drum[0] - 0.3 : 0);
  for (const [x, z, w, d, a] of R.solid || []) L.solid(x, z, [w, d], 1, a);
  for (const [n, m] of Object.entries(R.marks)) L.marks[n] = mk(m);
  for (const [n, m] of Object.entries(R.seat || {})) L.seats[n] = mk(m);
  for (const k of ['table', 'ring']) if (R[k]) L[k] = Object.fromEntries(Object.entries(R[k]).map(([n, m]) => [n, mk(m)]));
  for (const [x, y, z, c, i, f] of R.lights || []) L.light(x, y, z, c, i, Math.max(8, Math.min(30, Math.sqrt(i) * 5)), !!f);
  for (const [k, x, y, z, s] of R.fx || []) L.emit(k === 'fire' ? 'hearth' : k, x, y, z, s);
  L.cams = { ...(R.cams || {}) };
  if (R.route) L.path = R.route;
  const a = L.marks.a, b = L.marks.b || a; L.cx = (a.x + b.x) / 2; L.cz = (a.z + b.z) / 2;
  L.look(0, 1.5, -hd);
  for (const [x, y, z, yaw] of R.seats || []) L.crowd.push({ x, y, z, yaw, clip: id === 'mall' ? 'table' : 'seated', keep: true });
  const dance = id === 'club' || (id === 'party' && o.mood === 'party');
  for (const [x0, x1, z0, z1, n] of R.crowd || []) {
    if (id === 'party' && o.mood === 'alarm') continue;
    L.folk(id === 'club' && o.mood === 'alarm' ? n / 2 : n, x0, x1, z0, z1, { walk: dance || id === 'party' ? 0 : 1, f: dance ? { dance: 1 } : id === 'club' ? { idle: 'fret' } : {}, skip: (x, z) => Math.hypot(x - L.cx, z - L.cz) < 4 });
  }
  for (const [x, z] of R.huddle || []) L.crowd.push({ x, y: 0, z, yaw: yawTo(x, z, 7, -6.5), clip: 'say', keep: true });
  for (const [x, y, z] of R.hang || []) L.crowd.push({ x, y, z, yaw: 0, pose: 'hang', keep: true, dye: 0x202020 });
  OUTSIDE[id]?.(L, o);
}

const OUTSIDE = {
  cabin(L) {
    L.grade = { bodies: [[-0.25, 0.02, 0.42, [1, 1, 1], 0], [PI + 0.3, 0.1, 0.1, [1, 1, 1], 1]], phase: 0.8, az: 2.6 };
    L.cams.wide = [[0.2, 1.75, -1.6], [6, 1.2, -3.2]];
    // from above the empty seats, so the row in front does not hide Titus
    L.cams.talk = [[[0.4, 2.2, -3.3], [-0.2, 0.8, -0.6]], [[-0.3, 1.85, 2.4], [0.4, 1.0, -1.5]], [[0.5, 1.6, -2.1], [-1.3, 1.1, -0.9]]];
    L.cams.upright = [[0.1, 1.7, -4.3], [0, 1.0, -0.5]];
    L.fixed = true;
  },
  snack(L) {
    const f = moonscape(L, -60, { seed: 5 });
    L.grade = { bodies: [[-1.3, 0.22, 0.1, [1, 1, 1], 1]], phase: 0.8 };
    for (let i = 0; i < 6; i++) { const x = L.r.range(-200, 200), z = L.r.range(-350, -120); L.put(i % 3 ? 'moonDome' : 'ruinDome', x, z, { ...far, y: f(x, z) }); }
    for (let i = 0; i < 30; i++) { const x = L.r.range(-150, 150), z = L.r.range(-250, -40); L.put(i % 2 ? 'junk' : 'moonRock', x, z, { ...far, y: f(x, z), s: L.r.range(2, 5), ry: i }); }
    for (let i = 0; i < 5; i++) { const x = -30 + i * 18, z = -70 - (i % 2) * 40; L.mover('protein', x, f(x, z) + 8, z, { k: 'circle', r: 25, rate: 0.06 + i * 0.01, s: 1.6 }); }
    for (let i = 0; i < 3; i++) L.put('moonTube', -60 + i * 0, -100 - i * 40, { ...far, y: f(-60, -100) });
    L.extras.push({ k: 'wrappers' });
    L.marks.focus = { x: 1.05, y: 1.12, z: -3.6, yaw: 0 }; L.cam('rite', [-0.4, 1.4, -3.7], [1.35, 1.1, -3.85]);
  },
  garden(L) {
    moonscape(L, -3, { seed: 9, flat: 60 });
    L.grade = { bodies: [[-1.5, 0.35, 0.1, [1, 1, 1], 1]], phase: 0.8 };
    L.walls = (q) => (q.z > -8 ? Math.abs(q.x) < 1.95 && q.y < 3.1 : q.y < 6.6);
    for (let i = 0; i < 3; i++) L.mover('gurney', -1.55, 0, 18 - i * 8, { k: 'glide', z0: -6, z1: 21, rate: 0.9 });
    L.path = [[0.7, 20], [0.8, 8], [0.5, -6], [-0.9, -19.6]];
    L.emit('sparkle', -3, 8, -37, 4, 0xc0d0ff);
    L.backdrop = -1; // close shots keep the window behind the speaker
  },
  club(L, o) {
    for (let i = 0; i < 6; i++) L.extras.push({ k: 'shaft', a: [-9 + i * 3.6, 9.6, -6 + (i % 3) * 5], b: [-6 + ((i * 5) % 12), 0, -4 + (i % 4) * 3], r: 1.6, c: o.mood === 'alarm' ? 0xff3020 : [0xff30a0, 0x30a0ff, 0xa040ff][i % 3], o: 0.12 });
    L.cam('wide', [[8, 6, 10], [0, 3, -6]]);
  },
  lounge(L) { L.cam('wide', [[5, 6, 5], [0, 3, -2]]); },
  terminal(L) { L.cam('wide', [[3, 5, 28], [0, 3, -10]]); },
  waiting(L) {
    L.cam('rite', [0.6, 1.6, -5.2], [1.4, 1.05, -1.8]);
    L.mover('wheel', -8, 0, -3.8, { k: 'roll', x0: -8, x1: 8, rate: 1.1 });
    for (let i = 0; i < 8; i++) L.mover('orb', L.r.range(-7, 7), L.r.range(2.4, 3.6), L.r.range(-5, 5), { k: 'bob', s: L.r.range(0.15, 0.3) });
  },
  bedroom(L, o) { if (!o.cast) L.alone = true; L.cams.talk = [[[1.8, 1.6, 2.2], [-1.2, 1.1, -2]], [[-0.5, 1.5, 1.8], [1.2, 1.5, -3]], [[2.6, 1.8, 0.5], [-2.4, 0.8, -2]]]; },
  mall(L) { for (let i = 0; i < 6; i++) L.sign(i % 2 ? 12.3 : -12.3, 8, 22.5 - i * 9, 5, 2.6, i % 2 ? W_ : E, i * 2); },
  school(L) { L.cams.wide = [[0.6, 1.9, -1.8], [-1.0, 0.9, 2.8]]; L.cam('rite', [-0.2, 2.0, 0.6], [-2.2, 0.9, -3]); },
  party(L) { L.cams.swarm = [[0, 1.6, -2.5], [0, 1.5, 6]]; },
  attic(L) { L.extras.push({ k: 'shaft', a: [0, 2.4, -10.8], b: [0.5, 0, -6], r: 1, c: 0x8090c0, o: 0.1 }); L.grade = { weather: 'motes' }; },
  // firelight on red timber runs hot; cool it for the end of a friendship
  lodge(L) { L.grade = { sat: 0.7, gainC: [0.9, 1, 1.1], lightK: 0.65, exp: 1.85, face: 0.85, sun: 0xffe0c0, hemiC: 0x9098a8, iblTint: [0.8, 0.95, 1.2], shade: [0.86, 0.97, 1.18], gi: 0.5 }; },
  durn(L, o) { L.mark('shelf', -1.9, -2.9, PI).mark('desk', 2.2, -2.2, PI); if (o.me === 'violet') { L.marks.a = { ...L.marks.stairs }; L.cx = L.marks.a.x; L.cz = L.marks.a.z; } },
  home(L) { L.grades = { evening: { exp: 1.0, lightK: 0.6, bake: 0.75, face: 0.6 } }; L.path = [[-6, 4.5], [2, 4.8], [6.5, 1.2], [6.5, -4.2], [2.2, -4.4], [1.8, 2.5], [-6.5, 3], [0.6, -0.8]]; },
  vroom(L) { L.bedCams = [[[-2.0, 1.9, 1.6], [0.3, 0.9, -1.6]], [[2.4, 1.7, 1.2], [0, 1.0, -1.5]], [[0.2, 2.3, 0.6], [0.4, 0.8, -1.8]]]; },

  // What passes outside the upcar depends on the scene.
  car(L, o) {
    const t = o.title || '', r = L.r;
    L.out = true; L.fixed = true; L.scroll = 0;
    L.cams.talk = [[[0, 1.3, -1.45], [0, 1.05, 0]], [[0, 1.5, 0.55], [0, 1.05, -3]]];
    L.cams.left = [[0.6, 1.28, -1.35], [-0.5, 1.1, -0.25]]; L.cams.right = [[-0.6, 1.28, -1.35], [0.5, 1.1, -0.25]]; L.cams.back = [[0.05, 1.3, -0.35], [0, 1.0, 1]];
    const ground = (a, y, extra = {}) => { L.surface = () => y; L.ground = { a, b: a, inner: 100, size: 5000, ...extra }; };
    if (o.mood === 'moon') {
      L.scroll = 14; moonscape(L, -2.6, { seed: 2, flat: 400 });
      for (let z = 200; z > -400; z -= 40) L.put('moonTube', 0, z, { ...far, y: -2.6 });
      for (let i = 0; i < 12; i++) L.put('moonDome', (i % 2 ? 1 : -1) * r.range(60, 200), 200 - i * 50, { ...far, y: -2.6 });
      for (let i = 0; i < 10; i++) L.put('protest', (i % 2 ? 1 : -1) * 7, -40 - i * 25, { ...far, y: -1.5, ry: i % 2 ? W_ : E });
      for (let i = 0; i < 10; i++) L.sign((i % 2 ? 1 : -1) * 14, 6, -30 - i * 30, 8, 4.5, i % 2 ? -1.2 : 1.2, i);
      L.loop = 400;
    } else if (/pyramid/i.test(t)) {
      ground('asphalt', -1.2);
      L.put('pyramid', 10, -170, { ...far, y: -1.2, s: 1.3 });
      L.cam('reveal', [0, 1.25, -0.5], [0.15, 1.55, -3]);
      for (let i = 0; i < 4; i++) L.extras.push({ k: 'shaft', a: [-40 + i * 30, 0, -70], b: [-80 + i * 60, 200, -120], r: 8, c: [0xff60c0, 0x60c0ff, 0xffd060, 0x80ff90][i], o: 0.12 });
      for (let i = 0; i < 14; i++) L.put('trafficCar', (i % 2 ? 1 : -1) * (5 + (i >> 1) * 4), -12 - (i % 3) * 9, { ...far, y: -0.2, ry: PI, tint: [0xff8080, 0x80a0ff, 0xffffff][i % 3] });
      for (let i = 0; i < 10; i++) { const a = i / 10 * PI * 2 + 0.3, x = Math.sin(a) * 160, z = Math.cos(a) * 160, it = L.put('billboard', x, z, { ...far, y: 25 + (i % 3) * 18, ry: yawTo(x, z, 0, 0) }); L.front(it, 0.9, 0, 32, 16, i); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; L.put('tower' + (1 + i % 3), Math.sin(a) * 400, Math.cos(a) * 400, { ...far, y: -1, s: 1.5 }); }
      for (let i = 0; i < 6; i++) L.put('streetLamp', -25 + i * 10, 30, { ...far, y: -1.2, ry: PI });
      suburbs(L, 24, 100, 400, 40, 140);
      L.light(0, 6, -10, 0xc060ff, 30, 30);
    } else if (o.mood === 'day') {
      ground('asphalt', -1.2, { b: 'grass', mask: (x, z) => smooth((Math.max(Math.abs(x) - 30, -z - 30)) / 3) });
      const sb = L.put('schoolBlock', 0, -50, { ...far, y: -1.2 }); L.front(sb, 12.35, 5.6, 11, 2.4, 7);
      for (let i = 0; i < 10; i++) { L.put('oak', -30 + i * 6.5 + (i > 4 ? 4 : 0), -32, { ...far, y: -1.2, s: 1.1, ry: i }); L.put('oak2', -30 + i * 6.5, 22 + (i % 2) * 4, { ...far, y: -1.2, s: 1.1, ry: i }); }
      for (let i = 0; i < 8; i++) L.put('trafficCar', (i % 2 ? 1 : -1) * (4 + (i >> 1) * 4), -10, { ...far, y: -0.2, ry: PI, tint: [0xff8080, 0x80a0ff, 0xffffff, 0xffe080][i % 4] });
      L.blush = true;
    } else if (o.mood === 'storm') {
      L.scroll = 6; L.loop = 800; ground('mud', -120, { tintA: 0x606060 });
      for (let i = 0; i < 14; i++) { const x = (i % 2 ? 1 : -1) * r.range(50, 250), z = 300 - i * 80; L.put(i % 3 ? 'stack' : 'cooler', x, z, { ...far, y: -120, s: 1.6 }); if (i % 2) L.emit('stack', x, 72, z, 3, 0x707478); }
      L.put('freighter', -90, -250, { ...far, y: 20, ry: 0.3 }); L.put('freighter', 140, -500, { ...far, y: -10, ry: -0.4 });
      for (let i = 0; i < 16; i++) { const x = (i % 2 ? 1 : -1) * r.range(70, 320), z = 700 - i * 110; L.put(i % 4 ? 'stack' : 'cooler', x, z, { ...far, y: -120, s: 1.8 }); }
      for (let i = 0; i < 8; i++) { const s = i % 2 ? 1 : -1, it = L.put('billboard', s * r.range(70, 110), 400 - i * 150, { ...far, y: r.range(-15, 15), ry: -s * 0.9 }); L.front(it, 0.9, 0, 32, 16, i + 2); }
      traffic(L, 10, -15, 25, 300, { z0: -400, z1: 300 });
      L.grade = { dens: 0.003 }; L.grades = { storm: SQUALL };
    } else {
      L.scroll = 30; L.loop = 800;
      const lake = /home/i.test(t);
      if (lake) { L.water = { y: -60, color: 0x050a14, shallow: 0x0a1828, wave: 0.1, chop: 0.4 }; L.mover('brain', 20, -58, -160, { k: 'spin', rate: 0.1, s: 30, out: true }); }
      else { ground('forest', -150, { tintA: 0x808080 }); L.put('lights', 0, -500, { ...far, y: -148 }); }
      for (let i = 0; i < 30; i++) L.put(i % 2 ? 'podFar' : 'podFar2', (i % 2 ? 1 : -1) * r.range(50, 300), 300 - i * 35, { ...far, y: r.range(-30, 80), ry: r() * 6 });
      for (let i = 0; i < 6; i++) { const s = i % 2 ? 1 : -1, it = L.put('billboard', s * 60, -100 - i * 130, { ...far, y: r.range(0, 20), ry: -s * 0.6 }); L.front(it, 0.9, 0, 32, 16, i + 3); }
      traffic(L, 10, -10, 30, 300, { z0: -300, z1: -80 });
    }
    L.out = false;
  },
};

export const SETS = [...Object.keys(S), ...Object.keys(ROOMS), 'sky'];

// o: { course, len, mood, title, me, cast }
export function buildLayout(id, o = {}) {
  const L = new Layout(id, o);
  if (o.course && COURSES[o.course]) buildCourse(L, o.course, o);
  else if (ROOMS[id]) interior(L, id, o);
  else if (S[id]) S[id](L, o);
  else if (id === 'sky') buildCourse(L, 'suburbs', { ...o, len: 600 });
  else throw new Error(`Unknown set ${id}`);
  return L.finish();
}
