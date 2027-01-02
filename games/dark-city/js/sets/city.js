// Rooms and streets of the city.
import { def, N, S, E, W, win, fakeDoor, hang, wear, seats, seat, body, held, card, vehicleThing, street, ground } from './common.js';
import { spiralMaze, fish, goldfish, swingBulb, at, gear } from './pieces.js';

const sets = {};
const add = (id, o, b) => { sets[id] = def(id, o, b); };

// ---------------------------------------------------------------- hotel room 614
add('hotel', { look: 'dim', amb: 'hotel', name: 'Room 614' }, (k, o) => {
  // bedroom x -3..3, z -3..3 ; bathroom x -6..-3, z -3..0.5
  k.room(-3, -3, 3, 3, { h: 3.1, wall: 'wallpaper', floor: 'carpetWorn', w: [[-1.4, 1.0]], trim: 'woodDark', trimH: 0.15 });
  k.room(-5.6, -3, -3, 0.2, { h: 3.1, wall: 'tileGreen', floor: 'tile', e: false });
  k.prop('bathtub', -5.05, -1.9, 0);
  k.thing('bathwater', { at: [-5.05, 0.42, -1.9], show: true }, t => t.water('bath', 0, 0, 0, 0.62, 1.45));
  k.prop('sink', -4.0, -2.65, S); k.prop('wallMirror', -4.0, -2.9, S, { y: 1.25 });
  k.prop('toilet', -5.2, -0.3, E);
  k.draw(at(-4.3, 3.1, -1.4, swingBulb(0.7)));
  k.emit('drips', -5.05, 1.2, -2.5, { size: 0.1 });
  seat(k, 'chairB', -3.6, -0.3, W + 0.4);
  k.item('clothes', 'clothes', -3.6, 0.46, -0.3, 0.3);
  held(k, 'syringe', 'syringe', -4.5, 0.03, -0.9, 0.8);
  k.mark('tub', -5.05, -1.9, S, 0.15); k.mark('tubside', -4.3, -1.8, E); k.mark('mirror', -4.0, -2.05, N); k.mark('bathdoor', -2.5, -1.4, E);

  k.prop('nightstand', -2.65, -0.4, E);
  k.item('bowl', 'fishbowl', -2.65, 0.65, -0.4);
  k.thing('flop', { at: [-2.1, 0, -0.5], show: false, size: 0.2 }, t => t.draw(goldfish(true)));
  k.thing('swim', { at: [-5.05, 0.3, -1.9], show: false, size: 0.2 }, t => t.draw(goldfish()));
  k.prop('bed', 1.6, -1.85, S, { variant: 'poor' });
  const ns = k.prop('nightstand', 0.45, -2.65, S); k.on(ns, 'lampTable', 0.1, -0.05);
  k.light(0.55, 1.2, -2.6, { intensity: 7, range: 7, color: 0xffb070 });
  k.item('phone', 'phone', 0.35, 0.65, -2.55, 0.3);
  k.item('suitcase', 'suitcase', 1.5, 0.58, -1.5, 0.4);
  card(k, 'postcard', 'postcard', 1.3, 0.6, -1.1, 0.15, 0.1, 0.2, { show: false });
  k.prop('wardrobe', 2.6, 1.6, W); k.prop('dresser', -1.2, 2.65, N);
  k.item('shoe', 'shoes', 0.2, 0, 0.6, 1.1, { s: 0.9 });
  win(k, -1.2, -3, S, { blinds: 0.7, cast: 30, light: 0xd8a070 });
  win(k, 3, -0.2, W, { curtains: 0x4a3a28, w: 1.1 });
  k.prop('radiator', -1.2, -2.8, S);
  k.light(-1.2, 2.2, -2.2, { color: 0xff5030, intensity: 5, range: 6, flicker: 0.3 });
  hang(k, 'painting', 1.6, 1.9, -3, S, 0.9, 0.6);
  body(k, 'victim', -0.9, 1.3, 1.2);
  k.decal('blood', -0.6, 0.01, 1.5, 1.3); k.decal('smear', 0.3, 0.01, 0.9, 0.8);
  held(k, 'knife', 'knife', 0.0, 0.02, 1.7, 2.2);
  fakeDoor(k, 1.2, 3, N); k.mark('door', 1.2, 2.4, S); k.mark('inside', 1.2, 2.0, N);
  k.mark('start', -4.3, -1.8, E); k.mark('mid', 0.3, -0.3, S); k.mark('bybed', 0.4, -1.6, E); k.mark('byphone', 0.3, -2.1, N);
  k.mark('window', -1.2, -2.3, N); k.mark('wardrobe', 1.9, 1.6, E); k.mark('bybody', 0.2, 0.9, W - 0.4); k.mark('a', -1.8, 0.2, E); k.mark('b', 1.8, 0.4, W); k.mark('c', -1.5, 2.2, N + 0.6);
  k.mark('corner', -2.5, 2.4, 2.4);
  wear(k, -2.5, -2.5, 2.5, 2.5, 5); k.decal('leak', 2.89, 2.2, -1.5, 1.5, { n: [-1, 0, 0] });
  if (o.police) { k.decal('footprints', -2.3, 0.01, -1.0, 1.4, { rot: 1.57 }); k.decal('chalk', -0.9, 0.012, 1.3, 2.2); k.light(0, 2.8, 0, { intensity: 10, range: 9, color: 0xfff0d8 }); }
  k.shot('wide', [2.6, 2.4, 2.6], [-1, 0.8, -1], { fov: 60 });
  k.shot('bath', [-3.3, 2.3, -0.2], [-5, 0.5, -1.9], { fov: 55, to: [-3.6, 1.9, -0.6], dur: 5 });
  k.shot('top', [0, 3.0, 0.6], [-0.5, 0, 0.8], { fov: 70 });
});

