// The world under the city, and the places beyond and inside memory.
import { def, N, S, E, W, win, fakeDoor, hang, wear, seat, seats, held, card, vehicleThing, street, ground } from './common.js';
import { greatClock, engine, vials, conveyor, gear, at, gulls, stars, tree, fish, nebula } from './pieces.js';
import { rng } from '../core/util.js';

const sets = {};
const add = (id, o, b) => { sets[id] = def(id, o, b); };

// ---------------------------------------------------------------- the great chamber
add('chamber', { look: 'underworld', amb: 'underworld', name: 'Beneath the city', surface: 'stepMetal', reverb: 'hall', music: 'underworld' }, (k, o) => {
  const R = 22;
  k.world.ground = 0;
  k.cyl(0, -1, 0, R + 2, 1, 'alienStone', { seg: 48 });
  // surrounding wall of ribs
  for (let i = 0; i < 24; i++) {
    const a = i / 24 * Math.PI * 2, x = Math.sin(a) * R, z = Math.cos(a) * R;
    k.box(x, 0, z, 6.2, 40, 1.5, 'alienStone', { yaw: a });
    k.box(Math.sin(a) * (R - 1.2), 0, Math.cos(a) * (R - 1.2), 1, 30, 1.6, 'alienMetal', { yaw: a, solid: false });
    if (i % 3 === 0) { k.box(Math.sin(a) * (R - 2.1), 2, Math.cos(a) * (R - 2.1), 0.25, 14, 0.1, 'iron', { yaw: a, glow: 0x6a9ad8, k: 1.6, solid: false }); }
    if (i % 4 === 1) k.light(Math.sin(a) * (R - 4), 6, Math.cos(a) * (R - 4), { color: 0x7aa0d0, intensity: 60, range: 26 });
    for (let j = 0; j < 2; j++) k.box(Math.sin(a) * (R - 1), 9 + j * 9, Math.cos(a) * (R - 1), 6.4, 0.5, 3, 'alienMetal', { yaw: a, solid: false });
  }
  k.area(-R + 3, -R + 3, R - 3, R - 3); k.bounds = [-R, 0, -R, R, 40, R];
  // the clock on the north wall
  k.thing('clock', { at: [0, 13, -R + 3], v: o.open ? 1 : 0, size: 6 }, t => t.draw(greatClock(5.5)));
  k.light(0, 13, -R + 9, { color: 0xffd8a0, intensity: 80, range: 25 });
  k.thing('lever', { at: [7, 0, -12], yaw: -0.5, lift: 1, size: 0.7, turn: [0.9, 0, 0] }, t => { t.prop('lever', 0, 0, 0, { y: 0, s: 1.4 }); });
  k.box(7, 0, -12, 1.2, 0.5, 1.2, 'alienMetal');
  // the engine rises from a pit to the south... keep the floor whole and stand the engine east
  if (o.engine !== false) {
    k.thing('engine', { at: [-13, 0, -6], v: o.still ? 0 : 0.6, lift: 6, size: 5, solid: [8, 30, 8] }, t => t.draw(engine(4.5, 50)));
    k.cyl(-13, 0, -6, 5.6, 0.8, 'alienMetal'); k.light(-13, 8, -6, { color: 0x6aa0ff, intensity: 120, range: 30 });
  }
  // dais and slab
  k.cyl(0, 0, -4, 5, 0.3, 'alienMetal', { solid: false }); k.block(0, 0, -4, 7, 0.3, 7);
  k.thing('slab', { at: [0, 0.3, -4], lift: 1, size: 1, show: !!o.slab, solid: o.slab ? [0.9, 0.9, 2.1] : undefined, scale: [1.6, 0.02, 1.6] }, t => t.prop('slab', 0, 0, 0, { y: 0 }));
  k.item('podium', 'podium', 0, 0.3, -8, S, { show: !o.table });
  if (o.table) { k.cyl(0, 0.3, -3, 2.6, 0.7, 'alienMetal', { solid: true }); k.thing('model', { at: [0, 1.0, -3], lift: 0.5, size: 2 }, t => t.vista('model', { at: [0, 0, 0] })); k.light(0, 5, -3, { target: [0, 1, -3], intensity: 80, range: 10, angle: 0.6, color: 0xc0d8ff }); }
  k.shaft([0, 30, -4], [0, -1, 0], { length: 30, radius: 4, color: 0x9ab8e0, intensity: 0.4 });
  k.light(0, 16, -2, { target: [0, 0, -4], intensity: 300, range: 30, angle: 0.45, color: 0xb8cce8, shadow: true });
  // tiered benches
  for (let i = 0; i < 10; i++) { const a = Math.PI * 0.6 + i / 9 * Math.PI * 0.8 + Math.PI; for (let j = 0; j < 2; j++) { const r = 12 + j * 3; if (o.engine !== false && Math.sin(a) < -0.5) continue; k.box(Math.sin(a) * r, 0, -4 + Math.cos(a) * r, 3.4, 0.9 + j * 0.8, 1, 'alienMetal', { yaw: a }); } }
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 1.3 - Math.PI * 0.65; k.mark('r' + i, Math.sin(a) * 7.5, -4 + Math.cos(a) * 7.5, a + Math.PI); }
  for (let i = 0; i < 4; i++) k.draw(at(Math.sin(1 + i * 1.4) * (R - 2.5), 14 + (i % 2) * 8, Math.cos(1 + i * 1.4) * (R - 2.5), gear(3 + i % 2, 0.15 * (i % 2 ? 1 : -1)), 1 + i * 1.4));
  k.emit('motes', 0, 6, 0, { size: 30 }); k.emit('mist', 0, 0.5, 0, { size: 30 });
  // rubble for the duel
  for (let i = 0; i < 6; i++) { const a = i / 6 * 6.28 + 0.4; k.thing('col' + i, { at: [Math.sin(a) * 10, 0, 6 + Math.cos(a) * 6], solid: [1.2, 6, 1.2], lift: 3, size: 1.5, show: !!o.arena, turn: [0, 0, (i % 2 ? 1 : -1) * 1.4] }, t => t.cyl(0, 0, 0, 0.6, 6, 'alienStone', { r2: 0.45 })); }
  k.mark('book', 0, -9.2, S, 0.3); k.mark('bookF', 0, -7, S, 0.3); k.mark('slabTop', 0, -4, S, 1.25); k.mark('bySlab', 1.3, -4, W, 0.3); k.mark('bySlab2', -1.3, -3.6, E, 0.3); k.mark('foot', 0, -1.8, N, 0.3);
  k.mark('start', 0, 12, N); k.mark('mid', 0, 5, N); k.mark('hand', 3, 1.5, N + 0.6); k.mark('wall', 4.6, 2.4, N + 0.7); k.mark('sleep', 2, 2.6, N + 0.4); k.mark('s1', -3, 1.5, N - 0.6); k.mark('s2', -4.5, 3, N - 0.8);
  k.mark('entry', 8, 14, N + 0.5); k.mark('leverF', 7.6, -10.8, N); k.mark('t1', 3.6, -3, W); k.mark('t2', -3.6, -3, E); k.mark('t3', 0, 0.8, N); k.mark('t4', 2.6, 0, N + 0.7);
  k.mark('side', 9, 4, W); k.mark('far', 0, -14, S);
  if (o.slab) held(k, 'dose', 'syringe', 0.9, 1.5, -4.6, 0.4, { s: 2, show: false });
  if (o.knife) held(k, 'blade', 'knife', 0, 1.5, 0, 0, { s: 2.5, show: false });
  if (o.ruin) { k.emit('smoke', 6, 0, 6, { size: 6 }); k.emit('fire', -8, 0, 8, { size: 2.5 }); k.emit('fire', 9, 0, -6, { size: 2 }); k.emit('embersRise', 0, 2, 4, { size: 14 }); k.light(-8, 3, 8, { color: 0xff7020, intensity: 120, range: 25, flicker: 0.5 }); for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 8 + (i % 5) * 2; k.box(Math.sin(a) * r, 0, 4 + Math.cos(a) * r * 0.7, 1 + (i % 3) * 0.6, 0.5 + (i % 4) * 0.3, 1.2, 'alienStone', { yaw: a, rx: (i % 3) * 0.2 }); } }
  k.shot('main', [10, 6, 14], [0, 3, -5], { fov: 55 });
  k.shot('clock', [0, 12, -2], [0, 13, -19], { to: [0, 12.5, -7], dur: 6, fov: 50 });
  k.shot('clockClose', [1.5, 15, -12], [0.5, 16.5, -19], { fov: 40 });
  k.shot('vast', [14, 22, 14], [-2, 2, -6], { to: [8, 14, 16], dur: 8, fov: 60 });
  k.shot('lever', [9.5, 2, -9.5], [7, 1.2, -12], { fov: 40 });
  k.shot('engine', [-3, 3, 4], [-13, 12, -6], { to: [-4, 10, 2], at2: [-13, 22, -6], dur: 7, fov: 60 });
  k.shot('over', [0, 9, -3.9], [0, 0, -4], { fov: 55 });
  k.shot('table', [3, 4.5, 1.5], [0, 1.2, -3], { fov: 50 });
});

