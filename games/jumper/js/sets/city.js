// New York and the other cities Davy passes through.
import { def, rolling, trees, frontage, lamps, traffic, parked, skyline, strollers, gather, seat, shelfRow, pics, perch, rooftop, shell, diners, L90, PI } from './kit.js';

const TEN = ['tenement1', 'tenement2', 'tenement3', 'tenement4'];

def('street', { name: 'New York City', x0: -50, x1: 44, cam: 16, amb: 'city', watcher: 'cop', x: { city: true } }, L => {
  L.street(-50, 44, { back: -14 });
  frontage(L, -110, -52, TEN, -5); frontage(L, -40.5, -22, ['tenement1', 'tenement3'], -5);
  // electronics shop behind glass
  L.sectioned = false;
  L.room(-50, -41, 0, { h: 3.3, left: 'wall', right: 'glass', ext: 'brick', wc: 0x9098a0, floor: 'lino', fixture: 'tube', lamp: 0xd8e8ff, ceil: 'ceiling', li: 0.8, roofWalk: true });
  L.put('tvWall', -47.8, 0, -2.8); L.put('shopShelf', -44.4, 0, -2.95); L.put('tvWall', -42.6, 0, -2.8, { s: 0.7 }); L.mark('shop', -45.5);
  L.box('brick', -50.1, 3.6, -12, -40.9, 15, -1.5); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) L.quad('win', -48.5 + i * 3, 5 + j * 3.2, -1.46, 1.2, 1.8, (i + j) % 3 ? 0x101418 : 0xc89050);
  L.put('neon', -45.5, 3.7, 0.8, { c: 0x40c0ff });
  L.floors.at(-1).nospot = true; L.floors.find(f => f.room === 0).nospot = true;
  frontage(L, -22, 14, ['tenement3', 'tenement1', 'tenement4'], -5);
  frontage(L, 36, 100, ['tenement2', 'tenement1'], -5);
  // alley mouth
  L.front(24, 36, 22, 'brick', { z: -16, c: 0x807878, lit: 0.1 }); L.put('dumpster', 30, 0, -9); L.put('trash', 28, 0, -8); L.put('trash', 32, 0, -8.5); L.put('crate', 33, 0, -7);
  L.put('fireEscape', 30, 4, -15.3); L.emit('steam', 29, 0, -10, 1.2); L.mark('alley', 29.5); L.mark('alley2', 31.5);
  L.mark('start', -34);
  [['job1', -26], ['job2', -6], ['job3', 3], ['job4', 12]].forEach(([n, x], i) => { L.mark(n, x); L.put(i % 2 ? 'board' : 'newsstand', x + 1.6, 0, -3.6, { ry: 0.3, s: i % 2 ? 1 : 0.8 }); });
  L.put('door', -28, 0, -4.8); L.mark('door', -28);
  L.put('stall', 7.5, 0, -3.6); L.mark('counter', 7.5); L.itemSpots = { flowers: [7.5, 0], food: [-6, 0], coffee: [-24, 0] };
  L.put('payphone', 17, 0, -3.8); L.mark('phone', 17); L.mark('corner', 22); L.mark('corner2', 24);
  L.put('sedan', -1, -0.15, 3.7); L.mark('car', -1);
  parked(L, [-38, 40], 3.7, ['taxi', 'wagon']); L.pitch = 0.16;
  lamps(L, -38, 44, 20); L.put('hydrant', -8, 0, 1.7); L.put('litterBin', 14, 0, 1.6); L.put('signal', 23, 0, 1.8); L.put('mailbox', 1, 0, 1.6);
  // ledges to hop between
  perch(L, -31, -26, 4.2, { z0: -5 }); perch(L, -4, 1, 4.6, { z0: -5 }); perch(L, 9, 14, 8.4, { z0: -5 }); perch(L, 17, 22, 4.4, { z0: -5 }); perch(L, 37, 42, 4.6, { z0: -5 });
  L.perches.push({ x: -45, y: 3.6 });
  strollers(L, 8, -40, 40, -2.2);
  skyline(L, 0, -420);
});

