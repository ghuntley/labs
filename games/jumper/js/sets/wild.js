// Desert, mountains, water and the places Davy keeps to himself.
import { def, rockWall, ledge, mesa, desertGround, scrubland, sofa, seat, shelfRow, gather, PI, fbm, smooth } from './kit.js';

const far = (L, y = 0) => { L.put('mesa', 300, y - 20, -1300); L.put('mesa', -700, y - 20, -1700, { s: 1.5, ry: 2 }); L.put('ridge', 1200, y - 30, -2200, { s: 1.4 }); L.put('ridge', -1400, y - 30, -2000, { s: 1.2 }); };

def('desert', { name: 'El Solitario, West Texas', x0: -60, x1: 150, cam: 18, amb: 'desert', surface: 'dirt', x: { sunny: true, home: 'start' } }, L => {
  desertGround(L, { amp: 50, rise: 0.01, t: { flat: 18, blend: 120 } });
  L.mark('start', -50);
  L.put('mesquite', -36, 0, -3.5); L.mark('w1', -36);
  L.put('boulderA', -22, -0.2, -3.5, { s: 1.3 }); L.put('cairn', -20, 0, -2); L.mark('w2', -21);
  L.put('hoodoo', -8, -0.5, -7, { s: 0.7 }); L.mark('w3', -8);
  // a ledge to fall from
  mesa(L, 4, 14, 16, { z0: -12 }); L.mark('ledge', 12.5, 16);
  L.floors.at(-1).nospot = true; L.drop = { x: 12.5, y: 16, dir: 1, floor: 0 };
  // the ridge and then the long hops to La Mota
  const A = [[24, 5], [32, 10], [40, 15], [48, 20], [56, 25]], B = [[78, 38], [100, 52], [120, 66], [142, 80]];
  A.forEach(([x, y], i) => mesa(L, x - 4, x + 4, y, { z0: -16, z1: 1.4 + (i % 2) * 0.8, flare: 0.03, f: { nospot: true } }));
  for (const [x, y] of B) mesa(L, x - 6, x + 6, y, { z0: -30, rough: 2.5, depth: 90, f: { nospot: true } });
  L.climbs = [A, B];
  for (const [x, y] of [...A, ...B]) L.put('agave', x - 2, y, -4, { ry: x });
  rockWall(L, 20, 200, -5, 110, -32, { amp: 8, step: 4, top: x => Math.max(0, (x - 20) * 0.75 - 10) + fbm(x * 0.05, 1, 3) * 20 });
  L.put('cairn', 144, 80, -2);
  scrubland(L, 140, -90, 60, -60, -3); L.scatter('dryGrass', 40, -70, 20, 3, 9); L.scatter(['mesquite', 'hoodoo'], 14, -120, 20, -90, -15);
  L.scatter('boulderA', 10, -90, 10, -40, -8, { s0: 1, s1: 3 });
  far(L);
});

def('oasis', { name: 'A desert spring', x0: -30, x1: 30, cam: 16, amb: 'desert', surface: 'dirt', x: { sunny: true } }, L => {
  const lane = x => -2.2 * smooth((7 - Math.abs(x)) / 3);
  L.terrain(-30, 30, { lane, step: 1, flat: 5, blend: 20, back: (x, d) => lane(x) * Math.max(0, 1 - d / 25) + (5 + fbm(x * 0.02, d * 0.02, 4) * 50) * smooth((d - 25) / 80), front: (x, d) => lane(x) * 0.6, g: { a: 'desert', b: 'grass', tintB: 0xc8d0a0, mask: (x, z) => (1 - smooth((Math.abs(x) - 6) / 14)) * (0.3 + fbm(x * 0.15, z * 0.15, 2)) } });
  L.floors = L.floors.filter(f => f.x1 <= -6 || f.x0 >= 6);
  L.water = { y: -0.7, x: 0, z: -5, w: 16, d: 50, color: 0x0a3a38, shallow: 0x2a8a78, wave: 0.05, chop: 0.3, refl: 0.5 };
  L.mark('start', -22); L.mark('far', 12);
  L.itemSpots = { t1: [-17, 0], t2: [-11, 0], t3: [-26, 0], t4: [-8, 0] };
  L.scatter('reeds', 40, -9, 9, -25, 6, { skip: (x, z) => Math.abs(x) < 4 || Math.abs(z) < 1.5 });
  L.scatter(['tree2', 'mesquite', 'palm'], 12, -22, 22, -24, -5, { skip: x => Math.abs(x) < 7 });
  L.scatter(['bush', 'fern', 'tuftGrass'], 40, -28, 28, -20, -3, { skip: x => Math.abs(x) < 6 });
  L.put('boulderA', 20, -0.3, -5, { s: 1.6 }); L.put('boulderC', -14, -0.2, -4);
  scrubland(L, 40, -60, 60, -40, -10, { skip: x => Math.abs(x) < 25 });
  far(L);
});