// ---------------------------------------------------------------- the memory works
add('works', { look: 'lab', amb: 'lab', name: 'The memory works', surface: 'stepMetal', reverb: 'hall' }, k => {
  k.room(-10, -16, 10, 16, { h: 9, wall: 'alienStone', floor: 'concrete', ceil: 'alienMetal' });
  // assembly line down the west side
  k.box(-6, 0, 4, 1.4, 0.9, 20, 'iron'); k.draw(at(-6, 0.92, 4, conveyor(20, 22)));
  for (let i = 0; i < 5; i++) { k.mark('w' + i, -7.4, -4 + i * 4, E); k.box(-6, 3.2, -4 + i * 4, 0.8, 0.3, 0.8, 'iron', { glow: 0xffd090, k: 1.2, solid: false }); k.light(-6, 3, -4 + i * 4, { intensity: 14, range: 8 }); }
  const bench = (name, x, z, fill) => { const b = k.prop('workbench', x, z, W); k.thing(name, { at: [x, 0.95, z], yaw: W, lift: 0.2, size: 0.8 }, fill); k.mark(name + 'F', x - 1.4, z, E); return b; };
  bench('albums', 2, 10, t => { for (let i = 0; i < 6; i++) t.box(-0.8 + i * 0.32, 0, 0, 0.26, 0.06 + (i % 3) * 0.05, 0.34, 'leather', { color: [0x5a2a1a, 0x2a3a2a, 0x3a2a40][i % 3] }); t.picture('couple', 0, 0.2, 0, 0.3, 0.22, 0, { rx: -N }); });
  bench('letters', 2, 5, t => { for (let i = 0; i < 8; i++) t.picture('letter', -0.9 + i * 0.25, 0.01 + i * 0.002, (i % 2) * 0.2 - 0.1, 0.2, 0.26, i, { rx: -N, seed: i }); });
  bench('wallets', 2, 0, t => { for (let i = 0; i < 10; i++) t.box(-1 + i * 0.22, 0, (i % 2) * 0.25 - 0.1, 0.12, 0.03, 0.09, 'leather', { color: 0x3a2416 }); });
  // the doctor's bench and the archive
  k.box(0, 0, -9, 5, 1, 1.4, 'steel');
  k.prop('glassware', -1.5, -9, S, { y: 1, s: 1.5 }); k.prop('glassware', 1.5, -9, S, { y: 1, s: 1.5 });
  [0xd08040, 0x60c0a0, 0xc04050, 0x7090e0].forEach((c, i) => k.thing('vial' + i, { at: [-0.75 + i * 0.5, 1, -8.6], lift: 0.15, size: 0.2, move: [0.75 - i * 0.5, 0.5, -0.5], scale: 0.3 }, t => { t.cyl(0, 0, 0, 0.06, 0.3, 'glass', { glow: c, k: 1.5 }); }));
  k.thing('mix', { at: [0, 1, -9.2], lift: 0.3, size: 0.4, scale0: 0.2, scale: [1, 1, 1] }, t => t.ball(0, 0.3, 0, 0.25, 'glass', { glow: 0xffc060, k: 2 }));
  k.ball(0, 1.3, -9.2, 0.28, 'glass');
  held(k, 'secret', 'syringe', 2.2, 1.05, -8.6, 1.2, { s: 1.6 });
  k.item('bag', 'doctorBag', -2.2, 1, -8.6, 0.3);
  for (let i = 0; i < 5; i++) k.draw(at(-8 + i * 4, 0.5, -15.6, vials(3.6, 7, 260, i + 1)));
  for (let i = 0; i < 3; i++) { k.draw(at(9.6, 0.5, -12 + i * 4.5, vials(4, 6, 220, i + 9), W)); }
  k.light(0, 4, -13, { color: 0xffb060, intensity: 40, range: 16 }); k.light(7, 4, -8, { color: 0x60c0b0, intensity: 25, range: 12 });
  k.light(0, 5, -8, { target: [0, 1, -9], intensity: 80, range: 10, angle: 0.6, shadow: true, color: 0xfff0d0 });
  for (let z = -12; z <= 12; z += 6) { k.cyl(9.5, 0, z + 2.2, 0.25, 9, 'copper'); k.box(0, 8, z, 20, 0.5, 0.5, 'iron', { solid: false }); }
  k.light(2, 5, 6, { intensity: 30, range: 14, color: 0xc0d0c0 });
  k.prop('doorDouble', 0, 15.85, N, { color: 0x333333 });
  k.emit('steam', -8, 0, -10, { size: 2 });
  k.mark('start', 0, 13, N); k.mark('bench', 0, -7.6, N); k.mark('guard', 3.5, -7, W - 0.5); k.mark('bookIn', 0, 14, N); k.mark('confront', 0, -4.5, N); k.mark('docC', 0, -6.6, S); k.mark('line', -4.4, 6, W);
  k.shot('wide', [8, 7, 14], [-3, 1, -6], { to: [6, 5, 10], dur: 7, fov: 60 }); k.shot('bench', [1.6, 2.2, -6.8], [0, 1.2, -9], { fov: 45 });
});

