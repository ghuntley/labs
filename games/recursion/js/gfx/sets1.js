// Interiors.
import * as THREE from './three.js';
import { N, S, E, W } from './kit.js';
import { room, cool, dayRoom, outdoor } from './looks.js';
import { holoMat } from './fx.js';
import { rng } from '../../core/util.js';

const north = e => e.ry === S;
// A cloud of firing neurons.
export function brain(k, x, y, z, R = 0.8, c = '#ffc060') {
  const r = rng(11), P = [], C = [], col = new THREE.Color(c), n = k.d ? 900 : 300;
  for (let i = 0; i < n; i++) {
    const s = i % 2 ? 1 : -1, a = r() * 6.283, b = Math.acos(r() * 2 - 1), d = 0.75 + r() * 0.25, fold = 1 + 0.08 * Math.sin(a * 9 + b * 7);
    let px = Math.sin(b) * Math.cos(a), py = Math.cos(b), pz = Math.sin(b) * Math.sin(a); if (py < -0.5) py = -0.5 + (py + 0.5) * 0.3;
    P.push((Math.abs(px) * 0.62 * s + s * 0.06) * R * d * fold, py * 0.7 * R * d * fold, pz * R * d * fold);
    const q = r() < 0.15 ? 4 : 0.6 + r(); C.push(col.r * q, col.g * q, col.b * q);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(C, 3));
  const pts = new THREE.Points(g, new THREE.PointsMaterial({ size: R * 0.045, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  const L = []; for (let i = 0; i < n; i += 3) { const j = (i * 7 + 2) % n; const d = Math.hypot(P[i * 3] - P[j * 3], P[i * 3 + 1] - P[j * 3 + 1], P[i * 3 + 2] - P[j * 3 + 2]); if (d < R * 0.5) L.push(P[i * 3], P[i * 3 + 1], P[i * 3 + 2], P[j * 3], P[j * 3 + 1], P[j * 3 + 2]); }
  const lg = new THREE.BufferGeometry(); lg.setAttribute('position', new THREE.Float32BufferAttribute(L, 3));
  pts.add(new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: col, transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })));
  k.add(pts, x, y, z); k.tick((t, dt) => { pts.rotation.y += dt * 0.25; });
  return pts;
}
// Distant city seen from a high window.
function cityView(k, { y = -120, night = true, n = 70, a0 = -Math.PI, a1 = 0, r0 = 80, r1 = 600, h1 = 220, c } = {}) {
  k.skyline(0, 0, r0, r1, n, { a0, a1, y, h0: 40, h1, on: night ? 0.45 : 0, e: 1.6, c: c || (night ? '#22252c' : '#7a8088'), mat: 'facade' });
  k.g.plain(night ? '#0c0c10' : '#4a4c50', 0.9).floor(-900, -900, 900, 900, y, { seg: 1e9 });
  if (night) for (let i = -8; i <= 8; i++) { k.g.glow('#ffb060', 1.2).box(i * 80 - 1, y + 0.5, -800, i * 80 + 1, y + 1, 100, 'y', { seg: 1e9 }).box(-800, y + 0.5, i * 80 - 1, 800, y + 1, i * 80 + 1, 'y', { seg: 1e9 }); }
}
function seaView(k, y = -30, c = '#0c1a22', wave = 0.4) { k.water(-1200, -1200, 1200, 200, y, c, { wave, scale: 0.25 }); }

