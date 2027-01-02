// Hotel Memory, the loft, corridors and other interiors.
import * as THREE from './three.js';
import { N, S, E, W } from './kit.js';
import { room, cool, dayRoom, outdoor } from './looks.js';
import { glow } from './seam/effects.js';
import { plain } from './seam/materials.js';


const north = e => e.ry === S;

// Walls, lamps and doors for any maze of corridors.
function corridors(k, o) {
  const { g, r } = k, walls = k.shell({ floor: o.floor, wall: o.wall, ceil: o.ceil, wains: o.wains, trim: o.trim });
  let n = 0;
  for (const e of walls) {
    const along = e.z0 === e.z1, cnt = Math.floor(e.len / (o.every || 5));
    for (let i = 0; i < cnt; i++) {
      const t = (i + 0.5) / cnt, x = e.x0 + (e.x1 - e.x0) * t, z = e.z0 + (e.z1 - e.z0) * t; n++;
      o.each?.(x, z, e.ry, n, along);
    }
  }
  for (const a of k.L.areas) {
    const w = a[2] - a[0], d = a[3] - a[1], len = Math.max(w, d), cnt = Math.max(1, Math.round(len / (o.gap || 6)));
    for (let i = 0; i < cnt; i++) {
      const t = (i + 0.5) / cnt, x = w > d ? a[0] + w * t : (a[0] + a[2]) / 2, z = w > d ? (a[1] + a[3]) / 2 : a[1] + d * t;
      if (o.light) o.light(x, z, i); else k.panelLight(x, k.h, z, w > d ? 1.4 : 0.4, w > d ? 0.4 : 1.4, o.lc || '#e0ecff', o.li ?? 3, 8, 2.5);
    }
  }
}

