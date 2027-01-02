// The last act.
import { def, N, S, E, W, win, fakeDoor, hang, wear, seats, seat, held, card, vehicleThing, street, ground } from './common.js';
import { at, swingBulb, stars, engine, nebula } from './pieces.js';
import { rng } from '../core/util.js';

const sets = {};
const add = (id, o, b) => { sets[id] = def(id, o, b); };

add('grill', { look: 'dim', amb: 'room', name: 'Interrogation room', surface: 'step' }, k => {
  k.room(-2.6, -2.6, 2.6, 2.6, { h: 3, wall: 'concrete', floor: 'concrete', color: 0x7a8078, trim: 'painted', trimH: 1.2 });
  k.prop('table', 0, 0, 0); seat(k, 'jSeat', 0, -0.95, S); seat(k, 'bSeat', 0, 0.95, N);
  k.draw(at(0, 3, 0, swingBulb(0.9))); k.light(0, 2.6, 0, { target: [0, 0.7, 0], intensity: 50, range: 6, angle: 0.7, shadow: true });
  k.box(2.48, 1, 0, 0.04, 1.2, 2.4, 'mirror', { solid: false });
  fakeDoor(k, -1.5, 2.6, N);
  card(k, 'snap', 'may', -0.3, 0.765, 0.05, 0.2, 0.25, 0.3);
  k.thing('book', { at: [0.25, 0.77, 0], lift: 0.05, size: 0.3, move: [0, 0.75, 0], turn: [0.3, 6.28, 0.2] }, t => { t.box(0, 0, 0, 0.24, 0.03, 0.3, 'leather', { color: 0x2a5a8a }); t.picture('guide', 0, 0.035, 0, 0.22, 0.28, 0, { rx: -N }); });
  for (let i = 0; i < 5; i++) k.thing('pg' + i, { at: [-0.5 + i * 0.25, 0.77, -0.2 + (i % 2) * 0.3], move: [(i - 2) * 0.3, 0.6 + (i % 3) * 0.3, (i % 2 ? 0.4 : -0.4)], turn: [2 + i, 3, 1] }, t => t.picture(i % 2 ? 'guide' : 'news', 0, 0.005 + i * 0.002, 0, 0.2, 0.26, i, { rx: -N, seed: i }));
  wear(k, -2, -2, 2, 2, 5);
  k.mark('start', 0, -0.95, S); k.mark('pace1', 1.6, 0.8, W); k.mark('pace2', -1.6, 0.6, E); k.mark('lean', 0.3, 0.75, N); k.mark('doorIn', -1.5, 2, N);
  k.shot('main', [2.2, 2.2, 2.2], [0, 1, -0.3], { fov: 55 }); k.shot('top', [0, 2.9, 0.01], [0, 0.7, 0], { fov: 60 }); k.shot('book', [1.3, 1.5, 0.9], [0.2, 1.4, 0], { fov: 45 });
});

add('visit', { look: 'office', amb: 'office', name: 'Visiting room', surface: 'stepTile' }, k => {
  k.room(-4, -3, 4, 3, { h: 3, wall: 'plasterWorn', floor: 'linoleum', color: 0x80908a });
  k.box(0, 0, 0, 8, 1, 0.7, 'woodDark'); k.box(0, 2.3, 0, 8, 0.7, 0.3, 'plasterWorn', { color: 0x80908a });
  for (let i = -2; i <= 2; i++) {
    k.box(i * 1.6 + 0.8, 1, 0, 0.06, 1.3, 1.2, 'woodDark', { solid: false });
    if (i === 0) k.thing('pane', { at: [0, 1, 0], lift: 0.65, size: 0.8 }, t => t.box(0, 0, 0, 1.54, 1.3, 0.03, 'glass'));
    else k.box(i * 1.6, 1, 0, 1.54, 1.3, 0.03, 'glass', { solid: false });
  }
  seat(k, 'jSeat', 0, -0.85, S, 'stool'); seat(k, 'eSeat', 0, 0.85, N, 'stool');
  k.lamp('ceilingLamp', 0, -1.6, { i: 8, glow: 0xd0e0d0 }); k.lamp('ceilingLamp', 0, 1.6, { i: 10, glow: 0xffe0c0 });
  fakeDoor(k, 2.5, -3, S, { id: 'doorCell' }); fakeDoor(k, -2.5, 3, N);
  k.mark('start', 0, -0.85, S); k.mark('guard', 2.4, -2.3, -0.5); k.mark('guard2', 0.9, -1.6, -0.6); k.mark('jStand', 0, -0.6, S); k.mark('eStand', 0, 0.6, N);
  k.shot('main', [1.6, 1.6, 0.9], [0, 1.3, 0], { fov: 50 }); k.shot('profile', [0.75, 1.45, 0.02], [0, 1.35, 0], { fov: 80 });
});