// ---------------------------------------------------------------- memories of the shore
add('shore', { look: 'memory', interior: false, amb: 'beach', name: 'Shell Beach', surface: 'stepGravel', music: 'memory' }, (k, o) => {
  ground(k, 400, 'sand');
  k.box(0, -0.5, -140, 600, 0.5, 240, 'sand', { solid: false });
  k.water('ocean', 0, 0.05, -172, 800, 300);
  // pier and boardwalk
  k.box(0, 0, 14, 120, 0.4, 6, 'floorboards');
  k.box(18, 0, -20, 4, 0.4, 62, 'floorboards');
  for (let z = -48; z < 10; z += 5) for (const s of [-1, 1]) { k.cyl(18 + s * 2, -2, z, 0.15, 3.4, 'wood'); }
  for (const s of [-1, 1]) k.box(18 + s * 2, 1.3, -20, 0.08, 0.08, 60, 'woodPainted', { color: 0xeeeeee, solid: false });
  // beach houses
  const house = (x, z, c, id) => {
    const b = t => { t.box(0, 0, 0, 8, 3.4, 6, 'woodPainted', { color: c }); t.box(0, 3.4, -1.6, 8.6, 0.2, 4, 'roof', { rx: -0.5, color: 0x8a4a3a }); t.box(0, 3.4, 1.6, 8.6, 0.2, 4, 'roof', { rx: 0.5, color: 0x8a4a3a }); t.box(0, 3.4, 0, 8, 1.2, 3, 'woodPainted', { color: c });
      t.box(0, 0, -3.02, 1.1, 2.2, 0.06, 'wood', { color: 0x6a3a2a }); for (const s of [-2.5, 2.5]) t.box(s, 1.2, -3.02, 1.3, 1.2, 0.06, 'glass', { color: 0x334455 }); t.box(0, 0, -4, 8, 0.3, 2, 'floorboards'); };
    if (id) { k.thing(id, { at: [x, 0, z], solid: [8, 3.4, 6], lift: 2, size: 4 }, b); } else { k.thing('h' + x, { at: [x, 0, z], solid: [8, 3.4, 6] }, b); }
  };
  house(-14, 24, 0x9ac0c8, 'home'); house(4, 26, 0xe8d8a0); house(30, 24, 0xd8a898); house(-34, 25, 0xb8c8a0);
  if (o.fire) { k.emit('fire', -14, 3, 24, { size: 7, rate: 3 }); k.emit('fire', -12, 1, 21, { size: 3 }); k.emit('smoke', -14, 8, 24, { size: 8 }); k.emit('embersRise', -14, 4, 24, { size: 6 }); k.light(-14, 5, 19, { color: 0xff7020, intensity: 400, range: 45, flicker: 0.6 }); k.car('truck', -4, 8, 1.2, { color: 0xa01810 }); }
  for (let i = 0; i < 9; i++) k.draw(at(-44 + i * 11 + (i % 2) * 3, 0, 19 + (i % 3), tree(7 + (i % 3), true, i)));
  // lighthouse on the point
  k.ball(-70, -10, -70, 30, 'rock', { sy: 0.6 }); k.cyl(-70, 5, -70, 3, 18, 'plaster', { r2: 2, color: 0xf0f0e8 }); k.cyl(-70, 23, -70, 2, 3, 'glass', { glow: 0xffe8a0, k: 3 }); k.cyl(-70, 26, -70, 2.6, 2.5, 'roof', { r2: 0.1, color: 0xa02020 });
  // umbrellas, sign, cart
  [[-8, -6, 0xc83a2a], [6, -10, 0x2a7ab8], [-22, -12, 0xe0a020], [28, -4, 0x3a9a6a]].forEach(([x, z, c]) => { k.cyl(x, 0, z, 0.03, 2.3, 'wood'); k.cyl(x, 2.0, z, 1.5, 0.5, 'fabric', { r2: 0.05, color: c, seg: 10 }); });
  k.box(-2, 0, 9, 0.2, 4, 0.2, 'wood'); k.box(4, 0, 9, 0.2, 4, 0.2, 'wood'); k.sign('WELCOME TO\nSHELL BEACH', 1, 3.6, 8.85, N, { h: 1.6, w: 6.4, fg: '#b3261e', bg: '#f4ecd8', font: 'serif', double: true });
  k.thing('cart', { at: [10, 0.4, 13], solid: [1.6, 1.2, 0.9], lift: 1, size: 1 }, t => { t.box(0, 0.3, 0, 1.6, 0.8, 0.9, 'enamel', { color: 0xf0f0f0 }); t.cyl(0, 1.1, 0, 0.03, 1.2, 'chrome'); t.cyl(0, 2.2, 0, 1.1, 0.4, 'fabric', { r2: 0.05, color: 0xe86a8a, seg: 10 }); for (const s of [-0.6, 0.6]) t.cyl(s, 0.25, 0.47, 0.28, 0.05, 'rubber', { rx: N / 2 }); });
  // things a child can lift
  [[-4, -2], [0, -5], [4, -1], [-1, 3]].forEach(([x, z], i) => k.thing('toy' + i, { at: [x, 0, z], lift: 0.3, size: 0.5, move: [0, 2.2 + i * 0.4, 0], turn: [0.5, 3, 0.3] }, t => { if (i === 0) t.ball(0, 0.3, 0, 0.3, 'rubber', { color: 0xe04030 }); else if (i === 1) t.prop('bucket', 0, 0, 0, { y: 0, s: 1.5, color: 0x3070c0 }); else if (i === 2) { t.cyl(0, 0, 0, 0.6, 0.6, 'sand'); t.cyl(0, 0.6, 0, 0.35, 0.5, 'sand'); t.cyl(0, 1.1, 0, 0.3, 0.4, 'sand', { r2: 0.02 }); } else t.box(0, 0, 0, 0.8, 0.5, 0.5, 'woodPainted', { color: 0x40a070 }); }));
  // a tower of sand that a gifted child can raise, and a raft to draw ashore
  k.thing('spire', { at: [-10, 0, 0], lift: 1.5, size: 1.5, scale0: 0.05, scale: [1, 1, 1], show: !!o.lesson }, t => { for (let i = 0; i < 6; i++) t.cyl(0, i * 1.1, 0, 1.6 - i * 0.24, 1.1, 'sand', { r2: 1.4 - i * 0.24, seg: 12 }); t.cyl(0, 6.6, 0, 0.3, 1.4, 'sand', { r2: 0.02 }); });
  k.thing('raft', { at: [8, 0, -30], lift: 0.5, size: 1.5, move: [0, 0.2, 14], show: !!o.lesson }, t => { for (let i = 0; i < 6; i++) t.box(-1.25 + i * 0.5, 0, 0, 0.45, 0.3, 3, 'wood'); t.cyl(0, 0.3, 0, 0.05, 3, 'wood'); t.box(0, 1, 0.05, 1.6, 2, 0.03, 'fabric', { color: 0xf0e8d8 }); });
  if (o.lesson) for (let i = 0; i < 5; i++) k.thing('shell' + i, { at: [-16 + i * 2, 0.1, -8 + (i % 2) * 2], lift: 0.2, size: 0.4, move: [-12 - (-16 + i * 2), 3 + i * 0.3, -8 - (-8 + (i % 2) * 2)], turn: [0, 6, 0] }, t => t.ball(0, 0, 0, 0.25, 'porcelain', { sy: 0.5, color: [0xf0c0a0, 0xe8e0d0, 0xd89070][i % 3] }));
  k.draw(gulls(10, 35));
  k.area(-45, -24, 45, 20);
  k.mark('start', 0, 6, N); k.mark('surf', 0, -18, N); k.mark('run1', -15, -14, W); k.mark('run2', 12, -16, E); k.mark('vendor', 10, 14.2, N, 0.4); k.mark('kid', 10, 11.6, S, 0.4); k.mark('dad', 11, 11.4, S, 0.4);
  k.mark('porch', -14, 19.5, N); k.mark('toys', 0, 6.5, N); k.mark('post', -8, 12, S, 0.4); k.mark('truck', -6, 11.5, W, 0.4); k.mark('fireman', -7.5, 12, E, 0.4); k.mark('pierEnd', 18, -45, N, 0.4);
  k.shot('main', [-10, 3, 8], [5, 1.5, -20], { to: [-4, 2.2, 2], dur: 6, fov: 55 }); k.shot('low', [6, 0.8, -10], [-6, 1, -16], { fov: 50, to: [2, 0.8, -11], dur: 4 });
  k.shot('sea', [0, 12, 20], [0, 0, -40], { fov: 55 });
});

