// Outdoors: the dairy bar, the campus, the pool, Pan-Tel, Waterton and the road.
import { N, S, E, W } from './kit.js';
import { FILM } from './sets1.js';
import { Geo } from './geo.js';
import { instance } from './models.js';
import { roofline } from './dress.js';

export const dayLook = (o = {}) => ({ env: 'day', envI: 0.8, bg: '#90b0d0', fog: ['#a8c0d8', 0.004], sun: ['#fff0dc', 3, [0.5, 0.9, 0.3]], bake: 1, rim: ['#ffffff', 0.2], fill: ['#c0d0ff', 0.12], ambI: 0.7, shadowR: 20, age: [0.6, 0.8, 1, 0.3], bounce: ['#6a5a40', 0.25], vol: [0.01, 40, 0.004, 0.5], edgeRim: 0.3, ...o, grade: { ...FILM, exposure: 0.9, bloom: 0.04, sat: 1.05, vig: 0.35, ...o.grade } });
export const nightLook = (o = {}) => ({ env: 'night', envI: 0.25, bg: '#080a12', fog: ['#0c101c', 0.012], sun: ['#8098d8', 0.5, [-0.4, 0.8, -0.3]], bake: 2.6, rim: ['#8098ff', 0.5], fill: ['#8090c0', 0.16], amb: '#6070a0', ambI: 0.4, shadowR: 20, age: [0.6, 0.8, 1, 0.3], bounce: ['#304060', 0.08], vol: [0.01, 60, 0, 0.3], ...o, grade: { ...FILM, bloom: 0.08, contrast: 1.08, gain: [0.96, 1, 1.08], lift: [0, 0.004, 0.012], ...o.grade } });
const AUTUMN = { sky: { top: '#4a78b8', hor: '#e0c8a8', bot: '#5a4a30', sun: '#ffd8a0', dir: [-0.6, 0.35, -0.7], k: 1.1, p: [0.35, 0.3, 0, 0] }, look: { sun: ['#ffd8a8', 3, [-0.6, 0.45, -0.5]], fog: ['#d0b898', 0.006], rim: ['#ffc890', 0.4], bounce: ['#8a6030', 0.3], vol: [0.01, 40, 0.007, 0.5], grade: { gain: [1.08, 1.0, 0.9], sat: 1.1 } } };
const DAY = { top: '#3a70c0', hor: '#b8d0e8', bot: '#4a5a40', sun: '#fff0d8', dir: [0.5, 0.7, 0.3], k: 1.1, p: [0.4, 0.3, 0, 0] };
const DUSK = { top: '#2a3a68', hor: '#e89060', bot: '#2a2420', sun: '#ff9050', dir: [-0.7, 0.08, -0.7], k: 1, p: [0.45, 0.3, 0, 0.2] };
const NIGHT = { top: '#04060e', hor: '#141c30', bot: '#050608', sun: '#8090c0', sunK: 0.3, dir: [-0.4, 0.5, -0.6], p: [0.3, 0.3, 0, 1] };
const duskLook = (o = {}) => dayLook({ env: 'dusk', envI: 0.6, bg: '#6a5060', fog: ['#a07068', 0.006], sun: ['#ff9a60', 2.2, [-0.7, 0.25, -0.7]], bake: 2, rim: ['#ff9a60', 0.5], bounce: ['#604040', 0.15], vol: [0.012, 50, 0.008, 0.5], ...o, grade: { exposure: 1, bloom: 0.06, ...o.grade } });

const hills = (x, z, a = 1) => (Math.sin(x * 0.021 + 1) * 9 + Math.cos(z * 0.017 + x * 0.01) * 11 + Math.sin(x * 0.06 + z * 0.05) * 2) * a;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
function land(k, mat, c, fn, R = 400, n = 64) { k.g.set(mat, c).grid(-R, -R, R, R, k.d ? n : n >> 1, k.d ? n : n >> 1, fn, (x, y, z) => 0.85 + 0.15 * Math.sin(x * 0.11 + z * 0.07)); }
function woods(k, n, r0, r1, fn, kinds = ['tree', 'tree2'], o = {}) {
  n = Math.round(n * (k.d ? 1 : 0.4));
  for (let i = 0; i < n; i++) { const a = k.r() * 6.283, d = k.r.range(r0, r1), x = (o.x || 0) + Math.cos(a) * d, z = (o.z || 0) + Math.sin(a) * d; if (o.skip?.(x, z)) continue; k.tree(x, z, k.r.range(o.h0 || 9, o.h1 || 16), fn(x, z) - 0.3, o.tint || '#ffffff', k.r.pick(kinds)); }
}

// Kerbs, wheel stops, cracks and oil on a car park.
function lot(k, x0, z0, x1, z1, y, n = 8) {
  const r = k.r; if (!k.d) return;
  for (let i = 0; i < n * (k.q.dress ?? 1); i++) { const kind = r.pick(['crack', 'oil', 'crack', 'grime']); k.mark(kind, r.range(x0, x1), y, r.range(z0, z1), r.range(1.5, 3), undefined, null, { spin: r() * 6, a: kind === 'grime' ? 0.4 : 0.6, r: kind === 'oil' ? 0.3 : 0.9 }); }
}
function kerb(k, x0, z0, x1, z1, y = 0) {
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2)); k.g.push(x0, y, z0, Math.atan2(x1 - x0, z1 - z0)); k.g.set('concrete', '#a09c94');
  for (let i = 0; i < n; i++) k.g.box(-0.1, -0.05, i * len / n + 0.01, 0.1, 0.14, (i + 1) * len / n - 0.01, 'y');
  k.g.pop();
}
function bays(k, x0, x1, z, d = 5, y = 0.04) { for (let x = x0; x <= x1; x += 3) { k.g.plain('#c8c4b8', 0.8).floor(x - 0.06, z, x + 0.06, z + d, y + 0.008, { seg: 1e9 }); if (x + 3 <= x1 && k.d) k.g.set('concrete', '#b0a890').box(x + 0.7, y, z + 0.4, x + 2.3, y + 0.12, z + 0.6, 'y'); } }
// Weathering down the face of a building at depth z.
function weatherWall(k, x0, x1, y0, y1, z, n = 8, ry = S) {
  if (!k.d) return; const r = k.r;
  for (let i = 0; i < n; i++) { const x = r.range(x0 + 1, x1 - 1), s = r.range(1.5, 3); k.mark('drips', x, y1 - s * 0.7, z, s, s * 1.4, ry, { a: 0.55 }); k.mark(r() < 0.5 ? 'grime' : 'moss', r.range(x0 + 1, x1 - 1), y0 + 0.5, z, s * 1.3, 1.4, ry, { a: 0.6 }); }
}