def('times', { name: 'Times Square', x0: -36, x1: 36, cam: 17, amb: 'city', x: { city: true } }, L => {
  L.street(-36, 36, { back: -14 });
  frontage(L, -100, 100, ['tenement4', 'tenement2', 'tenement1', 'tenement4'], -6);
  // light the doorways between the shop windows
  for (const b of L.props) { const w = { tenement1: 12, tenement2: 14, tenement4: 13 }[b.m]; L.quad('win', b.x + w / 2 - 1.6, 0.3, -5.82, 3.2, 2.5, 0xd8a070, { shop: true }); }
  const C = [0xff3050, 0x30a0ff, 0xffb020, 0x40ff90, 0xd050ff, 0xff7030, 0x20e0e0];
  for (let i = 0; i < 22; i++) {
    const x = -70 + i * 6.6 + L.r() * 2, y = i % 2 ? 5 + L.r() * 3 : 11 + L.r() * 6, c = C[i % C.length], s = 0.8 + L.r() * 0.8;
    L.put('billboard', x, y, -5.2, { c, s });
    if (i % 3 === 0) L.light(x, 4, -2, c, 16, 16);
  }
  for (let i = 0; i < 8; i++) L.put('neon', -35 + i * 10, 3.6, -4.4, { c: C[(i + 2) % 7] });
  L.put('stall', -6, 0, -3.4); L.put('duffel', -6.6, 0.9, -3.2); L.put('duffel', -5.4, 0.9, -3.3, { ry: 1 }); L.mark('shop', -7); L.mark('counter', -5);
  L.mark('start', -26); L.mark('curb', 20); L.mark('crowd', 17.5);
  parked(L, [27, -20], 3.7, ['taxi']); L.pitch = 0.16;
  lamps(L, -30, 36, 22); L.put('newsstand', 6, 0, -3.6); L.put('signal', 32, 0, 1.8);
  strollers(L, 12, -36, 36, -2); gather(L, 5, 8, 16, 0, -2.4);
  skyline(L, 0, -380, { more: true });
});

def('park', { name: 'Washington Square', x0: -34, x1: 34, cam: 17, amb: 'park', watcher: 'thug', x: { city: true, home: 'start' } }, L => {
  L.terrain(-34, 34, { back: () => 0, flat: 60, g: { a: 'grass', b: 'lawn', tintA: 0xb8d890 }, surf: 'hard' });
  L.grass = { color: 0x3a5a18, tip: 0x90a048, tall: 0.25, mask: (x, z) => (Math.abs(z) < 2.2 ? 0 : 1) };
  L.box('paving', -200, -0.3, -2, 200, 0.02, 2);
  L.put('arch', 0, 0, -30); L.put('fountain', 0, 0, -12); L.box('paving', -9, -0.3, -40, 9, 0.015, -2);
  L.grass.mask = (x, z) => (Math.abs(z) < 2.2 || (Math.abs(x) < 9.5 && z < 0) ? 0 : 1);
  L.mark('start', -2);
  L.put('parkBench', -14, 0, -2.4); L.mark('bench', -16.5); L.mark('bench2', -14, 0, { seat: 0.45, z: -2.3, face: 0 });
  for (const x of [-26, 14, 22]) L.put('parkBench', x, 0, -2.4);
  lamps(L, -30, 30, 12, -2.6, 'parkLamp');
  L.mark('gate', 26); L.mark('gate2', 28.5); L.row('ironFence', 30, 60, 4, 0, -3); L.put('litterBin', 24, 0, -2.6);
  L.put('hedge', -28, 0, -5); L.mark('m1', -28); L.mark('m2', 6); L.put('hedge', 18, 0, -6); L.mark('m3', 18);
  trees(L, ['elm', 'oakTree', 'tree2'], 18, -50, 50, -7, -40, { skip: x => Math.abs(x) < 13 });
  frontage(L, -140, 140, ['brownstone', 'tenement2', 'tenement4', 'brownstone', 'tenement1'], -60);
  L.put('empire', 10, 0, -900); skyline(L, 0, -800, { empire: false });
  strollers(L, 5, -30, 30, -1.4);
});