add('station', { look: 'office', amb: 'office', name: 'Police headquarters', surface: 'stepTile', reverb: 'hall' }, k => {
  // foyer south, corridor north to the cells, chief's office off the corridor
  k.room(-7, 0, 7, 10, { h: 5, wall: 'marble', floor: 'terrazzo', n: [[0, 3, 3.2]], trim: 'woodDark' });
  k.room(-1.5, -22, 1.5, 0, { h: 3.2, wall: 'plasterWorn', floor: 'linoleum', s: false, n: false, e: [[5, 1.2]], color: 0x7a8478, trim: 'painted' });
  k.room(1.5, -9, 7, -3, { h: 3.2, wall: 'paneling', floor: 'carpet', w: false });
  k.room(-4, -28, 4, -22, { h: 3.2, wall: 'concrete', floor: 'concrete', s: [[0, 3, 3]] });
  k.prop('reception', 0, 3.5, S, { s: 1.2 }); k.sign('POLICE', 0, 4, 0.12, S, { h: 0.7, fg: '#d8b060', bg: null, font: 'serif' });
  k.prop('doorDouble', 0, 9.85, N); for (const x of [-4.5, 4.5]) { k.prop('pillar', x, 5, 0, { s: 1.4 }); k.prop('bench', x * 1.4, 6, x > 0 ? W : E); win(k, x, 10, N, { w: 1.8, h: 3 }); }
  k.lamp('chandelier', 0, 6, { i: 40, range: 18 });
  for (let z = -3; z > -22; z -= 6) k.lamp('ceilingLamp', 0, z, { i: 9, range: 8, glow: 0xe0f0d8 });
  const d = k.prop('desk', 4.8, -6, W); k.on(d, 'lampDesk', 0.4, 0); k.on(d, 'phone', -0.5, 0); k.light(4.5, 2.5, -6, { intensity: 10, range: 7 });
  k.sign('CHIEF INSPECTOR', 1.38, 2.4, -6, W, { h: 0.18, fg: '#222', bg: '#cfc8b0' }); hang(k, 'portrait', 7, 1.9, -6, W, 0.8, 1, { seed: 7 });
  // cells
  for (let i = 0; i < 3; i++) { const x = -2.6 + i * 2.6; for (let j = 0; j < 12; j++) if (i !== 1 || j > 7 || j < 3) k.cyl(x - 1.2 + j * 0.22, 0, -25.5, 0.02, 3, 'iron', { seg: 6 }); k.box(x + 1.3, 0, -26.7, 0.1, 3.2, 2.6, 'concrete'); }
  k.block(-2.6, 0, -25.5, 2.6, 3, 0.2); k.block(2.6, 0, -25.5, 2.6, 3, 0.2);
  k.door('cell', 0, -25.5, S, { id: 'doorCell' }); k.light(0, 2.8, -24, { intensity: 10, range: 9 });
  fakeDoor(k, -4, -23.5, E); k.sign('EXIT', -3.88, 2.5, -23.5, E, { h: 0.25, fg: '#ff4030', bg: '#100', lit: 2 });
  k.mark('start', 0, -1.5, N); k.mark('doors', 0, 9, N); k.mark('in1', 0, 7, N); k.mark('in2', -1.3, 7.8, N); k.mark('in3', 1.3, 7.8, N); k.mark('in4', 0.6, 8.6, N);
  k.mark('sergeant', 0, 2.6, S); k.mark('copA', -3, 6, E); k.mark('copB', 3, 7.5, W); k.mark('copC', 2.5, 2, -0.5); k.mark('chief', 5.7, -6, W); k.mark('chiefF', 3.4, -6, E); k.mark('chiefF2', 3, -5, E);
  k.mark('corr1', 0, -6, N); k.mark('corr2', 0, -14, N); k.mark('corr3', 0, -20, N); k.mark('cellIn', 0, -26.8, S); k.mark('cellF', 0, -24.6, N); k.mark('exit', -3.3, -23.5, W); k.mark('foyerN', 0, 1.2, N);
  k.shot('main', [6, 4, 1], [-1, 1, 8], { fov: 60 }); k.shot('corr', [0.8, 1.7, -21], [0, 1.4, 0], { fov: 50 });
});