add('corridor', { look: 'dim', amb: 'hotel', name: 'Sixth floor' }, k => {
  k.room(-1.3, -14, 1.3, 10, { h: 2.9, wall: 'wallpaper2', floor: 'carpet', trim: 'woodDark', e: [[4, 2.4, 2.4]] });
  k.room(1.3, 0.8, 4.5, 3.2, { h: 2.9, wall: 'plasterWorn', floor: 'concrete', w: false });
  for (let z = -11, i = 0; z < 9; z += 4, i++) {
    if (Math.abs(z - 2) > 2) fakeDoor(k, 1.3, z, W, { label: String(610 + i) });
    fakeDoor(k, -1.3, z + 1.5, E, { label: z === 5 ? '614' : String(611 + i * 2) });
    k.lamp('sconce', -1.18, z - 0.5, { yaw: E, y: 1.8, i: 5, range: 7 });
  }
  k.prop('elevator', 0, -13.85, S);
  k.sign('STAIRS', 1.18, 2.6, 2, W, { h: 0.25, fg: '#ff6040', bg: '#200', lit: 1.5 });
  k.box(3.6, 0, 2, 1.6, 0.02, 2.2, 'concrete', { solid: false, color: 0x111111 });
  k.light(3, 2.5, 2, { intensity: 4, range: 5, color: 0xff7050 });
  k.mark('start', -0.5, 6.5, N); k.mark('lift', 0, -13, S); k.mark('lift2', -0.6, -12.6, S); k.mark('lift3', 0.6, -12.4, S); k.mark('lift4', 0.2, -12, S);
  k.mark('stairs', 3.4, 2, E); k.mark('hall', 0, -2, S); k.mark('hall2', 0.4, 5, S); k.mark('d614', -0.6, 6.5, E);
  k.shot('lift', [0.8, 1.2, -6], [0, 1.4, -13], { fov: 40, to: [0.6, 1.3, -8], dur: 4 });
  k.shot('long', [-0.8, 1.7, 9.5], [0, 1.3, -10], { fov: 50 });
});

