// Landmarks of the second and third acts.
import { def, N, S, E, W, win, held, card, vehicleThing, street } from './common.js';
import { at, gear } from './pieces.js';
import { rng } from '../core/util.js';

const sets = {};
const add = (id, o, b) => { sets[id] = def(id, o, b); };
const skyline = (k, seed, n = 40, r0 = 60, r1 = 160, y = 0, skip) => {
  const r = rng(seed), B = [];
  for (let i = 0; i < n; i++) { const a = i / n * 6.283 + r() * 0.1, d = r.range(r0, r1), x = Math.sin(a) * d, z = Math.cos(a) * d; if (skip && skip(x, z)) continue; B.push({ id: 'k' + i, x, z, y, w: r.range(16, 28), d: r.range(16, 28), h: r.range(30, 110) - y * 0.5, yaw: a + Math.PI, style: r.pick(['deco', 'gothic', 'office', 'tenement', 'spire', 'hotel', 'industrial']), seed: r.int(1, 1e6), solid: false, lit: 0.35 }); }
  return B;
};

// ---------------------------------------------------------------- the billboard roof
add('billboard', { look: 'rooftop', interior: false, amb: 'rooftop', name: 'The billboard', surface: 'stepWood' }, k => {
  const Y = 30; k.world.ground = null;
  k.city({ seed: 31, ground: 0, buildings: [{ id: 'base', x: 0, z: 0, w: 22, d: 18, h: Y, style: 'warehouse', fixed: true, walk: true, lit: 0.1 }, ...skyline(k, 31, 36, 45, 150)], view: { streets: false, traffic: false } });
  k.world.ground = 0; k.y = Y;
  // scaffold deck raised above the roof
  const D = Y + 3;
  k.floor(-9, -5, 9, -1, 'wood', { y: D, th: 0.15 });
  k.thing('planks1', { at: [-4, D - 0.15, 1], solid: [4, 0.15, 4], solidWhen: 'off', lift: 0.2, size: 2, move: [0, -3, 0], turn: [0.6, 0, 0.3] }, t => { for (let i = 0; i < 8; i++) t.box(-1.75 + i * 0.5, 0, 0, 0.45, 0.15, 4, 'wood'); });
  k.thing('planks2', { at: [4, D - 0.15, 1], solid: [4, 0.15, 4], solidWhen: 'off', lift: 0.2, size: 2, move: [0, -3, 0], turn: [-0.5, 0, -0.4] }, t => { for (let i = 0; i < 8; i++) t.box(-1.75 + i * 0.5, 0, 0, 0.45, 0.15, 4, 'wood'); });
  k.floor(-2, -1, 2, 3, 'wood', { y: D, th: 0.15 }); k.floor(-9, -1, -6, 3, 'wood', { y: D, th: 0.15 }); k.floor(6, -1, 9, 3, 'wood', { y: D, th: 0.15 }); k.floor(-9, 3, 9, 5, 'wood', { y: D, th: 0.15 });
  for (let x = -9; x <= 9; x += 3) for (const z of [-5, 5]) k.box(x, Y, z, 0.2, 3, 0.2, 'woodDark', { solid: false });
  k.stairs(-2.5, Y, 6, 1.6, 4.2, 3, W, 'wood', { open: true }); k.floor(-8.3, 5, -6.7, 6.8, 'wood', { y: D, th: 0.15 });
  for (const [x, z, w, d] of [[9.1, 0, 0.2, 10], [-9.1, 0, 0.2, 10], [1.2, 5.1, 15.6, 0.2]]) { k.block(x, D, z, w, 1.5, d); k.box(x, D + 1, z, w, 0.08, d, 'woodDark', { solid: false }); }
  // the sign
  k.box(0, D, -5.4, 18, 8, 0.3, 'woodDark');
  k.picture('billboard', 0, D + 4, -5.22, 17.6, 7.6, S, { px: 1024, lit: 0.25 });
  k.thing('arm', { at: [5.2, D + 3.6, -4.9], size: 2, lift: 1 }, t => t.draw(c => {
    const g = new c.THREE.Group(); c.root.add(g);
    const m = c.R.box(0.7, 3.6, 0.15, c.R.material('woodPainted', { color: 0xd8a888 })); m.position.y = 1.6; g.add(m);
    const h = c.R.box(1, 1, 0.15, c.R.material('woodPainted', { color: 0xd8a888 })); h.position.y = 3.7; g.add(h);
    let ph = 0; return { update: dt => { const v = c.thing.v; ph += dt * (1.2 + v * 9); g.rotation.z = -0.6 + Math.sin(ph) * (0.35 + v * 1.1); } };
  }));
  for (let i = 0; i < 3; i++) k.draw(at(-5 + i * 5, Y + 1.5, 1, gear(1.1, 0.8 * (i % 2 ? 1 : -1))));
  for (let x = -6; x <= 6; x += 6) { k.light(x, D + 0.5, -2.5, { target: [x, D + 5, -5.3], intensity: 60, range: 14, angle: 0.8, color: 0xffe0b0 }); }
  k.light(0, D + 6, 4, { intensity: 25, range: 20, color: 0x8098c0 });
  k.street('waterTower', 7, -7.5, 0, { y: Y, solid: false });
  card(k, 'clips', 'news', 0, D + 0.01, -2, 0.5, 0.6, 0.4, { show: false });
  k.y = D; k.area(-10.5, -8.5, 10.5, 9); k.bounds = [-11, Y, -9, 11, D + 10, 9];
  k.mark('start', -1, 6, W, Y); k.mark('deck', -7.5, 4, E); k.mark('view', 0, 3.8, N); k.mark('mid', 0, -2.5, S); k.mark('h1', -4, -2.5, E); k.mark('h2', -7.5, -3, E); k.mark('h3', 7.5, -3, W); k.mark('h4', -8, 3.8, E);
  k.mark('p1', -4, 1, S); k.mark('p2', 4, 1, S); k.mark('underArm', 6.5, -3.8, W); k.mark('east', 7.5, 2, W); k.mark('flee', -7.5, 4.2, S);
  k.shot('main', [10, D + 5, 14], [0, D + 3, -4], { to: [6, D + 3, 11], dur: 6, fov: 55 }); k.shot('city', [0, D + 2, 2], [0, D, 60], { fov: 60 });
});