// ---------------------------------------------------------------- the missing bridge and the canal
add('canalEnd', { look: 'night', interior: false, amb: 'river', name: 'Where the bridge was' }, k => {
  street(k, { len: 70, z0: -60, seed: 404, ends: false, cars: 2, styles: ['warehouse', 'industrial', 'tenement'], low: 12, high: 30, back: false, stop: 12 });
  k.world.ground = null; k.world.city.ground = null;
  k.floor(-60, -100, 60, 14, 'asphalt', { th: 5 });
  for (let x = -9; x <= 9; x += 3) k.cyl(x, 0, 12.5, 0.15, 1, 'iron', { solid: true });
  k.box(0, 0.6, 12.5, 12, 0.25, 0.1, 'woodPainted', { color: 0xc03020 }); k.sign('ROAD CLOSED', 0, 1.4, 12.4, N, { h: 0.5, fg: '#111', bg: '#e0c040' });
  k.box(-5, -1, 17, 3, 1, 6, 'concrete', { rz: 0.05 }); k.box(6, -3, 44, 4, 3, 8, 'concrete', { solid: false });
  k.water('canal', 0, -3, 60, 400, 92);
  k.box(0, -5, 110, 400, 5, 10, 'stone', { solid: false });
  const r = rng(4); for (let i = 0; i < 16; i++) k.world.city.add({ x: -150 + i * 20, z: 125 + r() * 30, w: 18, d: 18, h: r.range(15, 60), yaw: N, style: r.pick(['industrial', 'warehouse', 'chimney', 'gothic']), solid: false, lit: 0.1 });
  vehicleThing(k, 'car', 'police', -2, 4, 0.2);
  k.floor(12, 14, 15, 22, 'wood', { y: -2.2, th: 0.2 }); vehicleThing(k, 'boat', 'boat', 16.5, 19, S, { y: -3.1, ghost: true, bob: 0.04 });
  k.emit('mist', 0, -2, 40, { size: 60 }); k.light(0, 6, 10, { intensity: 50, range: 25 });
  k.area(-10, -55, 10, 13.5); k.bounds = [-40, -5, -60, 40, 40, 60];
  k.mark('start', -0.5, 6, S); k.mark('b1', -3.5, 8, S); k.mark('s1', 1.5, 4, S); k.mark('brink', 0, 11.5, S); k.mark('brink2', -1.5, 11.3, S); k.mark('run1', 4, -15, N); k.mark('run2', 6, -32, N); k.mark('dock', 9.5, 12, E);
  k.shot('main', [8, 4, -6], [0, 0, 20], { fov: 55, to: [5, 3, 0], dur: 6 });
});

