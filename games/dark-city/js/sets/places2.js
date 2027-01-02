import { def, N, S, E, W, win, fakeDoor, hang, seat, vehicleThing, street, held } from './common.js';
import { fish, at, tree } from './pieces.js';
import { rng } from '../core/util.js';

const sets = {};
const add = (id, o, b) => { sets[id] = def(id, o, b); };

// ---------------------------------------------------------------- subway
add('subway', { look: 'subway', amb: 'subway', name: 'The subway', surface: 'stepTile', reverb: 'tunnel' }, (k, o) => {
  // island platform along z, tracks either side, a passage east at the north end to a second platform
  k.world.ground = -1.2;
  k.box(0, -1.5, 0, 60, 0.3, 140, 'concrete', { solid: false });
  const plat = (x, n, col) => {
    k.floor(x - 4, -30, x + 4, 30, 'terrazzo', { th: 1.2 });
    for (const s of [-1, 1]) { k.box(x + s * 3.8, 0, 0, 0.3, 0.01, 60, 'painted', { color: 0xc8a020, solid: false }); k.block(x + s * 4.1, 0, 0, 0.2, 3, 60); }
    for (let z = -25; z <= 25; z += 10) { k.box(x, 0, z, 0.4, 4.5, 0.4, 'iron', { color: col }); k.light(x, 4, z + 5, { intensity: 22, range: 14, color: 0xd8f0d0 }); k.box(x, 4.2, z + 5, 0.3, 0.08, 2, 'glass', { glow: 0xe0ffe8, k: 2, solid: false }); }
    k.box(x, 4.5, 0, 16, 0.4, 140, 'concrete', { solid: false });
    for (const s of [-1, 1]) { k.box(x + s * 8, -1.2, 0, 0.4, 6, 140, 'tileWhite', { solid: false }); k.box(x + s * 7.78, 2.2, 0, 0.05, 0.4, 140, 'tile', { color: col, solid: false }); for (const r of [-0.7, 0.7]) k.box(x + s * 6 + r, -1.2, 0, 0.1, 0.15, 140, 'steel', { solid: false }); }
    k.sign(n, x, 3.4, -10, S, { h: 0.6, fg: '#fff', bg: '#151515', double: true }); k.sign(n, x, 3.4, 12, S, { h: 0.6, fg: '#fff', bg: '#151515', double: true });
    k.prop('bench', x + 1.2, 0, E); k.prop('bench', x - 1.2, -18, W);
    k.box(x, 0.8, 20, 0.15, 1.5, 2, 'iron', { solid: false }); k.block(x, 0, 20, 0.3, 2.3, 2);
    k.picture('map', x + 0.09, 1.55, 20, 1.9, 1.4, E, { lit: 0.3 }); k.picture('map', x - 0.09, 1.55, 20, 1.9, 1.4, W, { lit: 0.3 });
    k.picture('billboard', x + 7.75, 1.4, -5, 5, 2.4, W, { lit: 0.2 }); k.picture('postcard', x - 7.75, 1.4, 8, 3.6, 2.4, E, { lit: 0.2 });
  };
  plat(0, 'PLATFORM 3', 0x2a4a8a); plat(24, 'PLATFORM 2', 0x2a7a4a);
  // footbridge is implied; a crossing corridor at the south end over the tracks
  k.floor(-4, 30, 28, 34, 'tile', { th: 1.2 }); k.wall(-4, 34, 28, 34, 'tileWhite', { h: 3.5 }); k.wall(4, 30, 20, 30, 'tileWhite', { h: 3.5 }); k.wall(-4, 30, -4, 34, 'tileWhite', { h: 3.5 }); k.wall(28, 30, 28, 34, 'tileWhite', { h: 3.5 });
  k.box(12, 3.5, 32, 32, 0.3, 4, 'concrete'); for (const x of [6, 12, 18]) k.light(x, 3, 32, { intensity: 10, range: 9 });
  k.sign('TO PLATFORM 2  →', 12, 2.6, 33.85, N, { h: 0.4, fg: '#fff', bg: '#2a7a4a' }); k.sign('PLATFORM 7  CLOSED', 12, 1.8, 30.15, S, { h: 0.4, fg: '#fff', bg: '#7a2a2a' });
  k.block(0, 0, -30.2, 8, 3, 0.3); k.block(24, 0, -30.2, 8, 3, 0.3);
  vehicleThing(k, 'trainA', 'train', -6, -10, S, { y: -1.1, ghost: true }); vehicleThing(k, 'trainA2', 'train', -6, 6.5, S, { y: -1.1, ghost: true });
  k.thing('express', { at: [30, -1.1, 110], yaw: N, show: false, lift: 2, size: 8 }, t => {
    t.car('train', 0, 0, 0, { y: 0 }); t.car('train', 0, -17, 0, { y: 0 }); t.car('train', 0, -34, 0, { y: 0 });
    t.sign('SHELL BEACH', 0, 3.3, 8.15, 0, { h: 0.5, fg: '#ffcc40', bg: '#000', lit: 2.5 });
    for (const z of [0, -17, -34]) t.sign('EXPRESS · SHELL BEACH', 1.6, 3.2, z, E, { h: 0.4, fg: '#ffcc40', bg: '#000', lit: 2 });
    t.light(0, 2, 10, { color: 0xfff0c0, intensity: 60, range: 25 });
  });
  // posters of an exhibition that never opens
  k.sign('EXHIBITION\nARTISTS OF THE CITY', 31.75, 1.6, -16, W, { h: 1.6, w: 7, fg: '#e8c860', bg: '#1c2a44', font: 'serif', lit: 0.25 });
  k.sign('BLUE LINE', 0, 3.3, 24, N, { h: 0.5, fg: '#fff', bg: '#2a4a8a', double: true }); k.sign('GREEN LINE', 24, 3.3, 24, N, { h: 0.5, fg: '#fff', bg: '#2a7a4a', double: true });
  k.bounds = [-8, -1, -30, 32, 5, 34];
  k.mark('start', -2.5, 0, E); k.mark('mapA', 1.2, 20, W); k.mark('askA', 2, 8, W); k.mark('askB', 12, 32.5, W); k.mark('p7', 12, 31, N); k.mark('corr', 6, 32, E);
  k.mark('platB', 25, 10, N); k.mark('edgeB', 27.2, 0, E); k.mark('askC', 23, -6, E); k.mark('eddie', 22.8, -18, W); k.mark('eddieOut', 21.6, -17, E); k.mark('eddieStand', 24.5, -14, 0.5); k.mark('nearE', 25.6, -12.5, N + 0.6); k.mark('mapB', 25.2, 20, W); k.mark('leaveB', 24, 28, S);
  k.shot('main', [3, 3, 26], [-2, 1, 0], { fov: 60 }); k.shot('tunnel', [26, 1.8, -6], [30, 1, 30], { fov: 50 }); k.shot('empty', [22, 2.5, -4], [27, 1, -16], { fov: 55 });
});

