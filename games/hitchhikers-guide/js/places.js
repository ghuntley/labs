// Every place in the story: what stands where, and where each character stands.
import { Layout } from './world.js';
import { lookFor } from './looks.js';
import { COURSES_SETS } from './courses.js';
import { fbm, ridge, smooth, lerp, clamp } from './util.js';

const PI = Math.PI, N = PI, S = 0, E = PI / 2, W = -PI / 2;
const yawTo = (x, z, tx, tz) => Math.atan2(tx - x, tz - z);

// A window on a wall, with optional dressing.
function win(L, x, z, ry, y = 0.95, dress = 'curtains', o = {}) {
  L.put('window', x, z, { y, ry, s: o.s || 1 });
  if (dress) L.put(dress, x, z, { y, ry, s: o.s || 1, tint: o.tint });
  if (o.flowers) L.put('geraniums', x + Math.sin(ry) * 0.2, z + Math.cos(ry) * 0.2, { y: y + 0.01, ry });
  if (o.shaft) { const fx = Math.sin(ry), fz = Math.cos(ry); L.shaft(x, y + 1, z, x + fx * 3.2, 0, z + fz * 3.2, 0.7, o.shaft, o.a ?? 0.08); }
}
const frame = (L, x, z, ry = E) => L.put('doorframe', x, z, { ry });
const lamp = (L, x, z, h = 2.9, i = 10, c = 0xffc080) => { L.put('pendant', x, z, { y: h - 1 }); L.light(x, h - 1.15, z, c, i, 11); };
const cage = (L, x, z, h, i = 14, c = 0xd0e090, range = 12) => { L.put('cagelamp', x, z, { y: h - 0.8 }); L.light(x, h - 1.2, z, c, i, range); L.shaft(x, h - 1, z, x, 0, z, 1.1, c, 0.025); };
const strip = (L, x, z, h, i = 12, c = 0xfff0e0, o = {}) => { L.box('glow', x, h - 0.06, z, o.w || 2, 0.05, o.d || 0.3, { tint: o.tint ?? 0x807868 }); L.light(x, h - 0.6, z, c, i, o.range || 12, o.l || {}); };
const stand = (L, x, z, i = 6) => { L.put('floorlamp', x, z); L.light(x, 1.5, z, 0xffb870, i, 8); };
const sit = (L, name, model, x, z, face, seat = 0.46, out) => { const m = L.seat(name, model, x, z, face, { seat }); if (out) m.out = out; return m; };
// A low cushioned seat that hides nobody from behind.
function pouf(L, name, x, z, face, tint, out) {
  L.cyl('gold', x, 0, z, 0.3, 0.08, { r2: 0.24, n: 20, tint: 0xe8b848 }); L.cyl('gold', x, 0.08, z, 0.1, 0.26, { n: 12, tint: 0xe8b848 });
  L.cyl('velvet', x, 0.34, z, 0.34, 0.14, { r2: 0.31, n: 24, tint, cast: true }); L.ring('gold', x, 0.35, z, 0.34, 0.02, { tint: 0xe8b848 });
  return name && sit(L, name, null, x, z, face, 0.48, out);
}
// A plain worktop with cupboards.
function worktop(L, x, z, w, ry = 0, o = {}) {
  const along = Math.abs(Math.sin(ry)) > 0.5, W_ = along ? 0.62 : w, D = along ? w : 0.62;
  L.box(o.mat || 'wood', x, 0.1, z, W_ - 0.04, 0.78, D - 0.04, { tint: o.tint ?? 0x8a9a88, tile: 1.5 });
  L.box('plain', x, 0, z, W_ - 0.12, 0.1, D - 0.12, { tint: 0x302820 });
  L.box(o.top || 'marble', x, 0.88, z, W_ + 0.04, 0.05, D + 0.04, { tint: o.ttint ?? 0xd8d0c0, tile: 1.5 });
  L.solid(x, z, [W_ / 2, D / 2]);
  const n = Math.round(w / 0.6), fx = Math.sin(ry), fz = Math.cos(ry);
  for (let i = 0; i < n; i++) { const u = (i + 0.5) / n * w - w / 2, px = x + (along ? fx * 0.3 : u), pz = z + (along ? u : fz * 0.3); L.box('steel', px, 0.72, pz, along ? 0.03 : 0.14, 0.025, along ? 0.14 : 0.03, { tint: 0xc0c0c0 }); }
  return 0.93;
}
// Rolling English country around a set.
function country(L, o = {}) {
  const skip = o.skip || (() => false), R = o.r || 60;
  L.scatter(['oak', 'elm', 'maple', 'birch'], o.trees ?? 60, [-R, R, -R - (o.back || 0), R], { skip, pad: 5, s0: 0.8, s1: 1.3 });
  L.scatter(['oakfar', 'maplefar', 'oakfar'], o.far ?? 260, [-320, 320, -380, 320], { skip: (x, z) => (Math.abs(x) < R && z < R && z > -R - (o.back || 0)) || skip(x, z), s0: 1, s1: 1.8, shadow: false });
  L.scatter('bush', 40, [-R, R, -R - (o.back || 0), R], { skip, s0: 0.6, s1: 1.2 });
}
const GREEN = { a: 'grass', b: 'drygrass', tintA: [0.55, 1.15, 0.55], tintB: [0.7, 1.0, 0.6], forest: 0.6 };

// Vogon interiors: riveted plate, ribs and pipework.
function vogonRoom(L, x0, x1, z0, z1, h, o = {}) {
  L.shell(x0, x1, z0, z1, h, { wall: 'hull2', tint: 0x9a9c80, tile: 3, floor: 'plate', ftint: 0x70705e, ftile: 2, ceil: 'grime', ctint: 0xa0a088, gaps: o.gaps });
  L.frame(x0, x1, z0, z1, h, { mat: 'rust', tint: 0x8a8070, gap: o.gap || 3.5, t: 0.35, d: 0.25, skip: o.skip, noRail: o.noRail, rails: [[0, 0.3, 'grime', 0xc0c0a0], [h - 0.5, 0.12, 'steel', 0x606058]], greeble: o.greeble ?? 1.2, gmat: 'paint', gtints: [0x4a4c40, 0x5a5e48, 0x6a5a40], gy: h * 0.6, gh: h * 0.45 });
  L.wear(x0, x1, z0, z1, h, { floor: ['stain', 'puddle', 'scuff', 'stain'], wall: ['drip', 'drip', 'vent', 'stencil', 'warn'], a: 0.7 });
}
// Heart of Gold interiors: white panels and warm strips of light.
function shipRoom(L, x0, x1, z0, z1, h, o = {}) {
  L.shell(x0, x1, z0, z1, h, { wall: 'hull', tint: 0xf0eeea, tile: 3, floor: o.floor || 'terrazzo', ftint: o.ftint ?? 0xc8c4c0, ftile: 3, ceil: 'paint', ctint: 0xe8e6e2, gaps: o.gaps });
  L.frame(x0, x1, z0, z1, h, { mat: 'gloss', tint: 0xf4f2ee, gap: o.gap || 3, t: 0.4, d: 0.16, skip: o.skip, noRail: o.noRail, beams: o.beams, rails: [[0, 0.18, 'paint', 0x50545a], [0.22, 0.03, 'glow', 0x806030], [h - 0.35, 0.04, 'glow', 0x807060], [1.0, 0.06, 'gold', 0xe8b848]] });
  L.wear(x0, x1, z0, z1, h, { floor: ['scuff'], wall: ['vent', 'stencil'], a: 0.35, nf: 4, nw: 5, tint: 0x909090 });
}
// Ancient or grand Magrathean halls.
function hall(L, x0, x1, z0, z1, h, o = {}) {
  L.shell(x0, x1, z0, z1, h, { wall: o.wall || 'blocks', tint: o.tint ?? 0xa8a098, tile: o.tile || 3, floor: o.floor || 'marble', ftint: o.ftint ?? 0x8a8480, ftile: 4, ceil: o.ceil || 'concrete', ctint: o.ctint ?? 0x605c58, gaps: o.gaps });
  L.frame(x0, x1, z0, z1, h, { mat: o.fmat || 'granite', tint: o.rtint ?? 0x8a847c, gap: o.gap || 4, t: 0.6, d: 0.35, skip: o.skip, noRail: o.noRail, rails: [[0, 0.4, o.fmat || 'granite', o.rtint ?? 0x8a847c], [h - 0.6, 0.3, o.fmat || 'granite', o.rtint ?? 0x8a847c], [h * 0.55, 0.05, 'glow', o.glow ?? 0x304860]] });
}