add('canal', { look: 'night', interior: false, amb: 'canal', name: 'The canal', reverb: 'tunnel' }, k => {
  k.world.ground = null;
  k.water('canal', 0, 0, -170, 120, 560);
  const r = rng(55), B = [];
  // a winding channel between embankments
  const C = [[0, 20], [0, -30], [8, -80], [8, -130], [-6, -180], [-6, -230], [4, -280], [4, -330], [4, -400]];
  k.path('route', C.slice(1).map(([x, z]) => [x, 0, z]));
  for (let i = 0; i < C.length - 1; i++) {
    const [x0, z0] = C[i], [x1, z1] = C[i + 1], L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0), nx = Math.cos(yaw), nz = -Math.sin(yaw);
    for (const s of [-1, 1]) {
      const cx = (x0 + x1) / 2 + nx * s * 11, cz = (z0 + z1) / 2 + nz * s * 11;
      k.box(cx, -2, cz, 4, 5, L + 6, 'stone', { yaw, cam: false });
      for (let j = 0; j < 2; j++) { const u = 0.25 + j * 0.5, far = i / C.length; B.push({ x: x0 + (x1 - x0) * u + nx * s * 24, z: z0 + (z1 - z0) * u + nz * s * 24, y: 3, w: 22, d: 20, h: r.range(14, 40) * (1 - far * 0.5), yaw: yaw + (s > 0 ? W : E), style: r.pick(['warehouse', 'industrial', 'tenement', 'gothic']), lit: 0.3 * (1 - far), solid: false, seed: r.int(1, 1e5) }); }
      k.street('lamp', cx - nx * s * 1.5, cz, 0, { y: 3, solid: false }); if (i < 6) k.light(cx - nx * s * 3, 6, cz, { intensity: 60, range: 26, color: i % 2 ? 0xffb070 : 0x90b0c0 });
    }
    if (i % 2 === 1) { k.box((x0 + x1) / 2, 6, (z0 + z1) / 2, 26, 1.5, 6, 'brickDark', { yaw, solid: false }); }
  }
  // obstacles risen from the water
  const G = (id, x, z) => { B.push({ id, x, z, y: -6, w: 20, d: 5, h: 14, style: 'industrial', fixed: true, lit: 0 }); };
  G('lock1', 8, -105); G('lock2', -6, -205);
  B.push({ id: 'lock3', x: 4, z: -305, y: -6, w: 20, d: 5, h: 0, style: 'gothic', fixed: true, lit: 0 });
  for (let i = 0; i < 4; i++) B.push({ id: 'far' + i, x: -60 + i * 40, z: -470 - (i % 2) * 20, y: 0, w: 24, d: 24, h: 50 + i * 10, style: ['deco', 'gothic', 'spire', 'hotel'][i], solid: false, fixed: true, lit: 0.4 });
  k.city({ seed: 55, ground: null, buildings: B, view: { streets: false, traffic: false } });
  vehicleThing(k, 'boat', 'boat', 0, 10, N, { y: -0.15, ghost: true, bob: 0.03 });
  k.thing('lantern', { at: [0, 0, 0] }, t => t.draw(c => { const l = c.R.light({ pos: [0, 1.5, 10], color: 0xffb060, intensity: 14, range: 12 }); const b = c.game.things.boat; return { update: () => l?.set({ pos: [b.pos[0], 1.6, b.pos[2]] }), dispose: () => l?.remove() }; }));
  for (let i = 0; i < 6; i++) k.emit('mist', C[i + 1][0], 0.5, C[i + 1][1], { size: 30 });
  k.box(4, -2, -415, 40, 5, 10, 'stone'); k.stairs(4, -1, -404, 4, 6, 4, N, 'stone');
  k.bounds = [-40, -5, -420, 40, 40, 30];
  k.mark('start', 0, 10, N);
  k.shot('bow', [1.8, 1.5, 4], [0, 0.8, 0], { rel: 'boat', fov: 45 }); k.shot('abeam', [4.5, 1.2, 0.5], [0, 0.8, 0], { rel: 'boat', fov: 45 }); k.shot('above', [6, 9, -8], [0, 0, 4], { rel: 'boat', fov: 55 });
});

// ---------------------------------------------------------------- the edge
add('outskirts', { look: 'night', interior: false, amb: 'alley', name: 'The last streets' }, k => {
  ground(k, 300, 'concrete');
  const r = rng(66);
  // unfinished blocks: blank faces, fewer with every step
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) { const z = 30 - i * 14, h = 24 - i * 1.8 + r() * 4; k.box(s * (12 + r() * 2), 0, z, 12, h, 12, i < 3 ? 'brickDark' : 'concrete', { color: i < 3 ? undefined : 0x55534e, yaw: (r() - 0.5) * 0.08 * i }); if (i < 4) for (let j = 0; j < 4; j++) if (j === i) k.box(s * 5.6, 4 + j * 4, z, 0.3, 1.6, 1.1, 'glass', { solid: false, glow: 0x806030, k: 0.5 }); }
  k.box(0, 0, -100, 16, 14, 10, 'concrete', { color: 0x4a4844 }); k.box(0, 0, -94.9, 1.6, 2.6, 0.2, 'woodDark', { solid: false });
  k.box(0, 2.9, -94.6, 0.3, 0.2, 0.3, 'glass', { glow: 0xffd090, k: 4, solid: false }); k.light(0, 3, -93, { intensity: 40, range: 20 });
  for (let z = 25; z > -80; z -= 26) { k.street('lamp', z % 4 ? 5 : -5, z); k.light(0, 5, z, { intensity: 35, range: 22, color: 0xc0b090, flicker: 0.2 }); }
  k.box(0, 0, -130, 600, 80, 10, 'concrete', { color: 0x2a2a28, solid: false });
  k.emit('mist', 0, 1, -40, { size: 50 });
  k.area(-5.5, -94.5, 5.5, 40);
  k.mark('start', 0, 30, N); k.mark('m1', 1, 0, N); k.mark('m2', -1, -45, N); k.mark('m3', 0, -80, N); k.mark('doorF', 0, -93.5, N); k.mark('c1', 1.5, 32, N); k.mark('c2', -1.5, 33, N);
  k.shot('main', [3, 1.5, -70], [0, 4, -95], { fov: 55, to: [1, 1.8, -82], dur: 6 });
});