def('pit', { name: 'The pit', x0: -30, x1: 30, cam: 15, amb: 'pit', surface: 'dirt', grade: { az: 2.6, minEl: 0.9 }, x: { sunny: true, home: 'island', kill: -6 } }, L => {
  const R = 20;
  // curved back wall of the sinkhole
  L.rock('cliff', -40, 40, -4, R + 2, (x, y, u) => {
    const a = (u - 0.5) * PI * 1.15, n = fbm(u * 14, y * 0.15, 9, 4), r = 26 + (n - 0.5) * 7 + Math.sin(y * 1.3) * 0.3 + Math.max(0, y - R + 3) * 0.6;
    return [Math.sin(a) * r * 1.1, y, -Math.cos(a) * r * 0.8 - 2, 0.45 + 0.5 * (y / R) + n * 0.3];
  }, { step: 1.5, c: 0xe0c0a8 });
  L.water = { y: -0.8, w: 200, d: 200, color: 0x06201c, shallow: 0x1a5040, wave: 0.03, chop: 0.2, refl: 0.25 };
  // rim on the left
  mesa(L, -60, -17, R, { base: -6, z0: -30, z1: 3, rough: 1.8, f: { nospot: true } });
  L.box('desert', -2000, R - 1, -2000, 2000, R + 1.5, -24, 0xe0c8b0); L.put('mesa', 300, R - 20, -1300); L.put('ridge', -900, R - 30, -1800);
  L.mark('rim', -19, R); L.mark('rim2', -21, R); L.mark('start', -19, R);
  L.put('agave', -25, R, -4); L.put('yucca', -27, R, -6); L.put('boulderB', -23, R, -3);
  mesa(L, 24, 60, R + 3, { base: -6, z0: -30, z1: -6, rough: 1.8, f: { walk: false }, wall: false });
  // the island
  mesa(L, -9, 11, 0, { base: -3, z0: -7, z1: 2.2, m: 'rock', top: 'grass', tc: 0xa8c088, c: 0xc0b098, flare: 1.2, rough: 0.8, step: 0.6, wall: false, dress: false, f: { surf: 'grass', kind: 'floor' } });
  for (let i = 0; i < 16; i++) L.put(i % 3 ? 'boulderB' : 'boulderC', -9 + i * 1.33, -0.9, 2.6 + L.r() * 0.4, { ry: i * 2, s: 0.8 + L.r() * 0.6, many: true });
  for (let i = 0; i < 30; i++) L.put('tuftGrass', L.r.range(-8.8, 10.8), 0, i % 2 ? L.r.range(1.4, 2.1) : L.r.range(-3, -1.8), { ry: i, s: i % 2 ? 0.45 : 0.7, many: true });
  L.mark('island', -5); L.mark('island2', 3.5, 0, { seat: 0.35, z: -1.2, face: -1 }); L.mark('island3', 7, 0, { seat: 0.35, z: -1.2, face: -1 }); L.mark('island4', -1.5);
  L.put('logSeat', 3.5, 0, -1.2); L.put('logSeat', 7, 0, -1.2);
  L.put('firepit', 5.2, 0, -2.6); L.mark('fire', 5.2); L.fire = [5.2, 0.2, -2.6];
  L.itemSpots = { d1: [-7, 0], d2: [1, 0], d3: [9, 0], water: [-7.5, 0], sign: [0, 0] };
  L.put('tree2', -4, 0, -5.5, { s: 0.8 }); L.put('mesquite', 9, 0, -5.5); L.put('boulderC', -8, -0.2, -4);
  for (let i = 0; i < 26; i++) L.put(L.r.pick(['fern', 'reeds', 'bush', 'tuftGrass', 'tuftGrass']), L.r.range(-8.5, 10.5), 0, L.r.range(-7, -3.5), { ry: i, s: L.r.range(0.6, 1.1), many: true });
  for (let i = 0; i < 12; i++) L.put('reeds', (i % 2 ? 11.5 : -9.5) + L.r.range(-0.5, 0.5), -0.8, L.r.range(-6, 1.5), { ry: i, many: true });
  L.drop = { x: -18.5, y: R, dir: 1, floor: -0.8, water: true };
  L.air = [{ x: -13, y: 15 }, { x: 16, y: 14 }, { x: 0, y: 16 }];
  L.pond = [15, -0.8];
  L.emit('mist', 0, 0, -12, 2, 0x90a8a0);
});

