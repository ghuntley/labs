// The rooms the story spends longest in, each built and furnished for its own scene.
import { PI, N, E, W, face, gap, frame, item, orrery, shaft, motes, smoke, crowd, CIV, rng, THREE } from './common.js';
import { room, hole, walls, tone, cornice, wainscot, dado, casing, recess, drape, windowIn, picture, tile, monitor, videoWall, sheet, pinned, sheets, girders, duct, cableTray, cable, pendant, batten, flush, sconce, rel, sitter, station, shelving, spines, bookwall, doorway, way, plate, rug, fill } from './interiors_kit.js';
import { floorMark, wallMark } from '../gfx/marks.js';

const WARM = 0xffc890, COOL = 0xd8e8ff, TUBE = 0xe4f0e8;
const on = (S, n, x, y, z, a = 0, c, o) => S.on(n, x, y, z, a, c, o);
const put = (S, n, x, z, a = 0, c, o) => S.prop(n, x, z, a, c, o);
// A board on an easel.
const easel = (S, x, z, a, kind, v = 0) => { put(S, 'ineasel', x, z, a, undefined, { solid: false }); S.solid(x, z, 0.7, 0.6); const [X, Z] = rel(x, z, a, 0, 0.035); picture(S, kind, X, 1.36, Z, 0.9, a, { mount: 'none', v, h: 1.2 }); };
// A volume of lit air under a lamp.
const pool = (S, x, y, z, w, c, gain = 0.03, d = w) => (S.beams ||= []).push([[x - w / 2, y, z - d / 2], [w, 0, 0], [0, 0, d], [0, -y, 0], c, gain]);

// ---------------------------------------------------------------- Battle Command Center
// A military meeting hall taken over in a hurry: tables pushed together, machines on the floor, cables everywhere.
export function commandRoom(S, late) {
  S.setMood('cold', { sunK: 0.75, exp: 1.45, fog: 0.008, amb: 0.65, wet: 0.06 }); S.style('works', 0.2); S.beams = [];
  const k = S.k, R = rng(late ? 31 : 4), quiet = S.sceneId === 'bugs';
  const bays = [2.2, 6.2, 10.2];
  const r = room(S, 14, 16, 4.2, { wall: 'plaster', wc: 0xa8aaa4, floor: 'terrazzo', fc: 0x8a8a86, ceil: 'concrete', cc: 0x6a6c6c, trim: null, own: { wear: 0.25 },
    holes: { n: [hole(7, 6.4, 0.75, 3.85)], w: bays.map(t => hole(t, 2.4, 1.1, 3.3)), e: [hole(4.2, 6.4, 0, 3.0)] } });
  const F = walls(S, r);
  dado(S, r, 0x56645e, { h: 1.05, line: 0x3a2a20 }); wainscot(S, r, { h: 1.0, c: 0x7a5a44, sides: 'n' });
  girders(S, r, [-3.8, 0.2, 4.2], { w: 0.4, d: 0.5, mat: 'concrete', c: 0x8a8c88 });
  girders(S, r, [-3.6, 3.6], { axis: 'z', w: 0.25, d: 0.3, mat: 'concrete', c: 0x80827e });
  for (const t of [4.2, 8.2, 12.2]) { F.w.box('plaster', 0x9a9c96, t - 0.25, t + 0.25, 0, 3.7, 0.22); F.w.box('satin', 0x56645e, t - 0.26, t + 0.26, 0, 1.05, 0.23); }
  for (const t of [0.6, 8.2, 12.2]) { F.e.box('plaster', 0x9a9c96, t - 0.25, t + 0.25, 0, 3.7, 0.22); F.e.box('satin', 0x56645e, t - 0.26, t + 0.26, 0, 1.05, 0.23); }
  duct(S, -4.6, -8, -4.6, 8, 3.3, { top: 4.2, mat: 'satin', c: 0x7a7e80 }); cableTray(S, 6.3, -8, 6.3, 8, 3.4, 4.2); cableTray(S, -2.6, -8, -2.6, 8, 3.5, 4.2);

  // the screen wall, sunk into a dark surround
  recess(S, r, 'n', 7, 6.4, 0.75, 3.85, 0.35, { wall: 'satin', wc: 0x1a1c20, floor: 'satin', fc: 0x1a1c20, ceil: 'satin', cc: 0x1a1c20 });
  picture(S, late ? 'canal' : 'world', 0, 2.3, -8.3, late ? 5.3 : 6.0, 0, { mount: 'none' });
  F.n.box('walnut', 0x6a4a38, 3.5, 10.5, 0, 0.75, 0.5); F.n.box('satin', 0x222428, 3.45, 10.55, 0.72, 0.04, 0.55); F.n.solid(3.5, 10.5, 0.5, 0.75);
  for (const s of [-1, 1]) { F.n.box('walnut', 0x5a4030, 7 + s * 3.3 - 0.1, 7 + s * 3.3 + 0.1, 0.75, 3.2, 0.12); }
  F.n.box('walnut', 0x5a4030, 3.6, 10.4, 3.85, 0.2, 0.12);
  for (let i = 0; i < 4; i++) on(S, i % 2 ? 'infiles' : 'inbinders', -2.4 + i * 1.6, 0.76, -7.75, R.range(-0.2, 0.2));
  S.light(0, 2.4, -6.6, late ? 0x90c0b0 : 0x70a0ff, 8, 1, { p: 10 });
  videoWall(S, -5.2, 1.35, -8, 0, 3, 3, { w: 0.72, h: 0.54, seed: 1 }); videoWall(S, 5.2, 1.35, -8, 0, 3, 3, { w: 0.72, h: 0.54, seed: 6 });
  
  frame(S, 'proj', 0, 2.3, -7.9, 2.6, 1.5);

  // tall windows behind heavy curtains and half-drawn blinds
  bays.forEach((t, i) => windowIn(S, r, 'w', t, 2.4, 1.1, 3.3, 'citynight', { style: 'alu', blinds: [0.55, 0.8, 0.4][i], blindC: 0x9a9c98, curtain: 0x4a3a34, cw: 0.6, pelmet: 0x5a4030, shift: i * 3, light: i === 1 ? 0.6 : 0, lc: 0x6080c0, shaft: i === 1 ? 0 : 0.6, gain: 1.2 }));
  // a side bay of operators behind a glazed partition
  recess(S, r, 'e', 4.2, 6.4, 0, 3.0, 2.6, { wall: 'plaster', wc: 0x8a9090, floor: 'lino', fc: 0x707878, ceil: 'ceiling', cc: 0x808080 }, B => {
    for (let i = 0; i < 3; i++) { const [x, z] = B.P(1.1 + i * 2.1, 0.5); station(S, x, z, W, { i: i * 4 + 2, two: true, who: quiet ? null : ['major', 'civf', 'agent'][i], seed: i + 20 }); }
    const [x, z] = B.P(3.2, 0); videoWall(S, x, 1.75, z, W, 6, 1, { w: 0.8, h: 0.6, seed: 3 });
    batten(S, 8.3, 3.0, -3.8, COOL, { alongZ: true, len: 3, r: 5, i: 0.7, p: 5 });
  });
  if (!S.dry) {
    F.e.box('satin', 0x3a4044, 1.0, 7.4, 0, 0.9, 0.1, -0.1, { skip: 'b' }); F.e.box('satin', 0x2a2e32, 1.0, 7.4, 0.9, 0.05, 0.2, -0.12, { skip: '' });
    for (let i = 0; i <= 4; i++) F.e.box('metal', 0x8a8e90, 1.0 + i * 1.6 - 0.03, 1.0 + i * 1.6 + 0.03, 0.9, 2.1, 0.08, -0.1, { skip: 'tb' });
    F.e.box('metal', 0x8a8e90, 1.0, 7.4, 2.4, 0.05, 0.08, -0.1, { skip: '' });
  }

  // the table
  if (late) put(S, 'longtable', 0, -0.5);
  else { for (let i = 0; i < 3; i++) put(S, 'inmeet', (i - 1) * 0.012, -2.25 + i * 1.75, i === 1 ? 0.008 : 0, undefined, { solid: false }); S.solid(0, -0.5, 1.4, 5.0); }
  const top = late ? 0.78 : 0.77, sx = late ? 1.12 : 1.06;
  const seats = [[-sx, -2.4, E], [sx, -2.4, W], [-sx, -1.1, E], [sx, -1.1, W], [-sx, 0.2, E], [sx, 0.2, W], [-sx, 1.5, E], [sx, 1.5, W]];
  const named = late ? { 0: 'b', 1: 'c', 3: 'a', 4: 'start' } : { 0: 'c', 1: 'd', 3: 'b', 5: 'a', 6: 'seat' };
  const others = late ? ['major', 'cop', 'major', 'agent', 'major'] : ['major', 'agent', 'cop', 'civm', 'astro'];
  seats.forEach(([x, z, a], i) => {
    const s = Math.sign(x), story = !late && i === 6;
    if (named[i]) S.seat(named[i], x, z, a, 'officechair');
    else if (!quiet && (late || i % 3 !== 2)) sitter(S, others[i % 5], x, z, a, 'officechair');
    else put(S, 'officechair', x + s * 0.15, z, a + R.range(-0.4, 0.4), undefined, { solid: false });
    on(S, 'inteajar', s * 0.42, top, z + 0.36, R() * 6);
    if (late) { on(S, 'innameplate', s * 0.25, top, z, a + PI); on(S, 'folder', s * 0.55, top + 0.002, z, a); if (i % 2 === 0) on(S, 'inmic', s * 0.3, top, z - 0.3, a + PI); }
    else if (!story) {
      sheet(S, i, s * 0.52, top + 0.003, z - 0.05, a + R.range(-0.3, 0.3)); sheet(S, i + 3, s * 0.5, top + 0.005, z + 0.08, a + R.range(-0.5, 0.5));
      if (i === 2 || i === 7) on(S, 'laptop', s * 0.42, top, z - 0.1, a + PI); else if (i % 2) on(S, 'folder', s * 0.5, top + 0.008, z, a + 0.2);
    }
  });
  S.seat('head', 0, -3.5, 0, 'officechair'); on(S, 'inteajar', 0.3, top, -2.85); on(S, 'folder', -0.3, top + 0.004, -2.8, 0.2);
  if (late) { on(S, 'inashtray', 0.1, top, -1.0, 0.5, undefined, { s: 1.3 }); on(S, 'inmic', 0, top, -2.6, PI); }
  else {
    on(S, 'inashtray', 0.05, top, -1.7); on(S, 'inashtray', -0.05, top, 0.6, 2); on(S, 'innoodles', 0.05, top, -0.4, 1.2); on(S, 'papers', 0.1, top, -2.3, 1.4); on(S, 'papers', -0.1, top, 1.1, 0.3); on(S, 'rotary', -0.1, top, 1.95, 0.4);
    sheets(S, 10, -0.2, -2.6, 0.2, 1.8, top + 0.002, 5, 0xc8c4bc);
    item(S, 'list', 'folder', -0.5, top + 0.008, 1.4, 0.2); item(S, 'note', 'birchbook', -0.45, top + 0.012, 0.95, -0.3);
  }
  if (late) { item(S, 'list', null, -0.5, 0.785, 1.4); item(S, 'note', null, -0.45, 0.79, 0.9); }

  // work along the walls
  station(S, -6.3, -5.8, E, { i: 1, crt: !late, who: quiet ? null : 'major', seed: 1 }); station(S, -6.3, -1.8, E, { i: 4, two: true, seed: 2 }); station(S, -6.3, 2.2, E, { i: 7, crt: !late, who: quiet || late ? null : 'civm2', seed: 3 });
  F.w.pic('frenzy', 13.9, 1.9, 3.0, { c: 0x55585c, f: 0.04 });
  F.w.pic('sign', 13.9, 3.05, 2.4, { v: 0, c: 0x8a7040, mat: 'metal', f: 0.03 });
  for (let i = 0; i < 4; i++) F.e.prop('rack', 9.2 + i * 0.68);
  F.e.prop('inprinter', 12.9); F.e.prop('incooler', 13.7);
  // a second rank of chairs for the larger council
  if (late) {
    rug(S, 0, -0.5, 7.6, 6.2, E, { c: 0x4a3c3c });
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = s * 2.35, z = -1.75 + i * 1.3, a = (s > 0 ? W : E) + s * 0.12; if (!quiet && (i + (s > 0 ? 1 : 0)) % 3 !== 2) sitter(S, ['major', 'agent', 'major', 'cop', 'major'][(i + (s > 0 ? 2 : 0)) % 5], x, z, a, 'chair'); else put(S, 'chair', x, z, a, undefined, { solid: false }); }
    // a briefing lectern beside the screen
    if (!S.dry) k.at(1.9, 0, -5.6, -0.3, () => { k.box('walnut', 0x6a4a38, 0, 0, 0, 0.6, 1.05, 0.45); k.box('walnut', 0x7a5a44, 0, 1.05, 0, 0.75, 0.05, 0.55, { rx: -0.2, skip: '' }); k.box('metal', 0xa08040, 0, 0.6, 0.23, 0.3, 0.2, 0.01, { skip: 'k' }); });
    on(S, 'inmic', 1.95, 1.1, -5.6, PI - 0.3);
  }

  // projector screens at odd angles, machines and cases on the floor
  const scr = (x, z, a, kind, v = 0) => { put(S, 'inprojscreen', x, z, a, undefined, { solid: false }); S.solid(x, z, 0.8, 0.8); const [X, Z] = rel(x, z, a, 0, 0.03); picture(S, kind, X, 1.75, Z, 1.86, a, { mount: 'none', v, h: 1.16 }); };
  scr(-3.6, -5.6, 0.6, late ? 'orbitmap' : 'screen'); scr(3.7, -5.7, -0.55, late ? 'world' : 'orbitmap', late ? 1 : 0);
  if (!late) {
    put(S, 'inprojcart', -2.6, -4.3, 0.6 + PI, undefined, { solid: false });
    put(S, 'inserver', 4.6, -2.6, -1.3); put(S, 'inserver', 4.8, -1.6, -1.7); on(S, 'intower', 4.3, 0, -0.9, -1.2); on(S, 'intower', 4.6, 0, -0.6, -1.9);
    put(S, 'inserver', -4.4, -0.2, 1.4); put(S, 'inwhiteboard', -3.9, 3.3, 2.2); { const [X, Z] = rel(-3.9, 3.3, 2.2, 0, 0.02); picture(S, 'white', X, 1.4, Z, 1.7, 2.2, { mount: 'none' }); }
    put(S, 'inflightcase', -5.6, 6.6, 0.3); put(S, 'inflightcase', -4.6, 7.0, -0.2); put(S, 'inreel', 3.6, 4.4, 0.8);
    const C = [0x141414, 0x2a3a58, 0x6a6040, 0x55585c, 0x141414, 0x4a2a24];
    [[[4.4, -2.4], [2.5, -1.9], [0.6, -1.4]], [[4.5, -1.6], [2.6, -0.4], [0.6, 0.2]], [[-4.3, -0.2], [-2.5, -0.1], [-0.6, -0.4]], [[-4.3, 0], [-2.6, 1.2], [-0.5, 1.8]],
      [[-6, -5.5], [-4.8, -4], [-4.4, -0.4]], [[3.6, 4.4], [2.4, 3.4], [0.5, 2]], [[6.4, 2], [5, 0.5], [4.7, -1.4]], [[-2.6, -4.3], [-1.5, -4.6], [-0.3, -3]], [[6.8, -1], [5.6, -2.2], [4.8, -2.6]]].forEach((p, i) => { cable(S, p, C[i % 6], { seed: i }); if (i % 2 === 0) cable(S, p.map(([x, z]) => [x + 0.08, z + 0.1]), C[(i + 2) % 6], { seed: i + 40, r: 0.009 }); });
    sheets(S, 6, 3.4, -3.4, 5.4, 0, 0.006, 9); sheets(S, 4, -5.6, -1, -3.6, 1.4, 0.006, 10);
    // a side table of files and a second cluster of machines
    put(S, 'desk', -3.6, -2.6, E + 0.2); on(S, 'infiles', -3.6, 0.76, -3.1, 0.3); on(S, 'inbinders', -3.7, 0.76, -2.2, E + 0.2); on(S, 'thermos', -3.4, 0.76, -2.6);
    put(S, 'incarton', -4.4, -4.0, 0.4); on(S, 'infiles', -2.2, 0, -3.6, 0.5);
  } else {
    put(S, 'inflightcase', -4.8, 5.4, 0.1); put(S, 'inflightcase', -4.8, 6.2, 0);
    for (const s of [-1, 1]) put(S, 'inficus', s * 3.9, -7.4, s);
    // flags of the assembled forces, kept to plain colours
    [[0xa01818, 0xe0b020], [0x1c2c6a, 0xc8c8c8], [0x20306a, 0xb02020], [0xd8d8d8, 0x2a4a9a], [0x2a6a3a, 0xd8d8d8]].forEach(([c, c2], i) => {
      const x = 4.2 + i * 0.55, z = 7.4; if (S.dry) return;
      k.cyl('metal', 0xb09050, x, 0, z, 0.16, 0.05, { r2: 0.1 }); k.cyl('metal', 0xb09050, x, 0, z, 0.015, 2.5); k.ball('metal', 0xc0a050, x, 2.52, z, 0.035);
      k.at(x, 0, z, PI, () => { drape(S, 0.16, 1.2, 0.03, 0.3, 1.2, c, { fold: 0.1, depth: 0.04, seed: i }); drape(S, 0.16, 1.2, 0.035, 0.3, 0.4, c2, { fold: 0.1, depth: 0.04, seed: i }); });
    });
    S.solid(5.3, 7.4, 2.8, 0.5);
  }
  // back of the room
  way(S, r, 's', 10, { w: 1.8, h: 2.4, double: true, c: 0x5a4030, trim: 0x3a2a20, to: 0, transom: 0.5 });
  F.s.pic('exit', 10, 3.25, 0.6, { mount: 'screen', f: 0.02 });
  F.s.prop('inaircon', 12.6); F.s.prop('incoatrack', 8.2, 0x4a5040, 0.2); for (let i = 0; i < 5; i++) F.s.prop('cabinet', 1.2 + i * 0.5);
  F.s.pic('clock', 5.5, 3.0, 0.6, { mount: 'none' }); F.s.pic('notes', 5.5, 1.8, 2.6, { c: 0x5a4030 });
  F.e.hang('incctv', 15.6, 3.4); F.w.hang('incctv', 0.4, 3.4);

  // light: a warm pool over the table, cooler spill elsewhere
  for (const z of [-2.2, -0.5, 1.2]) batten(S, 0, 4.2, z, 0xffe8cc, { alongZ: true, len: 1.5, drop: 0.9, r: 7, p: 9, i: z === -0.5 ? 0.6 : 0.9 });
  pool(S, 0, 3.2, -0.5, 1.6, 0xffe0c0, 0.025, 4.5);
  batten(S, -5.6, 4.2, -1.8, COOL, { alongZ: true, drop: 0.8, r: 6, p: 6, i: 0.7 }); batten(S, -5.6, 4.2, 2.2, COOL, { alongZ: true, drop: 0.8, i: 0 });
  batten(S, 5.4, 4.2, 2.4, COOL, { alongZ: true, drop: 0.8, r: 6, p: 6, i: 0.6 }); batten(S, 0, 4.2, 6.2, COOL, { drop: 0.8, on: false });
  
  if (!late) smoke(S, 0.05, 0.9, 0.6, { size: 0.06, rate: 1.2, col: 0xaaaaaa, a: 0.06, life: 4, up: 0.3 });
  if (late) S.L.seated = true; else S.start(2.5, 6.5, N);
  S.cam('open', [5, 3.0, 6.5], [0, 1.1, -2], 50); S.L.amb = 'hum';
}