add('edge', { look: 'dim', amb: 'room', name: 'The end of the world', surface: 'step', reverb: 'hall' }, (k, o) => {
  k.world.ground = null;
  // corridor then a bare hall whose north wall is painted with the sea
  k.floor(-1.5, 8, 1.5, 30, 'concrete'); k.wall(-1.5, 8, -1.5, 30, 'concrete', { h: 3 }); k.wall(1.5, 8, 1.5, 30, 'concrete', { h: 3 }); k.wall(-1.5, 30, 1.5, 30, 'concrete', { h: 3 }); k.box(0, 3, 19, 3, 0.2, 22, 'concrete');
  for (let z = 12; z < 30; z += 7) { k.prop('bulb', 0, z, 0, { y: 3 }); k.light(0, 2.3, z, { intensity: 6, range: 8 }); }
  k.room(-8, -8, 8, 8, { h: 7, wall: 'brickDark', floor: 'concrete', ceil: 'concrete', n: false, s: [[0, 3, 3]] });
  // north wall with a breach in the middle
  const bw = 4, bh = 3.6, by = 0.6;
  k.box(-6, 0, -8, 4, 7, 0.6, 'brick'); k.box(6, 0, -8, 4, 7, 0.6, 'brick'); k.box(-3, 0, -8, 2, 7, 0.6, 'brick'); k.box(3, 0, -8, 2, 7, 0.6, 'brick');
  k.box(0, by + bh, -8, bw, 7 - by - bh, 0.6, 'brick'); k.box(0, 0, -8, bw, by, 0.6, 'brick'); k.block(0, 0, -8, bw, 7, 0.6);
  k.thing('plug', { at: [0, by, -8], show: !o.open, lift: bh / 2, size: 2 }, t => { for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) t.box(-bw / 2 + (i + 0.5) * bw / 6, j * bh / 8, 0, bw / 6 - 0.02, bh / 8 - 0.02, 0.5, 'brick'); });
  // the painted sea, in pieces so that its middle can be torn away
  const MW = 12, MH = 5.6, my = 0.2, piece = (t, x0, y0, x1, y1) => t.picture('mural', (x0 + x1) / 2, (y0 + y1) / 2, 0, x1 - x0, y1 - y0, 0, { px: 1024, lit: 0.35, seed: 7, crop: [(x0 + MW / 2) / MW, (y0 - my) / MH, (x1 - x0) / MW, (y1 - y0) / MH] });
  k.thing('mural', { at: [0, 0, -7.68], show: !o.dawn, lift: 2.6, size: 4 }, t => { piece(t, -6, my, -2, my + MH); piece(t, 2, my, 6, my + MH); piece(t, -2, by + bh, 2, my + MH); piece(t, -2, my, 2, by); });
  k.thing('patch', { at: [0, 0, -7.68], show: !o.open && !o.dawn, lift: 2.4, size: 2 }, t => piece(t, -2, by, 2, by + bh));
  k.box(6.5, 4.5, -7.6, 0.6, 0.8, 0.3, 'woodDark', { solid: false });
  if (o.dawn) {
    k.thing('doorway', { at: [0, 0, -7.6], lift: 1.5, size: 2 }, t => { t.box(0, 0, 0.05, 4.2, 4.4, 0.7, 'plaster', { color: 0x8a8478 }); });
    k.thing('sunlight', { at: [0, 0, -7.2], show: false, lift: 1.5, size: 2, v: 0, lamp: true }, t => { t.box(0, 0, 0, 2.4, 3.2, 0.05, 'plaster', { glow: 0xfff0d0, k: 6 }); t.light(0, 2, 1.5, { target: [0, 0, 10], color: 0xffe0b0, intensity: 600, range: 30, angle: 0.7, shadow: true }); t.light(0, 3, 6, { color: 0xffd8a0, intensity: 60, range: 20 }); });
    k.thing('sundoor', { at: [0, 0, -7.1], swing: -1.8, hinge: 1.2, lift: 1.5, size: 1.5 }, t => t.box(0, 0, 0.05, 2.4, 3.2, 0.1, 'woodPainted', { color: 0x3a6a8a }));
  } else {
    k.draw(at(0, 0, -8, stars(400, 4000))); k.draw(at(30, 20, -300, nebula(160)));
    k.thing('voidlight', { at: [0, 2.4, -9], show: !!o.open }, t => { t.light(0, 0, 0, { target: [0, -1, 10], color: 0xa8c8ff, intensity: 250, range: 25, angle: 0.8 }); });
    // ragged lip
    k.thing('lip', { at: [0, 0, -7.9], show: !!o.open }, t => { for (let i = 0; i < 22; i++) { const a = i / 22 * 6.283, c = Math.cos(a), s = Math.sin(a), m = Math.max(Math.abs(c), Math.abs(s)); t.box(c / m * 2 - c * 0.15 * (i % 3), by + bh / 2 + s / m * 1.8 - s * 0.12 * (i % 2) - 0.15, 0, 0.6, 0.3 + (i % 3) * 0.1, 0.75, 'brick', { rz: a * 3 }); } });
  }
  held(k, 'bar1', 'crowbar', 3, 0.05, -5, 0.6, { s: 1.5, show: !o.dawn }); held(k, 'bar2', 'pipe', -3.5, 0.05, -4, 2, { s: 1.5, show: !o.dawn });
  for (const [x, z] of [[-6.5, 4], [6.5, -2], [-6, -3], [5.5, 5.5]]) k.prop('crate', x, z, x);
  k.prop('barrel', 7, 2); k.prop('barrel', -7, 0);
  k.light(0, 6, -3, { target: [0, 2.5, -8], intensity: 120, range: 16, angle: 0.9, color: 0xfff0d8 }); k.light(-5, 5, 4, { intensity: 15, range: 12 }); k.light(5, 5, 4, { intensity: 15, range: 12 });
  wear(k, -7, -7, 7, 7, 10, ['crack', 'stain', 'grime']);
  k.mark('start', 0, 27, N); k.mark('c1', 0.6, 28.5, N); k.mark('c2', -0.6, 29, N); k.mark('mouth', 0, 7, N); k.mark('mid', 0, 0, N); k.mark('wallF', 0, -6.3, N); k.mark('wallF2', 1.4, -6.3, N); k.mark('back', -2, -2, N);
  k.mark('breach', 0, -7.2, N); k.mark('f1', 0, 6.5, N); k.mark('f2', -2, 5.5, N); k.mark('f3', 2.2, 5.5, N); k.mark('f4', 1, 7, N); k.mark('hostage', 0.3, 3, N); k.mark('holder', 0.3, 3.6, N); k.mark('plead', 0, -1.5, S);
  k.mark('shadow', 5, 3, W - 0.5); k.mark('b5', 3, -3, 2.5); k.mark('doc', -5, 3, 2.4);
  k.shot('main', [5, 3, 6], [0, 2.5, -8], { fov: 60 }); k.shot('reveal', [0, 1.7, 6], [0, 2.8, -8], { to: [0, 1.8, 0], dur: 5, fov: 60 }); k.shot('hole', [1.5, 2, -2], [0, 2.4, -12], { to: [0.5, 2.2, -5], dur: 5, fov: 55 });
});