def('meadow', { name: 'Central Park', x0: -40, x1: 40, cam: 17, amb: 'park', surface: 'grass', x: { home: 'sand' } }, L => {
  L.terrain(-40, 40, { back: rolling(6, 3, 0.02), flat: 10, g: { a: 'lawn', b: 'grass', tintA: 0xa8e080, tintB: 0xb0d890 }, surf: 'grass' });
  L.grass = { color: 0x3a6a18, tip: 0xa0b048, tall: 0.3 };
  L.mark('start', -26); L.mark('end', 22);
  L.put('sandbox', -10, 0, -3); L.mark('sand', -10); L.put('swing', -16, 0, -6);
  for (let i = 0; i < 4; i++) L.mover('kite', { x: -25 + i * 17, y: 12 + i * 3, z: -25 - i * 8, sway: 2, s: 1.6, far: true });
  for (let i = 0; i < 8; i++) { const x = L.r.range(-35, 35), z = L.r.range(-22, -6); L.put('rug', x, L.height(x, z) + 0.02, z, { c: L.r.pick([0xff8080, 0x80a0ff, 0xffe080]) }); L.folk(x, L.height(x, z), z, { pose: 'ground' }); }
  trees(L, ['elm', 'oakTree', 'tree2', 'autumn'], 60, -140, 140, -35, -120); trees(L, ['elm', 'oakTree'], 6, -50, 50, -10, -20, { skip: x => Math.abs(x) < 25 });
  L.put('boulderA', 30, -0.5, -8, { s: 2.5 }); L.put('boulderC', -36, -0.3, -7, { s: 3 });
  skyline(L, 0, -600, { more: true, ex: 60 });
});

def('tower', { name: 'Empire State Building', x0: -14, x1: 14, cam: 15, amb: 'wind', grade: { fogY: -190, dens: 0.0005, fall: 0.003, fogStart: 150, fogSky: 1800, over: { night: { fog: 0x2c2430, dens: 0.0005, bloom: 0.1, stars: 0.5, bodies: [] } } }, x: { city: true, vista: true, dof: 0.35 } }, L => {
  L.deck(-40, 40, 0, 'paving', { z0: -4.5, z1: 40, c: 0xa8a090 });
  L.box('stone', -40, 0, -4.8, 40, 0.55, -4.3, 0xb0a898); L.box('stone', -40, 0.55, -4.9, 40, 0.65, -4.2, 0xc0b8a8); L.pitch = 0.17; L.lift = 2.6;
  for (let x = -40; x <= 40; x += 4) { L.box('steel', x - 0.04, 0.65, -4.6, x + 0.04, 2.3, -4.52, 0x8a9098); L.box('stone', x - 0.25, 0, -4.85, x + 0.25, 0.9, -4.25, 0xb0a898); }
  for (let x = -40; x <= 40; x += 0.8) L.box('steel', x - 0.008, 0.65, -4.57, x + 0.008, 2.2, -4.55, 0x6a7078);
  L.box('steel', -40, 2.2, -4.6, 40, 2.26, -4.52, 0x8a9098);
  L.put('scope', 6, 0, -3.4, { ry: L90 }); L.put('scope', -8, 0, -3.4, { ry: L90 }); L.mark('scope', 6); L.mark('start', -3);
  for (const x of [-12, 0, 12]) L.lights.push({ x, y: 3.5, z: 1, c: 0xffc890, i: 5, range: 12, night: true, soft: true });
  gather(L, 3, -13, -7, 0, -3, { yaw: PI });
});

def('bridge', { name: 'Brooklyn Bridge', x0: -30, x1: 30, cam: 16, amb: 'wind' }, L => {
  L.deck(-200, 200, 0, 'planks', { z0: -2.5, z1: 30, thick: 0.5 }); L.pitch = 0.16; L.floors[0].x0 = -30; L.floors[0].x1 = 30;
  L.row('railing', -60, 60, 4, 0, -2.4);
  L.put('bridgeTower', 40, -10, -14, { ry: L90 }); L.put('bridgeTower', -160, -20, -260, { ry: 1.0 });
  // main cable and hangers
  const cy = x => 3 + 53 * ((x + 60) / 100) ** 2;
  for (let x = -160; x < 40; x += 3) {
    const a = cy(x), b = cy(x + 3);
    L.slab('steel', [[x, a], [x + 3, b], [x + 3, b + 0.5], [x, a + 0.5]], -6, -5.5, 0x6a6a66);
    L.box('steel', x - 0.03, -2, -5.8, x + 0.03, a, -5.74, 0x6a6a66);
  }
  L.box('slab', -300, -3, -20, 300, -2, -4); traffic(L, 6, -8); L.movers.forEach((m, i) => { m.y = -2; m.z = -8 - (i % 2) * 5; });
  lamps(L, -24, 24, 16, -2.2, 'parkLamp');
  L.water = { y: -40, color: 0x101c20, shallow: 0x24383c };
  skyline(L, -30, -700, { more: true, ex: -100 }); L.put('liberty', 500, -40, -1500, { s: 1.5 });
  L.mark('start', 0);
});