// ---------------------------------------------------------------- Ding Yi's flat
// Bought three months ago and never finished. The emptiness is the point.
export function dingFlat(S, late) {
  S.setMood(late ? 'dim' : 'office', late ? { sun: '#8090b8', sunK: 0.6, fog: 0.01, exp: 1.6 } : { az: 200, el: 50, sun: '#ffd8b0', cloud: 0.3, sunK: 1.4, amb: 0.7, exp: 1.12 }); S.style('home', late ? 0.35 : 0.1);
  const k = S.k, R = rng(5);
  const r = room(S, 11, 9, 3.1, { wall: 'plaster', wc: 0xd8d4cc, floor: 'floor', fc: 0xc0b4a4, ceil: 'concrete', cc: 0xa8a49c, trim: null, own: { wear: late ? 0.4 : 0.3 },
    holes: { n: [hole(5.5, 7, 0.12, 2.75)], e: [hole(6.8, 1.1, 0, 2.2)], w: [hole(1.5, 2.2, 0, 2.5)] } });
  const F = walls(S, r);
  // bare structure: a downstand beam, a boxed column, conduit left showing on the slab
  girders(S, r, [-3.6], { w: 0.35, d: 0.4, mat: 'concrete', c: 0x9a9894 });
  k.box('concrete', 0x9a9894, 5.25, 0, -4.25, 0.5, 3.1, 0.5); k.box('concrete', 0x9a9894, -5.25, 0, 4.25, 0.5, 3.1, 0.5);
  if (!S.dry) {
    for (const [x0, z0, x1, z1] of [[-2.5, 0, -2.5, 4.5], [-2.5, 0, 2.4, 0], [2.4, 0, 2.4, 1.2], [-2.5, 2.5, 5.5, 2.5], [0, 0, 0, -2.4]]) k.rod('satin', 0xb8b4ac, [x0, 3.085, z0], [x1, 3.085, z1], 0.012, 5);
    for (const [x, z] of [[-2.5, 0], [2.4, 1.2], [0, -2.4], [2.5, 2.5], [-2.5, 2.5]]) k.cyl('satin', 0xd0d0c8, x, 3.05, z, 0.06, 0.05);
    // patches of filler and a chased-in run of wiring
    for (const [s, t, y, w, h] of [['w', 7.2, 0.4, 1.4, 1.6], ['e', 1.2, 1.2, 1.0, 1.1], ['s', 6.5, 0.2, 2.2, 1.3], ['s', 9.3, 1.5, 1.2, 0.9], ['w', 3.0, 1.8, 0.5, 0.7]]) F[s].box('plaster', 0xc4c0b8, t - w / 2, t + w / 2, y, h, 0.004, 0, { flat: true });
    for (const [s, t] of [['w', 6.3], ['s', 4.6], ['e', 8.2]]) { F[s].box('plaster', 0xb0aca4, t - 0.03, t + 0.03, 0.3, 2.8, 0.006, 0, { flat: true }); F[s].box('satin', 0x2a5aa0, t - 0.045, t + 0.045, 0.26, 0.09, 0.012); F[s].at(t, () => { for (const [c, o] of [[0xb02020, -0.02], [0x2040b0, 0], [0xc0b020, 0.02]]) k.rod('satin', c, [o, 0.3, 0.01], [o * 3, 0.2, 0.12], 0.004, 3); }); }
    F.s.box('satin', 0xd8d8d4, 3.5, 3.9, 1.7, 0.3, 0.08); F.s.box('glass', 0x303438, 3.55, 3.85, 1.78, 0.14, 0.01, 0.08);
  }
  // floor-to-ceiling glazing onto a narrow balcony
  windowIn(S, r, 'n', 5.5, 7, 0.12, 2.75, late ? 'citynight' : 'city', { style: 'alu', bays: 5, depth: 1.5, sill: null, sun: !late, far: 14, span: 16, lift: 0.5, gain: late ? 1.3 : 1.1, reveal: 0x9a9894, revealM: 'concrete', lc: 0x5068a8, shaft: late ? 0.5 : true, light: late ? 0.7 : 0 });
  if (!S.dry) {
    k.box('metal', 0x8a8e90, 0, 1.1, -5.75, 7, 0.05, 0.06, { skip: '' }); for (let i = 0; i <= 28; i++) k.box('metal', 0x6a6e70, -3.5 + i * 0.25, 0.12, -5.75, 0.02, 1.0, 0.02, { skip: 'tb' });
    // the sliding doors stand in the wall plane
    for (let i = 0; i <= 4; i++) k.box('metal', 0x4a4c50, -3.5 + i * 1.75, 0.12, -4.6, 0.06, 2.63, 0.1, { skip: 'tb' });
    k.box('metal', 0x4a4c50, 0, 0.12, -4.6, 7, 0.06, 0.14); k.box('metal', 0x4a4c50, 0, 2.69, -4.6, 7, 0.06, 0.14, { skip: '' });
    k.rod('metal', 0x999999, [-3.8, 2.95, -4.35], [3.8, 2.95, -4.35], 0.012, 6); // a curtain track with nothing on it
  }
  if (!late) S.daylight(0, 2, -3, 0xffe0c0, 9, 1);

  // an unfinished kitchen through one opening, a dark bedroom through the other
  recess(S, r, 'w', 1.5, 2.2, 0, 2.5, 2.4, { wall: 'tile', wc: 0xc8c8c4, floor: 'floortile', fc: 0x8a8a88, ceil: 'concrete' }, B => {
    B.box('satin', 0xd8d6d0, 0, 2.2, 0.1, 0.72, 0.58); B.box('satin', 0x2a2a2c, 0, 2.2, 0.82, 0.04, 0.62); B.box('satin', 0x333333, 0, 2.2, 0, 0.1, 0.52);
    for (let i = 0; i < 4; i++) B.box('satin', 0x888888, 0.55 * i + 0.545, 0.55 * i + 0.555, 0.12, 0.68, 0.005, 0.58);
    B.box('satin', 0xd8d6d0, 0, 1.2, 1.5, 0.7, 0.34); B.box('metal', 0x999999, 1.35, 2.1, 1.6, 0.12, 0.45); B.box('metal', 0x999999, 1.6, 1.85, 1.72, 0.78, 0.25);
    const [x, z] = B.P(0.6, 0.3); on(S, 'incarton', x, 0.86, z, 0.3, undefined, { s: 0.7 }); const [x2, z2] = B.P(1.2, 0.35); on(S, 'innoodles', x2, 0.86, z2, 1);
    const [lx, lz] = B.P(1.1, 1.2); pendant(S, lx, 2.5, lz, 0.3, 0xe8f0ff, { kind: 'bare', r: 4, i: late ? 0.5 : 0.3, p: 3 });
  });
  recess(S, r, 'e', 6.8, 1.1, 0, 2.2, 3.0, { wall: 'plaster', wc: 0x9a9894, floor: 'floor', fc: 0x808080, ceil: 'concrete', cc: 0x707070 }, B => {
    const [x, z] = B.P(0.55, 1.1); on(S, 'inmattress', x, 0, z, E, 0x5a6a80, { s: 0.75 }); const [x2, z2] = B.P(0.3, 0.25); on(S, 'insuitcase', x2, 0, z2, W);
    B.light(0.55, 1.8, 1.5, late ? 0x6070a0 : 0xffe0c0, 3, 0.5, { p: 3, quiet: true });
  });
  casing(S, r, 'e', 6.8, 1.1, 2.2, { c: 0xb8b4ac, wd: 0.05 });

  const spots = [[2.4, 1.2, 0], [0, -2.4, 0], [2.4, 1.2, 0], [0.4, 0, 0.5]];
  const T = S.live('table', 'pooltable', 2.4, 0, 1.2, 0); S.table = { x: 2.4, z: 1.2, a: 0 };
  const solid = S.solid(2.4, 1.2, 2.4, 1.3);
  // the lamp over the cloth goes wherever the table does
  const lamp = late ? pendant(S, 2.4, 3.1, 1.2, 1.0, WARM, { kind: 'cone', shade: 0x1e4a30, s: 1.5, r: 7, p: 12, i: 1.2 }) : S.light(2.4, 2.6, 1.2, 0xffe8d0, 7, 1.4, { p: 12, quiet: true });
  S.tick((dt, t, cam, fx, g) => {
    const B = g?.beat; let i = 0;
    if (B?.k === 'pool') i = B.table; else if (g) i = Math.max(0, g.scene.beats.slice(0, g.index).filter(b => b.k === 'pool').length - 1);
    const [x, z, a] = spots[i] || spots[0]; Object.assign(S.table, { x, z, a }); T.obj.position.set(x, 0, z); T.obj.rotation.y = a; lamp.x = x; lamp.z = z; Object.assign(solid, { x, z, c: Math.cos(a), s: Math.sin(a) });
  });

  // the few things he owns
  F.w.prop('sofa', 4.5, 0x4a4e54); S.seat('sofa', -4.95, 0, E, null);
  if (!S.dry) k.at(-3.5, 0, 0, 0.06, () => { k.box('matte', 0x9a7c58, 0, 0, 0, 0.5, 0.42, 0.7); k.box('satin', 0xa89068, 0, 0.42, 0, 0.07, 0.003, 0.705); for (const s of [-1, 1]) k.box('satin', 0xa89068, 0, 0.3, s * 0.351, 0.07, 0.12, 0.003); k.box('matte', 0x5a4630, 0, 0.33, -0.352, 0.12, 0.03, 0.004); k.box('matte', 0xc8c4b8, 0.252, 0.15, 0.1, 0.003, 0.1, 0.14); });
  S.solid(-3.5, 0, 0.5, 0.7);
  on(S, 'inbrandy', -3.5, 0.423, -0.12, 0.4); on(S, 'inashtray', -3.45, 0.423, 0.22); on(S, 'inempties', -4.7, 0, 1.55, 1);
  put(S, 'intv', -3.3, -2.9, face(-3.3, -2.9, -4.9, 0), undefined, { glow: late ? 0.6 : 0.5 });
  if (late) S.light(-3.6, 1.2, -2.3, 0x6080ff, 4, 0.8, { p: 4 });
  S.mark('table', 1.2, -0.3, 0.6); S.mark('a', 0.6, 1.4);
  pendant(S, -2.5, 3.05, 0, 0.6, WARM, { kind: 'bare', r: 7, p: 6, i: late ? 0.5 : 0.6 });
  // moving in, abandoned halfway
  put(S, 'inmoving', -4.75, 3.3, E + 0.1); put(S, 'incarton', -4.0, 3.9, 0.5); on(S, 'books', -4.3, 0, 2.3, 0.7); on(S, 'books', -5.1, 0, 2.0, 2);
  put(S, 'inmoving', 4.3, -4.1, 0.05); put(S, 'inladder', 5.0, -3.0, 0.4); put(S, 'inpaint', 3.6, -4.0, 0.3);
  F.e.pic('white', 3.5, 1.6, 2.6, { mount: 'board' });
  for (let i = 0; i < 6; i++) { const [x, z] = F.e.P(5.05 + (i % 3) * 0.27, 0); pinned(S, i % 2 ? 5 : 3, x, 1.85 - (i / 3 | 0) * 0.38, z, W, 1.1, R.range(-0.08, 0.08)); }
  for (let i = 0; i < 5; i++) on(S, 'books', 5.2 - (i % 2) * 0.08, 0, -2.0 + i * 0.4 + (i > 2 ? 0.6 : 0), i * 1.3);
  F.s.hang('incuerack', 8.5, 0.1, undefined, 0.08);
  put(S, 'inbeercrate', -4.9, -1.6, 1.6);
  way(S, r, 's', 2.5, { c: 0x4a3a34, trim: 0x2a2422, kind: 'steel', to: 2, side: 1 });
  on(S, 'inbriefcase', -1.9, 0, 4.3, 0.2);
  if (late) {
    for (const [x, z, a] of [[1.7, 0.95, 0.3], [2.6, 1.4, 2], [3.2, 1.0, 4]]) on(S, 'inempties', x, 0.8, z, a);
    on(S, 'inbrandy', 2.2, 0.8, 1.45, 1); on(S, 'inempties', 0.2, 0, 2.8, 2); on(S, 'inempties', 3.9, 0, 2.2, 5); on(S, 'inbeercrate', 1.4, 0, 2.5, 0.6);
    sheets(S, 22, -3, -3, 4, 3, 0.006, 4);
    S.start(-0.6, 0.6, face(-0.6, 0.6, 0.6, 1.4)); S.L.spots.doorIn.x = -1.8; S.L.spots.doorIn.z = 2; S.spot('out', -3, 3.6, 1.4, { r: 1.2 });
  } else S.start(-2.2, 2.2, face(-2.2, 2.2, -4.7, 0));
  S.cam('open', [4.6, 2.4, 3.8], [-2, 0.8, -0.5], 50); S.L.surface = 'hard'; S.L.amb = 'house';
}