add('lobby', { look: 'interior', amb: 'hotel', name: 'Hotel lobby', surface: 'stepTile' }, (k, o) => {
  k.room(-7, -6, 7, 6, { h: 4.5, wall: 'paneling', floor: 'checker', ceil: 'plasterWorn' });
  k.prop('reception', -4.5, -1, E); k.prop('reception', -4.5, 2, E);
  k.box(-6.8, 1, 0.5, 0.3, 1.6, 4, 'woodDark');
  for (let i = 0; i < 24; i++) k.box(-6.63, 1.15 + Math.floor(i / 8) * 0.45, -1.2 + (i % 8) * 0.48, 0.04, 0.3, 0.36, 'wood', { color: 0x1a100a, solid: false });
  k.thing('ledger', { at: [-4.4, 1.1, -0.6], yaw: E, size: 0.3, lift: 0.05 }, t => { t.box(0, 0, 0, 0.5, 0.04, 0.36, 'paper'); t.picture('letter', 0, 0.045, 0, 0.46, 0.32, 0, { rx: -N }); });
  k.prop('phone', -4.5, 0.4, E, { y: 1.1 });
  k.thing('clock', { at: [-6.85, 2.9, 0.5], yaw: E, lift: 0.3, size: 0.4 }, t => t.prop('clockWall', 0, 0, 0, { y: 0, s: 1.6 }));
  k.mark('clerk', -5.6, -0.6, E); k.mark('desk', -3.4, -0.6, W);
  k.prop('phoneBooth', 6.3, -3.5, W); k.mark('booth', 6.2, -3.5, W); k.mark('boothout', 5.2, -3.4, E);
  k.prop('sofa', 2, -5.4, S); k.prop('armchair', 4.2, -5.3, -0.4); k.prop('armchair', 6.3, 1.5, W); k.prop('coffeeTable', 2, -4.2, S);
  k.prop('plant', 6.4, -5.4); k.prop('plant', -6.4, 5.4); k.prop('plant', -1, -5.5);
  for (const [x, z] of [[-1.5, -2], [-1.5, 3], [3.5, -1], [3.5, 3.5]]) k.prop('pillar', x, z, 0, { s: 1.28 });
  k.lamp('chandelier', 1, 0.5, { i: 30, range: 16, shadow: true });
  k.lamp('lampFloor', 0.5, -5.5, { i: 6 });
  k.prop('doorDouble', 2, 5.85, N); win(k, -1.5, 6, N, { w: 2, h: 2.4, sill: 0.8 }); win(k, 5.2, 6, N, { w: 1.6, h: 2.4, sill: 0.8 });
  k.prop('elevator', -3.5, -5.85, S); fakeDoor(k, 5.5, -6, S, { label: 'STAIRS' });
  k.sign('HOTEL', 2, 3.4, 5.85, N, { h: 0.6, fg: '#d8b060', bg: null, font: 'serif' });
  k.mark('start', 5.3, -5, -0.6); k.mark('exit', 2, 5, S); k.mark('in', 2, 4.6, N); k.mark('lift', -3.5, -5, S);
  k.mark('s1', 1.6, -5.3, S); k.mark('s2', 4.2, -5.2, -0.4); k.mark('s3', 6.2, 1.5, W); k.mark('s4', 0.5, 1.5, 0.8);
  k.mark('p1', -3.3, 0.8, W - 0.5); k.mark('p2', -2.6, -1.8, W + 0.5); k.mark('p3', -2.5, -4.5, 0.5); k.mark('mid', 1, 1, N);
  wear(k, -6, -5, 6, 5, 6);
  k.shot('wide', [6, 3.6, 5], [-2, 1, -2], { fov: 60, to: [5, 3.2, 4.5], dur: 6 });
});