def('bank', { name: 'Fifth Avenue bank', x0: -18, x1: 20, cam: 14, amb: 'hall', watcher: 'guard', x: { sealed: true } }, L => {
  const o = { h: 6.8, d: 6, wall: 'stone', wc: 0xd8ccb8, floor: 'marble', fixture: 'chandelier', lamp: 0xffd8a0, li: 1.2 };
  shell(L, -18, 20, 0, 6.8, 6);
  L.room(-18, 4, 0, { ...o, right: 'open' });
  L.room(4, 12, 0, { ...o, left: 'none', right: 'bars', d: 4, h: 3.6, fixture: undefined, floor: 'terrazzo' });
  L.room(12, 20, 0, { ...o, left: 'none', d: 4, h: 3.6, wall: 'metal', wc: 0xc0c0c0, floor: 'slab', fixture: 'tube', lamp: 0xe8f0ff });
  L.box('stone', 4, 3.9, -6, 4.3, 6.8, 1.3, 0xd8ccb8); L.wall(4.1, 3.9, 6.8); L.box('plain', 4.3, 3.9, -7, 20, 8, 1.3, 0x100e0d);
  for (const x of [-15, -8, -1]) L.put('column', x, 0, -5.2);
  L.put('teller', -11.5, 0, -4.6); L.put('teller', -4.5, 0, -4.6); L.put('stanchion', -11.5, 0, -2.4); L.put('stanchion', -4.5, 0, -2.4);
  for (const x of [-11.5, -4.5]) L.window(x, 3.4, -6, 3, 2.6, 0x8a7040);
  L.put('ficus', 2.5, 0, -5); L.put('wallClock', -8, 4.5, -4.6, { s: 3 });
  gather(L, 4, -14, -3, 0, -3.2, { yaw: PI });
  L.mark('start', -15); L.mark('post', -12.5); L.mark('post2', 2); L.mark('hall', 9.5);
  L.put('vaultDoor', 14, 0, -3.6, { ry: 0.5 }); L.put('depositBoxes', 17.5, 0, -3.8); L.put('vaultShelf', 17.5, 0, -2.2, { s: 0.8 });
  L.mark('vault', 15.5); L.floors.find(f => f.room === 2).nospot = true;
  L.put('door', 7, 0, -3.95); pics(L, [10], 0.2, -3.97);
});

def('vault', { name: 'The vault', x0: -9, x1: 9, cam: 11, amb: 'vault', x: { sealed: true } }, L => {
  shell(L, -9, 9, 0, 3.6, 3.5);
  L.room(-9, 9, 0, { h: 3.6, d: 3.5, wall: 'metal', wc: 0xd0d0d0, floor: 'slab', fixture: 'tube', lamp: 0xe8f0ff, li: 1.3, ceil: 'metal' });
  L.put('vaultDoor', -6.5, 0.2, -3.4); L.put('depositBoxes', -2.5, 0, -3.3);
  for (const x of [1, 3.8, 6.6]) L.put('vaultShelf', x, 0, -3.1);
  L.put('cart', 2.5, 0, -1.6); L.put('cash', 2.4, 1.0, -1.6);
  L.box('steel', -4.6, 1.2, -3.5, -4.4, 1.5, -3.45, 0xc0c0c0); L.box('glow', -4.52, 1.33, -3.45, -4.48, 1.37, -3.43, 0xff3020);
  L.mark('start', 0); L.mark('switch', -4.5);
  L.itemSpots = { bag1: [1, 0], bag2: [4, 0], bag3: [7, 0] };
});