// ---------------------------------------------------------------- Ye Wenjie's flat
// An old professor's home in a university compound: books, a wooden sofa, the neighbours' children's things.
export function yeFlat(S, eve) {
  S.setMood(eve ? 'warm' : 'office', eve ? { sunK: 0.7, exp: 1.45, amb: 0.65, sat: 0.95 } : { az: 250, el: 28, sun: '#ffe8c8', wet: 0 }); S.style('home', 0.25);
  const k = S.k, R = rng(8);
  const r = room(S, 7, 6, 2.9, { wall: 'plaster', wc: 0xd6ccb6, floor: 'terrazzo', fc: 0xa8a090, ceil: 'plaster', cc: 0xc8c0b0, trim: 0x4a3424, own: { wear: 0.25 },
    holes: { w: [hole(2.6, 2.4, 0.85, 2.45)], e: [gap(3, 1.1, 2.15)], s: [hole(3.9, 1.4, 0, 2.2)] } });
  const F = walls(S, r);
  cornice(S, r, 0xd0c8b8, 0.8); girders(S, r, [1.2], { axis: 'z', w: 0.24, d: 0.26, mat: 'plaster', c: 0xc8c0b0 });
  wainscot(S, r, { h: 0.95, c: 0x8a6448, every: 0.7 });
  if (!S.dry) for (const s of [-1, 1]) { k.box('matte', 0x5a4a40, 0, 0, s * 2.55, 6.1, 0.004, 0.06, { skip: 'b' }); k.box('matte', 0x5a4a40, s * 3.05, 0, 0, 0.06, 0.004, 5.16, { skip: 'b' }); }

  windowIn(S, r, 'w', 2.6, 2.4, 0.85, 2.45, eve ? 'compoundnight' : 'compound', { style: 'paint', bays: 4, rows: 2, depth: 0.4, sun: !eve, curtain: 0x7a8a78, tie: 0.38, cw: 0.6, net: eve ? 0.5 : 0.22, radiator: 0xb0aca0, far: 8, span: 9, light: eve ? 0.5 : 0, lc: 0x5068a8, shaft: eve ? 0.4 : true, gain: eve ? 1.4 : 1.1 });
  if (!eve) S.daylight(-2.5, 1.8, -0.4, 0xfff0d8, 7, 1);
  for (const [t, s] of [[1.9, 1], [3.3, 0.8]]) { const [x, z] = F.w.P(t, -0.12); on(S, 'inpothos', x, 0.855, z, t, undefined, { s }); }

  // seating
  F.n.prop('insofa', 3.5, 0x7a5a48, 0.08); put(S, 'inteatable', 0, -1.35);
  on(S, 'teapot', -0.15, 0.47, -1.38, 0.3); on(S, eve ? 'inreading' : 'infruit', 0.3, 0.47, -1.4, eve ? 0.4 : 0, undefined, eve ? { s: 0.8 } : {});
  rug(S, 0, -1.3, 2.8, 1.86, 0, { v: 0, c: 0xc0b8b0 });
  F.n.prop('inbookcase', 1.0, undefined, 0.05); F.n.prop('inbookcase', 6.0, undefined, 0.05);
  F.n.pic('land', 3.5, 1.9, 1.5, { v: 5, c: 0x4a3020, f: 0.06, passe: 0.05 });
  put(S, 'inarmchair', 1.75, -0.75, -2.0, 0x5a6a58, { solid: !eve });
  // a reading lamp and side table between sofa and chair
  put(S, 'inlampstand', 1.4, -2.65, 0, undefined, { glow: eve ? 1.6 : 0.5 });
  if (eve) S.light(1.3, 1.3, -2.3, 0xffb870, 5, 1.1, { p: 6 });

  // the kitchen, glimpsed past a half curtain
  recess(S, r, 's', 3.9, 1.4, 0, 2.2, 2.2, { wall: 'tile', wc: 0xd8d8cc, floor: 'floortile', fc: 0x9a9488, ceil: 'plaster', cc: 0xb0b0a8 }, B => {
    B.box('tile', 0xc8ccc4, 0, 1.4, 0, 0.8, 0.55); B.box('satin', 0x6a6a68, 0, 1.4, 0.8, 0.04, 0.6);
    B.box('wood', 0x8a6a48, 0.1, 1.3, 1.5, 0.03, 0.25);
    const at = (t, o) => B.P(t, o); let [x, z] = at(0.4, 0.3);
    if (!S.dry) {
      k.cyl('gloss', 0xb02a20, x, 0.84, z, 0.16, 0.12, { r2: 0.22, n: 16 }); k.ball('matte', 0x5a8a3a, x, 0.95, z, 0.15, { sy: 0.5 });
      [x, z] = at(1.05, 0.3); k.box('satin', 0x222222, x, 0.84, z, 0.56, 0.08, 0.4); k.cyl('metal', 0x333333, x - 0.12, 0.92, z, 0.08, 0.1, { r2: 0.2, n: 16 }); k.cyl('metal', 0xb0b0b0, x + 0.17, 0.92, z, 0.1, 0.16, { n: 12 });
      for (let i = 0; i < 6; i++) { [x, z] = at(0.22 + i * 0.19, 0.12); k.cyl('gloss', [0x8a2a20, 0xd8d0b0, 0x3a5a3a, 0xc8a040, 0xeeeeee, 0x4a3020][i], x, 1.53, z, 0.05, 0.12 + (i % 3) * 0.04, { n: 10 }); }
    }
    [x, z] = at(0.75, 1.1); pendant(S, x, 2.2, z, 0.15, 0xf0f4e8, { kind: 'globe', s: 0.7, r: 4, i: eve ? 0.6 : 0.4, p: 3 });
  });
  casing(S, r, 's', 3.9, 1.4, 2.2, { c: 0x6a4a30 });
  F.s.at(3.9, () => drape(S, -0.35, 0.9, -0.1, 0.7, 1.28, 0x6a7a9a, { fold: 0.12, depth: 0.03 }));
  on(S, 'inveg', 1.0, 0, 2.7, 0.5);
  way(S, r, 's', 1.2, { c: 0x6a3a28, trim: 0x4a3424, kind: 'gate', to: 0, transom: 0.35 });
  plate(S, F.s, 2.0); F.s.prop('inshoerack', 2.55, undefined, 0.05);
  F.s.prop('insideboard', 5.85, undefined, 0.05);
  F.w.prop('incrttv', 5.0, undefined, 0.06); F.w.pic('callig', 5.0, 1.95, 0.42, { mount: 'scroll' });
  put(S, 'infan', -2.9, 0.95, 1.9);
  F.e.pic('clock', 1.2, 2.25, 0.38, { mount: 'none' }); F.e.pic('calendar', 1.2, 1.55, 0.4, { mount: 'none' });
  F.e.pic('kids', 4.75, 1.35, 1.3, { c: 0x8a6a48, f: 0.03 });
  casing(S, r, 'e', 3, 1.1, 2.15, { c: 0x6a4a30 }); plate(S, F.e, 2.2);
  // where the neighbours' children play
  if (!eve) { on(S, 'intoys', 0.6, 0, 1.2, 0.4, undefined, { s: 1.3 }); on(S, 'inkidstool', -0.1, 0, 1.5, 0.3, 0xb85a48); on(S, 'inkidstool', 1.2, 0, 0.8, 1.1, 0x5a7a98); }
  else { on(S, 'inkidstool', 3.2, 0, 1.9, 0.2, 0xa84a3a); on(S, 'inkidstool', 3.2, 0.27, 1.9, 0.5, 0x4a6a90); on(S, 'intoys', 2.7, 0, 1.6, 1.2); on(S, 'inslippers', 1.0, 0.01, -1.9, 0.3); }
  put(S, 'inficus', -1.45, -2.6, 1, undefined, { s: 0.85 });
  flush(S, -0.6, 2.9, 0, eve ? 0xffd0a0 : 0xfff0e0, { rad: 0.28, r: 7, p: eve ? 6 : 4, i: eve ? 0.8 : 0.7 });

  // Yang Dong's room, lined with strips of bark like a ranger's hut
  S.zone(2.9, -0.5, 4.3, 0.5, 0, 0, 'z', { h: 2.15, room: true });
  const q = room(S, 4.4, 4.6, 2.7, { cx: 5.9, cz: 0, wall: 'bark', wc: 0xa89888, floor: 'planks', fc: 0xb0a090, ceil: 'planks', cc: 0x8a7a6a, trim: null, own: { wear: 0 }, holes: { w: [gap(2.3, 1.1, 2.15)], e: [hole(3.3, 1.0, 1.1, 2.1)] } });
  const G = walls(S, q);
  if (!S.dry) for (const s of 'nswe') for (const [a, b] of G[s].runs(0, 2.7)) for (let t = a; t < b - 0.05;) {
    const w = Math.min(b - t, R.range(0.16, 0.34)), pale = R() < 0.25, g = R.range(0.7, 1.2);
    G[s].box(pale ? 'planks' : 'bark', pale ? tone(0xc8b8a0, g) : tone(0xa89888, g), t, t + w - 0.015, 0, 2.7 - R.range(0, 0.15), R.range(0.02, 0.07), 0, k.lo ? { raw: true } : {});
    t += w; if (k.lo) t += 0.3;
  }
  if (!S.dry) {
    for (let i = 0; i < 6; i++) k.rod('bark', 0x8a7868, [3.7, 2.6, -2.0 + i * 0.8], [8.1, 2.6, -2.0 + i * 0.8 + 0.05], 0.08, 8);
    for (const [x, z] of [[3.82, -2.18], [7.98, -2.18], [3.82, 2.18], [7.98, 2.18]]) k.cyl('bark', 0x8a7868, x, 0, z, 0.11, 2.7);
    // bundles of sedge hung to dry
    for (let i = 0; i < 5; i++) { const x = 4.4 + i * 0.22; k.cyl('matte', 0xa89058, x, 1.95 - (i % 2) * 0.1, 2.15, 0.09, 0.5, { r2: 0.02, n: 7 }); k.rod('matte', 0x4a3a28, [x, 2.4, 2.15], [x, 2.6, 2.05], 0.005, 3); }
  }
  windowIn(S, q, 'e', 3.3, 1.0, 1.1, 2.1, eve ? 'compoundnight' : 'garden', { style: 'wood', bays: 2, rows: 2, sill: 0x6a4a30, reveal: 0x6a5a48, revealM: 'planks', shift: -3, shaft: eve ? 0 : 0.8, lc: 0xffe8c8, light: eve ? 0 : 1.2, lr: 5 });
  put(S, 'inbirchbed', 7.0, -1.65, -PI / 2);
  put(S, 'stumpdesk', 6.6, 1.75, PI); on(S, 'instump', 6.6, 0, 1.0); on(S, 'instump', 5.3, 0, 1.75, 1); on(S, 'instump', 7.6, 0, 0.2, 2, undefined, { s: 0.9 });
  S.solid(5.3, 1.75, 0.4, 0.4); S.solid(7.6, 0.2, 0.4, 0.4);
  on(S, 'desklamp', 7.15, 0.765, 1.8, PI - 0.4); S.light(7, 1.4, 1.4, WARM, 5, 1, { p: 5 });
  G.n.pic('photo', 2, 1.6, 0.5, { c: 0x3a2414, f: 0.045, off: 0.07 });
  put(S, 'infirewood', 4.4, -1.95, 0.1, undefined, { s: 0.9 });
  pendant(S, 5.9, 2.7, 0, 0.35, WARM, { kind: 'bare', r: 6, p: eve ? 6 : 14, i: 1 });
  
  on(S, 'books', 7.6, 0.4, 0.2, 0.6); on(S, 'inquilt', 6.4, 0.52, -1.65, 1.4, undefined, { s: 0.9 });
  // a shelf of poles over the desk
  if (!S.dry) { k.box('planks', 0x9a8468, 5.2, 1.5, 2.1, 1.4, 0.04, 0.26, { skip: '' }); k.at(5.2, 0, 2.1, PI, () => spines(S, -0.6, 0.2, 1.54, 0, { h: 0.25, d: 0.18, seed: 77 })); }
  on(S, 'inpothos', 4.8, 1.54, 2.08, 1, undefined, { s: 0.8 });
  if (eve) {
    S.seat('a', -0.4, -2.5, 0, null); S.seat('start', 1.75, -0.75, -2.0, null); S.L.seated = true;
    S.cam('open', [-2.8, 1.8, 2.2], [0.6, 1, -1.5], 48);
  } else {
    S.start(-1.8, 1.6, face(-1.8, 1.6, -0.6, 0.4)); S.mark('a', -0.6, 0.4);
    S.spot('room', 5.2, 0, 1.4, { r: 1.2 }); S.mark('doorway', 3.0, 0, E, { to: 'doorwayIn' }); S.mark('doorwayIn', 4.3, -0.2);
    S.spot('photo', 5.7, -2.2, 1.6); item(S, 'notebook', 'birchbook', 6.2, 0.77, 1.72, 0.3); S.spot('desk', 6.7, 1.7, 0.6);
    S.cam('open', [3, 2.2, 2.5], [-1.5, 1.2, 0.3], 52);
  }
  S.L.amb = 'house';
}

