// Earth, as Grace remembers it.
import * as THREE from 'three';
import { room, spot, prop, screen, display, pipes, cable, table, shelves, pendant, picture, beams, shaft, nannybot, land, spread, crag, sea, tiled, halo } from '../scenery.js';
import { rng, TAU } from '../../util.js';

const PI = Math.PI;
const pair = (k, gap = 0.9, z = 0.3) => { spot(k, 'left', -gap, z, 0.9); spot(k, 'right', gap, z, -0.9); spot(k, 'mid', 0, z - 0.5, 0); };
const trio = (k, z = 0.3) => { spot(k, 'left', -1.3, z, 0.8); spot(k, 'mid', 0, z - 0.5, 0); spot(k, 'right', 1.3, z, -0.8); };
const std = (k, o = {}) => { k.wide = { y: 1.5, z: -0.8, size: 2.2, half: 3.8, pitch: 0.14, ...o }; k.swing ??= 0.8; };
const door = (x, side = 'n') => ({ x, w: 1.0, h: 2.15, y: 0.001, door: true, side });
const seatAt = (k, name, x, z, ry, o = {}) => { if (o.chair !== false) k.put(o.chair || 'ochair', x, 0, z, ry); spot(k, name, x, z, ry, { pose: 'sit', clip: 'table', lock: true, ...o }); };
function beamDown(k, x, y, z, w, h, col, a = 0.08) { const s = shaft(w, h, col, a); s.position.set(x, y, z); k.root.add(s); return s; }

function diner(k) {
  room(k, 9, 5, { h: 3.2, floor: 'checker', wall: 'plaster:#e8dcc8', wains: 'whitetile:#c8e0d8', wainsH: 1.0, trim: '#b8bcc0:steel', view: 'city', viewK: 1.3, win: [{ x: -2.6, w: 2.4, h: 1.5 }, { x: 0.2, w: 2.4, h: 1.5 }] });
  for (const x of [-2.6, 0.2]) { k.put('dtable', x, 0, -1.75, PI / 2); k.put('booth', x - 0.85, 0, -1.75, PI / 2); k.put('booth', x + 0.85, 0, -1.75, -PI / 2); pendant(k, x, 2.2, -1.75, 3.2, '#ffd8a0', 4); }
  spot(k, 'booth', -0.6, -1.6, PI / 2 - 0.25, { pose: 'sit', clip: 'table', lock: true, y: 0.03 });
  // counter
  k.box('#8a2a24:gloss', 3.3, 0, -1.2, 2.2, 1.0, 0.6); k.box('marble', 3.3, 1.0, -1.2, 2.3, 0.06, 0.75);
  for (let i = 0; i < 3; i++) k.put('barstool', 2.6 + i * 0.7, 0, -0.5, i);
  k.pic('menu', 3.2, 1.9, -2.48, 1.8, 0.68); k.put('mug', 3.0, 1.06, -1.1); k.put('wclock', -1.2, 2.3, -2.47);
  k.box('whitetile', 3.3, 1.0, -2.47, 2.4, 0.8, 0.04);
  beams(k, '#ffe8c0', 0.07, 6, 0.9);
  k.stage = [-0.4, -1.2]; k.yaw = 0.35; std(k, { x: 0, z: -1.5 }); k.shotK = 1.15;
}

function bar(k) {
  room(k, 9, 5, { h: 3.3, floor: 'walnut', wall: 'brick', wains: 'panel', wainsH: 1.1, trim: '#2a1a10:wood', ceil: '#2a201a' });
  k.box('panel', 0.5, 0, -1.3, 5, 1.05, 0.6); k.box('walnut', 0.5, 1.05, -1.25, 5.2, 0.07, 0.8); k.beam('#b08a40:gold', [-2, 0.2, -0.9], [3, 0.2, -0.9], 0.025);
  for (let j = 0; j < 3; j++) { k.box('walnut', 0.5, 1.3 + j * 0.45, -2.35, 4.6, 0.04, 0.28); for (let i = 0; i < 4; i++) k.put('bottles', -1.2 + i * 1.15, 1.34 + j * 0.45, -2.35, 0, 1.05); }
  k.box('glow:#ff9a40:1.2', 0.5, 1.25, -2.47, 4.6, 0.03, 0.02);
  k.pic('neon:#ffffff:2.2', -3.2, 1.9, -2.47, 1.8, 0.56); k.put('darts', 3.8, 1.5, -2.46);
  for (let i = 0; i < 4; i++) k.put('barstool', -1.4 + i * 1.25, 0, -0.6, i);
  // their table
  k.cyl('walnut', 0, 0.74, 0.7, 0.5, 0.05, { seg: 24 }); k.cyl('#2a2a2a:steel', 0, 0, 0.7, 0.05, 0.74); k.cyl('#2a2a2a:steel', 0, 0, 0.7, 0.3, 0.04);
  k.put('tumbler', -0.2, 0.79, 0.75); k.put('tumbler', 0.22, 0.79, 0.65); k.cyl('glow:#ffa040:2', 0, 0.79, 0.6, 0.03, 0.06);
  seatAt(k, 'left', -0.85, 0.7, PI / 2 - 0.35, { chair: 'chair' }); seatAt(k, 'right', 0.85, 0.7, -PI / 2 + 0.35, { chair: 'chair' });
  pendant(k, 0, 2.1, 0.7, 3.3, '#ffb060', 6); pendant(k, -1, 2.4, -1.2, 3.3, '#ffb060', 4); pendant(k, 2, 2.4, -1.2, 3.3, '#ffb060', 4);
  k.lamp(-3.2, 2.1, -2, '#ff4030', 3, 5); beamDown(k, 0, 2.1, 0.7, 0.8, 1.4, '#ffb060', 0.08);
  k.stage = [0, 0.5]; std(k, { z: 0 });
}