def('cliff', { name: 'The cliff house', x0: -24, x1: 22, cam: 14, view: 2, amb: 'desert', grade: { fogY: -60, az: 2.4 }, x: { sunny: true, home: 'inside', kill: -20, sectioned: false } }, L => {
  rockWall(L, -80, 80, -70, 50, -7, { amp: 3, step: 2, m: 'cliff',  });
  // the shelf
  ledge(L, -12.5, 14, 0, { d: 14, z0: -12, z1: 1.6 }); L.floors.pop();
  L.floor(-12, 14, 0, { thick: 8, surf: 'dirt' });
  // the overhang
  L.rock('cliff', -40, 22, 3.6, 40, (x, y) => {
    const n = fbm(x * 0.12, y * 0.15, 6, 4), edge = smooth((x - 6) / 14), lo = 3.6 + edge * 8 + (x < -13 ? (-13 - x) * 0.3 : 0), yy = Math.max(y, lo);
    const under = smooth((yy - lo) / 3);
    return [x, yy, -9 + under * 11 * (1 - edge) + (n - 0.5) * 3 * under + (yy - lo) * 0.05, 0.5 + n * 0.6];
  }, { step: 1, c: 0xe0c0a8 });
  L.box('rock', -13, 3.6, -9, 7, 4.2, -4, 0xc0a088);
  L.floor(-14, 8, 6, { thick: 2.4, walk: false });
  L.room(-11, 6, 0, { h: 3.5, d: 4, left: 'wall', right: 'glass', wall: 'rubble', wc: 0xd8b898, ext: 'rubble', ec: 0xd0b090, floor: 'boards', ceil: 'rock', cc: 0xc0a088, roof: false, lamp: 0xffb070, li: 1.4, day: 0.3, trim: false, win: [[-3, 1.6, 1.3, 1.1]], frame: 0x5a3a28 });
  L.floors = L.floors.filter(f => f.kind !== 'roof');
  L.put('woodstove', -8.5, 0, -3.5); L.mark('stove', -8.3); L.emit('hearth', -8.5, 0.5, -3.1, 0.4);
  sofa(L, 'couch', -3, 0, 'sofaLong', -3); L.put('rug', -3, 0, -1.5, { s: 1.3 });
  seat(L, 'inside', 0.5, 0, 'armchair', -1, -1.8); L.mark('start', 2);
  shelfRow(L, 2.2, 3.4, 0, -3.75); L.put('sideTable', 4.8, 0, -3.4); L.put('phone', 4.8, 0.55, -3.4); L.put('tableLamp', 4.9, 0.55, -3.5); L.mark('phone', 4.8);
  L.put('ficus', -5.8, 0, -3.4); L.put('houseplant', 1.2, 0, -3.5); L.put('box', -10, 0, -3);
  L.itemSpots = { gift: [3, 0], cash: [-6, 0] };
  L.mark('outside', 10); L.mark('wall', 7.5);
  // lower ledges where the stone lies
  ledge(L, -22, -15, -6, { z0: -10 }); ledge(L, 16, 22, -5, { z0: -10 });
  L.itemSpots.s1 = [-18, -6]; L.itemSpots.s2 = [19, -5]; L.itemSpots.s3 = [-20.5, -6]; L.itemSpots.s4 = [12.5, 0];
  L.put('agave', 12, 0, -3); L.put('cactus', 9, 0, -4);
  // the desert far below
  L.box('badland', -3000, -62, -3000, 3000, -60, 500, 0xd0b098);
  for (let i = 0; i < 8; i++) L.put('hoodoo', 40 + i * 30, -60, -60 - i * 40, { s: 3 + (i % 3) });
  far(L, -60);
});