// ---------------------------------------------------------------- streets
add('street', { look: 'night', interior: false, amb: 'street', name: 'The streets' }, (k, o) => {
  street(k, { len: 140, seed: o.seed || 11, hero: { hotel: [-1, -40, 18, { style: 'hotel', h: 40, sign: 'HOTEL' }], automat: [1, 20, 16, { style: 'deco', h: 17, sign: 'AUTOMAT' }], tower: [1, -20, 20, { style: 'gothic', h: 60 }] }, gaps: [[1, 31, 5], [-1, 0, 5]], deep: 14, noCars: [[10, 30]] });
  for (const [s, z] of [[1, 31], [-1, 0]]) { k.box(s * 25, 0, z, 1, 12, 6, 'brickDark'); k.prop('trash', s * 14, z + 1.8); k.prop('crate', s * 18, z - 1.7, 0.3); k.emit('steam', s * 20, 0, z, { size: 1.5 }); k.light(s * 16, 4, z, { intensity: 12, range: 12, color: 0xff6040 }); }
  // automat front
  k.box(10.3, 0.14, 20, 0.3, 3.6, 12, 'tileWhite', { solid: false });
  k.box(10.12, 0.9, 20, 0.05, 2.2, 10, 'glass', { glow: 0xffd9a0, k: 0.9, solid: false });
  k.sign('AUTOMAT', 10.0, 4.3, 20, W, { h: 1.1, fg: '#ff5030', bg: '#120808', neon: true });
  k.sign('FOOD', 9.2, 6.5, 13, S, { h: 0.9, fg: '#ffc040', bg: '#120c04', neon: true, double: true });
  k.light(8.5, 3, 20, { intensity: 50, range: 16, color: 0xffc890 }); k.light(8.5, 5, 16, { intensity: 20, range: 12, color: 0xff4020 });
  k.stairs(16, 0, 32.6, 1.2, 5, 3.2, E, 'iron', { open: true }); k.box(22, 3.0, 32.6, 2, 0.2, 1.4, 'iron'); k.light(22, 5, 32, { color: 0xff2010, intensity: 15, range: 8 });
  // hotel front
  k.box(-9.3, 3.4, -40, 2.6, 0.3, 6, 'fabric', { color: 0x5a1a1a, solid: false }); k.sign('HOTEL', -7.95, 3.55, -40, E, { h: 0.5, fg: '#ffd080', bg: '#2a0a0a', neon: true });
  k.light(-9, 3, -40, { intensity: 30, range: 12 });
  k.street('newsstand', 9, -8, W); k.street('phoneBooth', -9.6, 14, E); k.street('subwayEntrance', 8.6, 48, S); k.street('hydrant', -7.5, -15); k.street('mailbox', 7.6, 5);
  k.street('billboard', 22, -20, W, { y: 60 });
  k.emit('steam', 2, 0, -25, { size: 2 }); k.emit('steam', -3, 0, 40, { size: 2 });
  if (o.crowd !== false) k.crowd(14, -9, -60, 9, 60, { paths: [[[-8.7, 0.14, -65], [-8.7, 0.14, 65]], [[8.7, 0.14, 65], [8.7, 0.14, -65]]] });
  vehicleThing(k, 'car', o.car || 'sedan', 5.5, -55, S, { show: !!o.car });
  const y = 0.14;
  k.mark('start', -8.6, -40, S, y); k.mark('hotel', -9, -40, E, y); k.mark('w1', -8.7, -22, S, y); k.mark('w2', -8.7, -6, S, y); k.mark('w3', -8.7, 10, E, y); k.mark('w4', 8.7, 8, S, y);
  k.mark('automat', 9, 20, E, y); k.mark('automatOut', 8.8, 18, W, y); k.mark('lean', 9.9, 25, W, y); k.mark('alley', 15, 30.5, E); k.mark('alleyEnd', 22, 30, W);
  k.mark('news', 9.9, -8, W, y); k.mark('newsF', 7.6, -8, E, y); k.mark('booth', -8.8, 14, W, y); k.mark('subway', 8.6, 45, S, y);
  k.mark('sweeper', -8.5, -12, N, y); k.mark('far', 0, 60, N); k.mark('road', 0, 0, S); k.mark('kerb', 7.8, -30, W, y); k.mark('end', -8.6, 60, S, y);
  k.mark('alley2', -16, 0, W); k.mark('c1', 8.5, 22, N, y); k.mark('c2', 8.2, 16.5, S, y);
  k.shot('canyon', [0, 30, -70], [0, 5, 0], { to: [0, 6, -55], at2: [-6, 2, -38], dur: 7, fov: 55 });
  k.shot('neon', [2, 1.5, 8], [10, 4, 20], { fov: 50 });
  k.shot('up', [-6, 1.5, -10], [20, 55, -20], { fov: 60 });
});