function home(k) {
  room(k, 7, 5, { h: 2.9, floor: 'laminate', wall: 'plaster:#b8c0b0', view: 'nightcity', viewK: 1.2, win: [{ x: -0.2, w: 1.8, h: 1.4 }], drape: '#6a4a40:cloth' });
  k.mat('rug4', 0, -0.4, 2.8, 2.2);
  k.put('sofa', -1.5, 0, -0.6, 1.15, 1.15); spot(k, 'couch', -1.42, -0.55, 1.15, { pose: 'sit', lock: true, y: -0.06 });
  k.put('mtable', -0.2, 0, -0.3, 0.2); k.box('#202020:smooth', -0.2, 0.39, -0.3, 0.22, 0.04, 0.16); k.box('#c06030', -0.2, 0.43, -0.3, 0.18, 0.01, 0.12);
  k.put('tv', 1.3, 0, -1.1, -0.8, 1.1);
  const mk = n => { const d = display(n, 1.36, 0.78, 1.1); d.position.set(1.3 + Math.sin(-0.8) * 0.045, 1.078, -1.1 + Math.cos(-0.8) * 0.045); d.rotation.y = -0.8; k.root.add(d); return d; };
  const a = mk('nav'), b = mk('cells'); prop(k, 'tv', b, on => { a.visible = !on; });
  shelves(k, -2.4, -2.3, 1.4, 2.0); shelves(k, 2.3, -2.3, 1.2, 1.6, 0, { key: 'oak' }); k.put('plant', 2.3, 1.63, -2.3, 0, 1.5);
  k.put('lamp', -2.6, 0, -1.4, 0, 1.2); k.lamp(-2.5, 1.6, -1.3, '#ffc080', 5, 6); k.lamp(1.1, 1.2, -0.5, '#80a0ff', 4, 5);
  picture(k, 'poster', -3.47, 1.2, 0.5, 0.7, 1.0, PI / 2);
  k.over = { sunI: 1.0, sunC: '#c0c8ff', envI: 0.5 }; std(k, { z: -0.6, half: 3.2 });
}

function classroom(k) {
  room(k, 10, 7, { h: 3.4, floor: 'lino', wall: 'plaster:#d8dcc8', wains: '#7a9a8a:matte', wainsH: 1.0, view: 'city', win: [{ x: -1.5, side: 'w', w: 2.2, h: 1.7 }, { x: 1.5, side: 'w', w: 2.2, h: 1.7 }, door(3.8)] });
  picture(k, 'board', -1.6, 0.95, -3.46, 3.4, 1.42, 0, '#a0a4a8:steel');
  k.pic('periodic', 1.6, 1.5, -3.48, 1.7, 1.0); k.pic('poster', 1.2, 0.6, -3.48, 0.55, 0.78); k.put('wclock', -1.6, 2.65, -3.47);
  table(k, -2.6, -2.3, 1.8, 0.8, { h: 0.85, top: '#30343a:smooth', solid: 'oak' }); k.put('chem', -2.7, 0.85, -2.3, 0, 0.8); k.put('scope', -2.0, 0.85, -2.25, 0.4);
  k.box('oak', -4.2, 0, -3.0, 0.6, 0.8, 0.5); k.put('jacob', -4.2, 0.8, -3.0, 0.5, 1.2);
  k.fx = fx => { let t = 0; fx.emit(dt => { t += dt; if (Math.random() < 0.3) { const u = (t * 0.7) % 1, y = 0.8 + (0.4 + u * 0.75) * 1.2, w = (0.04 + u * 0.13) * 1.2; fx.bolt(new THREE.Vector3(-4.2 - w, y, -3.0 + w * 0.5), new THREE.Vector3(-4.2 + w, y, -3.0 - w * 0.5), [1.5, 1.2, 4], { life: 0.08, w: 0.012, j: 0.03, n: 5 }); } }); };
  k.box('oak', 2.2, 1.1, -3.35, 1.2, 0.04, 0.25); k.put('jars', 2.2, 1.14, -3.35, 0, 1.3);
  const orr = k.put('orrery', 0.6, 2.5, -0.8, 0, 0.8); k.tick(dt => { orr.rotation.y += dt * 0.05; });
  const desks = [[0.2, 0.6], [1.5, -0.2], [2.6, 0.9], [1.3, 1.8], [3.0, -0.8], [2.2, -1.6]];
  desks.forEach(([x, z], i) => { k.put('sdesk', x, 0, z, -1.9); if (i < 3) spot(k, 'd' + (i + 1), x + 0.5, z + 0.15, -1.2); else k.put('schair', x + 0.5, 0, z + 0.15, -1.9); });
  spot(k, 'front', -1.3, -0.6, 1.0); spot(k, 'door', 0.6, -1.9, -0.9); k.wing = [3.8, -3.3];
  beams(k, '#fff0d8', 0.06, 8, 1.0);
  k.stage = [0.5, 0]; std(k, { x: 0.5 });
}

