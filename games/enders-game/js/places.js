// Every place in the story: what stands where, and where each character stands.
import { Layout } from './world.js';
import { lookFor } from './looks.js';
import { ARMIES, ROOM } from './battle.js';
import { FIELD } from './fleet.js';
import { fbm, ridge, smooth, lerp, clamp } from './util.js';

const PI = Math.PI, N = PI, S = 0, E = PI / 2, W = -PI / 2;
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);
const KIDS = ['kid1', 'kid2', 'kid3', 'kid4'];
const OTHER = ['condor', 'leopard', 'centipede', 'badger', 'griffin', 'tiger', 'rabbit', 'phoenix', 'sal', 'rat'];

// ---------------------------------------------------------------- fittings
function win(L, x, z, ry, y = 0.95, dress = 'curtains', o = {}) {
  L.put('window', x, z, { y, ry, s: o.s || 1 });
  if (dress) L.put(dress, x, z, { y, ry, s: o.s || 1, tint: dress === 'curtains' ? [0.8, 0.82, 0.86] : undefined });
  if (o.flowers) L.put('geraniums', x + Math.sin(ry) * 0.2, z + Math.cos(ry) * 0.2, { y: y + 0.01, ry });
  if (o.shaft) { const fx = Math.sin(ry), fz = Math.cos(ry); L.shaft(x, y + 1, z, x + fx * 3.2, 0, z + fz * 3.2, 0.7, o.shaft, 0.07); }
}
const lamp = (L, x, z, h = 2.9, i = 10, c = 0xffc080) => { L.put('pendant', x, z, { y: h - 1 }); L.light(x, h - 1.15, z, c, i, 11); };
const stand = (L, x, z, i = 6) => { L.put('floorlamp', x, z); L.light(x, 1.5, z, 0xffb870, i, 8); };
// A recessed ceiling panel with its light.
function panel(L, x, z, h, o = {}) {
  const w = o.w || 1.4, d = o.d || 0.5;
  L.box('metal', x, h - 0.06, z, w + 0.12, 0.06, d + 0.12, { tint: 0x606870 });
  L.box('glow', x, h - 0.075, z, w, 0.02, d, { tint: o.glow || [0.5, 0.56, 0.62] });
  if (o.i !== 0) L.light(x, h - 0.5, z, o.c || 0xd8e8ff, o.i || 8, o.r || 10);
}
// A compartment aboard a station or ship.
function bay(L, w, d, h, o = {}) {
  L.room(w, d, h, { wall: 'hull', tint: 0xb8c0c8, tile: 2.2, floor: 'deck', ftint: 0xa0a8b0, ftile: 2.4, ceil: 'hull', ctint: 0x808890, tech: 0x6a727c, strip: [0.12, 0.3, 0.45], surface: 'metal', cam: 3.2, speed: 0.8, reach: 1.8, ...o });
  L.amb = o.amb || 'hum';
  if (o.beams !== false) for (let z = -d / 2 + 2; z < d / 2 - 1; z += 3) L.box('metal', 0, h - 0.22, z, w, 0.22, 0.25, { tint: o.tech || 0x6a727c });
  return { x: w / 2 - 0.11, z: d / 2 - 0.11 };
}
const hatch = (L, x, z, ry) => { L.put('hatch', x, z, { ry }); L.decal('hazard', x + Math.sin(ry) * 0.6, 0.004, z + Math.cos(ry) * 0.6, [1.6, 0.8], null, { spin: ry, a: 0.75 }); };
// The three coloured guide lights that lead each army home.
function guide(L, x0, z0, x1, z1, cols, y = 1.2) {
  const alongX = Math.abs(x1 - x0) > Math.abs(z1 - z0), len = alongX ? Math.abs(x1 - x0) : Math.abs(z1 - z0);
  cols.forEach((c, i) => L.box('glow', (x0 + x1) / 2, y + i * 0.07, (z0 + z1) / 2, alongX ? len : 0.03, 0.035, alongX ? 0.03 : len, { tint: c }));
}
const kid = (L, i, x, z, yaw, o = {}) => L.person(KIDS[i % 4], x, z, yaw, { army: OTHER[i % OTHER.length], scale: 0.92 + (i % 4) * 0.04, ...o });
// A broad window onto space in the north wall.
function viewport(L, w, z, h, o = {}) {
  const y0 = o.y0 ?? 0.8, y1 = h - (o.top ?? 0.6), t = { tint: 0x5a626c };
  L.box('hull', 0, 0, z, w, y0, 0.4, { tint: 0x9098a0, tile: 3, solid: true, cam: true });
  L.box('hull', 0, y1, z, w, h - y1, 0.4, { tint: 0x9098a0, tile: 3 });
  L.box('metal', 0, y0 - 0.05, z + 0.1, w, 0.1, 0.5, t); L.box('metal', 0, y1 - 0.05, z + 0.05, w, 0.1, 0.5, t);
  L.box('glow', 0, y0 - 0.12, z + 0.21, w - 0.4, 0.03, 0.02, { tint: [0.12, 0.3, 0.45] });
  const n = Math.max(2, Math.round(w / 3.5));
  for (let i = 0; i <= n; i++) L.box('metal', -w / 2 + 0.15 + i * (w - 0.3) / n, y0, z, 0.3, y1 - y0, 0.45, t);
  L.extra('pane', { x: 0, y: (y0 + y1) / 2, z, w, h: y1 - y0, ry: 0 });
}
// A long barracks with bunks down both sides.
function bunks(L, o = {}) {
  const w = 6.4, d = 18, h = 3.3, B = bay(L, w, d, h, { tint: o.tint || 0xb8c0c8, strip: o.strip || [0.12, 0.3, 0.45] });
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const z = -6.6 + i * 2.5;
    if (s > 0 && i === 5) { L.put('locker', s * (B.x - 0.3), z, { ry: W }); continue; }
    L.put('bunk', s * (B.x - 0.5), z, { ry: s < 0 ? E : W, many: true });
    if (i % 2 === 0) L.put('deskpad', s * (B.x - 0.55), z + 0.3, { y: 0.51, ry: i });
    if (o.banner && i % 2) L.put('banner', s * (B.x - 0.02), z + 1.25, { y: 2.9, ry: s < 0 ? E : W, tint: o.banner, sv: [0.3, 0.8, 1] });
  }
  for (let z = -6; z <= 6; z += 4) panel(L, 0, z, h, { w: 0.5, d: 2, i: 7, c: o.c });
  hatch(L, 0, B.z, N);
  guide(L, -B.x + 0.05, 7.3, -B.x + 0.05, 8.8, o.guide || [[0.6, 0.05, 0.03], [0.6, 0.45, 0.05], [0.6, 0.45, 0.05]]);
  guide(L, -B.x, B.z - 0.05, -1.4, B.z - 0.05, o.guide || [[0.6, 0.05, 0.03], [0.6, 0.45, 0.05], [0.6, 0.45, 0.05]]);
  L.mark('door', 0, 7.9, N);
  return B;
}
const forest = (L, near, far, n, area, skip) => {
  L.scatter(near, n, area, { skip, pad: 4 });
  const [x0, x1, z0, z1] = area;
  L.scatter(far, n * 2, [x0 - 160, x1 + 160, z0 - 160, z1 + 120], { skip: (x, z) => (x > x0 && x < x1 && z > z0 && z < z1) || skip(x, z), s0: 1, s1: 1.7, shadow: false });
};
const GREEN = { a: 'grass', b: 'soil', tintA: [0.55, 1.2, 0.7], tintB: [1.1, 1.1, 1.1], forest: 0.7 };
const MEADOW = { color: 0x3a6a28, tip: 0xa8b858, tall: 0.35 };