add('bridge', { look: 'night', interior: false, amb: 'river', name: 'The river' }, k => {
  k.world.ground = null;
  k.floor(-6, -60, 6, 60, 'asphalt', { th: 1 });
  for (const s of [-1, 1]) {
    k.box(s * 5, 0, 0, 2, 0.15, 120, 'paving'); k.box(s * 6, 0, 0, 0.3, 1.1, 120, 'stone');
    for (let z = -50; z <= 50; z += 20) { k.street('lamp', s * 5.6, z, s > 0 ? W : E); k.light(s * 5, 4.6, z, { intensity: 50, range: 18 }); k.box(s * 6.3, -8, z, 1.5, 16, 1.5, 'iron', { solid: false }); }
    k.box(s * 6.3, 8, 0, 0.6, 0.8, 120, 'iron', { solid: false });
    for (let z = -58; z < 60; z += 4) k.box(s * 6.3, 0, z, 0.15, 8, 0.15, 'iron', { solid: false });
  }
  k.water('river', 0, -8, 0, 600, 600);
  k.city({ seed: 4, ground: null, grid: { cols: 7, rows: 2, cz: -150, low: 20, high: 90, solid: false }, view: { streets: false, traffic: false } });
  for (let i = 0; i < 12; i++) k.world.city.add({ x: -180 + i * 32, z: 130 + (i % 2) * 20, w: 26, d: 26, h: 30 + (i * 37) % 60, style: ['deco', 'gothic', 'tenement'][i % 3], solid: false, y: -8 });
  k.area(-5.8, -50, 5.8, 50); k.emit('mist', 0, -6, 0, { size: 60 });
  k.item('suitcase', 'suitcase', 5.9, 1.1, 5, E, { show: false });
  k.mark('start', 4.8, 30, N, 0.15); k.mark('rail', 5.3, 5, E, 0.15);
  k.shot('drop', [14, -3, 12], [7, -4, 5], { fov: 55 }); k.shot('wide', [30, 6, 40], [0, 0, 0], { fov: 50, to: [26, 4, 30], dur: 6 });
});