function cleanroom(k) {
  room(k, 8, 6, { h: 3.2, floor: '#c8ccd0:gloss', wall: '#dfe2e4:plastic', trim: '#a0a6ac:steel', lights: [[-2, -1], [0, -1], [-1, 1]], win: [{ x: 2.0, w: 2.6, h: 1.6, y: 0.8, view: false, bars: 0 }] });
  // observation room behind the glass
  k.box('#3a4048:hull', 2.0, -0.4, -4.5, 4, 0.4, 3); k.box('#4a5058:hull', 2.0, 0, -6, 4, 3.2, 0.2); for (const s of [0, 4]) k.box('#4a5058:hull', s, 0, -4.5, 0.2, 3.2, 3);
  k.floor('#30343a', 2, -4.5, 4, 3, 3.2, { rx: PI, cast: false }); k.lamp(2, 2.6, -4.2, '#c0d8ff', 6, 6);
  spot(k, 'glass', 1.7, -3.8, -0.3, { lock: true });
  k.extras = [['steve', 2.8, -4.6, -0.3, 'idle2'], ['guard', 0.9, -5.0, 0.2, 'idle']];
  table(k, -1.6, -1.2, 2.2, 0.9, { h: 0.92, top: '#c0c4c8:steel' });
  k.cyl('#b0b4b8:steel', -1.6, 0.92, -1.2, 0.25, 0.3, { seg: 20 }); for (let i = 0; i < 14; i++) { const a = i / 14 * TAU; k.bit('#c08020:steel', -1.6 + Math.cos(a) * 0.26, 1.15, -1.2 + Math.sin(a) * 0.26, 0.03, 0.08, 0.03); }
  k.put('scope', -2.3, 0.92, -1.2, 0.6); k.put('instr', -0.9, 0.92, -1.3, -0.3);
  k.put('chamber', -3.2, 0, -2.3, 0.5); k.put('sem', -1.8, 0, -2.5); for (let i = 0; i < 3; i++) k.cyl('#3a6a8a:smooth', -0.6 + i * 0.35, 0, -2.7, 0.13, 1.5);
  k.mat('hazard', 0, 0.8, 6, 0.2); k.pic('vent', -3.98, 2.2, -0.5, 0.8, 0.6, { ry: PI / 2 });
  spot(k, 'bench', -0.2, -1.3, 1.3); k.stage = [0.8, -2.4]; std(k, { x: 0.6, z: -2.2 }); k.noClose = true; k.swing = 0.3; k.yaw = -0.5;
}

function earthlab(k, o) {
  if (o.closet) {
    room(k, 3.6, 3, { h: 2.6, floor: 'plywood:#806850', wall: 'plywood:#907860', trim: false, ceil: 'plywood:#605040' });
    table(k, 0.6, -0.9, 1.6, 0.7, { h: 0.9, top: 'plywood' });
    k.put('scope', 0.3, 0.9, -0.9, 0.5); k.put('meter', 1.0, 0.9, -1.0, -0.4); k.put('board', 0.7, 0.9, -0.75);
    k.ball('glow:#ff3010:3', 1.2, 1.05, -0.8, 0.04); k.box('#202020', 1.2, 0.9, -0.8, 0.1, 0.12, 0.1);
    cable(k, [[1.2, 0.92, -0.8], [1.5, 0.5, -1.2], [1.7, 0.05, -0.5]]);
    for (let i = 0; i < 5; i++) k.box('#18181a', -1.7 + i * 0.02, 0.2 + i * 0.45, -1.49, 0.5, 0.06, 0.01);
    k.lamp(1.1, 1.3, -0.6, '#ff4020', 3, 5); k.lamp(-0.8, 2.2, 0.5, '#6080c0', 2, 5);
    spot(k, 'closet', -0.5, -0.1, 0.9); k.wide = { y: 1.3, z: -0.5, size: 1.6, half: 2.2 }; k.swing = 0.5; k.theme = 'none'; return;
  }
  room(k, 10, 6, { h: 3.4, floor: 'lino:#c8d0d0', wall: 'plaster:#e0e4e4', wains: 'whitetile', wainsH: 1.2, trim: '#8890a0:smooth', lights: [[-2.5, -1.5], [0, -1.5], [2.5, -1.5], [0, 1]], win: [door(3.9)] });
  k.put('fumehood', -3.6, 0, -2.55); k.put('fumehood', -2.0, 0, -2.55);
  table(k, 0.8, -2.5, 3.6, 0.8, { h: 0.92, top: '#2a2e32:gloss', solid: '#d0d4d8:plastic' });
  k.put('chem', 0, 0.92, -2.5); k.put('scope', 1.2, 0.92, -2.5, -0.3); k.put('autoclave', 2.1, 0.92, -2.55, 0, 0.8); k.put('burner', 0.8, 0.92, -2.3);
  k.box('#d0d4d8:plastic', 0.8, 1.6, -2.85, 3.6, 0.7, 0.3); k.pic('periodic', 0.8, 2.45, -2.98, 1.3, 0.76);
  table(k, 0, -0.9, 2.4, 0.9, { h: 0.92, top: '#2a2e32:gloss', solid: '#c0c6cc:plastic' });
  k.put('laptop', -0.6, 0.92, -0.9, 0.4); k.put('instr', 0.5, 0.92, -1.0, -0.2); k.put('clip', 0, 0.92, -0.7, 0.3);
  k.put('cart', -3.5, 0, -0.5, 0.6); k.put('exting', 4.7, 0, -2.6); k.put('stool2', 1.6, 0, -1.0);
  pair(k, 1.0, 0.3); spot(k, 'door', 3.6, -1.8, -0.8); std(k);
}

