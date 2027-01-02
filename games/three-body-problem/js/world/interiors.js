// Homes, offices and laboratories on Earth.
import { PI, N, E, W, face, win, gap, pane, wallPane, entry, hung, item, frame, beams, fire, outside, cityView, crowd, CIV, orrery, shaft, motes, smoke, rng, cloudSea } from './common.js';

const WARM = 0xffc890, COOL = 0xd8e8ff, TUBE = 0xe4f0e8;
const home = { wall: 'plaster', wc: 0xcfc6b4, floor: 'parquet', fc: 0xb09880, ceil: 'plaster', cc: 0xb8b0a4, trim: 0x4a3424 };
const office = { wall: 'plaster', wc: 0xc4c8c4, floor: 'lino', fc: 0x9a9a94 };
const sixties = { wall: 'oldplaster', wc: 0xd0c8b0, floor: 'floor', fc: 0x8a8880, ceil: 'plaster', cc: 0x9a9488, dado: 0x4a6a5a, dadoM: 'plaster', dadoC: 0x7a9a88, trim: 0x3a4a40 };

function commandRoom(S, late) {
  S.setMood('cold', { sunK: 1.0, exp: 1.4, fog: 0.012 }); S.style('works', 0.3);
  const r = S.room(14, 16, 4, { wall: 'concrete', wc: 0x8a9094, floor: 'floor', fc: 0x808488, ceil: 'concrete', cc: 0x555a60, trim: null });
  S.prop('longtable', 0, -0.5);
  const seats = [[-1.35, -2.4, E], [1.35, -2.4, W], [-1.35, -1.1, E], [1.35, -1.1, W], [-1.35, 0.2, E], [1.35, 0.2, W], [-1.35, 1.5, E], [1.35, 1.5, W]];
  const named = late ? { 0: 'b', 1: 'c', 3: 'a', 4: 'start' } : { 0: 'c', 1: 'd', 3: 'b', 5: 'a', 6: 'seat' };
  const quiet = S.sceneId === 'bugs';
  seats.forEach(([x, z, a], i) => {
    if (named[i]) S.seat(named[i], x, z, a, 'officechair');
    else { S.prop('officechair', x, z, a, undefined, { solid: false }); if (!quiet && i % 3 !== 2) S.extra(['major', 'agent', 'cop', 'civm'][i % 4], x + Math.sin(a) * 0.25, z, a, 'sit'); }
  });
  S.seat('head', 0, -3.7, 0, 'officechair');
  S.clutter(0, 0.78, -1.8, 4, 1); S.clutter(0, 0.78, 0.2, 4, 1); S.on('laptop', 0.5, 0.78, -2.4, W); S.on('laptop', -0.5, 0.78, -1.1, E); S.on('rotary', 0.3, 0.78, -2.9, PI);
  item(S, 'list', 'folder', -0.5, 0.785, 1.4, 0.2); item(S, 'note', 'birchbook', -0.45, 0.79, 0.9, -0.3);
  S.wallPic(r, 'n', 7, 2.3, late ? 'canal' : 'world', 5.6, { frame: 0x111111 }); S.light(0, 2.4, -6.5, 0x70a0ff, 8, 1, { p: 10 });
  S.wallPic(r, 'n', 2.4, 2.2, late ? 'orbitmap' : 'screen', 2.4, { frame: 0x111111 }); S.wallPic(r, 'n', 11.6, 2.2, late ? 'waver' : 'frenzy', 2.4, { frame: 0x111111 });
  frame(S, 'proj', 0, 2.3, -7.9, 2.6, 1.5);
  for (let i = 0; i < 3; i++) { S.workstation(-6.4, -4 + i * 2.4, E, { chair: i !== 1 }); S.workstation(6.4, -4 + i * 2.4, W); }
  S.extra('major', -5.6, -3.9, W, 'sit'); S.extra('civf', 5.6, -1.7, E, 'sit');
  for (let i = 0; i < 4; i++) S.against(r, 'e', 11 + i * 0.7, 'rack');
  for (let i = 0; i < 6; i++) { const z = -5 + i * 1.7; S.k.rod('matte', [0x111111, 0x8a6a10, 0x1a3a6a][i % 3], [-6, 0.02, z], [-2.5, 0.02, z + 1.5], 0.02, 4); S.k.rod('matte', 0x111111, [6, 0.02, z + 0.5], [3, 0.02, z - 1], 0.02, 4); }
  for (const z of [-2.5, 0, 2.5]) S.lamp(0, 4, z, 0xe0ecff, { w: 0.4, d: 1.6, r: 8, p: 14 });
  S.lamp(-5, 4, -2, COOL, { r: 6, p: 6, i: 0.6 }); S.lamp(5, 4, -2, COOL, { r: 6, p: 6, i: 0.6 });
  S.pipes(-6.8, 3.7, -8, -6.8, 8); entry(S, r, 's', 10, { c: 0x4a5560, to: 0 });
  S.wallPlate(r, 'w', 12, 2.4, 'BATTLE COMMAND', 2.6, { bg: '#7a1410', fg: '#f0d080', wide: 6 });
  if (late) S.L.seated = true; else S.start(2.5, 6.5, N);
  S.cam('open', [5, 3.2, 6.5], [0, 1, -2], 48); S.L.amb = 'hum';
}

function dingFlat(S, late) {
  S.setMood(late ? 'dim' : 'office', late ? { sun: '#a0b0d0', fog: 0.02 } : { az: 200, el: 58, sun: '#ffd8b0', cloud: 0.3, sunK: 1.4, amb: 0.75, exp: 1.12 }); S.style('home', late ? 0.4 : 0.12);
  const r = S.room(11, 9, 3.1, { ...home, wc: 0xd8d8d4, fc: 0xc0b0a0, holes: late ? {} : { n: [win(5.5, 7, 0.5, 2.8)] } });
  if (late) wallPane(S, r, 'n', 5.5, 0.6, 6, 2.1, 0x405080, 0.5, 0.5, 0.6); else { cityView(S, -30); S.daylight(0, 2, -3, 0xffe0c0, 9, 1); }
  const spots = [[2.4, 1.2, 0], [0, -2.4, 0], [2.4, 1.2, 0], [0.4, 0, 0.5]];
  const T = S.live('table', 'pooltable', 2.4, 0, 1.2, 0); S.table = { x: 2.4, z: 1.2, a: 0 };
  const solid = S.solid(2.4, 1.2, 2.4, 1.3);
  // the lamp over the cloth goes wherever the table does
  const lamp = late ? S.bulb(2.4, 3.1, 1.2, WARM, { drop: 0.9, r: 7, p: 10 }) : S.light(2.4, 2.6, 1.2, 0xffe8d0, 7, 1.4, { p: 12, quiet: true });
  S.tick((dt, t, cam, fx, g) => {
    const B = g?.beat; let i = 0;
    if (B?.k === 'pool') i = B.table; else if (g) i = Math.max(0, g.scene.beats.slice(0, g.index).filter(b => b.k === 'pool').length - 1);
    const [x, z, a] = spots[i] || spots[0]; Object.assign(S.table, { x, z, a }); T.obj.position.set(x, 0, z); T.obj.rotation.y = a; lamp.x = x; lamp.z = z; Object.assign(solid, { x, z, c: Math.cos(a), s: Math.sin(a) });
  });
  S.against(r, 'w', 4.5, 'sofa', 0x5a5048); S.seat('sofa', -4.95, 0, E, null);
  S.prop('table', -3.4, 0, E, undefined, { s: 0.6 }); S.on('bottles', -3.4, 0.46, 0.1); S.on('bottles', -4.6, 0, 1.5, 1);
  S.mark('table', 1.2, -0.3, 0.6); S.mark('a', 0.6, 1.4);
  S.against(r, 'e', 7.5, 'floorlamp'); S.light(5, 1.8, 3, WARM, 6, 0.8, { p: 5 });
  S.bulb(-2.5, 3.1, 0, WARM, { drop: 0.5, r: 7, p: 6, i: 0.6 });
  for (const [x, z] of [[-4.6, -3.6], [-4, -3.9], [4.8, -3.8]]) S.on('books', x, 0, z, x);
  S.k.box('matte', 0xa08060, -3.2, 0, -3.9, 0.7, 0.5, 0.5); S.k.box('matte', 0x987858, -3.2, 0.5, -3.9, 0.5, 0.4, 0.4, { ry: 0.3 }); S.solid(-3.2, -3.9, 0.7, 0.5);
  S.wallPic(r, 'e', 3.5, 1.7, 'white', 2.6, { frame: 0x888888 });
  entry(S, r, 's', 2.5, { c: 0x5a4a40, to: 2, side: 1 });
  if (late) { for (let i = 0; i < 6; i++) S.on('bottles', 1.6 + (i % 3) * 0.7, 0.8, 1 + (i >> 1) * 0.4, i); S.on('bottles', 0, 0, 2.6, 2); S.litter(20, -4, -3, 4, 3); S.start(-0.6, 0.6, face(-0.6, 0.6, 0.6, 1.4)); S.L.spots.doorIn.x = -1.8; S.L.spots.doorIn.z = 2; S.spot('out', -3, 3.6, 1.4, { r: 1.2 }); }
  else S.start(-2.2, 2.2, face(-2.2, 2.2, -4.7, 0));
  S.cam('open', [4.6, 2.4, 3.8], [-2, 0.8, -0.5], 50); S.L.surface = 'wood'; S.L.amb = 'house';
}