// ---------------------------------------------------------------- the derelict canteen
// Staff canteen of a chemical works that has moved away. The rebels have brought their own lamps.
export function canteen(S, phase) {
  S.setMood('dim', { fog: 0.012, sun: '#a8b8d8', sunK: 0.9, exp: 1.7, wet: 0.12 }); S.style('ruin', 0.8); S.beams = [];
  const k = S.k, R = rng(8), H = 7;
  const zs = [-9, -3, 3, 9], wins = [3, 8.5, 14, 19.5, 25], hatch = [5.5, 9.2, 12.8, 16.5];
  const r = room(S, 22, 28, H, { wall: 'oldplaster', wc: 0xa8a498, floor: 'floor', fc: 0x8a8884, ceil: 'concrete', cc: 0x5a5a58, trim: null, own: { wear: 0.85, stock: ['debris', 'debris', 'planks'], n: 14 },
    holes: { w: wins.map(t => hole(t, 3.2, 3.0, 5.8)), e: wins.map(t => hole(t, 3.2, 3.0, 5.8)), n: hatch.map(t => hole(t, 2.6, 1.0, 2.5)) } });
  const F = walls(S, r);
  dado(S, r, 0x7a948a, { h: 1.6, mat: 'tile', line: 0x2e4a40 });
  wins.forEach((t, i) => { for (const s of 'we') windowIn(S, r, s, t, 3.2, 3.0, 5.8, 'works', { style: 'steel', bays: 6, rows: 5, depth: 0.5, broken: 0.3, shift: i * 2.3 + (s === 'e' ? 5 : 0), far: 10, span: 14, lift: -1, gain: 1.5, sill: 0x77756e, lc: 0x6880b8, shaft: s === 'w' && i % 2 === 0 ? 1.3 : i === 1 ? 0.8 : 0 }); });
  S.light(0, 4.5, 8, 0x90a0c8, 12, 0.8, { p: 16, quiet: true });
  if (!S.dry) {
    // terrazzo borders inlaid in the floor, and years of grime
    for (const s of [-1, 1]) { k.box('matte', 0x3e3c38, s * 5.6, 0, 0, 0.18, 0.004, 26, { skip: 'bfklr' }); k.box('matte', 0x3e3c38, s * 5.3, 0, 0, 0.05, 0.004, 26, { skip: 'bfklr' }); }
    for (const z of zs) k.box('matte', 0x3e3c38, 0, 0, z, 21, 0.005, 0.12, { skip: 'bfklr' });
    const M = rng(40);
    for (let i = 0; i < 46 * Math.max(0.4, S.dens); i++) floorMark(k, M.pick(['dirt', 'dirt', 'damp', 'crack2', 'soot', 'chips', 'oil']), M.range(-10, 10), 0.006 + i * 0.0001, M.range(-12, 13), M.range(1.5, 4), undefined, M() * 6, M.range(0.4, 0.8));
    for (let i = 0; i < 16; i++) { const s = i % 2 ? 1 : -1; wallMark(k, M.pick(['leak', 'damp', 'crack', 'soot']), s * 11, 2.3, M.range(-13, 13), 2.2, 1.3, s > 0 ? W : E, 0.7); }
    for (const x of [-9.8, -3.6, 3.6, 9.8]) wallMark(k, M.pick(['leak', 'damp', 'soot']), x, 5.6, -14, 1.6, 2.6, 0, 0.6);
    for (const z of zs) for (const x of [-6.5, 6.5]) wallMark(k, 'dirt', x - Math.sign(x) * 0.37, 0.8, z, 0.7, 1.4, x > 0 ? W : E, 0.8);
  }

  // frame of columns, haunched beams and roof ribs
  for (const z of zs) for (const x of [-6.5, 6.5]) {
    S.box('concrete', 0x8a8884, x, 0, z, 0.7, H, 0.7, { solid: true });
    if (S.dry) continue;
    k.box('tile', 0x7a948a, x, 0, z, 0.73, 1.6, 0.73, { skip: 'bt' }); k.box('satin', 0x2e4a40, x, 1.6, z, 0.75, 0.05, 0.75, { skip: 'tb' });
    k.box('concrete', 0x7a7874, x, 5.7, z, 0.7, 0.6, 0.7, { taper: -0.45, taperZ: 0, skip: 'tb' });
    if (R() < 0.7) { const s = -Math.sign(x); for (let i = 0; i < 3; i++) pinned(S, 1 + i * 3, x + s * 0.352, 2.1 + (i % 2) * 0.1, z + (i - 1) * 0.2, s > 0 ? E : W, 0.9, R.range(-0.1, 0.1), 0x8a8474); }
  }
  girders(S, r, zs, { w: 0.45, d: 0.75, mat: 'concrete', c: 0x70706c });
  girders(S, r, [-6.5, 6.5], { axis: 'z', w: 0.4, d: 0.6, mat: 'concrete', c: 0x6a6a66 });
  if (!S.dry) {
    for (let x = -10; x <= 10; x += 1.25) if (Math.abs(Math.abs(x) - 6.25) > 0.1) k.box('concrete', 0x62625e, x, H - 0.25, 0, 0.14, 0.25, 28, { skip: 'tfk', raw: true });
    for (const z of zs) for (const s of 'we') { F[s].box('concrete', 0x84827c, z + 14 - 0.35, z + 14 + 0.35, 0, H, 0.35); F[s].box('tile', 0x7a948a, z + 14 - 0.36, z + 14 + 0.36, 0, 1.6, 0.365); }
    // heating mains and a dead ventilation duct
    for (const [y, rr, c] of [[2.3, 0.09, 0x6a6a64], [2.6, 0.06, 0x7a4a3a]]) for (const s of [-1, 1]) k.rod('satin', c, [s * 10.5, y, -14], [s * 10.5, y, 14], rr, 8);
    duct(S, 8.8, -14, 8.8, 6, 5.9, { w: 0.9, h: 0.6, c: 0x6a6c6a, top: H });
    k.box('metal', 0x6a6c6a, 8.8, 4.6, 6.9, 0.9, 0.6, 2.2, { rx: 0.75, skip: '' });
  }
  for (const t of wins) for (const s of 'we') F[s].hang('inradiator', t, 0, 0x8a8a80, 0.12, { s: 1.5 });
  for (const [x, z] of [[-3.2, -6], [3.2, -6], [-3.2, 6], [3.2, 6], [-3.2, 0], [3.2, 0]]) on(S, 'incefan', x, H - 1.6, z, x + z, undefined, { s: 1.6, ...(x === 3.2 && z === 6 ? { rz: 0.5, y: H - 1.9 } : {}) });
  if (!S.dry) for (const [x, z] of [[-3.2, -6], [3.2, -6], [-3.2, 6], [-3.2, 0], [3.2, 0]]) k.rod('metal', 0x555555, [x, H - 0.35, z], [x, H, z], 0.02, 4);

  // serving hatches into a dark kitchen
  recess(S, r, 'n', 11, 14, 0, 3.2, 3.5, { wall: 'tile', wc: 0x8a8c84, floor: 'floortile', fc: 0x666660, ceil: 'concrete', cc: 0x444444 }, B => {
    B.box('tile', 0x9a9c94, 0.5, 13.5, 0, 0.85, 0.8); B.box('metal', 0x777777, 3, 11, 2.0, 0.5, 1.1); B.box('metal', 0x666666, 6.5, 7.5, 2.5, 0.7, 0.8);
    for (let i = 0; i < 4; i++) { const [x, z] = B.P(3.8 + i * 2.1, 0.4); k.cyl('metal', 0x6a6a68, x, 0.85, z, 0.38, 0.5, { n: 14 }); }
    const [x, z] = B.P(9, 2.2); on(S, 'insteamer', x, 0, z, 0.3);
    B.light(7, 2.5, 2, 0x7088a0, 8, 0.7, { p: 8, quiet: true });
  });
  hatch.forEach((t, i) => {
    F.n.box('terrazzo', 0xa8a8a0, t - 1.45, t + 1.45, 0.94, 0.07, 0.75, -0.3, { skip: '' });
    F.n.box('satin', 0x3e5a50, t - 1.38, t + 1.38, 2.5, 0.1, 0.06); for (const e of [-1, 1]) F.n.box('satin', 0x3e5a50, t + e * 1.34 - 0.05, t + e * 1.34 + 0.05, 1.0, 1.5, 0.06);
    const down = [0.3, 1.5, 0.6, 0.15][i]; F.n.box('corrugated', 0x7a8080, t - 1.3, t + 1.3, 2.5 - down, down, 0.04, -0.12, { skip: 'k' });
    if (!S.dry) { const [x, z] = F.n.P(t, 0.01); S.plate(String(i + 1), x, 2.85, z, 0.4, 0, { bg: '#7a2a20', fg: '#e8dcc0', wide: 1 }); }
  });
  F.n.solid(4, 18, 0.45, 1);
  if (!S.dry) { for (let i = 0; i <= 8; i++) k.cyl('metal', 0x777777, -7 + i * 1.75, 0, -12.6, 0.025, 1.0); k.rod('metal', 0x888888, [-7, 1.0, -12.6], [7, 1.0, -12.6], 0.03, 6); }
  S.solid(0, -12.6, 14, 0.2, 0);
  F.n.pic('mural', 11, 5.0, 5.6, { c: 0x5a5048, f: 0.1, tint: 0xb0a898 });
  F.n.pic('oldbanner', 4.0, 4.8, 5.6, { v: 1, mount: 'none', h: 0.8 }); F.n.pic('oldbanner', 18.0, 4.8, 5.6, { v: 0, mount: 'none', h: 0.8, tint: 0x8a8078 });
  F.n.pic('clock', 18, 3.6, 0.7, { mount: 'none' });

  // the gathering
  orrery(S, 0, -2, { s: 1.3 });
  if (phase === 3) { S.L.shown = []; S.layers.orrery.on = false; S.layers.orrery.v = 0; }
  put(S, 'inbrokentable', 0, -7.5, 0, undefined, { s: 1.15 }); S.spot('orrery', 0, -2, 2.2, { r: 3 }); S.L.spots.orrery.look = [0, 2.8, -2];
  for (const [x, z, c] of [[-4.6, -9.6, 0xffd8a8], [4.6, -9.6, 0xffd8a8], [-5.4, 6.5, 0xc8d8ff]]) {
    const a = face(x, z, 0, -4); put(S, 'inworklight', x, z, a, undefined, { s: 1.3, solid: false }); S.solid(x, z, 0.5, 0.5);
    S.light(x - x * 0.35, 3.2, z + (-4 - z) * 0.35, c, 12, 1, { p: 20 });
    cable(S, [[x, z], [x * 1.3, z + 1], [x * 1.5, z - 2]], 0x111111, { r: 0.015, seed: x * 10 + 99 });
  }
  put(S, 'inreel', -7.6, -11, 0.4); put(S, 'inflightcase', 5.6, -11.2, -0.3); put(S, 'inflightcase', -2.8, -10.6, 0.2);
  for (const [x, z] of [[0, -6], [0, 4]]) pendant(S, x, H, z, 1.8, 0xffd0a0, { kind: 'dome', shade: 0x3a4a44, s: 1.8, r: 12, p: 18, i: 0.9, fl: z === 4 ? 1 : 0 });
  for (const [x, z] of [[-9, -6], [9, 0], [-9, 6], [9, 12]]) pendant(S, x, H, z, 1.8, 0, { kind: 'dome', shade: 0x3a4a44, s: 1.6, i: 0 });
  shaft(S, [0, 6.5, -2], [0, 0, -2], 1.6, 0xffe0b0, 0.04);
  // folding chairs left in loose arcs
  for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1, x = s * (7.6 + (i % 4 > 1 ? 0.7 : 0)), z = -6.5 + (i >> 1) * 2.1 + R.range(-0.3, 0.3), a = face(x, z, 0, -4) + R.range(-0.6, 0.6); if (i % 5 === 3) on(S, 'infoldchair', x, 0.22, z, a, 0x5a4a40, { rz: PI / 2 }); else on(S, 'infoldchair', x, 0, z, a, 0x5a4a40); }

  // what the works left behind, shoved against the walls
  for (let i = 0; i < 9; i++) {
    const s = i % 2 ? 1 : -1, x = s * R.range(9.3, 9.9), z = -11.5 + i * 2.7 + R.range(-0.4, 0.4);
    if (i === 4) { put(S, 'insteamer', x, z, 1.2); continue; }
    if (i % 4 === 1) put(S, 'incanable', x, z, R() * 3, undefined, { rz: 1.45, y: 0.68, solid: false }); else { put(S, 'incanable', x, z, PI / 2 + R.range(-0.4, 0.4)); if (i % 3 === 0) on(S, 'incanable', x, 1.52, z, PI / 2 + 0.3, undefined, { rx: PI }); }
  }
  for (const [x, z] of [[-8.2, 12.6], [8.4, 12.8], [-9.6, -13], [9.8, 4.2]]) put(S, 'inchairstack', x, z, R() * 6, 0x4a5a6a);
  for (const [x, z, s] of [[-7.6, -4.6, 1.2], [7.8, 7.5, 1], [-10, 10.5, 1.4], [10, -7, 1.1], [3.5, -12, 0.8], [-5.5, 12.8, 1]]) on(S, 'inrubble', x, 0, z, R() * 6, undefined, { s });

  // double doors at the south end, under a canopy of concrete
  doorway(S, F.s, 11, { w: 3.2, h: 3.2, double: true, c: 0x3a4a44, trim: 0x5a5a56, kind: 'glass', transom: 0.9 });
  F.s.box('concrete', 0x7a7874, 8.6, 13.4, 4.4, 0.3, 0.8); F.s.pic('sign', 11, 5.4, 3.2, { v: 4, mount: 'none', tint: 0x9a948a });
  for (const e of [-1, 1]) F.s.box('concrete', 0x84827c, 11 + e * 2.2 - 0.25, 11 + e * 2.2 + 0.25, 0, 4.4, 0.4);
  F.s.pic('notice', 5, 1.9, 2.4, { c: 0x4a3a2a, tint: 0x8a8478 }); F.s.pic('notice', 17, 1.9, 2.4, { c: 0x4a3a2a, tint: 0x7a746a });
  S.mark('door', 0, 12.8, N, { to: phase === 3 ? undefined : 'doorIn', pace: 2.2 }); S.mark('exitFor', 0, 13, 0);
  sheets(S, 40, -9, -11, 9, 12, 0.006, 12, 0x9a9484); motes(S, -8, 0.5, -10, 8, 5, 10, 0xffe0c0, 10, 0.02);
  const clear = (x, z) => (Math.abs(x) < 3.6 && z < 1 && z > -10) || Math.hypot(x + 4.5, z - 3) < 2 || Math.hypot(x - 4.5, z - 0.5) < 2 || (Math.abs(x) < 1.6 && z > 0) || Math.abs(Math.abs(x) - 6.5) < 0.8 || Math.hypot(x + 5.4, z - 6.5) < 1 || Math.hypot(Math.abs(x) - 4.6, z + 9.6) < 1.2;
  if (phase === 1) {
    S.start(0, 8, N); S.mark('table', 0, -6.2, 0); S.mark('a', -4.5, 3); S.mark('b', 4.5, 0.5);
    S.mark('doorIn', -1.6, -5.2); S.mark('c', 2.6, -3.6, W, { to: 'cIn' }); S.mark('cIn', 1.8, -4.6); S.mark('d', -3.2, -6, E, { to: 'dIn' }); S.mark('dIn', -1.0, -5.9);
    crowd(S, 90, -8, -8, 8, 10, { at: [0, -5], avoid: clear, real: 8, bodies: [...CIV, 'exec', 'philo', 'writer', 'coder'], stances: ['listen', 'crossed', 'talk', 'behind', 'idle', 'talk'] });
    S.cam('open', [4, 4.2, 12], [0, 1.8, -4], 52);
  } else {
    const keep = (x, z) => (Math.abs(x) < 4.5 && z > -10) || Math.hypot(x + 5.4, z - 6.5) < 1 || Math.hypot(Math.abs(x) - 4.6, z + 9.6) < 1.2 || (Math.abs(Math.abs(x) - 6.5) < 0.6 && zs.some(q => Math.abs(q - z) < 0.6));
    crowd(S, 60, -9, -10, 9, 10, { at: [0, -3], avoid: keep, real: 5, clips: ['nervous', 'idle', 'crossed'], stances: ['nervous', 'crossed', 'nervous', 'idle', 'behind'] });
    const troops = [[-4, 9], [4, 9], [-4.2, 4], [4.2, 4], [-4.2, -1], [4.2, -1], [-2, 11], [2, 11]];
    S.layer('troops', () => {}, { on: phase === 3 }); S.cam('troops', [-3, 3, -8], [0, 1, 8], 55);
    troops.forEach(([x, z], i) => S.extra('trooper', x, z, face(x, z, 0, -5), 'armed', { layer: 'troops', from: [0, 13], delay: i * 0.15 }));
    if (phase === 2) { S.start(0.5, -3.6, face(0.5, -3.6, -0.8, -5.4)); S.mark('a', -0.8, -5.4); S.mark('b', 1.4, -5.6, 0, { hold: 'orb' }); S.mark('doorIn', 0.5, 1.5); S.spot('q1', -1.3, -5.3, 1.5); S.spot('q2', -0.3, -5.5, 1.5); S.mark('door2', 1, 12.8, N, { to: 'door2In', pace: 3 }); S.mark('door2In', 1.8, 2.2); S.L.spots.door.pace = 3.2; S.cam('open', [3, 2, -0.5], [0, 1.4, -5], 45); }
    else { S.start(0.5, 6, N); S.mark('d', 1.8, 6.6); S.mark('a', -2, -5.6); S.mark('b', 1.2, -5.2, 0, { hold: 'orb' }); S.mark('c', 2.8, -5.8); S.mark('cross', 1.9, -3.6, 0.2, { fixed: true }); S.mark('close', 0.6, 0.5, N); S.cam('open', [-3, 2.2, 9], [1, 1.4, -5], 45); }
  }
  S.L.amb = 'hall'; S.L.camDist = 1.15; S.shadowR = 14;
}