function carrier(k, ice) {
  k.box(ice ? 'asphalt:#8090a0' : 'asphalt:#8a8e92', 0, -1, -40, 70, 1, 120, { ao: false });
  tiled(k, 'runway', -8, -40, 8, 110, 16, 0.01, ice ? '#a0a8b8' : '#ffffff');
  for (let i = 0; i < 12; i++) k.floor('#c8a030', 4, 10 - i * 8, 0.25, 4, 0.012);
  sea(k, -18, ice ? '#0c1c2c' : '#16405a', 900);
  // the island
  k.box('paintmetal:#8a9098', 22, 0, -30, 10, 14, 30); k.box('paintmetal:#8a9098', 22, 14, -28, 8, 6, 18); k.box('#101820:gloss', 17.9, 17, -28, 0.2, 1.5, 16);
  k.box('paintmetal:#7a8088', 22, 20, -30, 2, 12, 2); k.box('#60666c:steel', 22, 28, -30, 10, 0.6, 1); k.box('#60666c:steel', 22, 24, -30, 6, 3, 0.4, { ry: 0.5 }); k.ball('#c8c8c8:smooth', 22, 22, -22, 2);
  for (let i = 0; i < 6; i++) k.box('paintmetal:#70767c', 16.8, 2 + (i % 2) * 5, -42 + i * 4.5, 0.6, 3, 2.5);
  k.box('#c8c8c8', 16.95, 9, -30, 0.1, 4, 0.8); k.box('#c8c8c8', 16.95, 9, -27, 0.1, 4, 0.8);
  k.rail('#8a9098:steel', [-34, 0, 10], [-34, 0, -90], 1.1, { gap: 4 });
  k.fog = [60, 500]; k.reachOut = 900;
}
function deck(k) {
  carrier(k, false);
  k.put('jet', -14, 0, -22, 0.6); k.put('jet', -4, 0, -38, 0.9); k.put('jet', 10, 0, -48, -0.5);
  const h = k.put('heli', 8, 0, -16, -0.7); k.tick(dt => { h.userData.parts[1].rotation.y += dt * 9; });
  k.put('drum', -5, 0, -4); k.put('pcrate', -4.4, 0, -4.3, 0.4, 1.5); k.put('gen', 6, 0, -5, 0.5, 1.5);
  spot(k, 'deck', -0.5, 0.5, 0.5); spot(k, 'left', -1.8, 0.6, 0.9); spot(k, 'mid', -0.7, 0.0, 0.6); spot(k, 'r0', -2.9, -0.6, 0.9);
  spot(k, 'r1', 0.8, 0.0, -0.7); spot(k, 'r2', 1.9, 0.6, -0.9); spot(k, 'r3', 2.9, -0.4, -1.0); k.wing = [7, -8];
  k.extras = [['guard', -6, -9, 0.5, 'talk'], ['steve', -5, -9.5, -1.2, 'idle2'], ['guard', 5, -10, -0.4, 'idle']];
  k.over = { ridge: 0 }; k.dress = { itemK: 0.2 }; k.wide = { x: 0, y: 3, z: -6, size: 6, half: 11, pitch: 0.1, yaw: -0.2 }; k.shotK = 1.2; k.pitch = 0.08;
}
function ice(k) {
  carrier(k, true); k.snow = true; k.dress = { itemK: 0.2 };
  const r = rng(6);
  for (let i = 0; i < 14; i++) crag(k, 'snow:#c8d8f0', r.r(-250, 200), -20, r.r(-320, -160), r.r(20, 60), r.r(25, 60), { top: 0.8, sx: 2, seg: 16, rows: 6 });
  for (let i = 0; i < 10; i++) k.add('snow:#b0c8e8', new THREE.CylinderGeometry(r.r(4, 12), r.r(6, 14), r.r(3, 8), 7), { x: r.r(-150, 100), y: -17, z: r.r(-200, -120), ao: false });
  trio(k); k.over = { aurora: 0.35, ridge: 0.6 }; k.lamp(3, 4, 2, '#ffd0a0', 10, 14);
  k.wide = { x: 0, y: 3, z: -6, size: 5, half: 10, pitch: 0.06 }; k.shotK = 1.2; k.pitch = 0.06;
}