// ---------------------------------------------------------------- lessons remembered
add('school', { look: 'memory', amb: 'memory', name: 'A classroom remembered', music: 'memory' }, k => {
  k.room(-5, -5, 5, 5, { h: 3.6, wall: 'plaster', floor: 'floorboards', color: 0xd8c8a0, trim: 'wood' });
  hang(k, 'chalk', 0, 1.8, -5, S, 4.5, 1.6, { frame: 'wood' });
  for (let i = 0; i < 3; i++) win(k, -5, -3 + i * 3, E, { view: 'beach', w: 1.8, h: 2, lit: 1.2, light: 0xffe0a0, cast: i === 1 ? 80 : false });
  k.prop('desk', 2.5, -3.6, S);
  let n = 0; for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) { const x = -2.6 + c * 2.6, z = 0.5 + r * 2.2; k.thing('desk' + n, { at: [x, 0, z], lift: 0.6, size: 0.6, move: [0, 1.2 + (n % 3) * 0.3, 0], turn: [0.2 * (n % 2 ? 1 : -1), 1.5, 0.15], solid: [0.9, 0.75, 0.6], solidWhen: 'off' }, t => { t.box(0, 0.7, 0, 0.9, 0.05, 0.6, 'wood'); for (const [a, b] of [[-0.4, -0.25], [0.4, -0.25], [-0.4, 0.25], [0.4, 0.25]]) t.box(a, 0, b, 0.04, 0.7, 0.04, 'iron'); t.prop('books', 0.1, 0, 0.3, { y: 0.75, s: 0.7 }); }); n++; }
  k.light(0, 3.2, 0, { intensity: 25, range: 14, color: 0xfff0d8 });
  k.thing('engineM', { at: [-2.5, 0, -3.2], lift: 1.2, size: 0.8, show: false, scale0: 0.01, scale: 1 }, t => { t.draw(at(0, 0.5, 0, engine(8, 40), 0, 0.06)); t.light(0, 1.5, 0.8, { color: 0x70a0ff, intensity: 15, range: 6 }); });
  k.mark('start', 0, 4.2, N); k.mark('teacher', -0.5, -3.8, S); k.mark('front', 0, -1.6, S);
  k.shot('main', [4, 2.8, 4.5], [-1, 1, -3], { fov: 60 });
});