export const SETS2 = {
  diner(k) {
    const { g, r } = k; k.amb = 'outside';
    k.look = dayLook(AUTUMN.look); k.sky('atmos', AUTUMN.sky);
    const fn = (x, z) => -sm(-13, -40, z) * 9 + hills(x, z, 0.8) * sm(30, 120, Math.hypot(x, z)) + sm(-90, -200, z) * 22;
    k.ground = fn;
    land(k, 'dry', '#a89858', fn, 300, 90);
    g.set('asphalt', '#5a5856').floor(-14, -8, 16, 14, 0.02, { seg: 6 });
    g.set('leaves', '#ffffff').grid(-30, -40, 30, -8, 30, 24, (x, z) => fn(x, z) + 0.03);
    // the stand
    g.set('stucco', '#e8dcc0').box(-6, 0, -1, -1.8, 3, 6, 'y'); g.plain('#b8302a', 0.4).box(-6.4, 3, -1.6, -0.8, 3.4, 6.6, '');
    g.set('brick').box(-6.04, 0, -1.04, -1.76, 0.9, 6.04, 'yY'); g.set('concrete', '#c8c0b0').box(-6.08, 0.9, -1.08, -1.72, 0.96, 6.08, '');
    g.chrome().box(-6.42, 3.16, -1.62, -0.78, 3.22, 6.62, 'yY');
    g.plain('#e8e0d0', 0.4).box(-1.8, 2.2, 0.5, -1.72, 2.28, 4.5, 'x').box(-1.8, 1.08, 0.5, -1.72, 2.2, 0.6, 'x').box(-1.8, 1.08, 4.4, -1.72, 2.2, 4.5, 'x').box(-1.8, 1.08, 2.47, -1.74, 2.2, 2.53, 'x');
    k.door(-3.9, -1, N, { c: '#8a3a2a', mat: 'plain', w: 0.9 }); k.m('ac', -5, 3.4, 0.5, 0, 1.2); k.m('pbox', -5.2, 1.2, -1, N); k.m('mcrate', -6.6, 0, 3, 0.2); k.m('tank', -6.4, 0, 1.5);
    k.mark('drips', -1.8, 2.4, 5.3, 1.2, 1.2, E, { a: 0.5 }); k.mark('drips', -2.6, 2.4, -1, 1.2, 1.2, N, { a: 0.5 }); k.mark('crack', -1.8, 1.8, -0.3, 0.8, 0.8, E, { a: 0.6 });
    lot(k, -12, -7, 15, 13, 0.02, 12); k.mark('oil', 11, 0.02, 4, 2.5); k.mark('oil', 12, 0.02, -4, 2.5);
    kerb(k, -14, -8, 16, -8); kerb(k, 16, -8, 16, 14);
    for (let i = 0; i < 10; i++) k.mark('leaves', r.range(-12, 15), 0.025, r.range(-7.5, -5), r.range(1.5, 3), undefined, null, { spin: r() * 6 });
    if (k.d) for (let i = 0; i < 12; i++) { g.set('fabric', i % 2 ? '#f0e8d8' : '#c03a2a'); const z = -1.5 + i * 0.667; g.quad([-0.2, 2.52, z + 0.667], [0, 0, -0.667], [0, 0.18, 0]); g.quad([-0.2, 2.52, z], [0, 0, 0.667], [0, 0.18, 0]); }
    g.plain('#e8e0d0', 0.4).box(-1.8, 1.0, 0.5, -1.4, 1.08, 4.5, '');
    g.set('win', '#ffd8a0', { e: 1.2, r: 1, w: 3 }).panel(-1.78, 1.65, 2.5, 3.8, 1.1, E, [0, 0, 2, 1]);
    k.sign(k.atlas.menu(), -1.77, 2.6, 3.2, 1.4, 0.7, E, 0.3);
    for (let i = 0; i < 12; i++) { g.set('fabric', i % 2 ? '#f0e8d8' : '#c03a2a'); const z = -1.5 + i * 0.667; g.quad([-0.2, 2.7, z + 0.667], [0, 0, -0.667], [-0.6, 0.35, 0]); g.quad([-0.2, 2.7, z], [0, 0, 0.667], [-0.6, 0.35, 0]); }
    g.plain('#2a1a18', 0.5).box(-4.2, 3.4, -0.5, -3.9, 5.2, 5.5, ''); k.glowSign(k.atlas.neon("Kim's Dairy Freeze", '#ff5a40'), -3.88, 4.3, 2.5, 5.8, 1.5, E, 2.5);
    g.plain('#d8a860', 0.8).cyl(-4, 5.2, 2.5, 0.05, 1.4, 12, 0.5); g.plain('#f8f0e0', 0.6).sphere(-4, 6.8, 2.5, 0.6, 14).sphere(-4, 7.3, 2.5, 0.42, 12).sphere(-4, 7.7, 2.5, 0.25, 10);
    for (const [x, z] of [[1.6, 1.5], [5.5, 3.5], [6, -1.5]]) { k.m('dinette', x, 0, z); if (x > 3) k.m('parasol', x, 0, z, r() * 3); }
    k.chair('table', 'dchair'); k.chair('table2', 'dchair'); k.m('shake', 1.5, 0.755, 1.4); k.m('shake', 1.75, 0.755, 1.65);
    g.plain('#c03a2a', 0.5).cbox(1.6, 0.755, 1.75, 0.16, 0.05, 0.1); g.plain('#e8c050', 0.7).cbox(1.6, 0.8, 1.75, 0.12, 0.04, 0.07);
    for (const [x, z] of [[5.5, 3.5], [6, -1.5]]) { k.m('dchair', x - 0.85, 0, z, E); k.m('dchair', x + 0.85, 0, z, W); }
    k.extra('civ1', 6.85, -1.5, W, 'table'); k.extra('civ0', 4.65, 3.5, E, 'table');
    k.m('bug', 11, 0, 4, 2.8); k.m('sedan3', 12, 0, -4, 1.8); k.m('bin', -1.2, 0, -2);
    for (const [x, z] of [[-12, -14], [13, -16], [-16, -24], [18, -28], [-8, -34], [10, -38]]) k.tree(x, z, r.range(10, 14), fn(x, z) - 0.3, '#ffffff', r.pick(['falltree', 'falltree2']));
    woods(k, 160, 30, 200, fn, ['falltree', 'falltree2', 'falltree', 'tree', 'fir'], { h0: 10, h1: 20 });
    k.grass(-25, -40, 25, -10, 300, 0.6, '#d8c080');
    k.weather('leaves', 120, '#e08030', 24);
    k.vista = { pos: [7, 2.0, 9], at: [-1, 1.8, 1] };
  },

  campus(k) {
    const { g, r, v } = k, winter = v === 'winter'; k.amb = winter ? 'wind' : 'outside';
    if (winter) { k.look = duskLook({ env: 'overcast', envI: 0.5, bg: '#4a5468', fog: ['#5a6478', 0.014], sun: ['#a0b0d8', 0.8, [0.5, 0.5, 0.3]], bake: 2.4, rim: ['#a0b8ff', 0.4], fill: ['#a0b0d0', 0.18], grade: { sat: 0.7, gain: [0.95, 1, 1.08] } }); k.sky('atmos', { top: '#39445a', hor: '#5a6478', bot: '#3a4050', p: [0.8, 0.12, 0, 0], soft: 1 }); }
    else { k.look = dayLook(AUTUMN.look); k.sky('atmos', AUTUMN.sky); }
    const fn = (x, z) => sm(8, 22, Math.abs(x)) * (1.5 + Math.sin(z * 0.15) * 1.2) * (1 - sm(-22, -30, z)) + hills(x, z, 0.5) * sm(60, 160, Math.hypot(x, z));
    k.ground = fn;
    land(k, winter ? 'snow' : 'grass', winter ? '#d8dce4' : '#6a7a40', fn, 300, 90);
    g.set('paving', winter ? '#8a8c90' : '#c8c0b0').floor(-1.8, -27, 1.8, 60, 0.03, { seg: 6 }).floor(-60, -9, 60, -6.5, 0.035, { seg: 6 });
    if (!winter) {
      for (let i = 0; i < 14; i++) { const x = r.range(-14, 14), z = r.range(-24, 12), s = r.range(1.5, 3); if (Math.abs(x) < 3 || Math.abs(x) > 7) { r(); continue; } g.set('leaves', '#ffffff').disc(x, 0.015, z, s * 0.6, 12); for (let j = 0; j < 5; j++) { const a = j * 1.26; k.mark('leaves', x + Math.cos(a) * s * 0.6, 0.02, z + Math.sin(a) * s * 0.6, 2, 2, null, { spin: a }); } }
      for (let i = 0; i < 16; i++) k.mark('leaves', r.range(-1.6, 1.6), 0.04, r.range(-25, 14), r.range(1.2, 2.4), undefined, null, { spin: r() * 6 });
    }
    for (const s of [-1, 1]) { kerb(k, s * 1.9, -9, s * 1.9, -25.5, 0.0); kerb(k, s * 1.9, 20, s * 1.9, -6.5, 0.0); }
    lot(k, -1.2, -24, 1.2, 14, 0.04, 5);
    k.m('bin', 2.6, 0, -10.5); k.m('bin', -2.6, 0, 4.5);
    // the mathematics building: heavy concrete, ribbon windows
    const Z = -30;
    g.set('facade', '#a8a49c').box(-30, 0, Z - 30, 30, 20, Z, 'y', { seg: 10 });
    g.set('ribbed', '#9a968e').box(-31, 4, Z - 31, 31, 5.2, Z + 1, '').box(-31, 19, Z - 31, 31, 21, Z + 1, '');
    roofline(k, -30, Z - 30, 30, Z, 21, { n: 7 }); weatherWall(k, -30, 30, 0, 4, Z, 10);
    for (let f = 0; f < 4; f++) g.set('concrete', '#8a8884').box(-28, 5.75 + f * 3.3, Z, 28, 5.9 + f * 3.3, Z + 0.35, 'z');
    for (let f = 0; f < 4; f++) { g.set('win', '#ffd8a0', { e: winter ? 1.8 : 0.5, r: winter ? 0.6 : 0.2, w: f }).panel(0, 6.8 + f * 3.3, Z + 0.05, 56, 1.8, S, [0, f, 24, f + 1]); g.set('concrete', '#8a8884'); for (let x = -28; x <= 28; x += 4) g.box(x - 0.2, 5.2, Z, x + 0.2, 19, Z + 0.6, 'zy'); }
    for (let i = 0; i < 4; i++) g.set('concrete', '#9a9894').box(-8 + i * 0.3, 0, Z, 8 - i * 0.3, 0.15 * (i + 1), Z + 4 - i * 0.6, 'y');
    g.set('win', '#ffe0b0', { e: winter ? 2.2 : 0.8, r: 1, w: 9 }).panel(0, 2.2, Z + 0.06, 10, 3.2, S, [0, 0, 5, 1]);
    g.plain('#2a2a2c', 0.4, 0.6); for (let x = -5; x <= 5; x += 2) g.box(x - 0.06, 0.6, Z, x + 0.06, 3.8, Z + 0.15, 'z');
    k.plate('MATHEMATICS & COMPUTER', 0, 4.6, Z + 1.03, 0.8, S, { bg: '#3a3836', fg: '#e8e0d0', w: 768, edge: false, e: winter ? 0.8 : 0.1 });
    k.block(-70, -10, 30, 50, 14, { c: '#9a6a58', mat: 'brick', on: winter ? 0.5 : 0.1 }); k.block(70, -20, 30, 40, 24, { on: winter ? 0.5 : 0.1 }); k.block(50, 60, 40, 25, 12, { c: '#b0a080', mat: 'ybrick', on: winter ? 0.5 : 0.1 });
    k.m('bench', 5, 0, -8.1, S, 1.3); k.m('bench', -5, 0, 2, E, 1.3); k.m('bench', -5, 0, -16, E, 1.3);
    for (const [x, z] of [[-6, -4], [7, 2], [8, -14], [-8, -18], [-11, 8], [11, 9], [-12, -12], [13, -22]]) winter ? k.bare(x, z, r.range(8, 11), fn(x, z)) : k.tree(x, z, r.range(10, 14), fn(x, z) - 0.3, '#ffffff', r.pick(['falltree', 'falltree2']));
    woods(k, winter ? 70 : 140, 26, 160, fn, winter ? ['fir'] : ['falltree', 'falltree2', 'tree'], { skip: (x, z) => Math.abs(x) < 36 && z < -24 && z > -66 });
    for (let z = 8; z > -26; z -= 11) for (const s of [-1, 1]) { k.m('slamp', s * 2.6, 0, z, 0); if (winter) { k.lamp(s * 2.6, 3.5, z, '#ffc888', 5, 12, { f: 0.15 }); k.halo(s * 2.6, 3.6, z, '#ffc888', 2.5, 0.6); } }
    if (winter) { k.weather('snow', 2500, '#d8e0f0', 30); k.lamp(0, 3, -26, '#ffd8a0', 5, 14, { f: 0.1 }); }
    else { k.weather('leaves', 120, '#e08030', 26); k.extra('civ0', -5, 2, E, 'sit'); k.extra('civ1', -3, -14, 0.6, 'idle'); k.extra('rich', -2.2, -13.2, -2.4, 'idle'); k.grass(-20, -24, 20, 14, 200, 0.4, '#c0b070'); }
    k.vista = { pos: [6, 2.2, 14], at: [-1, 5, -28] };
  },

  pool(k) {
    const { g, r } = k; k.amb = 'outside';
    k.look = dayLook({ sun: ['#fff0d8', 3.2, [0.5, 0.9, 0.4]], refl: -0.15, reflK: 0.8, fog: ['#c0d0e0', 0.003] }); k.sky('atmos', { ...DAY, dir: [0.5, 0.8, 0.4] });
    g.set('paving', '#e8dcc8'); g.floor(-12, 0, 12, 10); g.floor(-12, -10, 12, -5); g.floor(-12, -5, -5, 0); g.floor(5, -5, 12, 0);
    g.set('grass', '#5a8a40').floor(-300, -300, 300, 300, -0.4, { seg: 1e9 });
    g.set('tiles', '#60b0d0').room(-5, -1.6, -5, 5, 0, 0, 'Y');
    k.lift(-5, -5, 5, 0, -1.35); k.water(-5, -5, 5, 0, -0.15, '#1a8ab0', { wave: 0.18, scale: 2, e: 0.1 });
    for (const [x, z] of [[-12, -10], [12, -10]]) kerb(k, x, z, x, 10); kerb(k, -12, -10, 12, -10); kerb(k, -12, 10, 12, 10);
    g.plain('#e04a3a', 0.3).sphere(2.5, -0.05, -3, 0.2, 12); g.set('fabric', '#d8a040').box(6.6, 0.39, -2.25, 7.3, 0.41, -1.75, 'y');
    for (let i = 0; i < 6; i++) k.mark('stain', r.range(-5, 5), 0.004, r.range(0.8, 2), 1.2, 1.2, null, { a: 0.3, tint: '#404850', r: 0.2, spin: r() * 6 });
    g.set('concrete', '#e0d8c8').box(-5.3, 0, 0, 5.3, 0.05, 0.3, 'y').box(-5.3, 0, -5.3, 5.3, 0.05, -5, 'y').box(-5.3, 0, -5, -5, 0.05, 0, 'y').box(5, 0, -5, 5.3, 0.05, 0, 'y');
    g.chrome().tube([[4, 0, 0.3], [4, 0.8, 0.3], [4, 0.9, -0.1], [4, -0.5, -0.2]], 0.025).tube([[4.5, 0, 0.3], [4.5, 0.8, 0.3], [4.5, 0.9, -0.1], [4.5, -0.5, -0.2]], 0.025);
    const [lx, lz, lr] = k.L.marks.lounger; k.m('lounger', lx + Math.sin(lr) * 0.2, 0, lz + Math.cos(lr) * 0.2, lr);
    k.m('lounger', -3.5, 0, 2.6, N); k.m('lounger', 6.8, 0, -2, W); k.m('lounger', 6.8, 0, -3.6, W);
    k.m('parasol', -2.4, 0, 3.6, 0.3); k.m('dinette', -6.5, 0, 4); k.m('plastic', -7.4, 0, 4, E); k.m('plastic', -6.5, 0, 4.9, N);
    // two-storey garden apartments
    const wing = (x, z, w, ry) => { g.push(x, 0, z, ry); g.set('stucco', '#e8d8c0').box(-w / 2, 0, -8, w / 2, 6.4, 0, 'y'); g.set('wood', '#c8a080').box(-w / 2 - 0.5, 6.4, -8.5, w / 2 + 0.5, 6.8, 2.2, '');
      g.set('concrete', '#c8c0b0').box(-w / 2, 3.1, 0, w / 2, 3.3, 1.8, ''); k.rail(-w / 2, 1.8, w / 2, 1.8, 3.3, 1, '#3a3028', 1);
      for (let i = -w / 2 + 2; i < w / 2 - 1; i += 4) for (const y of [0, 3.3]) { g.plain('#3a7a8a', 0.5).box(i - 0.5, y, 0, i + 0.5, y + 2.1, 0.05, 'zy'); g.set('win', '#ffd8a0', { e: 0.4, r: 0.3, w: i + y }).panel(i + 1.8, y + 1.5, 0.04, 1.6, 1.2, 0, [i, y, i + 1, y + 1]); g.plain('#3a3028').cbox(i - 1.5, 0, 1.7, 0.12, 3.1, 0.12); }
      if (k.d) { for (let i = -w / 2 + 2; i < w / 2 - 1; i += 4) for (const y of [0, 3.3]) { g.plain('#e8e0d0', 0.5).box(i + 0.9, y + 0.82, 0, i + 2.7, y + 0.9, 0.14, 'z').box(i + 0.92, y + 2.1, 0, i + 2.68, y + 2.18, 0.1, 'z').box(i + 1.78, y + 0.9, 0, i + 1.82, y + 2.1, 0.07, 'z'); if (r() < 0.3) k.m('ac', i + 1.8, y + 0.35, 0.25, 0, 0.7); if (y && r() < 0.5) k.m('plant2', i + 0.9, y, 1.3, r() * 6, 1.6); k.mark('drips', i + 1.8, y + 0.45, 0, 1.4, 0.7, 0, { a: 0.35 }); }
        g.set('wood', '#a08060'); for (let i = -w / 2; i <= w / 2; i += 1) g.box(i - 0.04, 6.25, 0, i + 0.04, 6.4, 2.1, 'zY'); }
      g.pop(); };
    wing(0, -12, 30, S); wing(-14, 0, 20, E); wing(14, 0, 20, W);
    for (const [x, z] of [[-10, -8], [10, -8], [-10, 8], [10, 7], [20, -25], [-22, -28], [5, -30], [-30, 10], [30, 15]]) k.m('palm', x, 0, z, r() * 6, r.range(0.9, 1.4));
    for (let x = -10; x <= 10; x += 2.5) k.m('shrub', x, 0, -9.6, r() * 6, 0.8);
    k.vista = { pos: [6, 2.4, 6.5], at: [-1, 0.8, -1] };
  },

  pantel(k) {
    const { g, r, v } = k, dusk = v === 'dusk', siege = v === 'siege'; k.amb = siege ? 'siege' : 'outside'; k.open = true;
    if (dusk) { k.look = duskLook({ shadowR: 50 }); k.sky('atmos', DUSK); } else if (siege) { k.look = dayLook({ env: 'overcast', envI: 0.6, bg: '#8a8078', fog: ['#8a7e74', 0.005], sun: ['#ffc898', 2.2, [0.6, 0.35, 0.5]], shadowR: 50, rim: ['#ffb080', 0.35], grade: { sat: 0.8, contrast: 1.12, gain: [1.06, 1, 0.94], vig: 0.5, bloom: 0.06 } }); k.sky('atmos', { top: '#4a5058', hor: '#a89888', bot: '#3a3a30', sun: '#ffc090', dir: [0.6, 0.3, 0.5], p: [0.75, 0.3, 0, 0] }); }
    else { k.look = dayLook({ shadowR: 50, fog: ['#b8c8d8', 0.0025] }); k.sky('atmos', DAY); }
    const fn = (x, z) => hills(x, z, 2.2) * sm(90, 260, Math.hypot(x, z)) + sm(150, 400, Math.hypot(x, z)) * 30;
    land(k, 'grass', siege ? '#5a6a3a' : '#4e7a3a', fn, 500, 80);
    g.set('asphalt', '#55555a').floor(-4, 14, 4, 300, 0.04, { seg: 20 }).floor(-24, 12, 24, 26, 0.04, { seg: 10 });
    // four storeys of blank modernism
    g.set('facade', '#c8c4bc').box(-22, 0, -12, 22, 16, 12, 'y', { seg: 8 });
    roofline(k, -22, -12, 22, 12, 16, { c: '#c0bcb4', n: 6 }); weatherWall(k, -22, 22, 0, 16, 12, 12);
    g.set('concrete', '#d0ccc4'); for (let f = 0; f < 4; f++) { const y = 2.4 + f * 3.8; g.box(-21, y - 1.0, 12, 21, y - 0.85, 12.3, 'z'); for (const s of [-1, 1]) g.box(s > 0 ? 22 : -22.3, y - 1.0, -11, s > 0 ? 22.3 : -22, y - 0.85, 11, s > 0 ? 'x' : 'X'); }
    for (let z = -11; z <= 11; z += 2.44) for (const s of [-1, 1]) g.box(s > 0 ? 22 : -22.5, 0, z - 0.12, s > 0 ? 22.5 : -22, 16, z + 0.12, s > 0 ? 'xy' : 'Xy');
    bays(k, -22.5, -7.5, 17.5); bays(k, 7.5, 22.5, 17.5); lot(k, -22, 14, 22, 25, 0.04, 10); kerb(k, -24, 26, -4, 26); kerb(k, 4, 26, 24, 26);
    for (let f = 0; f < 4; f++) {
      const y = 2.4 + f * 3.8; g.set('win', '#ffe0b0', { e: dusk ? 1.6 : 0.5, r: dusk ? 0.25 : 0.1, w: f * 3 });
      g.panel(0, y, 12.05, 42, 1.7, S, [0, f, 18, f + 1]); g.panel(22.05, y, 0, 22, 1.7, E, [0, f, 9, f + 1]); g.panel(-22.05, y, 0, 22, 1.7, W, [0, f, 9, f + 1]);
    }
    g.set('concrete', '#d8d4cc'); for (let x = -21; x <= 21; x += 2.33) g.box(x - 0.12, 0, 12, x + 0.12, 16, 12.5, 'zy');
    g.box(-6, 3.6, 12, 6, 4.1, 17, ''); g.plain('#2a2a2c', 0.3, 0.8).cbox(-5.5, 0, 16.5, 0.3, 3.6, 0.3).cbox(5.5, 0, 16.5, 0.3, 3.6, 0.3);
    g.set('concrete', '#a8a8a4').box(8, 0, 34, 16, 2.6, 35, 'y'); k.plate('PAN-TEL LABORATORIES', 12, 1.5, 35.03, 1.3, S, { bg: '#d8d4cc', fg: '#2a3440', w: 640, edge: false });
    for (let i = 0; i < 3; i++) { g.chrome().cyl(-12 - i * 3, 0, 30, 0.08, 12, 8); g.set('fabric', ['#a02a2a', '#2a4a8a', '#d8d8d8'][i]).box(-12 - i * 3, 10.2, 30, -9.8 - i * 3, 11.6, 30.03, ''); }
    for (let x = -20; x <= 20; x += 3) if (Math.abs(x) > 7) k.m('shrub', x, 0, 13.2, r() * 6, 0.9);
    woods(k, 260, 110, 320, fn, ['tree', 'tree2', 'fir'], { h0: 14, h1: 26, skip: (x, z) => Math.abs(x) < 10 && z > 0 });
    if (siege) {
      for (let i = 0; i < 4; i++) k.m('horn', -12 + i * 8, 16, (i % 2) * 8 - 4, i * 1.7, 1.6, { tint: '#555' });
      // the burned-out corner: gutted bays, soot climbing the wall, a toppled mast and rubble below
      const fires = [];
      const chunk = (x, y, z, s, c = '#8a867e') => { g.push(x, y, z, r() * 6, [r.range(0.8, 1.6), r.range(0.4, 0.9), r.range(0.7, 1.3)], r.range(-0.6, 0.6), r.range(-0.6, 0.6)); g.set(r() < 0.5 ? 'rubble' : 'concrete', c).box(-s, -s, -s, s, s, s, ''); g.pop(); };
      for (const [f, n] of [[3, 5], [2, 3], [1, 1]]) for (let i = 0; i < n; i++) {
        const x = -21 + 2.33 * (i + 0.5), y = 2.4 + f * 3.8;
        g.plain('#0c0a09', 1).panel(x, y, 12.1, 2.1, 1.75, S);
        if (i < n - 1 && f > 1) { fires.push([x, y - 0.5, 12.5]); g.glow('#c03a10', 1.2, 1).panel(x, y - 0.75, 12.12, 1.8, 0.18, S); }
        for (let j = 0; j < 4; j++) chunk(x + r.range(-1, 1), y - 0.9, 12.4, r.range(0.12, 0.3), '#4a4642');
        k.mark('soot', x, y + 1.6, 12.14, 4.2, 5.5, S); k.mark('soot', x + 0.4, y + 0.6, 12.16, 3.6, 3.6, S, { spin: r() * 6 });
        if (k.d) { g.plain('#2a2420', 0.7, 0.6); for (let j = 0; j < 3; j++) { const a = [x + r.range(-1, 1), y - 1, 12.3]; g.tube([a, [a[0] + r.range(-0.3, 0.3), a[1] + 0.2, 12.9], [a[0] + r.range(-0.5, 0.5), a[1] - r.range(0.2, 0.9), 13.2]], 0.025, 4); } }
      }
      for (let i = 0; i < 3; i++) { const z = 12 - 2.44 * (i + 0.5) - 1; g.plain('#0c0a09', 1).panel(-22.1, 13.8, z, 2.2, 1.75, W); k.mark('soot', -22.14, 14, z, 4.5, 5, W); }
      k.mark('crack', -9, 12.5, 12.14, 5, 5, S); k.mark('crack', -13, 7, 12.14, 4, 4, S, { spin: 2 });
      for (let i = 0; i < (k.d ? 60 : 20); i++) { const a = r() * 3, d = r() * 7; chunk(-17 + Math.cos(a) * d * 1.2, 0.15 + Math.max(0, 1 - d / 4) * r(), 13 + Math.sin(a) * d * 0.8, r.range(0.15, 0.6), r() < 0.4 ? '#3a3632' : '#8a867e'); }
      k.mark('soot', -17, 0.05, 16, 14, 10);
      g.set('rubble', '#3a3632').floor(-22, 3, -10, 12, 16.03, { seg: 1e9 });
      for (let i = 0; i < 24; i++) chunk(r.range(-21.5, -10), 16.3, r.range(4, 12), r.range(0.3, 0.9), '#3e3a36');
      g.plain('#2c2a28', 0.6, 0.6);
      for (let i = 0; i < 3; i++) { const a = i * 2.1; g.tube([[-15 + Math.cos(a), 16, 7 + Math.sin(a)], [-15 + Math.cos(a) * 0.7, 19, 7 + Math.sin(a) * 0.7], [-12.5 + i * 0.3, 20.5 + i * 0.2, 8.5], [-9, 18.5 + i * 0.3, 10 + i * 0.4]], 0.07, 5); }
      for (let i = 0; i < 6; i++) g.rod([-15 + i, 17 + Math.min(i, 3) + (i > 3 ? -i + 3 : 0), 7 + i * 0.6], [-14.6 + i, 17.8 + Math.min(i, 3) + (i > 3 ? -i + 3 : 0), 7.6 + i * 0.6], 0.04, 4);
      k.halo(-17, 13.5, 13.5, '#ff6a20', 8, 0.25);
      const heli = k.obj('heli', 30, 0, 50, -0.6); const r1 = instance('rotor'), r2 = instance('rotor'); r1.position.set(0, 4.6, 5.2); r2.position.set(0, 5.6, -5.8); heli.add(r1, r2); k.own.push(r1.userData.mat, r2.userData.mat);
      for (const o of [r1, r2]) o.userData.mat.userData.u.uLoc.value.set(0.3, 0.3, 0.3);
      const h2 = k.obj('heli', -60, 40, 20, 1.2, 0.8), q1 = instance('rotor'), q2 = instance('rotor'); q1.position.set(0, 4.6, 5.2); q2.position.set(0, 5.6, -5.8); h2.add(q1, q2); k.own.push(q1.userData.mat, q2.userData.mat);
      k.tick((dt, t, fx) => { r1.rotation.y += dt * 9; r2.rotation.y -= dt * 9; q1.rotation.y += dt * 12; q2.rotation.y -= dt * 12; const a = t * 0.08; h2.position.set(Math.cos(a) * 70, 42 + Math.sin(t * 0.5) * 2, Math.sin(a) * 70); h2.rotation.y = -a;
        if (fx) fires.forEach(([x, y, z], i) => { const q = 0.8 + 0.2 * Math.sin(t * 11 + i * 2) * Math.sin(t * 7.3 + i); fx.glow(x, y + 0.3, z, 1.5 * q, '#ff5a18', 0.8, 2.2); fx.glow(x, y, z, 0.7 * q, '#ffb050', 0.8, 2.5); });
        if (fx && Math.random() < dt * 14) fx.emit({ x: -17 + Math.random() * 7, y: 13 + Math.random() * 4, z: 12.8, vx: (Math.random() - 0.3) * 2, vy: 3 + Math.random() * 3, vz: 1, life: 2.5, s: 0.12, s1: 0.03, r: 6, gg: 2, b: 0.4 });
        if (fx && Math.random() < dt * 8) fx.emit({ x: -17 + Math.random() * 8, y: 16, z: 8 + Math.random() * 4, vx: 2, vy: 4, vz: 0.5, life: 7, s: 3, s1: 12, r: 0.12, gg: 0.11, b: 0.1, soft: true, k: 1, a: 0.5 }); });
      for (let i = 0; i < 6; i++) { k.m('barrier', -14 + i * 5.5, 0, 70, 0); k.m('mcrate', -20 + i * 8, 0, 76, i); }
      for (let i = 0; i < 8; i++) k.extra(i % 3 ? 'soldier' : 'officer', -16 + i * 4.5, 73 + (i % 2) * 2, N + r.range(-0.4, 0.4), i % 2 ? 'crouch' : 'idle');
      k.m('sedan2', -8, 0, 80, 0.4); k.m('sedan2', 10, 0, 82, -0.3);
    } else {
      k.m('sedan', -14, 0, 20, N); k.m('sedan3', -18, 0, 20, N);
      if (dusk) { k.m('sedan2', 1.8, 0, 60, N); k.lamp(1.8, 1, 55, '#fff0d0', 6, 16, { f: 0.1 }); k.lamp(0, 3.2, 15, '#ffd8a0', 5, 14, { f: 0.1 }); }
    }
    k.vista = dusk ? { pos: [7, 1.6, 70], at: [0, 6, 0] } : siege ? { pos: [-30, 6, 100], at: [0, 10, 10] } : { pos: [45, 8, 85], at: [0, 8, 0] };
    k.reveal = { pos: [-40, 30, 70], at: [0, 4, 0] };
  },

  labx(k) {
    const { g, r } = k; k.amb = 'outside'; k.open = true;
    k.look = dayLook({ shadowR: 40, sun: ['#fff0dc', 3, [-0.5, 0.7, 0.5]] }); k.sky('atmos', { ...DAY, dir: [-0.5, 0.7, 0.5] });
    const fn = (x, z) => hills(x, z, 0.8) * sm(60, 200, Math.hypot(x, z));
    land(k, 'grass', '#6a7a40', fn, 500, 64);
    g.set('asphalt', '#55555a').floor(-300, 30, 300, 38, 0.04, { seg: 30 }).floor(-16, 8, 16, 30, 0.04, { seg: 10 });
    g.set('brick', '#ffffff').box(-18, 0, -8, 18, 5, 8, 'y', { seg: 6 }); g.set('concrete', '#b8b4ac').box(-18.3, 5, -8.3, 18.3, 5.6, 8.3, '');
    roofline(k, -18, -8, 18, 8, 5.6, { c: '#b0aca4', n: 4 }); weatherWall(k, -18, 18, 0, 5, 8, 10);
    g.set('concrete', '#b0aca4').box(-16.2, 1.65, 8, -1.8, 1.8, 8.2, 'z').box(3.8, 1.65, 8, 16.2, 1.8, 8.2, 'z').box(-1, 2.7, 8, 3, 2.9, 10, 'z').box(-18.1, 0, -8.1, 18.1, 0.5, 8.1, 'yY');
    bays(k, -12.5, 14.5, 11); lot(k, -15, 9, 15, 29, 0.04, 10); kerb(k, -16, 8.5, -16, 30); kerb(k, 16, 8.5, 16, 30);
    k.m('util', -19, 0, 4, W); k.m('bin', 4, 0, 9); k.pipes([18.2, 1, -6], [18.2, 1, 6], 2, '#8a8e90', 0.08);
    g.set('win', '#ffe0b0', { e: 0.5, r: 0.2, w: 2 }).panel(-9, 2.6, 8.05, 14, 1.6, S, [0, 0, 7, 1]).panel(10, 2.6, 8.05, 12, 1.6, S, [0, 1, 6, 2]);
    k.door(1, 8, S, { w: 2, double: true }); k.plate('CRYOGENIC RESEARCH LABORATORY', 1, 3.6, 8.05, 0.7, S, { w: 768, bg: '#1e3a5a' });
    k.m('mast', -6, 5.6, -1, 0.3); k.halo(-6, 29.9, -1, '#ff2010', 3, 1);
    for (let i = 0; i < 4; i++) k.m('ac', 4 + i * 3, 5.6, 0, 0, 2.5);
    k.m('dewar', 20, 0, 2, 0, 3); k.m('dewar', 20, 0, 5, 0, 3);
    k.m('bug', -8, 0, 14, N); k.m('sedan', -4, 0, 14, N); k.m('sedan3', 9, 0, 14, N + 0.1);
    for (let x = -200; x < 200; x += 40) { g.set('wood').cyl(x, 0, 42, 0.15, 10, 6).box(x - 0.1, 9, 41, x + 0.1, 9.2, 43, ''); if (k.d) for (const o of [-0.8, 0.8]) g.plain('#111').cable([x, 9.2, 42 + o], [x + 40, 9.2, 42 + o], 1, 0.03, 6); }
    // a red barn across the fields
    g.set('planks', '#c05a48').box(60, fn(70, -90) - 2, -100, 76, fn(70, -90) + 7, -86, 'y'); { const y = fn(70, -90) + 7; g.set('corr', '#5a5a5a').quad([59, y, -85], [9, 6, 0], [0, 0, -16]).quad([77, y, -101], [-9, 6, 0], [0, 0, 16]); g.set('planks', '#c05a48'); for (const z of [-86, -100]) { const s = z > -90 ? 1 : -1, b = g.cur.nv; g.v(60, y, z, 0, 0, s, 0, 0); g.v(76, y, z, 0, 0, s, 6, 0); g.v(68, y + 5.5, z, 0, 0, s, 3, -2); s > 0 ? g.tri(b, b + 1, b + 2) : g.tri(b, b + 2, b + 1); } }
    g.plain('#b8b8b0', 0.6).cyl(82, fn(70, -90) - 2, -92, 3, 16, 14).sphere(82, fn(70, -90) + 14, -92, 3, 12, 0.7);
    woods(k, 180, 60, 300, fn, ['tree', 'tree2', 'fir'], { skip: (x, z) => Math.abs(z - 34) < 14 || (x > 50 && x < 95 && z < -75 && z > -110) });
    k.vista = { pos: [22, 3, 48], at: [-4, 13, 0] };
  },

  road(k) {
    const { g, r, v } = k; k.open = true;
    if (v === 'dusk') { // a filling station at the roadside
      k.amb = 'outside'; k.look = duskLook({ fog: ['#8a6868', 0.01] }); k.sky('atmos', DUSK);
      const fn = (x, z) => hills(x, z, 1.5) * sm(50, 200, Math.hypot(x, z)); land(k, 'grass', '#4e6a3a', fn, 400, 64);
      g.set('asphalt', '#505055').floor(-300, 8, 300, 17, 0.04, { seg: 30 }).floor(-14, -10, 14, 8, 0.04, { seg: 8 });
      for (let x = -200; x < 200; x += 8) g.plain('#d8b040', 0.7).floor(x, 12.4, x + 4, 12.6, 0.05, { seg: 1e9 });
      g.set('stucco', '#d8d0c0').box(-8, 0, -14, 6, 4, -7, 'y'); g.plain('#b03a2a', 0.5).box(-8.2, 3.4, -14.2, 6.2, 4.2, -6.8, '');
      g.set('brick').box(-8.04, 0, -14.04, 6.04, 0.7, -6.96, 'yY'); k.m('roofvent', -3, 4.2, -11); k.m('vending', 0.9, 0, -6.5); k.m('bin', -6.5, 0, -6.3); k.m('tank', 6.6, 0, -9); k.m('tank', 6.6, 0, -9.6); k.m('chest', -9, 0, -6.5, 0.3);
      weatherWall(k, -8, 6, 0, 3.4, -7, 5); lot(k, -12, -6, 12, 7, 0.04, 12); for (const x of [-4, 2]) for (const s of [-1.6, 1.6]) k.mark('oil', x, 0.045, -0.5 + s, 2.4, 2.4, null, { r: 0.3 });
      for (let i = 0; i < 4; i++) g.plain('#151515', 0.9).cyl(7.2, i * 0.2, -6.5, 0.33, 0.19, 14);
      k.win(-3, 1.8, -7, 5, 2, S, '#ffd8a0', { e: 2, cols: 3 }); k.door(3, -7, S, { c: '#8a8a88' });
      g.plain('#e0dcd0', 0.5).box(-7, 4.6, -4, 5, 5.1, 3, ''); g.plain('#b03a2a').box(-7.05, 4.7, -4.05, 5.05, 5.0, 3.05, 'yY');
      for (const x of [-4, 2]) { g.plain('#c8c8c0').cbox(x, 0, -0.5, 0.3, 4.6, 0.3); k.m('pump', x - 1, 0.2, -0.5); k.m('pump', x + 1, 0.2, -0.5); g.set('concrete', '#999').cbox(x, 0, -0.5, 3.4, 0.2, 1.1); k.panelLight(x, 4.6, -0.5, 2, 0.6, '#fff0d8', 5, 12, 3); }
      k.m('booth', 9, 0, -5, -0.5); k.lamp(9, 2, -4.6, '#fff0d8', 2, 5); k.extra('williams', 9.1, -4.9, 2.6, 'phone'); k.extra('jacklin', 10.6, -3.6, -2.2, 'nervous');
      k.m('sedan2', 8, 0, 2, 1.3); k.m('sedan', -1, 0, 1.8, E);
      g.plain('#888', 0.4, 0.7).cyl(-12, 0, 5, 0.15, 8, 8); g.plain('#b03a2a').cbox(-12, 7, 5, 3.4, 1.8, 0.4); k.plate('GAS', -12, 7.9, 5.22, 1.4, S, { bg: '#b03a2a', e: 1.5, w: 256, h: 128 });
      woods(k, 160, 40, 250, fn, ['tree', 'fir', 'tree2'], { skip: (x, z) => Math.abs(z - 12) < 12 });
      k.vista = { pos: [15, 2.0, 6], at: [6, 1.8, -5] }; return;
    }
    const rain = v === 'rain'; k.amb = rain ? 'rain' : 'drive';
    k.look = nightLook({ wet: rain ? 1 : 0.25, refl: 0, reflK: rain ? 1 : 0.5, fog: rain ? ['#1a1a24', 0.012] : ['#0a0e18', 0.01], sun: ['#8098d8', rain ? 0.25 : 0.5, [-0.4, 0.8, -0.3]] });
    k.sky('atmos', rain ? { top: '#0c0c14', hor: '#3a2c30', bot: '#0a0a0c', p: [0.9, 0.3, 0, 0] } : NIGHT);
    const half = rain ? 11 : 5;
    g.set('asphalt', '#4a4a50').floor(-half, -600, half, 100, 0, { seg: 50 });
    g.set(rain ? 'cfloor' : 'grass', rain ? '#2a2a2e' : '#2e3e28').floor(-800, -800, 800, 200, -0.1, { seg: 1e9 });
    // a strip of roadside that slides past
    const LEN = 240, strip = new Geo(k.d), lamps = []; strip.custom = k.g.custom;
    for (let z = 0; z < LEN; z += 12) { for (const x of rain ? [-5.5, 0, 5.5] : [0]) strip.plain(rain ? '#b0b0a8' : '#a88830', 0.6).floor(x - 0.08, -z - 4, x + 0.08, -z, 0.02, { seg: 1e9 }); }
    for (const s of [-1, 1]) strip.plain(rain ? '#a8a8a0' : '#8a8a84', 0.6).floor(s * (half - 0.6) - 0.08, -LEN, s * (half - 0.6) + 0.08, 0, 0.02, { seg: 1e9 });
    const keep = k.g; k.g = strip;
    if (rain) {
      for (const s of [-1, 1]) { strip.set('concrete', '#6a6a70').box(s * (half + 0.3) - 0.3, 0, -LEN, s * (half + 0.3) + 0.3, 0.9, 0, 'y', { seg: 20 }); }
      for (let z = 0; z < LEN; z += 40) for (const s of [-1, 1]) { strip.plain('#55585c', 0.5, 0.7).cyl(s * (half + 1), 0, -z, 0.15, 11, 6).rod([s * (half + 1), 11, -z], [s * (half - 3), 11.5, -z], 0.1); strip.glow('#ffa040', 8).cbox(s * (half - 3), 11.3, -z, 1.2, 0.2, 0.5); lamps.push({ x: s * (half - 3), y: 10, z: -z, c: [1, 0.55, 0.2], i: 14, r: 26, f: 0.03 }); }
      strip.plain('#1e5a3a', 0.5).box(-6, 7, -120.2, 6, 10, -120, ''); k.plate('HARBOR FWY  SOUTH', 0, 8.5, -119.95, 2.4, S, { bg: '#1e5a3a', fg: '#d8d8d0', w: 512, e: 0.12 });
      strip.plain('#55585c', 0.5, 0.7).box(-half - 1, 8.4, -120.5, half + 1, 8.8, -120.2, '').cbox(-half - 1, 0, -120.3, 0.4, 8.8, 0.4).cbox(half + 1, 0, -120.3, 0.4, 8.8, 0.4);
    } else {
      for (let i = 0; i < (k.d ? 70 : 30); i++) { const s = i % 2 ? 1 : -1; k.tree(s * r.range(12, 60), -r() * LEN, r.range(10, 18), -0.3, '#8090a0', r.pick(['fir', 'tree', 'fir'])); }
      for (let z = 0; z < LEN; z += 30) { strip.set('wood').cyl(9, 0, -z, 0.14, 9, 6).box(8, 8.4, -z - 0.08, 10, 8.55, -z + 0.08, ''); strip.glow('#ffb040', 2).cbox(-5.8, 0.8, -z, 0.1, 0.15, 0.1); strip.plain('#555').cbox(-5.8, 0, -z, 0.08, 0.8, 0.08); }
    }
    k.g = keep;
    if (rain) { k.skyline(0, -350, 80, 400, 70, { y: -2, h0: 20, h1: 150, on: 0.45, e: 1.4, c: '#1c1c24', a0: 3.3, a1: 6.1 }); k.weather('rain', 3000, '#a0a8c0', 26); }
    else { for (let i = 0; i < 30; i++) g.glow('#ffc080', 3).cbox(r.range(-400, 400), r.range(1, 6), -r.range(350, 500), 0.8, 0.8, 0.8); }
    const hero = k.obj(rain ? 'bug' : 'sedan2', rain ? 2.7 : 2.4, 0, 0, N); hero.userData.mat.userData.u.uLoc.value.set(0.5, 0.5, 0.6);
    const others = [];
    for (let i = 0; i < (rain ? 7 : 2); i++) { const on = !rain || i > 4, lane = rain ? [-8.2, -2.7, 8.2, -8.2, 8.2, -14, -18][i] : -2.4; const o = k.obj(['sedan', 'sedan3', 'sedan2'][i % 3], lane, 0, -30 - i * 35, on ? S : N); o.userData.mat.userData.u.uLoc.value.set(0.4, 0.4, 0.5); others.push({ o, v: on ? 45 : r.range(-4, 5), z: -20 - i * (rain ? 30 : 160) }); }
    if (rain) g.set('asphalt', '#4a4a50').floor(-24, -600, -12, 100, 0, { seg: 50 });
    const groups = []; k.pending = strip.build(lamps, { shadow: false }).then(m => { for (let i = 0; i < 2; i++) { const c = i ? m.clone() : m; k.group.add(c); groups.push(c); } k.extraGeo = m; });
    let off = 0; const speed = rain ? 22 : 26;
    k.tick((dt, t, fx) => {
      off = (off + dt * speed) % LEN; groups.forEach((c, i) => { c.position.z = off + 60 - i * LEN; });
      hero.position.y = Math.sin(t * 13) * 0.006; hero.rotation.z = Math.sin(t * 0.7) * 0.006;
      for (const c of others) { c.z += c.v * dt; if (c.z > 60) c.z -= 320; if (c.z < -260) c.z += 320; c.o.position.z = c.z; }
      if (fx) for (const o of [hero, ...others.map(c => c.o)]) { const d = o.rotation.y ? -1 : 1, x = o.position.x, z = o.position.z; const md = o.userData.model, L = md.hi[2] + 0.05, w = md.hi[0] * 0.68; for (const s of [-w, w]) { fx.glow(x + s, 0.7, z + d * L, 0.6, '#fff0d0', 0.7, 1.6); fx.glow(x + s, 0.75, z - d * L, 0.28, '#ff2010', 0.7, 1.4); } fx.disc(x, 0.05, z + d * 12, 7, '#ffe8c0', 0.35, 0.6); }
      if (rain) k.R && (k.R.extra = [{ x: 2.7, y: 9, z: ((off + 60) % 40) - 20, c: [1, 0.55, 0.2], i: 10, r: 30, real: 300 }, { x: 2.7, y: 1.5, z: -8, c: [1, 0.9, 0.8], i: 5, r: 20, real: 40 }]);
      else k.R && (k.R.extra = [{ x: 2.4, y: 1.5, z: -9, c: [1, 0.9, 0.8], i: 5, r: 24, real: 60 }]);
    });
    k.vista = { pos: [6.5, 1.8, 7], at: [2.5, 1.0, -6] };
    k.shots = [{ pos: [6.5, 1.8, 7], at: [2.5, 1.0, -6] }, { pos: [-1.5, 1.3, -8], at: [2.6, 0.9, 0] }, { pos: [2.6, 5, 12], at: [2.6, 0, -20] }];
  },
};