function wardroom(k, o) {
  const night = o.night, party = o.party;
  room(k, 9, 6, { h: 3.0, floor: party ? 'lino' : 'carpet', wall: 'paintmetal:#a8b0b4', trim: '#6a7078:steel', ceil: '#8a9096:hull', lights: night ? [] : [[-2, -1], [1.5, -1]], win: [door(3.6)] });
  pipes(k, [-4.5, 2.7, -2.85], [4.5, 2.7, -2.85], 3, { step: [0, 0, 0.14], cols: ['#8a9098:steel', '#a04030:smooth', '#c8c8c0:smooth'] });
  for (let x = -4; x <= 4; x += 2) k.box('paintmetal:#90989e', x, 0, -2.95, 0.15, 3, 0.12);
  screen(k, party ? 'launch' : 'worldmap', 0, 1.75, -2.85, 2.6, 0, { k: night ? 0.7 : 1.2 });
  for (const x of [-3.3, 2.3]) { k.torus('#b08a40:gold', x, 1.7, -2.9, 0.3, 0.05, { upright: true }); k.add(night ? '#0a1020:gloss' : 'glow:#a0c0e0:1', new THREE.CircleGeometry(0.28, 20), { x, y: 1.7, z: -2.88 }); }
  k.put('buoy', -4.4, 1.0, -1, PI / 2);
  if (party) {
    k.put('sofa', -2.8, 0, -2.2, 0.2, 1.2); table(k, 2.2, -2.4, 1.6, 0.6, { h: 0.9, solid: '#6a7078:hull', top: '#a0a4a8:steel' }); k.put('mug', 2, 0.9, -2.4); k.put('bottles', 2.4, 0.9, -2.5);
    spot(k, 'left', -1.5, 0.4, 0.9); spot(k, 'r1', -0.2, -0.3, 0.2); spot(k, 'r2', 1.0, 0.3, -0.6); spot(k, 'r3', 2.1, -0.3, -1.0); std(k); return;
  }
  k.put('ctable', 0.6, 0, -1.0, 0, 1.15);
  if (night) {
    seatAt(k, 'right', 1.0, -0.05, -1.2); spot(k, 'left', -0.9, 0.4, 1.0);
    k.cyl('#303030', 1.6, 0.9, -1.1, 0.08, 0.03); k.cyl('#303030', 1.6, 0.9, -1.1, 0.015, 0.35); k.cyl('glow:#ffc080:2', 1.6, 1.2, -1.1, 0.12, 0.1, { r1: 0.05 }); k.lamp(1.5, 1.5, -0.8, '#ffc080', 5, 6);
    k.over = { sunC: '#8090c0', sky: '#506080' }; std(k); return;
  }
  spot(k, 'head', -1.7, -0.7, 1.2); spot(k, 'side', -2.6, -1.5, 1.0);
  seatAt(k, 't1', -0.3, -1.95, -0.35); seatAt(k, 't2', 0.85, -1.95, -0.45); seatAt(k, 't3', 2.0, -1.95, -0.55);
  k.put('ochair', 2.9, 0, -0.9, -1.6);
  pair(k, 0.9, 0.7); spot(k, 'r1', 0.4, 0.3, -0.3); spot(k, 'r2', 1.5, 0.7, -0.7); spot(k, 'r3', 2.5, 0.1, -1.0); spot(k, 'left', -1.0, 0.6, 0.9); spot(k, 'door', 3.4, -2.2, -0.6);
  k.pic('flag', -4.47, 1.2, 0.5, 0.9, 0.56, { ry: PI / 2 }); std(k, { x: 0.3 });
}

function geneva(k) {
  room(k, 10, 6, { h: 3.4, floor: 'marble', wall: 'plaster', side: 'panel:#c0a080', trim: '#3a3a3a:steel', view: 'alps', viewK: 1.2, win: [{ x: -2.6, w: 3.6, h: 2.6, y: 0.4 }, { x: 1.6, w: 3.6, h: 2.6, y: 0.4 }] });
  k.put('ctable', 0, 0, -1.5, 0, 1.2); for (let i = 0; i < 4; i++) k.put('ochair', -1.4 + i * 0.95, 0, -2.4, 0);
  for (const x of [-4.6, 4.2]) { k.cyl('#c0a040:gold', x, 0, -2.4, 0.02, 2.6); k.pic('flag', x + 0.4, 1.9, -2.4, 0.8, 0.55); }
  picture(k, 'abstract', -4.97, 1.2, -0.5, 1.4, 1.4, PI / 2); k.put('plant', 0, 0.94, -1.5, 0, 1.2);
  beams(k, '#f0f4ff', 0.05, 7, 1.0); trio(k, 0.4); std(k);
}

function hangar(k) {
  room(k, 18, 12, { h: 8, floor: 'concrete', wall: 'corrugated:#8a9098', trim: '#50565c:steel', ceil: '#40444a:hull' });
  for (let x = -8; x <= 8; x += 4) { k.box('#8a3a2a:hull', x, 0, -5.8, 0.4, 8, 0.4); k.box('#8a3a2a:hull', x, 7.4, 0, 0.3, 0.5, 12, { cast: false }); }
  pipes(k, [-9, 4, -5.6], [9, 4, -5.6], 3, { r: 0.1, step: [0, 0.35, 0] });
  const d = k.put('spindrive', 0.5, 0, -2.6, 0.15, 1.2); k.tick(dt => { d.userData.parts[1].rotation.z += dt * 0.6; });
  k.box('#3a3e48:gloss', 4.2, 0, -3.1, 1.4, 2.2, 1.4, { ry: 0.15 }); k.box('concrete', 4.2, 0, -3.1, 1.8, 0.3, 1.8, { ry: 0.15 });
  k.fxAt.blast = [3.4, 1.8, -3.0];
  k.mat('hazard', 0.5, -1.2, 7, 0.3);
  for (let i = 0; i < 4; i++) k.put('drum', -6 + (i % 2) * 0.7, 0, -4.5 + (i >> 1) * 0.7, i);
  k.put('rack', -4, 0, -5.4); k.put('rack', -2.8, 0, -5.4); k.put('chest', -3.2, 0, -3.5, 0.4, 1.3); k.put('gen', 6.5, 0, -4.5, -0.4, 1.6); k.put('ubox', 7.5, 0, -5.5); k.put('cart', -5, 0, -1.5, 0.8);
  k.put('console', -3.5, 0, -1.8, 0.7);
  for (const x of [-4, 1, 5]) { k.cyl('#303030', x, 6, -1.5, 0.5, 0.3, { r1: 0.2, cast: false }); k.cyl('glow:#fff0d8:3', x, 5.97, -1.5, 0.4, 0.03); beamDown(k, x, 6, -1.5, 2.2, 6, '#fff0d8', 0.06); k.lamp(x, 5, -1.5, '#fff0e0', 14, 12); }
  k.extras = [['guard', -6.5, -2.5, 1, 'workmid']];
  pair(k, 1.0, 0.8); std(k, { y: 2, z: -2, size: 3, half: 5.5 });
}