// ---------------------------------------------------------------- inside a moving car: a long avenue
add('avenue', { look: 'night', interior: false, amb: 'car', name: 'Across town' }, (k, o) => {
  const len = o.len || 420;
  street(k, { len, z0: -40, seed: o.seed || 77, half: 7, cars: 0, low: 16, high: 60, lampGap: 22, ends: !o.deadEnd, hero: o.hero || {}, traffic: false });
  const kind = o.car || 'sedan';
  vehicleThing(k, 'car', kind, -3, -30, S, { ghost: true, color: o.color });
  k.path('route', [[-3, 0, 40], [-3, 0, 120], [-3, 0, 200], [-3, 0, 280], [-3, 0, len - 70]]);
  for (let i = 0; i < 8; i++) k.car(i % 4 ? 'sedan' : 'cab', 5.8, i * 48 + 10, N);
  k.mark('start', -3, -30, S); k.mark('drop', -8.5, len - 70, W, 0.14);
  k.shot('chase', [2.5, 1.6, 6], [0, 1, 0], { rel: 'car', fov: 45 });
  k.shot('hood', [0, 1.7, 3.2], [0, 1.2, 0], { rel: 'car', fov: 40 });
  k.shot('side', [3.2, 1.4, 0.2], [0, 1.1, 0], { rel: 'car', fov: 40 });
  k.shot('sideL', [-3.2, 1.4, 0.2], [0, 1.1, 0], { rel: 'car', fov: 40 });
  k.shot('rear', [0.8, 2.2, -6], [0, 1.2, 4], { rel: 'car', fov: 55 });
  k.shot('high', [6, 9, -10], [0, 0, 6], { rel: 'car', fov: 55 });
});