// ---------------------------------------------------------------- riverside
add('river', { look: 'night', interior: false, amb: 'river', name: 'The riverside' }, k => {
  k.world.ground = null;
  k.floor(-60, 0, 60, 14, 'cobble', { th: 4 }); k.box(0, 0, 0.2, 120, 1.05, 0.3, 'stone');
  for (let x = -56; x <= 56; x += 2) k.box(x, 1.05, 0.2, 0.06, 0.3, 0.06, 'iron', { solid: false });
  k.water('river', 0, -3.5, -150, 800, 300);
  const r = rng(12), B = [];
  for (let x = -70; x < 70; x += 18) B.push({ x, z: 24, w: 17, d: 18, h: r.range(14, 30), yaw: N, style: r.pick(['brownstone', 'victorian', 'warehouse']), seed: r.int(1, 1e5) });
  for (let i = 0; i < 40; i++) B.push({ x: r.range(-300, 300), z: r.range(-160, -320), y: -4, w: 24, d: 24, h: r.range(30, 130), style: r.pick(['deco', 'gothic', 'office', 'spire']), solid: false, lit: 0.6, seed: r.int(1, 1e5) });
  k.city({ seed: 12, ground: null, buildings: B, view: { streets: false, traffic: false } });
  // bridge in the distance
  k.box(70, 12, -150, 10, 1.5, 320, 'iron', { solid: false }); for (const z of [-80, -200]) { k.box(70, -4, z, 12, 50, 5, 'stone', { solid: false }); }
  for (let z = -300; z < 0; z += 8) k.ball(65, 14, z, 0.4, 'glass', { glow: 0xffc070, k: 4 });
  for (let x = -50; x <= 50; x += 14) { k.street('lamp', x, 1.2, S); k.light(x, 4.5, 1.5, { intensity: 45, range: 16 }); }
  for (const x of [-30, -2, 26]) { k.prop('bench', x, 3, N, { solid: false }); }
  for (let x = -45; x < 50; x += 15) k.draw(at(x + 5, 0, 11, tree(7, false, x + 50)));
  vehicleThing(k, 'ferry', 'ferry', -60, -70, E, { y: -3.5, ghost: true, show: false });
  k.sign('AUTOMAT', -58, 8, 14.8, N, { h: 1.6, fg: '#ff5030', bg: '#100', neon: true }); k.light(-58, 7, 12, { color: 0xff4020, intensity: 60, range: 20 });
  k.emit('mist', 0, -2, -20, { size: 60 });
  k.area(-59, 0.4, 59, 14);
  k.mark('start', 40, 6, W); k.mark('bench', -2, 3, N); k.mark('rail', 3, 1, N); k.mark('rail2', 1.2, 1.1, N + 0.5); k.mark('byBench', -0.5, 2.2, W); k.mark('west', -50, 6, W); k.mark('lampw', -22, 2, N);
  k.shot('main', [10, 3, 10], [0, 1.5, -10], { to: [6, 2.4, 8], dur: 8, fov: 50 }); k.shot('water', [0, 2, 4], [-20, 2, -70], { fov: 50 }); k.shot('neon', [-30, 2, 5], [-58, 7, 14], { fov: 45 });
});