function court(k) {
  room(k, 12, 8, { h: 5, floor: 'carpet:#8a6a60', wall: 'panel', trim: '#3a2414:wood', win: [{ x: -1, side: 'w', w: 1.6, h: 2.8, y: 1.4 }, door(4.6)] });
  k.box('walnut', 0, 0, -3.0, 5, 0.6, 2); k.put('bench_j', 0, 0.6, -2.3, 0, 1.0);
  k.pic('seal', 0, 2.9, -3.97, 1.3, 1.3);
  for (const x of [-2.8, 2.8]) { k.cyl('#c0a040:gold', x, 0, -3.5, 0.025, 3); k.pic('flag', x + 0.4, 2.2, -3.5, 0.8, 0.6); }
  spot(k, 'bench', 0, -3.05, 0, { y: 1.1, lock: true });
  table(k, -2.2, -0.2, 2.2, 0.9, { top: 'walnut' }); table(k, 2.2, -0.2, 2.2, 0.9, { top: 'walnut' });
  k.put('briefcase', -2.5, 0.76, -0.2, 0.3); k.put('pads', 2.2, 0.76, -0.2); k.put('pads', -1.8, 0.76, -0.2, 1);
  spot(k, 'left', -1.3, 0.6, 0.7); spot(k, 'side', -2.3, 0.9, 0.8); spot(k, 'right', 1.6, 0.6, -0.7); spot(k, 'door', 4.2, -2.8, -0.8);
  for (const x of [-2.5, 2.5]) pendant(k, x, 3.6, -0.5, 5, '#ffe0b0', 8);
  beams(k, '#fff0d8', 0.07, 9, 1.0); std(k, { y: 1.8, size: 2.6, half: 4.5 }); k.noClose = true; k.swing = 0.5;
}

function bars(k, x0, x1, z, h = 2.8) { for (let x = x0; x <= x1; x += 0.16) k.cyl('#3a3e44:steel', x, 0, z, 0.018, h, { seg: 6 }); for (const y of [0.1, 1.2, h - 0.1]) k.box('#3a3e44:steel', (x0 + x1) / 2, y, z, x1 - x0, 0.06, 0.06); }
function prison(k) {
  room(k, 10, 7, { h: 3.4, floor: 'concrete', wall: 'cinder:#a8b0a8', wains: '#5a6a60:matte', wainsH: 1.2, trim: false, ceil: 'concrete', lights: [[-2, 0], [2, 0]] });
  bars(k, 0.6, 5, -1.2); for (let z = -3.5; z < -1.2; z += 0.16) k.cyl('#3a3e44:steel', 0.6, 0, z, 0.018, 2.8, { seg: 6 });
  k.put('cot', 3.4, 0, -3.0); k.pic('pane:#c0d0e0:1', 2.8, 2.2, -3.48, 0.8, 0.5); k.put('seccam', -3, 3.0, -3.2, 0.5);
  k.box('#5a6a70:hull', -3.2, 0, -3.45, 1.1, 2.2, 0.1); k.box('#202020:gloss', -3.2, 1.5, -3.39, 0.3, 0.3, 0.02);
  table(k, -1.2, -2.6, 1.4, 0.7, { top: '#8a9098:steel' });
  spot(k, 'left', -2.4, 0.4, 0.9); spot(k, 'mid', -1.2, 0.0, 0.9); spot(k, 'right', 0.4, 0.6, -1.0); spot(k, 'cell', 1.8, -1.7, -0.7, { lock: true });
  k.wing = [-5, 1]; beamDown(k, 2.8, 2.4, -3.3, 0.6, 3, '#c0d0ff', 0.1).rotation.x = -0.6;
  std(k, { x: 0 }); k.noClose = true; k.swing = 0.6;
}
function cell(k) {
  room(k, 5, 4, { h: 2.9, floor: 'concrete:#909090', wall: 'cinder', trim: false, ceil: 'concrete', win: [{ x: -1.0, w: 1.0, h: 0.7, y: 1.7, view: 'steppe', grille: true, bars: 0 }, door(1.6)], doorKey: '#5a6068:hull' });
  k.put('cot', -1.3, 0, -1.4); spot(k, 'bed', -1.2, -1.2, 0.5, { pose: 'sit', lock: true, y: 0.05 });
  table(k, 0.5, -1.6, 0.8, 0.5, { top: '#7a8088:steel' }); k.put('mug', 0.5, 0.76, -1.6);
  spot(k, 'door', 1.6, -1.3, -0.8); spot(k, 'mid', 0.3, -0.5, -1.1);
  beams(k, '#ffe0b0', 0.12, 4, 0.8); k.lamp(0, 2.5, 0, '#e0e8ff', 3, 6);
  k.stage = [0, -0.8]; k.wide = { y: 1.4, z: -1, size: 1.8, half: 2.8 }; k.swing = 0.6;
}

function sahara(k) {
  land(k, 'sand', 30, { flat: 60, amp: 0, hills: 14, far: 400, seed: 3 });
  for (let j = 0; j < 40; j++) for (let i = -14; i <= 14; i++) { if (Math.abs(i) === 0 && j < 3) continue; k.many('blackpanel', i * 2.3 + (j % 2) * 0.3, 0, 8 - j * 3.2, 0, 1, { shadow: j < 8 }); }
  for (let j = 0; j < 12; j++) k.floor('#15161a:gloss', 0, -125 - j * 12, 300, 8, 0.3);
  k.put('ubox', 0, 0, 2); k.put('gen', 0.2, 0, 5, 0.3);
  k.fog = [80, 500]; k.reachOut = 700; k.wide = { x: 0, y: 0, z: -20, size: 9, half: 16, yaw: 0.4, pitch: 0.22 }; k.shadow = 25; k.shadowAt = [0, -10];
}

