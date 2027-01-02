// Homes, offices and laboratories on Earth.
import { PI, N, E, W, face, win, gap, item, motes, smoke, rng, cloudSea } from './common.js';
import * as H from './interiors_rooms.js';
import { room, hole, walls, cornice, wainscot, dado, casing, recess, drape, windowIn, picture, monitor, videoWall, sheet, pinned, sheets, girders, tray, duct, cableTray, cable, pendant, batten, flush, sconce, sitter, station, shelving, spines, bookwall, doorway, way, plate, view, print, clad, shelf, rug } from './interiors_kit.js';
import { floorMark, wallMark } from '../gfx/marks.js';

const WARM = 0xffc890, COOL = 0xd8e8ff, TUBE = 0xe4f0e8;
const on = (S, n, x, y, z, a = 0, c, o) => S.on(n, x, y, z, a, c, o);
const put = (S, n, x, z, a = 0, c, o) => S.prop(n, x, z, a, c, o);

const mark = (S, f, ...a) => { if (!S.dry) f(S.k, ...a); };
// A wall spot to examine, hung with one of our framed pictures.
const exhibit = (S, Wl, t, y, kind, w, name, o) => { Wl.pic(kind, t, y, w, o); const [x, z] = Wl.P(t, 0.15); return S.spot(name, x, z, y); };
// Something standing on furniture against a wall.
const atop = (S, Wl, t, off, y, name, turn = 0, o) => { const [x, z] = Wl.P(t, off); return S.on(name, x, y, z, Wl.a + turn, undefined, o); };
// A framed photographic print.
const framed = (S, Wl, t, y, w, i) => { if (!S.dry) Wl.at(t, k => { k.box('satin', 0x1a1a1a, 0, y - w * 0.375 - 0.03, 0.015, w + 0.06, w * 0.75 + 0.06, 0.03, { skip: 'k' }); print(S, i, 0, y, 0.033, w); }); };

// Shen Yufei's house: less a villa than a small library with a meeting room.
function villa(S, crime) {
  S.setMood(crime ? 'dim' : 'cold', crime ? { fog: 0.01, sun: '#8090c0', sunK: 0.9, exp: 1.8, wet: 0.04 } : { sunK: 0.9, sun: '#e0e8f0', exp: 1.4, wet: 0.04 }); S.style('home', 0.1);
  const k = S.k;
  const o = { wall: 'plaster', wc: 0xc8c8c4, floor: 'walnut', fc: 0x8a8480, ceil: 'plaster', cc: 0xb0b0b0, trim: 0x2a2a2a, own: { wear: 0.1 } };
  const a = room(S, 10, 8, 3.6, { ...o, cz: 4, holes: { n: [gap(5, 1.8, 2.6)], w: [hole(1.9, 2.6, 0.3, 3.0)] } });
  const b = room(S, 8, 7, 3.2, { ...o, cz: -3.7, wc: 0xb0b4b8, holes: { s: [gap(4, 1.8, 2.6)], w: [hole(2.5, 2.2, 0.9, 2.5)] } });
  S.zone(-0.8, -0.9, 0.8, 0.7, 0, 0, 'z', { h: 2.6, room: true });
  const A = walls(S, a), B = walls(S, b);
  casing(S, a, 'n', 5, 1.8, 2.6, { c: 0x2a2a2a, wd: 0.12 }); casing(S, b, 's', 4, 1.8, 2.6, { c: 0x2a2a2a, wd: 0.12 });
  tray(S, a, { inset: 0.7, drop: 0.25, glow: crime ? undefined : 0xd8e0ff });
  windowIn(S, a, 'w', 1.9, 2.6, 0.3, 3.0, 'lake', { style: 'dark', bays: 2, depth: 0.35, curtain: 0x8a8c90, cw: 0.6, net: 0.2, far: 8, span: 9, gain: crime ? 1.1 : 1.5, lc: 0x5870b0, light: 0.7, shaft: 0.6 });
  // library walls
  const lib = { h: 3.2, d: 0.36, rows: 8, base: 0.6, c: 0x5a4a40 };
  bookwall(S, A.e, 0.6, 7.4, { ...lib, seed: 5 }); bookwall(S, A.n, 0.6, 3.7, { ...lib, seed: 6 });
  A.n.pic('art', 8.0, 2.25, 1.0, { v: 1, c: 0x1a1a1a, passe: 0.06 }); A.n.prop('inaltar', 8.0, undefined, 0.1);
  // a meeting circle
  put(S, 'sofa', 3.4, 4, W, 0x3a3e44); put(S, 'armchair', 1.9, 2.3, -0.3, 0x6a6e74); put(S, 'armchair', 1.9, 5.7, PI + 0.3, 0x6a6e74);
  if (!S.dry) { k.box('satin', 0x1e1e20, 2.0, 0.36, 4, 0.8, 0.05, 1.4, { skip: '' }); for (const s of [-1, 1]) k.box('satin', 0x1e1e20, 2.0, 0, 4 + s * 0.6, 0.7, 0.36, 0.05); }
  S.solid(2.0, 4, 0.8, 1.4); on(S, 'teapot', 2.0, 0.41, 3.7, 1.2); on(S, 'books', 2.05, 0.41, 4.35, 0.4, undefined, { s: 0.7 });
  rug(S, 2.2, 4, 3.8, 2.6, E, { c: 0x8a8478 });
  // floating stair to the upper floor
  if (!S.dry) {
    for (let i = 0; i < 17; i++) { const y = (i + 1) * 0.2, z = 7.88 - i * 0.24; k.box('walnut', 0x8a7464, -4.35, y - 0.07, z, 1.3, 0.07, 0.26, { skip: '' }); if (i % 3 === 0 && i < 12) k.rod('metal', 0x777777, [-3.72, y, z], [-3.72, y + 0.95, z], 0.01, 4); }
    k.box('satin', 0x1e1e20, -4.35, 1.6, 5.96, 0.2, 0.18, 5.2, { rx: 0.695, skip: '' });
    k.box('matte', 0x0c0c0e, -4.35, 3.33, 4.6, 1.3, 0.015, 1.8, { skip: 't' });
    k.rod('metal', 0x999999, [-3.72, 1.15, 7.88], [-3.72, 3.3, 5.3], 0.02, 6);
    // a low reading table with stacks of books
    k.box('satin', 0x1e1e20, -2.4, 0.7, 1.6, 1.6, 0.05, 0.8, { skip: '' }); for (const [x, z] of [[-0.72, -0.32], [0.72, -0.32], [-0.72, 0.32], [0.72, 0.32]]) k.box('satin', 0x1e1e20, -2.4 + x, 0, 1.6 + z, 0.04, 0.7, 0.04);
    for (const [x, z] of [[-1.5, 2.5], [-1.5, 5.5], [1.5, 1.6], [1.5, 6.4]]) { k.cyl('satin', 0x222222, x, 3.57, z, 0.11, 0.03, { n: 14 }); k.cyl(2, 0xf0f0ff, x, 3.565, z, 0.08, 0.01, { n: 14 }); }
  }
  S.solid(-4.3, 6.0, 1.4, 4.0); S.solid(-2.4, 1.6, 1.6, 0.8);
  [[-2.9, 1.5], [-2.55, 1.75], [-1.9, 1.5]].forEach(([x, z], i) => on(S, 'books', x, 0.75, z, i * 1.3)); on(S, 'inreading', -2.2, 0.75, 1.55, 0.2, undefined, { s: 0.8 });
  for (const [x, z] of [[-3.0, 2.4], [-2.6, 2.5], [-3.3, 0.7]]) on(S, 'books', x, 0, z, x * 2, undefined, { s: 1.3 });
  put(S, 'woodchair', -2.4, 2.3, PI + 0.2, undefined, { solid: false });
  batten(S, 2.0, 3.6, 4, 0xf0f0ff, { len: 1.4, alongZ: true, drop: 0.5, r: 7, p: 6, gain: 2, i: crime ? 0.6 : 0.9 });
  S.light(-1.8, 2.8, 4.5, 0xe8ecff, 7, crime ? 0.6 : 0.8, { p: 6 });
  put(S, 'inficus', -1.6, 7.5, 0.4); put(S, 'inficus', -2.9, 7.5, 2);
  A.s.pic('art', 2.8, 2.2, 0.9, { v: 2, c: 0x1a1a1a, passe: 0.06 });
  way(S, a, 's', 5, { w: 1.3, h: 2.5, c: 0x2a2a2c, trim: 0x1a1a1a, to: 1.6 });
  A.s.pic('ink', 8.0, 1.9, 0.6, { mount: 'scroll' });

  // the study
  put(S, 'bigdesk', 0, -6.6); monitor(S, -0.35, 0.8, -6.8, 0.1, 5, { w: 0.6, h: 0.45 }); monitor(S, 0.3, 0.8, -6.8, -0.15, 0, { w: 0.6, h: 0.45 }); on(S, 'inkeyboard', -0.1, 0.8, -6.4); on(S, 'vsuit', 0.7, 0.8, -6.4, 0.5); on(S, 'papers', -0.75, 0.8, -6.4, 0.3);
  put(S, 'officechair', -0.2, -5.75, PI + 0.4, 0xdddddd, { solid: false });
  for (let i = 0; i < 3; i++) B.e.prop('rack', 0.8 + i * 0.68);
  B.e.prop('inmainframe', 3.2); B.e.prop('inmainframe', 3.8);
  cable(S, [[3.3, -4.0], [2.5, -5.5], [0.8, -6.9]], 0x151515); cable(S, [[3.3, -3.4], [2.8, -5.8], [0.9, -7.0]], 0x2a4a8a, { seed: 2 });
  bookwall(S, B.w, 4.3, 6.8, { h: 2.6, rows: 6, c: 0x5a4a40, seed: 8 }); bookwall(S, B.e, 4.6, 6.8, { h: 2.6, rows: 6, c: 0x5a4a40, seed: 9 });
  B.n.pic('white', 6.6, 1.75, 2.2, { mount: 'board', v: 1 }); B.n.pic('orbitmap', 1.4, 1.85, 2.0, { mount: 'screen' }); B.n.pic('stars', 4, 2.2, 0.9, { c: 0x1a1a1a }); 
  S.light(0, 1.6, -6, 0x80b0ff, 6, 1, { p: 6 }); batten(S, 0, 3.2, -3.5, 0xe8f0ff, { len: 1.6, drop: 0.4, r: 7, p: 8, i: crime ? 0.6 : 1 });
  S.L.surface = 'wood'; S.L.amb = 'house';
  if (!crime) {
    windowIn(S, b, 'w', 2.5, 2.2, 0.9, 2.5, 'lake', { style: 'dark', bays: 2, blinds: 0.35, blindC: 0x8a8c90, shift: 3, gain: 1.4, lc: 0x5870b0, shaft: 0.5 });
    S.start(0.8, 6.6, N); S.mark('a', -0.6, 4.6); S.mark('study', 0.3, -2.2, N); S.mark('desk', 1.6, -5.6, 0, { to: 'deskIn' }); S.mark('deskIn', 1.1, -4.4);
    S.spot('screen', 0, -6.7, 1.1, { r: 2.4 }); Object.assign(S.L.spots.doorIn, { x: -0.6, z: -0.9 }); S.L.spots.door.pace = 3;
    S.cam('open', [4.3, 2.6, 7.6], [-1, 1.2, 2.4], 52);
  } else {
    // the window the killer left by stands open
    windowIn(S, b, 'w', 2.5, 2.2, 0.9, 2.5, 'lake', { style: 'dark', bays: 2, shift: 3, gain: 1.3, lc: 0x5870b0, shaft: 0.8 });
    if (!S.dry) {
      k.at(-4.1, 0.92, -5.78, -0.9, () => { for (const [x, y, w, h] of [[0.54, 0, 1.08, 0.05], [0.54, 1.5, 1.08, 0.05], [0.02, 0, 0.05, 1.55], [1.06, 0, 0.05, 1.55]]) k.box('satin', 0x2a2c2e, x, y, 0, w, h, 0.05, { skip: '' }); });
      B.w.at(2.5, () => { drape(S, -1.25, 0.3, 0.25, 0.7, 2.5, 0xb8bcc0, { tie: 0.45, side: -1, depth: 0.09 }); drape(S, 1.35, 0.1, 0.16, 0.5, 2.7, 0xb8bcc0); k.rod('metal', 0x555555, [-1.7, 2.82, 0.16], [1.7, 2.82, 0.16], 0.014, 6); });
    }
    S.spot('window2', -3.8, -4.7, 1.6);
    on(S, 'inshroud', 1.2, 0, -3.4, 0.15); S.solid(1.2, -3.4, 0.9, 2);
    S.spot('body', 1.2, -3.4, 0.3); item(S, 'casings', 'casings', -1.6, 0, -2.6, 0.4); on(S, 'inevidence', -1.6, 0, -3.3, 0.3); on(S, 'inevidence', 2.1, 0, -3.6, 2.6);
    put(S, 'intripod', 2.6, -4.9, face(2.6, -4.9, 1.2, -3.4)); S.light(2.0, 2.0, -4.2, 0xd8e8ff, 5, 0.7, { p: 4 });
    on(S, 'inflightcase', -2.6, 0, -1.0, 0.4, undefined, { s: 0.7 });
    sheets(S, 8, -1, -5.6, 1.5, -4.6, 0.006, 3, 0xa8a49c);
     on(S, 'intower', 1.3, 0, -6.8, 0.2); on(S, 'infiles', -2.6, 0, -6.7, 0.4);

    const L = S.light(-3, 2, -4.7, 0xff2020, 7, 0.7, { p: 6 }); S.tick((dt, t) => L.c.set((t * 2.5 | 0) % 2 ? 0xff2020 : 0x2040ff));
    S.start(0.5, 5.5, N); S.mark('a', -0.8, -4.4); S.mark('b', 2.6, -1.4); S.mark('c', -0.8, 4.2);
    S.extra('cop', -1.0, 6.9, 2.6, 'crossed');
    S.cam('open', [-3.4, 2.4, 2.6], [2, 1.2, 5.2], 56);
  }
}