// ---------------------------------------------------------------- Neptune's Kingdom
add('neptuneSt', { look: 'night', interior: false, amb: 'street', name: 'Avenue C' }, (k, o) => {
  street(k, { len: 100, z0: -50, seed: 303, hero: { nep: [1, 0, 26, { style: 'theatre', h: 16, d: 20, sign: '' }] }, cars: 3, noCars: [[-15, 15]] });
  // the great face over the gate
  k.box(10.2, 0, 0, 0.8, 9, 16, 'plaster', { color: 0x2a5a6a });
  k.ball(10.4, 10.2, 0, 4.2, 'plaster', { color: 0x6a7a48 });
  for (let i = -2; i <= 2; i++) k.cyl(9.8, 13.6 - Math.abs(i) * 0.3, i * 1.3, 0.6, 2.8 - Math.abs(i) * 0.5, 'brass', { r2: 0.05, seg: 6 });
  for (const s of [-1.5, 1.5]) { k.ball(6.9, 11, s, 0.6, 'glass', { glow: 0x60ff70, k: 3, sy: 0.6 }); k.box(6.9, 11.7, s, 0.8, 0.5, 2, 'plaster', { color: 0x5a6a3a, rx: s * 0.2, solid: false }); }
  k.ball(6.3, 9.8, 0, 0.9, 'plaster', { color: 0x6a7a48 });
  for (let i = -4; i <= 4; i++) k.cyl(8.2 + Math.abs(i) * 0.3, 6.2 + Math.abs(i) * 0.25, i * 0.8, 0.15, 2.8 - Math.abs(i) * 0.3, 'plaster', { r2: 0.65, color: 0x8a9a70, seg: 8 });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) k.ball(9.4, 1 + i * 1.4, s * (7.6 + Math.sin(i * 1.3) * 0.8), 1.1 - i * 0.12, 'plaster', { color: 0x5a6a40 });
  k.box(9.75, 0, 0, 0.2, 4.2, 5, 'woodDark', { color: 0x100808, solid: false });
  k.thing('gate', { at: [9.5, 0.14, 0], yaw: W, lift: 1.5, size: 2, move: [0, 3.6, 0], solid: [5, 4, 0.3] }, t => { for (let i = -6; i <= 6; i++) t.box(i * 0.4, 0, 0, 0.06, 4, 0.06, 'iron'); for (const y of [0.3, 2, 3.8]) t.box(0, y, 0, 5, 0.08, 0.08, 'iron'); });
  k.sign("NEPTUNE'S KINGDOM", 9.0, 5.3, 0, W, { h: 1.2, w: 13, fg: '#ffd070', bg: '#1a1206', neon: true });
  k.sign('CLOSED', 9.4, 1.8, 3.4, W, { h: 0.4, fg: '#fff', bg: '#802020' });
  k.box(8.6, 0.14, -5.5, 1.6, 2.6, 1.6, 'woodPainted', { color: 0x8a2a2a }); k.picture('neptune', 9.78, 2.2, 5.8, 3, 2.4, W, { lit: 0.4 });
  for (let i = 0; i < 20; i++) { const a = i / 19 * Math.PI; k.ball(9.6, 4.3 + Math.sin(a) * 0.2, -7.5 + i * 0.79, 0.09, 'glass', { glow: i % 2 ? 0xffc040 : 0x40c0ff, k: 4 }); }
  k.light(6, 5, 0, { color: 0x50c0ff, intensity: 80, range: 22 }); k.light(4, 11, 0, { color: 0xffd080, intensity: 60, range: 18 });
  k.sign('AVENUE C', -7.5, 3, -30, E, { h: 0.4, fg: '#fff', bg: '#1d4a2a', double: true }); k.cyl(-7.5, 0, -30, 0.05, 3, 'iron');
  k.street('subwayEntrance', -8.8, -36, S);
  vehicleThing(k, 'rescue', 'police', 3, -48, S, { show: false, ghost: true });
  const y = 0.14;
  k.mark('start', -8.5, -32, S, y); k.mark('gateF', 7.8, 0, E, y); k.mark('front', 3, 0, E); k.mark('n1', 6, -16, S); k.mark('n2', 6, 16, N); k.mark('n3', 8, -8, N, y); k.mark('n4', 8, 9, S, y); k.mark('kerb', 4.5, 2, W);
  k.shot('main', [-8, 2, -22], [10, 7, 0], { to: [-6, 3, -12], dur: 6, fov: 55 }); k.shot('face', [-4, 6, 0], [10, 8, 0], { fov: 55 });
});