// ---------------------------------------------------------------- Yunhe Café
// A small, out-of-the-way coffee house in a converted courtyard building, its walls hung with paintings.
export function cafe(S) {
  S.setMood('warm', { sunK: 0.7, exp: 1.5, amb: 0.65, sun: '#ffdcc0' }); S.style('home', 0.2);
  const k = S.k, R = rng(18);
  const r = room(S, 9, 8, 3.4, { wall: 'plaster', wc: 0xc4b8a4, floor: 'wood', fc: 0x8a7464, ceil: 'planks', cc: 0x6a5a4c, trim: 0x2e2018, own: { wear: 0.2 },
    holes: { w: [hole(2.2, 2.6, 0.7, 2.7), hole(5.8, 2.6, 0.7, 2.7)], n: [hole(2.4, 3.4, 0, 2.8)] } });
  const F = walls(S, r);
  // exposed grey brick on the long wall, timber roof frame
  F.e.box('brick', 0x8a8c90, 0, 8, 0, 3.4, 0.03, 0, { flat: true });
  wainscot(S, r, { h: 0.95, c: 0x4a5a50, mat: 'satin', sides: 'ns', every: 0.75 });
  girders(S, r, [-2.4, -0.8, 0.8, 2.4], { w: 0.2, d: 0.28, mat: 'wood', c: 0x5a4030 });
  girders(S, r, [-2.6, 2.6], { axis: 'z', w: 0.24, d: 0.36, mat: 'wood', c: 0x4a3428 });
  if (!S.dry) {
    for (let x = -4.2; x < 4.5; x += 0.6) k.box('wood', 0x4a382c, x, 3.3, 0, 0.07, 0.1, 8, { skip: 'tfk', raw: true });
    for (const [x, z, s] of [[-4.36, 0, 1], [4.33, -3.6, -1], [4.33, -1.45, -1], [4.33, 0.75, -1]]) { k.cyl('satin', 0x5a2a20, x, 0, z, 0.12, 3.15, { n: 14 }); k.cyl('concrete', 0x8a8680, x, 0, z, 0.18, 0.25, { r2: 0.15, n: 14 }); k.box('wood', 0x4a3428, x + s * 0.3, 2.7, z, 0.1, 0.6, 0.1, { rz: -s * 0.8, skip: '' }); }
  }
  [2.2, 5.8].forEach((t, i) => {
    windowIn(S, r, 'w', t, 2.6, 0.7, 2.7, 'hutong', { style: 'shop', bays: 3, rows: 1, depth: 0.4, shift: i * 4 - 2, far: 6, span: 7, gain: 1.5, sill: 0x5a4030, lc: 0x5870b0, light: 0.6, lr: 5, shaft: 0.5 });
    // rolled bamboo blind
    F.w.at(t, () => { const lo = 2.4 - i * 0.12; k.rod('matte', 0x8a7048, [-1.3, lo, 0.06], [1.3, lo, 0.06], 0.05, 10); k.box('fabric', 0x8a7450, 0, lo, 0.05, 2.6, 2.75 - lo, 0.012, { skip: '' }); for (const q of [-0.8, 0.8]) k.box('matte', 0x3a2a1a, q, lo - 0.05, 0.06, 0.015, 2.8 - lo, 0.11, { skip: '' }); });
  });
  // window seats
  F.w.box('walnut', 0x6a4a34, 0.8, 7.2, 0, 0.42, 0.5); F.w.box('fabric', 0x7a3a2a, 0.82, 7.18, 0.42, 0.08, 0.5); F.w.solid(0.8, 7.2, 0.5, 0.5);
  for (let i = 0; i < 6; i++) on(S, 'inpillow', -4.36, 0.49, -2.7 + i * 1.08, E + R.range(-0.2, 0.2), [0xb08a50, 0x4a6a6a, 0xc8b898][i % 3]);
  for (const z of [-1.8, 1.8]) { put(S, 'inbistro', -3.55, z); put(S, 'inbentwood', -3.5, z + 0.68, PI + 0.2, undefined, { solid: false }); on(S, 'incoffee', -3.5, 0.75, z + 0.1, 1); }

  // the bar, set back in its own bay
  recess(S, r, 'n', 2.4, 3.4, 0, 2.8, 1.6, { wall: 'tile', wc: 0x5a7a70, floor: 'floortile', fc: 0x6a6a66, ceil: 'planks', cc: 0x5a4a3c }, B => {
    B.pic('bar', 1.7, 1.8, 3.2, { h: 1.9, c: 0x3a2818, f: 0.05 });
    B.box('walnut', 0x5a3a28, 0, 3.4, 0, 0.85, 0.4);
    B.light(1.7, 2.3, 0.8, 0xffb870, 4, 1, { p: 5 });
  });
  put(S, 'incafebar', -2.1, -4.25, 0);
  F.n.box('wood', 0x4a3428, 0.55, 4.25, 2.8, 0.22, 0.12); for (const t of [0.62, 4.18]) F.n.box('wood', 0x4a3428, t - 0.08, t + 0.08, 0, 2.8, 0.1);
  for (const x of [-3.1, -2.1, -1.1]) { pendant(S, x, 3.4, -3.75, 1.0, 0xffc080, { kind: 'globe', s: 0.8, i: 0 }); on(S, 'inbarstool', x + 0.1, 0, -3.45 + (x === -2.1 ? 0.1 : 0), x); }
  
  F.n.pic('cafemenu', 7.85, 1.85, 1.5, { c: 0x5a3a24, f: 0.05 });
  way(S, r, 'n', 6.0, { w: 1.2, h: 2.3, c: 0x5a2a20, trim: 0x2e2018, kind: 'glass', transom: 0.45, to: 0, outside: 'hutong' }); S.L.spots.door.to = 'doorIn'; S.mark('doorIn', 0.3, -3.0, 0);
  F.n.pic('sign', 6.0, 3.08, 1.3, { v: 3, c: 0x1a120c, f: 0.02 });

  // the long table
  put(S, 'incafetable', 0, 0); rug(S, 0, 0, 5.4, 3.4, E, { v: 1, c: 0x7a6e68 });
  // a corner for two
  put(S, 'inbistro', 3.4, -1.9); on(S, 'incoffee', 3.3, 0.75, -1.8, 2); on(S, 'inreading', 3.45, 0.75, -2.05, 0.6, undefined, { s: 0.6 });
  put(S, 'inbentwood', 3.5, -2.6, -0.2, undefined, { solid: false }); put(S, 'inbentwood', 3.5, -1.2, PI + 0.3, undefined, { solid: false });
  put(S, 'floorlamp', 4.1, 0.6); S.light(3.8, 1.8, 0.6, WARM, 4, 0.6, { p: 3 }); put(S, 'armchair', 3.8, 1.6, -1.9, 0x5a2e1c);
  const at = [['a', -0.86, -1.35, E], ['b', 0.86, -1.35, W], ['c', 0.86, 0, W], ['d', -0.86, 0, E], ['e', -0.86, 1.35, E], ['start', 0.86, 1.35, W]];
  at.forEach(([n, x, z, a], i) => { S.seat(n, x, z, a, 'inbentwood'); on(S, 'incoffee', x * 0.4, 0.77, z + 0.05, i * 1.7); });
  on(S, 'incafeset', 0, 0.77, -0.65); on(S, 'incafeset', 0, 0.77, 0.75, PI);
  on(S, 'pipe', -0.36, 0.775, -1.65, 0.8); on(S, 'book', 0.36, 0.77, -1.68, 0.3, 0x6a2a24); sheet(S, 3, -0.36, 0.774, 1.68, 1.4, 0.8);
  on(S, 'inbriefcase', -1.0, 0, 0.5, 1.5);
  S.L.seated = true;
  for (const z of [-1.4, 0, 1.4]) pendant(S, 0, 3.4, z, 0.95, 0xffd0a0, { kind: 'bell', shade: 0x8a6a30, mat: 'metal', s: 1.1, r: 6, p: 6, i: z === 0 ? 0.6 : 0.9 });

  // paintings on the brick, each under its own lamp
  const hang = (t, y, kind, w, o) => { F.e.pic(kind, t, y, w, { off: 0.03, ...o }); const h = w / ({ art: 0.8, land: 1.5, ink: 0.375 }[kind]); if (!S.dry) F.e.at(t, () => { k.rod('metal', 0x9a7a40, [0, y + h / 2 + 0.12, 0.03], [0, y + h / 2 + 0.2, 0.25], 0.01, 4); k.rod('metal', 0x9a7a40, [-0.2, y + h / 2 + 0.2, 0.25], [0.2, y + h / 2 + 0.2, 0.25], 0.025, 8); k.box(2, 0xffd8a0, 0, y + h / 2 + 0.17, 0.25, 0.36, 0.01, 0.03, { skip: 't' }); }, 0.03); F.e.light(t, y + 0.5, 0.7, 0xffc890, 3, 0.6, { p: 2, quiet: true }); };
  hang(1.45, 1.75, 'art', 1.0, { v: 0, c: 0x1a1a1a, passe: 0.06 }); hang(3.65, 1.95, 'land', 1.5, { v: 2, mount: 'gilt' }); hang(5.6, 1.75, 'art', 0.9, { v: 1, c: 0xd8d0c0, passe: 0.05 }); hang(6.9, 1.8, 'ink', 0.55, { v: 1, mount: 'scroll' });
  F.e.prop('ingramophone', 3.6, undefined, 0.15);
  bookwall(S, F.s, 5.2, 8.6, { h: 2.5, base: 0.7, rows: 5, c: 0x6a4a34, seed: 3 });
  F.s.pic('ink', 3.2, 1.9, 0.6, { mount: 'scroll' }); F.s.pic('callig', 2.3, 1.9, 0.45, { v: 1, mount: 'scroll' }); F.s.pic('callig', 4.1, 1.9, 0.45, { v: 2, mount: 'scroll' });
  put(S, 'inficus', 4.1, -3.6, 0.3, undefined, { s: 0.9 }); put(S, 'inficus', -4.0, 3.65, 2, undefined, { s: 0.8 }); put(S, 'incoatrack', 0.45, -3.65, 0, 0x3a3a44);
  sconce(S, F.s, 1.2, 1.9); sconce(S, F.w, 4.0, 1.9);
  S.cam('open', [2.6, 2.3, 3.4], [-0.4, 1.0, -1.0], 54); S.L.surface = 'wood'; S.L.amb = 'house';
}