// ---------------------------------------------------------------- the Limbo Room
add('club', { look: 'club', amb: 'club', name: 'The Limbo Room', music: 'club' }, k => {
  k.room(-8, -8, 8, 8, { h: 4.5, wall: 'damask', floor: 'parquet', trim: 'woodDark', ceil: 'woodDark' });
  k.box(0, 0, -6, 8, 0.6, 3.6, 'woodDark'); k.box(0, 0.6, -7.8, 8, 3.9, 0.2, 'velvet', { color: 0x6a1020 });
  for (let i = 0; i < 16; i++) k.cyl(-3.8 + i * 0.5, 0.6, -7.65, 0.18, 3.9, 'velvet', { color: 0x701828, seg: 8 });
  k.stairs(4.6, 0, -3.2, 1.2, 1.2, 0.6, N, 'woodDark'); k.box(4.6, 0, -5, 1.2, 0.6, 1.2, 'woodDark');
  k.prop('piano', -2.4, -6.6, 0.6, { y: 0.6 }); k.prop('microphone', 0.3, -4.9, S, { y: 0.6, solid: false });
  k.sign('Limbo Room', 0, 3.6, -7.4, S, { h: 0.7, fg: '#ff7a90', bg: null, neon: true, font: 'italic serif' });
  k.light(0.5, 4.3, -1, { target: [0.3, 1.5, -5.3], color: 0xffd8c0, intensity: 120, range: 14, angle: 0.35, shadow: true });
  k.shaft([0.5, 4.3, -1], [-0.04, -0.55, -0.83], { length: 6, radius: 1.2, color: 0xffd0c0, intensity: 0.5 });
  k.light(-3, 3.5, -6, { color: 0x4060ff, intensity: 15, range: 8 }); k.light(3, 3.5, -6, { color: 0xff3050, intensity: 15, range: 8 });
  k.emit('haze', 0, 2, -3, { size: 8 });
  [[-4, -1.5], [0, -1], [4, -1.5], [-4.5, 2.5], [-0.5, 3], [3.5, 2.8]].forEach(([x, z], i) => {
    const t = k.prop('tableRound', x, z); k.on(t, 'cup', 0.15, 0); k.cyl(x, 0.76, z, 0.04, 0.1, 'glass', { glow: 0xffa040, k: 3 });
    k.light(x, 1.2, z, { intensity: 2.5, range: 4, color: 0xff9040 });
    seats(k, `t${i}_`, x, z, 2, 0.8, { a0: i });
  });
  k.prop('booth', -7.2, 5.5, E); k.prop('bar', 7.2, 4, W);
  for (let i = 0; i < 12; i++) k.prop('bottle', 7.75, 2.3 + i * 0.3, 0, { y: 1.6, variant: i });
  k.box(7.8, 1.55, 4, 0.3, 0.05, 4, 'woodDark', { solid: false }); k.light(6.5, 2.5, 4, { intensity: 10, range: 7, color: 0xffa050 });
  for (let i = 0; i < 4; i++) k.prop('stool', 6.4, 2.6 + i, W, { solid: false });
  fakeDoor(k, 0, 8, N); fakeDoor(k, 8, -6, W);
  k.mark('stage', 0.3, -5.4, S, 0.6); k.mark('start', 0.3, -5.4, S, 0.6); k.mark('piano', -1.6, -6.0, -2.4, 0.6); k.mark('bass', 2.6, -6.4, -0.4, 0.6);
  k.mark('wing', 5.5, -2.5, -0.5); k.mark('waitress', 5.8, -1.2, N); k.mark('bar', 6.4, 3.6, W); k.mark('barstool', 6.4, 4.6, W); k.mark('exit', 0, 7, S); k.mark('floor', 1.8, 0.8, N);
  k.shot('wide', [5, 2.6, 6.5], [0, 1.6, -5], { fov: 50, to: [3, 2.2, 4], dur: 10 });
  k.shot('singer', [1.2, 2.1, -2.6], [0.3, 2.0, -5.4], { fov: 38, to: [-0.6, 2.1, -2.8], dur: 12, ap: 0.6 });
  k.shot('frombar', [7, 1.8, 5.5], [0.3, 1.9, -5.4], { fov: 30 });
});