add('aquarium', { look: 'aquarium', amb: 'aquarium', name: "Neptune's Kingdom", surface: 'stepTile', reverb: 'hall' }, k => {
  k.room(-6, -16, 6, 16, { h: 4.5, wall: 'concrete', floor: 'terrazzo', ceil: 'concrete', color: 0x3a4a50 });
  const tank = (x, z, yaw, w, i) => {
    const nx = Math.sin(yaw), d = 2;
    const build = t => { t.box(0, 0, -d, w, 3, 0.1, 'concrete', { color: 0x0a2a3a }); t.picture('tank', 0, 1.5, -d + 0.06, w, 3, 0, { lit: 0.9, seed: i }); t.box(0, 0, -d / 2, w, 0.15, d, 'sand'); t.box(0, 0, 0, w, 3, 0.04, 'glass'); t.draw(at(0, 1.5, -d / 2, fish(w * 0.9, 2.4, d * 0.8, 14, i + 1, 0.1 + (i % 3) * 0.05))); };
    k.thing('tank' + i, { at: [x, 0.7, z], yaw }, build);
    k.box(x - nx * 1, 0, z, d, 0.7, w, 'stone'); k.block(x - nx * 1, 0, z, d, 4, w); k.box(x - nx, 3.7, z, d, 0.8, w + 0.1, 'concrete', { solid: false, color: 0x2a3a40 });
    k.light(x + nx * 0.8, 2.2, z, { color: i % 2 ? 0x30c0d0 : 0x4080ff, intensity: 22, range: 9 });
  };
  let i = 0; for (let z = -11; z <= 9; z += 6.5) { tank(-3.9, z, E, 5, i++); if (z < 5) tank(3.9, z, W, 5, i++); }
  // a free-standing tank that can be toppled
  k.thing('bigTank', { at: [0, 0, -4], lift: 1.5, size: 1.5, solid: [2.4, 2.6, 1.4], solidWhen: 'off', turn: [1.45, 0, 0] }, t => { t.box(0, 0, 0, 2.4, 0.8, 1.4, 'woodDark'); t.box(0, 0.8, 0, 2.3, 1.7, 1.3, 'glass', { m: { emit: 0x106080, emitK: 0.8 } }); t.draw(at(0, 1.6, 0, fish(2, 1.3, 1, 10, 9))); });
  k.thing('spill', { at: [0, 0.03, 0], show: false, scale0: 0.1, scale: [1, 1, 1] }, t => t.cyl(0, 0, 0, 4, 0.02, 'glass', { color: 0x4080a0, m: { rough: 0.05, metal: 0.6 } }));
  k.light(0, 3, -4, { color: 0x40c0ff, intensity: 15, range: 8 });
  k.emit('caustics', 0, 4.3, 0, { size: 20 }); k.emit('bubbles', -4.9, 1, -4.5, { size: 1 });
  k.prop('counter', 4.5, 11, W); k.sign('ADMISSION 10¢', 5.85, 2.6, 11, W, { h: 0.4, fg: '#f0d070', bg: '#0a2a3a', lit: 0.5 });
  k.prop('doorDouble', 0, 15.85, N);
  // the way up to Karl's rooms
  k.box(0, 0, -15.9, 2.4, 3, 0.1, 'wood', { color: 0x050505, solid: false }); k.prop('beads', 0, -15.2, S, { s: 1.2 });
  k.sign('PRIVATE', 0, 3.2, -15.85, S, { h: 0.3, fg: '#ddd', bg: '#400' }); k.light(0, 2.5, -14, { intensity: 8, range: 7, color: 0xffb070 });
  k.prop('bench', 0, 6, E);
  k.mark('start', 0, 14, N); k.mark('t1', -2.8, 8.5, W); k.mark('t2', 2.8, 2, E); k.mark('t3', -2.8, -11, W); k.mark('back', 0, -14.5, S); k.mark('karlIn', 0, -12, S); k.mark('meetK', 0.4, -9.5, N);
  k.item('chairK', 'wheelchair', 0, 0, -12, S, { show: false });
  k.mark('booth', 3.6, 11, W); k.mark('hideT', 0, -5.6, S); k.mark('foeT', 0, 0.5, N); k.mark('in1', -1, 12, N); k.mark('in2', 1.2, 11, N); k.mark('up', 0, -14.6, N); k.mark('counterF', 3.4, 11, E);
  k.shot('main', [2.5, 2.5, 14], [-1, 1.5, -5], { to: [1.5, 2, 10], dur: 7, fov: 60 });
});