add('supper', { look: 'warm', amb: 'club', name: 'A dinner remembered', music: 'romance' }, k => {
  k.room(-6, -6, 6, 6, { h: 4, wall: 'damask', floor: 'carpet', color: 0x8a4a40, trim: 'woodDark' });
  [[-3.5, -3], [3.5, -3], [-3.5, 2], [3.5, 2.5], [0, -0.5]].forEach(([x, z], i) => { const t = k.prop('tableRound', x, z, 0, { variant: 'grand', color: 0xeeeeee }); k.on(t, 'plate', 0.2, 0); k.on(t, 'plate', -0.2, 0); k.cyl(x, 0.76, z, 0.02, 0.2, 'porcelain', { glow: 0xffc070, k: 2 }); k.light(x, 1.4, z, { intensity: 5, range: 5, color: 0xffa860 }); seats(k, 'd' + i + '_', x, z, 2, 0.8, { a0: E }); });
  k.lamp('chandelier', 0, 0, { i: 25, range: 14 }); k.prop('piano', -4.5, -4.8, 0.7); fakeDoor(k, 0, 6, N, { id: 'doorDouble' });
  for (let i = 0; i < 4; i++) win(k, 6, -4 + i * 2.7, W, { curtains: 0x701020, w: 1.2, h: 2.4 });
  for (let i = 0; i < 6; i++) k.thing('cupF' + i, { at: [Math.sin(i) * 0.3, 0.8, -0.5 + Math.cos(i) * 0.3], move: [Math.sin(i) * 1.5, 1 + (i % 3) * 0.4, Math.cos(i) * 1.5], turn: [1, 5, 0.5] }, t => t.prop(i % 2 ? 'cup' : 'plate', 0, 0, 0, { y: 0 }));
  k.mark('start', 1.5, 1.5, N); k.mark('waiter', 1.2, -1.6, -0.6); k.mark('doorIn', 0, 5.2, N); k.mark('arrive', 0.6, 1.2, N + 0.5);
  k.shot('main', [5, 2.6, 5], [0, 1, -1], { fov: 55 });
});

// ---------------------------------------------------------------- above the city
add('sky', { look: 'midnight', interior: false, amb: 'rooftop', name: 'Above the city', music: 'battle' }, (k, o) => {
  const B = []; const r = rng(1999);
  for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; B.push({ id: 'p' + i, x: Math.sin(a) * 55, z: Math.cos(a) * 55, w: 16, d: 16, h: 40 + (i % 3) * 15, yaw: a, style: ['deco', 'gothic', 'spire', 'office'][i % 4], seed: 300 + i, max: 160, damage: o.calm ? 0.6 : 0.2 }); }
  B.push({ id: 'wtb', x: 0, z: -75, w: 20, d: 20, h: 50, style: 'warehouse', fixed: true, walk: true });
  k.city({ seed: 1999, buildings: B, frozen: !o.calm, grid: { cols: 7, rows: 7, block: 36, street: 14, low: 15, high: 70, clear: [[-70, -90, 70, 70]], peak: 0.2 }, view: { traffic: false } });
  k.thing('tower', { on: 'wtb', at: [0, 0, 0], lift: 5, size: 4 }, t => t.street('waterTower', 0, 0, 0, { y: 0, solid: false, s: 1.8 }));
  k.thing('core', { at: [0, -10, 0], v: o.calm ? 0.2 : 1.5, lift: 20, size: 10 }, t => t.draw(engine(9, 40)));
  held(k, 'blade', 'knife', 0, 71, -46, 0, { s: 6, show: false });
  k.cyl(0, 0, 0, 16, 0.5, 'alienStone'); k.light(0, 30, 0, { color: 0x70a0ff, intensity: 3000, range: 160 });
  k.light(40, 110, 40, { color: 0xffc890, intensity: 2500, range: 200 }); k.light(-40, 90, -30, { color: 0x90a8ff, intensity: 2000, range: 200 });
  for (let i = 0; i < 10; i++) { const a = i * 0.63; k.box(Math.sin(a) * 22, 0, Math.cos(a) * 22, r.range(2, 6), r.range(1, 3), r.range(2, 5), 'concrete', { yaw: a, rx: r() * 0.4 }); }
  if (o.calm) { k.emit('smoke', 10, 0, 10, { size: 10 }); k.emit('smoke', -15, 0, -5, { size: 8 }); k.emit('embersRise', 0, 2, 0, { size: 14 }); }
  k.area(-150, -150, 150, 150); k.bounds = [-150, 0, -150, 150, 200, 150];
  k.mark('start', 0, 30, N, 80); k.mark('foe', 0, -10, S, 82); k.mark('a1', 30, -20, 0, 95); k.mark('a2', -30, -25, 0, 75); k.mark('a3', 0, -40, 0, 100); k.mark('duelJ', 0, -30, N, 70); k.mark('duelB', 0, -48, S, 70);
  k.mark('g1', 6, 26, N, 0); k.mark('g2', 8, 24, W - 0.6, 0); k.mark('gStart', 0, 34, N, 0);
  k.shot('main', [60, 110, 80], [0, 70, 0], { to: [40, 100, 70], dur: 8, fov: 60 }); k.shot('burst', [30, 8, 50], [0, 40, 0], { to: [25, 30, 60], at2: [0, 80, 0], dur: 5, fov: 65 });
  k.shot('over', [80, 160, 120], [0, 20, 0], { to: [-60, 150, 130], dur: 14, fov: 55 });
});