function villa(S, crime) {
  S.setMood(crime ? 'dim' : 'cold', crime ? { fog: 0.02, sun: '#8090c0' } : { sunK: 1.3, sun: '#e0e8f0', exp: 1.3 }); S.style('home', 0.1);
  const o = { wall: 'plaster', wc: 0xd8d8d8, floor: 'walnut', fc: 0x888888, ceil: 'plaster', cc: 0xaaaaaa, trim: 0x222222 };
  const a = S.room(10, 8, 3.4, { ...o, cz: 4, holes: { n: [gap(5, 1.8, 2.6)] } });
  const b = S.room(8, 7, 3.2, { ...o, cz: -3.7, wc: 0xb8bcc0, holes: { s: [gap(4, 1.8, 2.6)] } });
  S.zone(-0.8, -0.9, 0.8, 0.7, 0, 0, 'z', { h: 2.6, room: true });
  wallPane(S, a, 'w', 4, 0.4, 5, 2.6, crime ? 0x304070 : 0x90a0c0, crime ? 0.5 : 0.8, 0.3, 0.8);
  S.against(a, 'e', 4, 'sofa', 0x2a2c30); S.prop('table', 3, 4, W, undefined, { s: 0.6 }); S.flat('rug', 3, 0, 4, 3.4, 2.6, E);
  S.wallPic(a, 'e', 4, 2, 'ink', 0.7); S.wallPic(a, 'e', 2.6, 2, 'ink', 0.6, { v: 2 }); S.wallPic(a, 'n', 2, 1.8, 'art', 1.4, { frame: 0x111111, v: 4 });
  S.against(a, 'n', 8.8, 'plant'); S.against(a, 's', 1, 'plant');
  // stair to the upper floor
  S.stairs('walnut', 0x999999, -4.2, 7.6, 4.8, 1.4, 0, 1.8, { walk: false }); S.solid(-4.2, 6.2, 1.4, 2.8);
  S.lamps(a, 2, 2, 0xf0f0ff, { w: 0.3, d: 0.3, i: 0.6, p: 7 });
  entry(S, a, 's', 5, { c: 0x222222, to: 1.6 });
  // the study
  S.prop('desk', 0, -6.6); S.on('monitor', -0.3, 0.76, -6.75); S.on('monitor', 0.35, 0.76, -6.75, -0.2); S.on('vsuit', 0.6, 0.76, -6.4, 0.5);
  S.prop('officechair', -0.2, -5.8, PI + 0.4, 0xdddddd, { solid: false });
  for (let i = 0; i < 4; i++) S.against(b, 'e', 1 + i * 0.7, 'rack');
  S.against(b, 'w', 5.5, 'bookcase'); S.wallPic(b, 'n', 6.4, 1.8, 'white', 2, { frame: 0x888888 }); S.wallPic(b, 'n', 1.5, 1.9, 'orbitmap', 1.8, { frame: 0x111111 });
  S.light(0, 1.5, -6, 0x80b0ff, 6, 1, { p: 6 }); S.lamp(0, 3.2, -3.5, 0xe8f0ff, { w: 1.2, d: 0.3, r: 7, p: 8 });
  S.L.surface = 'wood'; S.L.amb = 'house';
  if (!crime) {
    wallPane(S, b, 'w', 2.5, 0.9, 2.4, 1.6, 0x8090b8, 0.7, 0.6, 0.6);
    S.start(0.8, 6.6, N); S.mark('a', -0.6, 4.6); S.mark('study', 0.3, -2.2, N); S.mark('desk', 1.3, -5.6, 0, { to: 'deskIn' }); S.mark('deskIn', 1.1, -4.4);
    S.spot('screen', 0, -6.7, 1.1, { r: 2.4 }); Object.assign(S.L.spots.doorIn, { x: -0.6, z: -0.9 }); S.L.spots.door.pace = 3;
    S.cam('open', [4, 2.6, 7.4], [-1, 1.2, 2], 50);
  } else {
    pane(S, -4, 0.9, -4.7, 2.4, 1.6, E, 0x304080, 0.6); S.k.box('satin', 0x222222, -3.6, 0.9, -5.6, 0.05, 1.6, 1.1, { ry: 0.8, skip: '' });
    S.k.box('fabric', 0xcccccc, -3.8, 0.5, -3.3, 0.08, 2.3, 0.6, { rz: -0.08 });
    S.spot('window2', -3.8, -4.7, 1.6);
    // a covered shape on the floor
    S.k.ball('fabric', 0xd8d8d8, 1.2, 0.02, -3.4, 0.5, { sx: 0.75, sy: 0.4, sz: 1.9, half: true }); S.k.box('fabric', 0xd0d0d0, 1.2, 0, -3.4, 0.9, 0.03, 2.1); S.solid(1.2, -3.4, 0.9, 2);
    S.spot('body', 1.2, -3.4, 0.3); item(S, 'casings', 'casings', -1.6, 0, -2.6, 0.4);
    const L = S.light(-3, 2, -4.7, 0xff2020, 8, 1, { p: 10 }); S.tick((dt, t) => L.c.set((t * 2.5 | 0) % 2 ? 0xff2020 : 0x2040ff));
    S.start(0.5, 5.5, N); S.mark('a', -0.8, -4.4); S.mark('b', 2.6, -1.4); S.mark('c', -0.8, 4.2);
    S.extra('cop', 2.5, 6.5, -2, 'crossed');
    S.cam('open', [-3, 2.6, 0.8], [1, 1.2, 5], 50);
  }
}