// ---------------------------------------------------------------- interrogation
export function interrog(S) {
  const watch = S.scene.who === 'wang';
  S.setMood('dim', { fog: 0.008, sun: '#b0c0d0', sunK: 0.6, exp: 1.6, wet: 0.05 }); S.style('clean', 0.3); S.beams = [];
  const k = S.k;
  const r = room(S, 6, 6, 3, { wall: 'plaster', wc: 0x9a9e9c, floor: 'lino', fc: 0x6a7070, ceil: 'ceiling', cc: 0x8a8c8c, trim: null, own: { wear: 0.3 },
    holes: { e: [hole(3, 3.4, 0.9, 2.3)], n: [hole(3, 2.2, 2.25, 2.7)] } });
  const F = walls(S, r);
  // padded panels to shoulder height, in the blue-grey of a police interview room
  for (const s of 'nswe') for (const [a, b] of s === 'w' ? [[0, 3.98], [5.22, 6]] : F[s].runs(0, 2.0)) {
    if (S.dry) break;
    const n = Math.max(1, Math.round((b - a) / 0.6)), w = (b - a) / n;
    F[s].box('satin', 0x2a3440, a, b, 0, 0.12, 0.05);
    F[s].box('satin', 0x1e242c, a, b, 0.12, 1.88, 0.02, 0, { flat: true });
    for (let i = 0; i < n; i++) for (let j = 0; j < 3; j++) { const c = (i * 7 + j * 3) % 3 ? 0x56687c : 0x5c6e82; if (k.lo || Math.abs(w - 0.6) > 0.08) F[s].box('fabric', c, a + i * w + 0.008, a + (i + 1) * w - 0.008, 0.13 + j * 0.62, 0.605, 0.05); else F[s].hang('inpad', a + (i + 0.5) * w, 0.13 + j * 0.62, c, 0.005); }
    F[s].box('satin', 0x7a7e82, a, b, 2.0, 0.04, 0.08);
  }
  F.n.pic('sign', 3, 1.72, 2.6, { v: 2, c: 0x8a8e92, mat: 'metal', f: 0.025, off: 0.08, tint: 0xc8c8c4 });
  if (!S.dry) {
    // the painted line around the interview area, and the wear of years
    for (const s of [-1, 1]) { k.box('satin', 0x6e6030, 0, 0, s * 1.5, 3.0, 0.004, 0.06, { skip: 'bfklr' }); k.box('satin', 0x6e6030, s * 1.47, 0, 0, 0.06, 0.004, 2.94, { skip: 'bfklr' }); }
    floorMark(k, 'scuff', 0, 0.006, -0.8, 1.6, 1.6, 0.4, 0.7); floorMark(k, 'dirt', -2.2, 0.006, 1.6, 1.8, 1.8, 1, 0.6); floorMark(k, 'scuff', 0.3, 0.007, 0.9, 1.8, 1.8, 2, 0.6); floorMark(k, 'drain', 2.2, 0.004, -2.2, 0.3);
    // conduit to the cameras
    k.rod('satin', 0x8a8c8c, [-2.65, 2.7, -2.97], [-2.65, 3, -2.97], 0.012, 6); k.rod('satin', 0x8a8c8c, [-3, 2.85, -2.97], [3, 2.85, -2.97], 0.012, 6);
  }
  // a camera on a stand records the interview
  put(S, 'intripodcam', -2.2, -1.9, face(-2.2, -1.9, 0, -0.6), undefined, { solid: false }); cable(S, [[-2.2, -1.9], [-2.7, -1.2], [-2.9, 0.2]], 0x111111);
  windowIn(S, r, 'n', 3, 2.2, 2.25, 2.7, 'citynight', { style: 'dark', bays: 3, bars: 11, depth: 0.4, sill: null, gain: 1.2, lc: 0x5870b0, shaft: 0.7, lift: 1 });
  // one-way glass
  if (watch && !S.dry) { F.e.box('metal', 0x6a6e72, 1.3, 4.7, 0.88, 0.03, 0.3, -0.25, { skip: '' }); F.e.box('satin', 0x2a3440, 1.3, 4.7, 0, 0.84, 0.05); }
  if (!watch) recess(S, r, 'e', 3, 3.4, 0.9, 2.3, 0.15, { wall: 'satin', wc: 0x15181c, floor: 'satin', fc: 0x15181c, ceil: 'satin', cc: 0x15181c }, B => B.panel('mirror', 0x5a6670, 1.7, 0.9, 3.4, 1.4, 0.01));
  for (const y of [0.84, 2.3]) F.e.box('metal', 0x6a6e72, 1.24, 4.76, y, 0.06, 0.08);
  for (const t of [1.27, 4.73]) F.e.box('metal', 0x6a6e72, t - 0.03, t + 0.03, 0.84, 1.52, 0.08);
  if (!watch) F.e.box('satin', 0x2a3440, 1.3, 4.7, 0, 0.84, 0.05);

  put(S, 'ininterrotable', 0, 0);
  on(S, 'folder', 0.2, 0.776, 0.2, 0.3); sheet(S, 1, 0.05, 0.776, -0.18, 0.1); on(S, 'inenamel', -0.3, 0.774, -0.2, 2); on(S, 'inrecorder', 0.52, 0.774, 0.05, -0.3);
  on(S, 'indesklamp', -0.58, 0.774, 0.22, PI - 0.5); on(S, 'folder', -0.5, 0.776, -0.12, 0.2); on(S, 'inteajar', -0.15, 0.774, 0.25);
  if (!watch) S.spot('press', 0.2, 0.2, 0.8);
  S.seat(watch ? 'b' : 'start', 0, -0.78, 0, 'insteelchair'); S.seat('a', 0, 0.78, N, 'officechair');
  put(S, 'officechair', -0.95, 0.95, N - 0.6, undefined, { solid: false });
  // a hard light over the table in a louvred housing
  if (!S.dry) {
    k.box('satin', 0x3a3e42, 0, 2.55, 0, 1.5, 0.14, 0.6, { skip: '' }); k.box(3, 0xe0ecff, 0, 2.54, 0, 1.4, 0.01, 0.5, { skip: 't' });
    for (let i = 0; i < 12; i++) k.box('metal', 0x888888, -0.66 + i * 0.12, 2.5, 0, 0.01, 0.05, 0.5, { skip: 't' });
    for (const s of [-1, 1]) k.rod('metal', 0x666666, [s * 0.6, 2.69, 0], [s * 0.6, 3, 0], 0.01, 4);
    k.box('satin', 0x8a8c8c, -1.8, 2.98, 1.6, 0.6, 0.02, 0.6, { skip: 't' }); for (let i = 0; i < 6; i++) k.box('matte', 0x222222, -1.8, 2.975, 1.38 + i * 0.09, 0.5, 0.005, 0.04, { skip: 't' });
  }
  S.lampsAt.push({ x: 0, y: 2.5, z: 0, w: 1.4, d: 0.5, c: 0xe0ecff }); S.light(0, 2.0, 0, 0xe0ecff, 6, 1.2, { p: 13 });
  S.light(1.6, 1.9, 1.6, 0xa0b0c8, 5, 0.5, { p: 4, quiet: true }); pool(S, 0, 2.5, 0, 1.4, 0xd0e0ff, 0.035, 0.6);
  S.light(-0.5, 1.3, -0.1, 0xffd0a0, 3, 0.5, { p: 2, quiet: true });
  doorway(S, F.w, 4.6, { w: 1.0, h: 2.15, c: 0x4a5560, trim: 0x2a3038, kind: 'steel' });
  F.w.pic('clock', 2.2, 2.45, 0.42, { mount: 'none' });
  F.n.hang('incctv', 0.35, 2.6); F.s.hang('incctv', 5.65, 2.6);
  if (!S.dry) { F.s.at(3, () => { k.box('satin', 0x111111, 0, 2.3, 0.03, 0.9, 0.28, 0.06, { skip: 'k' }); }); const [x, z] = F.s.P(3, 0.05); S.plate('REC  02:14', x, 2.44, z, 0.8, PI, { bg: '#000000', fg: '#ff3020', glow: 1.6, wide: 4 }); }
  F.s.prop('cabinet', 1.0, undefined, 0.08); F.s.prop('cabinet', 1.5, undefined, 0.08); on(S, 'inbinders', ...(([x, z]) => [x, 1.32, z])(F.s.P(1.2, 0.4)), PI);
  F.s.prop('incooler', 4.6, undefined, 0.1);
  if (!watch) S.cam('press', [1.6, 1.9, 0.9], [0.1, 1.0, -0.4], 42);
  if (watch) {
    const o = room(S, 4, 6, 3, { cx: 5.2, wall: 'plaster', wc: 0x5a6066, floor: 'carpet', fc: 0x4a4e58, ceil: 'ceiling', cc: 0x55585c, trim: null, open: 'w', own: { wear: 0.15 } });
    const G = walls(S, o);
    // acoustic baffles
    if (!S.dry) for (const s of 'nse') for (let i = 0; i < G[s].len / 0.6 - 0.5; i++) for (let j = 0; j < 2; j++) G[s].box('fabric', 0x3a4250, i * 0.6 + 0.25, i * 0.6 + 0.8, 1.0 + j * 0.6, 0.55, 0.05);
    // a worktop runs the length of the glass
    if (!S.dry) { k.box('satin', 0x3a3e44, 3.55, 0.72, 0, 0.7, 0.04, 4.4, { skip: '' }); k.box('satin', 0x2a2e34, 3.25, 0, 0, 0.05, 0.72, 4.4); for (const z of [-2.15, 2.15]) k.box('satin', 0x2a2e34, 3.55, 0, z, 0.7, 0.72, 0.05); }
    S.solid(3.55, 0, 0.7, 4.4);
    on(S, 'inmixer', 3.6, 0.76, -0.1, E); monitor(S, 3.45, 0.76, 1.2, E - 0.3, 11, { w: 0.42, h: 0.32 }); monitor(S, 3.45, 0.76, -1.5, E + 0.3, 4, { w: 0.42, h: 0.32 });
    on(S, 'infiles', 3.6, 0.76, 1.85, 1.4, undefined, { s: 0.8 }); on(S, 'inteajar', 3.75, 0.76, 0.75); on(S, 'rotary', 3.5, 0.76, -1.0, E); sheet(S, 2, 3.7, 0.762, -0.95, 1.3);
    G.s.box('satin', 0x2a2e34, 0.2, 3.8, 0, 0.9, 0.03);
    for (let i = 0; i < 3; i++) monitor(S, 3.22, 2.42, -1.1 + i * 1.1, E, [11, 2, 11][i], { w: 0.7, h: 0.44, stand: false, gain: 0.8 });
    G.n.prop('rack', 1.0); G.n.prop('rack', 1.7); G.s.pic('notes', 2, 1.6, 1.8, { c: 0x333333, off: 0.05, v: 1 });
    G.e.pic('sign', 3, 2.5, 1.2, { v: 6, mount: 'none' }); doorway(S, G.e, 5.0, { c: 0x3a4048, trim: 0x22262a, kind: 'steel' });
    put(S, 'officechair', 4.3, -1.6, W - 0.4, undefined, { solid: false });
    S.light(4.4, 1.7, 0.3, 0x90a8d0, 5, 0.9, { p: 5 }); batten(S, 5.8, 3, 0.5, 0xd8e0f0, { r: 5, i: 0.8, p: 6, gain: 1.5, alongZ: true });
    S.start(4.9, -0.6, W); S.mark('c', 5.0, 0.9, W); S.L.seated = true; S.observe = true;
    S.cam('open', [6.9, 2.05, 1.6], [0, 1.05, -0.2], 48);
  } else S.cam('open', [2.5, 2.1, 2.5], [0, 1.05, -0.3], 50);
}