const SETS = {
  // ------------------------------------------------------------ Earth
  briefing(L) {
    const h = 3.6, B = bay(L, 9, 8, h, { tint: 0x707a88, ftint: 0x707880, tech: 0x40464e, strip: [0.08, 0.2, 0.4] });
    L.put('brieftable', 0, -0.6);
    L.extra('holo', { x: 0, y: 1.55, z: -0.6, r: 0.5, color: 0x50a0ff });
    L.light(0, 1.9, -0.6, 0x60a0ff, 9, 8);
    L.mark('a', -1.3, 0.75, [1.3, 0.75]); L.mark('b', 1.3, 0.75, [-1.3, 0.75]);
    L.put('wallscreen', 0, -B.z + 0.05, { y: 1.9, s: 1.3 }); L.light(0, 2, -3, 0x5080c0, 6, 7);
    for (const s of [-1, 1]) {
      L.put('terminal', s * 3.2, -B.z + 0.45); L.put('rack', s * (B.x - 0.5), -1.2, { ry: s < 0 ? E : W }); L.put('rack', s * (B.x - 0.5), -0.2, { ry: s < 0 ? E : W });
      L.put('chair2', s * 2.2, -0.6, { ry: s < 0 ? E : W, solid: false });
      L.decal('fleet', s * (B.x - 0.02), 1.8, 1.6, 1.1, s < 0 ? E : W, { a: 0.8 });
    }
    L.put('chair2', -0.8, -1.8, { solid: false }); L.put('chair2', 0.8, -1.8, { solid: false });
    hatch(L, 2.6, B.z, N);
    panel(L, 0, 1.2, h, { i: 5, c: 0xa0c0ff, glow: [0.25, 0.32, 0.45], w: 2.4, d: 0.3 });
    L.shaft(0, h, 0.6, 0, 0, 0.6, 1.4, 0x80a0ff, 0.05);
    L.focus = { x: 0, y: 1.5, z: -3 };
    L.dress('station', 0.6);
  },

  clinic(L) {
    const h = 3.1;
    L.room(7, 6.4, h, { wall: 'plaster', tint: 0xd8e8e8, floor: 'marble', ftint: [0.8, 0.95, 1.0], ftile: 3, ceil: 'plaster', ctint: 0xe0e8e8, tech: 0x8aa8b0, surface: 'stone' }); L.amb = 'hum';
    L.seat('s1', 'examchair', 0, -0.4, S, { seat: 0.5 });
    L.put('medrig', -1.0, -0.75, { ry: E - 0.25, solid: 0.3 });
    L.mark('b', 1.15, 0.1, [0, -0.4]);
    L.put('medcab', -1.6, -2.75); L.put('medcab', 0.6, -2.75);
    L.put('wallscreen', 3.39, -0.8, { y: 1.7, ry: W, s: 0.6 });
    win(L, -3.39, 0.6, E, 1.0, null, { s: 1.1, shaft: 0xd0e0ff });
    L.put('door', 2.2, 3.09, N); L.put('chair2', -2.6, 2.5, { ry: N + 0.5, solid: false }); L.put('chair2', -1.9, 2.6, { ry: N, solid: false });
    L.put('stool', 1.9, -1.6); L.cyl('steel', 0, 2.6, -0.4, 0.4, 0.08, { tint: 0xd0d8e0 }); L.cyl('glow', 0, 2.59, -0.4, 0.33, 0.01, { tint: [0.6, 0.7, 0.75] }); L.cyl('steel', 0, 2.68, -0.4, 0.03, 0.45, { n: 8 });
    L.light(0, 2.3, -0.2, 0xe8f4ff, 8, 8); L.light(-0.8, 1.4, -0.4, 0x60c0ff, 2, 3);
    panel(L, -2, 1.5, h, { i: 4 }); panel(L, 2, 1.5, h, { i: 4 });
    L.decal('caution', 2.6, 1.6, -3.08, 0.6, S, { a: 0.8 });
    L.cam('game:seizure', [1.9, 1.6, 2.3], [0.1, 1.0, -0.4], 50, [[1.4, 1.9, 2.8], [0.2, 0.9, -0.4], 70]);
    L.dress('clean', 0.8);
  },

  classroom(L) {
    const h = 3.4;
    L.room(10, 9, h, { wall: 'plaster', tint: 0xd0d8c8, floor: 'checker', ftint: [1.3, 1.3, 1.25], ftile: 2.2, trim: 0x6a5a48, dado: 'wood', dadoTint: 0x7a8a90, crown: 0xe0e0d8, cam: 3, speed: 0.75, surface: 'stone' }); L.amb = 'room';
    L.put('blackboard', -1.2, -4.38, { y: 1.1, s: 1.5 }); L.put('wallscreen', 2.6, -4.38, { y: 1.9, s: 0.8 });
    L.put('officedesk', -2.8, -3.0, { s: 0.85 }); L.put('globe', 4.3, -3.8); L.put('wallclock', -1.2, -4.39, { y: 3.15 });
    L.mark('b', 0.2, -3.1, [3.5, 3]);
    for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) {
      const x = -3.3 + i * 1.9, z = -1.2 + j * 1.7;
      L.put('classdesk', x, z);
      if (i === 2 && j === 1) { L.mark('x1', x + 0.75, z + 0.4, [x, z - 0.2]); continue; }
      if (i === 3 && j === 1) { L.mark('c', x + 0.9, z + 0.4, [x - 1.2, z + 0.4]); continue; }
      if ((i + j) % 2 === 0) L.person((i + j * 3) % 4 ? 'pupil2' : 'pupil', x, z + 0.36, N, { pose: 'sit', seat: 0.43 });
      else if (j === 2) L.put('backpack', x + 0.5, z + 0.2, { ry: i, clutter: true });
    }
    for (const z of [-2.4, 0.2, 2.8]) win(L, -4.89, z, E, 1.1, null, { s: 1.2, shaft: 0xe0e8ff });
    L.mark('x2', -4.0, -2.4, W);
    L.put('door', 4.89, 3.6, W); L.mark('door', 4.1, 3.5, [-1, -2]);
    L.put('noticeboard', 4.89, -1.5, { y: 1.8, ry: W }); L.put('shelf', -2.5, 4.15, { ry: N, s: 0.8 }); L.put('cabinet', 0.2, 4.05, N); L.put('cabinet', 0.7, 4.05, N);
    L.put('oldshelf', 4.6, -3.0, { ry: W, s: 0.7 });
    for (const x of [-2.5, 2.5]) for (const z of [-2, 1.8]) panel(L, x, z, h, { i: 6, c: 0xfff4e8, glow: [0.6, 0.6, 0.55] });
    L.dress('school', 0.8);
  },

  schoolhall(L) {
    const h = 3.4;
    L.inside(h, { cam: 3, speed: 0.8, surface: 'stone' }); L.area(-2.2, 8, -14, 10); L.amb = 'room';
    const o = { wall: 'plaster', tint: 0xc8c8b0, floor: 'checker', ftint: [1.2, 1.15, 1.05], ftile: 2, trim: 0x5a4a38, dado: 'wood', dadoTint: 0x6a7a70 };
    L.shell(-2.2, 2.2, -14, 10, h, { ...o, gaps: { e: [[-11.5, 3.4, 3]] } });
    L.shell(2.2, 8, -13.2, -9.8, h, { ...o, gaps: { w: null } });
    for (let i = 0; i < 6; i++) { const z = -8 + i * 2.7; L.put('lockers', -1.85, z, { ry: E, many: true }); if (i !== 2 && i !== 5) L.put('lockers', 1.85, z, { ry: W, many: true }); }
    L.put('door', 2.09, -2.6, W); L.put('door', 0, 9.89, N); L.put('door', 7.89, -11.5, W);
    L.mark('door', 0, 8.6, N);
    L.mark('a', 0, 1.2, N); L.mark('b', 0, 0.1, S); L.mark('c', -1.0, 0.7, [0, 1.2]); L.mark('d', 1.0, 0.6, [0, 1.2]);
    L.mark('x1', 6.4, -11.5, W);
    L.put('noticeboard', -2.09, -11.5, { y: 1.8, ry: E }); L.put('noticeboard', 5, -13.09, { y: 1.8 });
    win(L, 0, -13.89, S, 1.0, null, { s: 1.3, shaft: 0xe0e8ff }); win(L, 4.5, -9.91, N, 1.1, null, { s: 1.1 });
    for (let z = -12; z <= 8; z += 4) panel(L, 0, z, h, { i: 6, c: 0xfff4e8, glow: [0.6, 0.6, 0.55], w: 0.5, d: 1.6 });
    panel(L, 5.5, -11.5, h, { i: 5 });
    L.cam('game:stilson', [1.3, 1.5, 3.6], [0, 0.9, 0.6], 55, [[0.9, 1.9, 4.2], [0, 0.8, 0.6], 72]);
    L.dress('school', 1);
  },

  home(L) {
    const h = 3.0;
    L.room(11, 8, h, { wall: 'wallpaper', tint: 0xe8dcc8, tile: 1.6, floor: 'floor', trim: 0x8a6848, crown: 0xe0d8c8, cam: 3, speed: 0.7 }); L.amb = 'room';
    L.box('checker', -3.2, 0, -2.6, 4.4, 0.008, 2.6, { tint: [1.3, 1.25, 1.15], tile: 2, flat: true });
    L.put('fridge', -4.8, -3.5); L.put('counter', -3.2, -3.58); L.put('stove', -1.7, -3.55); L.put('sink', -0.6, -3.6);
    win(L, -0.6, -3.89, S, 1.2, 'curtains', { flowers: true, s: 0.9 });
    L.put('wallclock', -1.7, -3.89, { y: 2.3 });
    const T = [-2.6, -0.6];
    L.put('ktable', ...T); lamp(L, T[0], T[1], h, 10);
    L.seat('s1', 'kchair', -2.6, 0.2, N); L.seat('s2', 'kchair', -1.35, -0.6, W); L.seat('s3', 'kchair', -2.6, -1.4, S);
    L.put('kchair', -3.85, -0.6, { ry: E, solid: false });
    L.marks.s1.out = [-2.6, 0.9];
    // living end
    L.put('sofa', 2.6, -3.3); L.put('coffeetable', 2.6, -2.1); L.put('rug', 2.6, -1.8, { s: 1.5 });
    L.put('painting', 2.6, -3.89, { y: 1.9, s: 1.3 }); stand(L, 1.1, -3.4); L.put('shelf', 4.4, -3.68, { s: 0.9 });
    L.put('armchair', 4.6, -1.2, W - 0.3);
    win(L, 5.39, 1.2, W, 0.95, 'drapes', { shaft: 0xfff0d0 }); win(L, -5.39, 1.0, E, 0.95, 'curtains', { shaft: 0xfff0d0 });
    L.put('stairs', -3.4, 3.3, { ry: W, solid: false }); L.solid(-2.0, 3.3, [1.55, 0.58]);
    L.put('door', 2.4, 3.89, N); L.put('coatrack', 3.9, 3.89, N); L.put('sidetable', 0.9, 3.6, N); L.put('painting2', 0.9, 3.89, { y: 1.8, ry: N, s: 0.9 });
    L.put('dresser', -5.05, -1.4, { ry: E, s: 0.9 });
    lamp(L, 2.6, 0.5, h, 7);
    L.mark('door', 2.4, 3.1, N); L.mark('a', 0.6, 1.0, [1.8, 0.4]); L.mark('b', 1.8, 0.3, [0.6, 1.0]); L.mark('c', -0.6, 0.6, [0.6, 1.0]);
    L.mark('d', 3.6, 0.8, [0.6, 1.0]); L.mark('e', -3.6, 1.6, [0, 1.5]);
    L.dress('home', 0.8);
  },

  bedroom(L, look) {
    const h = 2.9, night = look === 'night';
    L.room(6.4, 6, h, { wall: 'wallpaper', tint: 0xa8b8c8, tile: 1.6, floor: 'floor', trim: 0xc8c0b0, crown: 0xd8d4c8, cam: 2.8 }); L.amb = night ? 'night' : 'room';
    // bunk beds
    const bx = -2.5, bz = -1.6, wood = { tint: 0x9a7048 };
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.box('wood', bx + sx * 0.55, 0, bz + sz * 1.02, 0.08, 2.1, 0.08, { ...wood, cast: true });
    for (const y of [0.3, 1.5]) {
      L.box('wood', bx, y, bz, 1.1, 0.1, 2.05, { ...wood, cast: true });
      L.box('linen', bx, y + 0.1, bz, 1.0, 0.16, 1.96, { tint: 0xe8e4dc, bevel: 0.04 });
      L.box('quilt', bx, y + 0.12, bz + 0.3, 1.04, 0.17, 1.4, { tile: 1, bevel: 0.04 });
      L.box('linen', bx, y + 0.26, bz - 0.72, 0.6, 0.1, 0.36, { tint: 0xf0ece4, bevel: 0.04 });
    }
    L.box('wood', bx + 0.55, 1.85, bz - 0.4, 0.05, 0.08, 1.2, wood);
    for (let i = 0; i < 5; i++) L.box('wood', bx + 0.58, 0.4 + i * 0.3, bz + 0.6, 0.04, 0.04, 0.45, wood);
    L.solid(bx, bz, [0.6, 1.05]).cam = true;
    L.mark('s1', bx, bz - 0.15, S, { seat: 0.56, out: [bx + 1.1, bz] });
    L.put('chest', 0.3, -2.6); L.put('mask', -1.0, 2.5, { y: 0.52, ry: 2.6 }); L.put('toyrocket', -0.7, 2.55, { y: 0.5 });
    L.put('desk', 2.75, -0.6, W); L.put('kchair', 2.2, -0.6, { ry: E + 0.3, solid: false }); L.light(2.6, 1.3, -0.3, 0xffb070, night ? 2 : 3, 5);
    win(L, 2.0, -2.89, S, 1.0, 'curtains', { shaft: night ? 0x6080d0 : 0xffe0b0 });
    L.light(1.8, 1.8, -2.3, night ? 0x6080e0 : 0xffe0c0, night ? 6 : 4, 7);
    L.put('wardrobe', 2.75, 1.8, { ry: W, s: 0.9 }); L.put('door', 0.8, 2.89, N);
    L.put('rug', 0, 0.6, { s: 1.2 }); L.put('trains', -2.3, 1.2, E); L.put('trunk', -0.85, 2.55, N);
    L.put('painting3', -3.09, 1.0, { y: 1.7, ry: E }); L.decal('poster', -1.1, 1.7, -2.88, 0.9, S, { a: 0.9 });
    if (!night) lamp(L, 0, 0.3, h, 8); else { L.put('pendant', 0, 0.3, { y: h - 1 }); L.light(0, 2.2, 0.5, 0x8098e0, 3, 7); }
    L.mark('a', -0.3, 0.6, [0.6, 0.1]); L.mark('b', night ? -1.5 : 0.6, night ? -1.3 : 0.1, night ? [bx, bz] : [-0.3, 0.6]); L.mark('c', 0.6, 2.0, [0.3, 0.3]);
    L.dress('home', 0.8);
  },

  parlor(L) {
    const h = 3.1;
    L.room(8, 7, h, { wall: 'wallpaper', tint: 0xc0b098, tile: 1.6, floor: 'floor', trim: 0x6a4a34, dado: 'darkwood', crown: 0xd0c4b0 }); L.amb = 'room';
    L.put('hearth', 0, -3.1); L.put('shelf', -2.5, -3.2); L.put('shelf', 2.5, -3.2);
    L.put('rug', 0, -0.6, { s: 1.6 }); L.put('sofa', -3.3, 0.2, E); L.put('armchair', 3.0, -1.0, W - 0.4); L.put('armchair', 3.0, 1.4, W + 0.4);
    L.put('coffeetable', -2.0, 0.2, E); stand(L, -3.4, -1.5); stand(L, 3.4, 0.2);
    win(L, 3.89, -2.3, W, 1.0, 'drapes', { shaft: 0xffe8c8 }); win(L, -3.89, 2.3, E, 1.0, 'drapes');
    L.put('door', 1.5, 3.39, N); L.put('clock', -0.6, 3.15, N); L.put('sideboard', -2.2, 3.1, N); L.put('painting', -2.2, 3.39, { y: 2.1, ry: N });
    L.put('painting2', 3.89, 0.2, { y: 2.2, ry: W, s: 0.8 });
    lamp(L, 0, 0, h, 8);
    L.mark('a', -0.2, 0.9, [0.4, -0.8]); L.mark('b', 0.4, -0.8, [-0.2, 0.9]); L.mark('c', -1.2, -0.4, [0.2, 0.2]); L.mark('d', -1.1, -1.4, [0.2, 0.2]);
    L.dress('home', 0.6);
  },

  study(L, look) {
    const h = 2.9, night = look === 'night';
    L.room(6.6, 6, h, { wall: 'plaster', tint: 0xb8b0a0, floor: 'carpet', ftint: 0x6a5a58, trim: 0x6a5040, crown: 0xd0c8b8 }); L.amb = night ? 'night' : 'room';
    L.put('computer', 0, -2.45); L.put('kchair', 0.9, -1.75, { ry: N + 0.5, solid: false });
    L.light(0, 1.3, -2.0, 0x70a8ff, night ? 7 : 2, 6);
    L.put('shelf', -2.1, -2.7); L.put('oldshelf', 2.1, -2.65, { s: 0.9 });
    L.put('noticeboard', 3.19, -0.5, { y: 1.7, ry: W }); L.put('cabinet', 2.85, 0.9, W); L.put('cabinet', 2.85, 1.4, W);
    win(L, -3.19, 0, E, 0.95, 'drapes', { shaft: night ? 0x6080d0 : 0xfff0d0 });
    L.put('armchair', -2.4, 1.9, 2.4); stand(L, -2.9, 1.0, night ? 4 : 3);
    L.put('door', 1.2, 2.89, N); L.put('globe', -0.4, 2.5); L.put('painting', 0, -2.89, { y: 2.1, s: 0.9 });
    L.put('papers', -1.2, -2.2, { s: 1.2 }); L.put('books', 1.2, -2.6);
    if (!night) lamp(L, 0, 0.3, h, 8); else L.light(-1, 2.2, 1.5, 0x8098e0, 3, 7);
    L.mark('a', -0.6, -1.0, [0.7, -0.6]); L.mark('b', 0.7, -0.5, [-0.6, -1.0]);
    L.focus = { x: 0, y: 1.2, z: -2.5 };
    L.dress('home', 0.7);
  },

  // ------------------------------------------------------------ Battle School
  shuttle(L) {
    const h = 3.0, w = 5.2, d = 13;
    L.inside(h, { cam: 2.6, surface: 'soft' }); L.area(-w / 2, w / 2, -d / 2, d / 2); L.amb = 'hum';
    L.shell(-w / 2, w / 2, -d / 2, d / 2, h, { wall: 'padded', tint: 0xa8a8a0, tile: 1.6, floor: 'carpet', ftint: 0x707888, ceil: 'padded', ctint: 0x9098a0, gaps: { e: null }, bare: true });
    L.wall('carpet', w / 2, -d / 2, w / 2, d / 2, h, { tint: 0x8088a0, tile: 2.5, bare: true }); // the wall carpeted like a floor
    for (let z = -5.5; z <= 5.5; z += 2.2) { L.box('metal', 0, h - 0.15, z, w, 0.15, 0.2, { tint: 0x707880 }); L.box('metal', -w / 2 + 0.15, 0, z, 0.12, h, 0.2, { tint: 0x707880 }); }
    for (const s of [-1, 1]) L.box('glow', s * 0.45, 0.005, 0, 0.04, 0.01, d - 1, { tint: [0.5, 0.3, 0.08] });
    let k = 0;
    for (let r = 0; r < 5; r++) for (const x of [-1.9, -1.1, 1.1, 1.9]) {
      const z = -2.6 + r * 1.5, name = x === 1.1 && r === 1 ? 's1' : x === 1.1 && r === 2 ? 's2' : x === -1.1 && r === 1 ? 's3' : null;
      if (name) L.seat(name, 'seatpod', x, z, N, { seat: 0.44 });
      else { L.put('seatpod', x, z, { ry: N, many: true }); if (k++ % 3 !== 2) kid(L, k, x, z, N, { army: 'launch', pose: 'sit', seat: 0.44, scale: 0.85 + (k % 3) * 0.03 }); }
    }
    L.mark('b', 0, -4.0, S);
    // the ladder Graff hooks his feet under
    for (const s of [-1, 1]) L.box('steel', s * 0.3, 0, -4.7, 0.05, h, 0.05, { tint: 0xa0a8b0 });
    for (let y = 0.3; y < h; y += 0.35) L.box('steel', 0, y, -4.7, 0.6, 0.04, 0.04, { tint: 0xa0a8b0 });
    L.put('terminal', -1.6, -6.0); L.put('terminal', 1.6, -6.0); L.put('wallscreen', 0, -6.38, { y: 2.2, s: 0.5 });
    hatch(L, 0, 6.39, N);
    for (let z = -4.4; z <= 5; z += 2.2) panel(L, 0, z, h, { w: 0.4, d: 1.2, i: Math.abs(z) < 3 || Math.abs(z) > 4 ? 9 : 0 });
    L.decal('caution', -2.48, 1.9, -4.4, 0.7, E); L.decal('number', -2.48, 1.9, 0, 0.9, E, { a: 0.6 }); L.decal('label', -2.48, 1.8, 2.2, 0.6, E);
    L.cam('game:liftoff', [-0.3, 1.9, -3.6], [0.9, 0.9, -0.8], 55, [[-0.2, 2.2, -3.8], [1.0, 0.8, -0.8], 75]);
    L.cam('game:grab', [-0.4, 1.8, -2.6], [1.1, 1.0, -0.3], 58, [[-0.3, 2.3, -3.2], [1.1, 0.9, -0.3], 75]);
  },

  dock(L) {
    const h = 5, w = 14, d = 10, B = bay(L, w, d, h, { gaps: { n: null }, cam: 3.6 });
    viewport(L, w, -d / 2, h, { y0: 0.7, top: 0.8 });
    L.extra('planet', { tex: 'earth', clouds: true, x: -260, y: -330, z: -700, r: 420 });
    L.extra('spin', { m: 'battlestation', x: 120, y: 30, z: -320, s: 1.6, rx: 0.5, rz: 0.3, rate: 0.04 });
    L.extra('drift', { m: 'starship', n: 3, span: 500, y: 60, rise: 40, z: -420, depth: 100, v: 12, s: 1.2 });
    hatch(L, B.x, 1.5, W); L.mark('door', 6.0, 1.5, E);
    L.mark('a', -0.8, -2.6, [0.8, -2.8]); L.mark('b', 0.8, -2.8, [-0.8, -2.6]); L.mark('c', 2.6, -1.6, [0.8, -2.8]);
    for (const [x, z, r] of [[-5.8, 2.5, 0.1], [-5.9, 1.2, -0.1], [-4.5, 3.9, 0.3], [5.6, -3.2, 0.2]]) L.put('cargo', x, z, r);
    L.put('cargo', -5.8, 2.5, { y: 1.02, ry: 0.4, s: 0.8, solid: false });
    L.put('terminal', -3.5, B.z - 0.4, N); L.put('terminal', 3.5, -4.2, { ry: 0.3 }); L.put('wallscreen', -B.x + 0.05, -1.5, { y: 2.2, ry: E });
    L.put('mbench', -1, 3.8, { many: false }); L.put('mbench', 2.5, 3.8);
    for (let x = -4; x <= 4; x += 2) L.decal('chevrons', x, 0.004, 1.5, 1.4, null, { spin: -PI / 2, a: 0.6 });
    L.decal('number', -B.x + 0.02, 3.6, 2.5, 1.6, E, { a: 0.6 }); L.decal('fleet', 0, 2.6, B.z - 0.02, 2, N, { a: 0.7 });
    for (const x of [-4, 0, 4]) panel(L, x, 0.5, h, { w: 2, i: 12, r: 12 });
    L.focus = { x: 0, y: 2, z: -8 };
    L.dress('station', 1);
  },

  tug(L) {
    const h = 3.6, w = 8, d = 9, B = bay(L, w, d, h, { gaps: { n: null }, tint: 0xb0a898, ftint: 0x908880, tech: 0x6a6058, strip: [0.5, 0.28, 0.08] });
    viewport(L, w, -d / 2, h, { y0: 0.8, top: 0.5 });
    L.put('asteroid2', 260, -700, { y: 40, s: 70, sv: [80, 50, 50], ry: 0.6, solid: false, shadow: false, tint: [1.6, 1.5, 1.4] });
    L.extra('planet', { tex: 'mars', x: -500, y: 120, z: -1200, r: 70 });
    L.put('tug', -60, -160, { y: -25, ry: 1.2, s: 1.5, solid: false, shadow: false });
    for (let i = 0; i < 14; i++) L.put(i % 2 ? 'asteroid' : 'asteroid2', L.r.range(-500, 500), L.r.range(-900, -300), { y: L.r.range(-100, 200), s: L.r.range(4, 20), ry: i, rx: i, many: true, shadow: false, solid: false });
    L.mark('a', -0.7, -2.4, [0.8, -2.5]); L.mark('b', 0.8, -2.5, [-0.7, -2.4]);
    L.put('terminal', -2.9, -3.6, 0.3); L.put('terminal', 2.9, -3.6, -0.3);
    L.put('seatpod', -2.6, -2.6, { ry: N + 0.3 }); L.put('seatpod', 2.6, -2.6, { ry: N - 0.3 });
    L.put('cargo', -3.2, 2.8, 0.1); L.put('cargo', -3.2, 1.5, -0.1); L.put('rack', B.x - 0.5, 2.5, W); L.put('cot', B.x - 0.6, 0, 0);
    L.put('wallscreen', -B.x + 0.05, -0.8, { y: 1.8, ry: E, s: 0.7 });
    hatch(L, 0, B.z, N);
    panel(L, 0, 0, h, { i: 8, c: 0xffe0c0, glow: [0.6, 0.45, 0.3] }); panel(L, 0, 3, h, { i: 5, c: 0xffe0c0, glow: [0.6, 0.45, 0.3] });
    L.focus = { x: 0, y: 1.8, z: -8 };
    L.dress('station', 1.2);
  },

  barracks(L) {
    const B = bunks(L);
    L.mark('x1', B.x - 1.2, 5.9, E); L.mark('x2', -B.x + 0.9, 7.9, W);
    L.mark('c', 0.6, -3.5, S); L.mark('d', -1.4, 1.5, E); L.mark('e', 1.3, -0.5, W);
    L.mark('a', -0.6, 3.6, [0.6, 2.6]); L.mark('b', 0.6, 2.6, [-0.6, 3.6]);
    L.put('wallscreen', 0, -B.z + 0.05, { y: 1.8, s: 0.8 }); L.put('locker', -2.1, -B.z + 0.3); L.put('locker', 2.1, -B.z + 0.3);
    [[-1.6, -5.5, E], [1.6, -6, W], [-1.5, -2.4, 1], [1.5, -4.8, W]].forEach(([x, z, r], i) => kid(L, i, x, z, r, { army: 'launch', scale: 0.86, talk: i % 2 === 0 }));
    L.dress('station', 0.8);
  },

  army(L, look) {
    const army = ARMIES[look] ? look : 'dragon', A = ARMIES[army], messy = army === 'rat';
    const rgb = c => [((c >> 16) & 255) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255].map(v => v * v);
    const G = { sal: [[0.05, 0.5, 0.1], [0.05, 0.5, 0.1], [0.3, 0.15, 0.05]], dragon: [[0.3, 0.3, 0.32], [0.7, 0.25, 0.03], [0.3, 0.3, 0.32]] }[army] || [rgb(A[1]), rgb(A[2]), rgb(A[1])];
    const B = bunks(L, { banner: A[1], guide: G, strip: rgb(A[3]).map(v => v * 0.4) });
    L.put('banner', 0, -B.z + 0.05, { y: 2.9, tint: A[1], s: 1.3 });
    for (const s of [-1, 1]) L.put('banner', s * 1.9, -B.z + 0.05, { y: 2.8, tint: A[2] });
    L.mark('a', -0.5, 3.4, [0.6, 2.3]); L.mark('b', 0.6, 2.3, [-0.5, 3.4]); L.mark('c', 1.4, 4.6, [-0.5, 3.4]); L.mark('d', 0.2, 1.5, [0.6, 2.3]);
    if (army === 'dragon') L.mark('d', -1.4, 2.0, [-0.5, 3.4]);
    [[-1.6, -1.5, E], [1.6, -2.5, W], [-1.5, -5, 1.2], [1.5, -6, -1.2], [0.3, -7, 0]].forEach(([x, z, r], i) => kid(L, i, x, z, r, { army, talk: i % 2 === 1, scale: army === 'dragon' ? 0.88 : 1 }));
    if (messy) for (let i = 0; i < 26; i++) L.put(L.r.pick(['duffel', 'shoes', 'papers', 'casebox', 'toys', 'backpack', 'books']), L.r.pick([-1, 1]) * L.r.range(1.3, 1.9), L.r.range(-7, 6.5), { ry: L.r() * 6, many: true, clutter: true, solid: false });
    L.dress('station', messy ? 2 : 0.6);
  },

  mess(L, look) {
    const cmd = look === 'cmd', h = cmd ? 3.6 : 5, w = cmd ? 10 : 18, d = cmd ? 9 : 16;
    const B = bay(L, w, d, h, cmd ? { tint: 0xb0a090, floor: 'floor', ftint: 0xc0a890, tech: 0x6a5a50, strip: [0.5, 0.3, 0.1], surface: 'wood' } : { cam: 3.6 });
    if (cmd) {
      for (const [x, z] of [[-2.8, -2], [2.8, -2], [-2.8, 1.8], [2.8, 1.8]]) {
        L.cyl('darkwood', x, 0.72, z, 0.7, 0.05, { solid: true }); L.cyl('steel', x, 0, z, 0.06, 0.72, { n: 10, tint: 0x806040 }); L.cyl('steel', x, 0, z, 0.35, 0.04, { tint: 0x806040 });
        for (let i = 0; i < 3; i++) { const a = i * 2.1 + x; L.put('chair2', x + Math.sin(a) * 1.0, z + Math.cos(a) * 1.0, { ry: a + PI, solid: false }); }
        L.cyl('glow', x, 0.77, z, 0.05, 0.1, { n: 10, tint: [0.8, 0.5, 0.2] });
        lamp(L, x, z, h, 6);
      }
      OTHER.slice(0, 6).forEach((a, i) => L.put('banner', (i < 3 ? -1 : 1) * (B.x - 0.05), -2.5 + (i % 3) * 2.5, { y: 3.1, ry: i < 3 ? E : W, tint: ARMIES[a][1], s: 0.9 }));
      L.put('counter2', 0, -B.z + 0.4, { s: 0.8 });
      kid(L, 2, -2.8 + Math.sin(-2.8) * 1.0, -2 + Math.cos(-2.8) * 1.0, -2.8 + PI, { pose: 'sit', seat: 0.46, army: 'griffin', talk: true });
      kid(L, 1, 2.8 + Math.sin(2.8) * 1.0, -2 + Math.cos(2.8) * 1.0, 2.8 + PI, { pose: 'sit', seat: 0.46, army: 'badger' });
      L.mark('a', -0.6, 0.4, [0.6, -0.2]); L.mark('b', 0.6, -0.2, [-0.6, 0.4]);
      hatch(L, 0, B.z, N); L.dress('clean', 0.6);
      return;
    }
    L.extra('board', { x: 0, y: 2.9, z: -B.z + 0.08, w: 9, h: 3, ry: 0 });
    L.box('metal', 0, 1.3, -B.z + 0.03, 9.3, 3.2, 0.08, { tint: 0x30343a });
    L.light(0, 2.8, -6.5, 0xffb060, 14, 12);
    let k = 0;
    for (const x of [-5.5, 0, 5.5]) for (const z of [-3.5, 0, 3.5]) {
      if (x === 0 && z === 0) continue;
      L.put('messtable', x, z, { many: true });
      for (let i = 0; i < 2; i++) { if ((k + i) % 3 === 2) continue; const s = i ? 1 : -1; kid(L, k + i * 3, x - 0.8 + i * 1.3, z + s * 0.72, s > 0 ? N : S, { pose: 'sit', seat: 0.45, talk: (k + i) % 2 === 0 }); }
      k++;
    }
    L.put('messtable', 0, 0.9, { many: true });
    L.mark('a', -0.6, -0.6, [0.7, -0.8]); L.mark('b', 0.7, -0.8, [-0.6, -0.6]);
    L.put('counter2', -B.x + 0.5, -2, E); L.put('counter2', -B.x + 0.5, 2.5, E);
    OTHER.slice(0, 5).forEach((a, i) => L.put('banner', B.x - 0.05, -5 + i * 2.5, { y: 4.3, ry: W, tint: ARMIES[a][1], s: 1.3 }));
    for (const x of [-5.5, 0, 5.5]) for (const z of [-3, 3]) panel(L, x, z, h, { w: 2.5, i: x === 0 || z < 0 ? 14 : 0, r: 14, c: 0xfff0e0 });
    hatch(L, 0, B.z, N);
    L.focus = { x: 0, y: 2.5, z: -8 };
    L.dress('station', 1);
  },

  gameroom(L) {
    const h = 4.2, B = bay(L, 14, 12, h, { tint: 0x6a6488, floor: 'carpet', ftint: 0x302848, tech: 0x3a3650, strip: [0.5, 0.12, 0.5], surface: 'soft', amb: 'arcade' });
    const cols = [0x40c0ff, 0xff50c0, 0x60ff90, 0xffa040];
    [[0, -1.2], [-4.2, -3.4], [4.2, -3.4], [-4.4, 2.6]].forEach(([x, z], i) => {
      L.put('holotable', x, z); L.extra('holo', { x, y: 1.75, z, r: 0.65, color: cols[i], color2: cols[(i + 1) % 4] }); L.light(x, 2.4, z, cols[i], 5, 8);
      if (i) { kid(L, i, x + 1.3, z + 0.4, yawTo(x + 1.3, z + 0.4, x, z)); kid(L, i + 1, x - 1.2, z + 0.7, yawTo(x - 1.2, z + 0.7, x, z)); }
    });
    for (let i = 0; i < 8; i++) L.put('cabinet2', -5.6 + i * 1.6, -B.z + 0.45, { many: true });
    for (let i = 0; i < 5; i++) L.put('cabinet2', B.x - 0.45, -1 + i * 1.3, { ry: W, many: true });
    kid(L, 5, 0.8, -B.z + 1.4, N); kid(L, 6, B.x - 1.4, 1.6, E);
    L.mark('a', -0.7, 0.6, [0.7, 0.5]); L.mark('b', 0.7, 0.5, [-0.7, 0.6]);
    hatch(L, 2, B.z, N);
    L.focus = { x: 0, y: 1.6, z: -1.2 };
    L.stage = 'sim.arcade';
    L.dress('clean', 0.8);
  },

  corridor(L) {
    const h = 3.3, d = 40;
    L.room(5.2, d, h, { wall: 'hull', tint: 0xa8b0b8, tile: 3, floor: 'deck', ftint: 0x9098a0, ftile: 2.4, ceil: 'hull', ctint: 0x707880, tech: 0x6a727c, surface: 'metal', cam: 3 }); L.amb = 'hum';
    for (let z = -18; z <= 18; z += 4) { L.put('frame3', 0, z, { many: true, solid: false }); if (Math.abs(z) < 12) L.light(0, 2.6, z, 0xc0d8ff, 6, 8); }
    guide(L, -2.45, -20, -2.45, 20, [[0.05, 0.5, 0.1], [0.05, 0.5, 0.1], [0.3, 0.15, 0.05]], 1.25);
    guide(L, 2.45, -20, 2.45, 20, [[0.3, 0.3, 0.32], [0.7, 0.25, 0.03], [0.3, 0.3, 0.32]], 1.25);
    for (const z of [-12, 8]) hatch(L, 2.49, z, W);
    hatch(L, -2.49, -8, E); hatch(L, 0, -19.89, S); hatch(L, 0, 19.89, N);
    L.put('pipes', -2.45, 0, { y: 2.5, ry: E, sv: [10, 0.8, 0.8] });
    L.mark('a', -0.5, 0.6, [0.5, -0.6]); L.mark('b', 0.5, -0.6, [-0.5, 0.6]); L.mark('c', 1.2, 1.4, [0.5, -0.6]);
    kid(L, 1, -1.2, -11, 0.3, { army: 'sal' }); kid(L, 2, -0.5, -11.6, 0, { army: 'sal' }); kid(L, 3, 1.3, 12, N);
    L.focus = { x: 0, y: 1.5, z: -15 };
    L.dress('station', 0.5);
  },

  office(L) {
    const h = 3.3, B = bay(L, 8, 7, h, { tint: 0xa8a098, floor: 'carpet', ftint: 0x4a4e58, tech: 0x5a5650, strip: [0.5, 0.3, 0.1], surface: 'soft' });
    L.put('cmddesk', 0, -1.6); L.put('cmdchair', 0, -2.6, { s: 0.9 });
    L.put('wallscreen', 0, -B.z + 0.05, { y: 2.1, s: 0.9 });
    L.put('shelf', -3.65, -1.2, { ry: E, s: 0.9 }); L.put('shelf', -3.65, 0.6, { ry: E, s: 0.9 }); L.put('globe', -2.8, -2.8);
    L.put('rack', 3.4, -2.6, W); L.put('terminal', 3.45, -0.8, W);
    L.put('banner', 2.4, -B.z + 0.05, { y: 2.9, tint: 0x2c3a52 }); L.decal('fleet', -2.4, 1.9, -B.z + 0.02, 1.2, S);
    L.put('chair2', -1.6, -0.4, { ry: N - 0.4, solid: false });
    L.put('deskpad', 0.3, -1.4, { y: 0.79, ry: 0.2 });
    hatch(L, 2.2, B.z, N);
    L.mark('a', 0, 0.9, [0, -0.5]); L.mark('b', 0, -0.6, [0, 0.9]); L.mark('c', 1.7, -0.3, [0, 0.9]);
    panel(L, 0, 0, h, { i: 8, c: 0xffe8d0, glow: [0.6, 0.52, 0.42], w: 2 });
    L.focus = { x: 0, y: 1.5, z: -3 };
    L.dress('clean', 0.7);
  },

  cabin(L, look) {
    const h = 3.0, night = look === 'night', B = bay(L, 5.6, 5.6, h, { cam: 2.6, beams: false, strip: [0.5, 0.22, 0.05] });
    L.put('cot', -B.x + 0.55, -1.5);
    L.put('cmddesk', 1.4, -B.z + 0.45, { ry: N, s: 0.8 }); L.put('chair2', 1.4, -1.6, { ry: N + 0.3, solid: false });
    L.put('deskpad', -B.x + 0.6, -1.2, { y: 0.57, ry: 0.5 });
    L.put('banner', B.x - 0.05, -0.4, { y: 2.6, ry: W, tint: ARMIES.dragon[1], s: 0.9 });
    L.put('locker', B.x - 0.3, 1.4, { ry: W, s: 0.9 });
    hatch(L, 0, B.z, N);
    L.box('plain', 0.2, 0.005, B.z - 0.4, 0.2, 0.005, 0.1, { tint: 0xf0f0e8, ry: 0.3 });
    L.light(-2, 1.3, -2.3, 0xffa860, night ? 4 : 2, 5); L.light(1.6, 1.3, -2.0, 0x60a0ff, night ? 3 : 1, 4);
    panel(L, 0, 0.2, h, { i: night ? 2.5 : 7, c: night ? 0x8098e0 : 0xd8e8ff, glow: night ? [0.1, 0.14, 0.25] : [0.5, 0.56, 0.62] });
    L.mark('a', -0.8, -0.2, [0.5, 0.3]); L.mark('b', 0.5, 0.3, [-0.8, -0.2]); L.mark('c', -0.3, 1.7, [0, 0]); L.mark('d', 0.9, 1.6, [0, 0]);
    L.dress('clean', 0.8);
  },

  gym(L) {
    const h = 4.5, B = bay(L, 14, 12, h, { floor: 'concrete', ftint: 0x808890, tint: 0xa0a8b0, strip: [0.5, 0.15, 0.08], cam: 3.6 });
    L.box('padded', 0, 0, 0, 7, 0.04, 7, { tint: 0x4a6a8a, tile: 1.5, flat: true });
    L.put('rope', -1.6, -1.8, { solid: false }); L.put('rope', 1.8, -2.2, { solid: false });
    for (let i = 0; i < 3; i++) L.put('punchbag', -5 + i * 1.6, -4.4);
    L.put('weightbench', 4.8, -4.6, 0.3); L.put('weightbench', 5.6, -2.6, 1.4); L.put('dumbrack', 2.5, -B.z + 0.35); L.put('dumbrack', 0.3, -B.z + 0.35);
    L.put('pullbar', -6.2, -0.5, E); L.put('pullbar', -6.2, 2.2, E);
    L.box('mirror', B.x - 0.02, 0.6, 2.8, 0.03, 2, 4, { tint: 0xa0a8b0 });
    hatch(L, 0, B.z, N); L.mark('door', 0, 5.0, N);
    L.mark('a', 0, 0.6, N); L.mark('b', 0, -0.6, S); L.mark('c', -2.0, -1.2, [0, 0.6]); L.mark('d', 2.0, -1.3, [0, 0.6]); L.mark('e', -2.4, 1.0, [0, 0.6]);
    [[2.5, 0.9], [1.2, -2.8], [-1.0, -3.0]].forEach(([x, z], i) => kid(L, i + 1, x, z, yawTo(x, z, 0, 0.6), { army: 'sal', keep: true, idle: 'fold' }));
    for (const x of [-3.5, 3.5]) for (const z of [-2.5, 2.5]) panel(L, x, z, h, { w: 2, i: 12, r: 12 });
    L.shaft(0, h, 0, 0, 0, 0, 2, 0xffe8d0, 0.04);
    L.cam('game:bonzo', [3.2, 1.5, 1.6], [0, 0.9, 0], 50, [[2.6, 2.0, 3.0], [0, 0.8, 0], 72]);
    L.dress('station', 1);
  },

  // ------------------------------------------------------------ the Battle Room
  battle(L, look) {
    const { x: X, y: Y, z: Z } = ROOM;
    L.inside(Y, { surface: 'metal' }); L.area(-X, X, -Z, Z); L.float = true; L.amb = 'battle'; L.cube = ROOM;
    L.box('grid', 0, -Y, 0, X * 2, Y * 2, Z * 2, { open: true, tile: 8, tint: look === 'bright' ? [1.3, 1.3, 1.35] : look === 'dim' ? [0.85, 0.87, 0.9] : [0.62, 0.66, 0.74] });
    const rib = { tint: 0x4a525e }, glow = look === 'dim' ? [0.4, 0.2, 0.14] : look === 'bright' ? [0.16, 0.3, 0.45] : [0.2, 0.42, 0.7];
    for (let z = -Z + 10; z < Z; z += 10) {
      for (const s of [-1, 1]) {
        L.box('metal', s * (X - 0.2), -Y, z, 0.4, Y * 2, 0.8, rib); L.box('metal', 0, s * (Y - 0.2) - 0.2, z, X * 2, 0.4, 0.8, rib);
        L.box('glow', s * (X - 0.42), -Y + 2, z, 0.05, Y * 2 - 4, 0.12, { tint: glow }); L.box('glow', 0, s * (Y - 0.42) - 0.03, z, X * 2 - 4, 0.06, 0.12, { tint: glow });
      }
    }
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) { // chamfered corners
      L.box('hull', sx * (X - 1.2), sy * (Y - 1.2) - 0.3, 0, 4, 0.6, Z * 2, { rz: -sx * sy * PI / 4, tint: 0x808890, tile: 4 });
      L.box('glow', sx * (X - 1.45), sy * (Y - 1.45) - 0.06, 0, 0.3, 0.12, Z * 2 - 2, { rz: -sx * sy * PI / 4, tint: glow });
    }
    for (const s of [-1, 1]) {
      L.put('gate', 0, s * Z, { y: 0, ry: s > 0 ? N : S, solid: false, tint: s > 0 ? [0.7, 0.85, 1] : [1, 0.8, 0.7] });
      L.extra('gatefield', { x: 0, y: 0, z: s * (Z - 0.3), ry: s > 0 ? N : S, side: s > 0 ? 0 : 1 });
      for (let i = 0; i < 4; i++) { const a = i * PI / 2 + PI / 4; L.decal(i % 2 ? 'number' : 'chevrons', Math.cos(a) * 12, Math.sin(a) * 12, s * (Z - 0.02), 5, s > 0 ? N : S, { a: 0.5 }); }
      L.light(0, 7, s * (Z - 4), s > 0 ? 0xffa060 : 0x60a0ff, 45, 30);
      for (let z = -25; z <= 25; z += 10) {
        L.decal(L.r.pick(['number', 'fleet', 'caution', 'vent', 'grime']), s * (X - 0.02), L.r.range(-10, 10), z, L.r.range(3, 6), s > 0 ? W : E, { a: 0.45 });
        L.put('greeble', s * X, z + L.r.range(-2, 2), { y: L.r.pick([-15, 15]), rz: s * PI / 2, s: 1.6, many: true, clutter: true, solid: false, shadow: false });
      }
    }
    L.light(-12, 12, 8, 0xd0e0ff, 120, 45); L.light(12, -10, -8, 0xffd0a0, 120, 45); L.light(10, 12, -14, 0xc0d0ff, 100, 40); L.light(-10, -12, 14, 0xffc090, 100, 40);
    L.shaft(-14, Y, -12, -4, -Y, -4, 4, 0x90b0ff, 0.02); L.shaft(12, Y, 10, 4, -Y, 16, 4, 0x90b0ff, 0.02);
    L.extra('dust', { n: 500, r: 22, color: 0x607090 });
    // conversations happen just inside the home gate
    const z0 = 24;
    L.mark('a', -0.9, z0, [0.9, z0 - 0.4], { y: -0.8 }); L.mark('b', 0.9, z0 - 0.4, [-0.9, z0], { y: -0.7 });
    L.mark('c', 0.4, z0 - 2.2, [-0.9, z0], { y: -0.4 }); L.mark('d', -1.6, z0 - 2.0, [-0.9, z0], { y: -1.1 }); L.mark('e', 2.2, z0 + 1.2, [0, z0 - 0.5], { y: -0.9 });
    L.light(0, 2, z0 + 2, 0xd0e0ff, 10, 10);
    L.focus = { x: 0, y: 0, z: -30 };
  },

  // ------------------------------------------------------------ command simulations
  sim(L, look) {
    L.area(-FIELD.x, FIELD.x, -FIELD.z, FIELD.z); L.float = true; L.vision = true; L.amb = look === 'arcade' ? 'arcade' : 'cosmos';
    L.mark('a', 0, 20, N);
    const col = look === 'archive' ? 0xc09050 : look === 'final' ? 0x40a080 : look === 'arcade' ? 0xc040ff : 0x4080ff;
    L.extra('field', { w: FIELD.x, d: FIELD.z, y: -6, color: col, a: look === 'arcade' ? 1.2 : 0.6 });
    L.extra('dust', { n: 700, r: 160, color: col });
    if (look === 'final') { /* the homeworld itself stands in the field */ }
    else if (look === 'archive') L.extra('planet', { tex: 'mars', x: 600, y: -200, z: -1000, r: 220, halo: 0xc0a070 });
    else if (look !== 'arcade') L.extra('planet', { tex: 'earth', clouds: true, x: -900, y: -700, z: -1300, r: 420 });
    if (look !== 'arcade') for (let i = 0; i < 24; i++) {
      const a = L.r() * 6.283, d = L.r.range(160, 400);
      L.put(i % 2 ? 'asteroid' : 'asteroid2', Math.cos(a) * d, Math.sin(a) * d - 60, { y: L.r.range(-120, 20), s: L.r.range(2, 14), rx: i, ry: i * 2, many: true, shadow: false, solid: false, clutter: i % 2 === 1 });
    }
    L.extra('drift', { m: look === 'final' ? 'hiveship' : 'starship', n: look === 'arcade' ? 0 : 4, span: 500, y: -60, rise: 30, z: -380, depth: 120, v: 6, s: 3 });
    L.cams.vision = { pos: [0, 22, 70], at: [0, -8, -20], fov: 55 };
  },

  title(L) {
    L.area(-10, 10, -10, 10); L.float = true; L.vision = true; L.amb = 'cosmos'; L.mark('a', 0, 0, N);
    L.extra('spin', { m: 'battlestation', x: 0, y: 0, z: 0, s: 1, rx: 0.35, rz: -0.25, rate: 0.05 });
    L.extra('planet', { tex: 'earth', clouds: true, x: 300, y: -1150, z: -1300, r: 1000 });
    L.extra('drift', { m: 'starship', n: 4, span: 400, y: 10, rise: 50, z: -160, depth: 120, v: 10, s: 1 });
    L.extra('drift', { m: 'fighter', n: 10, span: 200, y: -5, rise: 25, z: 30, depth: 20, v: 22, s: 1.5 });
    L.extra('dust', { n: 400, r: 150, color: 0x8090c0 });
  },

  // ------------------------------------------------------------ the Mind Game
  fairy(L, look) {
    const real = look === 'real', first = look === 'default';
    const px = z => (first ? 0 : Math.sin(-z * 0.06) * 6 * smooth(-z / 12) * smooth((z + 70) / 14));
    const bz = -22, C = first ? [0, 0] : [0, -62];
    L.area(-16, 16, first ? -16 : -76, first ? 16 : 8);
    if (!first) L.path = { z0: -75, z1: 6, x: px, w: z => lerp(6, 14, smooth((-z - 42) / 10)) };
    const onPath = (x, z) => (first ? 0 : clamp(1.4 - Math.abs(x - px(z)) / 1.6, 0, 1) * (z > -50 ? 1 : 0));
    const clear = (x, z) => Math.hypot(x - C[0], z - C[1]);
    L.land({ amp: 10, rim: 80, rimAt: 150, bumps: 0.4,
      fn: (x, z, h) => {
        h *= smooth((clear(x, z) - 11) / 6);
        if (!first) h = lerp(-1.6, h, smooth((Math.abs(z - bz) - 1.5) / 3));
        else h += smooth((-z - 14) / 30) * 14;
        return h;
      },
      tex: { ...GREEN, b: real || first ? 'soil' : 'brick', tintA: real ? [0.6, 1.05, 0.75] : [0.5, 1.35, 0.65], tintB: real || first ? [1.2, 1.15, 1.1] : [1.6, 1.3, 1.2], mask: (x, z) => (first ? (fbm(x * 0.08, z * 0.08, 3, 2) > 0.6 ? 0.8 : 0) : Math.max(onPath(x, z), clear(x, z) < 4 ? 0.9 : 0, Math.abs(z - bz) < 4 ? 1 : 0)) },
      grass: { ...MEADOW, color: real ? 0x3a5a30 : 0x3a7a28, span: 80, mask: (x, z) => (onPath(x, z) > 0.3 || (!first && (Math.abs(z - bz) < 4 || clear(x, z) < 4)) ? 0 : 1) } });
    L.amb = look === 'dusk' ? 'night' : 'meadow'; L.reach = 3; L.arena = { x: C[0], z: C[1] };
    const trees = real ? ['podtree', 'oak', 'elm'] : ['blossom', 'blossom', 'oak', 'birch'], far = real ? ['podfar', 'oakfar'] : ['blossomfar', 'oakfar'];
    if (first) {
      L.mark('a', 0, 6, N); L.core = { x: 0, z: -14 };
      L.put('bridge', 14, -4, { ry: 0.3, solid: false });
      for (let i = 0; i < 26; i++) { const a = i / 26 * 6.283, r = 15 + (i % 3) * 2; if (Math.cos(a) < -0.8) continue; L.put(i % 3 ? 'bush' : 'flowers', Math.sin(a) * r, Math.cos(a) * r, { s: i % 3 ? 1.4 : 3, ry: i, solid: false }); }
      L.scatter('flowers', 300, [-30, 30, -30, 30], { skip: (x, z) => clear(x, z) < 11, s0: 1.2, s1: 2.6, shadow: false });
      L.scatter(['rock2', 'rock4', 'rock5'], 16, [-30, 30, -50, -16], { s0: 1.5, s1: 4, ghost: true });
      // the Giant's table waits at the top of the slope
      L.box('planks', 0, 20, -60, 30, 1.5, 14, { tile: 6 }); for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.box('planks', sx * 13, 0, -60 + sz * 5.5, 1.6, 20, 1.6, { tile: 4 });
      L.focus = { x: 0, y: 20, z: -60 };
      forest(L, trees, far, 70, [-70, 70, -90, 50], (x, z) => clear(x, z) < 22 || (Math.abs(x) < 22 && z < -10));
      L.litter(['stones', 'mushrooms', 'twigs'], 90, [-25, 25, -25, 25], { skip: (x, z) => clear(x, z) < 10, decals: ['moss', 'cracks'] });
      return;
    }
    L.water = { y: -0.7, x: 0, z: bz, w: 600, d: 10, color: 0x0a3a48, shallow: 0x40a0b0, wave: 0, chop: 0.7, flow: [1.5, 0] };
    L.put('bridge', px(bz), bz, { y: -0.1, s: 1.25, solid: false });
    const g0 = L.height; L.ground = (x, z) => (Math.abs(x - px(bz)) < 1.2 && Math.abs(z - bz) < 4.4 ? Math.max(g0(x, z), Math.sin(((z - bz) / 8.75 + 0.5) * PI) * 1.25 - 0.05) : g0(x, z));
    const inner = L.path.w; L.path.w = z => lerp(1.1, inner(z), smooth((Math.abs(z - bz) - 3.5) / 2));
    L.mark('a', 0, 3, N); L.mark('b', 1.3, 2.2, N);
    const P = [px(-36) + 0, -40];
    L.put('playground', P[0] + 9, P[1], { ry: W, tint: real ? [0.55, 0.5, 0.42] : undefined, solid: false }); L.solid(P[0] + 9, P[1], [1.6, 6]);
    L.mark('x1', px(-36) + 2.5, -37, [P[0] + 9, P[1]]);
    L.put('well', 0, -75.5, { tint: real ? [0.8, 0.9, 0.75] : undefined }); L.mark('x2', 0, -72.5, N);
    L.emit('sparkle', 0, 1.2, -75.5, 0.8, real ? 0xc0e0ff : 0x80ff90); if (!real) L.light(0, 2, -74, 0x80ffa0, 3, 8);
    L.put('gianthill', -48, -30, { ry: 0.5, s: 1.1, solid: false, tint: [0.6, 1.2, 0.7], dy: -0.3 });
    if (!real) L.put('castle', 70, -150, { s: 1.6, ry: -0.4, solid: false, dy: -2 });
    else L.put('tower', 60, -420, { s: 2.2, solid: false, dy: -4 });
    L.focus = real ? { x: 60, y: 80, z: -420 } : { x: 70, y: 30, z: -150 };
    const off = (x, z) => Math.abs(x - px(z)) < 7 && z < 12 && z > -80 || clear(x, z) < 17 || Math.hypot(x - P[0] - 9, z - P[1]) < 10 || Math.abs(z - bz) < 5 || Math.hypot(x + 48, z + 30) < 34 || Math.hypot(x - 70, z + 150) < 40;
    forest(L, trees, far, 110, [-60, 60, -120, 40], off);
    const edge = (x, z) => onPath(x, z) > 0.1 || clear(x, z) < 11.5 || Math.abs(z - bz) < 4 || Math.hypot(x - P[0] - 9, z - P[1]) < 7;
    L.scatter(real ? ['fern', 'tufts', 'fern'] : ['flowers', 'flowers', 'tufts'], 320, [-25, 25, -85, 15], { skip: edge, s0: 0.7, s1: 1.4, shadow: false });
    L.scatter('bush', 50, [-35, 35, -90, 20], { skip: (x, z) => off(x, z) || Math.abs(x - px(z)) < 8 });
    L.scatter(['rock1', 'rock3', 'rock4'], 24, [-30, 30, -28, -16], { skip: (x, z) => Math.abs(x - px(z)) < 3, ghost: true, s0: 0.5, s1: 1.2 });
    if (real) { L.scatter('bush', 8, [P[0] + 7, P[0] + 11, P[1] - 6, P[1] + 6], { s0: 0.6, s1: 1, ghost: true }); L.scatter('fern', 10, [-3, 3, -78, -74], { ghost: true }); }
    L.litter(['stones', 'twigs', 'mushrooms'], 150, [-18, 18, -80, 10], { skip: (x, z) => Math.abs(z - bz) < 4, decals: real ? ['moss', 'cracks'] : ['moss'] });
  },

  giant(L) {
    // The table top is the floor of this world.
    L.area(-9, 9, -6, 6); L.amb = 'wind'; L.surface = 'wood'; L.reach = 3;
    L.tags = { whole: true, broken: false, wood: false, chair: true }; L.lookTags = { wood: 'fallen', chair: 'default' };
    for (let i = 0; i < 8; i++) L.box('planks', 0, -0.8, -7 + i * 2, 26, 0.8, 1.96, { tile: 5, tint: [1.5 - (i % 3) * 0.12, 1.35, 1.2], bevel: 0.04 });
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) L.box('planks', sx * 11.5, -8, sz * 6.5, 1.4, 7.2, 1.4, { tile: 4, tint: [1.3, 1.2, 1.1] });
    L.height = () => 0;
    L.land({ amp: 12, rim: 90, rimAt: 200, flat: 30, fn: (x, z, h) => h - 8, tex: { ...GREEN, tintA: [0.5, 1.3, 0.65] } });
    const land = L.height; L.terrain.height = land; L.height = () => 0;
    L.mark('a', 0, 3, N);
    // the Giant sits behind the table, his chest level with its edge
    L.mark('b', 0, -11.5, S, { y: -8, seat: 8.4 });
    const oak = { tile: 4, tag: 'chair', tint: [0.95, 0.8, 0.68], bevel: 0.12 };
    L.box('planks', 0, -0.6, -12, 8.4, 1, 6.4, oak);
    for (const sx of [-1, 1]) {
      L.box('planks', sx * 3.7, -8, -9.4, 1, 7.4, 1, oak); L.box('planks', sx * 3.9, -8, -15.2, 1.2, 16.5, 1.2, oak);
      L.ball('planks', sx * 3.9, 9, -15.2, 0.85, { tag: 'chair', tint: oak.tint });
      L.box('planks', sx * 4, 2.6, -12.2, 1.1, 0.6, 6, oak); L.box('planks', sx * 4, 0.4, -9.8, 0.7, 2.2, 0.7, oak);
    }
    for (let i = -2; i <= 2; i++) L.box('planks', i * 1.3, 0.4, -15.3, 1.05, 6.4, 0.5, oak);
    L.box('planks', 0, 6.6, -15.2, 7, 1.3, 0.9, oak); L.box('planks', 0, 7.9, -15.2, 4, 0.7, 0.8, oak);
    L.put('goblet', -3.4, -2.5, { tag: 'whole', tint: [1, 0.9, 0.7], s: 1.1 }); L.put('foam', 3.4, -2.5, { tag: 'whole', s: 1.1 });
    L.put('goblet', 3.4, -2.5, { tag: 'whole', tint: [0.3, 0.9, 0.35], s: 1.1 });
    L.put('shards', -3.4, -2.5, { tag: 'broken', tint: [1, 0.9, 0.7] }); L.put('shards', 3.4, -2.5, { tag: 'broken', tint: [0.4, 1, 0.4], ry: 2 });
    L.smashAt = [{ x: -3.4, y: 1.5, z: -2.5 }, { x: 3.4, y: 1.5, z: -2.5 }];
    L.put('loaf', -8, -3.5, { ry: 0.3, s: 1.2, tint: [0.75, 0.55, 0.38] }); L.put('butter', 8, -2, { ry: -0.4, s: 1.1, tint: [0.85, 0.78, 0.62] });
    L.box('steel', 6, 0, 3.5, 0.5, 0.08, 5, { ry: 0.4, tint: 0xc0c0c8 }); L.box('darkwood', 5.0, 0, 1.2, 0.6, 0.2, 2.2, { ry: 0.4 });
    for (let i = 0; i < 30; i++) L.ball('plain', -8 + L.r.range(-3, 5), 0.03, -2 + L.r.range(-2, 5), L.r.range(0.05, 0.16), { tint: 0xb08850, sy: 0.7 });
    for (let i = 0; i < 8; i++) L.decal(i % 2 ? 'grime' : 'scuffs', L.r.range(-8, 8), 0.004, L.r.range(-6, 6), L.r.range(2, 4), null, { a: 0.5 });
    for (let i = 0; i < 40; i++) { const a = i * 2.4, r = 40 + (i % 8) * 14, x = Math.sin(a) * r, z = Math.cos(a) * r; if (z < 0 && Math.abs(x) < 25) continue; L.put(i % 2 ? 'rock2' : 'rock4', x, z, { y: land(x, z) - 1, s: 6, ry: i, solid: false, shadow: false }); }
    for (let i = 0; i < 46; i++) { const a = i * 2.4, r = 26 + (i % 9) * 9, x = Math.sin(a) * r, z = Math.cos(a) * r; L.put(i % 3 ? 'blossom' : 'birch', x, z, { y: land(x, z) - 0.3, s: 1.8 + (i % 4) * 0.3, ry: i, solid: false, tag: 'wood' }); }
    L.cam('talk', [4, 2.2, 9], [0, 3.2, -8], 55, [[2.5, 2.8, 12], [0, 3.2, -8], 75]);
    L.cam('game:topple', [3, 2.0, 8.5], [0, 3.0, -8], 58, [[2, 2.6, 11], [0, 3.0, -8], 78]);
    L.focus = { x: 0, y: 5, z: -12 };
  },

  ledge(L) {
    const len = 1600; L.flight = { len, course: 'cloud' }; L.area(-5, 5, -3, 6); L.amb = 'wind'; L.surface = 'stone';
    // the ledge sits 120 m above the valley; the course starts from its lip
    const top = 120, rx = z => Math.sin(z * 0.004) * 80 + 60;
    L.height = (x, z) => {
      let h = (fbm(x * 0.006, z * 0.006, 4, 4) - 0.45) * 26;
      h = lerp(-6, h + 4, smooth((Math.abs(x - rx(z)) - 12) / 30));
      const side = Math.max(0, Math.abs(x) - 380); if (side > 0) h += Math.min(500, side * 0.8) * (0.4 + ridge(x * 0.002, z * 0.002, 8, 4));
      const cliff = smooth((z + 8 - fbm(x * 0.05, 1, 3, 2) * 6) / 12);
      const back = smooth((z - 8) / 30) * 200;
      return lerp(h, top + (fbm(x * 0.3, z * 0.3, 2, 2) - 0.5) * 0.3 + back, cliff);
    };
    L.terrain = { a: 'grass', b: 'cragrock', rock: 'cragrock', tintA: [0.5, 1.25, 0.7], tintB: [0.7, 0.7, 0.8], tintR: [0.6, 0.6, 0.72], cx: 0, cz: -len / 2 + 100, inner: 500, innerZ: len / 2 + 250, size: 3000, n: 300, scale: 2, forest: 0.7, slope: 0.86, mask: (x, z) => (z > -12 ? 1 : fbm(x * 0.01, z * 0.01, 2, 2) > 0.62 ? 0.8 : 0) };
    L.water = { y: -1, x: 60, z: -len / 2, w: 400, d: len + 600, color: 0x0a3a60, shallow: 0x4090c0, wave: 0, chop: 0.8 };
    L.box('paving', 0, top - 30, 2, 13, 30.05, 10, { tile: 3, tint: [1.3, 1.3, 1.4] });
    L.ground = () => top + 0.05;
    L.box('stone', 0, top, 6.5, 14, 12, 2, { tile: 3, tint: 0x9090a0 });
    L.box('plain', 0, top, 5.48, 2.6, 3.6, 0.05, { tint: 0x050505 }); L.extra('doorway', { x: 0, y: top, z: 5.4, ry: N, color: 0x40ff90, a: 0.6 });
    L.mark('a', 0, -1.5, N, { y: top + 0.05 });
    L.cam('talk', [3.2, top + 2.2, 4.2], [-1, top - 6, -60], 60, [[1.5, top + 2.6, 4.8], [0, top - 8, -60], 78]);
    const dry = (x, z) => L.height(x, z) < 2 || z > -20;
    for (const [x, z] of [[-120, -350], [200, -700], [-160, -1000], [220, -1250]]) L.put('village', x, z, { ry: x, solid: false, shadow: false });
    L.put('castle', -260, -900, { s: 2.5, ry: 0.6, solid: false, dy: -3 });
    L.put('tower', 0, -len - 160, { s: 3.2, y: -10, solid: false });
    L.scatter(['oakfar', 'blossomfar', 'pinefar'], 1300, [-380, 380, -len - 100, -40], { s0: 1.4, s1: 2.6, ghost: true, skip: (x, z) => dry(x, z) || fbm(x * 0.01, z * 0.01, 6, 2) < 0.45, shadow: false, dy: -1 });
        for (let i = 0; i < 6; i++) L.put('crystals', (i % 2 ? 1 : -1) * (5 + (i % 3) * 0.6), -1 + i * 1.1, { y: top, s: 0.8 + (i % 3) * 0.4, ry: i, solid: false, tint: [0.15, 0.2, 0.35] });
    L.extra('clouds', { n: 30, y: 170, rise: 80, z0: -300, z1: -len - 400, spread: 800, s0: 40, s1: 90, a: 0.6 });
    L.light(0, top + 3, 3, 0x80ffa0, 6, 10);
  },

  tower(L, look) {
    const real = look === 'real', dark = look === 'dark', R = 5.5, h = 5;
    L.round(R, h, { floor: 'paving', ftint: real ? 0x909088 : 0xb0a898, wall: 'fieldstone', tint: real ? 0xa0a498 : 0xc8b8a8, tile: 2.5, cam: 3.2, surface: 'stone' }); L.amb = 'fire';
    L.ball('fieldstone', 0, h, 0, R, { half: true, inside: true, sy: 0.5, tint: 0x908880 });
    for (let i = 0; i < 8; i++) L.box('darkwood', 0, h - 0.3, 0, 0.25, 0.3, R * 2, { ry: i * PI / 8 });
    const at = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
    // hearth to the west, mirror to the north
    const [hx, hz] = at(-1.3, R - 0.45); L.put('hearth', hx, hz, { ry: -1.3 + PI }); L.fire(hx + 0.1, 0.15, hz, dark || real ? 0.4 : 0.7, dark ? 8 : 16);
    L.box('fieldstone', hx - 0.2, 2.9, hz, 1.8, 3, 0.5, { ry: -1.3 + PI });
    L.put('rug', -1.2, -0.3, { s: 1.5, ry: -1.3 + PI, tint: real ? [0.7, 0.65, 0.6] : undefined });
    L.tags = { whole: true, broken: false };
    if (real) {
      L.put('niche', 0, -R + 0.75); L.put('mirrorglass', 0, -R + 1.15, { tag: 'whole', tint: [0.8, 0.75, 0.7] }); L.put('tallmirror', 0, -R + 1.15, { tag: 'whole', tint: [0.7, 0.7, 0.7] });
      L.put('cocoon', 0, -R + 0.75, { y: 1.38, tag: 'broken' });
      L.revealAt = { x: 0, y: 1.4, z: -R + 0.9 };
      L.put('serpent', -1.6, -0.2, { ry: 1.8, s: 0.8, tint: [0.6, 0.5, 0.4] });
      L.mark('a', 0, -2.6, N); L.mark('b', 0, -3.6, S);
      L.cam('game:mirror', [2.2, 1.7, -0.6], [0, 1.3, -4.2], 50, [[1.4, 2.0, 0.6], [0, 1.2, -4.2], 72]);
      for (let i = 0; i < 5; i++) { const a = 0.8 + i * 0.5; L.put('roots', ...at(a, R - 0.3), { ry: a + PI, s: 0.7, solid: false }); }
    } else {
      L.put('tallmirror', 0, -R + 0.9); L.put('mirrorglass', 0, -R + 0.9, { tag: dark ? 'whole' : undefined });
      if (dark) { L.put('shards', 0, -R + 1.6, { tag: 'broken', s: 0.6 }); for (let i = 0; i < 6; i++) L.put('serpent', Math.sin(i * 2) * (0.6 + i * 0.2), -R + 1.5 + i * 0.25, { tag: 'broken', s: 0.45, ry: i * 1.7 }); L.smashAt = [{ x: 0, y: 1.4, z: -R + 1 }]; L.smashOnSound = true; }
      else { L.put('serpent', -0.6, -1.4, { ry: 0.3, tag: 'whole' }); L.box('glow', 0, 0.3, -R + 0.93, 0.9, 2.1, 0.01, { tint: [0.5, 0.38, 0.2], tag: 'broken' }); }
      L.mark('a', 0.3, 1.2, N); L.mark('b', dark ? 0 : -0.6, dark ? -R + 1.6 : -1.4, S);
      L.cam('game:spare', [2.4, 1.5, 1.6], [-0.3, 0.7, -0.4], 50, [[1.8, 2.0, 2.8], [-0.3, 0.6, -0.4], 72]);
    }
    for (const a of [1.2, 2.2, -2.3]) { const [x, z] = at(a, R - 0.12); win(L, x, z, a + PI, 1.6, null, { s: 1.1, shaft: dark ? 0x6080d0 : 0xffe0b0 }); }
    L.put('oldtable', ...at(1.7, R - 1.1), { ry: 1.7 + PI }); { const [x, z] = at(1.7, R - 1.5); L.light(x, 1.6, z, 0xffa050, 4, 6); }
    L.put('trunk', ...at(0.75, R - 0.7), { ry: 0.75 + PI }); L.put('candles', ...at(0.75, R - 0.7), { y: 0.5, s: 1.4 }); L.put('oldchair', ...at(-2.0, R - 1.2), { ry: -2.0 + PI + 0.3 });
    L.put('oldshelf', ...at(-0.65, R - 0.45), { ry: -0.65 + PI, s: 0.9 });
    for (let i = 0; i < 10; i++) { const a = i * 0.63 + 0.3; L.put(i % 3 ? 'rubble' : 'candles', ...at(a, R - 0.5), { ry: i, many: true, clutter: true, solid: false }); }
    for (let i = 0; i < 8; i++) L.decal(real && i % 2 ? 'moss' : i % 2 ? 'cracks' : 'grime', L.r.range(-3, 3), 0.004, L.r.range(-3, 3), L.r.range(1.2, 2.4), null, { a: 0.5 });
    L.light(1, 3.5, 1.5, dark ? 0x7080d0 : 0xffd8b0, dark ? 5 : 6, 10);
    L.focus = { x: 0, y: 1.4, z: -R };
  },

  // ------------------------------------------------------------ outdoors on Earth
  woods(L) {
    L.area(-10, 10, -10, 10); L.circle = 10;
    L.land({ amp: 8, bumps: 0.4, fn: (x, z, h) => h * smooth((Math.hypot(x, z) - 3) / 5), tex: { a: 'needles', b: 'soil', tintA: [1.4, 1.3, 1.2], tintB: [0.9, 0.9, 0.95], forest: 0.85, forestC: [0.04, 0.06, 0.03], mask: (x, z) => clamp(1.3 - Math.hypot(x, z) / 2.5, 0, 1) },
      grass: { color: 0x4a5a28, tip: 0x8a9050, tall: 0.3, density: 0.7, mask: (x, z) => smooth((Math.hypot(x, z) - 3) / 3) * smooth((fbm(x * 0.15, z * 0.15, 8, 2) - 0.4) * 4) } });
    L.amb = 'woods'; L.surface = 'earth';
    L.put('campfire', 0, 0); L.fire(0, 0.15, 0, 0.55, 8);
    L.mark('a', -1.1, 1.1, [0, 0]); L.mark('b', 1.3, 0.7, [-1.1, 1.1]);
    L.put('log', -1.5, -2.6, 0.3); L.put('stump', 2.8, -1.8); L.put('firewood', -3, 0.5, 1.2);
    const off = (x, z) => Math.hypot(x, z) < 6;
    forest(L, ['pine', 'pine2', 'pine', 'oak'], ['pinefar', 'pinefar', 'oakfar'], 140, [-50, 50, -50, 50], off);
    L.scatter('fern', 140, [-25, 25, -25, 25], { skip: (x, z) => Math.hypot(x, z) < 4, s0: 0.6, s1: 1.3, shadow: false });
    L.scatter(['bush', 'rock1', 'rock3', 'stump'], 30, [-30, 30, -30, 30], { skip: off });
    L.litter(['twigs', 'stones', 'twigs'], 120, [-16, 16, -16, 16], { s1: 0.9, skip: (x, z) => Math.hypot(x, z) < 4, decals: ['moss', 'prints'] });
    for (let i = 0; i < 4; i++) L.shaft(-14 + i * 5, 18, -12 + (i % 2) * 6, -2 + i * 5, 0, -2 + (i % 2) * 6, 1.6, 0xffd8a0, 0.06);
  },

  field(L) {
    L.area(-30, 30, -40, 40);
    L.land({ amp: 8, rim: 50, rimAt: 200, flat: 40, bumps: 0, tex: { ...GREEN, b: 'grass', tintA: [0.5, 1.15, 0.65], tintB: [0.6, 1.3, 0.7], mask: (x, z) => (Math.abs(x) < 24 && Math.abs(z) < 50 ? (Math.floor((z + 50) / 9.14) % 2) : 0.3) }, grass: { ...MEADOW, tall: 0.1, span: 120, mask: (x, z) => (Math.abs(x) < 25 && Math.abs(z) < 47 ? 0 : 1) } });
    L.amb = 'meadow';
    for (let i = -5; i <= 5; i++) L.box('plain', 0, 0, i * 9.14, 48, 0.05, 0.16, { tint: 0xe8e8e0, flat: true });
    for (const s of [-1, 1]) {
      L.box('plain', s * 24, 0, 0, 0.16, 0.05, 91.4, { tint: 0xe8e8e0, flat: true });
      L.put('goalpost', 0, s * 54, { ry: s > 0 ? N : S, solid: false });
      L.put('bleachers', s * 31, -8, { ry: s > 0 ? W : E, solid: false }); L.put('bleachers', s * 31, 10, { ry: s > 0 ? W : E, solid: false });
      for (const t of [-1, 1]) L.put('lightpole', s * 38, t * 35, { ry: s > 0 ? W : E, solid: false });
      for (let i = -4; i <= 4; i++) for (let k = 1; k < 5; k++) L.box('plain', s * 3, 0, i * 9.14 + k * 1.83, 0.6, 0.05, 0.12, { tint: 0xe8e8e0, flat: true });
    }
    L.put('schoolhouse', 0, -85, { solid: false });
    L.focus = { x: 0, y: 6, z: -85 };
    L.mark('a', -0.8, -10, [0.8, -10.4]); L.mark('b', 0.8, -10.4, [-0.8, -10]);
    L.person('officer', -6, -62, 0.2, { idle: 'fold' }); L.person('officer', 5, -63, -0.2, { idle: 'fold' }); L.person('dap', 7, -62, -0.4);
    forest(L, ['oak', 'pine', 'maple'], ['oakfar', 'pinefar'], 80, [-110, 110, -130, 110], (x, z) => Math.abs(x) < 48 && z > -100 && z < 65);
    for (let i = 0; i < 14; i++) L.decal(i % 2 ? 'grime' : 'prints', L.r.range(-20, 20), 0, L.r.range(-40, 30), L.r.range(2, 4), null, { a: 0.35, ground: true });
  },

  lake(L, look) {
    // The house stands on the rise to the south; the water lies north.
    const shore = x => Math.sin(x * 0.05) * 3;
    const lakeD = (x, z) => Math.hypot(x / 1.3, (z + 150) / 1) - 150 + shore(x) * 0.5;
    L.area(-16, 16, -10, 30);
    L.land({ amp: 10, rim: 70, rimAt: 250, flat: 30, bumps: 0.3, margin: 10,
      fn: (x, z, h) => { const d = lakeD(x, z); const land = Math.max(0, h) + smooth(d / 40) * 5 + (d > 60 ? h : 0); return d < 0 ? Math.max(-8, d * 0.25) : land * smooth(d / 6) + 0.1; },
      tex: { ...GREEN, cx: 0, cz: -60, inner: 120, innerZ: 200, n: 220, mask: (x, z) => clamp(Math.max(1 - lakeD(x, z) / 4, 1.2 - Math.abs(x - Math.sin(z * 0.15) * 1.5) / 1.3), 0, 1) },
      grass: { ...MEADOW, tall: 0.16, cx: 0, cz: 10, span: 140, spanZ: 100, mask: (x, z) => (lakeD(x, z) < 2.5 || Math.abs(x - Math.sin(z * 0.15) * 1.5) < 1.2 || (Math.abs(x) < 9 && z > 32) ? 0 : 1) } });
    L.water = { y: -0.5, x: 0, z: -150, w: 500, d: 400, color: 0x0c2a2a, shallow: 0x2a5a50, wave: 0, chop: 0.15 };
    L.amb = look === 'default' || look === 'raft' ? 'meadow' : 'night'; L.reach = 3;
    L.inside2 = (x, z) => (Math.abs(x) < 16 && z > 2 && z < 30) || (Math.abs(x) < 1 && z > -9.3 && z <= 2);
    L.shape = p => { if (L.inside2(p.x, p.z)) return; if (p.z < 2 && Math.abs(p.x) < 2.5) { p.x = clamp(p.x, -0.8, 0.8); p.z = Math.max(p.z, -9); } else { p.x = clamp(p.x, -15.7, 15.7); p.z = clamp(p.z, 2.3, 29.7); } };
    L.via = [{ x: 0, z: 2.5 }];
    L.put('pier', 0, 1, { y: 0.25, solid: false, sv: [1, 1, 1.08] }); L.pad(0, -4.4, 0.25, [1.2, 5.6]);
    L.put('mansion', 0, 42, { ry: N, solid: false, dy: -0.2 });
    const raft = look === 'calm' ? [2.9, -7] : [0, -38];
    L.put('raft', ...raft, { y: -0.38, ry: look === 'calm' ? 0.2 : 0, solid: false });
    L.put('canoe', -7, 4, { ry: 1.2 });
    if (look === 'raft' || look === 'dusk') {
      L.pad(0, -38, -0.28, [1.6, 1.7]);
      L.mark('a', -0.55, -38, [0.55, -38.1], { y: -0.28, seat: 0.12 }); L.mark('b', 0.55, -38.1, [-0.55, -38], { y: -0.28, seat: 0.12 });
      L.focus = { x: 0, y: 8, z: 42 };
    } else if (look === 'calm') {
      L.mark('a', -0.4, -7.6, [0.4, -6.2]); L.mark('b', 0.4, -6.2, [-0.4, -7.6]); L.focus = { x: 0, y: 5, z: -200 };
    } else {
      L.mark('a', 6, 24, [7.2, 23]); L.mark('b', 7.3, 23.2, [6, 24]); L.mark('x1', -3, 27, [0, 40]); L.mark('x2', 0, -7.5, N);
      L.person('enderciv', 0.3, -38, 0.2, { y: -0.28, pose: 'sit', seat: 0.12, keep: true });
      L.focus = { x: 0, y: 0, z: -60 };
    }
    const off = (x, z) => lakeD(x, z) < 4 || (Math.abs(x) < 18 && z < 55) ;
    L.scatter(['oak', 'pine', 'maple', 'pine2', 'birch'], 120, [-110, 110, -60, 110], { skip: off, ghost: true });
    L.scatter(['oakfar', 'pinefar', 'maplefar'], 500, [-400, 400, -450, 200], { skip: (x, z) => off(x, z) || (Math.abs(x) < 110 && z > -60 && z < 110), s0: 1.2, s1: 2, shadow: false, ghost: true });
    L.scatter(['bush', 'flowers'], 30, [-30, 30, 28, 40], { skip: (x, z) => Math.abs(x) < 3 || (Math.abs(x) < 9 && z > 33), s0: 0.7, s1: 1.1, ghost: true });
    L.scatter(['tufts', 'drytuft', 'rock3'], 90, [-50, 50, -8, 8], { skip: (x, z) => Math.abs(lakeD(x, z)) > 3 || Math.abs(x) < 3, shadow: false, ghost: true });
    L.litter(['stones', 'twigs'], 80, [-16, 16, 3, 28], { decals: ['prints'] });
  },

  // ------------------------------------------------------------ Eros
  eros(L) {
    const px = z => Math.sin(-z * 0.09) * 3 * smooth(-z / 8) * smooth((z + 56) / 8);
    const bulge = z => Math.max(smooth(1 - Math.abs(z + 2) / 7), smooth(1 - Math.abs(z + 34) / 7), smooth(1 - Math.abs(z + 54) / 6));
    const w = z => 2.3 + bulge(z) * 2.6, hh = z => 2.9 + bulge(z) * 1.3;
    L.inside(3, { cam: 3, speed: 1.05, reach: 2.4, surface: 'stone' }); L.area(-10, 10, -60, 6); L.amb = 'hive';
    L.height = (x, z) => Math.min(0, z) * 0.08; // the tunnels slope down
    L.path = { z0: -57, z1: 3, x: px, w: z => w(z) - 0.5 };
    L.ceilAt = (x, z) => L.height(x, z) + hh(z) * Math.sqrt(Math.max(0.2, 1 - ((x - px(z)) / w(z)) ** 2));
    L.extra('tunnel', { z0: 6, z1: -61, x: px, w, h: hh, y: z => L.height(0, z), mat: 'chitin', tint: 0xc8b098 });
    for (let z = 5; z > -61; z -= 2) L.box('deck', px(z), L.height(0, z) - 0.2, z, 2.2, 0.22, 2.05, { rx: z < 0 ? -0.08 : 0, ry: Math.atan((px(z + 1) - px(z - 1)) / 2), tint: 0x8a8478, tile: 2.2, flat: true });
    for (let z = 5; z > -61; z -= 4) L.box('concrete', px(z), L.height(0, z) - 0.6, z, 12, 0.58, 4.1, { rx: z < 0 ? -0.08 : 0, tint: 0x6a5a4c, tile: 3, flat: true });
    for (let z = -8; z > -50; z -= 4.5) if (bulge(z) < 0.1) L.put('hiverib', px(z), z, { ry: Math.atan((px(z + 1) - px(z - 1)) / 2), s: 0.95, sv: [0.9, 1.02, 1], many: true, solid: false });
    for (let z = 0, i = 0; z > -58; z -= 7, i++) {
      const s = i % 2 ? 1 : -1, x = px(z) + s * (w(z) - 0.5), y = L.height(x, z);
      L.box('metal', x, y + 1.9, z, 0.2, 0.3, 0.5, { tint: 0x505050 }); L.box('glow', x - s * 0.11, y + 1.95, z, 0.04, 0.2, 0.4, { tint: [0.8, 0.5, 0.22] });
      L.light(x - s * 0.8, y + 2, z, i % 3 === 2 ? 0x90b0ff : 0xffb070, 14, 13);
      if (bulge(z) < 0.1) L.put(L.r.pick(['casebox', 'canisters', 'cablecoil', 'rubble']), px(z - 2) - s * 1.7, z - 2, { ry: i, clutter: true, many: true, solid: false });
    }
    for (let z = -4; z > -56; z -= 4) if (bulge(z - 2) < 0.05 && bulge(z + 2) < 0.05) L.put('pipes', px(z) + 1.2, z, { y: L.height(0, z) + 2.45, ry: E + Math.atan((px(z + 1) - px(z - 1)) / 2), s: 1, sv: [1.02, 0.6, 0.7], many: true, solid: false, shadow: false });
    L.mark('a', -0.8, 0.5, [0.8, -0.3]); L.mark('b', 0.8, -0.3, [-0.8, 0.5]);
    L.put('terminal', -3.2, -2, E); L.put('cargo', 3.3, 0.5, 0.3); L.put('cargo', 3.4, -1, -0.2);
    L.mark('x1', px(-18), -18, N);
    L.mark('x2', px(-33), -33, [px(-35) + 3, -35]);
    L.put('messtable', px(-35) + 3.2, -35, { ry: E, s: 0.8 });
    [[2.6, -34.4, E], [3.8, -35.6, W], [2.6, -35.8, E]].forEach(([dx, z, r], i) => kid(L, i + 1, px(-35) + dx, z, r, { army: 'cmd', pose: 'sit', seat: 0.37, scale: 1.12, talk: i === 0, keep: i === 0 }));
    kid(L, 0, px(-31) - 2.5, -31, E, { army: 'cmd', scale: 1.15 });
    L.put('rack', px(-36) - 3.6, -36, E);
    const ez = -58.5, ey = L.height(0, ez);
    L.box('hull', 0, ey - 0.5, ez - 0.3, 12, 6, 0.6, { tint: 0x808890, tile: 3 });
    L.put('hatch', 0, ez, { y: ey, s: 1.2 }); L.extra('doorway', { x: 0, y: ey, z: ez + 0.3, ry: 0, color: 0x60a0ff, a: 0.5 }); L.light(0, ey + 2, ez + 2, 0x60a0ff, 12, 12);
    L.mark('x3', 0, -55, N);
    L.box('chitin', 0, -1, 5.5, 12, 7, 1, { tint: 0xa08870 });
    for (let i = 0; i < 16; i++) { const z = L.r.range(-55, 2); L.decal(L.r.pick(['grime', 'prints', 'scuffs']), px(z) + L.r.range(-0.8, 0.8), 0.03, z, L.r.range(1, 2), null, { a: 0.5, ground: true }); }
  },

  cell(L) {
    const R = 4.6, h = 3.6;
    L.round(R, h, { floor: 'concrete', ftint: 0x7a6e60, cam: 2.8, surface: 'stone' }); L.amb = 'hive';
    L.extra('cavern', { x: 0, z: 0, r: R + 0.9, h: h + 0.8, mat: 'chitin', tint: 0xc0a890 });
    const at = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
    L.put('cot', ...at(-1.4, 3.6), { ry: -1.4 });
    L.put('cmddesk', ...at(0.9, 3.8), { ry: 0.9, s: 0.8 });
    L.put('hatch', ...at(PI, 4.5), { ry: 0, s: 0.9 });
    L.put('rack', ...at(1.7, 4.0), { ry: 1.7 + PI, s: 0.9 });
    L.put('casebox', ...at(2.3, 3.9), { ry: 1 }); L.put('duffel', ...at(-0.7, 4.0), { ry: 0.4 }); L.put('deskpad', ...at(0.9, 3.8), { y: 0.64 });
    L.put('mirrorglass', ...at(-2.4, 4.5), { ry: -2.4 + PI, sv: [0.7, 0.6, 1], y: 0.6 });
    L.cyl('metal', 0, h - 0.5, 0, 0.4, 0.15, { tint: 0x505050 }); L.cyl('glow', 0, h - 0.52, 0, 0.3, 0.02, { tint: [0.8, 0.55, 0.3] }); L.cyl('steel', 0, h - 0.4, 0, 0.02, 1.2, { n: 6 });
    L.light(-1.4, 3.4, 1.8, 0xffe6cc, 8, 11); L.light(2.4, 1.3, 2.0, 0x70a0ff, 3, 5);
    L.put('rug', 0, -0.5, { s: 1.1, tint: [0.6, 0.5, 0.45] });
    L.mark('a', 0, 0.8, N); L.mark('b', 0, -0.5, S); L.mark('c', 1.4, -0.6, [0, 0.8]); L.mark('d', -1.4, -0.7, [0, 0.8]); L.mark('e', 1.5, 1.2, [0, 0.8]);
    for (let i = 0; i < 6; i++) L.decal(i % 2 ? 'grime' : 'scuffs', L.r.range(-2.5, 2.5), 0.004, L.r.range(-2.5, 2.5), 1.6, null, { a: 0.45 });
    L.cam('game:spar', [2.8, 1.5, 1.2], [0, 0.9, 0.1], 52, [[2.2, 1.9, 2.6], [0, 0.8, 0.1], 72]);
  },

  simroom(L) {
    const R = 10, h = 8;
    L.round(R, h, { floor: 'deck', ftint: 0x707880, cam: 3.6, surface: 'metal' }); L.amb = 'cosmos';
    L.extra('cavern', { x: 0, z: 0, r: R + 1.5, h: h + 2, mat: 'chitin', tint: 0x908070 });
    const at = (a, r) => [Math.sin(a) * r, Math.cos(a) * r];
    // the cube of darkness where fleets are fought
    L.cyl('hull', 0, 0, -4.5, 3.4, 0.4, { tint: 0x606870 }); L.solid(0, -4.5, 3.4);
    L.cyl('glow', 0, 0.4, -4.5, 3.2, 0.02, { tint: [0.02, 0.05, 0.1] });
    L.extra('holo', { x: 0, y: 3, z: -4.5, r: 2.2, color: 0x4080ff, color2: 0x60ff80 });
    L.light(0, 3, -3, 0x5080ff, 30, 16);
    L.put('cmdchair', 0, 0.2, N);
    for (let i = 0; i < 9; i++) { const a = 1.3 + i * (PI * 2 - 2.6) / 8; if (Math.abs(a - PI) < 0.9) continue; L.put('terminal', ...at(a, R - 1), { ry: a + PI, many: true }); }
    for (let i = 0; i < 7; i++) { const a = (i < 4 ? -1 : 1) * (0.9 + (i % 4) * 0.35); const [x, z] = at(a, 6.8 + (i % 2) * 0.8); L.person(['officer', 'dap', 'imbu', 'analyst'][i % 4], x, z, yawTo(x, z, 0, 0), { idle: i % 2 ? 'fold' : undefined }); }
    L.mark('a', 0.2, 1.5, [1.3, 2.4]); L.mark('b', 1.3, 2.4, [0.2, 1.5]); L.mark('c', -1.3, 2.6, [0.2, 1.5]); L.mark('d', 2.4, 1.0, [0.2, 1.5]);
    L.light(0, 4.5, 4.5, 0xffe0c0, 12, 14); L.light(-5, 3, 3, 0x8090c0, 8, 10);
    L.shaft(0, 9, -4.5, 0, 0.4, -4.5, 2.6, 0x5080ff, 0.05);
    for (let i = 0; i < 12; i++) { const [x, z] = at(i * 0.52, 5.5); if (Math.hypot(x, z + 4.5) > 4.5) L.decal(i % 3 ? 'scuffs' : 'hazard', x, 0.004, z, 1.6, null, { a: 0.5 }); }
    L.focus = { x: 0, y: 2.5, z: -4.5 };
  },

  // ------------------------------------------------------------ the colony
  colony(L, look) {
    L.area(-30, 30, -34, 16);
    const path = (x, z) => clamp(Math.max(1.3 - Math.abs(x - Math.sin(z * 0.1) * 4) / 1.8, 1.2 - Math.hypot(x, z + 10) / 9), 0, 1);
    L.land({ amp: 14, rim: 120, rimAt: 200, bumps: 0.4, fn: (x, z, h) => h * (1 - path(x, z) * 0.8), tex: { ...GREEN, tintA: [0.55, 1.15, 0.85], tintB: [1.3, 1.2, 1.1], forestC: [0.04, 0.09, 0.06], mask: path }, grass: { color: 0x3a6a40, tip: 0xb0c070, tall: 0.4, mask: (x, z) => 1 - smooth(path(x, z) * 1.5) } });
    L.amb = look === 'dusk' ? 'night' : 'meadow'; L.reach = 3.2; L.speed = 1.1;
    L.mark('a', -0.8, 8, [1, 7.4]); L.mark('b', 1, 7.4, [-0.8, 8]);
    const H = [[-14, -4], [-18, -18], [14, -24], [-4, -30]];
    for (const [x, z] of H) { L.put('hive', x, z, { ry: yawTo(x, z, 0, -10), cam: true }); if (look === 'dusk') L.light(x * 0.7, 2, z + (-10 - z) * 0.3, 0xffa050, 10, 12); }
    L.mark('x1', -9.5, -5.5, [-14, -4]);
    for (let i = 0; i < 6; i++) L.put('stakes', 26, 6 - i * 6, { ry: E, solid: [3, 0.6] });
    L.mark('x2', 22.5, -6, E);
    L.put('mill', 13, -8, 0.5); L.mark('x3', 9.5, -6.5, [13, -8]);
    L.put('slings', -9, -22, 0.6); L.mark('x4', -7.6, -20.2, [-9, -22]);
    L.put('lander', 40, 40, { ry: 2.4, s: 1.4, solid: false });
    L.put('cargo', 6, 12, 0.3); L.put('cargo', 7.4, 12.4, -0.2); L.put('cargo', 6.6, 12.2, { dy: 1.02, ry: 0.6, s: 0.8 }); L.put('canisters', 5, 13.2); L.put('casebox', 8.5, 11);
    L.put('campfire', 0, -10); L.fire(0, 0.15, -10, 0.6, look === 'dusk' ? 16 : 6);
    L.put('barrel', -9, -1); L.put('crate', -10, -0.4, 0.4); L.put('crate', 10, -12, 0.2); L.put('firewood', 3, -13, 0.5);
    L.person('dad', -5, -14, 0.8, { tint: 0xc8b8a0 }); L.person('mom', 5, -16, -0.6, { tint: 0xb0c0a0, talk: true }); L.person('teacher', 17, 4, -1.5, { pose: 'work' });
    L.focus = { x: 0, y: 4, z: -30 };
    const off = (x, z) => (Math.abs(x) < 32 && z > -38 && z < 20) || Math.hypot(x - 40, z - 40) < 14;
    forest(L, ['podtree', 'podtree', 'oak'], ['podfar', 'podfar', 'oakfar'], 90, [-90, 90, -100, 80], off);
    for (const [x, z] of [[-24, 8], [20, -32], [-26, -30], [8, -30]]) L.put('podtree', x, z, { ry: x, s: 0.9 });
    const busy = (x, z) => path(x, z) > 0.3 || H.some(([a, b]) => Math.hypot(x - a, z - b) < 5) || Math.hypot(x - 13, z + 8) < 4;
    L.scatter(['fern', 'flowers', 'tufts'], 260, [-40, 40, -44, 26], { skip: busy, s0: 0.7, s1: 1.4, shadow: false });
    L.scatter(['bush', 'rock1', 'rock4'], 30, [-45, 45, -50, 30], { skip: (x, z) => busy(x, z) || (Math.abs(x) < 24 && z > -28 && z < 14) });
    L.litter(['stones', 'mushrooms', 'twigs'], 160, [-30, 30, -34, 16], { decals: ['prints', 'moss'] });
  },

  flight(L) {
    const len = 2000; L.flight = { len, course: 'survey' }; L.area(-60, 60, -len, 50); L.amb = 'flight';
    const rx = z => Math.sin(z * 0.003) * 90;
    L.height = (x, z) => {
      let h = (fbm(x * 0.005, z * 0.005, 4, 4) - 0.45) * 40;
      const side = Math.max(0, Math.abs(x) - 300); if (side > 0) h += Math.min(420, side * 0.6) * (0.35 + ridge(x * 0.0022, z * 0.0022, 8, 4));
      return lerp(-6, h + 6, smooth((Math.abs(x - rx(z)) - 16) / 40));
    };
    L.terrain = { a: 'grass', b: 'drygrass', rock: 'cragrock', tintA: [0.55, 1.2, 0.85], tintB: [0.9, 1.0, 0.7], tintR: [0.5, 0.48, 0.47], cx: 0, cz: -len / 2, inner: 600, innerZ: len / 2 + 300, size: 3200, n: 260, scale: 3, forest: 0.7, forestC: [0.04, 0.09, 0.06], slope: 0.86 };
    L.water = { y: -1, x: 0, z: -len / 2, w: 400, d: len + 800, color: 0x0a4048, shallow: 0x40a0a0, wave: 0, chop: 0.8 };
    const dry = (x, z) => L.height(x, z) < 2;
    L.scatter(['podfar', 'podfar', 'oakfar'], 1500, [-360, 360, -len - 200, 100], { s0: 1.4, s1: 2.6, ghost: true, skip: (x, z) => dry(x, z) || fbm(x * 0.01, z * 0.01, 6, 2) < 0.45, shadow: false, dy: -1 });
    L.scatter('monolith', 18, [-320, 320, -len, -200], { s0: 1, s1: 2.2, ghost: true, skip: (x, z) => dry(x, z) || Math.abs(x) < 110 });
    for (const d of [500, 1200]) L.put('arch', Math.sin(d * 0.004) * 26, -d, { s: 4.2, y: -10, solid: false, tint: [0.5, 0.47, 0.44] });
    for (let i = 0; i < 8; i++) L.put('hive', 120 + (i % 4) * 16, -700 - (i >> 2) * 20 - (i % 2) * 6, { s: 1.5, ry: i, solid: false, shadow: false });
    L.put('gianthill', -60, -len - 150, { s: 2.5, ry: 0.8, solid: false, tint: [0.6, 1.2, 0.8], dy: -1 });
    L.put('tower', 120, -len - 420, { s: 2.4, solid: false, dy: -5 });
    L.extra('clouds', { n: 50, y: 320, rise: 150, z0: 200, z1: -len - 600, spread: 1200, s0: 100, s1: 220, a: 0.8 });
    L.mark('a', 0, 0, N, { y: 70 });
    L.cams.vision = { pos: [30, 90, 60], at: [0, 50, -200], fov: 55 };
  },
};

export const SET_NAMES = Object.keys(SETS);
export function buildLayout(set, look = 'default') {
  const L = new Layout(set, look);
  if (!SETS[set]) throw new Error('Unknown set ' + set);
  SETS[set](L, look);
  L.env = lookFor(set, look);
  for (const [t, on] of Object.entries(L.tags || {})) L.toggle(t, on);
  return L;
}