add('karl', { look: 'warm', amb: 'room', name: "Uncle Karl's rooms" }, (k, o) => {
  k.room(-4, -3.5, 4, 3.5, { h: 3, wall: 'wallpaper', floor: 'carpetWorn', color: 0x9a9070, trim: 'woodDark', e: [[0, 1.2]] });
  k.room(4, -2.5, 8.5, 2.5, { h: 3, wall: 'wallpaper2', floor: 'floorboards', w: false, color: 0x8090a0 });
  // projector and screen
  k.box(-1, 0.7, -3.38, 2.6, 2, 0.03, 'paper', { solid: false });
  k.thing('screen', { at: [-1, 1.7, -3.35], show: !!o.slides, size: 1.2 }, t => t.picture('slideSign', 0, 0, 0, 2.4, 1.8, 0, { lit: 1.3, slides: ['slideSign', 'slideBoy', 'beach', 'slideBook', 'slideBoat', 'slideFamily', 'slideMother', 'slideScar'] }));
  const pt = k.prop('tableRound', -1, 1.2); k.on(pt, 'projector', 0, 0, N);
  k.thing('beamL', { at: [-1, 1, 1], show: !!o.slides }, t => { t.light(0, 0, -0.3, { target: [0, 0.7, -4.3], intensity: 30, range: 8, angle: 0.35, color: 0xfff0d8 }); });
  seat(k, 'johnSeat', 0.6, 0.2, N + 0.4, 'armchair'); k.mark('karlSeat', -2.3, 0.5, N - 0.4); k.item('chairK', 'wheelchair', -2.3, 0, 0.5, N - 0.4, { show: !!o.slides });
  k.prop('sofa', -3.4, -1.2, E, { variant: 'poor' }); k.prop('bookshelf', 2.5, -3.2, S);
  const sb = k.prop('sideboard', 1.5, 3.15, N); k.item('phone', 'phone', 1.2, 0.95, 3.1, N); k.on(sb, 'radio', -0.4, 0);
  k.lamp('lampFloor', 3.5, -2.2, { i: o.slides ? 3 : 9 }); k.lamp('lampTable', 2.1, 3.15, { y: 0.95, i: 4 });
  for (let i = 0; i < 4; i++) hang(k, ['slideBoat', 'couple', 'neptune', 'slideFamily'][i], [-3.2, -2.3, -1.4, -0.5][i], 1.8, 3.5, N, 0.6, 0.45, { seed: i });
  // a ship's wheel and nets
  k.draw(c => { const m = new c.THREE.Mesh(new c.THREE.TorusGeometry(0.4, 0.04, 8, 24), c.R.material('wood')); m.position.set(1.2, 1.8, -3.35); c.root.add(m); for (let i = 0; i < 4; i++) { const s = c.R.box(1.1, 0.04, 0.04, 'wood'); s.rotation.z = i * 0.785; m.add(s); } });
  fakeDoor(k, -3.9, 2.2, E);
  // boyhood room
  k.prop('bedSingle', 7.8, -1.3, S); const d = k.prop('desk', 6, 2, N); k.on(d, 'lampDesk', 0.5, 0); k.on(d, 'books', -0.5, 0);
  k.light(5.5, 1.5, 1.8, { intensity: 7, range: 6 });
  k.item('guide', 'books', 6, 0.76, 1.95, 0.2, { s: 0.8, color: 0x2a5a8a });
  k.thing('clock', { at: [6.2, 1.9, -2.38], lift: 0.2, size: 0.3 }, t => t.prop('clockWall', 0, 0, 0, { y: 0, s: 1.3 }));
  win(k, 8.5, 1, W, { w: 1.2, cast: 15 });
  hang(k, 'postcard', 4.9, 1.7, -2.5, S, 0.6, 0.4); hang(k, 'neptune', 8.5, 1.9, -1.3, W, 0.8, 0.6);
  k.prop('teddy', 7.8, -2, 0.5, { y: 0.55 });
  k.mark('start', -3.2, 2.2, E); k.mark('exit', -3.4, 2.2, W); k.mark('karlA', -1.8, 2.2, E); k.mark('byScreen', 0.4, -2.4, W - 0.8); k.mark('byPhone', 1.2, 2.4, S); k.mark('roomIn', 4.8, 0, E); k.mark('roomK', 3.4, 0.3, E);
  k.mark('deskF', 6, 1.2, S); k.mark('clockF', 6.2, -1.6, N); k.mark('winF', 7.8, 1, E); k.mark('caught', 3, 1.2, W - 0.6); k.mark('living', 0, -0.8, N);
  k.shot('screen', [-0.2, 1.6, 0.4], [-1, 1.7, -3.35], { fov: 50 }); k.shot('wide', [3.5, 2.5, 3], [-1.5, 1, -2], { fov: 60 }); k.shot('clock', [6.2, 2.1, -1.3], [6.2, 2.15, -2.4], { fov: 40 });
});