export const INTERIORS = {
  command: S => H.commandRoom(S, false),
  command2: S => H.commandRoom(S, true),
  dingflat: S => H.dingFlat(S, false),
  dingflat2: S => H.dingFlat(S, true),
  yeflat: S => H.yeFlat(S, false),
  yeeve: S => H.yeFlat(S, true),
  cafe: H.cafe, canteen: S => H.canteen(S, 1), canteen2: S => H.canteen(S, 2), canteen3: S => H.canteen(S, 3), interrog: H.interrog, eto: H.eto,
  villa: S => villa(S, false),
  crime: S => villa(S, true),

  // Professor Ruan's rooms, put back in order after they were ransacked.
  ruan(S) {
    S.setMood('warm', { sunK: 0.7, exp: 1.5, fog: 0.01, sat: 0.8 }); S.style('home', 0.45);
    const k = S.k;
    const r = room(S, 8, 7, 3.4, { wall: 'wallpaper', wc: 0xa8a090, floor: 'parquet', fc: 0x9a8470, ceil: 'plaster', cc: 0xb0a898, trim: 0x3a2818, own: { wear: 0.4 }, holes: { n: [hole(5.5, 1.8, 0.9, 2.9)] } });
    const F = walls(S, r);
    cornice(S, r, 0xb8b0a0, 1.3); wainscot(S, r, { h: 1.0, c: 0x6a4a34 });
    for (const s of 'nswe') F[s].strip('satin', 0x4a3424, 2.95, 0.04, 0.025);
    if (!S.dry) k.cyl('plaster', 0xb8b0a0, -0.5, 3.36, 0.3, 0.4, 0.04, { n: 20 });
    windowIn(S, r, 'n', 5.5, 1.8, 0.9, 2.9, 'garden', { style: 'paint', bays: 3, rows: 3, depth: 0.4, curtain: 0x5a2424, tie: 0.4, cw: 0.6, pelmet: 0x3a2818, tint: 0xffb890, gain: 0.8, lc: 0xe0a080, light: 0.7, shaft: 1 });
    put(S, 'wooddesk', 1.5, -2.6, PI); on(S, 'desklamp', 2.0, 0.785, -2.7, PI); on(S, 'books', 1.0, 0.785, -2.7, 0.2, undefined, { s: 0.8 }); on(S, 'folder', 1.5, 0.79, -2.5, 0.2); on(S, 'incoffee', 1.85, 0.785, -2.45);
    put(S, 'woodchair', 1.5, -1.9, PI, undefined, { solid: false }); S.extra('ruan', 1.5, -2.15, PI, 'sit', { slump: true }); S.solid(1.5, -2, 0.6, 0.6);
    S.spot('desk', 1.5, -2.2, 1.1, { r: 2.2 }); S.light(2, 1.5, -2.3, WARM, 5, 1, { p: 5 });
    F.w.prop('piano', 3.5, undefined, 0.06); S.spot('piano', -3.4, 0, 1.1, { r: 2.4 });
    exhibit(S, F.n, 1.9, 1.9, 'mended', 1.5, 'painting', { mount: 'gilt' }); F.e.pic('mended', 1.3, 1.85, 1.1, { mount: 'gilt', v: 3 });
    // pale rectangles where other pictures hung
    for (const [s, t, y, w, h] of [['w', 3.5, 1.75, 0.9, 0.65], ['e', 4.0, 1.6, 0.8, 0.6]]) { F[s].box('matte', 0x7c7464, t - w / 2, t + w / 2, y, h, 0.004, 0, { flat: true }); F[s].at(t, () => k.ball('metal', 0x555555, 0, y + h + 0.1, 0.01, 0.012)); }
    F.e.prop('drawers', 4, undefined, 0.05); item(S, 'pipes', 'piperack', 3.7, 0.9, 0.5, W);
    on(S, 'inpothos', 3.72, 0.9, 0.15, 0, undefined, { s: 0.8 });
    F.w.prop('inbookcase', 1.1, undefined, 0.05); F.e.prop('inrecords', 5.9, undefined, 0.06); F.w.prop('inoldcabinet', 6.0, undefined, 0.05);
    put(S, 'armchair', -1.6, -1.2, 1.2, 0x5a3a30); rug(S, -0.6, -0.2, 3.3, 2.2, 0, { v: 1, c: 0x908478 });
    put(S, 'inloungeset', -1.0, -2.2, 0.3); on(S, 'inreading', -1.0, 0.645, -2.3, 0.3, undefined, { s: 0.7 });
    F.e.prop('inbookcase', 2.75, undefined, 0.05, { s: 0.9 });
    put(S, 'floorlamp', 3.5, -3.1); S.light(3.3, 1.7, -2.8, WARM, 4, 0.5, { p: 3 });
    sconce(S, F.n, 0.6, 2.0); sconce(S, F.e, 5.0, 2.0);
    pendant(S, -0.5, 3.36, 0.3, 0.6, WARM, { kind: 'drum', shade: 0x8a6a48, s: 1.1, r: 7, p: 6, i: 0.8 }); motes(S, -3, 0.5, -3, 3, 2.8, 3);
    way(S, r, 's', 5, { c: 0x5a3a24, trim: 0x3a2818, to: 0, transom: 0.4 });
    S.start(1, 2.6, N); S.cam('open', [-2.8, 2.2, 2.8], [1.5, 1.1, -2], 50); S.L.surface = 'wood'; S.L.amb = 'house';
  },

  // The guesthouse of a forestry corps.
  hut(S) {
    S.setMood('dim', { sunK: 0.8, sun: '#c0a890', exp: 1.6, fog: 0.008 }); S.style('rustic', 0.5);
    const k = S.k;
    const r = room(S, 6, 5.5, 3, { wall: 'planks', wc: 0xd8c8b8, floor: 'planks', fc: 0xc8b8a8, ceil: 'planks', cc: 0x9a8a7a, trim: null, own: { wear: 0.3 }, holes: { n: [hole(3.8, 1.8, 1.1, 2.3)] } });
    const F = walls(S, r);
    girders(S, r, [-1.6, 0, 1.6], { w: 0.18, d: 0.24, mat: 'wood', c: 0x6a5040 });
    if (!S.dry) { for (let x = -2.7; x < 3; x += 0.6) k.box('wood', 0x5a4434, x, 2.9, 0, 0.08, 0.1, 5.5, { skip: 'tfk', raw: true }); for (const [x, z] of [[-2.92, -2.67], [2.92, -2.67], [-2.92, 2.67], [2.92, 2.67]]) k.box('wood', 0x6a5040, x, 0, z, 0.16, 3, 0.16); }
    // newspapers pasted up behind the bed
    clad(S, F.w, 'news', 0.2, 2.9, 0.6, 2.2, { size: 1.6, c: 0xb0a898 }); clad(S, F.n, 'news', 0.2, 2.4, 0.6, 2.2, { size: 1.6, c: 0xb0a898 });
    // the window looks out on Radar Peak
    windowIn(S, r, 'n', 3.8, 1.8, 1.1, 2.3, 'peak', { style: 'wood', frame: { bar: 0 }, bays: 2, rows: 1, depth: 0.3, sill: 0x6a4a30, far: 4, span: 3.4, shift: 0.15, lift: 0.15, gain: 1.5, lc: 0x6080c0, light: 0.9, lr: 5, shaft: 0.8 });
    F.n.at(3.8, () => { for (const s of [-1, 1]) drape(S, s * 1.0, 1.0, 0.1, 0.4, 1.45, 0x8a8470, { fold: 0.1, depth: 0.03, seed: s }); k.rod('metal', 0x555555, [-1.25, 2.46, 0.1], [1.25, 2.46, 0.1], 0.006, 4); });
    S.spot('window', 0.8, -2.6, 1.7, { look: [0.8, 1.7, -2.75] });
    put(S, 'plankbed', -2.45, -1.5, 0, 0x5a6048); S.seat('bed', -2.3, -1.2, E, null); on(S, 'inquilt', -2.5, 0.5, -2.2, 0.1);
    put(S, 'woodtable', 1.6, -0.6); on(S, 'oilamp', 1.9, 0.775, -0.7); on(S, 'folder', 1.4, 0.78, -0.5, 0.2); on(S, 'inenamel', 1.15, 0.775, -0.8, 1); on(S, 'book', 2.05, 0.775, -0.4, 0.5); sheet(S, 1, 1.6, 0.782, -0.82, 0.1, 0.8);
    S.light(1.9, 1.3, -0.7, 0xffb070, 7, 1.2, { p: 8, fl: 1 }); put(S, 'stool', 1.5, 0.15, 0, undefined, { solid: false });
    S.cam('hold', [1.0, 1.75, 0.6], [1.5, 0.8, -0.6], 45);
    exhibit(S, F.e, 3.3, 1.6, 'topo', 0.8, 'map', { mount: 'poster' });
    const sh = shelf(S, F.n, 1.5, 1.75, 1.2); F.n.at(1.5, () => spines(S, -0.55, 0.1, 1.75, 0.13, { h: 0.24, d: 0.17, seed: 4 })); sh(0.35, 'inenamel', 1);
    put(S, 'instove', 2.2, 1.9, -2.2); S.light(1.95, 0.7, 1.6, 0xff8a40, 5, 1, { p: 5, fl: 1 }); put(S, 'infirewood', 2.7, 1.0, W, undefined, { s: 0.8 });
    put(S, 'chest', -2.6, 1.2, E); on(S, 'inthermosset', -2.6, 0.65, 1.2, E);
    put(S, 'bucket', -1.8, 2.35); F.s.hang('insatchel', 4.3, 0, undefined, 0.01);
    put(S, 'inbench', -1.0, -2.45, 0); on(S, 'books', -1.3, 0.46, -2.45, 0.4);
    way(S, r, 's', 2.6, { c: 0x5a4030, trim: 0x3a2a1c, to: 0 });
    S.light(-0.8, 2.2, 0.8, 0xffd0a0, 5, 0.6, { p: 4, quiet: true });
    put(S, 'inwashstand', 0.9, 2.4, 2.5); on(S, 'books', -0.6, 0.46, -2.45, 1.9, undefined, { s: 0.8 });
    S.start(-0.4, 1.6, face(-0.4, 1.6, -2, -1.2));
    S.cam('open', [2.5, 2.3, 0.9], [-1.6, 1.1, -1.3], 54); S.L.surface = 'wood'; S.L.amb = 'house';
  },

  hq(S) {
    S.setMood('cold', { sunK: 1.0, sun: '#f0e4d0', exp: 1.35, wet: 0 }); S.style('office', 0.45);
    const r = room(S, 7, 6, 3.2, { wall: 'plaster', wc: 0xc8c0a8, floor: 'floor', fc: 0x8a8880, ceil: 'planks', cc: 0x8a8070, trim: null, own: { wear: 0.5 }, holes: { e: [hole(4.3, 1.6, 1.25, 2.6)], w: [hole(1.4, 1.3, 1.25, 2.6)] } });
    const F = walls(S, r);
    dado(S, r, 0x6a8a78, { h: 1.15, line: 0x3a4a40 }); girders(S, r, [-2.4, 2.4], { axis: 'z', w: 0.22, d: 0.24, mat: 'wood', c: 0x6a5440 });
    windowIn(S, r, 'e', 4.3, 1.6, 1.25, 2.6, 'camp', { style: 'green', bays: 3, rows: 2, depth: 0.4, sill: 0x8a8478, lc: 0xd8e0e8, light: 0.9, gain: 1.1 });
    windowIn(S, r, 'w', 1.4, 1.3, 1.25, 2.6, 'camp', { style: 'green', bays: 2, rows: 2, depth: 0.4, sill: 0x8a8478, shift: 4, lc: 0xd8e0e8, light: 0.6, lr: 5, gain: 1.1 });
    put(S, 'wooddesk', 0, -1.2); S.seat('desk', 0, -1.9, 0, 'woodchair'); S.mark('side', 1.6, -1.4);
    on(S, 'pistol', -0.3, 0.81, -1.1, 1.2, undefined, { rz: PI / 2, s: 1.2 }); on(S, 'book', 0.2, 0.785, -1.05, -0.3); on(S, 'folder', 0.45, 0.79, -1.3); on(S, 'rotary', -0.5, 0.785, -1.35); on(S, 'inenamel', 0.58, 0.785, -1.0, 2); on(S, 'inashtray', -0.1, 0.785, -1.4);
    F.n.pic('oldbanner', 3.5, 2.65, 4.4, { mount: 'none', v: 0 }); F.w.pic('topo', 3.6, 1.9, 0.9, { c: 0x4a3020 }); F.e.pic('dazibao', 1.7, 1.9, 2.4, { mount: 'none' });
    F.n.prop('inoldcabinet', 5.8); F.n.prop('inoldcabinet', 1.4);
    F.n.pic('clock', 3.5, 1.95, 0.4, { mount: 'none' });
    put(S, 'instove', -2.6, 2.1, 2.4); on(S, 'incoals', -3.2, 0, 1.4, 1.4); S.light(-2.4, 0.8, 1.8, 0xff8a40, 4, 0.8, { p: 3, fl: 1 });
    F.w.prop('inbench', 3.3, undefined, 0.1); on(S, 'inthermosset', -3.25, 0.46, 0.6, E);
    F.s.hang('insatchel', 5.6, 0); F.s.prop('inbench', 1.6, undefined, 0.1);
    pendant(S, 0.3, 3.2, -0.3, 0.6, 0xffe0b0, { kind: 'cone', shade: 0xd8d8d0, r: 7, p: 10 });
    way(S, r, 's', 3.5, { c: 0x4a6458, trim: 0x3a4a40, to: 0, transom: 0.4 });
    S.start(0.3, 2.5, N); S.spot('front', 0, 0.3, 1.4, { r: 0.8, a: N }); S.cam('open', [2.6, 2.0, 2.5], [-0.6, 1.2, -1.2], 52);
  },

  // Four prisoners slept here; now one, and the coal has run out.
  cell(S) {
    S.setMood('dim', { fog: 0.015, sun: '#8090b0', sunK: 0.7, exp: 1.7, wet: 0.1 }); S.style('ruin', 0.8);
    const k = S.k, R = rng(7);
    const r = room(S, 5, 5.5, 3.1, { wall: 'brick', wc: 0x8a8480, floor: 'floor', fc: 0x707070, ceil: 'concrete', cc: 0x5a5a5a, trim: null, own: { wear: 0.8 }, holes: { n: [hole(2.5, 1.1, 2.05, 2.7)] } });
    const F = walls(S, r);
    // limewash over the lower brick
    for (const s of 'nswe') { F[s].box('concrete', 0x8a8880, 0, F[s].len, 0, 1.5, 0.015, 0, { flat: true }); F[s].box('matte', 0x3a3c3a, 0, F[s].len, 0, 0.25, 0.02, 0, { flat: true }); }
    girders(S, r, [-1.2, 1.2], { w: 0.25, d: 0.3, mat: 'concrete', c: 0x666664 });
    windowIn(S, r, 'n', 2.5, 1.1, 2.05, 2.7, 'camp', { style: 'dark', bays: 2, bars: 6, depth: 0.55, sill: null, tint: 0x7088c8, gain: 0.7, lc: 0x7088c0, light: 1.1, shaft: 1.6, reveal: 0x77756e, revealM: 'concrete' });
    // a shared sleeping platform along the west wall
    if (!S.dry) {
      k.box('brick', 0x77706a, -1.6, 0, -0.9, 1.8, 0.45, 3.7); k.box('planks', 0x8a7a68, -1.58, 0.45, -0.9, 1.84, 0.06, 3.7, { skip: '' });
      k.box('matte', 0x6e6244, -1.65, 0.51, -0.9, 1.5, 0.015, 3.5, { skip: 'b' });
      for (let i = 0; i < 3; i++) { const z = -2.2 + i * 1.2; if (i !== 1) k.cyl('fabric', i ? 0x5a5048 : 0x484c50, -2.2, 0.66, z - 0.4, 0.14, 0.8, { rx: PI / 2, n: 12 }); }
      for (let i = 0; i < 14; i++) k.box('matte', 0x151515, 1.3 + R.range(-0.3, 0.3), 0, -2.4 + R.range(-0.2, 0.2), R.range(0.02, 0.06), 0.03, 0.04, { ry: R() * 3 });
      for (let i = 0; i < 6; i++) { const a = i * 1.047; k.rod('metal', 0x333333, [0.4 + Math.cos(a) * 0.03, 2.58, -0.3 + Math.sin(a) * 0.03], [0.4 + Math.cos(a) * 0.09, 2.42, -0.3 + Math.sin(a) * 0.09], 0.005, 3); }
    }
    S.solid(-1.6, -0.9, 1.8, 3.7); on(S, 'inbedroll', -1.6, 0.525, -1.0, E);
    put(S, 'instove', 1.9, -2.1, 2.6, undefined, { glow: 0 });
    mark(S, floorMark, 'soot', 1.4, 0, -2.3, 1.4, 1.2, 0, 0.9); mark(S, wallMark, 'soot', 1.9, 2.2, -2.75, 1.2, 1.6, 0, 0.8);
    put(S, 'bucket', 1.9, 1.9);
    put(S, 'woodtable', 0.6, -0.4); for (let i = 0; i < 3; i++) item(S, 'doc' + (i + 1), 'folder', 0.2 + i * 0.4, 0.78 + i * 0.004, -0.4 + (i % 2) * 0.12, i * 0.3 - 0.3);
    put(S, 'stool', 0.6, -1.15, 0, undefined, { solid: false }); put(S, 'woodchair', 1.65, -0.3, W - 0.2, undefined, { solid: false });
    on(S, 'inenamel', -0.9, 0.525, 0.6, 1);
    F.e.pic('tally', 3, 1.05, 0.7, { mount: 'none', off: 0.016 });
    pendant(S, 0.4, 3.1, -0.3, 0.6, 0xffc080, { kind: 'bare', r: 6, p: 9 });
    way(S, r, 's', 3.5, { c: 0x3a3c3a, trim: 0x2a2a2a, kind: 'steel', to: 1.8, side: 0.6 });
    S.start(-0.2, 1.3, 2.6);
    S.cam('open', [-1.6, 2.3, 2.4], [0.7, 0.9, -1.0], 56); S.L.camDist = 0.8;
  },

  heli(S) {
    S.setMood('office', { az: 100, el: 30, fog: 0.0004, cloud: 0.5, sunK: 2 }); S.style('none', 0.3);
    const k = S.k;
    const r = room(S, 2.6, 4.4, 2.1, { wall: 'steel', wc: 0x7a8068, floor: 'plate', fc: 0x777777, ceil: 'steel', cc: 0x6a7058, trim: null, holes: { w: [win(1.4, 0.7, 1.0, 1.6), win(3, 0.7, 1.0, 1.6)], e: [win(1.4, 0.7, 1.0, 1.6), win(3, 0.7, 1.0, 1.6)] } });
    const F = walls(S, r);
    for (const s of 'we') { for (const [a, b] of [[0, 1.0], [1.8, 2.6], [3.4, 4.4]]) clad(S, F[s], 'quilted', a, b, 0.5, 1.9, { size: 0.7 }); for (const a of [1.0, 2.6]) clad(S, F[s], 'quilted', a, a + 0.8, 0.5, 0.98, { size: 0.5 }); }
    if (!S.dry) {
      for (let z = -2; z <= 2.01; z += 0.8) { for (const s of [-1, 1]) { k.box('satin', 0x5a6048, s * 1.26, 0, z, 0.06, 2.1, 0.07); k.rod('satin', 0x5a6048, [s * 1.26, 1.8, z], [s * 1.0, 2.06, z], 0.03, 4); } k.box('satin', 0x5a6048, 0, 2.03, z, 2.6, 0.07, 0.07, { skip: '' }); }
      for (const s of [-1, 1]) {
        k.box('fabric', 0x6a6448, s * 1.03, 0.4, 0.2, 0.46, 0.06, 3.0, { skip: '' }); k.rod('metal', 0x888888, [s * 0.8, 0.41, -1.3], [s * 0.8, 0.41, 1.7], 0.018, 6);
        for (let z = -1.2; z <= 1.7; z += 0.7) { k.rod('metal', 0x777777, [s * 0.82, 0.4, z], [s * 1.2, 0, z], 0.014, 5); if (z < 1.5) k.box('matte', 0x3a3a2a, s * 1.05, 0.46, z + 0.3, 0.4, 0.01, 0.05, { ry: 0.3 }); }
        for (let i = 0; i < 3; i++) k.rod('matte', [0x151515, 0x6a5a30, 0x2a3a4a][i], [s * (0.8 + i * 0.05), 2.0, -2.2], [s * (0.8 + i * 0.05), 2.0, 2.2], 0.015, 5);
      }
      // caged lamp in the roof
      k.box('satin', 0x333333, 0, 2.04, 0.4, 0.3, 0.06, 0.2, { skip: 't' }); k.box(2.5, 0xffe0b0, 0, 2.0, 0.4, 0.22, 0.04, 0.12, { skip: 't' }); for (let i = 0; i < 5; i++) k.box('metal', 0x444444, -0.1 + i * 0.05, 1.99, 0.4, 0.008, 0.05, 0.14, { skip: 't' });
      // flight deck
      k.box('satin', 0x2e3430, 0, 0, -2.05, 2.2, 1.45, 0.3); k.box('satin', 0x1e2220, 0, 1.45, -2.0, 2.2, 0.05, 0.4, { skip: '' });
      k.box('satin', 0x2e3430, 0, 0, -1.7, 0.4, 0.7, 0.4);
      for (const s of [-1, 1]) { k.box('fabric', 0x4a4a38, s * 0.6, 0.45, -1.6, 0.5, 0.1, 0.4, { skip: '' }); k.box('fabric', 0x4a4a38, s * 0.6, 0.5, -1.4, 0.5, 0.7, 0.1, { rx: 0.1, skip: '' }); k.box('metal', 0x555555, s * 0.6, 0, -1.6, 0.3, 0.45, 0.3); }
      k.at(0, 0, -2.19, 0, () => view(S, 'ridges', 2.0, 0.4, { y: 1.55, gain: 1.6, lift: 1.2 })); for (const x of [-0.5, 0, 0.5]) k.box('satin', 0x3a4034, x, 1.5, -2.17, 0.05, 0.5, 0.04);
    }
    picture(S, 'gauges', 0, 1.1, -1.9, 1.4, 0, { mount: 'none', h: 0.66 });
    on(S, 'medkit', 0.9, 0, 1.95, 0.3, undefined, { s: 0.7 });
    S.seat('start', -0.98, 0.2, E, null); S.seat('a', 0.98, -0.4, W, null); S.seat('b', 0.98, 0.9, W, null);
    S.spot('port', 1.3, -0.8, 1.3, { look: [30, -8, -10] });
    S.light(0, 1.7, 0.4, 0xfff0e0, 4, 0.8, { p: 3 }); cloudSea(S, -60, { lit: 0xffffff, dark: 0x8090b0, scale: 0.004, speed: 0.03, cover: 0.2 }); S.k.floor('matte', 0x8090a8, 0, -90, 0, 6000, 6000);
    S.L.tight = true; S.L.surface = 'metal'; S.L.amb = 'rotor'; S.cam('open', [0.2, 1.65, 2.05], [0, 1.05, -0.6], 62);
  },

  // The landing outside Wang Miao's door.
  hallway(S) {
    S.setMood('cold', { sunK: 0.9, sun: '#f0e8d8', exp: 1.2, wet: 0 }); S.style('office', 0.4);
    const k = S.k;
    const r = room(S, 3.2, 12, 2.9, { wall: 'plaster', wc: 0xc4c2b4, floor: 'terrazzo', fc: 0x94948e, ceil: 'plaster', cc: 0xa8a8a0, trim: null, own: { wear: 0.55 }, holes: { w: [hole(9.9, 1.2, 1.3, 2.4)] } });
    const F = walls(S, r);
    dado(S, r, 0x7a9484, { h: 1.2, line: 0x4a5a50 }); girders(S, r, [-3.4, 0.2, 3.0], { w: 0.25, d: 0.3, mat: 'plaster', c: 0xb0b0a6 });
    windowIn(S, r, 'w', 9.9, 1.2, 1.3, 2.4, 'compound', { style: 'green', bays: 2, rows: 2, bars: 7, sill: 0x8a8a84, lc: 0xe0e8f0, light: 0.8, lr: 5 });
    const door = (s, t, c, n, v) => {
      doorway(S, F[s], t, { c, trim: 0x3a3a36, kind: 'gate' }); const [x, z] = F[s].P(t, 0.06); S.plate(n, x, 1.85, z, 0.22, F[s].a, { bg: '#1c3a7a', fg: '#ffffff', wide: 2 });
      F[s].pic('fu', t, 1.4, 0.36, { mount: 'none', off: 0.06 });
      if (v) for (const e of [0, 1]) F[s].pic('couplet', t + (e ? 0.78 : -0.78), 1.35, 0.24, { mount: 'none', v: e, off: 0.012 });
      const [mx, mz] = F[s].P(t, 0.35); k.box('fabric', 0x6a3a2a, mx, 0, mz, 0.8, 0.015, 0.45, { ry: F[s].a });
    };
    door('s', 1.6, 0x6a2a20, '502', true); door('w', 4.2, 0x4a5a50, '501', true); door('e', 7.2, 0x5a4a40, '503', false);
    // stairs up to the next floor, and a store cupboard beside them
    S.stairs('concrete', 0x9a9a94, -0.8, -3.5, -6, 1.5, 0, 1.5, { walk: false }); S.L.zones[0].z0 = -3.5;
    if (!S.dry) {
      k.box('plaster', 0x7a9484, 0.82, 0, -4.8, 1.56, 1.2, 2.4); k.box('plaster', 0xc4c2b4, 0.82, 1.2, -4.8, 1.56, 1.7, 2.4, { skip: 'bt' });
      k.box('satin', 0x4a6458, 0.85, 0, -3.58, 0.9, 2.0, 0.04, { skip: 'bk' }); k.box('satin', 0x3a4a40, 0.85, 2.0, -3.57, 1.06, 0.08, 0.06, { skip: 'k' });
      for (const e of [-1, 1]) k.box('satin', 0x3a4a40, 0.85 + e * 0.49, 0, -3.57, 0.08, 2.0, 0.06, { skip: 'bk' });
      k.box('metal', 0x8a7a50, 1.2, 1.0, -3.55, 0.06, 0.08, 0.03, { skip: 'k' });
      k.rod('satin', 0x5a3a24, [0, 1.0, -3.5], [0, 2.5, -6], 0.03, 6); for (let i = 0; i <= 10; i++) k.rod('metal', 0x3a4a40, [0, i * 0.15, -3.5 - i * 0.25], [0, 1 + i * 0.15, -3.5 - i * 0.25], 0.01, 4);
      for (let i = 0; i < 4; i++) k.rod('matte', i % 2 ? 0x222222 : 0xc8c8c0, [1.57, 2.42 + i * 0.04, -6], [1.57, 2.42 + i * 0.04, 6], 0.01, 4);
      k.rod('satin', 0x8a8a84, [-1.5, 0, -3.2], [-1.5, 2.9, -3.2], 0.05, 8);
    }
    for (const z of [-1.6, 1.6, 4.4]) flush(S, 0, 2.9, z, 0xfff0d8, { rad: 0.16, r: 6, p: 7, i: z === 1.6 ? 0.5 : 0.8 });
    F.e.pic('notice', 10.4, 1.75, 1.4, { c: 0x6a6e70, mat: 'metal' });
    F.e.hang('inmeters', 4.6, 1.3); F.w.hang('inmailboxes', 6.2, 1.1);
    put(S, 'bicycle', -1.28, 1.2, 0.05, 0x2a2a2a); put(S, 'incabbage', 1.15, -3.25, 0); F.e.prop('inshoerack', 8.7, undefined, 0.03, { s: 0.9 });
    for (let i = 0; i < 5; i++) { const [x, z] = F.w.P(8.3 + (i % 3) * 0.25, 0.01); pinned(S, i * 2 + 1, x, 1.5 + (i > 2 ? 0.33 : 0) + (i % 2) * 0.05, z, E, 0.9, (i - 2) * 0.04); }
    S.start(0, 5.2, N); S.mark('a', 0.2, 3.5); S.mark('b', -0.8, 2.6); S.mark('c', 0.9, 2.4); S.extra('major', -0.2, 1.6, 0, 'guard'); S.mark('exitFor', 0, -3, N);
    S.cam('open', [1.1, 2.3, -0.6], [0, 1.3, 4.5], 50);
  },

  // Wang Miao's home, with a darkroom made out of a spare room.
  wanghome(S) {
    S.setMood('warm', { sunK: 0.9, exp: 1.35, sun: '#ffe4cc' }); S.style('home', 0.15);
    const k = S.k, R = rng(15);
    const r = room(S, 7, 6, 2.9, { wall: 'plaster', wc: 0xd4ccbc, floor: 'parquet', fc: 0xb09880, ceil: 'plaster', cc: 0xc4bcae, trim: 0x4a3424, own: { wear: 0.1 }, holes: { e: [gap(2, 1.1, 2.15)], n: [hole(5.3, 2.0, 0.8, 2.45)] } });
    const d = room(S, 3.4, 4, 2.9, { cx: 5.4, cz: -1, wall: 'plaster', wc: 0x5a5452, floor: 'floortile', fc: 0x777777, ceil: 'plaster', cc: 0x4a4a4a, trim: null, own: { wear: 0.2 }, holes: { w: [gap(2, 1.1, 2.15)] } });
    S.zone(2.9, -1.5, 4.3, -0.5, 0, 0, 'z', { h: 2.15, room: true });
    const F = walls(S, r), D = walls(S, d);
    casing(S, r, 'e', 2, 1.1, 2.15, { c: 0x5a4030 }); D.w.at(2.75, () => drape(S, 0, 0.05, 0.1, 0.36, 2.15, 0x151515, { fold: 0.1 }));
    // darkroom
    D.n.prop('darkbench', 1.7); S.spot('darkroom', 5.0, -2.6, 1.1, { r: 2 });
    S.light(5.4, 2.2, -1, 0xff2010, 6, 1.6, { p: 10 });
    if (!S.dry) {
      k.cyl('satin', 0x222222, 5.4, 2.75, -1, 0.1, 0.15, { n: 12 }); k.ball(4, 0xff2010, 5.4, 2.72, -1, 0.08); k.box('satin', 0x222222, 7.05, 1.2, -0.8, 0.1, 0.7, 2.6, { skip: '' });
      for (const [z, y, o] of [[0.6, 2.2, 0], [0.3, 2.4, 3]]) {
        k.rod('matte', 0x999999, [3.7, y, z], [7.1, y, z], 0.004, 3);
        for (let i = 0; i < 8; i++) { const x = 4.0 + i * 0.38 + o * 0.04, t = R.range(-0.05, 0.05); print(S, i + o, x, y - 0.11, z, 0.26, { a: PI, tilt: t }); print(S, i, x, y - 0.11, z + 0.004, 0.26, { c: 0x777777, tilt: -t }); k.box('matte', 0xa08050, x, y - 0.03, z, 0.012, 0.06, 0.015, { skip: '' }); }
      }
    }
    for (let i = 0; i < 3; i++) { S.pic('neg', 6.99, 1.55, -1.65 + i * 0.85, 0.75, W, { v: i }); S.spot('n' + (i + 1), 6.9, -1.65 + i * 0.85, 1.55); }
    const s1 = shelf(S, D.s, 1.7, 1.3, 2.2, { c: 0x777777 }); s1(-0.5, 'inenlarger'); s1(0.5, 'inenlarger', 0.1);
    D.s.prop('sink', 2.6); D.s.prop('cabinet', 0.8);
    // living room
    tray(S, r, { inset: 0.45, drop: 0.14 });
    windowIn(S, r, 'n', 5.3, 2.0, 0.8, 2.45, 'citynight', { style: 'alu', bays: 3, curtain: 0x8a6a50, cw: 0.5, net: 0.25, gain: 1.4, lc: 0x5870b0, light: 0.5, shaft: 0.4, far: 10, span: 11 });
    F.w.prop('sofa', 3, 0x6a5444, 0.08); put(S, 'inteatable', -1.75, 0, E); on(S, 'camera', -1.75, 0.472, 0.1, 0.6); on(S, 'infruit', -1.75, 0.472, -0.28);
    for (let i = 0; i < 3; i++) print(S, i, -1.7 + i * 0.03, 0.474 + i * 0.002, 0.38 - i * 0.02, 0.2, { flat: true, a: 1.3 + i * 0.3 });
    rug(S, -1.9, 0, 3, 2, E, { c: 0x8a7a68 });
    // his own landscapes over the sofa
    [[0, 1.8, 1.0, 2], [-1.0, 1.8, 0.64, 1], [1.0, 1.8, 0.64, 5]].forEach(([o, y, w, i]) => framed(S, F.w, 3 + o, y, w, i));
    bookwall(S, F.n, 0.3, 3.7, { h: 2.3, base: 0.75, rows: 4, c: 0x7a5a40, seed: 12 });
    F.e.prop('incrttv', 4.6, undefined, 0.05); F.e.hang('insplit', 4.6, 2.3);
    F.s.pic('kids', 5.4, 1.5, 1.4, { c: 0x8a6a48, f: 0.03 });
    put(S, 'inficus', 3.1, 0.3, 1, undefined, { s: 0.9 });
    framed(S, F.e, 4.2, 1.7, 0.6, 6); framed(S, F.e, 5.0, 1.7, 0.6, 7); 
    put(S, 'inarmchair', 1.9, 2.4, PI + 0.3, 0x5a6a70); put(S, 'intripodcam', 0.6, -2.2, 0.6, undefined, { solid: false }); S.solid(0.6, -2.2, 0.4, 0.4);
    on(S, 'intoys', -0.6, 0, -1.9, 0.3); put(S, 'inlampstand', -3.2, -1.6, E, undefined, { glow: 1.4 }); S.light(-2.9, 1.3, -1.5, WARM, 4, 0.7, { p: 3 });
    put(S, 'floorlamp', -3.1, 1.6); S.light(-2.9, 1.7, 1.6, WARM, 5, 0.8, { p: 5 });
    flush(S, -0.5, 2.9, 0, 0xffdcb8, { rad: 0.3, square: true, r: 8, p: 8 });
    way(S, r, 's', 2.5, { c: 0x6a2a20, trim: 0x3a2a20, kind: 'gate', to: 0 }); F.s.prop('inshoerack', 3.85); plate(S, F.s, 3.25);
    S.L.spots.door.to = 'doorIn'; S.L.spots.door.pace = 2.6; S.mark('doorIn', 4.6, -0.6, E);
    S.start(-0.5, 1.2, 2); S.cam('open', [-3.0, 2.3, 2.6], [3, 1.2, -1], 54); S.L.surface = 'wood'; S.L.amb = 'house';
  },

  wangnight(S) {
    S.setMood('dark', { sunK: 0.6, sun: '#7090d0', exp: 1.9, fog: 0.012 }); S.style('home', 0.15);
    const r = room(S, 5.5, 5, 2.9, { wall: 'wallpaper', wc: 0x98a0a8, floor: 'parquet', fc: 0x9a8878, ceil: 'plaster', cc: 0x9a9ca0, trim: 0x3a2a20, own: { wear: 0.1 }, holes: { e: [hole(2.5, 2, 0.85, 2.4)] } });
    const F = walls(S, r);
    cornice(S, r, 0xa0a2a6, 0.8);
    windowIn(S, r, 'e', 2.5, 2, 0.85, 2.4, 'citynight', { style: 'alu', bays: 2, blinds: 0.45, blindC: 0x8a90a0, curtain: 0x4a5468, cw: 0.55, gain: 1.6, lc: 0x5878c8, light: 1.4, shaft: 1.3, far: 10, span: 11 });
    F.n.box('walnut', 0x6a5040, 0.7, 4.3, 0, 1.3, 0.04);
    F.n.prop('bed', 2.5, 0x5a6a80, 0.06); F.n.prop('inbedside', 1.2, undefined, 0.06); F.n.prop('inbedside', 3.8, undefined, 0.06, { glow: 0 });
    S.light(-1.6, 1.25, -1.9, 0xffa060, 4.5, 0.9, { p: 4 });
    framed(S, F.n, 2.5, 2.0, 1.1, 5);
    F.w.prop('inwardrobe', 3.4); F.s.prop('indresser', 1.4); atop(S, F.s, 1.15, 0.3, 1.18, 'inpothos'); atop(S, F.s, 1.65, 0.3, 1.18, 'books', 1, { s: 0.7 });
    doorway(S, F.s, 3.6, { c: 0x6a5040, trim: 0x4a3424 }); plate(S, F.s, 2.85);
    F.s.hang('insplit', 1.4, 2.3); framed(S, F.w, 1.2, 1.7, 0.7, 2);
    rug(S, 1.3, -0.9, 1.8, 1.2, E, { c: 0x7a6e64 }); on(S, 'inslippers', 1.25, 0.01, -0.3, E);
    put(S, 'woodchair', 1.6, 1.9, -2.6, undefined, { solid: false });
    S.seat('start', 0.5, -0.9, E, null); S.L.seated = true;
    S.cam('open', [2.3, 1.8, 2.1], [0, 0.9, -1.2], 50); S.L.amb = 'house';
  },

  nanolab(S) {
    S.setMood('bright', { sunK: 1.1, exp: 1.1, amb: 0.55 }); S.style('clean', 0.1);
    const k = S.k;
    const r = room(S, 16, 16, 6.5, { wall: 'steel', wc: 0xc0c6cc, floor: 'epoxy', fc: 0x8a969e, ceil: 'concrete', cc: 0x8a8e92, trim: 0x5a6068, own: { wear: 0.12 }, holes: { n: [hole(8, 8, 3.3, 5.3)] } });
    const F = walls(S, r);
    // structure: columns, crane rails and roof trusses
    for (const t of [0.3, 3.6, 12.4, 15.7]) for (const s of 'ns') F[s].box('satin', 0x6a7684, t - 0.25, t + 0.25, 0, 6.5, 0.3);
    for (const t of [3.9, 8.4, 11.6]) for (const s of 'we') F[s].box('satin', 0x6a7684, t - 0.2, t + 0.2, 0, 6.5, 0.25);
    if (!S.dry) {
      for (const s of [-1, 1]) k.box('satin', 0x5a6674, s * 7.55, 4.6, 0, 0.4, 0.5, 16, { skip: 'fk' });
      k.box('satin', 0xa88428, 0, 5.1, -6.6, 15.4, 0.4, 0.4, { skip: '' }); k.box('satin', 0x3a4a5a, -4.5, 4.85, -6.6, 1.0, 0.3, 0.7, { skip: '' });
      for (let z = -6; z <= 6; z += 3) { k.box('satin', 0x7a848e, 0, 5.95, z, 16, 0.1, 0.12, { skip: '' }); k.box('satin', 0x7a848e, 0, 6.4, z, 16, 0.1, 0.12, { skip: 't' }); if (!k.lo) for (let i = 0; i < 16; i++) k.rod('satin', 0x7a848e, [-8 + i, i % 2 ? 6.4 : 6.05, z], [-7 + i, i % 2 ? 6.05 : 6.4, z], 0.03, 4); }
    }
    for (const x of [-5.8, 5.8]) duct(S, x, -8, x, 8, 4.0, { w: 0.8, h: 0.45, mat: 'satin', c: 0xa8b0b8, top: 6.5 });
    // control gallery above the floor
    recess(S, r, 'n', 8, 8, 3.3, 5.3, 2.5, { wall: 'plaster', wc: 0x8a949c, floor: 'lino', fc: 0x666c70, ceil: 'ceiling', cc: 0x999999 }, B => {
      const [x, z] = B.P(4, 0); videoWall(S, x, 4.1, z, 0, 7, 1, { w: 0.9, h: 0.7, seed: 2 });
      k.box('satin', 0x4a525a, 0, 3.3, -8.7, 7.6, 0.75, 0.6, { skip: 'b' });
      for (let i = 0; i < 4; i++) monitor(S, -3 + i * 2, 4.05, -8.7, PI, i * 3);
      S.extra('wanglab', -1.5, -9.6, 0, 'idle', { y: 3.3 }); S.extra('civf', 1.8, -9.7, -0.4, 'crossed', { y: 3.3 });
      S.light(0, 4.8, -9.2, 0xa0c8ff, 6, 1, { p: 8, quiet: true });
    });
    for (let i = 0; i <= 5; i++) F.n.box('satin', 0x3a424a, 4 + i * 1.6 - 0.04, 4 + i * 1.6 + 0.04, 3.3, 2.0, 0.1, -0.1, { skip: 'tb' });
    F.n.box('satin', 0x3a424a, 3.9, 12.1, 3.15, 0.15, 0.5); F.n.box('satin', 0x3a424a, 3.9, 12.1, 5.3, 0.12, 0.2);
    // a bank of fume hoods
    F.e.box('satin', 0xd0d4d8, 12.0, 15.2, 0, 2.5, 0.5); F.e.pic('hood', 13.6, 1.25, 3.1, { mount: 'none', h: 2.32, off: 0.5 });
    for (const t of [12.0, 15.2]) F.e.box('satin', 0xc0c6cc, t - 0.06, t + 0.06, 0, 2.6, 0.75);
    F.e.box('satin', 0xc0c6cc, 11.94, 15.26, 2.45, 0.2, 0.75); F.e.solid(12, 15.2, 0.75, 2.6);
    if (!S.dry) k.cyl('metal', 0xa0a8b0, 7.7, 2.6, 5.6, 0.2, 3.9, { n: 14 });

    const re = S.live('reactor', 'reactor', 0, 0, -2.5, 0, undefined, 1.25, { own: true }); S.solid(0, -2.5, 4.4, 4.4);
    S.layer('running', k => { for (let i = 0; i < 3; i++) k.cyl(3, 0x40c8ff, 0, 1.3 + i * 0.8, -2.5, 1.66, 0.06, { n: 32, open: true }); }, { on: true });
    const L = S.light(0, 2.5, 0.6, 0x60c0f0, 10, 1.2, { p: 18 });
    S.tick((dt, t, cam, fx) => { const v = S.lv('running'); L.k = 1.4 * v; re.obj.userData.mat.userData.u.uGlow.value.x = 0.1 + v * (2 + Math.sin(t * 6) * 0.5); if (fx && v > 0.05) { fx.beam(0, 5.2, -2.5, 0, 6.5, -2.5, 0.5, 0x40c8ff, v); for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; fx.sprite(Math.sin(a) * 1.95, 2, -2.5 + Math.cos(a) * 1.95, 0.6, 0x40c8ff, v * 0.8); } } });
    // plinth, services feeding the chamber, and a marked exclusion zone
    if (!S.dry) {
      k.cyl('satin', 0x4a525a, 0, 0, -2.5, 2.9, 0.06, { n: 40 }); k.cyl('satin', 0xc8a020, 0, 0, -2.5, 3.0, 0.03, { n: 40 });
      
      for (const [x, z, w, d] of [[0, 0.9, 6.8, 0.12], [0, -5.9, 6.8, 0.12], [-3.4, -2.5, 0.12, 6.8], [3.4, -2.5, 0.12, 6.8]]) k.box('satin', 0xd0a018, x, 0, z, w, 0.006, d, { skip: 'b' });
    }
    S.flat('hazard', 0, 0, 0.7, 6.6, 0.2);
    put(S, 'redkey', 1.2, 1.6, -0.4); S.spot('press', 1.2, 1.6, 1.0);
    for (const t of [5.2, 7.0, 9.8]) F.w.prop('console', t);
    for (let i = 0; i < 4; i++) F.e.prop('rack', 1.0 + i * 0.68);
    F.n.prop('gastanks', 1.9); F.e.prop('gastanks', 6.1); put(S, 'tank', 6.0, -6.2, 2, undefined, { s: 0.7 }); put(S, 'dewar', -6.4, -6.4, 0.5); put(S, 'dewar', -5.3, -6.6, 1.2);
    F.n.pic('screen', 8, 1.7, 3.6, { v: 1, mount: 'screen' });
    for (const s of [-1, 1]) station(S, s * 3.0, -7.5, 0, { i: s + 3, two: true, seed: s + 2 });
    F.e.prop('workbench', 10); item(S, 'phone', 'rotary', 7.3, 0.93, 2, W, undefined, { r: 2.4 });
    put(S, 'inlabbench', 5.4, -1.2, W); put(S, 'inlabbench', -5.0, 4.8);
    put(S, 'introlley', 5.6, 1.4, -0.6); put(S, 'introlley', -4.3, -0.6, 1.3);
    F.w.pic('safety', 13.5, 2.0, 2.4, { c: 0x888888 }); F.w.pic('white', 1.9, 1.8, 2.4, { mount: 'board' });
    F.s.pic('sign', 8, 3.6, 4.4, { v: 1, c: 0x8a9298, mat: 'metal' }); F.e.pic('safety', 6.1, 2.7, 2.4, { c: 0x888888 });
    for (const [x, z, lit] of [[-3.5, -4.5, 1], [3.5, -4.5, 0], [-3.5, -1.5, 0], [3.5, -1.5, 1], [-3.5, 4.5, 1], [3.5, 4.5, 1]]) batten(S, x, 5.95, z, 0xf0f6ff, { len: 2.2, alongZ: true, drop: 0.6, r: 11, p: 18, i: lit });
    cableTray(S, -7.5, -8, -7.5, 8, 3.3, 4.6);
    S.extra('wanglab', -6.5, -2.6, W, 'idle2'); S.extra('wanglab', 4.5, -1.0, E, 'idle');
    way(S, r, 's', 13.8, { w: 2, h: 2.6, double: true, c: 0x8899aa, trim: 0x5a6068, kind: 'steel', to: 0 }); F.s.pic('exit', 13.8, 3.0, 0.7, { mount: 'screen', f: 0.02 });
    S.start(0.4, 3.2, N); S.mark('a', -1.4, 2.4); S.cam('open', [6.6, 2.6, 5.0], [-0.8, 2.4, -3], 56); S.L.amb = 'hum';
  },

  miyunlab(S) {
    S.setMood('dim', { fog: 0.008, sun: '#90a8c0', sunK: 0.8, exp: 1.6, wet: 0.05 }); S.style('office', 0.25);
    const k = S.k;
    const r = room(S, 10, 8, 3.3, { wall: 'plaster', wc: 0x9aa0a4, floor: 'lino', fc: 0x80868a, ceil: 'ceiling', cc: 0x9a9a9a, trim: 0x333a40, own: { wear: 0.25 }, holes: { e: [hole(1.9, 2.8, 1.1, 2.6)] } });
    const F = walls(S, r);
    dado(S, r, 0x56687a, { h: 1.0, line: 0x34404c });
    windowIn(S, r, 'e', 1.9, 2.8, 1.1, 2.6, 'dishes', { style: 'alu', bays: 3, blinds: 0.2, blindC: 0x8a9098, far: 8, span: 7, lift: -0.6, gain: 1.5, lc: 0x5870b0, light: 0.5, lr: 5, shaft: 0.5 });
    // the main display in a built surround
    F.n.box('satin', 0x2a3038, 2.9, 7.1, 0, 3.3, 0.02, 0, { flat: true });
    F.n.pic('waveg', 5, 2, 3.6, { mount: 'screen', f: 0.06, off: 0.02 });
    S.layer('wave', () => S.pic('waver', 0, 2, -3.9, 3.6));
    const L = S.light(0, 2, -3, 0x50ff80, 7, 1, { p: 8 }); S.tick((dt, t) => { const v = S.lv('wave'); L.c.setRGB(0.3 + v * 0.7, 1 - v * 0.7, 0.5 - v * 0.25); L.k = 1 + v * Math.sin(t * 9) * 0.3; });
    S.cam('code', [0.6, 1.7, 0.2], [0, 1.9, -4], 45);
    // a control desk under the display
    if (!S.dry) { k.box('satin', 0x5a626a, 0, 0, -3.65, 3.6, 0.72, 0.6); k.box('satin', 0x8a9096, 0, 0.72, -3.6, 3.7, 0.04, 0.75, { skip: '' }); }
    S.solid(0, -3.6, 3.7, 0.75);
    on(S, 'inscope', -1.5, 0.76, -3.65); on(S, 'inkeyboard', 0.0, 0.76, -3.45); on(S, 'rotary', 1.35, 0.76, -3.6, -0.3); on(S, 'papers', 0.85, 0.76, -3.5, 0.2); on(S, 'thermos', 1.7, 0.76, -3.8);
    for (const [x, n, i] of [[-3.3, 'wmap', 2], [3.3, 'planck', 8]]) {
      put(S, 'desk', x, -3.5); monitor(S, x, 0.76, -3.65, 0, i, { w: 0.8, h: 0.6 }); monitor(S, x + (x < 0 ? -0.64 : 0.64), 0.76, -3.5, x < 0 ? 0.4 : -0.4, i + 1, { w: 0.34, h: 0.28 }); on(S, 'inkeyboard', x - 0.1, 0.76, -3.3);
      on(S, 'intower', x - 0.55, 0, -3.55); S.spot(n, x, -3.4, 1.2);
      S.plate(n === 'wmap' ? 'WMAP' : 'PLANCK', x, 1.8, -3.99, 0.8, 0, { bg: '#1c2c44', fg: '#cfe0f0', wide: 4 });
      F.n.pic('clock', x + 5, 2.4, 0.42, { mount: 'none' });
    }
    put(S, 'officechair', -3.2, -2.6, PI + 0.4, undefined, { solid: false });
    station(S, 4.5, 0.8, W, { i: 1, two: true, chair: false }); S.spot('urumqi', 4.6, 0.7, 1.1);
    station(S, -4.5, 0.6, E, { i: 3, crt: true, seed: 2 }); station(S, -4.5, 2.4, E, { i: 6, seed: 3 });
    for (let i = 0; i < 3; i++) F.e.prop('rack', 6.2 + i * 0.65);
    cableTray(S, 4.6, 1.5, 4.6, 4, 2.7, 3.3); cableTray(S, -5, -3.7, -2.2, -3.7, 3.0, 3.3); cableTray(S, 2.2, -3.7, 5, -3.7, 3.0, 3.3);
    F.s.pic('cmb', 2.6, 1.9, 2.4, { c: 0x222222 }); F.w.pic('white', 1.9, 1.8, 2.2, { mount: 'board', v: 1 }); F.w.pic('stars', 6.4, 2.2, 0.9, { c: 0x222222 });
    // a shared table in the middle of the floor, covered in printouts
    put(S, 'table', 2.2, -0.6, E, undefined, { s: 0.95 }); sheets(S, 8, 1.95, -1.1, 2.45, -0.1, 0.726, 9); on(S, 'infiles', 2.25, 0.722, -1.05, 0.3, undefined, { s: 0.8 }); on(S, 'inteajar', 2.1, 0.722, -0.1); on(S, 'laptop', 2.3, 0.722, -0.4, W);
    put(S, 'officechair', 2.9, -0.5, W + 0.4, undefined, { solid: false });
    cable(S, [[-4.6, 0.5], [-4.6, -2.5], [-4.2, -3.7]], 0x151515); cable(S, [[4.7, 1.2], [4.7, 2.2]], 0x2a4a8a);
    F.s.prop('inprinter', 4.9); F.s.prop('incooler', 0.5); for (let i = 0; i < 2; i++) F.s.prop('cabinet', 8.5 + i * 0.5);
    batten(S, 0, 3.3, 0.8, COOL, { len: 1.6, r: 8, p: 8, i: 0.7 }); batten(S, -3, 3.3, 1.5, COOL, { alongZ: true, on: false }); batten(S, 3, 3.3, 1.5, COOL, { alongZ: true, i: 0, gain: 1.5 });
    S.light(-3.3, 1.5, -2.7, 0x60a0ff, 4, 0.8, { p: 4 }); S.light(3.3, 1.5, -2.7, 0x60a0ff, 4, 0.8, { p: 4 });
    way(S, r, 's', 7, { c: 0x5a626a, trim: 0x333a40, kind: 'steel', to: 0 });
    S.start(0.8, 1.2, N); S.mark('a', -0.9, 0.2); S.cam('open', [3.6, 2.4, 3.4], [-0.6, 1.4, -2], 54); S.L.amb = 'hum';
  },

  // A small Beijing eating house, early and nearly empty.
  diner(S) {
    S.setMood('warm', { sunK: 0.9, sun: '#fff0dc', exp: 1.15, amb: 0.6 }); S.style('office', 0.4);
    const k = S.k;
    const r = room(S, 8, 7, 3.1, { wall: 'plaster', wc: 0xd0c8b4, floor: 'floortile', fc: 0x9a9088, ceil: 'plaster', cc: 0xb0aa9c, trim: null, own: { wear: 0.45 }, holes: { n: [hole(2.6, 3.6, 0, 2.5)], e: [hole(3.5, 4.4, 0.8, 2.5)] } });
    const F = walls(S, r);
    dado(S, r, 0xd8d8cc, { h: 1.5, mat: 'tile', line: 0x8a2a20 }); girders(S, r, [0.4], { w: 0.3, d: 0.3, mat: 'plaster', c: 0xb8b2a4 });
    // open kitchen
    recess(S, r, 'n', 2.6, 3.6, 0, 2.5, 2.2, { wall: 'tile', wc: 0xc8c8bc, floor: 'floortile', fc: 0x777068, ceil: 'plaster', cc: 0x888880 }, B => {
      B.pic('galley', 1.8, 1.55, 3.6, { mount: 'none', h: 1.9 }); atop(S, B, 1.3, 0.4, 0, 'inwok'); atop(S, B, 3.1, 0.7, 0, 'insteamer', W, { s: 0.85 });
      B.box('metal', 0x8a8a88, 0.2, 2.4, 2.25, 0.25, 0.8);
      const [cx, cz] = B.P(1.5, 1.15); S.extra('civm', cx, cz, PI + 0.3, 'idle');
      B.light(1.8, 2.0, 1.2, 0xfff0d8, 5, 1, { p: 6 });
    });
    F.n.box('tile', 0xd8d8cc, 0.8, 3.6, 0, 0.95, 0.5, -0.25, { skip: 'b' }); F.n.box('metal', 0xa0a0a0, 0.75, 3.65, 0.95, 0.04, 0.62, -0.3, { skip: '' });
    if (!S.dry) {
      for (let i = 0; i < 4; i++) k.cyl('matte', 0xb09a60, -2.7, 0.99 + i * 0.1, -3.5, 0.26, 0.095, { n: 18 });
      k.cyl('metal', 0xb0b0b0, -1.95, 0.99, -3.5, 0.28, 0.4, { n: 18 }); k.cyl('matte', 0x6a4a2a, -1.95, 1.39, -3.5, 0.25, 0.005, { n: 16 });
      for (let i = 0; i < 3; i++) for (let j = 0; j < 5; j++) k.cyl('satin', 0xe8e8e0, -1.35 + i * 0.25, 0.99 + j * 0.035, -3.45, 0.06, 0.06, { r2: 0.1, n: 12 });
    }
    F.n.at(4.0, () => drape(S, 0, 0.7, -0.1, 0.8, 1.8, 0x7a2a20, { fold: 0.13, depth: 0.03 }));
    smoke(S, -1.95, 1.45, -3.5, { col: 0xdddddd, a: 0.18, rate: 5 });
    F.n.pic('menu', 5.9, 2.25, 2.2, { c: 0x5a3a24, tint: 0xb0a8a0 });
    if (!S.dry) { floorMark(k, 'dirt', -1.4, 0.004, -2.6, 3, 1.6, 0, 0.6); floorMark(k, 'scuff', 0, 0.004, 0, 2.4, 2.4, 1, 0.6); floorMark(k, 'dirt', 0, 0.005, 2.8, 2, 1.4, 0, 0.5); wallMark(k, 'soot', -1.4, 2.8, -3.5, 3.4, 0.6, 0, 0.5); }
    put(S, 'insteamer', -3.6, -2.7, E, undefined, { s: 0.85 });
    F.n.prop('infridge', 7.55); F.n.prop('drawers', 5.8); atop(S, F.n, 5.6, 0.3, 0.9, 'inthermosset'); atop(S, F.n, 6.1, 0.3, 0.9, 'rotary', 0.3);
    windowIn(S, r, 'e', 3.5, 4.4, 0.8, 2.5, 'street', { style: 'alu', bays: 4, depth: 0.3, far: 6, span: 7, gain: 1.2, lc: 0xfff0dc, light: 1.2, sill: 0x8a8478 });
    put(S, 'indinertable', 0, 0); on(S, 'inbreakfast', 0, 0.772, 0);
    S.seat('start', 0, 0.72, N, 'inplasticstool', { c: 0xa83a2c }); S.seat('a', 0, -0.72, 0, 'inplasticstool', { c: 0xa83a2c });
    [[-2.6, 1.5, null], [2.6, 1.6, null], [2.6, -1.2, null], [-2.6, -0.9, 'civf']].forEach(([x, z, b], i) => {
      put(S, 'indinertable', x, z);
      for (const s of [-1, 1]) put(S, 'inplasticstool', x, z + s * 0.72, i, i % 2 ? 0x3a5070 : 0x8a3a30, { solid: false });
      if (b) { sitter(S, b, x, z - 0.72, 0); on(S, 'inbreakfast', x, 0.772, z, PI); } else { on(S, 'incondiments', x + 0.3, 0.772, z, i); if (i === 1) on(S, 'inbreakfast', x - 0.05, 0.772, z, 0, undefined, { s: 0.8 }); }
    });
    F.w.pic('land', 3.5, 2.2, 1.5, { v: 7, c: 0x8a1a14 }); F.w.pic('calendar', 5.6, 2.0, 0.42, { mount: 'none' }); F.w.pic('clock', 1.4, 2.3, 0.42, { mount: 'none' }); F.w.pic('pennant', 2.2, 2.15, 0.45, { mount: 'none', off: 0.01 });
    put(S, 'inbeercrate', -3.6, 3.1, 0.1); on(S, 'inbeercrate', -3.6, 0.3, 3.1, -0.1); put(S, 'inbeercrate', -3.0, 3.2, -0.2);
    put(S, 'inplasticstool', 3.6, -3.1, 0.3, 0xa83a2c);
    on(S, 'incefan', 0, 2.3, -1.9, 0.4);
    for (const x of [-1.8, 1.8]) batten(S, x, 3.1, x < 0 ? 1.4 : -1.0, 0xfff4e4, { alongZ: true, r: 7, p: 8 });
    doorway(S, F.s, 4, { w: 1.4, h: 2.3, double: true, c: 0x7a2a20, trim: 0x4a3a30, kind: 'glass', outside: 'street' });
    S.cam('open', [2.2, 2.1, 3.1], [-0.4, 1.1, -0.8], 54); S.L.amb = 'canteen';
  },

  // Da Shi's chaotic, smoke-filled office at three in the morning.
  precinct(S) {
    S.setMood('dim', { fog: 0.014, sun: '#b0c8c0', sunK: 0.8, exp: 1.6, wet: 0.04 }); S.style('office', 0.45); S.haze = 1.8;
    const R = rng(16);
    const r = room(S, 9, 8, 3.1, { wall: 'plaster', wc: 0xa8aca4, floor: 'terrazzo', fc: 0x84847e, ceil: 'plaster', cc: 0x9a9a94, trim: null, own: { wear: 0.45 }, holes: { e: [hole(5.6, 2.4, 1.1, 2.6)], w: [hole(1.3, 1.6, 1.1, 2.6)] } });
    const F = walls(S, r);
    dado(S, r, 0x6a80a0, { h: 1.05, line: 0x2a3a5a }); girders(S, r, [0.9], { w: 0.3, d: 0.3, mat: 'plaster', c: 0xa0a09a });
    windowIn(S, r, 'e', 5.6, 2.4, 1.1, 2.6, 'citynight', { style: 'alu', bays: 3, blinds: 0.5, blindC: 0x9a9c98, radiator: 0x9a9a94, gain: 1.4, lc: 0x5870b0, light: 0.5, shaft: 0.8 });
    windowIn(S, r, 'w', 1.3, 1.6, 1.1, 2.6, 'citynight', { style: 'alu', bays: 2, blinds: 0.75, blindC: 0x9a9c98, shift: 5, gain: 1.4, shaft: 0 });
    put(S, 'desk', 0, -0.8); put(S, 'desk', 0, -3.3);
    on(S, 'desklamp', -0.6, 0.76, -1.0, 0.5); on(S, 'inteajar', 0.15, 0.76, -1.0); on(S, 'thermos', 0.68, 0.76, -1.05); on(S, 'inashtray', -0.15, 0.76, -0.98, 1, undefined, { s: 1.2 });
    on(S, 'infiles', 0.55, 0.76, -0.65, 0.3, undefined, { s: 0.8 }); on(S, 'papers', -0.5, 0.76, -0.65, 0.2); on(S, 'innoodles', 0.15, 0.76, -0.62, 0.3, undefined, { s: 0.8 }); sheets(S, 5, -0.6, -1.05, 0.6, -0.55, 0.763, 4);
    smoke(S, -0.15, 0.85, -0.98, { size: 0.06, rate: 1.5, col: 0xaaaaaa, a: 0.07, life: 5, up: 0.25 });
    S.light(-0.5, 1.5, -0.8, WARM, 6, 1.3, { p: 8 });
    S.seat('a', 0, -1.52, 0, 'officechair'); S.seat('b', -0.5, 0.0, N + 0.2, 'chair'); S.seat('start', 0.75, 0.25, -2.5, 'chair'); S.L.seated = true;
    station(S, 3.95, -1.5, W, { i: 3, two: true, chair: false }); S.seat('c', 3.15, -1.6, W + 1.2, 'officechair'); S.light(3.5, 1.4, -1.6, 0x70a0ff, 4, 0.8, { p: 4 });
    station(S, -3.95, -0.6, E, { crt: true, seed: 2 }); station(S, -3.95, 1.2, E, { i: 9, seed: 3 });
    on(S, 'infiles', -0.4, 0.76, -3.3, 0.4); on(S, 'inbinders', 0.4, 0.76, -3.4); on(S, 'infiles', 0.05, 0.76, -3.15, 1.4, undefined, { s: 0.8 });
    F.n.pic('frenzy', 4.5, 2.05, 3.2, { c: 0x6a6e70, mat: 'metal' }); F.n.pic('clock', 1.55, 2.55, 0.42, { mount: 'none' }); F.e.pic('sign', 2.5, 2.3, 1.8, { v: 7, c: 0x8a8e92, mat: 'metal', f: 0.02 });
    F.n.pic('pennant', 1.2, 1.7, 0.5, { mount: 'none', off: 0.01 }); F.n.pic('pennant', 1.9, 1.65, 0.5, { mount: 'none', off: 0.01 });
    for (let i = 0; i < 4; i++) { F.n.prop('cabinet', 6.9 + i * 0.5); if (i !== 2) atop(S, F.n, 6.9 + i * 0.5, 0.35, 1.32, i % 2 ? 'inbinders' : 'infiles', R.range(-0.2, 0.2)); }
    shelving(S, F.w, 6.2, 7.9, { kind: 'files', rows: 4, h: 2.1, d: 0.42, c: 0x5a6068, bays: 1 });
    put(S, 'sofa', 2.6, 3.45, PI, 0x3a3430); on(S, 'inquilt', 3.2, 0.45, 3.45, 0.2);
    F.s.prop('incooler', 2.0); F.e.prop('inaircon', 0.6); put(S, 'incoatrack', -1.0, 3.6, 0, 0x2a3040);
    on(S, 'incarton', -2.6, 0, -3.5, 0.3); on(S, 'infiles', 1.3, 0, -1.0, 0.5); on(S, 'infiles', 1.25, 0, -1.5, 1.1);
    station(S, 1.9, 1.7, PI, { i: 5, seed: 4 });
    batten(S, 0, 3.1, -0.4, TUBE, { r: 8, p: 8, i: 0.7 }); batten(S, -2.6, 3.1, 2.0, TUBE, { r: 5, p: 4, i: 0.4, fl: 1 }); batten(S, 2.6, 3.1, 2.0, TUBE, { on: false });
    on(S, 'incefan', -2.2, 2.3, -1.8, 0.7);
    doorway(S, F.s, 4.6, { c: 0x4a5560, trim: 0x2a3440, kind: 'glass', transom: 0.4 });
    S.cam('open', [-2.6, 2.2, 3.4], [0.5, 1.1, -0.8], 52);
  },

  // The formal reception room of a senior cadre, around 1980.
  reunion(S) {
    S.setMood('warm', { sunK: 1.0, sat: 0.85, exp: 1.35 }); S.style('home', 0.2);
    const k = S.k;
    const r = room(S, 8, 7, 3.5, { wall: 'plaster', wc: 0xd8d0b8, floor: 'parquet', fc: 0x9a8068, ceil: 'plaster', cc: 0xc8c0ac, trim: 0x3a2418, own: { wear: 0.15 }, holes: { w: [hole(2.0, 1.8, 0.8, 2.9), hole(5.0, 1.8, 0.8, 2.9)] } });
    const F = walls(S, r);
    cornice(S, r, 0xd0c8b4, 1.4); if (!S.dry) for (const s of [-1, 1]) { k.box('plaster', 0xd0c8b4, 0, 3.4, -0.4 + s * 1.6, 4.4, 0.1, 0.15, { skip: 't' }); k.box('plaster', 0xd0c8b4, s * 2.125, 3.4, -0.4, 0.15, 0.1, 3.05, { skip: 'tfk' }); } wainscot(S, r, { h: 1.0, c: 0x6a4430 });
    [2.0, 5.0].forEach((t, i) => windowIn(S, r, 'w', t, 1.8, 0.8, 2.9, 'garden', { style: 'wood', bays: 3, rows: 3, depth: 0.4, curtain: 0x8a7448, tie: 0.4, cw: 0.5, net: 0.3, pelmet: 0x4a2e20, shift: i * 3, lc: 0xfff0d8, light: 0.8, gain: 1.1 }));
    rug(S, 0, -1.5, 4.6, 3.05, 0, { v: 1, c: 0xa89890 });
    F.n.prop('insofa', 4, 0xb8ac90, 0.1); put(S, 'inteatable', 0, -1.75, 0, undefined, { s: 1.15 }); on(S, 'teapot', 0, 0.543, -1.8); on(S, 'infruit', 0.4, 0.543, -1.7);
    S.seat('a', -0.5, -2.98, 0, null); S.seat('b', 1.9, -1.7, W - 0.35, 'inarmchair', { c: 0xb8ac90 }); put(S, 'inarmchair', -1.9, -1.7, E + 0.35, 0xb8ac90);
    for (const s of [-1, 1]) { put(S, 'inloungeset', s * 1.5, -3.1); on(S, 'inteajar', s * 1.5, 0.645, -3.05, s); }
    F.n.pic('grand', 4, 2.2, 2.8, { c: 0x3a2418, f: 0.08 });
    F.n.pic('callig', 1.95, 2.15, 0.42, { v: 1, mount: 'scroll' }); F.n.pic('callig', 6.05, 2.15, 0.42, { v: 2, mount: 'scroll' });
    bookwall(S, F.e, 1.1, 4.2, { h: 2.6, base: 0.8, rows: 5, c: 0x5a3a28, seed: 21 });
    F.s.prop('inaltar', 4, undefined, 0.08); F.s.pic('ink', 4, 2.3, 0.5, { mount: 'scroll' });
    put(S, 'inficus', -3.4, -3.0, 0.5); put(S, 'inficus', 3.4, -3.0, 2);
    put(S, 'inloungeset', 2.9, -0.9, 0.2); on(S, 'inreading', 2.9, 0.645, -1.0, 0.4, undefined, { s: 0.7 });
    // a ring chandelier
    if (!S.dry) { k.rod('metal', 0x9a7a40, [0, 3.5, -0.4], [0, 2.75, -0.4], 0.015, 6); for (let i = 0; i < 6; i++) { const a = i * PI / 3, x = Math.cos(a) * 0.45, z = -0.4 + Math.sin(a) * 0.45; k.rod('metal', 0x9a7a40, [0, 2.75, -0.4], [x, 2.8, z], 0.012, 5); k.cyl(1.4, 0xffd8a8, x, 2.8, z, 0.1, 0.16, { r2: 0.07, n: 14 }); } k.ball('metal', 0x9a7a40, 0, 2.72, -0.4, 0.07); }
    S.light(0, 2.5, -0.4, 0xffd0a0, 8, 1, { p: 9 });
    sconce(S, F.n, 1.0, 2.0); sconce(S, F.n, 7.0, 2.0);
    way(S, r, 'e', 5.6, { w: 1.3, h: 2.4, double: true, c: 0x5a3424, trim: 0x3a2418, to: 0 });
    S.start(3, 2.2, W); S.spot('front', 0, 0.2, 1.4, { r: 1, a: N }); S.cam('open', [-3.2, 2.2, 2.8], [0.5, 1.1, -1.8], 50); S.L.surface = 'soft'; S.L.amb = 'house';
  },
};