def('lumber', { name: 'Lumberyard', x0: -16, x1: 16, cam: 14, amb: 'town' }, L => {
  L.land(-16, 16, 'gravel', { c: 0xb0a898 });
  L.box('planks', -30, 0, -20, 30, 5, -9, 0xb89870); L.box('shutter', -30.5, 5, -20.5, 30.5, 5.3, -8.4, 0x8a4a3a);
  L.box('plain', -6, 3.2, -9, 6, 4.6, -8.9, 0x2a5a3a); for (let i = 0; i < 3; i++) L.box('plain', -5 + i * 0.3, 3.45 + i * 0.32, -8.9, 5 - i * 0.3, 3.65 + i * 0.32, -8.85, 0xe0c890);
  for (let x = -28; x <= 28; x += 8) L.box('wood', x - 0.15, 0, -9.1, x + 0.15, 5, -8.8, 0x6a4a30);
  for (const x of [-8, 8]) { L.box('planks', x - 2, 0, -9, x + 2, 3, -8.9, 0x5a4030); L.light(x, 4, -6, 0xffc890, 10, 14); }
  L.row('lumberPile', -26, 26, 5.2, 0, -7.6, { ry: 0.1 });
  for (let i = 0; i < 7; i++) { L.put('lumberPile', -14 + i * 4.6, 0, -6); if (i % 2) L.put('lumberPile', -14 + i * 4.6, 0.7, -6); }
  L.put('workbench', 10, 0, -3); L.put('pickup', -12, 0, -2.8); L.mark('start', -4);
  L.itemSpots = { lumber: [2, 0], shelf: [6, 0], chair: [9, 0], stove: [4, 0], window: [11, 0] };
  L.put('chair', 9.5, 0, -2.5); L.put('windowFrame', 12, 0, -3);
});

def('river', { name: 'The Rio Grande', x0: -14, x1: 14, cam: 15, amb: 'desert', surface: 'dirt', x: { sunny: true } }, L => {
  L.terrain(-14, 14, { flat: 3, blend: 8, back: (x, d) => (d < 60 ? -4 : -4 + Math.min(60, (d - 60) * 0.5) * (0.5 + fbm(x * 0.01, d * 0.01, 2))), g: { a: 'desert', b: 'gravel' } });
  L.water = { y: -1.5, z: -40, w: 2000, d: 80, color: 0x2a3020, shallow: 0x5a5a38, flow: [2, 0], wave: 0.1, chop: 0.5, refl: 0.6 };
  L.scatter('reeds', 30, -30, 30, -8, -3); scrubland(L, 20, -30, 30, -3, -1.8); L.mark('start', 0);
});