// ---------------------------------------------------------------- the task force room
export function eto(S) {
  S.setMood('cold', { sunK: 0.8, fog: 0.006, exp: 1.4, amb: 0.65, wet: 0 }); S.style('office', 0.25);
  const k = S.k, R = rng(29);
  const bays = [[2.5, 'adv', 0xc83a2a, 1], [5.5, 'red', 0x3a6ac8, 2], [8.5, 'surv', 0x3a9a5a, 3]];
  const r = room(S, 11, 9, 3.5, { wall: 'plaster', wc: 0xa4a8a8, floor: 'carpet', fc: 0x5a6068, ceil: 'concrete', cc: 0x6a6e70, trim: 0x2a2e32, own: { wear: 0.2 },
    holes: { n: bays.map(([t]) => hole(t, 2.5, 0.5, 3.0)), e: [hole(1.8, 2.2, 1.0, 2.8)] } });
  const F = walls(S, r);
  girders(S, r, [4, 7].map(t => t - 5.5), { axis: 'z', w: 0.3, d: 0.35, mat: 'concrete', c: 0x80848a });
  duct(S, -5.5, -2.9, 5.5, -2.9, 2.85, { w: 0.5, h: 0.3, top: 3.5, mat: 'satin', c: 0x6a6e72 });
  dado(S, r, 0x4a5664, { h: 1.0, line: 0x2a3440, sides: 'swe' });
  // one lit bay for each faction
  bays.forEach(([t, name, c, v], i) => {
    recess(S, r, 'n', t, 2.5, 0.5, 3.0, 0.5, { wall: 'plaster', wc: new THREE.Color(c).lerp(new THREE.Color(0x808080), 0.55).multiplyScalar(0.6).getHex(), floor: 'satin', fc: 0x2a2c30, ceil: 'satin', cc: 0x2a2c30 }, B => {
      B.pic('faction', 1.25, 1.72, 1.5, { v, c: 0x1a1a1a, f: 0.04 });
      for (let j = 0; j < 4; j++) { const [x, z] = B.P(j < 2 ? 0.24 : 2.26, 0); pinned(S, i * 2 + j, x, 2.2 - (j % 2) * 0.5 - (j > 1 ? 0.2 : 0), z, 0, 1.3, R.range(-0.06, 0.06)); }
      B.box(2, 0xfff0e0, 0.3, 2.2, 2.95, 0.03, 0.06, 0.3, { skip: '' });
      const [x, z] = B.P(0.5 + i * 0.6, 0.25); on(S, ['infiles', 'inbinders', 'infiles'][i], x, 0.5, z, 0.1 * i);
      B.light(1.25, 2.4, 0.9, 0xfff0e0, 4, 0.9, { p: 5, quiet: true });
    });
    const [x, z] = F.n.P(t, 0.15); S.spot(name, x, z, 1.7);
    F.n.box('satin', tone(c, 0.6), t - 1.3, t + 1.3, 3.0, 0.08, 0.05);
    for (const e of [-1, 1]) F.n.box('satin', 0x2a2e34, t + e * 1.28 - 0.03, t + e * 1.28 + 0.03, 0.5, 2.5, 0.05);
    F.n.box('satin', 0x3a3e44, t - 1.3, t + 1.3, 0.46, 0.04, 0.25);
  });
  // seized material
  put(S, 'desk', 4.9, 0.5, W); monitor(S, 5.1, 0.76, 0.2, W, 5, { w: 0.6, h: 0.45 }); on(S, 'inkeyboard', 4.75, 0.76, 0.15, W);
  item(S, 'game', 'vsuit', 4.8, 0.76, 0.95, W); F.e.pic('game', 5.5, 2.0, 1.1, { mount: 'screen' }); fill(S, 4.5, 2, 0.5, 0xffa060, 4, 0.7);
  easel(S, 3.6, -3.3, -0.6, 'topo');
  // seized cartons and machines waiting to be examined
  put(S, 'inmoving', 2.9, -4.0, 0.1, undefined, { s: 0.8 }); put(S, 'incarton', -0.9, -4.0, -0.3); put(S, 'inmainframe', 4.9, -2.4, W); on(S, 'intower', 4.2, 0, -1.3, 0.4); on(S, 'infiles', 4.9, 0.86, -1.2, 0.3);
  windowIn(S, r, 'e', 1.8, 2.2, 1.0, 2.8, 'citynight', { style: 'alu', blinds: 0.6, blindC: 0xa0a4a8, lc: 0x5870b0, shaft: 0.6, gain: 1.3 });
  shelving(S, F.e, 6.6, 8.8, { kind: 'files', rows: 4, h: 2.2, d: 0.45, c: 0x5a6068, bays: 1 });
  put(S, 'inflightcase', 4.9, -1.2, W + 0.1); put(S, 'inserver', 4.9, -4.0, -0.4);
  // the network on the west wall
  F.w.box('satin', 0x1c1e22, 2.3, 6.7, 1.3, 2.0, 0.06); F.w.pic('world', 4.5, 2.3, 3.8, { v: 1, mount: 'screen', off: 0.06, h: 1.9 });
  S.light(-4.3, 2, 0, 0x8098c0, 6, 0.8, { p: 6 });
  F.w.pic('frenzy', 8.05, 1.8, 1.6, { c: 0x444444, h: 1.1 });
  // evidence spread over two tables
  put(S, 'inmeet', 0, 0.3); put(S, 'inmeet', 0, -1.45);
  sheets(S, 16, -0.6, -0.45, 0.6, 1.05, 0.773, 7); sheets(S, 14, -0.6, -2.2, 0.6, -0.7, 0.773, 8);
  on(S, 'inbinders', -0.4, 0.77, -2.0, 0.2); on(S, 'infiles', 0.4, 0.775, -1.8, 0.6); on(S, 'vsuit', 0.35, 0.775, -1.1, 2.2); on(S, 'inrecorder', -0.35, 0.775, -1.2, 0.8); on(S, 'books', -0.4, 0.775, -1.6, 0.3); on(S, 'desklamp', 0.55, 0.77, -0.75, -2);
  put(S, 'officechair', -1.15, -1.3, E - 0.3, undefined, { solid: false }); put(S, 'officechair', 1.2, -1.5, W + 0.4, undefined, { solid: false });
  put(S, 'incarton', 1.3, -2.5, 0.3);
  // analysts' desks under the network map
  station(S, -4.9, -1.2, E, { i: 5, two: true, seed: 4 }); station(S, -4.9, 0.8, E, { i: 8, seed: 5 });
  cableTray(S, 5.0, -4.5, 5.0, 4.5, 3.0, 3.5);
  girders(S, r, [1.4], { w: 0.3, d: 0.3, mat: 'concrete', c: 0x80848a });
  on(S, 'papers', -0.4, 0.775, -0.3, 0.3); on(S, 'infiles', 0.45, 0.775, 0.9, 1.2, undefined, { s: 0.8 }); on(S, 'inbinders', 0.4, 0.77, -0.35, -0.2); on(S, 'laptop', -0.4, 0.77, 0.75, E); on(S, 'inashtray', 0.1, 0.775, 0.4); on(S, 'inenamel', 0.2, 0.775, 0.1);
  if (!S.dry) for (let i = 0; i < 5; i++) { const x = R.range(-0.3, 0.3), z = R.range(-0.2, 0.8); k.box('satin', 0xc8ccd0, x, 0.78, z, 0.16, 0.02, 0.22, { ry: R() * 3 }); k.box('satin', 0xc02020, x, 0.8, z, 0.1, 0.003, 0.03, { ry: i }); }
  put(S, 'officechair', 1.15, 0.6, W + 0.3, undefined, { solid: false }); put(S, 'officechair', 0.2, 1.65, PI - 0.3, undefined, { solid: false });
  F.e.pic('white', 3.75, 1.75, 1.5, { mount: 'board', v: 1 });
  for (const z of [-1.5, 0.4]) batten(S, 0, 3.5, z, 0xfff0e0, { drop: 0.9, len: 1.5, alongZ: true, r: 7, p: 10, i: 1 });
  batten(S, 3.4, 3.5, 1.5, COOL, { drop: 0.6, alongZ: true, r: 6, p: 6, i: 0.7 });
  way(S, r, 's', 8, { c: 0x4a5560, trim: 0x2a3038, kind: 'steel', to: 0 });
  F.s.pic('sign', 4.5, 2.6, 1.8, { v: 5, c: 0x8a8e92, mat: 'metal', f: 0.02 }); F.s.pic('notes', 4.5, 1.6, 2.4, { c: 0x555555 });
  for (let i = 0; i < 4; i++) F.s.prop('cabinet', 1.0 + i * 0.5); F.s.prop('inprinter', 6.6); F.s.prop('incooler', 9.6);
  S.start(1.6, 2.6, N); S.mark('a', -1.7, 1.5); S.cam('open', [-3.6, 2.4, 3.9], [0.6, 1.3, -2.2], 56);
}