function yeFlat(S, eve) {
  S.setMood(eve ? 'warm' : 'office', eve ? { sunK: 0.9, exp: 1.4 } : { az: 250, el: 28, sun: '#ffe8c8' }); S.style('home', 0.3);
  const o = { ...home, wc: 0xd8ccb4, floor: 'terrazzo', fc: 0xb0a898 };
  const r = S.room(7, 6, 2.9, { ...o, holes: eve ? { e: [gap(3, 1.3, 2.2)] } : { w: [win(3, 2.6, 0.9, 2.4)], e: [gap(3, 1.3, 2.2)] } });
  if (eve) wallPane(S, r, 'w', 3, 0.9, 2.6, 1.5, 0x30406a, 0.5, 0, 0.4); else { outside(S, { y: -6, avoid: x => x > -10, n: 120, r: 50, kind: 'tree' }); S.daylight(-2.5, 1.8, 0, 0xfff0d8, 7, 1); }
  S.against(r, 'n', 3.5, 'sofa', 0x6a5a48); S.prop('woodtable', 0, -1.1, 0, undefined, { s: 0.65 }); S.on('teapot', 0, 0.51, -1.2); S.on('books', 0.3, 0.51, -1.05, 1);
  for (const at of [1, 6]) S.against(r, 'n', at, 'bookcase');
  S.against(r, 's', 5.5, 'drawers'); S.on('thermos', 2.2, 0.9, 2.7); S.on('basket', 1.7, 0.9, 2.7);
  S.wallPic(r, 's', 5.5, 1.8, 'callig', 0.45); S.wallPic(r, 'n', 3.5, 1.8, 'land', 1.4, { frame: 0x4a3020, v: 5 }); S.wallPic(r, 'e', 1, 2.2, 'clock', 0.4);
  S.against(r, 'w', 5.4, 'floorlamp'); S.light(-3, 1.8, 2.4, WARM, 6, 1, { p: 6 }); S.bulb(0, 2.9, 0, WARM, { drop: 0.4, r: 7, p: eve ? 9 : 5 });
  S.prop('armchair', 1.9, -0.6, -2.2, 0x5a6a58, { solid: false });
  entry(S, r, 's', 1.5, { c: 0x6a4a30, to: 0 });
  // Yang Dong's room, lined with bark
  const q = S.room(4.4, 4.6, 2.9, { cx: 5.9, cz: 0, wall: 'bark', wc: 0xb0a090, floor: 'planks', fc: 0xcccccc, ceil: 'planks', cc: 0xaaaaaa, trim: null, holes: { w: [gap(2.3, 1.3, 2.2)] } });
  S.zone(2.9, -0.6, 4.3, 0.6, 0, 0, 'z', { h: 2.2, room: true });
  S.against(q, 'e', 1.2, 'plankbed', 0x8a8478, 0.05); S.prop('stumpdesk', 6.6, 1.7, PI); S.prop('stumpstool', 6.6, 0.9);
  S.on('desklamp', 7.1, 0.765, 1.75, PI); S.light(7, 1.4, 1.5, WARM, 5, 1, { p: 5 });
  S.wallPic(q, 'n', 2, 1.6, 'photo', 0.5, { frame: 0x2a1a10 }); S.wallPic(q, 'n', 3.4, 1.6, 'stars', 0.7);
  S.bulb(5.9, 2.9, 0, WARM, { drop: 0.3, r: 5, p: 5, i: 0.7 });
  if (eve) {
    S.seat('a', -0.4, -2.45, 0, null); S.seat('start', 1.9, -0.6, -2.2, null); S.L.seated = true;
    S.cam('open', [-2.8, 1.8, 2.2], [0.6, 1, -1.5], 45);
  } else {
    S.start(-1.8, 1.6, face(-1.8, 1.6, -0.6, 0.4)); S.mark('a', -0.6, 0.4);
    S.spot('room', 5.2, 0, 1.4, { r: 1.2 }); S.mark('doorway', 3.0, 0, E, { to: 'doorwayIn' }); S.mark('doorwayIn', 4.3, -0.2);
    S.spot('photo', 5.7, -2.2, 1.6); item(S, 'notebook', 'birchbook', 6.2, 0.77, 1.7, 0.3); S.spot('desk', 6.7, 1.7, 0.6);
    S.cam('open', [3, 2.2, 2.5], [-1.5, 1.2, 0.5], 50);
  }
  S.L.amb = 'house';
}

function canteen(S, phase) {
  S.setMood('dim', { fog: 0.022, sun: '#c0c8d8', exp: 1.6 }); S.style('ruin', 0.85);
  const r = S.room(22, 28, 7, { wall: 'oldplaster', wc: 0xa8a498, floor: 'floor', fc: 0x8a8884, ceil: 'concrete', cc: 0x555555, trim: null, dado: 0x3a5048, dadoM: 'tile', dadoC: 0x88a098 });
  for (let i = 0; i < 5; i++) for (const s of ['w', 'e']) wallPane(S, r, s, 3 + i * 5.5, 3.4, 3, 2.4, 0x6078a8, 0.6, 0, i % 2 ? 0 : 0.8);
  for (let i = 0; i < 4; i++) for (const x of [-6.5, 6.5]) S.box('concrete', 0x888888, x, 0, -9 + i * 6, 0.7, 7, 0.7, { solid: true });
  for (let z = -12; z <= 12; z += 4) S.k.box('concrete', 0x666666, 0, 6.4, z, 22, 0.6, 0.4, { skip: 't' });
  orrery(S, 0, -2, { s: 1.3 });
  if (phase === 3) { S.L.shown = []; S.layers.orrery.on = false; S.layers.orrery.v = 0; }
  S.prop('longtable', 0, -7.5, E); S.spot('orrery', 0, -2, 2.2, { r: 3 }); S.L.spots.orrery.look = [0, 2.8, -2];
  for (const x of [-4, 4]) S.prop('cafeteria', x, -13.2);
  S.wallPic(r, 'n', 11, 4.2, 'banner', 9); S.pic('grime', 0, 4.2, -13.95, 9, 0, { h: 1.4 });
  const R = rng(8);
  for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, x = s * R.range(8.5, 10), z = -10 + i * 2.3; S.prop('table', x, z, R() * 3, undefined, i % 3 ? {} : { rz: 1.5, y: 0.8 }); S.prop('chair', x - s * 1.2, z + 0.6, R() * 6, 0x5a4a3a, { solid: false, ...(i % 2 ? { rx: 1.5, y: 0.2 } : {}) }); }
  for (const [x, z] of [[0, -7], [-4, 2], [4, 2], [0, 8]]) S.bulb(x, 6.4, z, 0xffd0a0, { drop: 2.6, r: 11, p: 22, fl: z === 8 ? 1 : 0 });
  shaft(S, [0, 6.5, -2], [0, 0, -2], 1.6, 0xffe0b0, 0.04);
  // double doors at the south end
  S.k.box('satin', 0x3a4a44, 0, 0, 13.95, 3.2, 3.2, 0.1); S.k.box('matte', 0x111111, 0, 0, 13.89, 0.04, 3.2, 0.02);
  S.mark('door', 0, 12.8, N, { to: phase === 3 ? undefined : 'doorIn', pace: 2.2 }); S.mark('exitFor', 0, 13, 0);
  S.litter(50, -9, -11, 9, 12); motes(S, -8, 0.5, -10, 8, 5, 10, 0xffe0c0, 10, 0.02);
  const clear = (x, z) => (Math.abs(x) < 3.6 && z < 1 && z > -10) || Math.hypot(x + 4.5, z - 3) < 2 || Math.hypot(x - 4.5, z - 0.5) < 2 || (Math.abs(x) < 1.6 && z > 0) || Math.abs(Math.abs(x) - 6.5) < 0.8;
  if (phase === 1) {
    S.start(0, 8, N); S.mark('table', 0, -6.2, 0); S.mark('a', -4.5, 3); S.mark('b', 4.5, 0.5);
    S.mark('doorIn', -1.6, -5.2); S.mark('c', 2.6, -3.6, W, { to: 'cIn' }); S.mark('cIn', 1.8, -4.6); S.mark('d', -3.2, -6, E, { to: 'dIn' }); S.mark('dIn', -1.0, -5.9);
    crowd(S, 90, -8, -8, 8, 10, { at: [0, -5], avoid: clear, real: 8, bodies: [...CIV, 'exec', 'philo', 'writer', 'coder'], stances: ['listen', 'crossed', 'talk', 'behind', 'idle', 'talk'] });
    S.cam('open', [4, 4.5, 12], [0, 1.5, -4], 50);
  } else {
    const keep = (x, z) => Math.abs(x) < 4.5 && z > -10;
    crowd(S, 60, -9, -10, 9, 10, { at: [0, -3], avoid: keep, real: 5, clips: ['nervous', 'idle', 'crossed'], stances: ['nervous', 'crossed', 'nervous', 'idle', 'behind'] });
    const troops = [[-4, 9], [4, 9], [-4.2, 4], [4.2, 4], [-4.2, -1], [4.2, -1], [-2, 11], [2, 11]];
    S.layer('troops', () => {}, { on: phase === 3 }); S.cam('troops', [-3, 3, -8], [0, 1, 8], 55);
    troops.forEach(([x, z], i) => S.extra('trooper', x, z, face(x, z, 0, -5), 'armed', { layer: 'troops', from: [0, 13], delay: i * 0.15 }));
    if (phase === 2) { S.start(0.5, -3.6, face(0.5, -3.6, -0.8, -5.4)); S.mark('a', -0.8, -5.4); S.mark('b', 1.4, -5.6, 0, { hold: 'orb' }); S.mark('doorIn', 0.5, 1.5); S.spot('q1', -1.3, -5.3, 1.5); S.spot('q2', -0.3, -5.5, 1.5); S.mark('door2', 1, 12.8, N, { to: 'door2In', pace: 3 }); S.mark('door2In', 1.8, 2.2); S.L.spots.door.pace = 3.2; S.cam('open', [3, 2, -0.5], [0, 1.4, -5], 45); }
    else { S.start(0.5, 6, N); S.mark('d', 1.8, 6.6); S.mark('a', -2, -5.6); S.mark('b', 1.2, -5.2, 0, { hold: 'orb' }); S.mark('c', 2.8, -5.8); S.mark('cross', 1.9, -3.6, 0.2, { fixed: true }); S.mark('close', 0.6, 0.5, N); S.cam('open', [-3, 2.2, 9], [1, 1.4, -5], 45); }
  }
  S.L.amb = 'hall'; S.L.camDist = 1.15; S.shadowR = 14;
}