// ---------------------------------------------------------------- Schreber's office
add('office', { look: 'office', amb: 'office', name: "Dr. Schreber's office" }, k => {
  k.room(-4, -4, 4, 4, { h: 3.6, wall: 'wallpaper2', floor: 'parquet', trim: 'paneling', s: [[0, 1.8, 2.5]] });
  k.room(-1.5, 4, 1.5, 9, { h: 3, wall: 'plaster', floor: 'floorboards', n: false });
  fakeDoor(k, 0, 9, N, { id: 'doorGlass' }); k.sign('DANIEL P. SCHREBER\nPSYCHIATRIST', 0, 1.6, 8.78, N, { h: 0.25, fg: '#111', bg: null, font: 'serif' });
  k.light(0, 2.6, 6.5, { intensity: 6, range: 7 });
  k.cyl(0, 0, -0.5, 0.9, 0.85, 'woodDark', { solid: true });
  k.thing('maze', { at: [0, 0.88, -0.5], lift: 0.1, size: 0.8 }, t => t.draw(spiralMaze(0.75, 5)));
  k.light(0, 3.2, -0.5, { target: [0, 0.8, -0.5], intensity: 60, range: 8, angle: 0.5, shadow: true, color: 0xffe0b0 });
  k.prop('ceilingLamp', 0, -0.5);
  for (const x of [-3, -1.9, 1.9, 3]) k.prop('bookshelf', x, -3.7, S);
  win(k, 0, -4, S, { w: 1.8, h: 2.2, blinds: 0.8, cast: 30 });
  const d = k.prop('desk', -3.2, 0.5, E); k.on(d, 'papers', 0.2, 0); k.on(d, 'lampDesk', -0.5, -0.1); k.light(-3.2, 1.4, 1, { intensity: 6, range: 6, color: 0xa0e0a0 });
  k.prop('filing', 3.6, -2, W); k.prop('filing', 3.6, -1.4, W); k.prop('cabinet', 3.65, 1.5, W);
  seat(k, 'couch', 2.4, 2.8, N + 0.6, 'armchair'); k.prop('rug', 0, -0.5, 0, { s: 1.4 });
  hang(k, 'spiral', 3.95, 2.2, -0.2, W, 0.8, 0.8, { frame: false }); hang(k, 'portrait', -4, 2, -2, E);
  k.mark('start', 0, 8, N); k.mark('enter', 0, 2.6, N); k.mark('doc', 0, -1.9, S); k.mark('guest', 0.6, 1.0, N + 0.3); k.mark('near', -1.3, 0.2, 2.2); k.mark('desk', -2.4, 0.5, W); k.mark('shelf', 2.6, -2.8, N);
  k.shot('maze', [0.5, 2.3, 0.6], [0, 0.9, -0.5], { fov: 50 }); k.shot('wide', [3.4, 2.8, 3.4], [-0.5, 1, -1], { fov: 60 });
});

// ---------------------------------------------------------------- Bumstead's flat
add('flat', { look: 'dim', amb: 'room', name: "Bumstead's apartment" }, k => {
  k.room(-3.5, -3, 3.5, 3, { h: 3, wall: 'wallpaper', floor: 'carpet', color: 0x9aa090 });
  k.box(0, 0, 0.5, 1, 0.01, 5, 'glassFrosted', { solid: false });
  hang(k, 'board', 0, 1.7, -3, S, 2.6, 1.4, { frame: 'wood' });
  for (let i = 0; i < 5; i++) hang(k, 'portrait', -1.0 + i * 0.5, 1.75 + (i % 2) * 0.2, -2.97, S, 0.25, 0.32, { frame: false, seed: i + 3 });
  k.mark('photos', 0, -2.1, N);
  seat(k, 'chair', 1.8, 0.2, -0.8, 'armchair'); k.lamp('lampFloor', 2.8, -0.6, { i: 10, shadow: true });
  k.prop('sofa', -2.9, 0.5, E, { color: 0x8a8a80 }); k.prop('bookshelf', -3.2, -2, E); k.prop('bookshelf', 3.2, -2, W);
  const t = k.prop('tableRound', -1.5, 2.2); k.on(t, 'books', 0.1, 0.1);
  k.prop('sideboard', 2.2, 2.65, N); k.item('phone', 'phone', 2.0, 0.95, 2.6, N);
  k.prop('clockWall', -3.4, 0.5, E, { y: 2 });
  win(k, 3.5, 1.2, W, { blinds: 0.9, cast: 20 });
  k.item('accordion', 'accordion', 1.0, 0, 1.2, 0.5);
  k.mark('start', 1.8, 0.2, -0.8); k.mark('byphone', 2.0, 2.0, S); k.mark('shelf', -2.5, -2, W);
  k.shot('wide', [-3, 2.2, 2.6], [1.5, 1, -0.5], { fov: 55, to: [-1.5, 1.8, 2.2], dur: 8 });
  k.shot('photos', [-1.2, 1.8, -1.8], [-1, 1.8, -3], { to: [1.2, 1.8, -1.8], at2: [1, 1.8, -3], dur: 5, fov: 45 });
});