export const SETS1 = {
  lobby(k) {
    const { g } = k; k.amb = 'hall';
    k.look = room({ env: 'hotel', envI: 0.3, refl: 0, reflK: 0.8, fog: ['#141210', 0.01] });
    k.shell({ floor: ['marble', '#d8d4cc'], wall: ['stone', '#d0c8b8'], ceil: ['plaster', '#8a8478'], trim: '#8a7040', wains: ['marble', '#6a645c', 1.2] });
    g.set('marble', '#4a4440').floor(-1.6, -7, 1.6, 8, 0.006);
    k.counter(2.5, -2, 3.6, 2, 1.1, ['panels', '#ffffff'], ['#d8d4cc', 0.2, 0]);
    k.m('banklamp', 3.1, 1.1, -1.2, W); k.lamp(3, 1.8, -1, '#ffc080', 3, 6); k.monitor(3.2, 1.1, 1, E);
    for (const x of [-3.2, -0.8]) { k.door(x, -8.3, S, { w: 1.5, h: 2.6, c: '#b09050', mat: 'metal', frame: '#6a5428', double: true }); g.glow('#ffc070', 3).box(x - 0.2, 2.85, -8.3, x + 0.2, 2.95, -8.25, 'z'); }
    k.sign(k.atlas.label('THE POE BUILDING', '#d8b060', '#1a1612'), 3, 3, -8.28, 3.2, 0.8, S, 0.6);
    for (const z of [-5, 0, 5]) for (const s of [-1, 1]) { g.set('marble', '#c8c0b0').cbox(s * 6.1, 0, z, 0.6, 6, 0.9); k.sconce(s * 5.8, 2.6, z, s < 0 ? E : W, '#ffc890', 4, 9); }
    for (const z of [-4, 3]) { k.m('chand', 0, 4.2, z, 0, 1.6); k.lamp(0, 4, z, '#ffd8a8', 5, 12); g.plain('#222').rod([0, 5.4, z], [0, 6, z], 0.02); }
    k.m('plant', -5.5, 0, -7.5, 0, 1.4); k.m('plant', 5.5, 0, 7.5, 1, 1.4); k.m('plant', -5.5, 0, 7.5, 2, 1.4);
    k.door(0, 8.3, N, { w: 3, h: 3, c: '#202830', double: true, frame: '#6a5428' });
    // police lights through the entrance
    const a = k.halo(-0.8, 2.2, 8.1, '#ff2010', 1.6, 0.8), b = k.halo(0.8, 2.2, 8.1, '#2040ff', 1.6, 0.8); k.tick(t => { a.visible = (t * 2) % 1 < 0.5; b.visible = !a.visible; });
    // art deco dressing: brass inlay, coffers, a frieze and seating
    g.plain('#a08040', 0.3, 1); for (const x of [-1.65, 1.6]) g.box(x, 0, -7, x + 0.05, 0.01, 8, 'y', { bevel: 0 });
    for (let z = -8; z <= 8; z += 4) g.set('plaster', '#9a9488').box(-6.3, 5.6, z - 0.2, 6.3, 6, z + 0.2, 'Y');
    for (const x of [-3, 3]) g.box(x - 0.2, 5.6, -8.3, x + 0.2, 6, 8.3, 'Y');
    g.plain('#8a7040', 0.35, 1).box(-6.3, 4.6, -8.3, 6.3, 4.7, -8.2, 'z').box(-6.3, 4.9, -8.3, 6.3, 4.95, -8.24, 'z');
    for (const x of [-3.2, -0.8]) { g.plain('#6a5428', 0.35, 1).box(x - 0.5, 3.1, -8.3, x + 0.5, 3.7, -8.25, 'z'); k.sign(k.atlas.clock(9, 40), x, 3.4, -8.24, 0.5, 0.5, S, 0.4, { cut: true }); }
    k.frame(k.atlas.art(1), 3, 1.9, -8.28, 1.6, 1.0, S); k.frame(k.atlas.art(0), -6.28, 2.6, -2.5, 2.4, 1.8, E); k.frame(k.atlas.art(3), -6.28, 2.6, 2.5, 2.4, 1.8, E); k.frame(k.atlas.art(2), 6.28, 2.8, 0, 2.6, 1.8, W);
    for (const z of [-2.5, 2.5]) k.sofa(-5.85, z, E, 2, '#4a2a24', 'leather');
    k.m('plant2', 3.05, 1.1, 1.5, 0, 0.7); k.papers(3.0, 1.1, 0, 3);
    g.plain('#a08040', 0.3, 1).box(2.53, 0.15, -1.9, 2.56, 0.2, 1.9, 'X', { bevel: 0 }).box(2.53, 0.9, -1.9, 2.56, 0.95, 1.9, 'X', { bevel: 0 });
    k.vista = { pos: [-2.2, 1.8, 7.9], at: [1.2, 2.0, -6] };
  },

  poe(k) {
    const { g, r } = k; k.amb = 'office';
    k.sky('atmos', { top: '#06080e', hor: '#2c3040', bot: '#1a1c24', p: [0.8, 0.2, 0, 0] });
    k.look = cool({ env: 'studio', envI: 0.1, fog: ['#1c2030', 0.0035], refl: 0, reflK: 0.3, bg: '#1c2030' });
    k.shell({ floor: ['parquet', '#8a8078'], wall: ['panels', '#a09890'], ceil: ['plaster', '#4a4a50'], trim: '#1a1410', skip: e => north(e) && e.z < -6 });
    k.glazing(-6.3, -6.3, 6.3, -6.3, 3.4, { gap: 2.1 });
    cityView(k, { y: -160, h1: 260, r0: 120 });
    for (let x = -5; x <= 5; x += 5) k.lamp(x, 2, -5, '#7090d0', 3, 8);
    // corridor
    for (let z = 6; z < 14; z += 3) for (const s of [-1, 1]) { k.win(s * 1.6, 1.5, z, 2.2, 2.2, s < 0 ? E : W, '#8090b0', { e: 0.25, on: 0.6 }); }
    for (let z = 6; z < 14; z += 4) k.panelLight(0, 3.4, z, 0.6, 0.6, '#c0d0ff', 1.5, 6, 1.5);
    k.sign(k.atlas.box('EXIT', '#ff3020', '#100404'), 0, 2.8, 14.28, 0.6, 0.2, N, 2);
    k.desk(-3.1, -1.65, 2.2, 1.1, S, 'wood'); k.m('officechair', -3.1, 0, -2.8, S);
    k.m('tablelamp', -3.8, 0.78, -1.8); k.lamp(-3.6, 1.5, -1.4, '#ffc080', 3.5, 7); k.papers(-2.8, 0.78, -1.5, 3); k.m('binder', -3.1, 0.78, -1.4, 0.2);
    k.m('ctable2', 3, 0, 0.5, 0.6); k.m('mug', 2.8, 0.52, 0.5); k.m('mug', 3.3, 0.52, 0.3, 2); k.decal(k.atlas.paper(1), 3.05, 0.53, 0.7, 0.21, 0.28);
    k.m('sofa', 4.6, 0, 1.6, W - 0.6); k.m('lounge', 3.4, 0, -1.2, -0.3);
    k.rug(3.2, 0.5, 3, 4, 1);
    // wet bar
    k.counter(5.5, -4, 6.3, -1, 1.0, ['wood', '#c0a090']);
    k.sign(k.atlas.bottles(), 6.28, 1.8, -2.5, 3, 1.1, W, 0.5); for (let i = 0; i < 5; i++) k.m('bottle', 5.9, 1.0, -3.6 + i * 0.3 + r() * 0.1, r() * 6, 1, { tint: '#ffb060' });
    k.m('tumbler', 5.7, 1.0, -2); k.lamp(5.3, 1.8, -2.5, '#ffa050', 2.5, 5);
    // aquarium
    g.plain('#15151a', 0.4, 0.3).box(-6.3, 0, 1, -5.3, 0.7, 3.8, 'y').box(-6.3, 2.1, 1, -5.3, 2.25, 3.8, '');
    g.glow('#1060a0', 0.9).panel(-6.25, 1.4, 2.4, 2.8, 1.4, E); g.set('sand', '#8090a0').floor(-6.25, 1, -5.3, 3.8, 0.72);
    g.set('glass', '#4080c0').box(-6.3, 0.7, 1, -5.3, 2.1, 3.8, 'xyY'); k.m('rock2', -5.8, 0.72, 1.6, 0, 0.5); k.m('rock2', -5.9, 0.72, 3.2, 1, 0.4);
    const sh = k.obj('shark', -5.8, 1.4, 2.4, 0, 0.7); k.tick(t => { const a = t * 0.5; sh.position.set(-5.8 + Math.cos(a) * 0.2, 1.4 + Math.sin(t) * 0.1, 2.4 + Math.sin(a) * 0.8); sh.rotation.y = Math.atan2(-Math.sin(a) * 0.2, Math.cos(a) * 0.8); });
    k.lamp(-4.6, 1.5, 2.4, '#3090ff', 4, 7);
    k.shelf(-6.3, -3, E, 3, 2.6); k.frame(k.atlas.art(2), 6.28, 1.8, 2.2, 1.8, 1.4, W, '#222');
    k.m('plant', 5.7, 0, -5.7, 0, 1.3); k.m('plant', -5.7, 0, -5.7, 1, 1.3);
    k.lamp(0, 3, 0, '#8090c0', 1.5, 10);
    k.layer('echo', g => { k.photos(-6.2, 1.7, -0.5, E, 3, { n: 3 }); g.set('fabric', '#c0a080').cbox(-1.5, 0, -4.5, 0.5, 0.5, 0.5); k.m('rocker', -1.8, 0, -3.6, 0.8); });
    k.vista = { pos: [2.5, 1.6, 3.5], at: [-0.5, 1.4, -6] };
  },

  home(k) {
    const { g, r, v } = k; k.amb = 'home';
    const V = {
      dawn: { wall: ['plaster', '#a8a090'], floor: ['floorw', '#b0a090'], view: 'dawn', lc: '#ffb090', cab: '#c8c0b0', sofa: '#6a7060' },
      jersey: { wall: ['plaster', '#a89880'], floor: ['floorw', '#c0a080'], view: 'night', lc: '#6070a0', cab: '#8a6a48', sofa: '#7a5a48', night: 1 },
      morning: { wall: ['plaster', '#c8b8a0'], floor: ['floorw', '#d0b090'], view: 'day', lc: '#fff0d8', cab: '#8a6a48', sofa: '#7a5a48', day: 1 },
      farm: { wall: ['panels', '#e0c8a8'], floor: ['carpet', '#7a6450'], view: 'dusk', lc: '#ff9860', cab: '#a88850', sofa: '#8a6a30' },
      maine: { wall: ['plaster', '#b8c0c0'], floor: ['floorw', '#a89888'], view: 'sea', lc: '#d0e0f0', cab: '#5a6a70', sofa: '#4a5a68', day: 1 },
    }[v] || {};
    const p = { wall: ['plaster', '#a8a090'], floor: ['floorw', '#b0a090'], view: 'day', lc: '#fff0d8', cab: '#c8c0b0', sofa: '#6a7060', ...V };
    k.look = p.day ? dayRoom() : room({ envI: p.night ? 0.15 : 0.3 });
    k.shell({ floor: p.floor, wall: p.wall, ceil: ['plaster', '#b0aca4'], trim: '#d8d4cc' });
    k.view(p.view, 0.2, 1.5, -4.8, 2.2, 1.5, S, { e: p.night ? 0.8 : 1.6, light: p.lc, i: p.night ? 1.5 : 6, curtain: '#8a7a68', cols: 3 });
    if (!p.night) k.lamp(0, 2.2, 1, p.lc, 2.5, 10);
    k.kitchen(2.2, 5.0, -4.8, p.cab); k.m('fridge', 5.4, 0, -4.4, S); k.panelLight(3.6, 2.8, -3.6, 0.8, 0.3, '#ffe0b0', 3, 6, 2);
    g.plain(p.cab, 0.5).box(5.2, 0, -3.9, 5.8, 0.9, -1.6, 'yX'); g.plain('#3a3a3c', 0.3).box(5.15, 0.9, -3.9, 5.8, 0.94, -1.6, 'X'); k.m('vase', 5.5, 0.94, -2.5);
    // desk
    k.desk(-3.5, -4.3, 2, 0.8, N, v === 'farm' ? 'oak' : 'wood'); k.tlamp(-4.2, 0.78, -4.4); k.papers(-3.4, 0.78, -4.2, 5); k.m('books', -2.9, 0.78, -4.55);
    if (v === 'dawn' || v === 'maine') k.m('laptop', -3.5, 0.78, -4.4, S);
    // table
    g.set('oak').cyl(2.6, 0.72, 1.2, 0.7, 0.05, 24, 0.7, 2); g.set('wood').cyl(2.6, 0, 1.2, 0.08, 0.72, 10).cyl(2.6, 0, 1.2, 0.35, 0.05, 16);
    k.chair(3.5, 1.2, W, 0, 'chair'); k.chair(2.6, 2.15, N, 0, 'chair'); k.chair(2.6, 0.25, S, 0, 'chair'); k.m('mug', 2.4, 0.77, 1.1); k.m('mug', 2.9, 0.77, 1.4, 2);
    k.hangLamp(2.6, 2.0, 1.2, 2.8, '#ffc890', 3.5, 7);
    // living
    k.rug(-2.2, -0.6, 3, 3.6, v === 'farm' ? 2 : 0);
    k.m('recliner', -2.2, 0, 0.6, N); k.seat(-2.2, 0.55, 0.02);
    if (v === 'jersey' || v === 'morning' || v === 'farm') {
      g.set('wood').cbox(-0.9, 0, -2.6, 1.0, 0.6, 0.5);
      k.m('tv', -0.9, 0.6, -2.6, -0.5, 1.3); k.sign(k.atlas.ballgame(), -0.9 - 0.14, 0.92, -2.6 + 0.27, 0.5, 0.38, -0.5, 1.5);
      if (p.night) k.lamp(-1.4, 1.2, -1.8, '#80a0ff', 3, 6);
      k.m('couch', -4.9, 0, -1.2, E, 1, { tint: p.sofa });
    } else if (v === 'maine') {
      g.set('wood').box(-5.8, 0.8, -2.8, -5.74, 2.3, 0.4, 'x'); k.sign(k.atlas.chalk('What is the radius of a memory?'), -5.73, 1.55, -1.2, 3, 1.35, E, 0.15);
      k.glowSign(k.atlas.scrawl('r(memory) = ?'), 0.2, 1.7, -4.7, 1.8, 0.45, S, 0.8);
      k.shelf(-5.8, 0.9, E, 0.9, 2.2, 1); k.m('armchair', -1.2, 0, -3.9, 0.4);
    } else { k.m('couch', -4.9, 0, -1.2, E, 1, { tint: p.sofa }); k.frame(k.atlas.art(3), -5.78, 1.7, -1.2, 1.4, 1.1, E, '#333'); }
    k.flamp(-3.3, 0.9, p.day ? 1 : 3.5);
    // sideboard, door, mirror, hall
    g.set('wood').box(-5.8, 0, 1.6, -5.1, 0.85, 3.1, 'yx'); k.m('binder', -5.4, 0.85, 2.3, 1.4, 1.2); k.m('frame', -5.6, 0.85, 2.8, E);
    k.door(-0.8, 4.8, N, { c: '#8a6a50', mat: 'wood', frame: '#d8d4cc' });
    g.plain('#6a5428', 0.4, 0.8).box(-4.0, 0.7, 4.74, -3.2, 2.1, 4.8, 'Z'); g.chrome('#c0c8d0', 0.05).panel(-3.6, 1.4, 4.73, 0.7, 1.3, N);
    k.door(5.8, -0.2, W, { c: '#c8c0b0', mat: 'oak', frame: '#d8d4cc' });
    k.m('side', 5.4, 0, 3.4, W); g.plain('#d8d0c0', 0.4).cbox(5.4, 0.55, 3.4, 0.2, 0.08, 0.22); g.cbox(5.4, 0.63, 3.4, 0.06, 0.05, 0.24);
    if (v === 'dawn') { for (let i = 0; i < 9; i++) g.set('fabric', r.pick(['#4a5a7a', '#8a8a80', '#7a4a4a', '#c8c8c0'])).sphere(-2.4 + r.range(-0.4, 0.4), 0.08, 2.6 + r.range(-0.4, 0.4), 0.25, 8, 0.4); g.plain('#d8d8d0', 0.6).cyl(-2.9, 0, 3.3, 0.25, 0.5, 12, 0.3); }
    else k.m('plant', -2.6, 0, 4.2, 0, 1.1);
    if (v !== 'maine') k.photos(-5.78, 1.6, v === 'dawn' ? 2.3 : -1.2, E, 4, { n: 3, i: v === 'farm' ? 1 : 0 });
    if (v === 'jersey' || v === 'morning') { k.m('case', 5.4, 0, 1.5, 1.5); }
    k.layer('echo', g => { for (let i = 0; i < 5; i++) k.m('box', 3.6 + (i % 3) * 0.45, i > 2 ? 0.34 : 0, -1.5 - (i % 2) * 0.3, i); k.photos(1.9, 1.6, 4.78, N, 3, { gray: true, n: 1 }); });
    k.lamp(-1, 2.5, 2.5, '#ffd8b0', p.night ? 1.5 : 2, 8);
    k.vista = { pos: [0.8, 1.5, 4.2], at: [-1, 1.2, -4] };
  },

  office(k) {
    const { g, r } = k; k.amb = 'office'; k.look = cool({ envI: 0.25, fog: ['#0a1018', 0.008] });
    k.shell({ floor: ['lino', '#8a8c88'], wall: ['cinder', '#a8aca8'], ceil: ['ceiling', '#a0a0a0'] });
    k.panelLight(0, 2.8, 0, 1.2, 0.6, '#e0f0ff', 4, 8); k.panelLight(0, 2.8, -2.2, 1.2, 0.6, '#e0f0ff', 2.5, 6);
    k.m('desk', 0, 0, -1.2, N, [1, 1, 0.85]); k.m('officechair', -0.9, 0, -2.4, 0.6);
    k.monitor(0.4, 0.79, -1.1, N, k.atlas.neurons('#60ff90')); k.monitor(-0.3, 0.79, -1.1, N + 0.2, k.atlas.scan(1)); k.papers(-0.6, 0.79, -1.3, 2); k.m('mug', 0.8, 0.79, -1.4);
    k.lamp(0.2, 1.3, -1.6, '#60ffa0', 1.5, 4);
    for (let i = 0; i < 12; i++) k.m('box', -2.9 + r.range(-0.1, 0.2), (i % 3) * 0.34, -3 + Math.floor(i / 3) * 0.8, r.range(-0.2, 0.2));
    k.m('files', -3.1, 0, 1.5, E); k.m('files', -3.1, 0, 2.1, E);
    for (let i = 0; i < 6; i++) k.sign(k.atlas.scan(i % 2), 3.48, 1.3 + (i % 2) * 0.6, -2.2 + Math.floor(i / 2) * 0.8, 0.7, 0.52, W, 0.5);
    k.sign(k.atlas.board(1, 'ENGRAM  /  PHASE II'), 0, 1.6, -3.48, 2.4, 1.5, S, 0.1);
    k.door(1.5, 3.5, N, { c: '#6a7078', light: '#40ff80' }); k.m('scope', 3.1, 0.8, 1.8, W); k.table(3.1, 1.8, 1.4, 0.6, 0.8, 'metal', '#888', E);
    k.vista = { pos: [-2, 1.7, 3], at: [0.5, 1.2, -2] };
  },

  bar(k) {
    const { g, r, v } = k; k.amb = 'bar';
    const p = {
      dive: { wall: ['brick', '#a09088'], floor: ['floorw', '#807068'], neon: "ISAAC'S", nc: '#ff3020', seat: '#6a1a18', lc: '#ffb070' },
      tavern: { wall: ['planks', '#c0a888'], floor: ['planks', '#a09080'], neon: 'HAINES JUNCTION', nc: '#ffb040', seat: '#4a3020', lc: '#ffc080', view: 'snow' },
      chic: { wall: ['plaster', '#3a4a48'], floor: ['terrazzo', '#a0a0a0'], neon: 'LUMEN', nc: '#ff80a0', seat: '#2a5a50', lc: '#ffc8a0' },
      noho: { wall: ['brick', '#d0c0b0'], floor: ['floorw', '#c0b0a0'], neon: 'BOND ST', nc: '#ffd080', seat: '#5a4030', lc: '#fff0e0', day: 1 },
      kettle: { wall: ['panels', '#e0c8b0'], floor: ['floorw', '#b09880'], neon: "MONK'S KETTLE", nc: '#ffb050', seat: '#3a2a20', lc: '#ffb870' },
    }[v] || { wall: ['brick', '#a09088'], floor: ['floorw', '#807068'], neon: 'BAR', nc: '#ff3020', seat: '#6a1a18', lc: '#ffb070' };
    k.look = p.day ? dayRoom() : room({ env: 'bar', envI: 0.3, refl: 0, reflK: 0.4 });
    k.shell({ floor: p.floor, wall: p.wall, ceil: ['wood', '#807060'], wains: ['panels', '#c0a890', 1.1] });
    k.counter(-4.5, -3.6, 4.5, -2.9, 1.05, ['panels', '#e0c0a0'], ['#2a1a10', 0.15, 0]);
    g.chrome('#b08a48').rod([-4.5, 0.2, -2.75], [4.5, 0.2, -2.75], 0.03);
    g.set('wood').box(-4.5, 0, -5.3, 4.5, 1.0, -4.9, 'yz');
    for (const x of [-2.4, 2.4]) k.sign(k.atlas.bottles(), x, 1.75, -5.28, 4, 1.5, S, p.day ? 0.4 : 0.9);
    for (let i = 0; i < (k.d ? 16 : 6); i++) k.m('bottle', r.range(-4.2, 4.2), 1.0, -5.1, r() * 6, 1, { tint: r.pick(['#ffffff', '#ffb060', '#c08060']) });
    k.lamp(-2.4, 1.8, -4.4, '#ffa050', 3, 6); k.lamp(2.4, 1.8, -4.4, '#ffa050', 3, 6);
    for (let x = -4.2; x <= 4.3; x += 1.2) { k.stool(x, -2.3, 0.62, p.seat); k.seat(x, -2.3, 0.22, true); }
    for (const x of [-3, -1, 1, 3]) k.hangLamp(x, 2.3, -3.2, 3.2, p.lc, 3, 6);
    k.m('tumbler', -0.5, 1.05, -3.1); k.m('tumbler', 0.6, 1.05, -3.1); k.m('tumbler', 1.7, 1.05, -3.15);
    if (v === 'kettle') { k.m('laptop', 0.95, 1.05, -3.2, -0.3); k.lamp(0, 2.3, -1.2, '#ffc890', 2.5, 6); }
    k.neon(p.neon, p.nc, -6.2, 2.2, 0.5, 0.6, E, { light: p.day ? 0 : 4 });
    k.spots.screen = k.tv(0, 2.6, -5.2, 1.1, S, k.atlas.news(v === 'dive' ? 'FMS CASES RISE' : 'EVENING NEWS'));
    for (const [x, z] of [[-4, 2], [3.8, 2.2]]) { k.m('bartable', x, 0, z, r() * 6); k.extra(x - 0.75, z, E, 'talk'); k.extra(x + 0.75, z + 0.1, W, 'idle2'); }
    if (v === 'tavern') { k.view('snow', 6.3, 1.8, 0, 3, 1.4, W, { e: 1.3, light: '#c0d0ff', i: 4, frame: '#3a2a1a' }); k.m('keg', 5.5, 0, -4.5); k.m('keg', 5.6, 0, -3.7); k.m('bull', 0, 2.6, 5.1, N, 2); }
    else if (p.day) { k.view('day', 6.3, 1.7, 0, 5, 1.8, W, { e: 1.8, light: '#fff0e0', i: 7, cols: 4, frame: '#222' }); k.lamp(0, 2.5, 2, '#fff0e0', 3, 10); }
    else { k.m('darts', 6.27, 1.5, 0, W); k.frame(k.atlas.art(1), 6.28, 1.8, 3, 1, 0.8, W); k.frame(k.atlas.art(0), 6.28, 1.8, -2.5, 1.2, 1, W); k.sconce(6.3, 2.2, 1.5, W); }
    k.extra(-3, -2.3, N, 'sit', { lift: 0.22 }); k.extra(4.2, -2.3, N, 'sit', { lift: 0.22 });
    if (v !== 'tavern') k.extra(-3.6, -4.3, S, 'work');
    k.door(0, 5.3, N, { mat: 'wood', c: '#a08060' }); k.lamp(0, 2.6, 2.5, p.lc, 3.5, 10); k.lamp(-3.5, 2.4, 2, p.lc, 2.5, 7); k.lamp(3.5, 2.4, 2, p.lc, 2.5, 7);
    for (const z of [-1.5, 3.8]) { k.frame(k.atlas.photo(z > 0 ? 2 : 5, { n: 3 }), -6.28, 1.8, z, 0.9, 0.68, E, '#2a1c10'); }
    for (const x of [-3.5, 3.5]) k.frame(k.atlas.art(x > 0 ? 3 : 2), x, 1.9, 5.28, 1.4, 1.1, N);
    k.vista = { pos: [-3, 1.6, 4], at: [0.5, 1.3, -3] };
    // two people side by side at the bar, seen across the counter and along it
    k.twoShot = { x: 0, z: -2.3, shots: [{ pos: [0.2, 1.75, -4.5], at: [0, 1.35, -2.3], fov: 36 }, { pos: [-3.0, 1.6, -1.2], at: [0, 1.3, -2.4], fov: 40 }, { pos: [2.8, 1.7, -4.3], at: [0, 1.3, -2.3], fov: 40 }] };
  },

  flat(k) {
    const { g, r, v } = k; k.amb = 'home';
    const q = v === 'queens', st = v === 'studio';
    k.look = q ? dayRoom() : st ? room({ envI: 0.25 }) : cool({ env: 'home', envI: 0.1 });
    k.shell({ floor: ['floorw', q ? '#c0a080' : '#908880'], wall: st ? ['brick', '#e0d0c8'] : ['plaster', q ? '#b8a890' : '#70788a'], ceil: ['plaster', '#909090'], trim: '#c8c4bc' });
    k.view(q ? 'snow' : 'city', 0.5, 1.5, -3.8, 2.4, 1.6, S, { e: q ? 1.6 : 1.2, light: q ? '#e0e8ff' : '#6080d0', i: q ? 6 : 4, curtain: q ? '#8a5a4a' : '#3a4050', cols: 3 });
    k.m('couch', -3.6, 0, -0.2, E, 1, { tint: q ? '#a08060' : st ? '#c0a060' : '#7080a0' }); k.seat(-3.5, -0.2, 0.02);
    k.shelf(-2.8, -3.8, S, 2.4, 2.2, 2);
    k.rug(-1.5, 0, 2.4, 3, q ? 0 : 1);
    k.rtable(1.5, -0.5, 0.5, 0.74, q ? '#6a4a30' : '#c8c4bc'); k.sitAt('seatA'); k.sitAt('seatB');
    if (q) { k.m('chess', 1.5, 0.74, -0.5, E); k.lamp(1.5, 2.4, -0.5, '#ffe8d0', 3, 8); k.photos(4.28, 1.6, 0.5, W, 4, { n: 3 }); k.m('rocker', 3.6, 0, -2.8, -2.2); }
    else if (st) {
      k.m('bike', 3.95, 0, -2.4, 0.1); k.m('drawers', 4.0, 0, 0.2, W);
      k.flamp(-3.8, 1.6, 4); k.tlamp(1.5, 0.74, -0.5, 2.5); k.m('plant', 2.4, 0, -3.4); k.frame(k.atlas.art(2), -4.28, 1.7, -0.2, 1.4, 1.1, E, '#222');
      for (let i = 0; i < 20; i++) g.glow('#ffc070', 4).sphere(-4 + i * 0.42, 2.5 - Math.sin(i / 19 * 3.14) * 0.3, -3.7, 0.03, 6);
      k.lamp(2, 2.3, 1.5, '#ffc890', 2.5, 7);
    } else {
      k.sign(k.atlas.digital('4:15'), 1.5, 0.82, -0.5, 0.24, 0.1, W, 3); g.plain('#111').cbox(1.55, 0.74, -0.5, 0.1, 0.14, 0.28); k.lamp(1.2, 1.2, -0.5, '#ff3020', 0.25, 2, { noReal: true });
      k.frame(k.atlas.art(3), 4.28, 1.6, 0.5, 1.4, 1.1, W, '#222'); k.lamp(-1, 2.4, 1, '#6070a0', 2.5, 9); k.m('plant', 3.7, 0, -3.2);
    }
    k.door(0.5, 3.8, N, { mat: 'wood', c: '#a08870', frame: '#c8c4bc' });
    k.vista = { pos: [3, 1.6, 3], at: [-2, 1.1, -1.5] };
  },

  lab(k) {
    const { g, r, v } = k; k.amb = 'lab';
    const p = {
      rig: { floor: ['polish', '#8a9098'], wall: ['concrete', '#b0b8c0'], c: '#50c0ff', chair: 'memchair' },
      pod: { floor: ['polish', '#707880'], wall: ['concrete', '#9098a0'], c: '#ff6040', chair: 'memchair', pod: 1 },
      meet: { floor: ['polish', '#8a9098'], wall: ['concrete', '#a0a8b0'], c: '#50c0ff', chair: 'memchair', table: 1 },
      hotel: { floor: ['marble', '#3a3a40'], wall: ['panels', '#807068'], c: '#ffb050', chair: 'darkchair', pod: 1, dark: 1 },
      darpa: { floor: ['polish', '#606870'], wall: ['concrete', '#6a7078'], c: '#40e0c0', chair: 'memchair', pod: 1 },
      council: { floor: ['carpet', '#3a4048'], wall: ['walnut', '#a0a0a0'], c: '#60a0ff', chair: null, table: 1 },
      bunker: { floor: ['cfloor', '#706860'], wall: ['grime', '#a09890'], c: '#ff9040', chair: 'darkchair', pod: 1, dark: 1 },
      ice: { floor: ['polish', '#607080'], wall: ['concrete', '#8098b0'], c: '#80d0ff', chair: 'memchair', pod: 1, dark: 1 },
    }[v] || { floor: ['polish', '#8a9098'], wall: ['concrete', '#b0b8c0'], c: '#50c0ff', chair: 'memchair' };
    k.look = cool({ envI: p.dark ? 0.1 : 0.3, refl: 0, reflK: 0.6, rim: [p.c, 0.5] });
    k.shell({ floor: p.floor, wall: p.wall, ceil: ['concrete', '#50555c'] });
    for (let x = -6; x <= 6; x += 3) g.set('metal', '#40444a').box(x - 0.15, 3.7, -7.3, x + 0.15, 4, 7.3, 'Y');
    k.pipes([-8, 3.6, 6.5], [8, 3.6, 6.5], 3);
    for (const x of [-4.5, 4.5]) for (const z of [-4, 1, 5]) k.panelLight(x, 4, z, 0.3, 2.4, v === 'hotel' || v === 'bunker' ? '#ffd0a0' : '#d8e8ff', p.dark ? 2 : 4, 9, p.dark ? 1.5 : 3);
    // the great screen
    k.spots.screen = k.tv(-1, 2.2, -7.2, 4.4, S, v === 'council' ? k.atlas.world() : k.atlas.neurons(p.c), 1.6);
    k.lamp(-1, 2, -5.8, p.c, 4, 9);
    if (p.chair) {
      g.plain('#2a2e34', 0.3, 0.6).cyl(0, 0, -2, 1.7, 0.06, 40); g.glow(p.c, 3).lathe(0, 0.06, -2, [[1.7, 0], [1.7, 0.02], [1.64, 0.02]], 48);
      k.m(p.chair, 0, 0.06, -2, S); k.lift(-1, -3, 1, -1, 0.06);
      g.plain('#2a2e34', 0.3, 0.7).lathe(0, 3.2, -2, [[1.2, 0], [1.4, 0.1], [1.4, 0.3], [1.2, 0.4], [1.2, 0]], 40); g.glow(p.c, 5).lathe(0, 3.19, -2, [[1.25, 0], [1.35, 0]], 40);
      for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.78; g.plain('#333', 0.4, 0.8).rod([Math.cos(a) * 1.3, 3.5, -2 + Math.sin(a) * 1.3], [Math.cos(a) * 1.3, 4, -2 + Math.sin(a) * 1.3], 0.03); }
      k.lamp(0, 3, -1.5, p.c, 5, 8); k.shaft(0, 3.2, -2, p.c, 1.6, 3.2, 0.08, 1.2);
      k.spots.holo = brain(k, 0, 2.45, -2, 0.55, p.c); k.spots.holo.visible = v !== 'rig';
      k.spots.chair = [0, 1.2, -2.4];
    } else { g.plain('#20242a', 0.3, 0.5).cyl(0, 0, -2, 1.0, 0.9, 32); brain(k, 0, 1.8, -2, 0.8, p.c); k.lamp(0, 2, -2, p.c, 4, 8); }
    if (p.pod) { k.m('pod', 4.5, 0, -3.5, -0.8); k.lamp(3.6, 2.2, -2.4, '#60c8ff', 3, 6); if (v === 'pod') k.glazing(2.4, -7, 2.4, -4.6, 3.2); }
    else if (v !== 'council') { k.m('quantum', 4, 0, -3.8); k.m('quantum', 5.6, 0, -3.2, 1); k.lamp(4.5, 1.8, -2.5, '#ffc060', 3, 6); }
    else { k.m('server', 7.6, 0, -5, W); k.m('server', 7.6, 0, -4.2, W); k.tv(8.2, 2, -1.8, 2.6, W, k.atlas.news('SPECIAL REPORT')); }
    // consoles
    k.station(-5.3, 2.95, S, p.c); k.station(-3.75, 2.95, S, p.c);
    // work bays
    k.station(-7.8, -4, E, p.c); k.station(-7.8, -2, E, p.c); k.m('officechair', -7, 0, -4.3, W);
    k.table(-3.9, -6.9, 1.6, 0.7, 0.9, 'metal', '#a0a8b0'); k.m('scope', -4.2, 0.9, -6.9); k.monitor(-3.5, 0.9, -7, S, k.atlas.scan(1));
    for (let i = 0; i < 3; i++) k.m('server', 7.75, 0, 0.2 + i * 0.7, W);
    k.table(2.2, -6.9, 1.6, 0.7, 0.9, 'metal', '#a0a8b0'); k.monitor(1.9, 0.9, -7, S, k.atlas.data(2, p.c)); k.monitor(2.6, 0.9, -7, S, k.atlas.data(1, p.c));
    for (let i = 0; i < 3; i++) k.m('server', -7.75, 0, 5 + i * 0.7, E);
    k.strip(-8.25, 0.1, -7, -8.25, 7, p.c, 2); k.strip(8.25, 0.1, -7, 8.25, 7, p.c, 2);
    if (p.table) {
      g.plain(v === 'council' ? '#3a2a20' : '#d0d4d8', 0.25).cyl(4, 0.72, 3, 1.15, 0.06, 36, 1.15, 2); g.plain('#222', 0.4, 0.7).cyl(4, 0, 3, 0.3, 0.72, 16);
      for (const m of ['seatA', 'seatB', 'seatC', 'seatD']) k.sitAt(m, 'officechair');
      k.papers(4, 0.78, 3, 5); k.m('mug', 3.5, 0.78, 3.2); k.lamp(4, 3, 3, '#ffe8d0', 4, 7);
      if (v === 'council') k.sign(k.atlas.board(1, 'GROUND RULES'), 8.28, 1.8, 4.5, 2.6, 1.6, W, 0.2);
    } else { k.m('tcart', 4, 0, 3, 0.5); k.m('medbox', 4, 0.96, 3, 0.5); }
    if (v === 'bunker') { k.m('hatch', 2, 0, 7.2, N); k.m('gen', -6, 0, 6.5); k.crates(6.5, 6, 5); }
    else k.door(2, 7.3, N, { w: 1.6, double: true, c: '#707880', light: p.c });
    if (v === 'ice') { k.weather('motes', 200, '#a0d0ff', 14); k.sign(k.atlas.digital('121', '#80d0ff'), 5.5, 2.6, -7.28, 1.4, 0.6, S, 2); }
    if (v === 'rig') { k.extra(-7, -2, W, 'work', { body: 'tech' }); k.extra(2.4, -6.2, N, 'work', { body: 'civ3' }); k.sign(k.atlas.label('FAWKES STATION', '#c0d8f0', '#101820'), 5.8, 2.8, -7.28, 2.8, 0.7, S, 0.8); }
    k.vista = { pos: [3.2, 1.5, 2.2], at: [0, 1.1, -2.2] };
  },

  suite(k) {
    const { g, r, v } = k; k.amb = 'room';
    const sea = ['night', 'day', 'storm', 'moon'].includes(v), mont = v === 'montauk', city = v.startsWith('sutton') || v === 'collapse';
    const day = v === 'day' || v === 'sutton' || v === 'collapse';
    const sky = { night: 'night', montauk: 'night', day: 'day', storm: 'storm', moon: 'night', sutton: 'day', suttonnight: 'city', collapse: 'doom' }[v] || 'night';
    outdoor(k, sky, v === 'moon' ? { sky: { dir: [0.3, 0.25, -1], sk: 1.5, stars: 1, cl: 0.1 } } : {}); k.open = false;
    const out = k.look;
    k.look = day ? dayRoom({ env: out.env, envI: 0.5, fog: out.fog, bg: out.bg, sun: [out.sun[0], 2.2, [0.3, 0.6, -1]], win: 0.3 }) : room({ env: 'hotel', envI: 0.2, fog: [out.fog[0], Math.min(out.fog[1], 0.004)], bg: out.bg, refl: 0, reflK: 0.4 });
    k.shell({ floor: [mont ? 'floorw' : 'parquet', '#b0a090'], wall: [mont ? 'rstone' : 'plaster', mont ? '#c0b8b0' : '#8a847c'], ceil: ['plaster', '#8a8884'], trim: '#2a2420', skip: north });
    k.glazing(-6.3, -4.8, 6.3, -4.8, 3.2, { gap: 2.1 });
    if (sea || mont) { seaView(k, mont ? -15 : -30, day ? '#1a3a4a' : '#060c14', v === 'storm' ? 0.9 : 0.4); if (mont) { g.set('rock', '#404448').grid(-80, -40, 80, -6, 30, 10, (x, z) => -6 - (-6 - z) * 0.6 + Math.sin(x * 0.3) * 1.5); } }
    if (city) {
      k.water(-1200, -1200, 1200, 0, -60, '#1a2a34', { wave: 0.3, scale: 0.3 });
      k.m('bridge', 30, -60, -330, 0.35, 0.7, { tint: v === 'collapse' ? '#806050' : '#ffffff' });
      k.skyline(0, -500, 150, 500, 60, { a0: -3.1, a1: 0, y: -60, h0: 30, h1: 160, on: day ? 0 : 0.5, c: day ? '#70767e' : '#22252c', mat: 'facade' });
      if (v === 'collapse') { for (let i = 0; i < 6; i++) { k.halo(-20 + i * 14, -28 + (i % 3) * 3, -312 - i * 5, '#ff6020', 40, 2); } k.lamp(0, 2, -3.5, '#ff7030', 5, 10); }
    }
    if (v === 'storm') { const f = k.halo(0, 30, -200, '#c0d0ff', 300, 1); k.tick(t => { f.visible = (t % 7) < 0.12 || ((t % 7) > 0.25 && (t % 7) < 0.32); }); }
    if (!day) for (const x of [-3, 3]) k.lamp(x, 2, -3.8, '#6080c0', 2.5, 7); else k.lamp(0, 2.2, -3, '#f0f0ff', 4, 10);
    // table and chairs
    if (v === 'night' || v === 'storm') { k.m('dintable', 0, 0, -1, 0, 0.85); k.lamp(0, 1.4, -1, '#ffb060', 2.5, 5); }
    else { k.rtable(0, -1, 0.6, 0.76, '#3a2a20'); k.m('bottle', 0.1, 0.76, -1.1); k.m('tumbler', -0.2, 0.76, -0.9); }
    k.sitAt('seatA', mont ? 'armchair' : 'chair'); k.sitAt('seatB', mont ? 'armchair' : 'chair');
    k.hangLamp(0, 2.4, -1, 3.2, '#ffc890', day ? 1 : 3.5, 8);
    k.rug(0, -1, 3.6, 3.6, 1);
    // fireplace on the west wall
    k.m('fireplace', -5.95, 0, 0, E); k.flames.push([-5.9, 0.25, 0, 0.5]); k.lamp(-5, 0.8, 0, '#ff8030', 4, 8);
    g.set(mont ? 'rstone' : 'plaster', mont ? '#c0b8b0' : '#7a746c').box(-6.3, 1.3, -0.9, -6.0, 3.2, 0.9, 'xyY');
    for (let i = 0; i < 4; i++) k.frame(k.atlas.photo(i, { n: 2 }), -5.98, 1.5, -0.75 + i * 0.5, 0.3, 0.23, E, '#6a5428');
    k.shelf(-6.3, 3.2, E, 2.2, 2.4, 1);
    k.m('couch', -2.5, 0, 2.5, N, 1, { tint: '#a09888' });
    // tv and clock on the east wall
    k.m('cab', 6, 0, 0.5, W); k.spots.screen = k.tv(6.2, 1.6, 0.5, 1.8, W, city ? k.atlas.news(v === 'collapse' ? 'EMERGENCY' : 'FMS: WHAT WE KNOW') : k.atlas.data(0, '#80c0ff'));
    k.lamp(5.2, 1.6, 0.5, '#80a0ff', 1.5, 5);
    k.sign(k.atlas.clock(10, 5), 6.28, 2.0, -2.8, 0.6, 0.6, W, 0.3, { cut: true });
    k.m('cam', -2.5, 2.8, -4.6, 0.4, 1.5); g.glow('#ff2010', 5, 0.5).sphere(-2.45, 2.85, -4.4, 0.02, 6);
    k.door(3, 4.8, N, { mat: 'walnut', c: '#ffffff', frame: '#2a2420' });
    k.flamp(5.6, 3.8, day ? 0.5 : 3); k.m('plant', -5.7, 0, -4.2, 0, 1.3); k.frame(k.atlas.art(0), -1.5, 1.7, 4.78, 1.8, 1.4, N);
    k.layer('echo', g => { k.photos(-6.28, 1.6, -3, E, 3, { n: 3, i: 2 }); g.set('fabric', '#c04030').sphere(2.2, 0.15, -4.3, 0.15, 12); k.m('case', 1.2, 0, -2.2, 0.4); });
    k.vista = { pos: [3.5, 1.6, 3.8], at: [-1, 1.3, -4] };
  },

  precinct(k) {
    const { g, r, v } = k, chaos = v === 'chaos'; k.amb = 'precinct';
    k.look = chaos ? cool({ rim: ['#ff6040', 0.5], envI: 0.2 }) : dayRoom({ env: 'studio', envI: 0.4 });
    k.shell({ floor: ['lino', '#7a7c78'], wall: ['plaster', '#8a9488'], ceil: ['ceiling', '#a0a0a0'], wains: ['plaster', '#4a5a50', 1.1] });
    for (const x of [-4, 0, 4]) for (const z of [-2.5, 1, 4]) k.panelLight(x, 3, z, 1.2, 0.6, chaos ? '#ffd0c0' : '#e8f4ff', 3, 7);
    for (const b of k.L.blocks.slice(0, 5)) {
      const x = (b[0] + b[2]) / 2, z = (b[1] + b[3]) / 2; k.m('desk', x, 0, z, S, [1, 1, 0.85]);
      k.monitor(x - 0.3, 0.79, z - 0.15, S, k.atlas.screen(x === 0 && z < 0 ? ['NYPD RECORDS', 'CASE 03-1182', 'BEHRMAN, F.', 'STATUS: CLOSED'] : ['SEARCH', '> _'], '#80ff90', { key: x + '' + (z < 0) }));
      k.papers(x + 0.4, 0.79, z, 4); k.m('mug', x + 0.7, 0.79, z + 0.2); k.m('officechair', x + 0.9, 0, z + 0.9, N + 0.6);
    }
    for (let x = -5.8; x < 6; x += 0.5) k.m('files', x, 0, -4.9, S);
    k.sign(k.atlas.board(0, 'FMS'), -6.28, 1.7, 0.5, 2.8, 1.7, E, 0.15); k.sign(k.atlas.board(1, 'MISSING'), 6.28, 1.7, 0.5, 2.8, 1.7, W, 0.1);
    k.sign(k.atlas.label('24th PRECINCT', '#e8e0c8', '#1a2a4a'), 0, 2.2, -5.28, 3, 0.75, S, 0.3);
    k.spots.screen = k.tv(3.5, 2.2, -5.2, 1.6, S, k.atlas.news(chaos ? 'STATE OF EMERGENCY' : 'CITY DESK'));
    k.door(1.5, 5.3, N, { w: 1.6, double: true, c: '#5a6a60' });
    k.extra(-4, -0.2, N, 'work', { body: 'cop' }); k.extra(4, 3.3, N, 'idle2', { body: 'civ0' }); k.extra(-2, -3.5, 1, 'talk', { body: 'sec' }); k.extra(-1.2, -3.2, -2, 'idle3');
    if (chaos) { for (let i = 0; i < 40; i++) { g.push(r.range(-6, 6), 0.01 + i * 0.0005, r.range(-4, 5), r() * 6); k.decal(k.atlas.paper(i % 2), 0, 0, 0, 0.21, 0.28); g.pop(); } k.extra(2, 1, 2, 'stun'); const a = k.halo(0, 2.8, 0, '#ff2010', 4, 1); k.tick(t => { a.material.opacity = 0.5 + 0.5 * Math.sin(t * 5); }); }
    k.vista = { pos: [2, 1.8, 4.5], at: [-1, 1.2, -3] };
  },

  train(k) {
    const { g } = k; k.amb = 'train'; k.sway = 1; k.look = cool({ envI: 0.15, fog: ['#0a1018', 0.008] });
    k.shell({ floor: ['carpet', '#3a3e48'], wall: ['plaster', '#8a8e94'], ceil: ['plaster', '#a0a4a8'], pad: 0.2 });
    for (let z = -8; z <= 8; z += 2) k.panelLight(0, 2.4, z, 0.3, 1.4, '#e0ecff', 2.2, 5, 2);
    // seats in facing pairs around Barry's place, rows elsewhere
    const bench = (s, z, d) => {
      const a = Math.min(s * 0.5, s * 1.5), b = Math.max(s * 0.5, s * 1.5), z0 = z + d * 0.2, z1 = z + d * 0.32;
      g.set('fabric', '#34445e').box(a, 0.3, z - 0.25, b, 0.48, z + 0.25, '').box(a, 0.48, Math.min(z0, z1), b, 1.15, Math.max(z0, z1), '');
      g.plain('#222').box(a + 0.1, 0, z - 0.2, b - 0.1, 0.3, z + 0.2, 'yY');
    };
    for (let i = -5; i <= 5; i++) for (const s of [-1, 1]) {
      const z = i * 1.6;
      if (i === -1) { if (s > 0) bench(s, -1.5, -1); else { g.plain('#55585e', 0.5, 0.6).box(-1.6, 0, -2.3, -0.6, 0.1, -1.3, 'y'); k.m('case', -1.2, 0.1, -1.9, 0.3); } }
      else bench(s, z, 1);
      g.plain('#2a2e34', 0.5, 0.5).box(Math.min(s * 1.56, s * 1.6), 0.95, z - 0.9, Math.max(s * 1.56, s * 1.6), 1.75, z + 0.3, s < 0 ? 'x' : 'X');
      g.plain('#0a0e18', 0.6, 0, 0.3).panel(s * 1.555, 1.35, z - 0.3, 1.1, 0.7, s < 0 ? E : W);
    }
    k.seat(-0.85, 0, 0);
    // lights sliding past the windows, seen only through the glass
    for (let i = 0; i < 10; i++) { const s = i % 2 ? 1 : -1, m = k.add(new THREE.Mesh(new THREE.PlaneGeometry(0.4, 0.04), new THREE.MeshBasicMaterial({ color: new THREE.Color(i % 3 ? '#ffc080' : '#c0d8ff').multiplyScalar(2.5), side: THREE.DoubleSide })), s * 1.55, 1.2 + (i % 4) * 0.1, 0); m.rotation.y = E; k.tick(t => { const z = ((t * (9 + i) + i * 7) % 40) - 20, o = ((z + 8.3) % 1.6 + 1.6) % 1.6; m.position.z = z; m.visible = Math.abs(z + 0.3) < 8.5 && (o < 0.33 || o > 1.27); }); }
    k.extra(1.0, -3.2, N, 'sit'); k.extra(-1.0, 4.8, N, 'sit'); k.extra(1.1, 3.2, N, 'sit');
    k.door(0, -9.2, S, { c: '#8a8e94' }); k.door(0, 9.2, N, { c: '#8a8e94' });
    k.tight = true; k.vista = { pos: [0.2, 1.6, 4], at: [-0.3, 1.1, -3] };
  },

  diner(k) {
    const { g } = k; k.amb = 'bar'; k.look = room({ env: 'bar', envI: 0.25, refl: 0, reflK: 0.6, rim: ['#ff8060', 0.4] });
    k.shell({ floor: ['dtiles', '#8a8a8a'], wall: ['tiles', '#c8c0b0'], ceil: ['ceiling', '#a09890'], wains: ['metal', '#8a2a2a', 1] });
    k.decal(k.atlas.checker(), 0, 0.008, 0.8, 6, 5, 0, { tint: '#777', r: 0.3 });
    k.counter(-4, -2.4, 4, -1.8, 1.0, ['metal', '#a0a4a8'], ['#6a5c4c', 0.45, 0]);
    for (let x = -3.4; x <= 3.5; x += 1.2) { k.stool(x, -1.2, 0.62, '#a02020'); k.seat(x, -1.2, 0.22, true); }
    for (const x of [-3, -1, 1, 3]) k.hangLamp(x, 2.4, -2.1, 3, '#ffd8a0', 2.6, 6);
    k.sign(k.atlas.chalk('PIE  ·  COFFEE  ·  CLAMS'), 0, 2.1, -3.78, 3, 1.2, S, 0.2); k.m('mug', -1, 1.0, -2.0); g.plain('#b8b4ac', 0.4).cyl(-0.6, 1.0, -2.05, 0.13, 0.02, 16);
    for (const s of [-1, 1]) {
      const x = s * 4.4; k.table(x, 1.6 + (s > 0 ? -0.75 : 0), 1.4, 0.7, 0.76, 'plain', '#7a6c5c');
      const bz = s > 0 ? 1.6 : 2.35; g.set('leather', '#a02020').box(x - 0.8, 0, bz - 0.25, x + 0.8, 0.48, bz + 0.25, 'y').box(x - 0.8, 0.48, bz + 0.2, x + 0.8, 1.15, bz + 0.35, '');
    }
    k.seat(3.9, 1.6);
    k.neon('OPEN', '#ff3020', -5.2, 2.2, -0.5, 0.5, E); k.view('night', 0, 1.7, 3.8, 6, 1.3, N, { e: 1, cols: 5, frame: '#888' });
    k.extra(2, -3.1, S, 'work', { body: 'civ1' }); k.lamp(0, 2.5, 1.5, '#ffd8b0', 3, 8);
    k.vista = { pos: [-3, 1.6, 3.2], at: [1, 1.1, -2] };
  },
};