// ---------------------------------------------------------------- the stair that grows
add('climb', { look: 'dim', amb: 'hotel', name: 'The endless stair', surface: 'stepWood', music: 'chase' }, k => {
  k.world.ground = null;
  // one long flight climbing north inside a shaft that stretches as you climb
  k.floor(-1.6, 0, 1.6, 5, 'floorboards');
  k.stairs(0, 0, 0, 3, 24, 12, N, 'wood');
  k.floor(-1.6, -28, 1.6, -24, 'floorboards', { y: 12 });
  for (const s of [-1, 1]) {
    k.box(s * 1.7, -2, -11.5, 0.2, 20, 34, 'wallpaper', { color: 0x8a7a50, cam: true });
    k.thing('rail' + s, { at: [s * 1.4, 0, 0], move: [0, 0, 0] }, t => { t.box(0, 0.95, -12, 0.08, 0.08, 26.8, 'woodDark', { rx: Math.atan2(12, 24) }); });
    for (let i = 0; i < 12; i++) k.thing(`post${s}_${i}`, { at: [s * 1.4, i, -i * 2], move: [0, 0.5, -1] }, t => t.box(0, 0, 0, 0.06, 1, 0.06, 'woodDark'));
    for (let i = 0; i < 6; i++) k.thing(`lamp${s}_${i}`, { at: [s * 1.58, 2 + i * 2, -i * 4], yaw: s > 0 ? W : E, move: [0, 1, -2] }, t => { t.prop('sconce', 0, 0, 0, { y: 0 }); if ((i + (s > 0 ? 1 : 0)) % 2) t.light(0, 0.2, 0.6, { intensity: 9, range: 9, color: 0xffc070 }); });
  }
  k.box(0, -2, 5, 3.6, 20, 0.2, 'wallpaper', { color: 0x8a7a50 }); k.box(0, -2, -28, 3.6, 20, 0.2, 'wallpaper', { color: 0x8a7a50 });
  k.thing('lid', { at: [0, 9.5, -12], move: [0, 3, 0] }, t => t.box(0, 0, 0, 3.6, 0.2, 30, 'plasterWorn', { rx: Math.atan2(12, 24) }));
  k.box(0, 4, 2.5, 3.6, 0.2, 5, 'plasterWorn'); k.box(0, 16, -26, 3.6, 0.2, 4, 'plasterWorn');
  fakeDoor(k, 0, -27.9, S, { y: 12, label: 'ROOF' }); k.light(0, 15, -26, { intensity: 12, range: 9, color: 0xc0d0ff }); k.light(0, 3, 2, { intensity: 8, range: 8 });
  k.bounds = [-2, 0, -28, 2, 18, 5];
  k.mark('start', 0, 1, N); k.mark('f1', -0.6, 4.2, N); k.mark('f2', 0.7, 4.4, N); k.mark('half', 0, -12, N, 6); k.mark('top', 0, -26.5, N, 12);
  k.shot('up', [0.8, 1.2, 3], [0, 8, -14], { fov: 65 });
});