// ---------------------------------------------------------------- the alley with the hidden door
add('alley', { look: 'alley', interior: false, amb: 'alley', name: 'A back alley' }, (k, o) => {
  street(k, { len: 90, z0: -45, seed: 52, half: 3, walk: 0, low: 18, high: 40, cars: 0, styles: ['warehouse', 'tenement', 'industrial'], ends: false, back: true });
  k.box(0, 0, 46, 8, 30, 2, 'brickDark'); k.box(0, 0, -47, 8, 30, 2, 'brickDark');
  k.thing('hdoor', { at: [0, 0, 44.95], yaw: N, show: false, lift: 1.2, size: 1, scale0: 0.01, scale: 1, v: 1 }, t => { t.box(0, 0, 0, 1.6, 2.6, 0.1, 'alienMetal'); t.box(0, 0.1, 0.06, 1.2, 2.3, 0.02, 'iron', { glow: 0x80b0ff, k: 1.5 }); t.light(0, 1.5, 1.5, { color: 0x80b0ff, intensity: 30, range: 12 }); });
  for (let z = -35; z < 40; z += 15) { k.light((z % 2 ? 1 : -1) * 2.5, 4, z, { intensity: 18, range: 14, color: 0xffa860 }); k.box(2.9, 4, z, 0.2, 0.2, 0.3, 'iron', { glow: 0xffb070, k: 3, solid: false }); }
  [[-2.2, -25], [2.2, -12], [-2.2, 4], [2.2, 18], [-2.2, 30]].forEach(([x, z], i) => { k.prop(i % 2 ? 'crate' : 'trash', x, z, i); k.prop('boxes', x, z + 1.2, i * 2); });
  k.street('fireEscape', -2.9, 10, E, { y: 4 }); k.street('fireEscape', 2.9, -18, W, { y: 4 });
  k.emit('steam', 1, 0, -5, { size: 2 }); k.emit('steam', -1, 0, 24, { size: 2 });
  for (let i = 0; i < 8; i++) k.decal('puddle', (i % 3) - 1, 0.01, -38 + i * 10, 2.5);
  k.area(-3, -44, 3, 44.8);
  k.mark('start', 0, -40, S); k.mark('a1', 0.5, -28, S); k.mark('a2', -0.5, -10, S); k.mark('a3', 0.5, 10, S); k.mark('a4', 0, 28, S); k.mark('endW', 0, 43.5, S); k.mark('wait', 0.5, 36, S);
  k.shot('door', [1.5, 1.8, 36], [0, 1.4, 45], { fov: 50 });
});