export const INTERIORS = {
  ruan(S) {
    S.setMood('warm', { sunK: 0.8, exp: 1.4, fog: 0.015, sat: 0.8 }); S.style('home', 0.5);
    const r = S.room(8, 7, 3.3, { ...home, wall: 'wallpaper', wc: 0xb0a898 });
    wallPane(S, r, 'n', 5.5, 1, 2, 1.7, 0xc08060, 0.8, 0, 1);
    for (const s of [-1, 1]) S.k.box('fabric', 0x6a2a28, 1.5 + s * 1.25, 0.3, -3.4, 0.5, 2.7, 0.12);
    S.prop('wooddesk', 1.5, -2.6, PI); S.on('desklamp', 2.0, 0.785, -2.7, PI); S.on('books', 1.0, 0.785, -2.7); S.on('folder', 1.5, 0.79, -2.5, 0.2);
    S.prop('woodchair', 1.5, -1.9, PI, undefined, { solid: false }); S.extra('ruan', 1.5, -2.15, PI, 'sit', { slump: true }); S.solid(1.5, -2, 0.6, 0.6);
    S.spot('desk', 1.5, -2.2, 1.1, { r: 2.2 }); S.light(2, 1.5, -2.4, WARM, 5, 1, { p: 5 });
    S.against(r, 'w', 3.5, 'piano'); S.spot('piano', -3.4, 0, 1.1, { r: 2.4 });
    hung(S, r, 'n', 1.8, 1.8, 'mended', 1.5, 'painting', { frame: 0x8a6a30 }); S.wallPic(r, 'e', 1.5, 1.8, 'mended', 1.1, { frame: 0x8a6a30, v: 3 });
    S.against(r, 'e', 4, 'drawers'); item(S, 'pipes', 'piperack', 3.7, 0.9, 0.5, W);
    S.against(r, 'w', 1, 'bookcase'); S.against(r, 'w', 6, 'bookcase'); S.against(r, 'e', 6, 'bookcase');
    S.prop('armchair', -1.2, 1.2, 2.4, 0x4a3a30); S.flat('rug', -0.5, 0, 0.3, 3.6, 2.6);
    S.bulb(-0.5, 3.3, 0.3, WARM, { drop: 0.6, r: 7, p: 6, i: 0.7 }); motes(S, -3, 0.5, -3, 3, 2.8, 3);
    entry(S, r, 's', 5, { to: 0 }); S.start(1, 2.6, N); S.cam('open', [-2.8, 2.2, 2.8], [1.5, 1, -2], 48); S.L.surface = 'wood'; S.L.amb = 'house';
  },
  hut(S) {
    S.setMood('ember', { sunK: 1, exp: 1.5, fog: 0.012 }); S.style('rustic', 0.5);
    const r = S.room(6, 5.5, 3, { wall: 'planks', wc: 0xffffff, floor: 'planks', fc: 0xdddddd, ceil: 'planks', cc: 0xbbbbbb, trim: null });
    beams(S, r, 1.5);
    // the window looks out on Radar Peak
    S.k.panel(1.1, 0x1c2a48, 0.8, 1.1, -2.74, 1.8, 1.2); S.k.panel(1.1, 0x3a4a6a, 0.8, 1.1, -2.735, 1.8, 0.4);
    S.k.box('matte', 0x050608, 1.1, 1.1, -2.73, 0.9, 0.55, 0.01, { taper: 0.35 }); S.k.box('matte', 0x050608, 1.1, 1.62, -2.725, 0.04, 0.15, 0.01); S.k.ball('matte', 0x050608, 1.1, 1.8, -2.725, 0.16, { sy: 0.35, sz: 0.05 });
    for (let i = 0; i < 12; i++) S.k.box('matte', 0x050608, -0.05 + i * 0.155, 1.1, -2.728, 0.14, 0.2 + (i * 7 % 5) * 0.04, 0.01, { taper: 0.065 });
    for (const [x, y, w, h] of [[0.8, 1.06, 1.9, 0.07], [0.8, 2.27, 1.9, 0.07], [0.8, 1.68, 1.8, 0.04], [-0.12, 1.06, 0.07, 1.28], [1.72, 1.06, 0.07, 1.28], [0.8, 1.1, 0.04, 1.2]]) S.k.box('wood', 0x886644, x, y, -2.7, w, h, 0.08, { skip: '' });
    S.light(0.8, 1.8, -2, 0x6080c0, 5, 0.8, { p: 4 }); S.spot('window', 0.8, -2.6, 1.7, { look: [1.1, 1.7, -2.75] });
    S.prop('plankbed', -2.45, -1.5, 0, 0x5a6048); S.seat('bed', -2.3, -1.2, E, null);
    S.prop('woodtable', 1.6, -0.6); S.on('oilamp', 1.9, 0.775, -0.7); S.on('folder', 1.4, 0.78, -0.5, 0.2); S.on('mug', 1.2, 0.775, -0.8); S.on('book', 2.05, 0.775, -0.4, 0.5);
    S.light(1.9, 1.3, -0.7, 0xffa050, 7, 1.5, { p: 9, fl: 1 }); S.prop('stool', 1.5, 0.15, 0, undefined, { solid: false });
    S.cam('hold', [1.0, 1.75, 0.6], [1.5, 0.8, -0.6], 45);
    hung(S, r, 'e', 3.6, 1.6, 'topo', 0.8, 'map', {});
    S.prop('stove', 2.3, 1.9); fire(S, 2.3, 0.4, 2.2, 0.25, { r: 4, p: 4 }); S.prop('chest', -2.6, 1.4, E); S.on('thermos', -2.6, 0.65, 1.3); S.prop('bucket', -1.8, 2.3);
    entry(S, r, 's', 2.6, { to: 0 }); S.start(-0.4, 1.6, face(-0.4, 1.6, -2, -1.2));
    S.cam('open', [2.4, 2.2, 0.8], [-1.5, 1, -1], 50); S.L.surface = 'wood'; S.L.amb = 'house';
  },
  hq(S) {
    S.setMood('cold', { sunK: 1.2, sun: '#e8e0d0' }); S.style('office', 0.45);
    const r = S.room(7, 6, 3.2, sixties);
    S.prop('wooddesk', 0, -1.2); S.seat('desk', 0, -2.0, 0, 'woodchair'); S.mark('side', 1.6, -1.4);
    S.on('pistol', -0.3, 0.81, -1.1, 1.2, undefined, { rz: PI / 2, s: 1.2 }); S.on('book', 0.2, 0.785, -1.05, -0.3); S.on('folder', 0.45, 0.79, -1.3); S.on('rotary', -0.5, 0.785, -1.35); S.on('mug', 0.55, 0.785, -1.0);
    S.wallPic(r, 'n', 3.5, 2.6, 'banner', 4.5); S.wallPic(r, 'w', 3, 1.8, 'topo', 1.1, { frame: 0x4a3020 }); S.wallPic(r, 'e', 2, 1.8, 'dazibao', 2.4);
    for (let i = 0; i < 3; i++) S.against(r, 'n', 5.6 + i * 0.5, 'cabinet'); S.against(r, 'n', 0.9, 'oldshelf');
    wallPane(S, r, 'e', 4.5, 1.1, 1.6, 1.4, 0xc8d0d8, 0.9, 0, 0.8);
    S.prop('stove', -2.7, 2); S.bulb(0, 3.2, -0.8, 0xffe0b0, { drop: 0.7, r: 7, p: 10 });
    entry(S, r, 's', 3.5, { to: 0 }); S.start(0.3, 2.5, N); S.spot('front', 0, 0.3, 1.4, { r: 0.8, a: N }); S.cam('open', [2.8, 2.2, 2.4], [-0.3, 1.1, -1.2], 48);
  },
  cell(S) {
    S.setMood('dim', { fog: 0.03, sun: '#8090b0', exp: 1.7 }); S.style('ruin', 0.8);
    const r = S.room(5, 5.5, 3, { wall: 'block', wc: 0x8a8a84, floor: 'floor', fc: 0x777777, ceil: 'concrete', cc: 0x555555, trim: null });
    wallPane(S, r, 'n', 2.5, 2, 1, 0.6, 0x7088c0, 0.9, 0, 1.2); for (let i = 0; i < 5; i++) S.k.box('metal', 0x222222, -0.4 + i * 0.2, 2, -2.68, 0.03, 0.6, 0.03);
    S.against(r, 'w', 1.6, 'plankbed', 0x4a4a40); S.prop('stove', 1.9, -2.1, -0.6, undefined, { glow: 0 }); S.prop('bucket', 1.6, 1.6);
    S.prop('woodtable', 0.6, -0.4); for (let i = 0; i < 3; i++) item(S, 'doc' + (i + 1), 'folder', 0.2 + i * 0.4, 0.78 + i * 0.004, -0.4 + (i % 2) * 0.12, i * 0.3 - 0.3);
    S.prop('stool', 0.6, -1.1, 0, undefined, { solid: false });
    S.wallPic(r, 'e', 3, 1.6, 'tally', 0.8); S.bulb(0.4, 3, -0.3, 0xffc080, { drop: 0.6, r: 6, p: 8 });
    entry(S, r, 's', 3.5, { c: 0x3a3a38, to: 1.8, side: 0.6 }); S.start(-0.6, 0.6, 2.2);
    S.cam('open', [-2, 2.4, 2.3], [0.8, 0.8, -0.8], 52); S.L.camDist = 0.8;
  },
  heli(S) {
    S.setMood('office', { az: 100, el: 30, fog: 0.0004, cloud: 0.5, sunK: 2 }); S.style('none', 0.3);
    const r = S.room(2.6, 4.4, 2.1, { wall: 'steel', wc: 0x7a8068, floor: 'plate', fc: 0x777777, ceil: 'steel', cc: 0x6a7058, trim: null, holes: { w: [win(1.4, 0.7, 1.0, 1.6), win(3, 0.7, 1.0, 1.6)], e: [win(1.4, 0.7, 1.0, 1.6), win(3, 0.7, 1.0, 1.6)] } });
    for (let z = -2; z <= 2; z += 0.8) { for (const s of [-1, 1]) S.k.box('metal', 0x5a6048, s * 1.27, 0, z, 0.06, 2.1, 0.08); S.k.box('metal', 0x5a6048, 0, 2.02, z, 2.6, 0.08, 0.08, { skip: '' }); }
    for (const s of [-1, 1]) S.k.box('fabric', 0x5a5a40, s * 1.02, 0.38, 0, 0.5, 0.1, 3.6);
    S.k.box('satin', 0x2a2c28, 0, 0.6, -2.1, 2, 0.8, 0.2); S.pic('scope', -0.4, 1.05, -1.99, 0.5); S.pic('term', 0.4, 1.05, -1.99, 0.5);
    S.seat('start', -0.95, 0.2, E, null); S.seat('a', 0.95, -0.4, W, null); S.seat('b', 0.95, 0.9, W, null);
    S.spot('port', 1.3, -0.8, 1.3, { look: [30, -8, -10] });
    S.light(0, 1.6, 0, 0xfff0e0, 4, 0.8, { p: 3 }); cloudSea(S, -60, { lit: 0xffffff, dark: 0x8090b0, scale: 0.004, speed: 0.03, cover: 0.2 }); S.k.floor('matte', 0x8090a8, 0, -90, 0, 6000, 6000);
    S.L.tight = true; S.L.surface = 'metal'; S.L.amb = 'rotor'; S.cam('open', [0.3, 1.6, 2.0], [0, 1.1, -0.5], 60);
  },
  hallway(S) {
    S.setMood('cold', { sunK: 1.1, sun: '#f0e8d8' }); S.style('office', 0.4);
    const r = S.room(3.2, 12, 2.9, { wall: 'oldplaster', wc: 0xc8c8b8, floor: 'terrazzo', fc: 0x999999, ceil: 'plaster', cc: 0x999999, dado: 0x5a6a60, dadoM: 'plaster', dadoC: 0x8aa090 });
    S.door(r, 's', 1.6, 0x6a2a20, '502'); S.door(r, 'w', 4, 0x4a5a50, '501'); S.door(r, 'e', 7, 0x5a4a40, '503');
    S.stairs('concrete', 0x999999, 0, -3.5, -6, 3, 0, 1.6, { walk: false }); S.L.zones[0].z0 = -3.5;
    for (const z of [-1, 3.5]) S.bulb(0, 2.9, z, 0xfff0d8, { drop: 0.3, r: 7, p: 9 });
    S.wallPic(r, 'e', 10, 1.6, 'notes', 1.2, { frame: 0x444444 }); S.prop('bicycle', -1.3, 0.5, 0.05, 0x2a2a2a); S.k.box('metal', 0x888888, 1.55, 1.2, 1, 0.1, 0.6, 0.8);
    S.start(0, 5.2, N); S.mark('a', 0.2, 3.5); S.mark('b', -0.8, 2.6); S.mark('c', 0.9, 2.4); S.extra('major', -0.2, 1.6, 0, 'guard'); S.mark('exitFor', 0, -3, N);
    S.cam('open', [1.2, 2.2, 0.2], [0, 1.4, 4.5], 50);
  },
  command: S => commandRoom(S, false),
  command2: S => commandRoom(S, true),
  dingflat: S => dingFlat(S, false),
  dingflat2: S => dingFlat(S, true),
  wanghome(S) {
    S.setMood('warm', { sunK: 1.1 }); S.style('home', 0.15);
    const r = S.room(7, 6, 2.9, { ...home, holes: { e: [gap(2, 1.2, 2.2)] } });
    const d = S.room(3.4, 4, 2.9, { cx: 5.4, cz: -1, wall: 'plaster', wc: 0x6a5a58, floor: 'floortile', fc: 0x888888, ceil: 'plaster', cc: 0x555555, holes: { w: [gap(2, 1.2, 2.2)] } });
    S.zone(2.9, -1.55, 4.3, -0.45, 0, 0, 'z', { h: 2.2, room: true });
    S.against(d, 'n', 1.7, 'darkbench'); S.spot('darkroom', 5.0, -2.6, 1.1, { r: 2 });
    S.light(5.4, 2.2, -1, 0xff2010, 6, 1.6, { p: 10 }); S.k.ball(4, 0xff2010, 5.4, 2.8, -1, 0.08);
    // light box with the negatives
    S.k.box('satin', 0x222222, 7.05, 1.2, -0.8, 0.1, 0.7, 2.6, { skip: '' });
    for (let i = 0; i < 3; i++) { S.pic('neg', 6.99, 1.55, -1.65 + i * 0.85, 0.75, W, { v: i }); S.spot('n' + (i + 1), 6.9, -1.65 + i * 0.85, 1.55); }
    S.k.rod('matte', 0x999999, [4, 2.1, 0.6], [6.9, 2.1, 0.6], 0.005, 3); for (let i = 0; i < 7; i++) S.k.box('matte', 0xc8c0b0, 4.3 + i * 0.38, 1.85, 0.6, 0.2, 0.25, 0.005, { skip: '' });
    S.against(r, 'w', 3, 'sofa', 0x6a5040); S.prop('woodtable', -1.6, 0, E, undefined, { s: 0.7 }); S.on('camera', -1.6, 0.55, 0.1, 0.6); S.flat('rug', -1.6, 0, 0, 3, 2.2, E);
    S.against(r, 'n', 2, 'bookcase'); S.against(r, 'n', 3.3, 'bookcase'); wallPane(S, r, 'n', 5.5, 0.9, 2, 1.5, 0x50608a, 0.6, 0, 0.5);
    S.wallPic(r, 's', 5, 1.6, 'kids', 1.6); S.against(r, 's', 6.4, 'plant'); S.bulb(-0.5, 2.9, 0, WARM, { drop: 0.4, r: 8, p: 9 });
    entry(S, r, 's', 2.5, { to: 0 }); S.L.spots.door.to = 'doorIn'; S.L.spots.door.pace = 2.6; S.mark('doorIn', 4.6, -0.6, E);
    S.start(-0.5, 1.2, 2); S.cam('open', [-2.8, 2.2, 2.5], [3, 1.2, -1], 50); S.L.surface = 'wood'; S.L.amb = 'house';
  },
  villa: S => villa(S, false),
  crime: S => villa(S, true),
  wangnight(S) {
    S.setMood('dark', { sunK: 0.6, sun: '#7090d0', exp: 1.9 }); S.style('home', 0.15);
    const r = S.room(5.5, 5, 2.9, { ...home, wc: 0xa8b0b8 });
    wallPane(S, r, 'e', 2.5, 0.9, 2, 1.5, 0x5070c0, 0.8, 0.4, 1.4);
    S.against(r, 'n', 2.5, 'bed', 0x5a6a80); S.against(r, 'n', 1.1, 'nightstand'); S.against(r, 'n', 3.9, 'nightstand', undefined, 0.03, { glow: 0 });
    S.light(-1.65, 1.2, -2.1, 0xffa060, 4, 0.8, { p: 3 }); S.against(r, 'w', 3.5, 'wardrobe'); S.door(r, 's', 3.5);
    S.seat('start', 0.5, -0.9, E, null); S.L.seated = true;
    S.cam('open', [2.3, 1.8, 2], [0, 0.9, -1.2], 48); S.L.amb = 'house';
  },
  nanolab(S) {
    S.setMood('bright', { sunK: 1.4, exp: 1.1 }); S.style('clean', 0.1);
    const r = S.room(16, 16, 6, { wall: 'steel', wc: 0xc8ccd0, floor: 'epoxy', fc: 0x9aa4aa, ceil: 'ceiling', cc: 0xaaaaaa, trim: 0x5a6068 });
    const re = S.live('reactor', 'reactor', 0, 0, -2.5, 0, undefined, 1.25, { own: true }); S.solid(0, -2.5, 4.4, 4.4);
    S.layer('running', k => { for (let i = 0; i < 3; i++) k.cyl(3, 0x40c8ff, 0, 1.3 + i * 0.8, -2.5, 1.66, 0.06, { n: 32, open: true }); }, { on: true });
    const L = S.light(0, 2.5, 0.2, 0x40c8ff, 10, 1.4, { p: 25 });
    S.tick((dt, t, cam, fx) => { const v = S.lv('running'); L.k = 1.4 * v; re.obj.userData.mat.userData.u.uGlow.value.x = 0.1 + v * (2 + Math.sin(t * 6) * 0.5); if (fx && v > 0.05) { fx.beam(0, 5.2, -2.5, 0, 6, -2.5, 0.5, 0x40c8ff, v); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; fx.sprite(Math.sin(a) * 1.95, 2, -2.5 + Math.cos(a) * 1.95, 0.6, 0x40c8ff, v * 0.8); } } });
    S.flat('hazard', 0, 0, 0.4, 6, 0.4); S.flat('hazard', 0, 0, -5.4, 6, 0.4);
    S.prop('redkey', 1.2, 1.6, -0.4); S.spot('press', 1.2, 1.6, 1.0);
    for (let i = 0; i < 3; i++) { S.against(r, 'w', 4 + i * 2, 'console'); S.against(r, 'e', 3 + i * 0.8, 'rack'); }
    S.against(r, 'n', 3, 'gastanks'); S.against(r, 'n', 5, 'gastanks'); S.prop('tank', 5.5, -5.5, 2, undefined, { s: 0.8 });
    S.against(r, 'e', 10, 'workbench'); S.workstation(-4.5, 4.5, 2.6, { screen: 'monitor' });
    item(S, 'phone', 'rotary', 7.3, 0.93, 2, W, undefined, { r: 2.4 });
    S.wallPic(r, 'n', 8, 3.6, 'screen', 4, { frame: 0x222222 }); S.wallPlate(r, 's', 8, 3.5, 'NANOMATERIALS', 4, { bg: null, fg: '#2a4a6a', wide: 6 });
    S.lamps(r, 3, 3, 0xf0f6ff, { w: 1.6, d: 0.5, p: 20 }); S.pipes(-8, 5.5, -7.6, 8, -7.6);
    S.extra('wanglab', -6.6, -2, W, 'idle2');
    entry(S, r, 's', 12, { c: 0x8899aa, to: 0 });
    S.start(0.4, 3.2, N); S.mark('a', -1.4, 2.4); S.cam('open', [6, 3.5, 6.5], [0, 2, -2], 50); S.L.amb = 'hum';
  },
  yeflat: S => yeFlat(S, false),
  yeeve: S => yeFlat(S, true),
  miyunlab(S) {
    S.setMood('dim', { fog: 0.015, sun: '#90a8c0' }); S.style('office', 0.25);
    const r = S.room(10, 8, 3.2, { ...office, wc: 0x9aa0a4 });
    S.wallPic(r, 'n', 5, 2, 'waveg', 3.6, { frame: 0x111111 });
    S.layer('wave', () => S.pic('waver', 0, 2, -3.94, 3.6));
    const L = S.light(0, 2, -3, 0x50ff80, 7, 1, { p: 8 }); S.tick((dt, t) => { const v = S.lv('wave'); L.c.setRGB(0.3 + v * 0.7, 1 - v * 0.7, 0.5 - v * 0.25); L.k = 1 + v * Math.sin(t * 9) * 0.3; });
    S.cam('code', [0.6, 1.7, 0.2], [0, 1.9, -4], 45);
    S.prop('console', -3.2, -3.4); S.prop('console', 3.2, -3.4); S.spot('wmap', -3.2, -3.2, 1.3); S.spot('planck', 3.2, -3.2, 1.3);
    S.workstation(4.5, 0.8, W); S.spot('urumqi', 4.6, 0.7, 1.1); S.workstation(-4.5, 0.5, E); S.workstation(-4.5, 2.3, E);
    for (let i = 0; i < 3; i++) S.against(r, 'e', 6.2 + i * 0.65, 'rack');
    S.wallPic(r, 's', 2.5, 1.7, 'stars', 1.4, { frame: 0x222222 }); S.wallPic(r, 'w', 1.8, 1.7, 'white', 2, { frame: 0x888888 });
    S.lamp(0, 3.2, 0.5, COOL, { r: 8, p: 8, i: 0.7 }); S.light(-3.2, 1.5, -2.6, 0x60a0ff, 4, 0.8, { p: 4 }); S.light(3.2, 1.5, -2.6, 0x60a0ff, 4, 0.8, { p: 4 });
    entry(S, r, 's', 7, { to: 0 }); S.start(0.8, 1.2, N); S.mark('a', -0.9, 0.2); S.cam('open', [3.5, 2.5, 3.4], [-0.5, 1.4, -2], 50); S.L.amb = 'hum';
  },
  diner(S) {
    S.setMood('warm', { sunK: 1.3, sun: '#fff0d8' }); S.style('office', 0.45);
    const r = S.room(8, 7, 3.1, { wall: 'tile', wc: 0xd8d8cc, floor: 'floortile', fc: 0x999088, ceil: 'plaster', cc: 0x999999 });
    S.prop('table', 0, 0); S.on('meal', 0, 0.76, 0, E, undefined, { s: 1.3 });
    S.seat('start', 0, 0.95, N, 'stool'); S.seat('a', 0, -0.95, 0, 'stool');
    for (const [x, z, b] of [[-2.6, 1.6, 'civm'], [2.6, 1.6, 'civf'], [2.6, -1.2, 'civm2'], [-2.6, -0.8, null]]) { S.prop('table', x, z, 0, undefined, { s: 0.95 }); S.prop('stool', x, z + 0.8); S.prop('stool', x, z - 0.8); if (b) { S.extra(b, x, z - 0.55, 0, 'sit'); S.on('meal', x, 0.725, z, x); } }
    S.prop('counter', -1.5, -2.6); smoke(S, -0.7, 1.4, -2.6, { col: 0xdddddd, a: 0.2, rate: 5 }); S.extra('civm', -2, -3.2, 0, 'idle');
    S.wallPic(r, 'n', 2.5, 2.3, 'menu', 3); S.wallPic(r, 'w', 3.5, 1.9, 'land', 1.5, { frame: 0x8a1a14, v: 7 });
    wallPane(S, r, 'e', 3.5, 1, 4, 1.5, 0xffe8c8, 1.1, 0, 1.2);
    S.lamps(r, 2, 2, 0xfff0d8, { r: 7, p: 9 }); S.door(r, 's', 4, 0x6a6a60);
    S.cam('open', [3.3, 2.2, 3], [0, 1, -0.5], 48); S.L.amb = 'canteen';
  },
  precinct(S) {
    S.setMood('dim', { fog: 0.015, sun: '#b0c8c0' }); S.style('office', 0.45);
    const r = S.room(9, 8, 3.1, { ...office, wc: 0xa8aca4, dado: 0x3a4a6a, dadoM: 'plaster', dadoC: 0x7088a8 });
    S.prop('desk', 0, -0.8); S.clutter(0.3, 0.76, -0.8, 4, 0.6); S.on('desklamp', -0.6, 0.76, -1, 0.5); S.on('mug', 0.1, 0.76, -0.6); S.on('thermos', 0.65, 0.76, -1.05);
    S.light(-0.5, 1.5, -0.8, WARM, 6, 1.3, { p: 8 });
    S.seat('a', 0, -1.6, 0, 'officechair'); S.seat('b', -0.6, 0.3, N + 0.2, 'chair'); S.seat('start', 1.5, 0.6, -2.2, 'chair'); S.L.seated = true;
    S.workstation(3.9, -1.5, W); S.seat('c', 3.15, -1.6, W + 1.2, null); S.light(3.6, 1.4, -1.6, 0x70a0ff, 4, 0.8, { p: 4 });
    S.workstation(-3.9, -1.5, E); S.workstation(-3.9, 1, E);
    S.wallPic(r, 'n', 4.5, 1.8, 'frenzy', 3.2, { frame: 0x444444 }); S.wallPic(r, 'n', 1.5, 2.3, 'clock', 0.5);
    for (let i = 0; i < 4; i++) S.against(r, 'n', 6.8 + i * 0.5, 'cabinet');
    wallPane(S, r, 'e', 5.5, 1.1, 2.2, 1.4, 0x30406a, 0.6, 0.5, 0.5);
    S.lamp(0, 3.1, 0, TUBE, { r: 8, p: 8, i: 0.7 }); S.lamp(-3, 3.1, 2, TUBE, { r: 5, p: 4, i: 0.4, fl: 1 });
    S.door(r, 's', 4.5, 0x4a5560); S.cam('open', [-3.2, 2.3, 3.2], [0.5, 1, -0.8], 48);
  },
  cafe(S) {
    S.setMood('warm', { sunK: 1, exp: 1.4 }); S.style('home', 0.2);
    const r = S.room(9, 8, 3.3, { ...home, wall: 'brick', wc: 0xc8b0a0, floor: 'wood', fc: 0x998877 });
    beams(S, r, 1.8);
    S.prop('longtable', 0, 0);
    const at = [['a', -1.3, -1.5, E], ['b', 1.3, -1.5, W], ['c', 1.3, 0, W], ['d', -1.3, 0, E], ['e', -1.3, 1.5, E], ['start', 1.3, 1.5, W]];
    for (const [n, x, z, a] of at) { S.seat(n, x, z, a, 'woodchair'); S.on('mug', x * 0.4, 0.775, z); }
    S.L.seated = true;
    
    entry(S, r, 'n', 6.5, { c: 0x3a2a20, to: 0 }); S.L.spots.door.to = 'doorIn'; S.mark('doorIn', 0.3, -3.2, 0);
    for (const z of [-1.2, 0, 1.2]) S.bulb(0, 3.3, z, WARM, { drop: 1.1, r: 6, p: 7 });
    wallPane(S, r, 'w', 4, 0.8, 4, 1.8, 0x40507a, 0.6, 0, 0.5);
    S.against(r, 'e', 2, 'bookcase'); S.against(r, 'e', 3.3, 'bookcase'); S.wallPic(r, 'e', 6, 1.8, 'ink', 0.6); S.wallPic(r, 'n', 2, 1.8, 'art', 1.3, { frame: 0x111111, v: 9 });
    S.against(r, 's', 1, 'plant'); S.against(r, 's', 8, 'plant'); S.against(r, 's', 4.5, 'drawers'); S.on('teapot', 0, 0.9, 3.7);
    S.cam('open', [3.6, 2.4, 3.4], [0, 0.9, -0.8], 50); S.L.surface = 'wood'; S.L.amb = 'house';
  },
  canteen: S => canteen(S, 1),
  canteen2: S => canteen(S, 2),
  canteen3: S => canteen(S, 3),
  interrog(S) {
    const watch = S.scene.who === 'wang';
    S.setMood('dim', { fog: 0.02, sun: '#b0c0d0', exp: 1.6 }); S.style('clean', 0.35);
    const r = S.room(6, 6, 3, { wall: 'concrete', wc: 0x8a8e90, floor: 'floor', fc: 0x777a7c, ceil: 'concrete', cc: 0x555555, trim: null, holes: watch ? { e: [win(3, 3.4, 0.9, 2.3)] } : {} });
    S.prop('table', 0, 0); S.on('folder', 0.2, 0.765, 0.2, 0.3); S.on('mug', -0.3, 0.76, -0.2); S.k.box('satin', 0x111111, 0.5, 0.76, 0, 0.12, 0.04, 0.08);
    if (!watch) S.spot('press', 0.2, 0.2, 0.8); S.seat(watch ? 'b' : 'start', 0, -1.0, 0, 'chair'); S.seat('a', 0, 1.0, N, 'chair');
    S.lamp(0, 3, 0, 0xe0ecff, { w: 1.2, d: 0.4, r: 6, p: 12 }); S.door(r, 'w', 4.5, 0x4a5058);
    if (!watch) S.cam('press', [1.6, 1.9, 0.9], [0.1, 1.0, -0.4], 42);
    if (watch) {
      const o = S.room(4, 6, 3, { cx: 5.2, wall: 'concrete', wc: 0x5a5e60, floor: 'carpet', fc: 0x444444, ceil: 'concrete', cc: 0x333333, trim: null, open: 'w' });
      S.prop('desk', 3.8, 0, E); S.on('monitor', 3.7, 0.76, 0.5, E); S.light(4.5, 1.6, 0.5, 0x6080c0, 5, 0.8, { p: 4 });
      S.start(4.9, -0.6, W); S.mark('c', 5.0, 0.9, W); S.L.seated = true; S.observe = true;
      S.cam('open', [6.8, 2, 2.2], [0, 1.1, -0.3], 45);
    } else { S.k.panel('mirror', 0x8899aa, 2.99, 0.9, 0, 3.4, 1.4, W); S.cam('open', [2.5, 2.3, 2.5], [0, 1, -0.3], 48); }
  },
  reunion(S) {
    S.setMood('warm', { sunK: 1.2, sat: 0.85 }); S.style('home', 0.2);
    const r = S.room(8, 7, 3.3, { ...home, wc: 0xd8d0b8, floor: 'carpet', fc: 0x7a3a30 });
    wallPane(S, r, 'w', 3.5, 0.9, 3, 1.8, 0xd8d0c0, 0.9, 0, 1); for (const s of [-1, 1]) S.k.box('fabric', 0x8a7a50, -3.9, 0.1, s * 1.8, 0.15, 3, 0.6);
    S.against(r, 'n', 4, 'sofa', 0xc8c0a8); S.prop('woodtable', 0, -1.7, 0, undefined, { s: 0.7 }); S.on('teapot', 0, 0.55, -1.8);
    S.seat('a', -0.5, -2.95, 0, null); S.seat('b', 2.2, -1.6, W - 0.4, 'armchair', { c: 0xc8c0a8 }); S.prop('armchair', -2.2, -1.6, E + 0.4, 0xc8c0a8);
    S.wallPic(r, 'n', 4, 2, 'ink', 0.6); S.wallPic(r, 'n', 3, 2, 'callig', 0.45); S.wallPic(r, 'n', 5, 2, 'callig', 0.45, { v: 2 });
    S.against(r, 'e', 2, 'bookcase'); S.against(r, 'e', 3.3, 'bookcase'); S.against(r, 'n', 0.8, 'plant'); S.against(r, 'n', 7.2, 'floorlamp');
    S.bulb(0, 3.3, -0.5, WARM, { drop: 0.5, r: 8, p: 9 }); entry(S, r, 'e', 5.6, { to: 0 });
    S.start(3, 2.3, W); S.spot('front', 0, 0.2, 1.4, { r: 1, a: N }); S.cam('open', [-3.2, 2.2, 2.8], [0.5, 1, -1.8], 48); S.L.surface = 'soft'; S.L.amb = 'house';
  },
  eto(S) {
    S.setMood('cold', { sunK: 1, fog: 0.012 }); S.style('office', 0.3);
    const r = S.room(11, 9, 3.4, { ...office, wc: 0x9aa0a4, floor: 'floor' });
    hung(S, r, 'n', 2.5, 1.7, 'faction', 1.5, 'adv', { frame: 0x7a1410, v: 1 }); hung(S, r, 'n', 5.5, 1.7, 'faction', 1.5, 'red', { frame: 0x1c3a6a, v: 2 }); hung(S, r, 'n', 8.5, 1.7, 'faction', 1.5, 'surv', { frame: 0x2a5a3a, v: 3 });
    [['ADVENTISTS', 2.5, '#7a1410'], ['REDEMPTIONISTS', 5.5, '#1c3a6a'], ['SURVIVORS', 8.5, '#2a5a3a']].forEach(([t, at, bg]) => S.wallPlate(r, 'n', at, 2.95, t, 1.8, { bg, fg: '#eee', wide: 6 }));
    S.wallPic(r, 'n', 4, 1.7, 'notes', 1.2); S.wallPic(r, 'n', 7, 1.7, 'notes', 1.2, { v: 2 });
    S.prop('desk', 4.9, 0.5, W); S.on('monitor', 5.05, 0.76, 0.3, W); item(S, 'game', 'vsuit', 4.8, 0.76, 0.9, W); S.wallPic(r, 'e', 5, 1.9, 'game', 1, { frame: 0x111111 });
    S.wallPic(r, 'w', 4.5, 1.9, 'world', 4, { frame: 0x111111 }); S.light(-4.5, 2, 0, 0x70a0ff, 6, 0.8, { p: 6 });
    S.prop('table', 0, 0.5); S.clutter(0, 0.76, 0.5, 6, 1.3); S.prop('officechair', 0.3, 1.4, PI, undefined, { solid: false });
    S.lamps(r, 2, 2, COOL, { p: 10 }); entry(S, r, 's', 8, { to: 0 });
    S.start(1.5, 3.2, N); S.mark('a', -1.6, 1.6); S.cam('open', [-4.5, 2.6, 4], [1, 1.3, -2], 50);
  },
};