// ---------------------------------------------------------------- open space
add('orbit', { look: 'space', interior: false, amb: 'space', name: 'Beyond the wall', reverb: 'hall' }, (k, o) => {
  k.world.ground = null;
  k.draw(stars(1500, 3000));
  k.vista('orbit', { at: [0, 0, 0], fit: 250, init: { breach: o.breach ? 1 : 0, tilt: 0, ocean: 0, dawn: 0 } });
  k.draw(at(-200, 150, 900, nebula(400)));
  k.light(300, 400, 400, { color: 0xc0d0ff, intensity: 4e5, range: 2000 });
  k.bounds = [-500, -500, -500, 500, 500, 500];
  k.mark('drift', 0, 262, S, 20); k.mark('drift2', 3, 263, 1, 21);
  k.shot('main', [380, 240, 520], [0, -30, 0], { to: [500, 200, 380], dur: 20, fov: 50 });
  k.shot('reveal', [4, 23, 272], [0, 21, 262], { to: [300, 160, 640], at2: [0, -40, 0], dur: 12, fov: 55 });
  k.shot('drift', [2.5, 22.5, 268], [0, 21.5, 262], { fov: 45 });
  k.shot('low', [420, 60, 420], [0, 0, 0], { to: [300, 90, 500], dur: 20, fov: 50 });
  k.shot('under', [200, -220, 300], [0, -80, 0], { to: [120, -200, 340], dur: 10, fov: 55 });
});