// ---------------------------------------------------------------- the district at midnight
add('midnight', { look: 'midnight', interior: false, amb: 'frozen', name: 'The sleeping city', music: 'tuning' }, (k, o) => {
  const hero = {
    gateA: [-1, 10, 16, { style: 'tenement', h: 27, d: 16 }], gateB: [1, 10, 16, { style: 'victorian', h: 24, d: 16 }],
    sinker: [1, 34, 16, { style: 'brownstone', h: 17 }], twister: [-1, 36, 18, { style: 'deco', h: 34 }], grower: [1, -14, 16, { style: 'hotel', h: 20, sign: 'HOTEL' }],
    barber: [-1, -14, 12, { style: 'victorian', h: 14, sign: 'BARBER' }],
  };
  const extra = [
    { id: 'wallUp', x: 0, z: 52, w: 22, d: 6, h: 0, style: 'gothic', fixed: true, max: 40, walk: true },
    { id: 'step1', x: -4, z: 66, w: 8, d: 8, h: 3, style: 'industrial', fixed: true, walk: true, min: 0.5, max: 20 },
    { id: 'step2', x: -2, z: 76, w: 10, d: 12, h: 19, style: 'warehouse', fixed: true, walk: true, min: 2, max: 24 },
    { id: 'ledge', x: 0, z: 92, w: 24, d: 20, h: 11, style: 'office', fixed: true, walk: true },
    { id: 'aveM1', x: -14, z: 130, w: 14, d: 14, h: 4, style: 'spire', fixed: true, max: 120 }, { id: 'aveM2', x: 4, z: 138, w: 16, d: 16, h: 6, style: 'gothic', fixed: true, max: 120 }, { id: 'aveM3', x: 20, z: 126, w: 12, d: 12, h: 3, style: 'deco', fixed: true, max: 120 },
  ];
  street(k, { len: 150, z0: -50, seed: 99, hero, buildings: extra, cars: 0, ends: true, high: 50 });
  vehicleThing(k, 'cabA', 'cab', 3, -30, N); vehicleThing(k, 'carB', 'sedan', -3, -4, S); k.car('bus', 4.5, -44, N);
  k.sign('BARBER', -10.4, 3.6, -14, E, { h: 0.7, fg: '#f0e0c0', bg: '#203040', lit: 0.6 });
  k.cyl(-10, 1.2, -10, 0.12, 1, 'enamel', { glow: 0xff4040, k: 1 });
  k.sign('AVENUE M', 9, 3, 58, W, { h: 0.5, fg: '#fff', bg: '#1d4a2a', double: true }); k.cyl(9, 0, 58, 0.05, 3, 'iron');
  k.street('newsstand', -9, -34, E); k.street('bench', 9.5, 22, W);
  const y = 0.14;
  k.mark('start', 0, -40, S); k.mark('s1', -7.6, -34, W, y); k.mark('n1', -9.9, -34, E, y); k.mark('s2', 8.6, -24, 2.5, y); k.mark('s3', -8.5, -20, 0.4, y); k.mark('s4', 9.4, 22, W, y); k.mark('s5', 1, 0, 2);
  k.mark('byCab', 1.4, -30, E); k.mark('cross', 0, -8, S); k.mark('gate', 0, 10, S); k.mark('past', 0, 24, S); k.mark('plaza', 0, 40, S); k.mark('foot', -4, 59, S);
  k.roof('onStep', 'step1'); k.roof('onStep2', 'step2'); k.roof('top', 'ledge', 0, 4, S); k.roof('topEdge', 'ledge', 0, -7, S);
  k.mark('docFrom', -8, 30, N, y); k.mark('barberF', -9.5, -14, W, y);
  k.shot('freeze', [8, 6, -48], [0, 1, -25], { to: [5, 3, -42], dur: 6, fov: 55 });
  k.shot('rise', [0, 2, -20], [10, 25, 30], { to: [-3, 4, -10], at2: [-10, 35, 40], dur: 8, fov: 65 });
  k.shot('sky', [30, 70, -60], [0, 20, 40], { to: [-30, 60, -50], dur: 10, fov: 60 });
  k.shot('aveM', [0, 16, 96], [4, 30, 135], { fov: 65 });
});