// ---------------------------------------------------------------- automat
add('automat', { look: 'interior', amb: 'room', name: 'The Automat', surface: 'stepTile' }, k => {
  k.room(-6, -5, 6, 5, { h: 3.6, wall: 'tileWhite', floor: 'terrazzo', trim: 'marble' });
  k.box(0, 0, -4.7, 10, 2.8, 0.5, 'chrome');
  k.draw(c => { // rows of little lit windows
    const { THREE } = c, n = 16 * 5, g = new THREE.PlaneGeometry(0.42, 0.3), im = new THREE.InstancedMesh(g, new THREE.MeshBasicMaterial({ color: 0xffffff }), n), o = new THREE.Object3D(), col = new THREE.Color();
    const food = new THREE.InstancedMesh(new THREE.SphereGeometry(0.09, 8, 6), new THREE.MeshStandardMaterial({ roughness: 0.6 }), n);
    for (let i = 0; i < n; i++) { const x = -4.5 + (i % 16) * 0.6, y = 0.9 + Math.floor(i / 16) * 0.38; o.position.set(x, y, -4.44); o.scale.set(1, 1, 1); o.updateMatrix(); im.setMatrixAt(i, o.matrix); im.setColorAt(i, col.setHSL(0.11, 0.5, 0.55 + ((i * 7) % 5) * 0.05)); o.position.set(x, y - 0.08, -4.42); o.scale.set(1.2, 0.6, 0.4); o.updateMatrix(); food.setMatrixAt(i, o.matrix); food.setColorAt(i, col.setHSL(((i * 13) % 10) / 40, 0.6, 0.45)); }
    im.userData.own = im.userData.ownMat = food.userData.own = food.userData.ownMat = true; c.root.add(im, food);
  });
  k.thing('slot', { at: [0.9, 1.28, -4.4], size: 0.3, swing: -1.6, hinge: 0.22 }, t => { t.box(0, -0.16, 0.06, 0.44, 0.32, 0.02, 'glass'); t.box(0.18, -0.03, 0.09, 0.03, 0.06, 0.04, 'brass'); });
  held(k, 'wallet', 'wallet', 0.9, 1.2, -4.38, 0, { s: 1.5 });
  k.sign('AUTOMAT', 0, 3.15, -4.85, S, { h: 0.5, fg: '#a02020', bg: null });
  k.light(0, 2.5, -3.5, { intensity: 20, range: 10, color: 0xfff0d0 });
  [[-3.5, -1], [3.5, -1.2], [-3.5, 2.2], [3.2, 2.4]].forEach(([x, z], i) => { const t = k.prop('tableRound', x, z); k.on(t, 'plate', 0.1, 0.1); k.on(t, 'cup', -0.2, 0); seats(k, `t${i}_`, x, z, 3, 0.8, { a0: i * 0.7 }); k.lamp('ceilingLamp', x, z, { i: 10, range: 8 }); });
  k.prop('doorGlass', 0, 4.85, N); win(k, -3.5, 5, N, { w: 3, h: 2 }); win(k, 3.5, 5, N, { w: 3, h: 2 });
  k.mark('start', 0, 4, N); k.mark('slotF', 0.9, -3.7, N); k.mark('exit', 0, 4.2, S); k.mark('copA', 1.6, 1.2, N); k.mark('copB', -0.8, 1.6, 2.6); k.mark('stop', 0.4, 0.2, S); k.mark('mayIn', -0.6, 3.2, 2.8); k.mark('cust', -2.7, -3.8, N);
  k.shot('slot', [1.5, 1.5, -3.3], [0.9, 1.28, -4.4], { fov: 40, ap: 0.7 }); k.shot('wide', [-5.5, 2.8, 4.5], [1, 1, -3], { fov: 60 });
});

export default sets;