function medbay(k) {
  room(k, 9, 6, { h: 3.2, floor: 'lino:#b8c8c8', wall: 'whitetile:#d8e8e8', trim: '#80a0a8:smooth', lights: [[-2, -1], [2, -1]] });
  k.put('gurney', 0, 0, -1.5);
  const b = nannybot(k, 0.9, 3.2, -1.7); b.userData.stir = 0.5; k.tick(() => { b.userData.stir = 0.4; });
  screen(k, 'wave', -2.8, 1.8, -2.95, 1.4, 0, { tint: '#80ffc0' }); screen(k, 'status', 2.8, 1.8, -2.95, 1.4);
  k.put('cart', 3.2, 0, -2.2, -0.3); k.put('drawers', -3.6, 0, -2.6); k.put('medkit', 3.2, 0.97, -2.2);
  for (let i = 0; i < 3; i++) k.put('tank', -2.4 + i * 0.4, 0, -2.7, 0, 1.6);
  trio(k, 0.4); std(k);
}

function pool(k) {
  room(k, 16, 12, { h: 12, floor: 'whitetile:#80b8d0', wall: 'whitetile:#70a8c8', trim: false, ceil: false });
  for (let x = -6; x <= 6; x += 3) k.floor('#1a3a5a', x, 0, 0.3, 12, 0.01);
  // a mock-up of the crew module
  k.add('#d0d4d8:hull', new THREE.CylinderGeometry(2.2, 2.2, 9, 32).rotateZ(PI / 2), { x: 1, y: 2.6, z: -3.5 });
  for (const x of [-2, 1, 4]) { k.torus('#d8a818:smooth', x, 2.6, -3.5, 2.22, 0.06, { upright: true, ry: PI / 2 }); k.box('#d8a818:smooth', x, 0, -3.5, 0.3, 0.6, 3); }
  k.put('hatch', 0, 2.6, -1.3, 0, 1.3); k.beam('#d8a818:smooth', [-3, 3.6, -1.4], [5, 3.6, -1.4], 0.03);
  table(k, 1.4, 0.2, 1.4, 0.7, { h: 0.9, top: '#c0c4c8:steel' }); k.put('sampler', 1.2, 0.9, 0.2); k.put('toolbox', 1.7, 0.9, 0.2, 0.3);
  cable(k, [[0, 1.4, 0.3], [-1, 4, 0], [-2, 12, -1]], 0.03, '#e0c020:smooth');
  for (let i = 0; i < 5; i++) beamDown(k, -5 + i * 2.5, 11, -1 + (i % 2) * 2, 1.4, 11, '#a0e0ff', 0.1).rotation.z = 0.15;
  spot(k, 'pool', 0, 0.5, 0.7, { y: 0.3, pose: 'float' });
  k.fog = [6, 30]; k.haze = 4; k.dens = 0.1; std(k, { z: -1, size: 2.6, half: 4.5 }); k.shotK = 1.3;
}

function office(k, o) {
  const bk = o.baikonur, dusk = o.dusk;
  room(k, 9, 6, { h: 3.1, floor: bk ? 'lino:#a89880' : 'carpet:#a0a8b0', wall: bk ? 'plaster:#c8c0a0' : 'plaster:#d8dce0', wains: bk ? '#6a7a68:matte' : null, trim: '#5a5048:wood', view: bk ? 'steppe' : 'city', viewTint: dusk ? '#ffa070' : '#ffffff', viewK: dusk ? 1.0 : 1.2,
    win: [{ x: -2.2, w: 2.0, h: 1.5 }, { x: 0.6, w: 2.0, h: 1.5 }, door(3.4)] });
  k.put('odesk', 1.0, 0, -1.3, 0); k.put('monitor', dusk ? 1.7 : 1.5, 0.79, -1.4, dusk ? 2.6 : -0.5); k.put('pads', 0.6, 0.79, -1.2); k.put('mug', 0.3, 0.79, -1.1);
  for (let i = 0; i < 3; i++) k.put('filing', -4.1 + i * 0.5, 0, -2.6);
  picture(k, bk ? 'notes' : 'nav', -4.47, 1.2, -0.8, 1.6, 1.0, PI / 2);
  if (!bk) { k.put('beetle', 0.9, 1.0, -1.2, 0.8, 0.6); k.put('rack', 2.2, 0, -2.7); k.put('board', -0.0, 0.79, -1.4); table(k, -2.4, -1.8, 1.6, 0.7, { h: 0.9 }); k.put('instr', -2.6, 0.9, -1.8); k.put('meter', -2.0, 0.9, -1.8); k.put('toolbox', -2.9, 0.9, -1.8); }
  else { k.put('ochair', dusk ? 0.8 : 1.0, 0, -2.1, 0); shelves(k, 2.3, -2.8, 0.9, 1.8); }
  pair(k, 1.0, 0.5); spot(k, 'door', 3.3, -2.0, -0.8); spot(k, 'grab', -1.5, 0.3, 1.2);
  if (bk) {
    spot(k, 'head', 1.0, -0.3, -0.5); spot(k, 'r1', -0.1, -0.6, 0.2); spot(k, 'r2', 2.1, 0.2, -1.0); spot(k, 'r3', 2.6, 1.0, -1.2); spot(k, 'left', -1.2, 0.5, 1.0);
    if (dusk) { k.spots.right = { x: 0.8, y: 0, z: -2.0, ry: -0.2, lock: true, clip: 'table' }; k.pitch = 0.25; k.spots.left.x = -0.6; k.spots.left.z = -0.2; k.spots.grab.x = -1.1; k.spots.grab.z = -0.4; k.over = { sunC: '#ff9a50', sunI: 2.2, envI: 0.5, sky: '#a08070', rim: [0.9, 0.5, 0.3], grade: [[0.96, 0.97, 1.08], [1.05, 1.0, 0.93], 1.1, 0.11, 0.5] }; k.rig = { level: 1.2, fillC: '#ffb888', cast: 0.25 }; }
  }
  beams(k, dusk ? '#ffa060' : '#fff0e0', dusk ? 0.12 : 0.05, 7, 1.0); std(k);
}