def('cafe', { name: 'Restaurant', x0: -16, x1: 26, cam: 13, view: 1, amb: 'cafe', watcher: 'cop' }, L => {
  L.land(-16, 26, 'grass', { c: 0xb0c890 });
  L.room(-15, 12, 0, { h: 3.8, d: 4.5, right: 'door', ext: 'brick', wc: 0x8a5a48, wains: 'panel', wainsH: 1.1, floor: 'parquet', fixture: 'pendant', lamp: 0xffb878, win: [[-9, 2, 1.8, 1.3], [5, 2, 1.8, 1.3]], frame: 0x3a2a20 });
  L.box('brick', -15.1, 4.1, -10, 12.1, 12, 1.3); for (let i = 0; i < 8; i++) for (let j = 0; j < 2; j++) L.quad('win', -13 + i * 3.3, 5.2 + j * 3.2, 1.33, 1.2, 1.8, (i * 3 + j) % 4 ? 0x101418 : 0xc89050);
  L.put('bar', -12.5, 0, -3); L.put('backbar', -12.5, 0, -4.3);
  diners(L, -8.5, 0, -3.4); diners(L, 5.5, 0, -3.4); diners(L, 9, 0, -3.6);
  L.put('cafeTable', -1.5, 0, -1.2); seat(L, 'table', -2.4, 0, 'chair3', 1, -1.2); seat(L, 'table2', -0.6, 0, 'chair3', -1, -1.2);
  L.put('painting1', -1.5, 1.6, -4.45); L.put('painting2', 2, 1.5, -4.45); L.put('ficus', 2.2, 0, -4); L.put('ficus', -5.5, 0, -4);
  L.put('table', 1.5, 0, -3.6, { s: 0.9 }); L.put('bouquet', 1.5, 0.8, -3.6);
  L.mark('start', -10); L.mark('a', -6); L.mark('b', 3.5); L.mark('c', 7.5); L.mark('wall', -13.5); L.mark('door', 11); L.mark('door2', 9.8);
  L.box('paving', 12, -0.2, -1.5, 60, 0.02, 1.3); L.mark('exit', 22);
  L.put('parkBench', 18, 0, -2.4); L.put('parkLamp', 15, 0, -2.2);
  trees(L, ['elm', 'oakTree', 'tree2'], 30, 14, 90, -5, -70); skyline(L, 0, -500);
});

def('theater', { name: 'Broadway theater', x0: -20, x1: 18, cam: 15, amb: 'crowd', watcher: 'suit', x: { sealed: true } }, L => {
  shell(L, -20, 18, 0, 11, 7);
  L.room(-20, 18, 0, { h: 11, d: 7, wall: 'velvet', wc: 0x5a2a2a, floor: 'carpet', fc: 0x4a2a28, fixture: false, li: 0.8, lamp: 0xffdcb0, ceil: 'plaster', cc: 0x806848 });
  L.zones[0].ly = 6;
  // mezzanine and alcove
  L.deck(-20, -6, 5, 'wood', { z0: -7, z1: 1.3, thick: 0.5, c: 0x806040 }); L.box('steel', -20, 4.5, 1.3, -6, 5, 1.35, 0xc8a050);
  L.box('velvet', -6.2, 5, -7, -6, 6, 1.3, 0x6a2a2a); L.box('steel', -6.25, 6, -7, -5.95, 6.08, 1.3, 0xd0a850);
  L.box('plain', -20, 5, -3, -17, 8, -2.8, 0x1a1010); L.box('velvet', -17.2, 7.4, -3, -17, 8, 1.3, 0x6a1820); L.put('drape', -18.5, 5, -2.7, { s: [1, 0.5, 1] });
  L.mark('alcove', -18.5, 5); L.mark('start', -18.5, 5); L.mark('rail', -7, 5); L.mark('seat', -8.5, 5);
  for (let x = -15.5; x < -8; x += 1.3) { L.put('seats', x, 5, -4, { ry: L90 }); if (L.r() < 0.7) L.folk(x, 5, -3 - L.r() * 2, { yaw: L90, clip: 'seated' }); }
  for (let x = -17; x < 5; x += 1.3) { L.put('seats', x, 0, -4, { ry: L90 }); if (L.r() < 0.5) L.folk(x, 0, -3 - L.r() * 2, { yaw: L90, clip: 'seated' }); }
  L.deck(8, 18, 1.2, 'boards', { z0: -7, thick: 1.2 }); L.stairs(6, 0, 8, 1.2);
  L.put('drape', 9.5, 1.2, -6.5, { s: [1, 1.6, 1] }); L.put('drape', 16.5, 1.2, -6.5, { s: [1, 1.6, 1] }); L.quad('canvas', 13, 1.5, -6.9, 5, 6, 0x8090c0);
  L.put('chandelier', -2, 9.6, -3, { s: 1.8 }); L.put('chandelier', -12, 9.6, -3, { s: 1.5 });
  for (const x of [-2, 3]) { L.box('plain', x - 0.2, 0, -7, x + 0.2, 11, -6.8, 0x8a6a38); L.box('glow', x - 0.1, 3, -6.8, x + 0.1, 3.4, -6.7, 0xffb060); }
  L.light(12, 5, -1, 0xffd8a0, 20, 16);
});