const SETS = {
  ...COURSES_SETS,
  // ------------------------------------------------------------ Earth
  cafe(L) {
    const H = 3.1; L.room(10, 8, H, { wall: 'plaster', tint: 0xe8dcc0, floor: 'checker', ftint: 0xd0c0b0, ftile: 2, trim: 0x6a5040, dado: 'wood', dadoTint: 0x7a9a8a, crown: 0xe8e0d0, cam: 3, speed: 0.65, surface: 'stone' }); L.amb = 'cafe';
    for (const x of [-3, 0, 3]) win(L, x, 3.89, N, 0.9, 'curtains', { s: 1.25, shaft: 0xfff0d0, flowers: x !== 0 });
    L.put('cafecounter', -1.5, -2.6, S); L.put('pantry', -1.5, -3.68, S); L.put('fridge', -4.3, -3.5, S); L.put('hutch', 1.6, -3.5, S);
    L.person('barman', -1.2, -3.25, S, { pose: 'idle', tint: 0xc8d0c0, keep: true });
    const T = [[-3, 2.2], [0.4, 2.3], [3.2, 1.6], [-2.6, -0.4]];
    T.forEach(([x, z], i) => { L.put('cafetable', x, z, { ry: i }); if (i) { L.put('kchair', x - 0.75, z, { ry: E, solid: false }); L.put('kchair', x + 0.75, z, { ry: W, solid: false }); } });
    sit(L, 'table', 'kchair', -3.75, 2.2, E, 0.46, [-3.7, 1.3]); L.put('kchair', -2.25, 2.2, { ry: W, solid: false });
    L.person('regular', 3.95, 1.6, W, { pose: 'sit', seat: 0.46, tint: 0xa0b0c8 }); L.person('official', -3.35, -0.4, E, { pose: 'sit', seat: 0.46, tint: 0xc0a890, talk: true }); L.person('scientist', -1.85, -0.4, W, { pose: 'sit', seat: 0.46, tint: 0xd0b0b0 });
    L.mark('cup', -2.9, 1.3, [-3, 2.2]); L.mark('window', -1.4, 3.2, S);
    L.put('newspaper', 0.35, 2.35, { y: 0.77, ry: 0.4 }); L.mark('paper', 0.4, 1.4, [0.4, 2.3]);
    L.put('napkin', 3.2, 1.5, { y: 0.77, s: 1.6 }); L.mark('napkin', 3.1, 0.7, [3.2, 1.6]);
    L.put('payphone', 4.89, -2.6, { y: 1.4, ry: W }); L.mark('phone', 3.6, -2.2, [4.9, -2.6]);
    L.put('door', 4.89, -0.6, W); L.put('noticeboard', -4.89, 1.0, { y: 1.7, ry: E, s: 0.8 }); L.put('painting', -4.89, -1.6, { y: 1.8, ry: E }); L.put('wallclock', 0, -3.89, { y: 2.5 }); L.put('painting2', 4.89, 2.0, { y: 1.8, ry: W, s: 0.8 });
    L.extra('sign', { text: 'TEA  ·  COFFEE  ·  CAKES', x: -1.5, y: 2.6, z: -3.88, w: 2.6, h: 0.45, color: '#f4ecd8', bg: '#2c3a32', flat: true });
    for (const [x, z] of [[-2.5, 1], [2, 1], [-1.5, -2]]) lamp(L, x, z, H, 8);
    L.extra('steam', { x: -0.7, y: 1.5, z: -2.6, s: 0.5 });
    L.wear(-5, 5, -4, 4, H, { floor: ['scuff', 'stain'], wall: ['crack', 'scuff'], a: 0.35, nw: 4 });
    L.mess('cafe', [-4.6, 4.6, -3.6, -3.2], 6); L.decal('poster', 4.88, 1.6, -1.8, 0.8, { ry: W, keep: true });
  },

  home(L) {
    const H = 2.8, sh = 0xfff0d0;
    L.inside(H, { cam: 2.9, speed: 0.65 }); L.area(-9, 9, -3.5, 3.5); L.roomOf = x => (x < -2.5 ? 0 : x < 2.5 ? 1 : 2); L.amb = 'room';
    // bedroom, bathroom, kitchen in a row
    L.shell(-9, -2.5, -3.5, 3.5, H, { wall: 'wallpaper', tint: 0xc8c0a8, tile: 1.6, floor: 'carpet', ftint: 0x7a6a58, trim: 0xd8d0c0, crown: 0xe0d8c8, gaps: { e: [[1.6, 1.6]] } });
    L.shell(-2.5, 2.5, -3.5, 3.5, H, { wall: 'tiles', tint: 0xc0d4c8, tile: 1.5, floor: 'greytiles', ftint: 0xb0b8b0, ftile: 1.5, gaps: { w: null, e: [[-1.4, 1.6]] } });
    L.shell(2.5, 9, -3.5, 3.5, H, { wall: 'plaster', tint: 0xd8ccb0, floor: 'checker', ftint: 0xc8b8a8, ftile: 2, trim: 0x8a7058, gaps: { w: null } });
    frame(L, -2.5, 1.6); frame(L, 2.5, -1.4);
    // bedroom
    L.put('bed', -7.8, -1.2, { ry: E }); sit(L, 'bed', null, -7.6, -0.68, S, 0.56, [-7.6, 0.4]);
    L.put('nightstand', -8.6, -2.4, E); L.put('rug', -6.5, 0.8, { s: 1.1 });
    win(L, -5.3, -3.39, S, 0.9, 'curtains', { shaft: sh, tint: [0.8, 0.7, 0.6] }); L.mark('window', -5.0, -2.5, N);
    L.put('wardrobe', -3.6, -3.05, S); L.put('mirrorframe', -2.61, -1.2, { y: 1.5, ry: W, s: 1.3 }); L.mark('wardrobe', -3.6, -1.6, [-2.6, -1.2]);
    L.put('dresser', -6.5, 3.1, N); L.put('painting3', -6.5, 3.39, { y: 2.0, ry: N, s: 0.8 }); L.put('desk', -4.4, 3.05, N); L.put('kchair', -4.4, 2.5, { ry: 0.3, solid: false });
    L.put('suitcases', -8.4, 2.6, 0.6); L.put('armchair', -8.2, 1.3, 1.2);
    L.mess('home', [-8.7, -2.8, -3.2, 3.2], 22, { edge: 1.2 });
    lamp(L, -5.8, 0, H, 6);
    // bathroom
    L.put('bathtub', -0.6, -3.0, S); L.put('basin', 2.12, 1.2, W); L.mark('bath', 1.2, 1.2, E);
    L.put('towel', -0.4, -3.0, { y: 0.58, ry: 0.3 }); win(L, 1.3, -3.39, S, 1.2, null, { s: 0.7, shaft: sh });
    L.put('rug', 0, 0.5, { s: 0.6, tint: [0.6, 0.8, 0.9] }); L.put('bucket', -1.9, -1.8);
    L.box('steel', -0.5, 1.2, 3.3, 1.0, 0.03, 0.03, { tint: 0xd0d0d0 }); L.box('linen', -0.5, 0.6, 3.3, 0.7, 0.62, 0.05, { tint: 0xc08060 });
    lamp(L, 0, 0, H, 6, 0xfff0e0); L.stain('puddle', 1.4, 1.5, 0.8, { a: 0.4 });
    // kitchen
    L.put('fridge', 3.3, -3.0, S); L.put('stove', 4.3, -3.02, S);
    const top = worktop(L, 5.9, -3.07, 2.2, S); L.put('kettle', 5.6, -3.05, { y: top, s: 1.3 }); L.mark('kettle', 5.7, -2.1, N);
    L.mess('cafe', [6.1, 6.9, -3.3, -2.9], 4, { y: top, spread: 0.2 });
    L.put('sink', 7.7, -3.07, S); win(L, 7.7, -3.39, S, 1.15, 'curtains', { s: 0.9, shaft: sh });
    L.box('tiles', 5.9, 0.93, -3.38, 2.2, 0.6, 0.02, { tint: 0xd8d0b8, tile: 1 });
    L.put('ktable', 5.6, 0.6); L.put('kchair', 5.6, -0.2, { ry: S, solid: false }); L.put('kchair', 6.8, 0.7, { ry: W + 0.3, solid: false });
    const t2 = worktop(L, 8.57, 1.2, 1.6, W, { tint: 0xa08060, top: 'wood' }); L.put('radio', 8.55, 1.2, { y: t2, ry: W, s: 1.3 }); L.mark('radio', 7.6, 1.3, E);
    L.put('door', 4.2, 3.39, N); L.put('coatrack', 5.6, 3.39, { ry: N, s: 0.9 }); L.put('wallclock', 5.9, -3.39, { y: 2.1 }); L.put('newspaper', 5.3, 0.6, { y: 0.78, ry: 1 });
    lamp(L, 5.8, 0.3, H, 7);
    L.wear(-9, 9, -3.5, 3.5, H, { floor: ['scuff', 'stain'], wall: ['crack', 'drip'], a: 0.35, nw: 6 });
    // the outside of the house, for the opening shot
    const X = 400;
    L.extra('outside', { cam: 'house', look: 'garden' });
    L.extra('plain', { x: X, y: -0.02, z: 0, r: 500, color: 0x4a5a2a });
    L.put('cottage', X, 0, { y: 0, solid: false }); L.put('bulldozer', X - 8, 9, { y: 0, ry: 2.3, solid: false });
    for (let i = 0; i < 40; i++) { const a = i * 2.4, d = 22 + (i % 7) * 14; if (Math.cos(a) > -0.2) continue; L.put(['oak', 'elm', 'oakfar'][i % 3], X + Math.sin(a) * d, Math.cos(a) * d, { y: -0.2, ry: a, s: 1 + (i % 4) * 0.2, many: true, solid: false, keep: true }); }
    for (let i = -4; i <= 4; i++) if (Math.abs(i) > 1) L.put('bush', X + i * 6, -12, { y: 0, many: true, solid: false });
    for (let i = 0; i < 8; i++) L.put('village', X - 80 + i * 22, -90 - (i % 3) * 15, { y: 0, ry: i, many: true, solid: false, shadow: false });
    L.put('church', X + 30, -130, { y: 0, s: 1.5, solid: false });
    L.box('mud', X + 0.2, 0, 12, 5, 0.02, 16, { tile: 3 });
    L.cam('house', [X + 9, 2.2, 22], [X, 3.6, 0], 45, [[X + 6, 2.5, 30], [X, 3.5, 0], 60]);
  },

  garden(L, look) {
    const doom = look === 'doom', H = [0, -8];
    const lx = z => Math.sin((z - 14) * 0.06) * 6 * smooth((z - 14) / 15);
    L.area(-16, 16, -16, 78);
    L.path = { z0: -14, z1: 76, x: z => (z < 16 ? 0 : lx(z)), w: z => lerp(14, 4, smooth((z - 12) / 10)) };
    const mud = (x, z) => Math.max(clamp(1.3 - Math.hypot((x - 0) / 7, (z - 4) / 8), 0, 1), z > 8 ? clamp(1.4 - Math.abs(x - lx(z)) / 2.2, 0, 1) : 0);
    L.land({ amp: 14, bumps: 0.25, rim: 40, rimAt: 150, fn: (x, z, h) => h * smooth((Math.hypot(x - H[0], z - H[1]) - 6) / 6) - smooth((Math.hypot(x, z) - 20) / 80) * 6,
      tex: { ...GREEN, b: 'tracks', tintB: [1.3, 1.25, 1.2], mask: mud },
      grass: { color: 0x3e5a20, tip: 0x8a9a48, tall: 0.3, density: 0.9, span: 90, spanZ: 150, mask: (x, z) => (Math.abs(x) < 4.6 && Math.abs(z + 8) < 4.2 ? 0 : 1 - smooth(mud(x, z) * 2)) } });
    L.amb = doom ? 'storm' : 'meadow'; L.surface = 'earth'; L.reach = 2.6; L.speed = doom ? 1.3 : 1.1;
    L.focus = { x: 0, y: 4, z: -8 };
    if (doom) {
      L.put('rubble', ...H, { cam: false }); L.emit('smoke', 1, 2, -8, 1.2, 0x6a645c); L.emit('smoke', -2, 1.5, -7, 0.8, 0x7a746c);
      L.put('bulldozer', 7.5, -5, { ry: -1.9, cam: true }); L.put('bulldozer', -8, -3, { ry: 1.3, cam: true });
      L.mess('rubble', [-9, 9, -14, 2], 120, { s: 1.5, spread: 1.5 });
      L.extra('descend', { m: 'vogonship', hook: 'fleet', list: [[-40, 190, -420, 5, 0.3], [-330, 220, -480, 5, 0.8], [300, 200, -460, 5, -0.4], [-150, 330, -800, 7, 0.1], [200, 340, -850, 7, 1], [-420, 220, -80, 5, 1.4], [430, 240, -60, 5, -1.2], [60, 230, 420, 5, 2.8]] });
      L.tags = { fleet: false };
      for (let i = 0; i < 14; i++) L.stain('puddle', lx(i * 5) + L.r.range(-1.5, 1.5), i * 5 + 2, L.r.range(1.5, 3), { a: 0.7 });
    } else {
      L.put('cottage', ...H, { cam: true });
      L.put('bulldozer', 0, 9.5, { ry: N, cam: true }); L.put('bulldozer', 10, 6, { ry: -2.2, cam: true });
      L.emit('smoke', 0.6, 3.2, 10.5, 0.25, 0x303030);
      for (let i = 0; i < 6; i++) L.put('cone', -5 + (i % 2) * 10 + (i > 3 ? 1 : 0), 6 + (i >> 1) * 3.5, { ry: i });
      L.put('barrier', -6.5, 12, 0.4); L.put('barrier', 6.5, 12.5, -0.3);
      L.mess('rubble', [-10, 10, 0, 12], 30, { spread: 1 });
    }
    L.mark('door', 0.2, -3.6, S); L.mark('mud', 0, 4.2, S); L.mark('prosser', 1.6, 3.4, [0, 4]); L.mark('driver', -2.8, 7.5, [0, 4]);
    L.mark('aside', 6, 1, [0, 4]); L.mark('aside2', 7.2, 2.2, [6, 1]); L.mark('ford', -1.3, 3.6, [0, 4]); L.mark('near', 1.4, 5.2, [-1.3, 3.6]); L.mark('side', -1.6, 2.2, [0, 4]);
    L.mark('house', -3, -1.5, H); L.mark('lane', lx(66), 66, S); L.mark('midway', lx(36), 36, N); L.mark('away', 12, 11, E);
    L.mark('rubble', 0, -1.2, S); L.mark('ford2', 1.8, 0.2, [0, -1.2]);
    if (doom) { L.marks.lane.yaw = N; L.mark('driver', -4.5, 1.5, [0, 4]); L.mark('aside', 4.5, 0.5, [0, 4]); }
    L.cam('sky', [3, 1.2, 6], [-10, 90, -200], 65, [[3, 1.2, 8], [-5, 110, -200], 80]);
    L.cam('game:mud', [-4.5, 1.8, 1.0], [0.3, 1.0, 6], 50, [[-3.5, 2.6, -1], [0, 0.8, 6], 70]);
    L.cam('game:plans', [-2.6, 1.9, 0.2], [0.9, 0.8, 4.2], 50, [[-1.2, 2.8, -1.8], [0.9, 0.5, 4.2], 68]);
    L.cam('game:janx', [2.2, 1.5, 1.2], [-0.7, 0.6, 4.0], 48, [[2.6, 2.6, -0.6], [-0.6, 0.5, 4.0], 66]);
    L.cam('game:deal', [0.6, 2.0, -0.6], [0.1, 0.7, 4.4], 52, [[0.4, 3.4, -2.4], [0.1, 0.6, 4.4], 70]);
    L.cam('game:thumb', [4, 1.0, 5], [0.5, 3.5, -6], 60, [[2.5, 1.0, 7], [0.8, 4, -6], 80]);
    // hedges and walls along the lane, the village at its end
    for (let z = 22; z < 80; z += 3.6) for (const s of [-1, 1]) { const x = lx(z) + s * 6; L.put(Math.round(z) % 3 ? 'fence' : 'stonewall', x, z, { ry: E - Math.atan(lx(z + 1) - lx(z)), many: true, solid: false, keep: true }); }
    for (let x = -24; x <= 24; x += 4.2) if (Math.abs(x) > 7) L.put('stonewall', x, 17, { many: true, solid: false });
    L.put('inn', lx(90) + 2, 92, { ry: N, solid: false }); L.put('phonebox', lx(80) - 6, 84, { ry: 2.6, solid: false }); L.put('postbox', lx(80) + 5, 85, { solid: false });
    for (let i = 0; i < 9; i++) L.put('village', -70 + i * 17 + (i > 3 ? 14 : 0), 100 + (i % 3) * 14, { ry: N + (i % 2) * 0.3, many: true, solid: false });
    L.put('church', -50, 140, { s: 1.3, solid: false });
    for (let i = 0; i < 6; i++) L.put('cow', 30 + (i % 3) * 7 + i, 30 + i * 6, { ry: i * 1.7, solid: false });
    L.put('appletree', -10, -12, { s: 1.1 }); L.put('oak', 12, -14, { s: 1.1 });
    for (let i = 0; i < 3; i++) L.put('vegrow', -9 - i * 1.3, -6, { ry: 0 });
    const off = (x, z) => (Math.abs(x) < 20 && z > -20 && z < 22) || (z > 15 && Math.abs(x - lx(z)) < 11) || (z > 80 && z < 160 && Math.abs(x) < 90) || (x > 25 && x < 55 && z > 25 && z < 70);
    country(L, { skip: (x, z) => off(x, z) || (doom && z < -20 && Math.abs(x) < 60 && z > -200), r: 70 });
    L.scatter(['tufts', 'flowers'], 200, [-30, 30, -25, 80], { skip: (x, z) => mud(x, z) > 0.2 || (Math.abs(x) < 5 && Math.abs(z + 8) < 5), s0: 0.5, s1: 1, shadow: false });
    for (let i = 0; i < 10; i++) L.stain(i % 2 ? 'steps' : 'stain', L.r.range(-4, 4), L.r.range(-2, 10), 1.6, { a: 0.6 });
  },

  pub(L) {
    const H = 3.0; L.room(13, 10, H, { wall: 'plaster', tint: 0xc8b090, floor: 'floor', ftint: 0xb09880, ceil: 'plaster', ctint: 0xb8a888, trim: 0x4a3020, dado: 'darkwood', cam: 3.1, speed: 0.7 }); L.amb = 'pub';
    for (let x = -5; x <= 5; x += 2.5) L.box('darkwood', x, H - 0.25, 0, 0.22, 0.25, 10);
    L.box('darkwood', 0, H - 0.3, 0.5, 13, 0.3, 0.25); L.box('darkwood', 0.5, 2.3, -2.84, 3.5, 0.4, 0.06);
    // the bar along the north wall
    L.put('bar', -1.5, -2.8, S); L.put('bar', 2.6, -2.8, S); L.put('backbar', -1.5, -4.6, S); L.put('backbar', 2.6, -4.6, S);
    L.box('darkwood', -3.7, 0, -3.8, 0.5, 1.1, 1.8, { solid: true }); L.box('darkwood', 4.85, 0, -3.8, 0.4, 1.1, 1.8, { solid: true });
    L.mark('bar', -0.6, -3.7, S); L.mark('away', 3.6, -3.7, S);
    L.mark('counter', -0.2, -1.85, N); L.mark('counter2', -1.3, -1.8, N);
    sit(L, 'stool', 'barstool', 2.4, -2.0, N - 0.5, 0.76); for (const x of [-2.8, 1.2, 3.8]) L.put('barstool', x, -2.05, { solid: 0.2 });
    L.put('peanuts', -2.4, -2.65, { y: 1.12, s: 1.4 }); L.mark('peanuts', -2.5, -1.6, N);
    L.cam('game:pints', [1.6, 1.7, 0.6], [-0.8, 1.3, -2.2], 50, [[0.8, 2.0, 1.6], [-0.8, 1.2, -2.2], 72]);
    L.glass = [0.2, 1.115, -2.7]; L.cam('game:gargle', [0.7, 1.65, -1.0], [-0.1, 1.45, -3.2], 50, [[0.4, 1.75, -0.4], [0.1, 1.4, -3.2], 70]);
    // fireside and tables
    L.put('inglenook', -5.95, 0.8, E); L.fire(-5.7, 0.15, 0.8, 0.7, 18); L.put('firewood', -6.0, 3.4, E);
    for (const [x, z, i] of [[-3.6, 1.0, 0], [-3.2, 3.4, 1], [3.6, 1.6, 2], [0.4, 2.6, 3]]) {
      L.put('pubtable', x, z, { ry: i }); L.put('oldchair', x - 0.75, z, { ry: E, solid: false }); L.put('oldchair', x + 0.75, z + 0.1, { ry: W, solid: false });
      if (i !== 3) L.person(['regular', 'worker', 'official'][i], x - 0.75, z, E, { pose: 'sit', seat: 0.46, talk: i === 1, tint: [0xb0a090, 0x9098a8, 0xa89888][i] });
      if (i === 2) L.person('woman', x + 0.75, z + 0.1, W, { pose: 'sit', seat: 0.46, tint: 0xa08080, talk: true });
    }
    L.put('door', 6.39, 3.4, W); L.mark('door', 5.3, 3.4, W); L.mark('door2', 5.2, 2.4, W);
    win(L, 6.39, -0.6, W, 1.0, 'curtains', { tint: [0.8, 0.5, 0.4], shaft: 0xffe0b0, a: 0.03 }); L.mark('window', 5.5, -0.6, E);
    win(L, -1.5, 4.89, N, 1.0, 'curtains', { tint: [0.8, 0.5, 0.4] }); win(L, 2.5, 4.89, N, 1.0, 'curtains', { tint: [0.8, 0.5, 0.4] });
    L.put('darts', 0.5, 4.88, { y: 1.7, ry: N, s: 1.2 }); L.put('painting', -5.2, -4.88, { y: 1.8 }); L.put('painting2', 6.38, 1.4, { y: 1.8, ry: W, s: 0.8 }); L.put('clock', -4.6, -4.6, S);
    L.put('barrel', -6.0, -3.0); L.put('barrel', -5.9, -2.2); L.put('barrel', 5.9, -4.3); L.put('crate', 5.9, -3.2, 0.3);
    L.extra('sign', { text: 'THE HORSE AND GROOM', x: 0.5, y: 2.5, z: -2.8, w: 3.4, h: 0.36, color: '#e8c070', bg: '#1e2a20', flat: true, font: 'bold' });
    for (const [x, z] of [[-1.5, -2.2], [2.6, -2.2], [-3, 2], [2.5, 2.2]]) lamp(L, x, z, H, 9);
    L.wear(-6.5, 6.5, -5, 5, H, { floor: ['stain', 'scuff', 'ring'], wall: ['crack', 'drip', 'poster'], a: 0.5 });
    L.mess('pub', [-6.2, 6.2, -4.7, 4.7], 16, { edge: 0.6, skip: (x, z) => x > 4.5 && z > 2 });
  },

  // ------------------------------------------------------------ Damogran and the Vogons
  island(L) {
    L.area(-22, 22, -22, 24); L.amb = 'crowd'; L.surface = 'stone'; L.reach = 3; L.speed = 1.1; L.camDist = 4.6;
    // a clifftop above the sea
    L.height = (x, z) => { const d = Math.hypot(x * 0.9, (z + 30) * 0.75); return (fbm(x * 0.1, z * 0.1, 2, 2) - 0.5) * 0.3 * smooth((Math.hypot(x, z) - 20) / 10) - 60 * smooth((d - 48) / 14) + 50 * smooth((-z - 110) / 80) * fbm(x * 0.02, z * 0.02, 5, 3) * (d < 60 ? 1 : 0); };
    L.terrain = { a: 'sand', b: 'paving', rock: 'cragrock', tintA: [1.5, 1.4, 1.25], tintB: [1.6, 1.55, 1.5], tintR: [1.1, 0.95, 0.8], inner: 110, cz: -20, n: 180, mask: (x, z) => 1 - smooth((Math.hypot(x, z * 0.9) - 17) / 3) };
    L.water = { y: -40, color: 0x06405a, shallow: 0x20b0b0, wave: 0, chop: 1 };
    L.arena = { x: 0, z: 2 };
    const D = [0, -52];
    L.put('landing', ...D, { y: -0.2, s: 1.2, solid: false });
    L.put('heart', D[0], D[1], { y: 4.6, s: 1.25, ry: 1.2, solid: false });
    L.extra('dome', { m: 'domehalf', hook: 'dome', x: D[0], y: 0, z: D[1], s: 1.5 }); L.tags = { dome: true };
    L.focus = { x: 0, y: 10, z: -52 };
    L.cam('ship', [10, 3, -8], [0, 8, -52], 55, [[6, 4, 4], [0, 8, -52], 75]);
    L.put('bubble', 0, 27, { ry: N }); L.mark('arrive', 0, 22, N);
    L.mark('aide', 2.2, 19.5, [0, 22]); L.mark('trillian', -9, 10, [0, 14]);
    L.put('podium', 0, -17, { ry: S, solid: false }); L.pad(0, -17, 0.3, 2.2); L.solid(0, -16.1, 0.35); L.mark('podium', 0, -17.3, S);
    L.mark('press', 10, 4, E); L.put('hooloovoo', -12, -6); L.mark('hooloovoo', -10.6, -5.4, [-12, -6]); L.extra('glow', { x: -12, y: 1.45, z: -6, r: 0.9, color: 0x3050ff, a: 1.5, pulse: 2 }); L.light(-12, 2, -6, 0x4060ff, 8, 8);
    for (let i = 0; i < 5; i++) L.extra('float', { m: 'robocam', x: 13 + (i % 2) * 1.5, y: 2 + (i % 3) * 0.5, z: 1 + i * 1.5, ry: W + (i - 2) * 0.2, bob: 0.15, sway: 0.2 });
    const who = ['official', 'scientist', 'woman', 'regular', 'prog1', 'prog2', 'phil1', 'phil2'], tints = [0xffd0a0, 0xa0d0ff, 0xffa0c0, 0xc0ffa0, 0xffffff, 0xffe080];
    for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + 0.2, d = 15.5 + (i % 3); const x = Math.sin(a) * d, z = 2 + Math.cos(a) * d; if (Math.abs(x) < 5 || L.near(x, z, 2.5)) continue; L.person(who[i % 8], x, z, yawTo(x, z, 0, 0), { pose: i % 3 ? 'cheer' : 'idle', tint: tints[i % 6], cheer: true }); }
    for (let i = 0; i < 160; i++) { const a = L.r.range(0.35, 2.8) * (i % 2 ? 1 : -1), d = L.r.range(19, 27), x = Math.sin(a) * d, z = Math.cos(a) * d; if (z < -20) continue; L.put('bystander', x, z, { ry: yawTo(x, z, 0, -10), many: true, solid: false, tint: L.r.pick(tints), shadow: false }); }
    for (let i = 0; i < 10; i++) { const a = i / 10 * 6.283 + 0.31; L.put('banner', Math.sin(a) * 24, Math.cos(a) * 24, { ry: a, tint: i % 2 ? 0xff7020 : 0x8040c0, solid: false }); }
    L.scatter('palm', 50, [-50, 50, -90, 40], { skip: (x, z) => Math.hypot(x, z) < 28 || Math.hypot(x - D[0], z - D[1]) < 36 || L.height(x, z) < -2, s0: 1, s1: 1.6, ghost: true });
    for (const [x, z] of [[-18, 16], [18, 15], [-20, -12], [20, -12]]) L.put('parasol', x, z, { tint: 0xff9050, solid: false });
    L.ring('glow', 0, 0.03, 2, 13, 0.06, { tint: 0x804010 }); L.stain('glyph', 0, 2, 10, { a: 0.5, keep: true });
    L.extra('streamers', { n: 500, sx: 25, y0: 0, y1: 14, z0: -20, z1: 25, colors: [0xff7020, 0xffd040, 0xc060ff], s: 0.08 });
    L.extra('clouds', { n: 30, y: 200, rise: 100, ring: [600, 1800], s0: 100, s1: 200, a: 0.8 });
  },

  vogon(L, look) {
    const H = 6, poet = look === 'poetry';
    L.inside(H, { cam: 3.8, speed: 0.8, surface: 'metal' }); L.area(-8, 8, -8, 8); L.amb = 'vogon';
    vogonRoom(L, -8, 8, -8, 8, H, { skip: (k, u) => (k === 's' && Math.abs(u) < 2) || (k === 'e' && Math.abs(u - 3) < 2) });
    L.put('blastdoor', 0, 7.8, N); L.mark('hatch', 0, 6.3, N);
    for (const z of [-5, -1]) { L.put('pipes', -7.85, z, { y: 2.6, ry: E }); L.put('pipes', 7.85, z, { y: 2.6, ry: W }); }
    for (const x of [-6, 6]) L.cyl('rust', x, 0, -6, 0.5, H, { tint: 0x908878, solid: true, n: 16 });
    if (poet) {
      L.box('hull2', 0, 0, -4.5, 5, 0.4, 3.5, { tint: 0x80806a }); L.pad(0, -4.5, 0.4, [2.5, 1.75]);
      L.put('lectern', 0, -3.6, { y: 0.4, solid: false }); L.mark('podium', 0, -4.4, S, { y: 0.4, hold: true });
      sit(L, 'chair1', 'poetrychair', -1.3, 0.5, N + 0.15, 0.47); sit(L, 'chair2', 'poetrychair', 1.3, 0.5, N - 0.15, 0.47);
      L.mark('near', 0, 2.2, N);
      for (const s of [-1, 1]) { L.put('vogonbank', s * 4.5, -7.3, S); L.put('vogonbank', s * 7.3, -2, -s * E); }
      L.core = { x: 0, z: -4 }; L.focus = { x: 0, y: 2, z: -4.5 };
      L.shaft(0, H, -2, 0, 0.5, -4.4, 1.2, 0xc0ff80, 0.04); L.light(0, 4, -2.2, 0xc8ff90, 22, 12); L.light(0, 3.5, 2, 0xff6040, 10, 10, { pulse: true }); L.light(2.5, 3, -1.5, 0xe0e0c0, 12, 10);
      L.cam('game:critique', [5.2, 2.3, 1.6], [-0.3, 1.4, -2.0], 60, [[4.4, 3.0, 3.4], [0, 1.0, -2], 75]);
      L.cam('game:verse', [4.2, 2.2, 1.8], [-0.2, 1.4, -2.2], 58, [[2.5, 3.2, 4.5], [0, 1.2, -2], 75]);
      L.extra('sign', { text: 'POETRY\nAPPRECIATION', x: 0, y: 4.3, z: -7.4, w: 4, h: 1.4, color: '#c8f080', bg: '#141a0c' });
    } else {
      L.box('hull2', 0, 0, -2.5, 4, 0.3, 4, { tint: 0x80806a }); L.pad(0, -2.5, 0.3, [2, 2]);
      sit(L, 'seat', null, 0, -2.6, S, 0.65); L.put('vogonseat', 0, -2.7, { y: 0.3, solid: false }); L.solid(0, -3.2, [0.8, 0.2]);
      L.mark('bridge', 0.6, 0.6, [0, 5]);
      for (const x of [-3, 0, 3]) L.put('vogonbank', x, -7.3, S);
      for (const s of [-1, 1]) L.put('vogonbank', s * 7.3, -2.5, -s * E);
      L.put('blastdoor', 7.8, 3, { ry: W, s: 0.9 }); L.mark('galley', 4.2, 1.5, [0, -2]);
      L.extra('face', { x: 0, y: 4.4, z: -7.4, w: 5, h: 1.8, color: 0x90d040 });
      L.light(0, 4.5, 0, 0xd0e090, 22, 14); L.light(0, 3, -5.5, 0x80d040, 12, 10); L.focus = { x: 0, y: 2, z: -3 };
      L.person('vogon', -5.6, -2.5, W, { pose: 'work' }); L.person('vogon', 3, -5.8, N, { pose: 'work' });
    }
    for (const [x, z] of [[-4, 3], [4, 3], [-4, -2], [4, -2]]) cage(L, x, z, H, 12);
    L.extra('steam', { x: -7.3, y: 3.4, z: -1, s: 1.5, vx: 0.6, color: 0xa0a890 }); L.extra('steam', { x: 7.3, y: 3.4, z: -5, s: 1.5, vx: -0.6, color: 0xa0a890 });
    L.mess('vogon', [-7.5, 7.5, -7.5, 7.5], 40, { edge: 1.5 });
    L.stain('hazard', 0, 6.6, 1, { w: 3, h: 1.5, spin: 0, keep: true });
  },

  hold(L) {
    const H = 3.6; L.inside(H, { cam: 3, speed: 0.7, surface: 'metal' }); L.area(-5, 5, -4.5, 4.5); L.amb = 'vogon';
    vogonRoom(L, -5, 5, -4.5, 4.5, H, { gap: 3, greeble: 1, skip: (k, u) => k === 's' && Math.abs(u) < 2 });
    L.put('blastdoor', 0, 4.3, { ry: N, s: 0.95 });
    for (const [x, z, r] of [[-3.9, -2.8, 0.1], [-3.8, 0.2, -0.08], [3.9, -3, 0.2], [-1.5, -3.6, E], [1.2, -3.7, E + 0.1]]) L.put('mattress', x, z, { ry: r });
    L.put('mattress', -3.9, -2.8, { y: 0.28, ry: 0.3 }); L.put('mattress', 3.9, -3, { y: 0.28, ry: -0.1 });
    L.mark('floor', 0.3, 0.6, 0.3); L.mark('ford', 1.6, -0.2, [0.3, 0.6]); L.mark('start', -0.8, 2.6, N);
    L.put('lightswitch', 4.88, 1.5, { y: 1.4, ry: W, s: 1.4 }); L.mark('switch', 3.6, 1.5, E); L.extra('glow', { x: 4.45, y: 1.62, z: 1.5, r: 0.3, color: 0xff3010, a: 2, pulse: 3 });
    L.mark('mattress', -2.6, 0.2, W); L.put('clutter', 3.6, 3.4, { ry: 2.5 }); L.put('clutter', -3.8, 3.6, { ry: 0.8 }); L.mark('mess', -3.4, 2.4, [-3.8, 3.6]);
    sit(L, 'corner', null, 1.6, -1.2, [-0.5, 1], 0.15); L.put('mattress', 1.8, -1.4, { ry: 0.8 });
    L.put('pipes', -2, -4.38, { y: 1.9 }); L.put('pipes', 2.2, -4.38, { y: 1.9 }); L.put('pipes', -4.88, 0, { y: 2, ry: E });
    cage(L, -1.5, 0, H, 12, 0xe0d090); cage(L, 2.5, 1, H, 8, 0xe0d090);
    L.extra('face', { x: 3.2, y: 2.6, z: 4.36, w: 1.2, h: 0.7, ry: N, color: 0x90d040 }); L.voice = { jeltz: { x: 3.2, y: 2.6, z: 4.3 } };
    L.mess('vogon', [-4.7, 4.7, -4.2, 4.2], 50, { edge: 1.6 }); L.extra('steam', { x: -4.5, y: 2.6, z: 1, s: 0.8, vx: 0.4, color: 0xa0a890 });
  },

  vcorr(L) {
    const H = 4.2; L.inside(H, { cam: 3.4, speed: 0.95, surface: 'metal', reach: 2 }); L.area(-2.6, 2.6, -52, 6); L.amb = 'vogon';
    vogonRoom(L, -2.6, 2.6, -52, 6, H, { gap: 4, greeble: 0.8 });
    for (let z = 2; z > -50; z -= 8) { L.put('pipes', -2.48, z, { y: 2.4, ry: E, many: true }); L.put('pipes', 2.48, z - 4, { y: 0.4, ry: W, many: true }); cage(L, 0, z, H, 12, z % 16 === 2 ? 0xd0e090 : 0xe0b070); }
    for (const z of [-10, -30]) L.put('blastdoor', -2.45, z, { ry: E, s: 0.9 });
    L.put('blastdoor', 0, -51.8, S); L.put('blastdoor', 0, 5.8, N);
    L.extra('sign', { text: 'AIRLOCK 3', x: 0, y: 3.5, z: -51.5, w: 2.4, h: 0.6, color: '#ff6040', bg: '#1a0806' });
    L.extra('beacon', { x: 0, y: 3.2, z: -51.3, color: 0xff2010, r: 0.8 });
    L.mark('start', 0, 3, N); L.mark('start2', 1, 4, N); L.mark('lead0', 0, -1, N); L.mark('c1', 0, -20, N); L.mark('c2', 0, -40, N); L.mark('c3', 0, -50, N);
    L.mess('vogon', [-2.3, 2.3, -51, 5], 60, { edge: 0.5 });
    for (const z of [-14, -26, -44]) L.extra('steam', { x: 2.2, y: 1.2, z, s: 1.2, vx: -0.6, color: 0xa0a890 });
    L.stain('hazard', 0, -50.5, 1, { w: 4, h: 2, spin: 0, keep: true });
  },

  airlock(L) {
    const H = 3.4; L.inside(H, { cam: 2.6, surface: 'metal' }); L.area(-2.6, 2.6, -2.6, 2.6); L.amb = 'vogon';
    vogonRoom(L, -2.6, 2.6, -2.6, 2.6, H, { gap: 2.6, greeble: 2 });
    L.put('blastdoor', 0, -2.45, S); L.put('blastdoor', 0, 2.45, N);
    L.mark('floor', -0.5, 0.3, 0.5); L.mark('wall', 1.5, -0.6, [-0.5, 0.3]);
    L.light(0, 2.8, 0, 0xff5040, 14, 8, { pulse: true }); L.light(1.5, 2.6, 1.5, 0xd0c8b0, 12, 8); L.light(-1.5, 2.4, -1, 0xff8060, 8, 8);
    L.extra('beacon', { x: 0, y: 3.1, z: -2.1, color: 0xff2010, r: 0.7 });
    L.stain('hazard', 0, -1.6, 1, { w: 3.5, h: 1.6, spin: 0, keep: true }); L.decal('warn', -2.48, 1.8, 0, 1, { ry: E, keep: true });
    L.extra('steam', { x: -2.3, y: 0.3, z: 1.5, s: 1, vx: 0.5 });
  },

  void(L) {
    L.area(-6, 6, -6, 6); L.float = true; L.amb = 'void';
    L.mark('start', -0.9, 0, 0.6, { pose: 'float' }); L.mark('ford', 1.0, -0.4, -0.7, { pose: 'float' });
    L.put('vogonship', -60, -160, { y: 20, s: 3, ry: 0.7, solid: false, shadow: false });
    L.light(2, 3, 3, 0xa0b8ff, 8, 12); L.light(-3, 1, -2, 0xc080ff, 8, 12);
    L.extra('dust', { n: 500, r: 30, color: 0x8090ff });
    L.extra('planet', { tex: 'mars', x: 300, y: -80, z: -600, r: 120, tint: [0.8, 0.9, 1.4], air: 0x6080ff, ring: 0x8090c0 });
  },

  // ------------------------------------------------------------ improbability
  southend(L) {
    L.area(-24, 24, -14, 14); L.amb = 'sea'; L.surface = 'stone'; L.arena = { x: 0, z: 0 }; L.camDist = 4.6;
    L.height = (x, z) => (z < -15 ? -Math.min(8, (-z - 15) * 0.25) : 0) + (z > 60 ? (z - 60) * 0.2 : 0);
    L.terrain = { a: 'asphalt', b: 'paving', rock: 'sand', tintA: [1.4, 1.3, 1.5], tintB: [1.3, 1.2, 1.3], inner: 80, mask: (x, z) => (z < -6 || z > 9 ? 1 : 0) };
    L.water = { y: -3, z: -1500, x: 0, w: 4000, d: 2960, color: 0x1a3a70, shallow: 0x40a0c0, wave: 0, chop: 1 };
    for (let x = -60; x <= 60; x += 3) L.put('railings', x, -14.5, { many: true, solid: false, keep: true });
    L.box('concrete', 0, -4, -14.8, 130, 4, 0.6, { tint: 0xa09890 });
    for (let i = -4; i <= 4; i++) L.put('hotel', i * 16.5, 22, { ry: N, many: true, solid: false, keep: true, tint: [[1, 0.9, 0.95], [0.9, 1, 0.95], [1, 1, 0.85], [0.9, 0.92, 1]][(i + 4) % 4] });
    for (let i = 0; i < 12; i++) L.put('beachhut', -50 + i * 3.4 + (i > 5 ? 60 : 0), -19, { y: -1.2, ry: N, many: true, solid: false, tint: [0xff8080, 0x80c0ff, 0xffe080, 0x90e0a0][i % 4] });
    L.put('pier', 40, -15, { y: -5, solid: false });
    for (let x = -40; x <= 40; x += 16) L.put('streetlamp', x, -13.5, { ry: S, solid: false });
    L.put('phonebox', -16, 11.5, N); L.put('postbox', 15, 11.5);
    for (let x = -40; x <= 40; x += 6) L.box('plain', x, 0, 1.5, 3, 0.01, 0.15, { tint: 0xe8e8e0 });
    L.mark('start', -1, 1, 0.4); L.mark('ford', 1.2, 0.4, -0.5);
    L.extra('swarm', { m: 'balloons', n: 24, x: 0, y: 6, z: -6, sx: 30, sy: 4, sz: 14, s: 1.3, bob: 1 });
    L.extra('swarm', { m: 'fish', n: 30, x: 0, y: 9, z: 0, sx: 25, sy: 5, sz: 15, s: 2, bob: 2, tumble: true });
    L.extra('float', { m: 'sofa', x: -14, y: 12, z: -30, s: 3, turn: 0.2, bob: 1, roll: 0.3 });
    L.extra('float', { m: 'cow', x: 18, y: 14, z: -34, s: 3, turn: -0.15, bob: 1, roll: 0.3 });
    for (let i = 0; i < 16; i++) L.stain(i % 3 ? 'crack' : 'stain', L.r.range(-20, 20), L.r.range(-12, 12), L.r.range(1.5, 3.5), { a: 0.6 });
  },

  cubicle(L) {
    const H = 3; L.room(5, 5, H, { wall: 'paint', tint: 0xf0a0c0, floor: 'carpet', ftint: 0xc06090, ceil: 'paint', ctint: 0xf8c0d8, cam: 2.4, surface: 'soft' }); L.amb = 'room';
    L.frame(-2.5, 2.5, -2.5, 2.5, H, { mat: 'gloss', tint: 0xffd0e4, gap: 2.5, t: 0.2, d: 0.1, skip: k => k === 'n', noRail: 'n', rails: [[0, 0.15, 'gloss', 0xffffff], [2.6, 0.04, 'glow', 0x804060]] });
    L.put('door', 0, -2.39, { s: 1.1, tint: [1, 0.7, 0.85] });
    for (let i = 0; i < 9; i++) { const side = i % 2 ? 1 : -1; L.ball('fur', side * 0.62, 0.3 + i * 0.24, -2.25, 0.06, { tint: 0x5a4030, sz: 1.6 }); }
    L.mark('door', 0, -1.5, N, { hold: true }); L.mark('ford', -1.3, 0.2, [0, -1.5]);
    L.put('cushions', -1.6, 1.7, { s: 0.6, tint: [1, 0.6, 0.8] }); L.put('balloons', 1.8, -1.8, { s: 0.8 });
    L.light(0, 2.5, 0.5, 0xffd0e8, 8, 8); L.cam('game:monkeys', [1.9, 1.7, 0.6], [-0.3, 1.1, -1.7], 60, [[1.6, 2.2, 1.8], [-0.3, 1.0, -1.7], 80]);
    L.wear(-2.5, 2.5, -2.5, 2.5, H, { floor: ['scuff'], wall: ['scuff', 'crack'], a: 0.4 });
  },

  lab(L) {
    const H = 3.8; L.room(12, 10, H, { wall: 'paint', tint: 0xc8d0d8, floor: 'greytiles', ftint: 0xb8c0c8, ftile: 2, ceil: 'concrete', ctint: 0xc0c4c8, cam: 3.2, speed: 0.75, surface: 'stone' }); L.amb = 'hum';
    L.frame(-6, 6, -5, 5, H, { mat: 'paint', tint: 0x8090a0, gap: 4, t: 0.3, d: 0.12, rails: [[0, 0.15, 'paint', 0x404850], [1.2, 0.08, 'paint', 0x3060a0]] });
    L.mark('start', 0, 3.5, N);
    L.put('submeson', -4.6, -1.5, { ry: E, s: 1.3 }); L.mark('brain', -3.3, -1.5, W); L.extra('glow', { x: -4.6, y: 1.8, z: -1.5, r: 0.8, color: 0x60a0ff, a: 1, pulse: 2 }); L.light(-4, 2, -1.5, 0x60a0ff, 8, 7);
    const top = worktop(L, 5.55, 1, 2.4, W, { mat: 'paint', tint: 0xd8dce0, ttint: 0x505860 }); L.put('kettle', 5.5, 1, { y: top, ry: W, s: 1.4 }); L.mark('kettle', 4.5, 1, E);
    L.mess('cafe', [5.4, 5.7, 1.5, 2.1], 4, { y: top, spread: 0.2 });
    const t2 = worktop(L, 0, -2.2, 3.2, S, { mat: 'paint', tint: 0xd8dce0, ttint: 0x404850 });
    L.put('generator', -0.8, -2.2, { y: t2, s: 1.2 }); L.put('microscope', 1.2, -2.2, { y: t2 }); L.mark('bench', 0, -1.1, N);
    L.put('goldbrick', 0.4, -2.2, { y: t2, tag: 'gold', solid: false }); L.tags = { gold: false };
    L.extra('glow', { x: 0.4, y: t2 + 0.2, z: -2.2, r: 1.1, color: 0xffc040, a: 1.5, tag: 'gold', pulse: 3 });
    L.put('blackboard', 0, -4.86, { y: 1.1, s: 1.6 }); L.put('labbench', 4, -4.4, S); L.put('lockers', -4, -4.6, S); L.put('cabinet', -5.5, 3.5, E); L.put('cabinet', -5.5, 4.0, E);
    L.put('jars', 5.75, -1.8, { y: 1.3, ry: W }); L.put('stool', 1.8, -1.2); L.put('door', 3, 4.89, N);
    L.put('bunting', -2.5, 0, { y: 3.5, ry: 0.3 }); L.put('bunting', 2.5, 1.5, { y: 3.5, ry: -0.4 }); L.put('bunting', 0, -3.5, { y: 3.6 });
    for (const [x, z] of [[-5.2, -3.6], [5.2, 3.8], [-2.5, 4.3], [2.2, -4.2]]) L.put('balloons', x, z, { ry: x });
    for (const [x, z] of [[-3, -1], [3, -1], [0, 2.5]]) strip(L, x, z, H, 12, 0xf0f4ff);
    L.mess('lab', [-5.6, 5.6, -4.6, 4.6], 160, { spread: 1.2 });
    L.wear(-6, 6, -5, 5, H, { floor: ['stain', 'scuff', 'ring'], wall: ['poster', 'vent', 'warn'], a: 0.5 });
    L.cam('game:wire', [1.8, 2.0, 0.8], [-0.2, 1.2, -2.2], 50);
  },

  // ------------------------------------------------------------ the Heart of Gold
  bridge(L, look) {
    const R = 8, H = 4.6;
    L.round(R, H, { floor: 'terrazzo', ftint: 0xb8b4b0, cam: 3.4, speed: 0.8, reach: 2, surface: 'metal' }); L.amb = 'hum';
    const P = (a, r = R) => [Math.sin(a) * r, -Math.cos(a) * r]; // a = 0 is the window, toward -z
    const face = a => -a; // yaw facing the centre
    // back wall, low sill under a wraparound window, domed ceiling
    // CylinderGeometry theta 0 is +z; the window spans the -z side
    L.cyl('hull', 0, 0, 0, R, H, { n: 64, open: true, from: -PI + 1.3, arc: 2 * PI - 2.6, tint: 0xf0eeea, tile: 3 });
    L.cyl('gloss', 0, 0, 0, R, 0.8, { n: 64, open: true, tint: 0xe8e6e2 });
    L.cyl('gloss', 0, H - 0.3, 0, R, 0.4, { n: 64, open: true, tint: 0xe8e6e2 });
    L.ball('paint', 0, H, 0, R + 0.1, { half: true, inside: true, sy: 0.3, tint: 0xe4e2de });
    L.ring('gold', 0, 0.82, 0, R - 0.05, 0.05, { tint: 0xe8b848 }); L.ring('glow', 0, H - 0.3, 0, R - 0.08, 0.04, { tint: 0x806848 }); L.ring('glow', 0, H + 1.2, 0, 5, 0.06, { tint: 0x706858 });
    L.ring('gold', 0, 0.01, 0, 3.2, 0.04, { tint: 0xe8b848 }); L.cyl('carpet', 0, 0, 0, 3.1, 0.012, { tint: 0x8a5a40, n: 48 });
    for (let i = 0; i < 16; i++) { const a = i / 16 * 2 * PI + 0.196, [x, z] = P(a, R - 0.1), thin = Math.cos(a) > 0.3 ? 0.12 : 0.3; L.box('gloss', x, 0, z, thin, H, thin, { ry: face(a), tint: 0xf4f2ee }); const [x2, z2] = P(a, 2); L.strut('gloss', [x, H - 0.1, z], [x2, H + 2.1, z2], 0.18, { tint: 0xf0eeea }); }
    L.cyl('gloss', 0, H + 2.0, 0, 2.2, 0.3, { tint: 0xf0eeea }); L.cyl('glow', 0, H + 1.96, 0, 1.6, 0.05, { tint: 0x605848 });
    // consoles under the window
    for (const a of [-0.75, 0, 0.75]) { const [x, z] = P(a, 6.6); L.put('shipconsole', x, z, { ry: face(a) }); }
    { const [x, z] = P(-0.75, 5.4); L.mark('console', x, z, face(-0.75) + PI); }
    { const [x, z] = P(0.75, 5.4); L.mark('radio', x, z, face(0.75) + PI); }
    L.mark('zaphod', 1.2, -3.6, [-1, 0]);
    L.put('wrappedseat', ...P(-0.38, 5.6), { ry: face(-0.38) + PI, solid: 0.4 }); L.put('wrappedseat', ...P(0.38, 5.6), { ry: face(0.38) + PI, solid: 0.4 });
    L.put('bigbutton', 0, -5.6, { s: 0.9 });
    // Zaphod's lounge and the rest
    { const a = 2.0, [x, z] = P(a, 6.9); L.put('lounge', x, z, { ry: face(a) }); const [sx, sz] = P(a, 6.75); sit(L, 'lounge', null, sx, sz, face(a), 0.5); }
    { const a = -2.0, [x, z] = P(a, 7.3); L.put('nutrimatic', x, z, { ry: face(a) }); const [mx, mz] = P(a, 6.1); L.mark('tea', mx, mz, face(a) + PI); L.mark('nutri', mx, mz, face(a) + PI); }
    { const a = -2.55, [x, z] = P(a, 6.9); L.put('shipseat', x, z, { ry: face(a), solid: false }); sit(L, 'corner', null, x, z, face(a), 0.5, P(a, 5.8)); }
    { const a = 2.6, [x, z] = P(a, 6.8); L.put('podtable', x, z); L.put('mousecage', x, z, { y: 0.76, ry: face(a) }); }
    { const a = -1.5, [x, z] = P(a, 7.85); L.put('shipdoor', x, z, { ry: face(a) }); L.mark('far', ...P(a, 6.6), [0, 0]); }
    L.put('shipdoor', 0, 7.85, N); L.mark('door', -0.6, 6.2, N); L.mark('door2', 0.8, 6.4, N);
    L.mark('mid', -0.9, 0.6, [1, -3]); L.mark('mid2', 0.9, 1.0, [1, -3]); L.mark('near', -2.2, 2.6, [0, -3]); L.mark('floor', 0.2, -1.8, N); L.mark('reach', 0, -4.0, N); L.mark('zaphod2', 2.6, -2.2, [0, -4]);
    L.put('holotable', -3.6, 0.8, { s: 0.8 }); L.extra('holo', { x: -3.6, y: 1.5, z: 0.8, r: 0.8, color: 0x50a0ff });
    L.voice = { eddie: { x: -3.6, y: 1.5, z: 0.8 }, news: { x: P(0.75, 6.6)[0], y: 1.3, z: P(0.75, 6.6)[1] } };
    L.focus = { x: 0, y: 2, z: -8 };
    for (const a of [0.8, 2.4, 4.0, 5.5]) { const [x, z] = P(a, 4); L.light(x, 3.6, z, look === 'alarm' ? 0xff4030 : 0xffe8d0, 10, 12, look === 'alarm' ? { pulse: true } : {}); }
    L.light(0, 2.5, -6, 0x80b0ff, 6, 10);
    // what lies outside
    L.tags = { nebula: false, sunrise: look === 'dawn' || look === 'alarm', missiles: look === 'alarm' };
    L.extra('sun', { x: -300, y: 90, z: -900, r: 22, color: 0xff4020, a: 4, tag: 'nebula' });
    L.extra('sun', { x: -240, y: 60, z: -900, r: 16, color: 0xff6030, a: 4, tag: 'nebula' });
    L.extra('planet', { tex: 'moon', x: 60, y: -560, z: -1100, r: 560, tint: [1.1, 0.95, 0.9], air: 0xff5020, when: ['night', 'dawn', 'alarm'], rate: 0.004 });
    L.extra('sun', { x: 260, y: -120, z: -1500, r: 45, color: 0xffa050, a: 5, rise: 380, when: ['night', 'dawn', 'alarm'] });
    L.extra('sun', { x: 420, y: -160, z: -1500, r: 32, color: 0xffc080, a: 5, rise: 380, when: ['night', 'dawn', 'alarm'] });
    L.extra('approach', { m: 'missile', hook: 'missiles', list: [[-30, 8, -400], [25, 14, -430]], to: -60, s: 3 });
    L.cam('screen', [0, 1.6, -1], [0, 7, -60], 62, [[0, 1.6, 0], [0, 7, -60], 78]);
    L.cam('game:sunrise', [-0.5, 2.4, -2.5], [12, 6, -60], 60, [[0, 2.4, -2], [12, 6, -60], 75]);
    for (const id of ['tune', 'starmap', 'sum']) L.cam('game:' + id, [0.2, 2.0, -2.6], [4.0, 1.2, -4.4], 55, [[-0.6, 2.4, -1.4], [4.0, 1.1, -4.4], 72]);
    L.cam('game:drive', [-1.9, 1.6, -1.9], [0.0, 1.15, -4.6], 58, [[-1.2, 2.3, -0.4], [0, 1.0, -4.6], 75]);
    for (let i = 0; i < 6; i++) { const [x, z] = P(i * 1.1 + 0.4, 4.5); L.stain('scuff', x, z, 1.4, { a: 0.3 }); }
    L.mess('ship', [-5, 5, 3, 5.5], 5, { skip: (x, z) => Math.hypot(x, z) > 7.2 || Math.abs(x) < 2.5 });
  },

  bay(L) {
    const H = 5; L.inside(H, { cam: 3.4, speed: 0.9, reach: 2, surface: 'metal' }); L.area(-7, 7, -50, 7); L.amb = 'hum';
    shipRoom(L, -7, 7, -7, 7, H, { gaps: { n: [[0, 5, 3.8]] }, noRail: 'n', skip: (k, u) => k === 'n' && Math.abs(u) < 3 });
    // corridor north to the bridge
    const C = 2.9, CH = 3.9;
    L.shell(-C, C, -50, -7, CH, { wall: 'hull', tint: 0xf0eeea, tile: 3, floor: 'terrazzo', ftint: 0xb8b4b0, ceil: 'paint', ctint: 0xe8e6e2, gaps: { s: null } });
    L.ceilAt = (x, z) => (z < -7 ? CH : H);
    for (let z = -9; z > -50; z -= 4) { L.put('shiprib', 0, z, { many: true, keep: true }); if ((z + 9) % 8 === 0) L.light(0, 3, z - 2, 0xffe8d0, 9, 11); }
    for (const s of [-1, 1]) { L.box('glow', s * 2.78, 0.2, -28.5, 0.04, 0.04, 43, { tint: 0x806030 }); L.box('paint', s * 2.76, 0, -28.5, 0.08, 0.16, 43, { tint: 0x50545a }); }
    // doorways the corridor passes through
    for (const z of [-19, -33]) { for (const s of [-1, 1]) L.box('gloss', s * 2.2, 0, z, 1.4, CH, 0.5, { tint: 0xe8e6e2, solid: true, cam: true }); L.box('gloss', 0, 3, z, 5.8, 0.9, 0.5, { tint: 0xe8e6e2 }); L.box('glow', 0, 2.96, z, 2.8, 0.05, 0.3, { tint: 0x208050 }); }
    for (const z of [-12, -26, -40]) L.put('shipdoor', z === -26 ? 2.75 : -2.75, z, { ry: z === -26 ? W : E, s: 0.9 });
    L.put('shipdoor', 0, -49.8, { s: 1.25 });
    L.mark('c1', 0, -15.5, N); L.mark('c1b', 0.8, -17.6, S); L.mark('c2', 0, -29.5, N); L.mark('c2b', 0.8, -31.6, S); L.mark('c2c', -1, -28.5, N); L.mark('c3', 0, -45, N); L.mark('c3b', 1, -47.5, S);
    // the bay itself
    L.put('hatch', -6.88, 0, { ry: E, s: 1.2 }); L.mark('hatch', -5.2, 0, W);
    L.put('bigbutton', 4.5, -2); L.mark('button', 3.6, -1.6, [4.5, -2]);
    L.mark('start', -1, 2, 0.5); L.mark('ford', 1.2, 1.2, [-1, 2]); L.mark('doorway', 0, -6.5, S);
    L.mark('h1', -3.6, -0.6, W); L.mark('h2', -3.2, 1.2, W - 0.3); L.mark('h3', -2.0, 0.2, W); L.mark('h4', -2.2, -2.2, W + 0.4);
    for (const [x, z, r] of [[6, 5.5, 0.2], [6.1, 4.2, -0.1], [-6, 5.8, 0.4], [6, -5.8, 0], [-5.8, -5.8, 0.3]]) L.put('cargo', x, z, r);
    L.put('shipconsole', 2.5, 6.3, N); L.ring('glow', 0, 0.02, 1, 3, 0.05, { tint: 0x806030 }); L.stain('arrow', 0, -4.5, 2.5, { spin: 0, a: 0.6, keep: true });
    L.stain('hazard', -5.8, 0, 1, { w: 4, h: 2, spin: PI / 2, keep: true, a: 0.7 });
    for (const [x, z] of [[-3, -3], [3, -3], [-3, 3], [3, 3]]) strip(L, x, z, H, 14, 0xfff0e0, { w: 3 });
    L.extra('face', { x: -6.86, y: 2.2, z: 3.2, w: 1.2, h: 0.9, ry: E, color: 0xffc040 }); L.box('gloss', -6.9, 1.65, 3.2, 0.06, 1.1, 1.4, { tint: 0x404448 });
    L.voice = { mother: { x: -6.8, y: 2.2, z: 3.2 }, pa: { x: -6.8, y: 2.2, z: 3.2 } };
    L.mess('ship', [-6.6, 6.6, -6.6, 6.6], 10, { edge: 0.8, skip: (x, z) => Math.abs(x) < 3.5 && z < -4 });
    L.wear(-C, C, -50, -7, CH, { floor: ['scuff'], wall: ['vent', 'stencil'], a: 0.35, nf: 8, nw: 8, tint: 0x909090 });
  },

  cabins(L, look) {
    const H = 3.2, calm = look === 'calm'; L.inside(H, { cam: 3, speed: 0.8, surface: 'soft' }); L.area(-12, 12, -7, 2); L.amb = 'hum';
    const xs = [-8, 0, 8];
    shipRoom(L, -12, 12, -2, 2, H, { gaps: { n: xs.map(x => [x, 2.2, 2.6]) }, noRail: 'n', skip: (k, u) => k === 'n' && xs.some(x => Math.abs(x - u) < 1.6), beams: false });
    L.roomOf = (x, z = 0) => (z > -2 ? 0 : 1 + Math.round((x + 8) / 8));
    const cols = [0x4060a0, 0x8040a0, 0x508060];
    xs.forEach((x, i) => {
      shipRoom(L, x - 2.8, x + 2.8, -7, -2, H, { gaps: { s: null }, noRail: 's', floor: 'carpet', ftint: cols[i], beams: false });
      L.put('bunk', x - 1.6, -5.6, S); L.put('podtable', x + 1.8, -6.1, { s: 0.8 });
      L.box('gloss', x + 1.2, 1.1, -6.88, 1.8, 1.2, 0.06, { tint: 0xd8d8d4 }); L.extra('face', { x: x + 1.2, y: 1.7, z: -6.84, w: 1.6, h: 1.0, color: [0x4080ff, 0xc060ff, 0x60c080][i] });
      L.light(x, 2.6, -4.5, calm ? 0xffd8b0 : [0x8090ff, 0xc080ff, 0xffb070][i], calm ? 10 : 7, 8);
      L.box('glow', x, H - 0.05, -4.5, 1.5, 0.04, 0.3, { tint: 0x605040 });
    });
    L.mark('start', -10.5, 0.3, E); L.cam('hall', [-6.5, 1.6, -0.6], [-11, 1.3, 0.4], 55, [[-5, 1.7, -0.4], [-11, 1.0, 0.4], 70]);
    sit(L, 'tcab', null, -9.05, -5.2, E, 0.53, [-8.3, -5]); L.mark('trillian', -7.6, -3.6, [-9, -5.2]); L.put('mousecage', -6.2, -6.1, { y: 0.61 });
    L.mark('zcab', 0.8, -4.8, [0, -2]); L.mark('zaphod', 0, -2.9, N); L.put('lounge', 2.2, -4, { ry: W, s: 0.7 });
    if (calm) { sit(L, 'acab', null, 6.95, -5.3, E, 0.53); L.put('guidebook', 7.38, -5.3, { y: 0.82, rx: -1.1, ry: W, s: 0.35 }); L.extra('glow', { x: 7.4, y: 0.95, z: -5.3, r: 0.22, color: 0x60ff90, a: 0.35 }); }
    else L.mark('acab', 6.4, -5.4, S, { seat: 0.53 });
    L.mark('arthur', 8.3, -3.8, [6.4, -5.4]);
    L.put('shipconsole', 4, 1.4, { ry: N, s: 0.8 }); L.mark('screen', 4, 0.4, S);
    L.put('shipdoor', 11.85, 0, W); L.mark('exit', 10.4, 0, E);
    for (const x of [-8, 0, 8]) strip(L, x, 0, H, calm ? 8 : 5, calm ? 0xffe8d0 : 0x8090e0, { w: 3 });
    L.mess('ship', [-11.5, 11.5, 1.2, 1.7], 6);
  },

  conservatory(L, look) {
    const landed = look === 'landed';
    L.inside(9, { cam: 3.6, speed: 0.8, surface: 'stone' }); L.area(-9.5, 9.5, -9, 9); L.amb = landed ? 'wind' : 'hum';
    L.ceilAt = x => 4 + 6 * Math.sqrt(Math.max(0, 1 - (x / 10) ** 2));
    L.box('paving', 0, -0.4, 0, 20.4, 0.4, 20.4, { tint: 0xe0d8c8, tile: 3, shell: true });
    for (let z = -10; z <= 10; z += 4) L.put('glassarch', 0, z);
    for (let i = 1; i < 8; i++) { const a = i / 8 * PI; L.box('gloss', 10 * Math.cos(a), 4 + 6 * Math.sin(a) - 0.05, 0, 0.1, 0.1, 20, { tint: 0xf4f4f0 }); }
    for (const s of [-1, 1]) { L.box('marble', s * 10, 0, 0, 0.4, 0.7, 20.4, { solid: true }); L.box('marble', 0, 0, s * 10, 20.4, 0.7, 0.4, { solid: true }); L.box('clear', s * 10, 0.7, 0, 0.03, 3.3, 20); L.box('clear', 0, 0.7, s * 10, 20, 3.3, 0.03); }
    L.extra('tube', { pts: [[0, 4, -10], [0, 4, 10]], r: 10, squash: 0.6, arc: PI, from: 0, mat: 'clear', n: 24 });
    L.put('fountain', -3, -2); L.extra('fountain', { x: -3, y: 1.75, z: -2 }); L.mark('pool', -0.8, -1.2, [-3, -2]);
    sit(L, 'chair', 'wicker', 2.5, 1.5, [-1, 0], 0.5, [1.8, 1.2]);
    L.put('spiralstair', 5, -4.5); sit(L, 'stair', null, 5.35, -3.55, 0.3, 0.44, [5.4, -2.6]); L.mark('stair2', 4.2, -2.2, [0, 0]);
    L.put('sundial', 1.5, -3); L.mark('table', 1.6, -1.9, [-1, 0]); L.mark('table2', 0.4, -2.2, [3, -2]);
    L.voice = { eddie: { x: 1.5, y: 1.2, z: -3 } }; L.extra('glow', { x: 1.5, y: 1.25, z: -3, r: 0.6, color: 0x40c0ff, a: 0.8, talk: true });
    L.put('podtable', -1.5, 3); L.put('wicker', -2.5, 3.4, 1.2); L.put('wicker', -0.6, 3.8, -2.4);
    for (const [x, z] of [[-8, -8], [8, -8], [-8, 8], [8, 8], [-8.5, 0], [8.5, 1], [0, -8.5], [-5, -8.5], [5, 8.5]]) L.put(Math.abs(x) === 8 ? 'palm' : 'planter', x, z, { ry: x + z, s: Math.abs(x) === 8 ? 0.6 : 1.2 });
    L.mark('palm', -6.6, 6.4, [0, 0]);
    L.put('shipdoor', 0, 9.7, N); L.mark('door', 0, 8.3, N);
    L.scatter(['fern', 'flowers'], 50, [-9.5, 9.5, -9.5, 9.5], { skip: (x, z) => Math.abs(x) < 8.3 && Math.abs(z) < 8.3, dy: 0, s0: 0.8, s1: 1.4, shadow: false });
    for (const [x, z] of [[-4, 4], [4, 4], [0, -5]]) L.light(x, 5, z, 0xfff0e0, 12, 16);
    L.shaft(-6, 9, -4, 0, 0, 0, 2, 0xfff0d8, 0.05); L.shaft(-5, 9, 3, 2, 0, 5, 1.6, 0xfff0d8, 0.04);
    L.tags = { whale: false };
    if (landed) { L.extra('plain', { y: -0.5, r: 1500, color: 0x6a6662 }); L.scatter(['rock2', 'rock4', 'monolith'], 40, [-200, 200, -200, 200], { skip: (x, z) => Math.hypot(x, z) < 30, s0: 0.5, s1: 2, ghost: true, tint: [0.8, 0.8, 0.85] }); }
    else {
      L.extra('planet', { tex: 'moon', x: 0, y: -700, z: -900, r: 700, tint: [1.1, 1, 0.95], air: 0xff9060, rate: 0.004 });
      L.extra('beast', { model: 'whale', x: 0, y: 13, z: -36, s: 1.5, ry: 1.9, tag: 'whale' });
      L.extra('float', { m: 'petunias', x: -17, y: 5, z: -24, s: 5, turn: 0.4, bob: 0.5, roll: 0.3, tag: 'whale' });
    }
    L.cam('whale', [2, 2.5, 4], [0, 9, -40], 60);
    for (let i = 0; i < 8; i++) L.stain(i % 2 ? 'moss' : 'crack', L.r.range(-8, 8), L.r.range(-8, 8), 1.5, { a: 0.4 });
  },

  // ------------------------------------------------------------ Magrathea
  crater(L, look) {
    const RIM = 34, grey = [0.85, 0.85, 0.9];
    L.area(-40, 40, -40, 95); L.amb = 'wind'; L.surface = 'earth'; L.reach = 3.2; L.speed = 1.35; L.camDist = 4.8;
    L.height = (x, z) => {
      const d = Math.hypot(x, z), n = fbm(x * 0.05, z * 0.05, 3, 3) - 0.5;
      let h = 9 * smooth((d - 11) / (RIM - 11)) - 9 * smooth((d - RIM) / 30) * 0.8 + n * 1.2 * smooth((d - 10) / 8);
      h -= 1.8 * smooth((z - 60) / 20) * (1 - smooth((Math.abs(x) - 30) / 20));
      const far = smooth((Math.max(Math.abs(x) - 60, Math.abs(z - 25) - 90)) / 300);
      return h + far * (ridge(x * 0.004, z * 0.004, 7, 4) * 110 + 10) * (0.35 + 0.65 * smooth((Math.abs(x) - 60) / 300));
    };
    L.terrain = { a: 'regolith', b: 'regolith2', rock: 'cragrock', far: 'aerialrock', tintA: [0.72, 0.7, 0.7], tintB: [0.6, 0.55, 0.52], tintR: [0.55, 0.53, 0.53], scale: 1.3, cz: 25, inner: 90, innerZ: 110, n: 200 };
    L.inside2 = (x, z) => Math.hypot(x, z) < 38 || (Math.abs(x) < (z > 62 ? 26 : 12) && z > 0 && z < 93);
    L.shape = p => {
      if (L.inside2(p.x, p.z)) return;
      const d = Math.hypot(p.x, p.z), w = p.z > 62 ? 26 : 12, cx = clamp(p.x, -w, w), cz = clamp(p.z, 1, 93), ox = p.x / d * 38, oz = p.z / d * 38;
      if (Math.hypot(cx - p.x, cz - p.z) < Math.hypot(ox - p.x, oz - p.z)) { p.x = cx; p.z = cz; } else { p.x = ox; p.z = oz; }
    };
    L.via = [{ x: 0, z: 36 }];
    const ship = look === 'dawn' ? [-40, 92] : [40, 96];
    L.put('heart', ...ship, { y: L.height(...ship) + 3.2, ry: look === 'dawn' ? 0.3 : -0.4, solid: false });
    L.mark('start', 0, 86, N); L.mark('start2', 1.8, 87.5, N); L.mark('start3', -1.8, 87, N); L.mark('start4', 3, 89.5, N);
    L.mark('ship', Math.sign(ship[0]) * 12, 88, ship); L.mark('slope', 1, 52, N); L.mark('rim', 1.5, 33, N); L.mark('rim2', 0, 34.5, N);
    // the way in, set into the crater wall
    const pa = -2.2, px = Math.sin(pa) * 15, pz = Math.cos(pa) * 15;
    L.put('passage', px, pz, { ry: pa + PI, dy: -0.1 }); L.box('cragrock', Math.sin(pa) * 19, L.height(px, pz) - 1, Math.cos(pa) * 19, 9, 6, 6, { ry: pa, tint: 0x77757a, tile: 5 });
    for (const o of [-0.32, 0.32, 0]) L.put('rock4', Math.sin(pa + o) * (o ? 17 : 20), Math.cos(pa + o) * (o ? 17 : 20), { s: o ? 2 : 3, ry: o * 5, solid: false, tint: grey, dy: o ? 0 : 2 });
    const q = (k, o = 0) => [Math.sin(pa + o) * k, Math.cos(pa + o) * k];
    L.mark('passage', ...q(13.6), pa); L.mark('passage2', ...q(10.8), [px, pz]);
    L.mark('guardspot', ...q(11.5, 0.35), [0, 0], { seat: 0.15 }); L.mark('guard2', ...q(10, 0.3), q(11.5, 0.35));
    L.light(...[q(13)[0], L.height(...q(13)) + 3, q(13)[1]], 0x6080c0, 10, 12);
    const ra = 0.9, rp = (k, o = 0) => [Math.sin(ra + o) * k, Math.cos(ra + o) * k];
    L.mark('rim3', ...rp(30), ra); L.mark('oldman', ...rp(32.5, 0.03), ra + PI);
    const car = rp(36, 0.35); L.mark('car', ...rp(33, 0.3), car);
    if (look === 'night' || look === 'dusk') { L.put('aircar', ...car, { dy: 1.3, ry: ra + 1, solid: 2.6 }); L.light(car[0], L.height(...car) + 3, car[1], 0x80c0ff, 30, 20); L.extra('glow', { x: car[0], y: L.height(...car) + 0.6, z: car[1], r: 4, color: 0x4080ff, a: 0.8 }); }
    if (look === 'dawn') {
      L.put('cruiser', 34, 82, { dy: 3, ry: -0.5, solid: false, shadow: false }); L.solid(32, 82, [7, 13], 1, -0.5);
      L.mark('land', -4, 84, E); L.mark('l2', -6, 86, E); L.mark('l3', -6.5, 82.5, E); L.mark('l4', -8, 85, E);
      L.mark('dust', 14, 76, 0.8); L.mark('copship', 20, 84, [34, 82]);
    }
    const rimY = L.height(0, 34.5);
    L.cam('sunset', [2.5, rimY + 1.8, 39], [0, rimY + 12, -60], 55, [[1.5, rimY + 2, 41], [0, rimY + 14, -60], 75]);
    L.focus = { x: 0, y: 0, z: 0 }; L.lift = 3.2;
    const up3 = ([x, z], h) => [x, L.height(x, z) + h, z];
    L.cam('door', up3(q(5.5, 0.45), 2.0), up3(q(11.5, 0.12), 1.2), 55, [up3(q(3, 0.4), 2.6), up3(q(11.5, 0.15), 0.8), 72]);
    L.cam('game:cheer', up3(q(10.7, 0.68), 1.5), up3(q(10.8, 0.32), 0.8), 50, [up3(q(10.4, 0.85), 2.2), up3(q(10.8, 0.32), 0.5), 68]);
    L.cam('game:ask', up3(rp(31.2, 0.2), 1.9), up3(rp(31.2, 0.015), 1.2), 52, [up3(rp(31, 0.28), 2.6), up3(rp(31.2, 0.015), 0.8), 70]);
    L.scatter('whalefrag', 70, [-40, 40, -40, 60], { skip: (x, z) => Math.hypot(x, z) < 10.5 || Math.hypot(x, z) > 58 || L.near(x, z, 1.5), s0: 0.5, s1: 1.6, dy: 0 });
    const clear = (x, z) => L.inside2(x, z) && (Math.hypot(x, z) < 13 || Math.abs(x) < 6 || L.near(x, z, 5)) || Math.hypot(x - ship[0], z - ship[1]) < 28 || (look === 'dawn' && Math.hypot(x - 34, z - 82) < 20) || (Math.abs(x) < 26 && z > 70);
    L.scatter(['rock1', 'rock2', 'rock4', 'rock5'], 50, [-80, 80, -80, 130], { skip: clear, s0: 0.8, s1: 2.4, tint: grey, pad: 6 });
    L.scatter(['rock3', 'pebble'], 160, [-40, 40, -40, 95], { skip: (x, z) => Math.hypot(x, z) < 10, s0: 0.5, s1: 1.4, tint: grey, shadow: false });
    L.scatter('monolith', 16, [-400, 400, -400, 400], { skip: (x, z) => Math.hypot(x, z - 25) < 130 || Math.abs(x) < 120, s0: 0.8, s1: 2.2, tint: grey, ghost: true, shadow: false });
    for (let i = 0; i < 24; i++) { const a = L.r() * 6.28, d = L.r.range(3, 30); L.stain(i % 3 ? 'crack' : 'stain', Math.sin(a) * d, Math.cos(a) * d, L.r.range(2, 5), { a: 0.5 }); }
    for (let i = 0; i < 8; i++) L.stain('steps', L.r.range(-2, 2), 45 + i * 5, 2.5, { spin: 0, a: 0.5 });
  },

  tunnels(L) {
    const H = 4.5; L.inside(H, { cam: 3.4, speed: 1, reach: 2.2, surface: 'stone' }); L.area(-3, 16, -46, 6); L.amb = 'cave';
    const o = { wall: 'stone', tint: 0x9a98a0, floor: 'cobble', ftint: 0x8a8890, fmat: 'blocks', rtint: 0x77757c, glow: 0x203848 };
    hall(L, -3, 3, -46, 6, H, { ...o, gaps: { e: [[-38, 4, 3.6]] }, noRail: 'e', skip: (k, u) => (k === 'e' && Math.abs(u + 38) < 3) || (k === 'w' && Math.abs(u + 18) < 3) });
    hall(L, 3, 16, -45, -31, H, { ...o, gaps: { w: null }, noRail: 'w' });
    L.roomOf = x => (x < 3 ? 0 : 1);
    L.mark('start', 0, 3, N); L.mark('start2', 1.2, 4.2, N); L.mark('lead0', 0, -1, N);
    L.put('mural', -2.8, -18, E); L.mark('t1', -0.6, -18, W); L.light(-1, 3.5, -18, 0xffc080, 16, 10);
    L.put('mural', 0, -45.8, S); L.put('mural', 2.8, -6, { ry: W, s: 0.8 });
    L.mark('t2', 9, -38, E);
    L.cyl('granite', 12, 0, -38, 1.6, 0.8, { tint: 0x77757c, solid: true }); L.extra('holo', { x: 12, y: 2.2, z: -38, r: 1.3, color: 0x50e090 }); L.light(12, 3, -38, 0x60e0a0, 16, 12);
    for (const [x, z] of [[6, -43], [6, -33], [14.5, -43.5], [14.5, -32.5]]) L.put('pillar', x, z, { s: 0.45, tint: [0.6, 0.6, 0.65] });
    for (let z = 0; z > -46; z -= 9) { L.light(0, 3.6, z, 0x7090c0, 10, 13); L.box('glow', 0, H - 0.3, z + 1, 1.2, 0.05, 0.2, { tint: 0x304860 }); L.shaft(0, H, z + 1, 0.5, 0, z, 1.2, 0x7090c0, 0.05); }
    L.put('passage', 0, 5.6, { ry: N, solid: false });
    L.wear(-3, 3, -46, 6, H, { floor: ['crack', 'stain', 'moss'], wall: ['crack', 'drip', 'glyph', 'moss'] });
    L.wear(3, 16, -45, -31, H, { floor: ['crack', 'stain'], wall: ['crack', 'glyph', 'drip'] });
    L.mess('ancient', [-2.7, 2.7, -45, 5], 70, { edge: 0.7 }); L.mess('ancient', [3.5, 15.5, -44.5, -31.5], 30, { edge: 1 });
    for (let z = -5; z > -40; z -= 12) L.emit('mist', 0, 0.4, z, 0.5, 0x606878);
  },

  pitch(L) {
    L.area(-20, 20, -20, 20); L.amb = 'crowd'; L.surface = 'grass';
    L.land({ amp: 12, bumps: 0.05, rim: 60, rimAt: 120, tex: { ...GREEN, b: 'sand', tintA: [0.5, 1.3, 0.6], tintB: [1.4, 1.3, 1.1], mask: (x, z) => (Math.abs(x) < 1.6 && Math.abs(z) < 11 ? 1 : 0) }, grass: { color: 0x3a6a20, tip: 0x80b048, tall: 0.12, root: 0.6, mask: (x, z) => (Math.abs(x) < 1.7 && Math.abs(z) < 11.2 ? 0 : 1) } });
    L.put('stumps', 0, -9); L.put('stumps', 0, 9);
    for (const z of [-8, 8]) L.box('plain', 0, 0, z, 3, 0.03, 0.08, { tint: 0xffffff });
    L.mark('start', 0, 0, 0.5);
    const tints = [0xff8080, 0x80a0ff, 0xffe080, 0x90ff90, 0xe0a0ff, 0xffffff];
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283 + 0.4, d = 3.5 + (i % 3) * 2.2, x = Math.sin(a) * d, z = Math.cos(a) * d; L.person('player', x, z, yawTo(x, z, 0, 0), { tint: tints[i % 6], brawl: true, keep: i < 4 }); }
    for (let i = 0; i < 24; i++) { const a = i / 24 * 6.283; L.put('banner', Math.sin(a) * 32, Math.cos(a) * 32, { ry: a, tint: tints[i % 6], solid: false, many: true, s: 0.7 }); }
    for (let i = 0; i < 200; i++) { const a = L.r() * 6.28, d = L.r.range(34, 42); L.put('bystander', Math.sin(a) * d, Math.cos(a) * d, { ry: a + PI, many: true, solid: false, shadow: false, tint: L.r.pick(tints) }); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; L.put('spire', Math.sin(a) * 160, Math.cos(a) * 160, { s: 1 + (i % 3) * 0.4, solid: false, many: true }); }
    country(L, { skip: (x, z) => Math.hypot(x, z) < 50, r: 90, trees: 40 });
    L.cam('game:cricket', [5, 2.6, 8], [0, 1, 0], 55, [[3, 4, 11], [0, 0.5, 0], 75]);
  },

  office(L, look) {
    const H = 12, old = look === 'old'; L.inside(H, { cam: 4, surface: 'stone' }); L.area(-12, 12, -10, 12); L.amb = 'hall';
    hall(L, -12, 12, -10, 12, H, { wall: old ? 'sandstone' : 'blocks', tint: old ? 0xc8b090 : 0x8a8078, floor: 'marble', ftint: old ? 0x9a8870 : 0x6a6460, rtint: old ? 0xa08868 : 0x5a544e, gap: 5, glow: 0x604020, skip: (k, u) => k === 'n' && Math.abs(u) < 6 });
    L.put('deepthought', 0, -8, { s: 1.3 });
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { L.put('mainframe', s * 10.8, -6 + i * 5, { ry: -s * E, s: 1.3 }); L.put('pillar', s * 7.5, -4 + i * 7, { s: 1.2, tint: old ? [1, 0.9, 0.75] : [0.7, 0.65, 0.6] }); }
    L.tags = { awake: false, fortytwo: false };
    L.extra('face', { x: 0, y: 3.8 * 1.3, z: -8 + 0.24 * 1.3 + 0.01, w: 3.2 * 1.3, h: 2.2 * 1.3, color: 0xffb040, hook: 'awake', off: 'fortytwo' });
    L.extra('sign', { text: '42', x: 0, y: 3.8 * 1.3, z: -8 + 0.24 * 1.3 + 0.03, w: 3.2 * 1.3, h: 2.2 * 1.3, color: '#ffd070', bg: '#0a0602', k2: 2.2, tag: 'fortytwo' });
    L.extra('glow', { x: 0, y: 5, z: -6.5, r: 6, color: 0xffa040, a: 0.2, tag: 'awake', talk: true });
    L.voice = { deep: { x: 0, y: 4.9, z: -7.6, d: 9 } };
    L.cam('console', [0, 3, 3], [0, 5, -8], 55, [[0, 3, 7], [0, 5, -8], 70]);
    L.cam('game:wait', [3, 2.4, 8], [0, 3.0, -5], 55, [[1, 2.6, 9], [0, 3.3, -5], 75]);
    L.cam('game:power', [-2.6, 2.3, 6.5], [0, 3.1, -5], 55, [[-1, 2.6, 9], [0, 3.3, -5], 75]);
    L.box('carpet', 0, 0, 3, 4, 0.02, 18, { tint: old ? 0x802028 : 0x403848 });
    pouf(L, 'seat1', -1.4, 0, N - 0.25, old ? 0x8a2028 : 0x304878, [-1.4, -0.9]); pouf(L, 'seat2', 1.4, 0, N + 0.25, old ? 0x8a2028 : 0x304878, [1.4, -0.9]);
    for (const id of ['second', 'meaning']) L.cam('game:' + id, [2.6, 2.3, 6.5], [0, 3.1, -5], 55, [[1, 2.6, 9], [0, 3.3, -5], 75]);
    L.put('greatarch', 0, 11.5, { ry: N, s: 0.6, solid: false }); L.box('plain', 0, 0, 11.85, 4, 6, 0.05, { tint: 0x080604 });
    L.mark('door', -0.8, 10.5, N); L.mark('door2', 0.9, 10.8, N); L.mark('p1', -3.2, -1.5, [0, 0]); L.mark('p2', 3.2, -1.2, [0, 0]);
    L.focus = { x: 0, y: 4, z: -8 }; L.wide = [[2.5, 2.6, 8.5], [0, 3.4, -6], 55]; L.wide.always = true;
    L.light(0, 6, -4, 0xffc080, 40, 22); L.light(0, 5, 4, 0xffe0c0, 25, 18); for (const s of [-1, 1]) { L.light(s * 8, 4, 0, 0x6080ff, 14, 14); L.shaft(s * 6, H, -2, s * 2, 0, 1, 1.8, 0xffd8a0, 0.07); }
    if (old) for (const s of [-1, 1]) for (let i = 0; i < 3; i++) L.put('banner', s * 6, -6 + i * 7, { ry: s > 0 ? PI : 0, tint: 0xa02030, s: 1.1 });
    L.wear(-12, 12, -10, 12, H, { floor: ['crack', 'scuff', 'glyph'], wall: old ? ['crack', 'moss', 'glyph'] : ['vent', 'crack'], a: old ? 0.7 : 0.4, s: 1.6 });
    if (old) L.mess('ancient', [-11, 11, -9, 11], 40, { edge: 1.5, s: 1.5 });
  },

  study(L) {
    const H = 4.2; L.room(11, 10, H, { wall: 'plaster', tint: 0xb09a80, floor: 'floor', ftint: 0xa89888, ceil: 'planks', ctint: 0x807060, trim: 0x4a3428, dado: 'darkwood', cam: 3.1, speed: 0.7 }); L.amb = 'room';
    for (let x = -4; x <= 4; x += 2) L.box('darkwood', x, H - 0.3, 0, 0.25, 0.3, 10);
    for (const x of [-3.8, -2, 2, 3.8]) L.put('shelf', x, -4.7, S); for (const z of [-2.5, 2.8]) L.put('shelf', -5.2, z, E);
    L.put('officedesk', 0, -3.2, S); L.put('oldchair', 0, -4.1, { solid: false }); L.mark('desk', 0.3, -2.2, S);
    L.mess('study', [-0.8, 0.8, -3.5, -2.9], 8, { y: 0.8, spread: 0.3 });
    L.put('papers', -3.6, -2.8, 0.4); L.put('papers', 3.8, 3.4, 2); L.put('papers', -3.8, 3.6, 1); L.put('papers', 4.2, -3.6, 3); L.mark('papers', -2.6, -1.8, [-3.6, -2.8]);
    sit(L, 'chair', 'bonechair', -1.6, 0.8, 0.9, 0.49, [-0.8, 1.4]); L.mark('near', 0.2, 0.2, [-1.6, 0.8]);
    L.put('plinth', 4.4, -1.2); L.put('award', 4.4, -1.2, { y: 1.04, ry: W, s: 1.3 }); L.mark('award', 3.4, -1.2, E); L.light(4, 2.4, -1.2, 0xc0e0ff, 5, 5);
    L.put('earthmodel', 2.6, 1.8, { ry: 2 }); L.mark('globe', 1.6, 1.0, [2.6, 1.8]);
    L.put('door', 0, 4.89, { ry: N, s: 1.15 }); L.mark('door', 0, 3.8, N);
    L.put('globe', -4.6, 0.2); L.put('armchair', 4.5, 1.2, W - 0.4); stand(L, 4.9, 0.2, 6); L.put('rug', -0.5, 0.5, { s: 1.6 });
    win(L, 0, -4.89, S, 1.6, null, { s: 1.2, shaft: 0xffd8a0 }); L.put('painting', 5.39, -1.2, { y: 2.6, ry: W });
    lamp(L, 0, -1.5, H, 12); lamp(L, 1, 2, H, 8);
    L.mess('study', [-5, 5, -4.5, 4.5], 110, { edge: 1.8, skip: (x, z) => Math.abs(x) < 1 && z > 2.5 });
    L.wear(-5.5, 5.5, -5, 5, H, { floor: ['scuff', 'stain'], wall: ['crack', 'drip', 'glyph'], a: 0.5 });
    L.focus = { x: 0, y: 1.5, z: -3 };
    L.mark('carve', 3.3, 2.9, [2.4, 1.8]); L.mark('carve2', 3.3, 0.7, [2.4, 1.8]);
    L.cam('game:fjords', [-0.6, 1.8, 2.1], [2.8, 1.25, 1.8], 70, [[-0.6, 2.6, 1.9], [2.8, 1.2, 1.8], 92]);
  },

  catalogue(L, look) {
    L.area(-14, 14, -14, 14); L.circle = 14; L.amb = look === 'gloom' ? 'wind' : 'meadow';
    const gold = look !== 'gloom';
    L.mark('floor', 0, 1, 0.4); L.mark('mid', 0, 0.5, N); L.mark('ford', 1.8, -0.4, [0, 0.5]); L.mark('trillian', -1.8, -0.6, [0, 0.5]);
    const shape = (x, z) => { const d = Math.hypot(x, z); return (fbm(x * 0.1, z * 0.1, 4, 2) - 0.5) * 0.3 + smooth((d - 16) / 120) * (gold ? 50 : 30) * (0.3 + ridge(x * 0.01, z * 0.01, 6, 4)) - (gold ? 6 * smooth((-z - 25) / 20) * (1 - smooth((-z - 120) / 60)) : 0); };
    L.height = shape;
    if (gold) {
      L.terrain = { a: 'grass', b: 'drygrass', rock: 'cragrock', tintA: [0.55, 1.25, 0.55], tintB: [0.8, 1.1, 0.6], inner: 60 };
      L.grass = { cx: 0, cz: 0, span: 100, color: 0x3e6a20, tip: 0xa0b050, tall: 0.4, when: 'meadow' };
      L.extra('gild', { when: 'gold', a: 'sand', tint: [2.0, 1.35, 0.45] });
      L.water = { y: -1.5, x: 0, z: -80, w: 600, d: 120, color: 0x401060, shallow: 0xc060e0, wave: 0, chop: 0.6 };
      for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 9 + (i % 9) * 5, x = Math.sin(a) * d, z = Math.cos(a) * d; if (z < -22) continue; const h = L.r.range(2, 9) * (d / 20); L.cyl('gold', x, shape(x, z) - 0.5, z, h * 0.18, h, { r2: 0.02, n: 6, tint: 0xffc860, when: 'gold', rz: L.r.range(-0.3, 0.3) }); }
      L.extra('mess', { when: 'gold', style: 'gold', area: [-14, 14, -14, 14], n: 90, s: 1.6, spread: 1.5 });
      L.extra('mess', { when: 'gold', style: 'gems', area: [-30, 30, -26, -18], n: 150, s: 2.5, spread: 2 });
      L.wide = [[1.2, 2.3, 7.5], [0, 0.9, -1], 50];
      L.put('parasol', 5, -6, { tint: 0xc080e0, when: 'gold', s: 1.3, solid: false });
      for (let i = 0; i < 9; i++) { const a = i * 0.7 + 2, d = 7 + (i % 4) * 4; L.put('cow', Math.sin(a) * d, Math.cos(a) * d, { ry: i * 2.1, when: 'meadow', solid: false }); }
      L.scatter(['oak', 'elm', 'blossom'], 40, [-70, 70, -20, 70], { skip: (x, z) => Math.hypot(x, z) < 22, when: 'meadow', ghost: true });
      L.scatter('flowers', 200, [-25, 25, -25, 25], { when: 'meadow', shadow: false });
      for (let i = -6; i <= 6; i++) L.put('stonewall', i * 4.2, 18, { when: 'meadow', many: true, solid: false });
    } else {
      L.terrain = { a: 'cracked', b: 'regolith2', rock: 'cragrock', far: 'aerialrock', tintA: [0.8, 0.8, 1.0], tintB: [0.7, 0.7, 0.85], tintR: [0.7, 0.7, 0.85], inner: 60 };
      L.scatter(['greytree'], 20, [-50, 50, -50, 50], { skip: (x, z) => Math.hypot(x, z) < 12, ghost: true });
      L.scatter(['rock2', 'rock4', 'monolith'], 20, [-90, 90, -90, 90], { skip: (x, z) => Math.hypot(x, z) < 25, s0: 0.3, s1: 1, ghost: true, tint: [0.6, 0.6, 0.8] });
      L.light(2, 4, 3, 0x9090ff, 22, 16); L.light(-3, 3, -3, 0xc080ff, 16, 14);
      for (let i = 0; i < 10; i++) L.stain('crack', L.r.range(-10, 10), L.r.range(-10, 10), 3, { a: 0.6 });
    }
  },

  waiting(L) {
    const H = 5; L.inside(H, { surface: 'soft' }); L.area(-7, 7, -6, 6); L.amb = 'hall';
    hall(L, -7, 7, -6, 6, H, { wall: 'marble', tint: 0xc8c0c0, floor: 'carpet', ftint: 0x6a4a5a, rtint: 0xa09898, glow: 0x604830 });
    L.mark('mid', 0, 1, N); L.mark('ford', 1.5, 1.6, [0, -3]); L.mark('trillian', -1.5, 1.5, [0, -3]); L.mark('host', 0, -3.2, S);
    L.put('shipdoor', 0, -5.85, { s: 1.3, tint: [1, 0.9, 0.8] });
    for (const s of [-1, 1]) {
      for (const z of [-3, 0.5, 4]) { L.put('glasstable', s * 6, z, E); for (let i = 0; i < 3; i++) L.put(i % 2 ? 'award' : 'trophy', s * 6, z - 0.6 + i * 0.6, { y: 0.8, ry: -s * E, s: 1.1 }); }
      for (const z of [-5, 5]) { L.put('plinth', s * 3.5, z); L.put('trophy', s * 3.5, z, { y: 1.04, s: 1.6, ry: z }); }
      L.put('lounge', s * 4, -1.2, { ry: -s * E, tint: [0.8, 0.7, 1] }); L.light(s * 4, 4, 0, 0xffe0c0, 14, 12);
    }
    L.put('earthmodel', 0, 4.8, { s: 0.8 }); L.light(0, 4, -2, 0xfff0e0, 14, 12);
    L.extra('sign', { text: 'MAGRATHEA\nPLANETARY DESIGN', x: 0, y: 4.0, z: -5.5, w: 3, h: 0.8, color: '#f0d090', bg: '#2a2030', k2: 1.2 });
    L.wear(-7, 7, -6, 6, H, { floor: ['scuff'], wall: ['glyph'], a: 0.3, nf: 3, nw: 4 });
  },

  banquet(L, look) {
    const H = 8, after = look === 'after'; L.inside(H, { cam: 3.6, speed: 0.9, surface: 'stone' }); L.area(-11, 11, -12, 12); L.amb = 'hall';
    hall(L, -11, 11, -12, 12, H, { wall: 'marble', tint: 0xb8b0b0, floor: 'marble', ftint: 0x7a7078, rtint: 0x908890, glow: 0x305060, gap: 4.5 });
    const T = -6.5, top = 0.81;
    L.put('banquet', 0, T);
    sit(L, 's1', 'highchair', -1.5, T - 1.25, S, 0.49, [-1.5, T - 2.2]); sit(L, 's2', 'highchair', 0, T - 1.25, S, 0.49); sit(L, 's3', 'highchair', 1.5, T - 1.25, S, 0.49);
    for (const x of [-2.2, 2.2]) pouf(L, null, x, T + 1.3, N, 0x5a2a40);
    L.cam('game:offer', [3.2, 2.5, T + 5.2], [0, 1.1, T - 0.3], 50, [[1.5, 3.2, T + 7], [0, 1, T], 75]);
    // the mice hold court on their transports above the table
    L.mark('m1', -0.35, T + 0.1, S, { y: top + 0.25, ride: true }); L.mark('m2', 0.4, T + 0.15, S - 0.2, { y: top + 0.25, ride: true });
    L.mark('table', 0.2, T + 1.9, N); L.mark('side', -3.4, T + 0.6, [0, T]);
    L.put('shipdoor', 0, 11.85, { ry: N, s: 1.4 }); L.mark('door', 0, 10, N); L.mark('door2', 1.4, 10.4, N);
    L.arena = { x: 0, z: 2.5 };
    L.box('carpet', 0, 0, T, 8, 0.015, 5, { tint: 0x5a2a40 });
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
      const z = -9 + i * 6; L.put('pillar', s * 9, z, { s: 0.8 });
      if (i < 3) { L.put('glasstable', s * 10, z + 3, E); L.put('trophy', s * 10, z + 2.6, { y: 0.8, s: 1.3 }); L.put('award', s * 10, z + 3.4, { y: 0.8, ry: -s * E, s: 1.3 }); }
    }
    L.put('mural', 0, -11.8, { s: 1.6 });
    for (const s of [-1, 1]) { L.put('planter', s * 6, -10.5, { s: 1.6 }); L.put('fountain', s * 7.5, 9.5, { s: 0.8 }); }
    L.light(0, 4, T, 0xffd8b0, 26, 16); L.light(0, 5, 3, 0xc8d0ff, 20, 18); L.light(-7, 4, -2, 0xffc0a0, 10, 12); L.light(7, 4, -2, 0xa0c0ff, 10, 12);
    L.ring('gold', 0, 5, T, 1.8, 0.06, { tint: 0xe8b848 }); L.ring('glow', 0, 4.95, T, 1.7, 0.04, { tint: 0x806040 }); for (let i = 0; i < 3; i++) L.strut('steel', [Math.sin(i * 2.1) * 1.8, 5, T + Math.cos(i * 2.1) * 1.8], [0, H, T], 0.03);
    L.focus = { x: 0, y: 1.2, z: T };
    L.wear(-11, 11, -12, 12, H, { floor: after ? ['stain', 'crack', 'scuff'] : ['scuff'], wall: after ? ['crack', 'glyph'] : ['glyph'], a: after ? 0.7 : 0.35 });
    if (after) {
      L.small = true;
      L.mark('f1', -0.3, 1, 1.2); L.mark('f2', 0.3, 0.9, -1.2);
      L.person('magrathean', -1.6, -0.6, 0.6, { pose: 'lie', keep: true }); L.person('magrathean', 1.8, -0.2, -2.2, { pose: 'lie', keep: true, tint: 0xc0c8d8 }); L.person('magrathean', 0.4, -2.4, 1.6, { pose: 'lie', keep: true, tint: 0xd8c8c0 });
      L.put('trophy', -0.9, 0.3, { rx: PI / 2, y: 0.12, ry: 1, s: 1.3 }); L.put('award', 1.1, 1.6, { rx: -PI / 2, y: 0.1, ry: 2, s: 1.3 }); L.put('trophy', 0.9, -0.9, { rz: PI / 2, y: 0.12, s: 1.2 });
      L.mess('feast', [-4, 4, -4, 4], 40, { spread: 1 }); L.light(0.5, 1.5, 2, 0xffe0d0, 4, 6);
      L.extra('beacon', { x: 0, y: 6, z: -11, color: 0xff2010, r: 2 });
      L.focus = { x: 0, y: 0.2, z: -2 };
    }
  },

  compbay(L, look) {
    const H = 7, after = look === 'after'; L.inside(H, { cam: 3.6, speed: 1, reach: 2.2, surface: 'metal' }); L.area(-12, 12, -16, 16); L.amb = 'hum';
    L.shell(-12, 12, -16, 16, H, { wall: 'hull2', tint: 0x808890, tile: 4, floor: 'plate', ftint: 0x707880, ftile: 3, ceil: 'concrete', ctint: 0x505860 });
    L.frame(-12, 12, -16, 16, H, { mat: 'paint', tint: 0x4a525c, gap: 4, t: 0.5, d: 0.3, rails: [[0, 0.3, 'paint', 0x30363e], [3.5, 0.06, 'glow', after ? 0x803010 : 0x205080]], greeble: 1, gtints: [0x4a525c, 0x5a626c, 0x3a4048], gy: 4.8, gh: 3, gs: 1.6 });
    for (const s of [-1, 1]) for (let z = -12; z <= 12; z += 4) L.put(after && (z / 4) % 2 ? 'wreckbank' : 'compbank', s * 11, z, -s * E);
    // the bank they shelter behind
    const B = 5.5;
    for (const x of [-3.2, 0, 3.2]) L.put(after ? 'wreckbank' : 'compbank', x, B, { ry: N, y: after ? 0 : -0.9 });
    L.mark('start', 0, 13.5, N); L.mark('s2', 1.5, 14.5, N); L.mark('s3', -1.5, 14.3, N); L.mark('s4', 0.5, 15.2, N);
    L.mark('cover', -0.6, B + 1.6, N); L.mark('k2', 0.9, B + 1.7, N); L.mark('k3', -2.1, B + 1.8, N); L.mark('k4', 2.4, B + 1.9, N);
    L.mark('c1', -3, -11, S); L.mark('c2', 3, -12, S); L.mark('c1n', -2.2, -9.8, [-3, -11]); L.mark('c2n', 2.2, -10.8, [3, -12]);
    L.put('blastdoor', 0, -15.8, { s: 1.3 }); L.mark('exit', 0, -13.5, N); L.put('blastdoor', 0, 15.8, { ry: N, s: 1.3 });
    L.arena = { x: 0, z: -3 }; L.core = { x: 0, z: -12 }; L.light(0, 4, 9, 0xa0c0ff, 14, 12);
    for (const [x, z] of [[-8, 10], [8, 10], [-8.5, -13], [8.5, -13]]) L.put('mainframe', x, z, { ry: x > 0 ? W : E, s: 0.8 });
    for (let z = -12; z <= 12; z += 6) strip(L, 0, z, H, 16, after ? 0xffa070 : 0x90b8ff, { w: 6, range: 16, tint: after ? 0x603018 : 0x405878 });
    L.extra('beacon', { x: -10, y: 5.5, z: 0, color: 0xff2010, r: 1.2 }); L.extra('beacon', { x: 10, y: 5.5, z: -6, color: 0xff2010, r: 1.2, rate: 4 });
    L.cam('game:parley', [2.8, 2.8, 12], [0.2, 0.7, 6], 55, [[1, 4, 14.5], [0, 0.6, 5], 75]);
    L.wear(-12, 12, -16, 16, H, { floor: after ? ['scorch', 'scorch', 'crack', 'stain'] : ['scuff', 'stain', 'arrow'], wall: after ? ['scorch', 'vent', 'crack'] : ['vent', 'stencil', 'warn'], s: after ? 1.8 : 1.3, nf: after ? 40 : 16 });
    L.mess(after ? 'wreck' : 'works', [-10, 10, -15, 15], after ? 120 : 30, { edge: after ? 0 : 1.5, s: 1.3, spread: 1.2 });
    if (after) { for (const x of [-3, 0.5, 3]) { L.emit('smoke', x, 1.5, B, 0.5, 0x2a2624); L.emit('embers', x, 1, B - 0.6, 0.8); } L.light(0, 1.5, B - 1.5, 0xff6020, 14, 10, true); L.extra('sparks', { x: 2, y: 1.8, z: B }); L.extra('sparks', { x: -10.4, y: 1.5, z: -4 }); }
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