// ---------------------------------------------------------------- the Goodwins
add('goodwin', { look: 'interior', amb: 'room', name: "The Goodwins' house" }, (k, o) => {
  // A cramped dining room whose walls draw back into a grand one.
  const rich = !!o.rich;
  k.room(-7, -6, 7, 6, { h: 5, wall: 'damask', floor: 'parquet', trim: 'paneling', ceil: 'plaster', color: 0xc8b088 });
  const V = rich ? 1 : 0;
  const panel = (id, x, z, w, d, mv) => k.thing(id, { at: [x, 0, z], move: mv, v: V, solid: [w, 3, d], solidWhen: 'off' }, t => { t.box(0, 0, 0, w, 3, d, 'wallpaper', { color: 0x8a8a70 }); });
  panel('wN', 0, -2.6, 6.4, 0.2, [0, 0, -3.2]); panel('wW', -3.2, 0, 0.2, 5.4, [-3.6, 0, 0]); panel('wE', 3.2, 0, 0.2, 5.4, [3.6, 0, 0]);
  k.thing('wS', { at: [0, 0, 2.6], move: [0, 0, 3.2], v: V }, t => { t.box(-2, 0, 0, 2.4, 3, 0.2, 'wallpaper', { color: 0x8a8a70 }); t.box(2, 0, 0, 2.4, 3, 0.2, 'wallpaper', { color: 0x8a8a70 }); });
  k.thing('lid', { at: [0, 3, 0], move: [0, 1.9, 0], v: V }, t => t.box(0, 0, 0, 6.6, 0.1, 5.6, 'plasterWorn'));
  k.thing('poor', { at: [0, 0, 0], show: !rich }, t => { t.prop('table', 0, 0, 0, { y: 0, variant: 'poor' }); t.prop('bulb', 0, 0, 0, { y: 3 }); t.prop('stove', -2.6, -2.1, 0, { y: 0 }); t.prop('fridge', 2.6, -2.1, 0, { y: 0 }); for (const [x, z] of [[-0.4, -0.25], [0.4, -0.25], [-0.4, 0.25], [0.4, 0.25]]) t.prop('plate', x, z, 0, { y: 0.76 }); });
  k.thing('grand', { at: [0, 0, 0], show: rich, v: V, scale0: 0.05, scale: 1 }, t => {
    t.prop('tableLong', 0, 0, 0, { y: 0, variant: 'grand' }); t.prop('chandelier', 0, 0, 0, { y: 4.6, s: 1.4 }); t.prop('fireplace', 0, -5.6, 0, { y: 0, variant: 'grand' });
    t.prop('cabinet', -6.6, -2, E, { y: 0, variant: 'grand' }); t.prop('cabinet', 6.6, -2, W, { y: 0, variant: 'grand' }); t.prop('sideboard', 6.6, 2.5, W, { y: 0, variant: 'grand' }); t.prop('rug', 0, 0, 0, { y: 0, s: 2 });
    t.prop('piano', -4.8, 3.5, 0.8, { y: 0 }); for (const x of [-1, 0, 1]) { t.prop('plate', x, -0.3, 0, { y: 0.76 }); t.prop('plate', x, 0.3, 0, { y: 0.76 }); } t.prop('vase', 0, 0, 0, { y: 0.76 });
    t.picture('painting', -3.5, 2.6, -5.85, 1.6, 1.2); t.picture('portrait', 3.5, 2.6, -5.85, 1.1, 1.4, 0, { seed: 6 }); t.cyl(-1.3, 0.76, 0, 0.03, 0.3, 'brass'); t.cyl(1.3, 0.76, 0, 0.03, 0.3, 'brass');
  });
  k.block(0, 0, 0, 1.4, 0.8, 0.9);
  k.light(0, 2.4, 0, { intensity: 10, range: 8 }); k.thing('glow', { at: [0, 3.4, 0], lamp: true, v: V }, t => { t.light(0, 0, 0, { intensity: 40, range: 16, color: 0xffd8a0 }); });
  win(k, -7, 0.5, E, { w: 1.6, h: 2.6, sill: 1, curtains: 0x6a1a20 });
  const P = rich ? 1 : 0;
  k.mark('jeremy', rich ? -2.1 : -1.15, 0, E); k.mark('sylvia', rich ? 2.1 : 1.15, 0, W); k.mark('jane', -0.4 - P * 0.4, rich ? -1 : -0.85, S); k.mark('matthew', 0.4 + P * 0.4, rich ? 1 : 0.85, N);
  for (const [n, x, z, a] of [['c1', -1.15, 0, E], ['c2', 1.15, 0, W], ['c3', -0.4, -0.85, S], ['c4', 0.4, 0.85, N]]) k.thing(n, { at: [x, 0, z], yaw: a, v: V, move: [n === 'c1' ? -0.95 : n === 'c2' ? 0.95 : n === 'c3' ? -0.4 : 0.4, 0, n === 'c3' ? -0.15 : n === 'c4' ? 0.15 : 0] }, t => t.prop('chair', 0, 0, 0, { y: 0 }));
  k.mark('jeremy2', -2.1, 0, E); k.mark('sylvia2', 2.1, 0, W); k.mark('jane2', -0.8, -1, S); k.mark('matthew2', 0.8, 1, N);
  k.mark('doc', 0, 1.9, N); k.mark('doc2', -1.8, -1.6, 0.8); k.mark('spy', 0, 4.5, N); k.mark('start', 0, 4.5, N); k.mark('g1', 1.5, 2, N); k.mark('g2', -1.5, 2, N);
  k.shot('main', [2.6, 2.3, 2.3], [0, 0.9, 0], { fov: 60 }); k.shot('over', [0, 4.8, 0.01], [0, 0, 0], { fov: 75 }); k.shot('grand', [5.5, 3.5, 5], [0, 1, -1], { fov: 60, to: [4, 2.5, 4.5], dur: 6 });
});