def('stage', { name: "Bob the Magnificent's show", x0: -22, x1: 24, cam: 16, amb: 'crowd', watcher: 'man', x: { sealed: true } }, L => {
  shell(L, -22, 24, 0, 12, 6);
  L.room(-22, 24, 0, { h: 12, d: 6, wall: 'velvet', wc: 0x3a2a60, floor: 'carpet', fc: 0x302848, fixture: false, li: 0.9, lamp: 0xc0a0ff, ceil: 'plain', cc: 0x181820 });
  L.zones[0].ly = 7;
  for (let x = -20; x < -8; x += 1.3) { L.put('seats', x, 0, -3.5, { ry: L90 }); L.folk(x, 0, -2.4 - L.r() * 2, { yaw: L90, clip: 'seated' }); }
  L.mark('seat', -13); L.mark('start', -13);
  L.stairs(-7, 0, -5, 1.2); L.deck(-5, 24, 1.2, 'boards', { z0: -6, thick: 1.2, c: 0x807070 });
  L.put('drape', -3.5, 1.2, -5.5, { s: [1, 1.7, 1] }); L.put('drape', 10.5, 1.2, -5.5, { s: [1, 1.7, 1] });
  L.box('velvet', -5, 9.5, -5, 12, 12, -4.6, 0x8a1420);
  for (let i = 0; i < 40; i++) L.blk('glow', L.r.range(-2, 9), L.r.range(3, 9), -5.95, 0.06, 0.06, 0.02, 0xc0d0ff);
  L.mark('center', 1, 1.2); L.mark('mark', -1.5, 1.2); L.put('magicBox', -3.5, 1.2, -2.5);
  L.put('hammers', 6, 1.2, -0.8); L.put('hammer', 6, 3.2, -0.8, { s: 0.6, tag: 'hammer' });
  L.floor(4.4, 7.6, 6.3, { thick: 0.5, solid: false, kind: 'perch', nospot: true }); L.mark('top', 6, 6.3);
  L.box('steel', 5.9, 6.3, -1, 5.93, 12, -0.97, 0x111111); L.box('steel', 6.1, 6.3, -1, 6.13, 12, -0.97, 0x111111);
  // backstage
  L.box('plain', 12, 1.2, -6, 12.3, 12, -1.2, 0x201c20); L.box('plain', 12.3, 1.2, -6, 24, 12, -5.9, 0x2a2628);
  L.mark('wings', 14, 1.2); L.mark('crates', 20, 1.2); L.mark('rig', 6, 4.5, { air: true });
  for (const [x, y, z] of [[19, 0, -2.5], [20.3, 0, -2.6], [19.6, 0.46, -2.5], [22, 0, -3], [17, 0, -4]]) L.put('crate', x, 1.2 + y, z, { ry: L90 });
  L.put('rack', 22.5, 1.2, -5, { s: 0.12 }); L.put('box', 16, 1.2, -3);
  perch(L, 15, 22, 6.5, { z0: -5 });
  L.light(0, 6, 0, 0xffe0c0, 30, 18); L.light(6, 6, 0, 0xc080ff, 25, 16); L.light(18, 4, -2, 0x6080ff, 8, 12);
});

def('office', { name: 'An office', x0: -12, x1: 12, cam: 12, amb: 'room', watcher: 'agent', x: { sealed: true, home: 'desk2' } }, L => {
  shell(L, -12, 12, 0, 3.4, 3.6);
  const o = { h: 3.4, d: 3.6, wc: 0xb8b4a0, wains: 'panel', floor: 'carpet', fc: 0x4a5048, ceil: 'ceiling' };
  L.room(-12, -2, 0, { ...o, right: 'door', fixture: 'tube', lamp: 0xf0f0e8 });
  L.room(-2, 12, 0, { ...o, left: 'none', wc: 0x9aa898, win: [[3, 2.4, 1.8, 1.1], [8.5, 2.4, 1.8, 1.1]] });
  L.put('door', -10.8, 0, -3.55); L.mark('door', -10.6); L.mark('door2', -9.2); L.mark('start', -8);
  L.put('desk', -5, 0, -2.4); L.put('phone', -5.3, 0.79, -2.3); L.put('chair2', -5, 0, -3.1); L.mark('desk2', -5); L.put('ficus', -3, 0, -3); L.put('sofa', -8, 0, -3.1);
  L.put('desk', 6, 0, -2.2, { c: 0xa08060 }); L.put('tableLamp', 6.7, 0.79, -2.3); L.put('paper', 5.8, 0.8, -2.1); L.put('phone', 5.3, 0.79, -2.3);
  L.put('armchair', 6, 0, -1.2, { ry: -1.2 }); L.mark('desk', 6, 0, { seat: 0.45, z: -1.2, face: -1 });
  shelfRow(L, 5, 6.2, 0, -3.35); shelfRow(L, 10.5, 11, 0, -3.35); L.put('filing', -1, 0, -3.2); L.put('filing', -0.4, 0, -3.2); L.put('filing', 0.2, 0, -3.2);
  L.put('frame', 0, 1.7, -3.57, { s: 1.4 }); L.put('chair3', 3.8, 0, -1.6, { ry: 1.2 });
});