function baikonur(k) {
  land(k, 'desert:#a09080', 30, { flat: 12, amp: 0.6, hills: 6, far: 300, seed: 8 });
  k.floor('concrete:#808080', 0, -2, 16, 10, 0.03);
  k.put('trailer', -6, 0, -5, 0.5); k.put('trailer', 7, 0, -9, -0.4); k.put('trailer', -16, 0, -14, 0.3);
  k.put('rocket', 30, 0, -150, 0, 1.2); for (const s of [-6, 6]) k.box('#505860:steel', 30 + s, 0, -150, 2, 55, 2); k.box('concrete', 30, 0, -150, 30, 4, 30);
  const g = halo(10, '#ff3020', 2); g.position.set(30, 60, -150); k.root.add(g);
  // the research centre on the horizon
  for (let i = 0; i < 5; i++) { k.box('concrete:#707880', -60 + i * 14, 0, -110 - (i % 2) * 8, 12, 8 + (i % 3) * 4, 12); k.pic('facade:#ffffff:1.5', -60 + i * 14, 1, -103.9 - (i % 2) * 8, 10, 6); }
  k.fxAt.blast = [-35, 6, -100]; k.fxAt.far = true;
  const fire = halo(90, '#ff6020', 0); fire.position.set(-35, 12, -100); k.root.add(fire);
  k.on.blast = () => { fire.material.uniforms.uA.value = 1.6; k.burning = true; };
  k.fx = fx => fx.stream(8, () => { if (k.burning) { fx.fire(-35 + Math.random() * 20 - 10, 8, -100, 8, 1); fx.alpha.add(-35, 20, -100, 3, 8, 0, 8, 10, 30, 0.08, 0.07, 0.07, 0.5, 1); } });
  for (const x of [-3, 4]) { k.cyl('#40444a:steel', x, 0, -6, 0.08, 5); k.box('glow:#ffc080:3', x, 5, -5.7, 0.3, 0.1, 0.6); k.lamp(x, 4.6, -5.5, '#ffb070', 25, 16); }
  k.put('barrier', 3.5, 0, -3, 0.3); k.put('drum', -2.5, 0, -4); k.put('gen', 5.5, 0, -4, -0.5, 1.3);
  spread(k, ['boulder', 'boulder2'], 14, { r0: 14, r1: 50, s0: 0.5, s1: 1.5, back: true });
  pair(k, 1.0, 0); k.wing = [6, -3]; k.fog = [60, 400]; k.reachOut = 600; k.over = { ridge: 0.3 };
  k.wide = { x: 0, y: 3, z: -6, size: 5, half: 9, pitch: 0.05 }; k.pitch = 0.06; k.shotK = 1.2;
}

export const EARTH = {
  diner: { mood: 'cafe', r: 6, theme: 'home', amb: 'crowd', build: diner },
  bar: { mood: 'bar', r: 6, theme: 'bar', amb: 'crowd', build: bar },
  home: { mood: 'room', r: 5, theme: 'home', amb: 'room', build: home },
  classroom: { mood: 'office', r: 7, theme: 'school', amb: 'room', weather: 'motes', build: classroom },
  cleanroom: { mood: 'cabin', r: 6, theme: 'clean', amb: 'air', build: cleanroom },
  earthlab: { mood: 'lab', r: 6, theme: 'lab', amb: 'air', build: earthlab, moodFor: o => (o.closet ? 'dark' : 'lab') },
  deck: { mood: 'day', r: 12, theme: 'deck', amb: 'sea', open: true, build: deck },
  ice: { mood: 'winter', r: 12, theme: 'snow', amb: 'wind', open: true, weather: 'snow', build: ice },
  wardroom: { mood: 'office', r: 6, theme: 'navy', amb: 'engine', build: wardroom },
  geneva: { mood: 'office', r: 6, theme: 'office', amb: 'room', build: geneva },
  hangar: { mood: 'hangar', r: 9, theme: 'works', amb: 'engine', weather: 'motes', build: hangar },
  court: { mood: 'room', r: 7, theme: 'office', amb: 'room', weather: 'motes', build: court },
  prison: { mood: 'cell', r: 6, theme: 'cell', amb: 'room', build: prison },
  cell: { mood: 'cell', r: 4, theme: 'cell', amb: 'room', weather: 'motes', build: cell },
  sahara: { mood: 'desert', r: 30, open: true, vista: true, amb: 'wind', weather: 'dust', build: sahara },
  medbay: { mood: 'cabin', r: 6, theme: 'clean', amb: 'hum', build: medbay },
  pool: { mood: 'water', r: 8, theme: 'none', amb: 'sea', weather: 'bubbles', build: pool },
  office: { mood: 'office', r: 6, theme: 'office', amb: 'room', build: office },
  baikonur: { mood: 'night', r: 12, theme: 'steppe', amb: 'wind', open: true, build: baikonur },
};