def('peak', { name: 'Sandia Mountains', x0: -40, x1: 50, cam: 20, amb: 'wind', surface: 'dirt', grade: { fogY: -150, dens: 0.0008 }, x: { pitch: 0.12 } }, L => {
  const C = [[-10, 12], [10, 24], [32, 36]];
  mesa(L, -50, -22, 0, { base: -200, m: 'rock', top: 'gravel', c: 0xc0a8a0, z0: -20, rough: 2.5, depth: 80 });
  mesa(L, -18, -2, 12, { base: -200, m: 'rock', top: 'gravel', c: 0xc0a8a0, z0: -20, rough: 2.5, depth: 80 });
  mesa(L, 2, 18, 24, { base: -200, m: 'rock', top: 'gravel', c: 0xc0a8a0, z0: -20, rough: 2.5, depth: 80 });
  mesa(L, 22, 60, 36, { base: -200, m: 'rock', top: 'gravel', c: 0xc0a8a0, z0: -30, rough: 2.5, depth: 80 });
  L.climbs = [C]; L.mark('start', -28);
  rockWall(L, -60, 150, -150, 120, -40, { m: 'rock', amp: 12, step: 6, c: 0xc0a8a0, top: x => 20 + x * 0.9 + fbm(x * 0.03, 2, 1) * 30 });
  for (const [x, y] of [[-30, 0], ...C]) for (let i = 0; i < 4; i++) L.put('pine', x - 6 + i * 4 + L.r() * 2, y - 0.3, -6 - L.r() * 10, { s: L.r.range(0.5, 0.9), ry: i });
  // tramway
  for (let x = -200; x < 40; x += 20) { const a = 14 + (x + 40) * 0.45, b = a + 9; L.slab('steel', [[x, a], [x + 20, b], [x + 20, b + 0.12], [x, a + 0.12]], -25, -24.9, 0x222222); }
  L.put('gondola', -5, 14 + 35 * 0.45 - 6.2, -25);
  L.row('railing', 26, 46, 4, 36, -2.5);
  L.box('plain', -4000, -210, -4000, 4000, -200, 500, 0x2a2420);
  for (let i = 0; i < 260; i++) L.blk('glow', L.r.range(-1500, 300), -200, L.r.range(-2000, -300), 5, 2, 5, L.r.pick([0xffb060, 0xffd090, 0xc0d0ff]));
  L.put('midrise', -500, -210, -1200);
});

def('hawaii', { name: 'Waikiki', x0: -36, x1: 36, cam: 17, amb: 'sea', surface: 'dirt', x: { sunny: true } }, L => {
  const lane = x => -smooth((x - 22) / 16) * 1.6;
  L.terrain(-36, 36, { lane, flat: 8, blend: 14, back: (x, d, b) => b - 3 - d * 0.05, g: { a: 'sand', b: 'sand', far: 'sand', tintA: 0xffffff, tintB: 0xffffff } });
  L.floors = L.floors.filter(f => f.x1 <= 30);
  L.water = { y: -1.1, color: 0x0a4a60, shallow: 0x30b0b0, wave: 0.25 };
  L.put('crater', 250, -5, -1100, { s: 1.3 }); L.put('midrise', -500, -5, -700, { ry: 0.5, s: 1.3 }); L.put('skyline2', -800, -5, -900, { c: 0xf0e8d8 });
  L.scatter(['palm', 'palm2'], 16, -60, 10, -11, -5, { s0: 0.9, s1: 1.3 }); L.scatter(['blooms', 'bush'], 14, -60, 0, -7, -4.5);
  L.put('umbrella', -20, 0, -3); L.put('lounger', -18, 0, -2.8); L.put('umbrella', -4, 0, -3.2); L.put('lounger', -2, 0, -3);
  L.put('stall', -30, 0, -3.5); L.itemSpots = { lei: [-29, 0] };
  L.mark('start', -24); L.mark('spot', 0); L.mark('end', 24);
  L.mover('sailboat', { x: 60, y: -1.2, z: -150, bob: 0.3, v: 1.5, span: 500, far: true }); L.mover('sailboat', { x: -100, y: -1.2, z: -260, bob: 0.3, v: -1, span: 600, far: true });
  gather(L, 3, -20, 0, 0, -2.4);
});