add('goodwinSt', { look: 'midnight', interior: false, amb: 'frozen', name: 'Caldwell Street' }, (k, o) => {
  street(k, { len: 110, z0: -60, seed: 64, half: 5, walk: 3, low: 10, high: 22, styles: ['brownstone', 'victorian', 'tenement'], cars: 4, noCars: [[0, 30]],
    hero: { house: [1, 15, 18, { style: o.rich ? 'mansion' : 'tenement', style2: 'mansion', h: o.rich ? 17 : 8, d: 14, back: 3, morph: 0 }], neigh: [-1, 15, 16, { style: 'victorian', h: 14 }], shop: [-1, -25, 14, { style: 'brownstone', h: 12, sign: 'BARBER' }] } });
  k.box(-7.9, 0.8, -25, 0.1, 2.2, 6, 'glass', { glow: 0xffd8a0, k: 0.7, solid: false }); k.light(-6.5, 2.5, -25, { intensity: 25, range: 10 });
  k.cyl(-7.7, 1.2, -21.5, 0.12, 1, 'enamel', { glow: 0xff4040, k: 1.2 });
  k.box(10.9, 0, 15, 0.2, 2.6, 1.6, 'woodDark', { solid: false }); k.box(10, 0, 15, 2, 0.3, 3, 'stone');
  k.light(9.5, 3.2, 15, { intensity: 20, range: 10 });
  for (let z = -50; z < 45; z += 12) k.prop(z % 24 ? 'crate' : 'trash', z % 24 ? -7.3 : 7.3, z, z, { y: 0.14 });
  k.thing('pdoor', { at: [-7.9, 0.14, 28], yaw: E, show: false, lift: 1.2, size: 1 }, t => { t.box(0, 0, 0, 1.4, 2.5, 0.1, 'iron', { glow: 0x80b0ff, k: 1.5 }); t.light(0, 1.5, 1.5, { color: 0x80b0ff, intensity: 30, range: 12 }); });
  held(k, 'specs', 'card', 5, 0.05, 17, 0, { show: false });
  const y = 0.14;
  k.mark('start', 5.8, -55, S, y); k.mark('d0', -2, -42, S); k.mark('d1', -3, -25, S); k.mark('d2', 0, -8, S); k.mark('d3', 4, 8, S); k.mark('doorF', 9.5, 15, E, 0.3); k.mark('steps', 7, 15, W, y);
  k.mark('hide1', 6.5, -36, S, y); k.mark('watchH', 3, 4, 0.6); k.mark('shopF', -6.8, -25, W, y); k.mark('shopG', -6.5, -23, W, y); k.mark('carry', -3, -27, W);
  k.mark('meet', 5.5, 17, W - 0.6, y); k.mark('thrown', 1, 19.5, 2); k.mark('portal', -7, 28, E, y); k.mark('portal2', -6, 29, E, y); k.mark('away', 2, -50, N);
  k.shot('house', [-5, 3, 2], [14, 7, 15], { fov: 60, to: [-6, 5, 6], dur: 6 }); k.shot('main', [0, 4, -10], [8, 4, 15], { fov: 55 });
});

export default sets;