// ---------------------------------------------------------------- the last pier
add('pier', { look: 'dawn', interior: false, amb: 'sea', name: 'The pier', music: 'dawn', surface: 'stepWood' }, k => {
  k.world.ground = null;
  k.water('ocean', 0, -3, 0, 3000, 3000);
  k.floor(-2.5, -90, 2.5, 10, 'floorboards', { th: 0.3 }); k.floor(-6, -100, 6, -90, 'floorboards', { th: 0.3 });
  for (let z = -98; z <= 10; z += 4) for (const s of [-1, 1]) { const x = s * (z < -90 ? 6 : 2.5); k.cyl(x, -6, z, 0.18, 7.1, 'wood'); }
  for (const s of [-1, 1]) { k.box(s * 2.5, 1.0, -40, 0.1, 0.1, 100, 'woodPainted', { color: 0xd8d0c0, solid: false }); k.block(s * 2.6, 0, -40, 0.2, 2, 100); k.box(s * 6, 1, -95, 0.1, 0.1, 10, 'woodPainted', { color: 0xd8d0c0, solid: false }); k.block(s * 6.1, 0, -95, 0.2, 2, 10); k.block(s * 4.3, 0, -90, 3.5, 2, 0.2); }
  k.box(0, 1, -100, 12, 0.1, 0.1, 'woodPainted', { color: 0xd8d0c0, solid: false }); k.block(0, 0, -100.1, 12, 2, 0.2);
  for (let z = -80; z < 0; z += 20) k.street('lamp', 2.2, z, W, { solid: false });
  // the wall of the city behind, with one door
  k.box(0, -10, 16, 400, 60, 10, 'concrete', { color: 0x6a645a }); k.box(0, 0, 10.9, 1.6, 2.6, 0.2, 'woodDark', { solid: false });
  k.city({ seed: 8, ground: null, grid: { cols: 8, rows: 3, cz: 110, low: 60, high: 160, solid: false }, view: { streets: false, traffic: false, skyline: false } });
  // headland and lighthouse
  k.ball(-160, -30, -260, 110, 'rock', { sy: 0.45 }); k.ball(-230, -30, -200, 90, 'foliage', { sy: 0.5, color: 0x5a7a40 }); k.ball(-120, -22, -230, 60, 'sand', { sy: 0.45 });
  k.cyl(-130, 10, -270, 5, 30, 'plaster', { r2: 3.4, color: 0xf4f0e8 }); k.cyl(-130, 40, -270, 3.4, 5, 'glass', { glow: 0xffe0a0, k: 2 }); k.cyl(-130, 45, -270, 4.4, 4, 'roof', { r2: 0.2, color: 0xa02a20 });
  for (let i = 0; i < 8; i++) k.box(-200 + i * 12, 14 + (i % 3) * 3, -175 - (i % 2) * 8, 7, 5, 6, 'woodPainted', { color: [0xe8d8a0, 0x9ac0c8, 0xd8a898][i % 3], solid: false });
  k.draw(at(0, 0, -60, gulls(12, 40)));
  k.emit('seaSpray', 0, -2, -95, { size: 12 });
  k.bounds = [-10, -5, -100, 10, 20, 10];
  k.mark('start', 0, 6, N); k.mark('anna', 0.8, -97, N); k.mark('meet', -0.6, -96.5, N + 0.8); k.mark('half', 0, -45, N); k.mark('walkoff', -3, -98, W);
  k.shot('main', [8, 4, -8], [0, 1, -50], { to: [5, 2.5, -28], dur: 8, fov: 50 });
  k.shot('end', [6, 3, -88], [-20, 4, -120], { to: [30, 25, -60], at2: [-60, 5, -160], dur: 12, fov: 50 });
  k.shot('back', [0, 2, -30], [0, 8, 20], { fov: 55 });
});

export default sets;