def('museum', { name: 'Art museum', x0: -20, x1: 22, cam: 14, amb: 'hall', x: { sealed: true } }, L => {
  shell(L, -20, 22, 0, 6, 5);
  L.room(-20, 22, 0, { h: 6, d: 5, wc: 0x7a8a80, floor: 'parquet', wains: 'marble', wainsH: 0.6, fixture: 'chandelier', li: 1.2 });
  const P = ['painting1', 'painting2', 'painting3'];
  for (let i = 0; i < 10; i++) L.put(P[i % 3], -17 + i * 4, 1.5, -4.95, { s: 1.2 + (i % 2) * 0.3 });
  for (const x of [-11, 5]) L.put('column', x, 0, -4.2, { s: 0.88 });
  L.put('bench', -5, 0, -2.5); L.put('bench', 11, 0, -2.5); L.blk('marble', 19, 0, -3, 0.6, 1.2, 0.6); L.put('bust', 19, 1.2, -3, { s: 1.3 });
  L.mark('start', -16); L.itemSpots = { p1: [-9, 0], p2: [3, 0], p3: [15, 0] };
  gather(L, 5, -12, 18, 0, -3, { yaw: PI });
});

def('clinic', { name: 'Hospital', x0: -14, x1: 14, cam: 12, amb: 'clinic', watcher: 'cop', x: { sealed: true } }, L => {
  shell(L, -14, 14, 0, 3.2, 3.6);
  const o = { h: 3.2, d: 3.6, wc: 0xc8d8d4, wains: 'walltile', wainsc: 0xa8c8c0, floor: 'lino', fc: 0xc0d0d0, fixture: 'tube', lamp: 0xe8f4ff, ceil: 'ceiling', li: 1.1 };
  L.room(-14, 2, 0, { ...o, right: 'door' }); L.room(2, 14, 0, { ...o, left: 'none' });
  L.put('reception', -9, 0, -2.5, { c: 0xc0d0d8 }); L.mark('desk', -9); L.put('wallClock', -9, 2.3, -3.55, { s: 1.6 });
  L.put('airSeats', -3.5, 0, -3.1); L.put('airSeats', -0.8, 0, -3.1); L.mark('bench', -3); L.mark('start', -5.5);
  L.put('steelDoor', -12.6, 0, -3.55); L.mark('door', -12.4); L.put('vending', 1.2, 0, -3.1, { s: 0.9 }); L.put('ficus', -6.2, 0, -3.1);
  for (const x of [5, 10]) { L.put('gurney', x, 0, -2.4); L.put('ivStand', x + 0.9, 0, -3); L.put('curtain', x + 2.2, 0, -2.4, { ry: L90 }); L.box('lamp', x - 0.3, 1.8, -3.6, x + 0.3, 2.2, -3.5, 0x40c080); }
});