// ---------------------------------------------------------------- rooftops in motion
add('roofs', { look: 'rooftop', interior: false, amb: 'rooftop', name: 'The rooftops', music: 'chase', surface: 'stepGravel' }, k => {
  const r = rng(808), B = [];
  const R = (id, x, z, w, d, h, o = {}) => B.push({ id, x, z, w, d, h, style: r.pick(['tenement', 'warehouse', 'brownstone', 'office', 'victorian']), fixed: true, walk: true, seed: r.int(1, 1e5), min: 5, max: 80, lit: 0.3, ...o });
  // a course running north (-z)
  R('r0', 0, 0, 18, 18, 30, { style: 'theatre' });
  R('r1', 0, -26, 14, 14, 22);            // raise to 30, then draw in to z = -16.5
  R('r2', 4, -42, 16, 14, 30);
  R('span', 2, -29, 5, 12.4, 6, { style: 'industrial', min: 0 });  // a bridge that rises between r1 and r2
  R('r3', 4, -58, 18, 18.2, 30, { style: 'deco' });   // confrontation
  R('lift', 17, -58.5, 8.2, 10.2, 30, { style: 'industrial' });
  R('r4', 20, -71.5, 16, 16.2, 45);
  R('crushA', 20, -90, 12, 21, 45); R('crushB', 50, -90.5, 14, 24, 64, { style: 'gothic' });
  R('r5', 14, -107.4, 14, 14.2, 45);
  R('chimney', 3.5, -106, 7.2, 6, 20, { style: 'chimney', max: 70 });
  R('r6', -8, -106, 16.2, 16, 55, { style: 'hotel' });
  R('r7', -8, -120.9, 14, 14.2, 55);
  for (let i = 0; i < 70; i++) { const x = r.range(-160, 160), z = r.range(-280, 100); if (x > -45 && x < 65 && z > -180 && z < 25) continue; B.push({ x, z, w: r.range(14, 26), d: r.range(14, 26), h: r.range(25, 100), style: r.pick(['deco', 'gothic', 'office', 'tenement', 'spire', 'hotel']), seed: r.int(1, 1e6), solid: false }); }
  [[-30, -20], [32, -25], [-28, -65], [50, -55], [-32, -100], [40, -130], [0, -160], [-30, 15], [30, 20]].forEach(([x, z], i) => B.push({ id: 'n' + i, x, z, w: 16, d: 16, h: r.range(35, 70), style: r.pick(['deco', 'gothic', 'tenement']), seed: r.int(1, 1e6), solid: false }));
  k.city({ seed: 808, buildings: B, frozen: true, view: { streets: false, traffic: false } });
  const onRoof = (name, b, x, z, fn, o = {}) => k.thing(name, { on: b, at: [x, 0, z], ...o }, fn);
  onRoof('wt0', 'r0', -6, 5, t => t.street('waterTower', 0, 0, 0, { y: 0, solid: false }));
  onRoof('wt2', 'r2', 5, -3, t => t.street('waterTower', 0, 0, 0, { y: 0, solid: false }));
  onRoof('hatch', 'r0', 3, 5, t => { t.box(0, 0, 0, 2.5, 2.6, 3, 'brick'); t.box(0, 0, -1.52, 1, 2.1, 0.05, 'woodDark'); });
  onRoof('sign3', 'r3', 0, -8.5, t => { t.sign('HOTEL', 0, 3, 0, 0, { h: 3, fg: '#ff6040', bg: null, neon: true, double: true }); for (const x of [-3, 0, 3]) t.box(x, 0, -0.2, 0.15, 4.5, 0.15, 'iron'); t.light(0, 3, 3, { color: 0xff5030, intensity: 80, range: 25 }); });
  for (const [b, x, z] of [['r0', 0, 0], ['r2', 0, 0], ['r4', 0, 0], ['crushA', 0, 0], ['r5', 0, 0], ['r6', 0, 0], ['r7', 0, 0]]) onRoof('l' + b, b, x, z, t => { t.light(0, 7, 0, { color: 0xa8b8d8, intensity: 70, range: 26 }); t.box(4, 0, 4, 1.5, 1, 1.5, 'steel'); });
  onRoof('exitdoor', 'r7', 0, -5, t => { t.box(0, 0, 0, 3, 3, 2.5, 'brick'); t.box(0, 0, 1.27, 1.1, 2.1, 0.05, 'woodDark'); t.sign('EXIT ▼', 0, 2.55, 1.3, 0, { h: 0.45, fg: '#0a2008', bg: '#70ff60', lit: 2.5 }); t.light(0, 2.5, 2.5, { color: 0x70ff60, intensity: 20, range: 10 }); }, { lift: 1.5, size: 1.5 });
  for (const [b, x, z] of [['r0', -7, -6], ['r0', 7, -5], ['r2', -6, -4], ['r3', -7, 6], ['r3', 7, -7], ['r4', -6, -5], ['r6', -6, 5]]) onRoof(`vent${b}${x}`, b, x, z, t => { t.cyl(0, 0, 0, 0.5, 2.6, 'iron'); t.cyl(0, 2.6, 0, 0.8, 0.5, 'iron', { r2: 0.2 }); });
  k.roof('start', 'r0', 3, 2, N); k.roof('edge0', 'r0', 0, -7.5, N); k.roof('on1', 'r1', 0, 0, N); k.roof('on2', 'r2', 0, 0, N); k.roof('on3', 'r3', 0, 4, N); k.roof('hand3', 'r3', 0, -3, S); k.roof('duel3', 'r3', 0, -1.5, N);
  k.roof('onLift', 'lift', 0, 0, N); k.roof('edge3', 'r3', 7.5, 0, E); k.roof('on4', 'r4', 0, 0, N); k.roof('onC', 'crushA', 0, -6, N); k.roof('cIn', 'crushA', 2, 8, N); k.roof('on5', 'r5', 0, 0, W); k.roof('edge5', 'r5', -6.4, 2, E); k.roof('onSpan', 'span', 0, 0, N); k.roof('exit7', 'r7', 0, -2.5, N);
  k.roof('onCh', 'chimney', 0, 0, W); k.roof('on6', 'r6', 0, 0, N); k.roof('on7', 'r7', 0, 0, N);
  k.roof('f0', 'r0', -4, 6, N); k.roof('f2', 'r2', -5, 5, N); k.roof('f4', 'r4', 5, 6, N); k.roof('fC', 'crushA', 5, 6, N); k.roof('f5', 'r5', 4, 5, W);
  k.bounds = [-40, 0, -170, 60, 90, 20];
  k.shot('main', [30, 50, 25], [0, 30, -40], { to: [20, 42, 15], dur: 7, fov: 60 });
  k.shot('pano', [-10, 36, 8], [20, 40, -80], { to: [10, 38, 8], at2: [-20, 45, -80], dur: 8, fov: 65 });
});

export default sets;