add('fremont', { look: 'night', interior: false, amb: 'street', name: 'The Fremont' }, k => {
  street(k, { len: 100, z0: -50, seed: 707, hero: { cinema: [-1, 0, 24, { style: 'theatre', h: 20 }] }, cars: 2, noCars: [[-20, 25]] });
  k.box(-8.5, 3.6, 0, 4, 1.6, 12, 'enamel', { color: 0x2a1a14, solid: false });
  k.sign('NOW SHOWING  THE LONG NIGHT\nCOMING SOON  BOOK OF DREAMS', -6.48, 4.4, 0, E, { h: 1.3, w: 11, fg: '#111', bg: '#f4e8c8', lit: 0.9 });
  k.sign('F\nR\nE\nM\nO\nN\nT', -9.5, 10, 7, S, { h: 8, w: 1.6, fg: '#ffcc66', bg: '#1a0c08', neon: true, double: true, aspect: 0.2, px: 900 });
  for (let i = 0; i < 24; i++) k.ball(-6.6 - (i % 2) * 1.5, 3.55, -5.7 + Math.floor(i / 2), 0.07, 'glass', { glow: 0xffd890, k: 5 });
  k.light(-8, 3.2, 0, { intensity: 70, range: 16, color: 0xffd8a0 });
  k.box(-10, 0.14, 0, 1.2, 2.6, 1.6, 'brass'); k.box(-9.38, 1.1, 0, 0.05, 1.1, 1.3, 'glass', { glow: 0xffe0b0, k: 0.8, solid: false });
  for (const z of [-4, 4]) k.picture('painting', -10.4, 1.8, z, 1.2, 1.8, E, { lit: 0.5, seed: z + 9 });
  k.thing('bus', { at: [-5, 0, -45], lift: 1.8, size: 5 }, t => { t.car('bus', 0, 0, 0, { y: 0 }); t.sign('SHELL BEACH', 0, 2.75, 5.08, 0, { h: 0.4, w: 2, fg: '#fff0c0', bg: '#000', lit: 2 }); });
  k.prop('bench', -9.6, 9, E, { y: 0.14 });
  k.cyl(-7.4, 0.14, 12, 0.04, 2.6, 'iron'); k.sign('BUS  ·  SHELL BEACH', -7.4, 2.7, 12, E, { h: 0.35, fg: '#fff', bg: '#1d4a7a', double: true });
  k.crowd(8, -10, -40, 10, 40, { paths: [[[8.7, 0.14, -45], [8.7, 0.14, 45]]] });
  const y = 0.14; k.mark('start', -8.8, 1.5, E, y); k.mark('stop', -8, 12, E, y); k.mark('board', -7.3, 15, E, y);
  k.shot('main', [4, 2, 16], [-9, 5, 0], { to: [2, 2.5, 10], dur: 6, fov: 55 });
});

// ---------------------------------------------------------------- title backdrop
add('title', { look: 'midnight', interior: false, amb: 'silence', name: '' }, k => {
  k.city({ seed: 1998, frozen: true, grid: { cols: 7, rows: 7, block: 40, street: 14, low: 20, high: 110, peak: 1 }, view: { traffic: false } });
  k.bounds = [-200, 0, -200, 200, 200, 200];
  k.shot('main', [230, 90, 200], [-20, 40, 0], { to: [150, 70, 260], dur: 60, fov: 50, linear: true });
});

export default sets;