def('chapel', { name: 'Chapel', x0: -16, x1: 16, cam: 14, amb: 'hall', x: { sealed: true } }, L => {
  shell(L, -16, 16, 0, 7, 6);
  L.room(-16, 16, 0, { h: 7, d: 6, wall: 'stone', wc: 0xc8bca8, floor: 'carpet', fc: 0x5a3040, fixture: 'chandelier', lamp: 0xffd0a0, li: 0.9 });
  const G = [0x30488a, 0x8a3038, 0xa07a30, 0x30604a, 0x3a5a90];
  for (let i = 0; i < 6; i++) {
    const x = -12 + i * 4.5;
    L.slab('stone', [[x - 0.8, 2.2], [x + 0.8, 2.2], [x + 0.8, 5], [x, 6], [x - 0.8, 5]], -6, -5.9, 0x8a8070);
    for (let r = 0; r < 12; r++) for (let c = 0; c < 4; c++) { const y = 2.4 + r * 0.28, cx = x - 0.6 + c * 0.3; if (y > 5 && Math.abs(cx + 0.15 - x) > (5.8 - y) * 0.75) continue; L.box('lamp', cx, y, -5.9, cx + 0.27, y + 0.25, -5.88, (c === 1 || c === 2) && r > 3 && r < 8 ? G[2] : G[(i + r * 2 + c) % 2 ? 0 : (r + c) % 5], { k: 0.7 }); }
  }
  for (let x = -10; x < 5; x += 1.4) { L.put('pew', x, 0, -3.4, { ry: L90 }); if (L.r() < 0.6) L.folk(x, 0, -2.6 - L.r() * 1.6, { yaw: L90, clip: 'seated' }); }
  L.deck(8, 16, 0.4, 'marble', { z0: -6, thick: 0.4 });
  L.put('casket', 12, 0.4, -2.8); L.put('wreath', 10, 0.4, -3.6); L.put('wreath', 14.2, 0.4, -3.6); L.put('lectern', 9, 0.4, -4.5, { ry: -L90 });
  for (const x of [11, 13]) L.cyl('glow', x, 1.6, -4.5, 0.03, 0.08, 0xffa040);
  L.put('door', -14.5, 0, -5.95, { s: 1.2 });
  L.mark('start', -13); L.mark('door', -11.5); L.mark('back', -12.5); L.mark('back2', -14.5); L.mark('front', 5.5); L.mark('side', -3); L.mark('side2', -1.5);
});

def('city', { name: 'Washington, D.C.', x0: -30, x1: 50, cam: 18, amb: 'city', watcher: 'agent', x: { city: true } }, L => {
  L.street(-30, 50, { back: -30 });
  L.mark('start', -26);
  // rooftops stepping up
  L.cut(-20, 14);
  rooftop(L, -20, -10, 7, { m: 'brick2' }); rooftop(L, -10, 0, 13, { m: 'stone' }); rooftop(L, 0, 14, 19, { m: 'concrete', c: 0xa8a498 });
  L.put('acUnit', -14, 7, -2); L.put('acUnit', -4, 13, -2.2); L.put('acUnit', 4, 19, -2.2); L.put('waterTower', 8, 19, -9, { s: 0.7 }); L.put('acUnit', 10, 19, -6);
  L.climbs = [[[-15, 7], [-5, 13], [11, 19]]];
  // the Pierce Building and its lot
  L.put('office', 36, 0, -30); L.box('asphalt', 16, -0.2, -18, 60, 0.01, -2);
  for (let i = 0; i < 6; i++) L.put(['sedan', 'sedan2', 'sedan3', 'van'][i % 4], 22 + i * 5.5, 0, -9, { ry: L90, c: 0x606870 });
  L.put('sedan3', 40, 0, -3.2, { c: 0x404048 }); L.mark('lot', 36);
  L.row('ironFence', 18, 30, 4, 0, -1.8); lamps(L, 20, 50, 16, -2.2);
  frontage(L, -100, -22, ['tenement3', 'tenement1'], -6);
  L.put('monument', -150, 0, -700); L.put('vent', 12.5, 19, -8, { s: 0.8 }); L.put('acUnit', 2, 19, -7, { ry: 1.57 }); L.put('capitol', 300, 0, -800); L.put('midrise', 100, -10, -300); L.put('midrise', -250, -10, -350);
  trees(L, ['oakTree', 'elm'], 20, -80, 120, -50, -100);
  strollers(L, 2, -30, -21, -2);
});

def('sky', { name: 'Above Manhattan', x0: -30, x1: 30, cam: 16, amb: 'wind', grade: { fogY: -480, dens: 0.0011, fall: 0.0005, fogStart: 60, face: 1.4, rim: 1.6, over: { night: { fog: 0x2a2434, bloom: 0.1 } } }, x: { city: true, kill: -1000, vista: 'fall' } }, L => {
  L.floor(-30, 30, -400, { walk: false });
  L.mark('start', 0, 0, { air: true }); L.mark('below', 4, -5, { air: true }); L.spots.push({ x: 0, y: 0 });
});