export const SETS2 = {
  hotel(k) {
    const { g, r } = k; k.amb = 'hall';
    k.look = room({ env: 'hotel', envI: 0.25, refl: 0, reflK: 0.7, fog: ['#1a120c', 0.02], rim: ['#ffb060', 0.45], grade: { bloom: 0.09, contrast: 1.08, vig: 0.5, gain: [1.05, 1, 0.92] } });
    k.shell({ floor: ['marble', '#5a5450'], wall: ['panels', '#c0a080'], ceil: ['wood', '#806050'], trim: '#8a6a30' });
    for (let x = -6; x <= 6; x += 4) g.set('wood').box(x - 0.2, 4.6, -7.3, x + 0.2, 5, 7.3, 'Y');
    for (let z = -5; z <= 5; z += 5) g.set('wood').box(-8.3, 4.6, z - 0.2, 8.3, 5, z + 0.2, 'Y');
    // bar
    k.counter(3.5, -5, 4.3, 2, 1.08, ['panels', '#e0c0a0'], ['#14100c', 0.12, 0]);
    g.chrome('#c09a50').rod([3.4, 0.2, -5], [3.4, 0.2, 2], 0.03); k.strip(3.48, 1.0, -5, 3.48, 2, '#ffb050', 2, 0.02);
    g.set('wood').box(6, 0, -5.5, 8.3, 1.0, 2.5, 'yX'); g.set('wood').box(6.6, 1.0, -5.5, 8.3, 3.6, 2.5, 'yX');
    for (const z of [-3.5, 0.5]) { k.sign(k.atlas.bottles(), 6.58, 2.1, z, 3.8, 1.8, W, 1.0); k.lamp(5.8, 2, z, '#ffa040', 4, 7); }
    k.stool(2.9, -4.6, 0.62, '#4a1410'); k.stool(2.9, 1.6, 0.62, '#4a1410');
    for (const m of ['seatA', 'seatB', 'seatC']) { const [x, z] = k.at(m); k.stool(x, z, 0.63, '#4a1410'); k.seat(x, z, 0.22, true); k.m('tumbler', 3.75, 1.08, z); }
    g.plain('#f0ece0', 0.8).cbox(3.7, 1.08, -0.4, 0.16, 0.005, 0.16); g.plain('#c09a50', 0.3, 1).cbox(3.7, 1.085, -0.4, 0.08, 0.002, 0.03);
    for (const z of [-4, -1.5, 1]) k.hangLamp(3.9, 2.6, z, 5, '#ffb860', 3.5, 7);
    // reception with pigeonholes
    k.counter(-2, -6, 2, -5, 1.1, ['wood', '#e0c0a0'], ['#c8c0b0', 0.2, 0]); k.m('banklamp', -1.2, 1.1, -5.5); k.m('banklamp', 1.2, 1.1, -5.5); k.lamp(0, 2, -4.8, '#ffc080', 4, 8);
    g.set('wood').box(-2.2, 1.2, -7.3, 2.2, 3, -7.0, 'z');
    for (let i = 0; i < 12; i++) for (let j = 0; j < 5; j++) { g.plain('#0c0806', 0.9).panel(-1.93 + i * 0.35, 1.4 + j * 0.34, -6.99, 0.28, 0.26); if (r() < 0.3) g.plain('#d8ccb0').cbox(-1.93 + i * 0.35, 1.28 + j * 0.34, -6.97, 0.18, 0.1, 0.02); }
    k.glowSign(k.atlas.scrawl('H · M'), 0, 3.7, -7.25, 4, 1, S, 2.5, '#ffc060');
    // lounge
    k.rug(-5, 0, 4.5, 5, 0); k.m('ctable2', -5, 0, 0, E); k.m('armchair', -5, 0, -1.6, S); k.m('armchair', -5, 0, 1.6, N); k.m('sofa3', -7.4, 0, 0, E);
    k.flamp(-7.5, -2.2, 4); k.flamp(-7.5, 2.2, 4); k.extra(-5, -1.6, S, 'sit', { body: 'civ0' });
    k.m('chand', 0, 3.3, 0, 0, 1.8); k.lamp(0, 3.2, 0, '#ffc080', 5, 12); g.plain('#222').rod([0, 4.7, 0], [0, 5, 0], 0.03);
    for (const z of [-5, 5]) { k.sconce(-8.3, 2.4, z, E, '#ffb060', 3, 7); k.frame(k.atlas.art(z > 0 ? 1 : 0), -8.28, 2.2, z * 0.75, 1.3, 1.1, E); }
    k.m('statue', -6.5, 0, -6, 0.6, 1.3); k.shelf(6, 7.3, N, 3, 3, 3); k.m('plant', 7.5, 0, 4, 0, 1.5);
    k.door(0, 7.3, N, { w: 1.8, h: 2.8, double: true, c: '#b08a48', frame: '#5a4420' });
    k.weather('motes', 150, '#ffc890', 12);
    k.vista = { pos: [-3, 1.7, 6], at: [2, 1.6, -3] };
  },

  care(k) {
    const { g } = k; k.amb = 'room'; k.look = dayRoom();
    k.shell({ floor: ['floorw', '#c0b0a0'], wall: ['plaster', '#b8c0b0'], ceil: ['plaster', '#c0c0c0'], trim: '#e8e4dc', wains: ['oak', '#ffffff', 0.9] });
    k.view('peaks', -0.4, 1.6, -3.3, 2.4, 1.5, S, { e: 1.6, light: '#e8f0ff', i: 6, curtain: '#a08070', cols: 3 });
    g.set('oak').box(-3.2, 0, -2.5, -2.1, 0.4, -0.4, 'y'); g.set('fabric', '#e0e0e0').box(-3.15, 0.4, -2.45, -2.15, 0.6, -0.45, 'y'); g.set('fabric', '#7a8aa0').box(-3.18, 0.42, -1.8, -2.12, 0.63, -0.42, 'y'); g.set('fabric', '#fff').box(-3, 0.6, -2.4, -2.3, 0.72, -2.05, 'y');
    k.m('gchair', 0.8, 0, -1.6, -0.6, 1.1); k.seat(0.8, -1.6, 0);
    g.set('oak').box(2.7, 0, 0, 3.3, 0.9, 1.6, 'yX'); for (let i = 0; i < 4; i++) k.m('frame', 3.0, 0.9, 0.25 + i * 0.38, W + (i - 1.5) * 0.2, 1.3);
    k.photos(3.28, 1.6, 0.8, W, 3, { n: 3, i: 1 }); k.tlamp(3.0, 0.9, 1.5, 1.5);
    k.rug(0.3, 0, 2.2, 2.8, 2); k.m('plant2', 2.8, 0, -2.8, 0, 1.3); k.door(0, 3.3, N, { mat: 'oak', c: '#fff', frame: '#e8e4dc' });
    k.lamp(0, 2.4, 1, '#fff0e0', 2.5, 7);
    k.vista = { pos: [-1.2, 1.5, 2.6], at: [0.5, 1.2, -3] };
  },

  loft(k) {
    const { g, r, v } = k, dog = v === 'dogpatch'; k.amb = 'loft';
    k.sky('atmos', { top: '#05070e', hor: '#2a2a3c', bot: '#101018', p: [0.4, 0.2, 0, 0.3] });
    k.look = room({ env: 'hall', envI: 0.15, fog: ['#1a1c2a', 0.0025], bg: '#1a1c2a' });
    k.shell({ floor: ['cfloor', '#6a645e'], wall: ['brick', '#c0a898'], ceil: ['concrete', '#4a4644'], skip: north });
    k.glazing(-7.3, -5.3, 7.3, -5.3, 4.2, { gap: 1.46, sill: 0.7 }); g.set('metal', '#1a1c20').box(-7.3, 2.4, -5.34, 7.3, 2.46, -5.26, '');
    k.water(-900, -900, 900, -20, -18, '#080c14', { wave: 0.3, scale: 0.4 });
    k.skyline(0, -300, 200, 500, 70, { a0: -2.8, a1: -0.3, y: -18, h0: 40, h1: 260, on: 0.5, e: 1.8, mat: 'facade' });
    if (!dog) k.m('bigbend', -120, -18, -650, 0.3, 1); else k.m('bridge', 100, -18, -400, 0.2, 0.8, { tint: '#ff6040' });
    for (const x of [-4, 0, 4]) k.lamp(x, 2.5, -4.2, '#7088c8', 3, 8);
    for (let x = -6; x <= 6; x += 3) g.set('wood', '#a89890').box(x - 0.15, 3.8, -5.3, x + 0.15, 4.2, 5.3, 'Y');
    k.pipes([-7, 3.6, 4.5], [7, 3.6, 4.5], 2, '#6a5040');
    for (const [x, z] of [[-4.5, 2], [0, 0], [4.5, 1], [-2.7, 2]]) { k.m('hlamp', x, 2.9, z); k.lamp(x, 2.7, z, '#ffc080', 4, 8); }
    // kitchen along the west wall
    k.counter(-7.3, 0, -6.5, 4, 0.92, ['wood', '#c0a080'], ['#8a8a88', 0.3, 0.5]); k.m('stove', -6.85, 0, 2, E, 1.1);
    g.plain('#111', 0.4, 0.6).cyl(-6.85, 0.94, 2, 0.16, 0.06, 14); k.steam.push([-6.85, 1.05, 2]); k.m('kettle', -6.9, 0.92, 0.6); k.m('mug', -6.8, 0.92, 3.2);
    // centre
    if (dog) { k.m('bigbed', -5.5, 0, -3.6, E); k.rtable(0, 0, 0.8, 0.76, '#4a3a2c'); k.m('laptop', 0, 0.76, 0, 0.8); k.papers(0.2, 0.76, 0.2, 6); k.chair(-1.1, -0.6, 1); }
    else { k.m('protochair', 0, 0, 0, 0.6); k.lamp(0.5, 2, 0.8, '#60c8ff', 3, 6); for (let i = 0; i < 4; i++) k.m('server', -6.7, 0, -4.2 + i * 0.75, E); k.m('tcart', 1.8, 0, -1.8, 0.3); }
    // east wall
    if (dog) { for (let i = 0; i < 18; i++) k.sign(k.atlas.chart(i < 12 ? 0 : 1), 7.28, 1.1 + (i % 3) * 0.55 + (i > 11 ? 0 : 0), i < 12 ? -0.8 + Math.floor(i / 3) * 0.9 : -3.8 + Math.floor((i - 12) / 3) * 1.0, 0.75, 0.5, W, 0.1); g.set('oak').box(6.7, 0, -1, 7.3, 0.8, 3, 'yX'); for (let i = 0; i < 4; i++) k.m('books', 7, 0.8, -0.5 + i * 0.9, W); }
    else { k.sign(k.atlas.board(0, 'HOTEL MEMORY'), 7.28, 1.8, 1, 3.6, 2.2, W, 0.2); k.sign(k.atlas.chalk(), 7.28, 1.8, -3, 2.2, 1.3, W, 0.15); k.table(6.9, 1, 3, 0.6, 0.8, 'planks', '#fff', E); k.papers(6.9, 0.8, 1, 5); }
    k.lamp(5.5, 2.2, 1, '#ffe0c0', 3, 6);
    k.table(-2.75, 2, 1.5, 1, 0.78, 'planks'); k.papers(-2.75, 0.78, 2, 5); g.plain('#7a2020', 0.6).cbox(-2.6, 0.78, 2.1, 0.24, 0.07, 0.3); k.chair(-2.75, 1.2, S);
    k.door(3.5, 5.3, N, { w: 1.4, c: '#5a5e64', light: '#ffb040' });
    k.sign(k.atlas.label(dog ? 'UNIT 7' : 'No. 4', '#e8e0c8', '#2a2a2a'), 3.5, 2.7, 5.28, 1.2, 0.3, N, 0.3);
    k.vista = { pos: [4, 1.7, 4.2], at: [-1, 1.4, -3] };
  },

  car(k) {
    const { g, r } = k; k.amb = 'car'; k.sway = 1.5; k.tight = true;
    outdoor(k, 'dusk', { fogD: 0.003 }); k.look.bake = 3; k.look.fill = ['#ffc8a0', 0.3];
    // cabin
    g.plain('#1c1c1e', 0.8).box(-0.85, 0.2, -1.6, 0.85, 0.3, 1.6, '');
    g.set('fabric', '#4a4642').box(-0.85, 1.55, -0.6, 0.85, 1.6, 1.5, '');
    g.plain('#1e1e20', 0.7).box(-0.85, 0.55, -1.3, 0.85, 0.96, -0.72, '', { bevel: 0.05 }).box(-0.13, 0.3, -0.8, 0.13, 0.6, 0.4, '', { bevel: 0.03 });
    g.chrome('#888', 0.3).rod([0, 0.6, -0.35], [0, 0.72, -0.32], 0.012); g.plain('#111', 0.4).sphere(0, 0.73, -0.32, 0.03, 8);
    for (const s of [-1, 1]) {
      const x = s * 0.4; g.set('leather', '#3a3430').box(x - 0.25, 0.35, -0.3, x + 0.25, 0.5, 0.25, '', { bevel: 0.04 }).box(x - 0.25, 0.5, 0.22, x + 0.25, 1.15, 0.36, '', { bevel: 0.05 }).box(x - 0.13, 1.2, 0.25, x + 0.13, 1.4, 0.35, '', { bevel: 0.04 });
      g.chrome('#999').rod([x - 0.07, 1.14, 0.3], [x - 0.07, 1.21, 0.3], 0.008).rod([x + 0.07, 1.14, 0.3], [x + 0.07, 1.21, 0.3], 0.008);
      g.plain('#242426', 0.7).box(s * 0.85 - 0.04, 0.3, -1.4, s * 0.85 + 0.04, 1.0, 1.6, '');
      g.set('leather', '#3a3430').box(Math.min(s * 0.81, s * 0.74), 0.72, -0.4, Math.max(s * 0.81, s * 0.74), 0.78, 0.2, '');
      g.plain('#2a2a2c', 0.7).rod([s * 0.82, 0.95, -1.15], [s * 0.78, 1.57, -0.55], 0.045).rod([s * 0.83, 1.0, 0.45], [s * 0.8, 1.57, 0.45], 0.06).rod([s * 0.83, 1.0, 1.7], [s * 0.78, 1.57, 1.45], 0.08);
      k.seat(x, 0, 0.02);
    }
    g.set('leather', '#3a3430').box(-0.8, 0.35, 0.95, 0.8, 0.52, 1.4, '', { bevel: 0.04 }).box(-0.8, 0.5, 1.38, 0.8, 1.1, 1.52, '', { bevel: 0.04 });
    // the wheel, held at a quarter to three
    g.plain('#141414', 0.5).tube(Array.from({ length: 25 }, (_, i) => [-0.4 + Math.cos(i / 24 * 6.283) * 0.18, 0.92 + Math.sin(i / 24 * 6.283) * 0.17, -0.44 - Math.sin(i / 24 * 6.283) * 0.06]), 0.018, 8);
    g.rod([-0.58, 0.92, -0.44], [-0.22, 0.92, -0.44], 0.02).rod([-0.4, 0.92, -0.44], [-0.4, 0.76, -0.385], 0.025).rod([-0.4, 0.92, -0.45], [-0.4, 0.82, -0.78], 0.04, 8);
    g.push(-0.4, 0.92, -0.44, 0, [1, 0.8, 0.5]); g.sphere(0, 0, 0, 0.07, 10); g.pop();
    k.wheel = [[0.2, 0.92, 0.37], [-0.2, 0.92, 0.37]];
    k.sign(k.atlas.data(1, '#60c0ff'), 0, 0.84, -0.715, 0.22, 0.12, S, 1.2); k.lamp(0, 1.3, -0.6, '#ffb080', 2, 4);
    g.plain('#30343a', 0.3, 0.6).box(-0.9, 0.5, -2.6, 0.9, 0.95, -1.3, '').box(-0.9, 0.5, 1.6, 0.9, 1.0, 2.6, '');
    // the bridge rolling past
    g.set('asphalt', '#444').floor(-8, -400, 8, 200, 0, { seg: 1e9 }); k.water(-900, -900, 900, 900, -40, '#1a1c28', { scale: 0.3 });
    k.skyline(0, -600, 100, 400, 60, { y: -40, h0: 50, h1: 250, on: 0.4, e: 1.5, a0: -2.6, a1: -0.5 });
    const seg = k.add(new THREE.Group()), mat = plain({ color: '#4a5058', rough: 0.6, metal: 0.5 }), lm = glow([4, 2.6, 1.2]);
    const post = new THREE.BoxGeometry(0.15, 30, 0.15), rail = new THREE.BoxGeometry(0.3, 1, 400), dash = new THREE.BoxGeometry(0.15, 0.02, 3), bulb = new THREE.SphereGeometry(0.25, 8, 6);
    for (const s of [-1, 1]) { const m = new THREE.Mesh(rail, mat); m.position.set(s * 7, 0.5, -100); seg.add(m); for (let i = 0; i < 40; i++) { const p = new THREE.Mesh(post, mat); p.position.set(s * 7.5, 15, 100 - i * 10); seg.add(p); if (i % 3 === 0) { const b = new THREE.Mesh(bulb, lm); b.position.set(s * 7, 8, 100 - i * 10); seg.add(b); } } }
    for (let i = 0; i < 40; i++) { const d = new THREE.Mesh(dash, lm); d.position.set(2, 0.01, 100 - i * 10); d.scale.set(1, 1, 1); seg.add(d); }
    k.tick(t => { seg.position.z = (t * 22) % 30; });
    k.vista = { pos: [0.05, 1.3, -1.15], at: [0, 1.15, 0] }; k.fixedCam = true;
  },

  tunnel(k) {
    const { g, r, v } = k; k.amb = 'tunnel';
    if (v === 'road') {
      k.look = cool({ fog: ['#1a1410', 0.02], rim: ['#ffa060', 0.5] }); k.open = true; k.h = 5;
      g.set('asphalt', '#555').floor(-6, -150, 6, 40); g.set('tiles', '#c8c0a8').room(-6, 0, -150, 6, 5.5, 40, 'yzZY'); g.set('concrete', '#444').ceil(-6, -150, 6, 40, 5.5);
      for (let z = 30; z > -150; z -= 10) { k.strip(-3, 5.4, z, -3, z - 4, '#ffc080', 4, 0.15); k.strip(3, 5.4, z, 3, z - 4, '#ffc080', 4, 0.15); if (z > -60) k.lamp(0, 4.5, z - 2, '#ffb070', 5, 14, { f: 0.1 }); }
      for (let i = 0; i < 16; i++) k.car((i % 2 ? 3.6 : -3.6) + r.range(-0.3, 0.3), 12 - i * 7, N + r.range(-0.2, 0.2));
      k.halo(0, 3, -70, '#ff6020', 30, 2); k.flames.push([0, 1, -60, 6]); k.lamp(0, 3, -40, '#ff6020', 10, 40, { f: 0.02 });
      k.vista = { pos: [0, 1.7, 9], at: [0, 1.5, -20] }; return;
    }
    k.look = room({ env: 'hall', envI: 0.06, fog: ['#0a0806', 0.05], refl: 0, reflK: 0.5, wet: 0.6 }); k.torch = true;
    corridors(k, { floor: ['cfloor', '#5a544c'], wall: ['mbrick', '#a09080'], ceil: ['brick', '#706050'], gap: 9, light: (x, z) => { g.glow('#ffb060', 5).sphere(x, 2.8, z, 0.07, 8); k.lamp(x, 2.5, z, '#ffa050', 2.5, 9); } });
    k.pipes([-1.7, 2.6, 6], [-1.7, 2.6, -14], 2, '#5a4a40', 0.07); k.pipes([-1.6, 2.6, -14.1], [14, 2.6, -14.1], 2, '#5a4a40', 0.07); k.pipes([14.1, 2.5, -11], [14.1, 2.5, -30], 2, '#5a4a40', 0.07);
    k.door(12.4, -30.3, S, { w: 1.6, c: '#5a4038', mat: 'rust' }); k.door(-1.9, -12.4, E, { c: '#3a3a3a' }); k.door(7, -10.5, N, { c: '#3a3a3a' });
    k.m('barrel', 13.8, 0, -11.2); k.m('keg', -1.4, 0, -6); k.crates(6, -13.8, 3, 0.3);
    k.layer('echo', g => { for (let i = 0; i < 12; i++) { const x = i < 6 ? 1 + i * 2 : 12.4, z = i < 6 ? -12.4 : -14 - (i - 6) * 2.5; g.glow('#40a0ff', 3).cbox(x, 0.01, z, i < 6 ? 1 : 0.15, 0.01, i < 6 ? 0.15 : 1); } });
    k.vista = { pos: [-0.9, 2.1, 5.9], at: [0.3, 1.2, -8] };
  },

  hall(k) {
    const { g } = k; k.amb = 'hall'; k.look = room({ env: 'hotel', envI: 0.2 });
    corridors(k, { floor: ['carpet', '#5a2a28'], wall: ['paper', '#c0b0a0'], ceil: ['plaster', '#8a8078'], wains: ['panels', '#c0a080', 1], every: 4, gap: 5,
      light: (x, z) => k.panelLight(x, 3, z, 0.5, 0.5, '#ffc890', 3, 7, 2.5),
      each: (x, z, ry, n) => { if (x > 1.7) return; k.door(x, z, ry, { mat: 'walnut', c: '#fff', frame: '#2a1c10' }); k.glowSign(k.atlas.scrawl(String(820 + n)), x + Math.sin(ry) * 0.1, 1.7, z + Math.cos(ry) * 0.1, 0.6, 0.15, ry, 1.5, '#ffc060'); } });
    k.m('gbed', 6.1, 0, -5.5, W); k.m('nstand', 6.9, 0, -7.3, W); k.tlamp(6.9, 0.7, -7.3, 3);
    k.rtable(3.5, -7.4, 0.4, 0.75, '#3a2a20'); g.plain('#5a1a1a', 0.5).cbox(3.5, 0.75, -7.4, 0.18, 0.04, 0.25);
    k.glowSign(k.atlas.scrawl('825'), 1.62, 2.6, -5, 0.8, 0.2, W, 1.5, '#ffc060');
    k.view('city', 7.3, 1.6, -3, 1.4, 1.6, W, { e: 1, frame: '#2a1c10' });
    k.vista = { pos: [-0.6, 1.9, 0.5], at: [1.2, 1.3, -8] };
  },

  floor(k) {
    const { g, v } = k, dark = v === 'dark'; k.amb = 'lab';
    k.look = cool({ envI: dark ? 0.05 : 0.2, refl: 0, reflK: 0.5, fog: ['#080c12', dark ? 0.05 : 0.02], rim: [dark ? '#ff4030' : '#80c0ff', 0.5] });
    if (dark) k.torch = true;
    corridors(k, { floor: ['polish', '#6a7078'], wall: ['concrete', '#9aa0a8'], ceil: ['ceiling', '#707478'], wains: ['metal', '#3a4048', 1], every: 6, gap: 6,
      light: (x, z, i) => dark ? (i % 2 ? null : (g.glow('#ff2010', 5).cbox(x, 3.1, z, 0.3, 0.1, 0.3), k.lamp(x, 2.6, z, '#ff3020', 2.5, 9))) : k.panelLight(x, 3.2, z, 1, 1, '#d8e8ff', 3, 8, 2.5),
      each: (x, z, ry, n) => { if (n % 3 === 0) k.door(x, z, ry, { c: '#5a626c', light: n % 2 ? '#40ff80' : '#ff4020' }); else if (n % 3 === 1) k.win(x, 1.8, z, 2.4, 1.2, ry, '#80b0ff', { e: dark ? 0.1 : 0.8, cols: 2 }); else k.sign(k.atlas.data(n % 8), x + Math.sin(ry) * 0.02, 1.7, z + Math.cos(ry) * 0.02, 0.9, 0.6, ry, dark ? 0.2 : 1.2); } });
    for (const b of k.L.blocks) { g.set('metal', '#4a5058').box(b[0], 0, b[1], b[2], 3.2, b[3], 'yY'); k.strip(b[0] - 0.01, 1.2, b[1] - 0.01, b[2] + 0.01, b[1] - 0.01, '#40c0ff', 2, 0.03); k.strip(b[0] - 0.01, 1.2, b[3] + 0.01, b[2] + 0.01, b[3] + 0.01, '#40c0ff', 2, 0.03); }
    const end = k.L.marks.goal[1]; k.m('memchair', 0, 0, end - 1.5, S); k.lamp(0, 2.5, end, '#50c0ff', 5, 9); k.shaft(0, 3.2, end - 1.5, '#50c0ff', 1.5, 3.2, 0.1, 0.8);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) k.m('server', s * (k.id === 'floor' ? 4.7 : 3.7), 0, end - 2 + i * 0.8, -s * E);
    k.sign(k.atlas.label(k.id === 'floor' ? 'LEVEL 17' : 'SUBLEVEL B', '#c0d8f0', '#101820'), 0, 2.7, 6.28, 1.6, 0.4, N, 0.6);
    k.vista = { pos: [-0.8, 1.8, 2.5], at: [0, 1.4, -14] };
  },
  stealth(k) { SETS2.floor(k); },

  cell(k) {
    const { g } = k; k.amb = 'tunnel'; k.look = cool({ env: 'hall', envI: 0.1, fog: ['#08090a', 0.03] });
    k.shell({ floor: ['cfloor', '#5a5a58'], wall: ['grime', '#909090'], ceil: ['planks', '#807060'] });
    for (let x = -4; x <= 4; x += 1.6) g.set('wood').box(x - 0.12, 2.75, -4.3, x + 0.12, 3, 4.3, 'Y');
    k.glazing(-4.3, -0.8, 4.3, -0.8, 3, { gap: 2.15, c: '#3a3e44' });
    g.set('metal', '#555').box(-4.3, 0, -0.9, 4.3, 0.5, -0.7, 'y');
    k.panelLight(0, 3, -2.2, 1.4, 0.3, '#e0f0ff', 5, 7); k.hangLamp(0.5, 2.4, 1.5, 3, '#ffd0a0', 2.5, 6);
    g.set('metal', '#666').box(-3.8, 0, -4, -1.8, 0.45, -3.1, 'y'); g.set('fabric', '#888').box(-3.75, 0.45, -3.95, -1.85, 0.55, -3.15, 'y');
    k.sitAt('seatA', 'plain', 0, '#333'); k.sitAt('cell', 'plain', 0, '#555');
    k.m('cam', 3.8, 2.5, -3.9, -0.8, 1.4); k.papers(2.5, 0, -3, 6);
    for (let i = 0; i < 30; i++) g.plain('#ccc').panel(-1 + (i % 15) * 0.12 + Math.floor((i % 15) / 5) * 0.2, 1.8 - Math.floor(i / 15) * 0.4, -4.29, 0.02, 0.3);
    k.vista = { pos: [-2.5, 1.6, 3.8], at: [0, 1.2, -2] };
  },

  station(k) {
    const { g, r } = k; k.amb = 'station'; k.look = cool({ envI: 0.15, fog: ['#0a1420', 0.03], refl: 0, reflK: 0.4 });
    corridors(k, { floor: ['cfloor', '#5a6470'], wall: ['plaster', '#8a96a4'], ceil: ['concrete', '#5a6470'], wains: ['concrete', '#a04a2a', 0.9], gap: 5, lc: '#c8e0ff', li: 3 });
    k.pipes([-1.5, 3.1, 12], [-1.5, 3.1, 2.5], 2); k.pipes([-6, 3.1, -6], [6, 3.1, -6], 3);
    k.sign(k.atlas.box('AMUNDSEN DEEP ARRAY', '#fff', '#1a3a6a', { sub: '89°59′S  ·  ELEV. 2835 M' }), 1.68, 1.7, 4, 2, 0.5, W, 0.5);
    k.m('hatch', -6.2, 0, -2, E, 1.1); k.sign(k.atlas.digital('-46°C', '#60c0ff'), -6.28, 2.9, -2, 1, 0.4, E, 2);
    k.table(0, -3.15, 3, 0.7, 0.8, 'metal', '#707880'); k.spots.screen = k.tv(0, 1.45, -3.3, 1.6, S, k.atlas.screen(['INCOMING', 'PLAY ▶'], '#a0d0ff'));
    k.lamp(0, 1.6, -2.5, '#80b0ff', 2.5, 6); k.m('mug', 1.1, 0.8, -3); k.photos(-1.1, 1.0, -3.4, 0.3, 1, { n: 2 });
    for (let i = 0; i < 4; i++) k.m('server', 4.8, 0, -3.6 + i * 0.75, W);
    k.station(-3.5, -5.7, S); k.station(3, -5.7, S); k.tv(0, 2.6, -6.2, 2.4, S, k.atlas.data(2, '#60c0ff'));
    k.m('couch', -5.6, 0, 1, E, 0.8, { tint: '#806050' }); k.crates(5, 1.8, 4, 0.5); k.m('gen', 3.5, 0, 2.2);
    k.weather('motes', 120, '#c0e0ff', 12);
    k.vista = { pos: [0, 1.7, 9], at: [0, 1.4, -3] };
  },
};
