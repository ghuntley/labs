// The Sprawl, Istanbul and the hotel rooms in between.
import * as THREE from './three.js';
import { N, S, E, W, NEON } from './kit.js';
import { holoMat } from './fx.js';
import { nightLook, roomLook, CHIBA_SKY } from './sets1.js';

export const dayLook = (o = {}) => ({ env: 'day', envI: 0.8, bg: '#90b0d0', fog: ['#a8c0d8', 0.004], sun: ['#fff0dc', 3, [0.5, 0.9, 0.3]], bake: 1, rim: ['#ffffff', 0.2], fill: ['#c0d0ff', 0.1], ambI: 0.7, shadowR: 18, grade: { exposure: 0.9, bloom: 0.04, sat: 1.05, contrast: 1.05, vig: 0.3 }, ...o });
export const SPINDLE_DAY = { top: '#4a80c0', hor: '#b8d0e4', sun: '#fff0d8', k: 1.1, p: [0, 1, 0, 0] };
export const SPINDLE_NIGHT = { top: '#04060e', hor: '#141a30', sun: '#8090ff', k: 1, p: [1, 1, 0, 0] };

export function boulder(g, r, x, z, s, c = '#808080', y = 0, sy = 0.8) {
  const ph = r() * 10, ph2 = r() * 10; g.set('rock', c);
  g.surf(14, 8, (u, v) => { const a = u * 6.2832, b = v * 1.5708, n = 1 + 0.18 * Math.sin(a * 3 + ph) + 0.1 * Math.sin(a * 5 + b * 4 + ph2) + 0.08 * Math.sin(b * 7 + a * 2); const rr = Math.cos(b) * s * n; return [x + Math.cos(a) * rr, y + Math.sin(b) * s * sy * n * 1.2 - 0.05, z + Math.sin(a) * rr * 0.85]; }, { su: s * 6, sv: s * 2, flip: true });
}
function minarets(k, cx, cz, y = 0, c = '#3a3c44') {
  const g = k.g; g.plain(c, 0.8);
  g.cyl(cx, y, cz, 30, 25, 16); g.lathe(cx, y + 25, cz, [[26, 0], [24, 8], [17, 16], [8, 21], [0.01, 23]], 16);
  for (const [dx, dz] of [[-35, -35], [35, -35], [-35, 35], [35, 35]]) { g.cyl(cx + dx, y, cz + dz, 2.5, 60, 8); g.cyl(cx + dx, y + 60, cz + dz, 2.8, 12, 8, 0.01); g.cyl(cx + dx, y + 45, cz + dz, 3.5, 1.5, 8); }
}

export const SETS2 = {
  suite(k) {
    const { g, r, v } = k;
    const P = {
      chiba: { floor: ['carpet', '#8a7458'], wall: ['plaster', '#c8b898'], bed: '#ffffff', sofa: '#7a5a40', sky: 'chiba', light: '#ffd8a8' },
      freeside: { floor: ['marble', '#e0dcd4'], wall: ['plaster', '#d8d4cc'], bed: '#e8f0ff', sofa: '#c8c0b0', sky: 'free', light: '#fff0e0' },
      cath: { floor: ['carpet', '#5a3a6a'], wall: ['plaster', '#d0a0b0'], bed: '#ffb0d0', sofa: '#30a0a0', sky: 'posters', light: '#ffc0e0' },
      hyatt: { floor: ['parquet', '#a08870'], wall: ['plaster', '#8a8c90'], bed: '#c0c8d0', sofa: '#3a3e48', sky: 'night', light: '#ffd0a0' },
      istanbul: { floor: ['carpet', '#6a3a30'], wall: ['jacquard', '#a89878'], bed: '#f0e0d0', sofa: '#6a2a24', sky: 'ist', light: '#ffd8b0' },
      ward: { floor: ['tiles', '#a0b0a8'], wall: ['plaster', '#a8b8b0'], bed: '#ffffff', sofa: '#5a6a68', sky: 'ward', light: '#e0f0ff' },
    }[v] || {};
    const p = { floor: ['carpet', '#807060'], wall: ['plaster', '#c0b8a8'], bed: '#fff', sofa: '#665544', sky: 'chiba', light: '#ffd8a8', ...P };
    const night = p.sky === 'night', ward = v === 'ward';
    k.amb = ward ? 'hum' : 'room'; k.music = v === 'hyatt' || ward ? 'sad' : v === 'freeside' ? 'free' : v === 'istanbul' ? 'istanbul' : 'calm';
    k.look = roomLook({ env: night ? 'hotel' : 'day', envI: night ? 0.2 : 0.45, fog: null, rim: [night ? '#80a0ff' : '#fff0e0', 0.35], fill: ['#ffffff', 0.14], ambI: 0.55, grade: { bloom: 0.06, contrast: 1.04, sat: ward ? 0.7 : 1 }, ...(v === 'freeside' ? { sun: ['#fff0dc', 2.2, [0.3, 0.6, -1]], refl: 0, reflK: 0.5 } : {}) });
    const open = p.sky !== 'posters';
    k.shell({ floor: p.floor, wall: p.wall, ceil: ['plaster', '#c8c4bc'], trim: '#3a3028', skip: e => open && e.ry === S });
    if (open) {
      const z = -4.3; g.set(...p.wall).box(-5.3, 0, z - 0.2, 5.3, 0.5, z, '').box(-5.3, 2.7, z - 0.2, 5.3, 3, z, '').box(-5.3, 0.5, z - 0.2, -3.5, 2.7, z, '').box(3.5, 0.5, z - 0.2, 5.3, 2.7, z, '');
      g.plain('#1c1c20', 0.4, 0.7); for (let x = -3.5; x <= 3.5; x += 1.75) g.box(x - 0.04, 0.5, z - 0.1, x + 0.04, 2.7, z, '');
      if (v !== 'freeside') for (const s of [-1, 1]) g.set('fabric', ward ? '#d0d8d8' : '#8a6a50').box(s * 3.6 - 0.4, 0, z, s * 3.6 + 0.4, 3, z + 0.15, 'y');
      if (p.sky === 'chiba') { k.sky('atmos', { ...CHIBA_SKY, k: 1.6 }); k.look.fog = ['#9a9ca2', 0.004]; k.skyline(0, -150, 20, 200, 50, { y: -80, h0: 60, h1: 180, a0: 3.3, a1: 6.1, c: '#70747c', on: 0.1, e: 0.5, beacon: false }); k.skyline(0, -60, 30, 80, 10, { y: -80, h0: 50, h1: 100, a0: 3.6, a1: 5.8, c: '#80848c', on: 0.1, e: 0.5, beacon: false }); k.lamp(0, 1.8, -3.5, '#d0d8e8', 3, 8); }
      if (p.sky === 'night') { k.sky('atmos', { top: '#05070e', hor: '#2a2438', p: [0.3, 0.3, 0, 0.5] }); k.skyline(0, -150, 20, 220, 60, { y: -100, h0: 70, h1: 200, a0: 3.3, a1: 6.1, on: 0.5 }); k.skyline(0, -60, 30, 80, 12, { y: -100, h0: 70, h1: 130, a0: 3.6, a1: 5.8 }); k.lamp(0, 1.8, -3.5, '#6080ff', 2.5, 7); }
      if (p.sky === 'ist' || p.sky === 'ward') {
        k.sky('atmos', { top: '#7a8088', hor: '#b0b4b8', p: [0.9, 0.25, 0, 0] }); k.look.fog = ['#a0a4aa', 0.006];
        g.set('concrete', '#505050').floor(-400, -400, 400, -5, -30, { seg: 1e9 });
        k.skyline(0, -120, 30, 200, 40, { y: -30, h0: 15, h1: 40, a0: 3.3, a1: 6.1, c: '#7a746c', on: 0.1, beacon: false });
        if (p.sky === 'ist') { minarets(k, -40, -220, -30, '#5a5c64'); minarets(k, 90, -280, -30, '#5a5c64'); }
        k.lamp(0, 1.8, -3.5, '#c0d0e0', 3, 8);
      }
      if (p.sky === 'free') {
        k.sky('spindle', SPINDLE_DAY); k.look.fog = ['#b8d0e4', 0.003];
        g.set('concrete', '#c8c4bc').box(-4, -0.2, -7, 4, 0, -4.3, ''); k.rail(-4, -7, 4, -7, 0, 1, '#c0c0c0');
        g.set('grass', '#4a7a3a').grid(-300, -400, 300, -8, 30, 30, (x, z) => -40 + Math.sin(x * 0.03) * 6 + Math.cos(z * 0.04) * 5 + Math.max(0, (z + 60)) * 0.5);
        k.water(-20, -400, 20, -60, -36, '#3a7a90', { wave: 0.6, scale: 0.3, foam: 0.6 });
        for (let i = 0; i < 30; i++) { const x = r.range(-150, 150), z = r.range(-250, -70); if (Math.abs(x) < 25) continue; g.plain('#f0ece4', 0.6).cbox(x, -45, z, r.range(6, 14), r.range(12, 25), r.range(6, 14)); }
        for (let i = 0; i < 5; i++) { const gl = k.obj('glider', 0, 0, 0, 0, 1.5, { tint: ['#ffffff', '#ff8080', '#80c0ff', '#a0ffa0', '#ffff80'][i] }); k.tick(t => { const a = t * 0.15 + i * 1.3; gl.position.set(Math.cos(a) * 50, -8 + i * 4 + Math.sin(t * 0.5 + i) * 2, -90 + Math.sin(a) * 30); gl.rotation.set(0, -a, 0.4); }); }
      }
    } else {
      for (let i = 0; i < 5; i++) k.sign(k.atlas.poster(i + 4, 'TALLY ISHAM'), -4 + i * 2, 1.7, -4.28, 1.5, 2.1, S, 0.6);
      k.strip(-5, 2.95, -4.2, 5, -4.2, '#ff40c0', 4); k.lamp(0, 2, -3.5, '#ff60c0', 3, 7);
    }
    // bed
    if (ward) { g.plain('#d0d4d8', 0.4, 0.5).box(-4.5, 0.3, -1.0, -2.4, 0.45, 0.3, ''); g.plain('#f0f0f0', 0.9).box(-4.5, 0.45, -1.0, -2.4, 0.62, 0.3, ''); for (const x of [-4.4, -2.5]) for (const z of [-0.9, 0.2]) g.chrome().cyl(x, 0, z, 0.03, 0.3, 6); g.chrome().cyl(-4.6, 0, 0.8, 0.02, 1.9, 6); g.plain('#c0e0ff', 0.2).cbox(-4.6, 1.6, 0.8, 0.15, 0.25, 0.05); k.sign(k.atlas.data(0, '#40ff80'), -5.28, 1.6, -0.3, 0.8, 0.5, E, 1.5); }
    else {
      k.m('bed', -3.45, 0, -0.35, E, 1, { tint: p.bed });
      for (const z of [-2.0, 1.3]) { g.set('wood', '#c0a080').cbox(-4.9, 0, z, 0.5, 0.55, 0.5); g.plain(p.light, 0.6, 0, 2).cyl(-4.9, 0.75, z, 0.16, 0.25, 12, 0.11); g.plain('#333').cyl(-4.9, 0.55, z, 0.03, 0.2, 6); k.lamp(-4.5, 1.2, z, p.light, 2.5, 6); }
    }
    k.lift(-4.7, -1.6, -2.2, 0.9, 0.55); k.seat(-3.2, -0.3, 0.08);
    // table and sofa
    if (ward) { k.table(2.1, 0.85, 1.1, 0.7, 0.8, 'plain', '#c0c8c8'); k.chair(3.6, 3, N, '#5a6a68'); }
    else {
      k.table(2.1, 0.85, 1.2, 0.7, 0.75, 'wood', '#c0a080'); g.chrome().cyl(2.0, 0.75, 0.85, 0.07, 0.2, 10); g.plain('#fff', 0.2).cyl(2.3, 0.75, 0.8, 0.04, 0.08, 10);
      k.sofa(3.6, 3.1, N, 2, p.sofa); k.seat(4.05, 3.05, -0.03); k.seat(3.15, 3.05, -0.03);
    }
    // bar
    g.set('wood', '#a08060').box(4.4, 0, -2.5, 5.3, 0.95, -0.5, 'yX'); g.plain('#e8e4dc', 0.2).box(4.35, 0.95, -2.55, 5.3, 1.0, -0.45, '');
    for (let i = 0; i < 5; i++) g.plain(r.pick(['#8a5010', '#205030', '#a0a0b0']), 0.1, 0.2).cyl(4.9, 1.0, -2.2 + i * 0.3, 0.04, 0.28, 8);
    if (v === 'hyatt') k.m('shuriken', 4.6, 1.01, -1.2, 0, 1.3, { rx: -1.57 });
    // wall screen
    g.plain('#0a0a0c', 0.3, 0.5).box(-5.3, 0.8, 1.8, -5.22, 2.3, 3.9, 'x'); k.sign(k.atlas.data(2, '#60a0ff'), -5.21, 1.55, 2.85, 2.0, 1.4, E, 0.8);
    k.spots.screen = [-5.15, 1.55, 2.85, E, 2.0, 1.4];
    k.spots.window = [0, 1.6, -4.25, S, 7, 2.2];
    k.door(0, 4.3, N, { mat: 'wood', c: '#c0a080', light: '#40ff80' });
    if (v === 'chiba') for (const z of [-3.2]) k.sign(k.atlas.shoji(), 5.28, 1.5, z, 1.4, 2.6, W, 0.4);
    else if (!ward) k.frame(k.atlas.art(v.length), 5.3, 1.8, 1.2, 1.4, 1.1, W);
    k.lamp(0, 2.6, 0.5, p.light, night ? 3 : 2.5, 10); g.glow(p.light, 2).cyl(0, 2.95, 0.5, 0.5, 0.04, 20, 0.5, 2);
    if (!ward) k.plant(4.7, -3.7);
    if (v === 'istanbul') k.decal(k.atlas.rug(1), 0.5, 0.01, 0.5, 2.6, 3.6); else if (!ward) g.set('carpet', v === 'freeside' ? '#8a8478' : '#4a4440').floor(-1, -1.5, 2.5, 2.5, 0.01);
    if (v === 'hyatt') { k.m('case', -2.0, 0, 1.2, 0.4); }
    k.vista = { pos: [1.5, 1.7, 3.8], at: [-0.5, 1.3, -4] };
  },

  garden(k) {
    const { g, r, v } = k, tk = v === 'topkapi'; k.open = false; k.amb = tk ? 'wind' : 'garden'; k.music = tk ? 'istanbul' : 'calm';
    k.camAreas = [[-13, -17, 13, 13]];
    if (tk) {
      k.look = { env: 'dusk', envI: 0.35, bg: '#2a3040', fog: ['#3a4256', 0.025], sun: ['#a0b0e0', 0.8, [-0.5, 0.5, -0.6]], bake: 2.5, rim: ['#a0b8ff', 0.5], fill: ['#8090c0', 0.15], amb: '#8090b0', ambI: 0.5, shadowR: 18, grade: { sat: 0.7, bloom: 0.07, gain: [0.95, 1, 1.1] } };
      k.sky('atmos', { top: '#1a2238', hor: '#7a7088', bot: '#202430', sun: '#ff9070', sunK: 0.5, dir: [-0.5, 0.05, -1], p: [0.5, 0.25, 0, 0.4] });
      g.set('grass', '#5a6a68').floor(-60, -60, 60, 60);
      g.set('gravel', '#8a8a90').floor(-1.2, 1, 1.2, 14, 0.01).floor(-1.2, -18, 1.2, -4, 0.01);
      g.set('stone', '#a0a0a8').room(-16, 0, -20, 16, 5, 16);
      for (let x = -15; x <= 15; x += 5) { g.set('stone', '#b0b0b8').cbox(x, 0, -19, 0.6, 4, 0.6); }
      minarets(k, 30, -120, 0, '#262a36'); g.plain('#262a36').cyl(-50, 0, -80, 6, 40, 8).cyl(-50, 40, -80, 7, 15, 8, 0.01);
      for (const b of k.L.blocks.slice(1, 4)) { k.tree(b[0], b[1], 10, 0, '#a0b0c0', 1); }
      for (let i = 0; i < 16; i++) k.tree(r.range(-15, 15) * (i % 2 ? 1 : 1), i % 2 ? r.range(-19, -16.5) : r.range(12.5, 15), r.range(7, 11), 0, '#8090a0');
      for (let i = 0; i < 8; i++) k.tree((i % 2 ? 1 : -1) * 14, -14 + i * 3.5, 9, 0, '#8090a0');
      k.mh('horse', -8, 0, -10, 1.8, 0.8, { tint: '#3a2a24' }); k.mh('horse', -10, 0, -7, 1.6, 2, { tint: '#3a2a24' });
      k.grass(-13, -17, 13, 13, 200, 0.5, '#90a0a0');
      for (const [x, z] of [[-2, 8], [2, -8], [-6, -6], [6, 3]]) { k.m('slamp', x, 0, z); k.lamp(x, 3.6, z, '#ffb060', 4, 10); k.halo(x, 3.6, z, '#ffb060', 1.5, 0.8); }
    } else {
      k.look = dayLook({ sun: ['#fff0dc', 3, [0.6, 0.8, 0.4]], fog: ['#c0d0e0', 0.004] });
      k.sky('atmos', { top: '#3a6aa8', hor: '#c0d0e0', sun: '#fff0d8', dir: [0.6, 0.8, 0.4], p: [0.35, 0.3, 0, 0] });
      g.set('gravel', '#2c2c30').floor(-14, -18, 14, 14);
      // raked rings
      g.plain('#1a1a1c', 0.9); for (const b of k.L.blocks.slice(1)) for (let i = 1; i < 5; i++) g.lathe(b[0], 0.005, b[1], [[b[2] + i * 0.3 + 0.06, 0], [b[2] + i * 0.3, 0.01]], 32);
      for (let z = 12; z > 2; z -= 1.1) g.set('stone', '#d0d0d0').cyl(Math.sin(z) * 0.3, 0, z, 0.45, 0.03, 10);
      for (let z = -5; z > -16; z -= 1.1) g.set('stone', '#d0d0d0').cyl(Math.sin(z) * 0.3, 0, z, 0.45, 0.03, 10);
      // clinic walls
      g.set('plaster', '#e0dcd4').room(-13, 0, -17, 13, 4, 13);
      g.set('wood', '#806050').box(-13.5, 4, -17.5, 13.5, 4.3, -15.5, '').box(-13.5, 4, 11.5, 13.5, 4.3, 13.5, '').box(-13.5, 4, -17, -11.5, 4.3, 13, '').box(11.5, 4, -17, 13.5, 4.3, 13, '');
      for (let x = -12; x <= 12; x += 3) { g.set('wood', '#806050').cbox(x, 0, -16.9, 0.2, 4, 0.2).cbox(x, 0, 12.9, 0.2, 4, 0.2); if (Math.abs(x) > 2) k.sign(k.atlas.shoji(), x + 1.5 - (x > 10 ? 3 : 0), 1.6, -16.98, 2.6, 2.8, S, 0.1); }
      for (let z = -15; z <= 12; z += 3) { g.set('wood', '#806050').cbox(-12.9, 0, z, 0.2, 4, 0.2).cbox(12.9, 0, z, 0.2, 4, 0.2); k.sign(k.atlas.shoji(), -12.98, 1.6, z + 1.5 > 12 ? z - 1.5 : z + 1.5, 2.6, 2.8, E, 0.1); k.sign(k.atlas.shoji(), 12.98, 1.6, z + 1.5 > 12 ? z - 1.5 : z + 1.5, 2.6, 2.8, W, 0.1); }
      g.plain('#f8f8f8', 0.3, 0, 0.6).box(-1.2, 0, -16.97, 1.2, 2.8, -16.95, '');
      for (const b of k.L.blocks.slice(1)) { boulder(g, r, b[0], b[1], b[2] * 1.1, '#d8d4cc'); boulder(g, r, b[0] + 0.9, b[1] + 0.6, 0.45, '#c8c4bc'); }
      for (const [x, z] of [[-11.5, -15.5], [-9, -16], [11.5, -15.5], [11.8, -4], [-11.8, 0], [11.5, 11.5], [-11.5, 11.5], [8, -16]]) k.m('bamboo', x, 0, z, r() * 6, 1.2);
      for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28; k.tree(Math.cos(a) * 20, -2 + Math.sin(a) * 23, r.range(10, 15)); }
      k.spots.crab = k.obj('crab', 5, 0, 1, W, 0.8);
    }
    // pond
    g.set('stone', '#c0c0c0').box(-4.2, 0, -4.2, 4.2, 0.3, -3.9).box(-4.2, 0, 0.9, 4.2, 0.3, 1.2).box(-4.2, 0, -3.9, -3.9, 0.3, 0.9).box(3.9, 0, -3.9, 4.2, 0.3, 0.9);
    k.water(-3.9, -3.9, 3.9, 0.9, 0.2, tk ? '#0a1418' : '#10282a', { wave: 0.15, scale: 1.5 });
    k.look.refl = 0.2;
    for (let i = 0; i < 6; i++) { const f = k.add(new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 6), new THREE.MeshStandardMaterial({ color: i % 2 ? '#ff6020' : '#f0e0d0', emissive: '#401000' }))); f.scale.set(0.6, 0.4, 2); k.tick(t => { const a = t * 0.3 + i; f.position.set(Math.cos(a) * (1.5 + i * 0.3), 0.21, -1.5 + Math.sin(a) * 1.2); f.rotation.y = -a; }); }
    k.vista = { pos: [5, 2.2, 10], at: [-1, 1, -4] };
  },

  loft(k) {
    const { g, r, v } = k, night = v === 'night', empty = v === 'empty'; k.amb = 'loft'; k.music = night ? 'tense' : 'sprawl';
    k.look = night ? roomLook({ env: 'night', envI: 0.08, rim: ['#60a0ff', 0.6], fill: ['#8090c0', 0.14], fog: ['#080a12', 0.03], grade: { bloom: 0.1, contrast: 1.08 } })
      : roomLook({ env: 'overcast', envI: 0.45, sun: ['#fff0d8', 2.5, [0.4, 0.55, -1]], rim: ['#fff0e0', 0.3], fill: ['#ffffff', 0.12], fog: ['#c8c0b8', 0.004], ambI: 0.6, grade: { bloom: 0.06, contrast: 1.05 } });
    k.shell({ floor: ['parquet', '#b09880'], wall: ['brick', '#d0c0b8'], ceil: ['concrete', '#6a6660'], skip: e => e.ry === S });
    // factory windows on the north wall
    const z = -6.3; g.set('brick', '#d0c0b8').box(-7.3, 0, z - 0.3, 7.3, 1.1, z, '').box(-7.3, 3.9, z - 0.3, 7.3, 4.5, z, '');
    for (let x = -7.3; x < 7; x += 3.65) {
      g.set('brick', '#d0c0b8').box(x, 1.1, z - 0.3, x + 0.8, 3.9, z, '');
      g.plain('#1a1a1a', 0.5, 0.6); for (let i = 0; i <= 4; i++) { g.box(x + 0.8 + i * 0.71, 1.1, z - 0.15, x + 0.84 + i * 0.71, 3.9, z - 0.1, ''); g.box(x + 0.8, 1.1 + i * 0.69, z - 0.15, x + 3.65, 1.14 + i * 0.69, z - 0.1, ''); }
    }
    if (night) { k.sky('atmos', { top: '#06080e', hor: '#302838', p: [0.4, 0.3, 0, 0] }); k.skyline(0, -100, 20, 150, 40, { y: -20, a0: 3.3, a1: 6.1 }); k.lamp(0, 2.5, -5, '#5070c0', 2.5, 10); k.lamp(-4, 2.5, 2, '#5070c0', 1.5, 10, { noReal: true }); }
    else { k.sky('atmos', { top: '#8090a0', hor: '#d8d0c8', sun: '#fff0d8', dir: [0.4, 0.55, -1], p: [0.6, 0.3, 0, 0] }); k.skyline(0, -160, 20, 150, 25, { y: -20, h0: 20, h1: 90, a0: 3.3, a1: 6.1, c: '#9a948c', on: 0, beacon: false }); for (let x = -5; x < 6; x += 3.65) { k.lamp(x, 2.5, -5, '#fff0e0', 3.5, 12, { noReal: true, f: 0.15 }); } k.lamp(0, 3.5, 2, '#fff0e0', 3, 12, { noReal: true, f: 0.15 }); }
    for (let x = -6; x <= 6; x += 3) g.set('wood', '#806050').box(x - 0.15, 4.1, -6.3, x + 0.15, 4.5, 6.3, 'Y');
    k.pipes([-7, 3.9, 5.5], [7, 3.9, 5.5], 3, '#6a5a50', 0.06);
    k.door(-7.3, 4.5, E, { w: 1.8, h: 2.6, c: '#5a4a40', light: '#ff4020' });
    k.m('futon', -4.9, 0, -2.9, E); k.lift(-6.1, -4.1, -3.7, -1.7, 0.24); k.seat(-4.9, -2.9, -0.22);
    k.m('case', -3.6, 0, -1.2, 0.3); g.plain('#e0e0e0', 0.8).cbox(-4.2, 0, -1.3, 0.4, 0.4, 0.25); g.plain('#202020', 0.6).cbox(-4.7, 0, -1.35, 0.5, 0.3, 0.3);
    // kitchen counter and phone
    k.counter(6.3, -2, 7.3, 2, 0.92, ['planks', '#c0b0a0'], ['#8a8e94', 0.3, 1]);
    g.plain('#e8e4dc', 0.3).cbox(6.7, 0.92, -1.2, 0.25, 0.35, 0.25); g.plain('#c02020', 0.3).cbox(6.7, 0.92, 0.3, 0.2, 0.08, 0.22);
    k.m('rtable', -1.5, 0, 1, 0, 0.8); k.chair(-1.5, 2.0, N, null, 'plastic'); k.chair(-2.5, 1, E, null, 'plastic');
    k.hangLamp(-1.5, 2.6, 1, 4.5, '#ffc080', night ? 3 : 1.5, 8);
    if (empty) { k.crates(3, -5, 3, 1); }
    else {
      k.m('worktable', 2.2, 0, -5.1); k.m('worktable', 4.5, 0, -5.1);
      k.m('deck', 3.0, 0.79, -4.95, S, 1.3); k.m('hosaka', 4.3, 0.79, -5.2, -0.2, 1.1); k.m('monitor', 3.3, 0.79, -5.3, S, 1.3); k.m('monitor', 2.3, 0.79, -5.3, 0.3, 1.1);
      k.m('construct', 3.8, 0.79, -4.9, 0.5, 1.3); k.m('trodes', 2.4, 0.79, -4.9); k.m('shuriken', 3.3, 1.75, -6.2, S, 1.5);
      g.plain('#111').cable([3.2, 0.82, -5], [4.2, 0.85, -5.1], 0.03, 0.01).cable([3.3, 0.82, -5.1], [3.3, 0.9, -5.3], 0.02, 0.01);
      k.lamp(3.2, 1.4, -4.6, '#50c0ff', night ? 4 : 1.5, 6);
      k.spots.screen = [3.3, 1.08, -5.07, S, 0.5, 0.4];
      k.chair(3.6, -4.2, N + 0.5, null, 'officechair'); k.seat(1.6, -4.2, 0.3);
      for (let i = 0; i < 5; i++) g.plain('#f0f0e8', 0.7).cbox(5 + r() * 0.5, 0.79, -5.3 + r() * 0.5, 0.1, 0.12, 0.1);
      k.m('sshelf', 6.9, 0, -4, W); k.m('chest', -6.9, 0, 1, E);
    }
    k.m('sofa', 3, 0, 5.7, N);
    k.weather('motes', 300, '#ffe0c0', 12);
    k.vista = { pos: [-4, 1.9, 5], at: [2.5, 1.2, -5] };
  },

  sprawl(k) {
    const { g, r, v } = k, day = v === 'day', balt = v === 'baltimore';
    k.amb = day ? 'crowd' : 'city'; k.music = day ? 'sprawl' : 'sad'; if (!day) k.crowd = balt ? 8 : 3;
    k.look = day ? dayLook({ env: 'overcast', envI: 0.7, sun: ['#fff0e0', 2.2, [0.3, 1, 0.5]], fog: ['#b0aca8', 0.008], grade: { exposure: 0.95, sat: 0.9, contrast: 1.05, bloom: 0.04 } })
      : balt ? nightLook({ env: 'dusk', envI: 0.25, fog: ['#3a3440', 0.015], wet: 0.5, rim: ['#ffa060', 0.4] }) : nightLook({ env: 'dawn', envI: 0.18, fog: ['#2a3040', 0.02], wet: 0.6, rim: ['#80a0ff', 0.5], grade: { sat: 0.75, bloom: 0.08 } });
    if (day) k.sky('atmos', { top: '#8a98a8', hor: '#c8c4c0', sun: '#fff0e0', sunK: 0.5, dir: [0.3, 1, 0.5], p: [0.7, 0.25, 0, 0] });
    else k.sky('atmos', balt ? { top: '#1a2038', hor: '#a06050', p: [0.5, 0.25, 0, 0.2] } : { top: '#0c1220', hor: '#4a5068', p: [0.5, 0.25, 0, 0.3] });
    // geodesic dome overhead
    const dome = k.add(new THREE.Mesh(new THREE.IcosahedronGeometry(260, 5), new THREE.MeshBasicMaterial({ color: day ? '#5a6068' : '#1a1e28', wireframe: true, transparent: true, opacity: 0.5 })), 0, -60, -20);
    dome.userData.noRefl = true;
    g.set(day ? 'paving' : 'asphalt', day ? '#c0b8b0' : '#55565c').floor(-12, -100, 12, 40);
    const lit = day ? 0.35 : 1;
    const named = { '-1:-52': ['METRO HOLOGRAFIX', '#ff40c0'], '1:-52': ['GERALD CHIN, DENTIST', '#40e0ff'], '1:-22': ['MEMORY LANE', '#ffb020'], '1:-34': ['SOFTS 7', '#ff3030'], '-1:-18': ['', '#ffffff'] };
    let i = 0;
    const SH = ['KRILL', 'DISCOUNT SOFT', 'SIMSTIM', 'DELI', 'PAWN', 'NOODLES', 'VIDEO', 'CHECKS'];
    for (const s of [-1, 1]) for (let z = 30; z > -95;) {
      const w = 8, cz = z - 4, x = s * 7.5, ry = s > 0 ? W : E; i++;
      const key = Object.keys(named).find(q => +q.split(':')[0] === s && Math.abs(+q.split(':')[1] - cz) <= 4);
      const si = r.int(0, 7);
      if (balt) { // modular condo rack
        k.on(x, cz, ry, g => { for (let f = 0; f < 8; f++) for (let c = 0; c < 2; c++) { const d = r.range(0, 1.2); g.set('concrete', r.pick(['#8a8078', '#7a7068', '#908878'])).box(-4 + c * 4 + 0.1, f * 3.2, -8, c * 4 - 0.1, f * 3.2 + 3.1, -d, 'yz', { seg: 4 }); const o = r.int(0, 50); g.set('win', '#ffc080', { e: 1.2, r: 0.5, w: o }).panel(-2 + c * 4, f * 3.2 + 1.7, -d + 0.03, 2.6, 1.4, 0, [o, o, o + 2, o + 1]); } });
        if (key) { k.neon(named[key][0], named[key][1], x - s * 0.2, 3.6, cz, 0.7, ry); k.door(x, cz, ry, { c: '#c0c8d0', light: '#40e0ff' }); }
      } else {
        k.front(x, cz, ry, w, r.range(14, 40), { kind: key === '-1:-52' ? 'door' : key === '-1:-18' ? 'blank' : r() < 0.75 || key ? 'shop' : 'shutter', mat: r.pick(['brick', 'concrete', 'stone', 'facade']), c: '#a09890', i, lit, goods: !key, neon: key ? (named[key][0] || null) : (!day && r() < 0.4 ? SH[si] : null), nc: key ? named[key][1] : NEON[si], sign: !key && (day || r() < 0.5) ? [SH[si], '#f0f0f0', ['#303840', '#6a2020', '#204030', '#203060'][si % 4]] : null, awning: r() < 0.3 ? r.pick(['#6a2020', '#2a4a3a', '#3a3a50']) : null });
      }
      z -= w;
    }
    // dry fountain
    g.set('concrete', '#8a8680').lathe(0, 0, -10, [[2.6, 0], [2.6, 0.55], [2.2, 0.55], [2.2, 0.15], [0.01, 0.15]], 32);
    g.cyl(0, 0.15, -10, 0.4, 2, 12, 0.25); g.lathe(0, 1.8, -10, [[0.3, 0], [1.2, 0.4], [1.1, 0.45], [0.01, 0.3]], 20); g.cyl(0, 2.1, -10, 0.15, 1, 8, 0.05);
    for (let j = 0; j < 6; j++) g.plain('#c8c0b0', 0.9).cbox(r.range(-1.5, 1.5), 0.15, -10 + r.range(-1.5, 1.5), 0.2, 0.02, 0.3);
    // kiosks on blockers
    for (const b of k.L.blocks.slice(1)) {
      const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2, s = cx > 0 ? 1 : -1;
      if (balt) { k.m('car', cx, 0, cz, 0); continue; }
      k.counter(b[0], b[1], b[2], b[3], 1.0, ['metal', '#5a6068'], ['#303030', 0.5, 0]);
      g.set('fabric', r.pick(['#8a2020', '#205080', '#a07020'])).box(b[0] - 0.3, 2.4, b[1] - 0.2, b[2] + 0.3, 2.5, b[3] + 0.2, '');
      g.plain('#333', 0.5, 0.8); for (const zz of [b[1], b[3]]) g.cyl(cx - s * 0.5, 1, zz, 0.03, 1.4, 6);
      for (let j = 0; j < 14; j++) g.plain(r.pick(NEON), 0.4, 0, 0.2).cbox(cx + r.range(-0.3, 0.3), 1.0, r.range(b[1] + 0.3, b[3] - 0.3), 0.15, 0.05 + r() * 0.1, 0.2);
      k.lamp(cx - s, 2.2, cz, '#ffd8a0', 3 * lit + 0.5, 7); g.glow('#ffd8a0', 3).cbox(cx, 2.35, cz, 0.2, 0.05, 3, '');
      if (cz > 0) k.steam.push([cx, 1.1, cz]);
    }
    // the Freeside ad
    if (!balt) {
      const ad = k.atlas.cell('ad', 384, 256, (c, w, h) => { const gr = c.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#000814'); gr.addColorStop(1, '#10305a'); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.fillStyle = '#fff'; for (let j = 0; j < 80; j++) c.fillRect(r() * w, r() * h, 1.5, 1.5); c.fillStyle = '#f4f4f4'; c.beginPath(); c.ellipse(w / 2, 90, 120, 32, 0, 0, 7); c.fill(); c.fillStyle = '#9aa'; c.fillRect(w / 2 - 100, 88, 200, 4); c.fillStyle = '#fff'; c.textAlign = 'center'; c.font = 'bold 40px sans-serif'; c.fillText('FREESIDE', w / 2, 180); c.font = '24px sans-serif'; c.fillText('WHY WAIT?', w / 2, 215); c.font = 'bold 14px sans-serif'; c.fillText('T-A', w - 24, h - 10); });
      g.plain('#111').box(-7.5, 3, -21.2, -7.3, 7.4, -14.8, ''); k.sign(ad, -7.28, 5.2, -18, 6, 4, E, day ? 0.8 : 1.8); if (!day) k.lamp(-5, 4, -18, '#6090ff', 5, 12);
      const sp = k.obj('freeside', -5.5, 9.5, -18, 0, 0.03, { mat: holoMat('#a0d0ff', 1.2, { freq: 30 }) }); k.own.push(sp.children[0].material); k.tick(t => { sp.rotation.y = t * 0.4; });
    }
    for (let z = 8; z > -60; z -= 14) for (const s of [-1, 1]) { k.m('slamp', s * 7.1, 0, z + s * 3, 0, 1.2); if (!day) { k.lamp(s * 6.3, 4.3, z + s * 3, '#ffb070', 5, 13); k.halo(s * 7.1, 4.4, z + s * 3, '#ffb070', 2, 0.7); } }
    k.sign(k.atlas.tags(1), -7.4, 1.6, -38, 3, 1.5, E, 0, { cut: true });
    k.front(0, -90, S, 16, 50, { i: 2, lit, kind: 'shutter' }); k.front(0, 30, N, 16, 40, { i: 5, lit, kind: 'shutter' });
    k.skyline(0, -30, 60, 220, 40, day ? { c: '#70747a', on: 0, beacon: false, h1: 180 } : { h1: 180 });
    k.trash(-6.8, -44); k.m('bin', 6.9, 0, -12);
    k.vista = { pos: [3, 2.2, 12], at: [-1, 4, -20] };
  },

  finn(k) {
    const { g, r, v } = k, con = v === 'construct'; k.amb = 'hum'; k.music = con ? 'eerie' : 'sprawl';
    k.look = roomLook({ env: 'bar', envI: 0.15, fog: ['#100c08', 0.05], rim: ['#ffc080', 0.4], grade: { bloom: 0.08, sat: con ? 0.6 : 0.95, contrast: 1.08 } });
    g.set('cfloor', '#5a5650').floor(-3, 0.9, 3, 17); g.set('grime', '#a09890').room(-3, 0, 0.9, 3, 3, 17, 'zyY'); g.set('concrete', '#403c38').ceil(-3, 0.9, 3, 17, 3);
    k.shell({ floor: ['polish', '#b8b8b4'], wall: ['plaster', '#d0d0cc'], ceil: ['plaster', '#c8c8c4'], pad: 0.4, areas: [[-3.5, -7, 3.5, 0.5]], join: [[-1.0, 0, 1.0, 3]] });
    // canyon of junk
    for (let z = 16; z > 1.5; z -= k.d ? 2.2 : 3.5) for (const s of [-1, 1]) {
      k.m('junk', s * 2.5, 1.0, z + r.range(-0.3, 0.3), s > 0 ? W : E, 1.1);
      if (r() < 0.5) k.m(r.pick(['tv', 'tv2', 'monitor']), s * 1.9, r() < 0.5 ? 0 : 1.2, z, (s > 0 ? W : E) + r.range(-0.4, 0.4), 1.2);
    }
    for (let z = 14; z > 2; z -= 4) { g.glow('#ffb060', 6, r() < 0.3 ? 0.5 : 0).sphere(0, 2.7, z, 0.07, 8); g.plain('#111').rod([0, 2.7, z], [0, 3, z], 0.01); k.lamp(0, 2.4, z, '#ffb060', 3, 6); }
    // army blanket
    g.set('grime', '#a09890').box(-3, 0, 0.9, -1.4, 3, 1.0, '').box(1.4, 0, 0.9, 3, 3, 1.0, '');
    g.set('fabric', '#4a4a34').box(-1.5, 2.3, 0.85, 1.5, 3, 1.05, '').box(-1.5, 0, 0.85, -1.05, 2.3, 1.05, '').box(1.05, 0, 0.85, 1.5, 2.3, 1.05, '');
    // white inner room
    k.rtable(0, -3.5, 0.6, 0.76, '#8a8478');
    g.plain('#888', 0.4, 1).cyl(0.2, 0.76, -3.5, 0.08, 0.03, 10); g.plain('#c8b080', 0.8).cyl(-0.2, 0.76, -3.4, 0.15, 0.03, 10); g.plain('#90a0a0', 0.1, 0.3).cyl(0, 0.76, -3.7, 0.045, 0.1, 10);
    k.chair(0, -4.9, S, null, 'plastic'); k.chair(-1.4, -3.5, E, null, 'plastic'); k.chair(1.4, -3.5, W, null, 'plastic');
    k.m('pylon', -3.3, 0, -1.2); k.m('pylon', -1.5, 0, -1.2);
    g.plain('#111').push(-2.4, 0.005, -1.2, 0.78).box(-0.4, 0, -0.04, 0.4, 0.01, 0.04).box(-0.04, 0, -0.4, 0.04, 0.01, 0.4).pop();
    k.m('rack', -2.5, 0, -7.0, S); k.m('rack', 2.5, 0, -7.0, S); k.m('sshelf', 3.6, 0, -3.5, W); k.m('worktable', 0, 0, -6.9, S, 0.9); k.m('monitor', 0.3, 0.71, -6.9); k.m('lamp', -0.95, 0.71, -6.95);
    k.panelLight(0, 3, -3.5, 1.5, 1.5, '#f0f4ff', 2.5, 9, 1.5); k.lamp(0, 2.5, -0.5, '#f0f4ff', 1.5, 6);
    k.vista = { pos: [0.3, 1.6, 15], at: [0, 1.4, 0] };
  },

  lobby(k) {
    const { g, r, v } = k, riot = v === 'riot'; k.amb = riot ? 'riot' : 'lobby'; k.music = riot ? 'action' : 'tense';
    k.look = { env: 'hotel', envI: riot ? 0.12 : 0.4, bg: '#0a0a0c', fog: riot ? ['#1a1418', 0.03] : ['#1a1814', 0.01], refl: 0, reflK: 0.8, bake: 2.5, rim: [riot ? '#ff4040' : '#ffd8a0', 0.4], fill: ['#ffffff', 0.14], ambI: riot ? 0.3 : 0.6, grade: { bloom: 0.08, contrast: 1.06, sat: riot ? 0.9 : 1 } };
    k.shell({ floor: ['marble', '#d8d0c8'], wall: ['marble', '#a09890'], ceil: ['concrete', '#3a3a40'], pad: 0.5 });
    k.m('reception', 0, 0, -8); g.plain('#c8a050', 0.25, 1).cyl(0, 0, -8, 0.8, 12, 20);
    k.neon('SENSE/NET', '#ffc860', 0, 7, -16.3, 2.2, S, { light: 0 });
    for (const b of k.L.blocks.slice(1)) {
      if (b.length === 3) { g.set('marble', '#e0d8d0').cyl(b[0], 0, b[1], 0.75, 12, 20); g.plain('#c8a050', 0.25, 1).cyl(b[0], 0, b[1], 0.85, 0.4, 20).cyl(b[0], 3, b[1], 0.78, 0.1, 20); k.lamp(b[0] * 0.85, 3.5, b[1], riot ? (b[0] > 0 ? '#ff2020' : '#2060ff') : '#ffd8a0', 5, 14, { f: 0.1 }); }
      else { g.set('concrete', '#404044').box(b[0], 0, b[1], b[2], 0.7, b[3]); k.m('fern', b[0] + 0.6, 0.65, b[1] + 0.5, 0, 1.2); k.m('fern', b[2] - 0.6, 0.65, b[1] + 0.5, 2, 1.2); }
    }
    // gold-flecked mirror
    g.plain('#c8b080', 0.06, 1).box(-14.5, 0.5, -6, -14.4, 5, 6, 'x'); for (let i = 0; i < 80; i++) g.glow('#ffc040', 2).cbox(-14.39, r.range(0.6, 4.9), r.range(-5.9, 5.9), 0.01, 0.03, 0.03);
    for (const x of [-8, -4, 0, 4, 8]) if (x === 0 || Math.abs(x) > 5) { k.door(x, -16.5, S, { w: 2.2, h: 3, c: '#b09050', double: true, light: '#ffc060' }); }
    // screens
    const face = k.atlas.cell('face', 128, 192, (c, w, h) => { c.fillStyle = '#002040'; c.fillRect(0, 0, w, h); c.fillStyle = '#80c0ff'; c.beginPath(); c.ellipse(64, 80, 30, 70, 0, 0, 7); c.fill(); c.fillStyle = '#000'; c.fillRect(46, 55, 12, 20); c.fillRect(70, 55, 12, 20); c.fillRect(56, 100, 16, 30); c.fillStyle = '#f33'; c.font = 'bold 18px sans-serif'; c.textAlign = 'center'; c.fillText('BLUE NINE', 64, 180); });
    for (let i = 0; i < 5; i++) k.sign(riot ? face : k.atlas.poster(i, i % 2 ? 'TALLY ISHAM' : 'SENSE/NET'), 14.45, 4, -12 + i * 6, 3.5, 5, W, 1.4);
    for (let x = -10; x <= 10; x += 5) k.strip(x, 11.9, -15, x, 13, riot ? '#ff3030' : '#fff0d8', riot ? 1 : 4, 0.3);
    if (!riot) for (const [x, z] of [[0, 6], [0, -2], [-6, -12], [6, -12], [0, -13]]) k.lamp(x, 6, z, '#fff0d8', 6, 18, { f: 0.05 });
    else {
      for (let i = 0; i < 14; i++) { const x = r.range(-12, 12), z = r.range(-12, 12); if (Math.abs(x) < 1.5) continue; g.plain('#e8e8f0', 0.9).sphere(x, 0, z, r.range(0.6, 1.4), 10, 0.5); }
      for (let i = 0; i < 6; i++) { const h = k.halo(i % 2 ? 12 : -12, 6, -12 + i * 5, i % 2 ? '#ff2020' : '#2060ff', 6, 1.5); k.tick(t => { h.visible = Math.sin(t * 8 + i * 2) > 0; }); }
      for (let i = 0; i < 5; i++) k.steam.push([r.range(-10, 10), 0.5, r.range(-10, 10)]);
      k.panic = true;
    }
    g.set('glass', '#8090a0').panel(0, 3, 14.4, 16, 6, N); k.win(0, 3, 14.5, 16, 6, N, '#6080c0', { cols: 8, rows: 2, e: 0.6 });
    k.vista = { pos: [6, 2.5, 12], at: [-2, 3, -10] };
  },

  vaults(k) {
    const { g, r } = k; k.amb = 'hum'; k.music = 'action';
    k.look = roomLook({ env: 'studio', envI: 0.12, fog: ['#0a0c10', 0.03], rim: ['#80c0ff', 0.5], fill: ['#c0d0ff', 0.14], refl: 0, reflK: 0.5 });
    k.shell({ floor: ['polish', '#5a5e64'], wall: ['concrete', '#8a8e94'], ceil: ['concrete', '#5a5e64'], trim: '#2a2c30' });
    k.pipes([-1.8, 3.0, 10], [-1.8, 3.0, -29], 3, '#7a7e84', 0.05);
    for (let z = 8; z > -29; z -= 5) { k.panelLight(0, 3.2, z, 0.3, 1.6, '#d8e8ff', 3, 7); if (z < 5) { k.door(-2.1, z - 2, E, { c: '#6a7078', light: '#ff3020' }); k.door(2.1, z - 2.5, W, { c: '#6a7078', light: '#30ff60' }); } }
    k.door(0, 10.3, N, { w: 2, double: true, c: '#9098a0' });
    g.set('metal', '#60666e').box(-2.1, 2.7, -29.4, 2.1, 3.2, -29.2, '');
    for (const b of k.L.blocks.slice(0, 4)) { const cx = (b[0] + b[2]) / 2; for (let z = b[1] + 0.5; z < b[3]; z += 0.95) { k.m('locker', cx, 0, z, cx < 0 ? E : W, [1, 1.2, 1]); } k.panelLight(cx + (cx < 0 ? 1.7 : -1.7), 3.2, -38, 0.3, 8, '#c0d8ff', 3.5, 9); }
    k.m('vault', 0, 0, -45.2, S, 1.1); k.lamp(0, 2.2, -43.5, '#ff3040', 4, 7);
    k.boxSign('RESEARCH STORAGE', '#fff', '#802020', 0, 2.8, -46.1, 0.45, S);
    g.glow('#ff2030', 3).box(-0.01, 0.01, -44, 0.01, 0.02, 10, '');
    k.vista = { pos: [0.8, 1.7, 6], at: [0, 1.4, -20] };
  },

  train(k) {
    const { g, r, v } = k, plane = v === 'plane', dawn = v === 'dawn'; k.amb = plane ? 'plane' : 'train'; k.music = dawn ? 'sad' : 'calm';
    k.look = roomLook({ env: plane ? 'hotel' : 'studio', envI: plane ? 0.35 : 0.2, fog: null, rim: [dawn ? '#ffa070' : '#c0d0ff', 0.4], fill: ['#ffffff', 0.15], ambI: 0.5 });
    const Wd = 1.9, H = 2.6; k.h = H; k.camAreas = [[-1.7, -9.5, 1.7, 9.5]];
    const wallC = plane ? '#d8d0c0' : '#8a9098', wm = plane ? 'leather' : 'metal';
    g.set('carpet', plane ? '#3a2a40' : '#3a3c40').floor(-Wd, -10, Wd, 10); g.set('plaster', plane ? '#e0dcd4' : '#a0a4a8').ceil(-Wd, -10, Wd, 10, H);
    g.set(wm, wallC).room(-Wd, 0, -10, Wd, H, 10, 'xXyY');
    for (const s of [-1, 1]) {
      const x0 = s < 0 ? -Wd - 0.1 : Wd, x1 = x0 + 0.1;
      g.set(wm, wallC).box(x0, 0, -10, x1, 1.0, 10, '').box(x0, 1.9, -10, x1, H, 10, '');
      for (let z = -10; z < 10; z += 2) g.set(wm, wallC).box(x0, 1.0, z, x1, 1.9, z + (plane ? 1.4 : 0.5), '');
      g.glow(plane ? '#ffd8a0' : '#e0f0ff', 2.5).box(s * 0.9 - 0.08, H - 0.03, -9.5, s * 0.9 + 0.08, H, 9.5, 'Y');
    }
    for (let z = -8; z <= 8; z += 4) k.lamp(0, 2.2, z, plane ? '#ffd8a0' : dawn ? '#ffb080' : '#d8e8ff', 2.2, 7);
    // seats: marks sit at |x| ~ 0.7 facing across or along
    const seatAt = (x, z, ry) => { if (plane) k.on(x, z, ry, g => { g.set('leather', '#6a4a3a').box(-0.35, 0.1, -0.35, 0.35, 0.48, 0.35, '').box(-0.35, 0.48, -0.45, 0.35, 1.25, -0.28, '').box(-0.42, 0.1, -0.4, -0.33, 0.68, 0.3, '').box(0.33, 0.1, -0.4, 0.42, 0.68, 0.3, ''); }); else k.on(x, z, ry, g => { g.set('fabric', '#2a4a7a').box(-0.4, 0.38, -0.25, 0.4, 0.48, 0.25, '').box(-0.4, 0.48, -0.3, 0.4, 1.0, -0.22, ''); g.plain('#555', 0.4, 0.8).box(-0.35, 0, -0.2, 0.35, 0.38, 0.2, 'y'); }); k.seat(x, z); };
    for (const m of ['seat', 'seat2', 'a', 'c']) { const [x, z, ry] = k.L.marks[m]; if (plane || (dawn && m.startsWith('seat'))) seatAt(x - Math.sin(ry) * 0.05, z, ry); }
    if (!plane) { for (const s of [-1, 1]) for (let z = -8; z <= 8; z += 0.9) if (Math.abs(z) > 1.5 || !dawn) k.on(s * 1.6, z, s > 0 ? W : E, g => g.set('fabric', '#2a4a7a').box(-0.44, 0.38, -0.25, 0.44, 0.48, 0.25, '').box(-0.44, 0.48, -0.3, 0.44, 1.0, -0.22, '')); for (let z = -7; z <= 7; z += 3.5) g.chrome().cyl(z % 2 ? 1.25 : -1.25, 0, z, 0.02, H, 6); for (let i = 0; i < 6; i++) k.sign(k.atlas.poster(i), (i % 2 ? 1 : -1) * 1.89, 2.25, -7 + i * 2.8, 1.2, 0.5, i % 2 ? W : E, 0.4); }
    else { k.rtable(0, 0.15, 0.3, 0.7, '#3a2a20'); g.plain('#c07020', 0.1, 0, 0.3).cyl(0.05, 0.7, 0.15, 0.04, 0.09, 8); for (let z = -8; z < 8; z += 3) if (Math.abs(z) > 2 && Math.abs(z - 4) > 1.5 && Math.abs(z + 4) > 1.5) { seatAt(-1.3, z, N); seatAt(1.3, z, N); } }
    k.door(0, -10, S, { c: wallC }); k.door(0, 10, N, { c: wallC });
    // moving world outside
    const out = new THREE.Group(); k.group.add(out);
    if (plane) { k.sky('atmos', { top: '#2a5aa0', hor: '#c8d8ec', bot: '#e8ecf0', sun: '#fff0e0', dir: [1, 0.3, 0], k: 1.3, p: [0.4, 0.3, 0, 0] }); }
    else if (dawn) {
      k.sky('atmos', { top: '#3a4a6a', hor: '#e09060', bot: '#302820', sun: '#ff9050', dir: [1, 0.06, -0.2], p: [0.5, 0.25, 0, 0] });
      g.plain('#3a2e26', 1, 0, 0.5).floor(-500, -500, 500, 500, -3, { seg: 1e9 });
      const mat = new THREE.MeshBasicMaterial({ color: '#2a201c' }), red = new THREE.MeshBasicMaterial({ color: new THREE.Color(8, 0.5, 0.3) }); k.own.push(mat, red);
      const geo = new THREE.BoxGeometry(1, 1, 1), cyl = new THREE.CylinderGeometry(0.5, 0.7, 1, 12);
      for (let i = 0; i < 50; i++) { const s = i % 2 ? 1 : -1, h = r.range(5, 40), m = new THREE.Mesh(i % 3 ? geo : cyl, mat); m.scale.set(r.range(3, 15), h, r.range(3, 15)); m.position.set(s * r.range(30, 200), h / 2 - 3, r.range(-300, 300)); out.add(m); if (h > 28) { const b = new THREE.Mesh(geo, red); b.scale.setScalar(1.2); b.position.set(m.position.x, h - 2, m.position.z); out.add(b); } }
      k.own.push({ traverse: f => { f({ geometry: geo }); f({ geometry: cyl }); } });
      k.tick((t, dt) => { for (const m of out.children) { m.position.z += dt * 25; if (m.position.z > 300) m.position.z -= 600; } });
    } else {
      const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.6) }), geo = new THREE.BoxGeometry(0.1, 0.15, 3); k.own.push(mat, { traverse: f => f({ geometry: geo }) });
      for (let i = 0; i < 16; i++) { const m = new THREE.Mesh(geo, mat); m.position.set(i % 2 ? 3 : -3, 1.6, i * 8 - 60); out.add(m); }
      k.tick((t, dt) => { for (const m of out.children) { m.position.z += dt * 40; if (m.position.z > 60) m.position.z -= 128; } });
      k.look.bg = '#050505';
    }
    k.sway = plane ? 0.2 : 1;
    k.vista = { pos: [0.6, 1.6, 6], at: [-0.3, 1.2, -4] };
  },

  bazaar(k) {
    const { g, r } = k; k.amb = 'bazaar'; k.music = 'istanbul'; k.h = 9;
    k.look = roomLook({ env: 'bar', envI: 0.3, fog: ['#2a1c10', 0.02], rim: ['#ffc080', 0.4], fill: ['#ffe0c0', 0.15], ambI: 0.55, bake: 2.5 });
    g.set('cobble', '#c0b0a0').floor(-8, -60, 8, 20);
    // vault
    g.set('plaster', '#c8b090').surf(16, 20, (u, v) => { const a = u * Math.PI; return [Math.cos(a) * 5.5, 5 + Math.sin(a) * 4, 20 - v * 80]; }, { su: 16, sv: 80 });
    for (let z = 18; z > -58; z -= 6) {
      g.plain('#2a5a40', 0.5, 0.6); const pts = []; for (let i = 0; i <= 12; i++) { const a = i / 12 * Math.PI; pts.push([Math.cos(a) * 5.4, 5 + Math.sin(a) * 3.9, z]); } g.tube(pts, 0.1, 6);
      for (const s of [-1, 1]) g.cyl(s * 5.4, 0, z, 0.15, 5, 8);
      // hanging lamps
      for (const x of [-2.5, 0, 2.5]) { const c = r.pick(['#ffb040', '#ff6030', '#40c0ff', '#60ff90', '#ffd080']); g.plain('#111').rod([x, 4.2, z - 3], [x, 8.5, z - 3], 0.01, 3); g.glow(c, 4).sphere(x, 4.1, z - 3, 0.18, 8, 1.3); }
      k.lamp(0, 3.8, z - 3, '#ffb870', 5, 11, { f: 0.15 });
      if (r() < 0.6) { const i = r.int(0, 7); k.glowSign(k.atlas.neon(['LOKUM', 'SAFRAN', 'SOFT', 'KAHVE', 'PARFÜM', 'ÇAY', 'HALI', 'RAM'][i], NEON[i]), r.range(-2, 2), 6 + r(), z - 1, 2.4, 0.8, S, 1.5); }
    }
    for (const s of [-1, 1]) {
      g.set('byz', '#d0c0b0').box(s > 0 ? 7 : -7.5, 0, -60, s > 0 ? 7.5 : -7, 5.2, 20, 'y');
      g.set('plaster', '#c8b090').box(s > 0 ? 5.4 : -7.5, 5, -60, s > 0 ? 7.5 : -5.4, 5.3, 20, '');
      for (let z = 15; z > -55; z -= 6) {
        const ry = s > 0 ? W : E, t = r.int(0, 2);
        if (t === 0) k.sign(k.atlas.goods(r.int(0, 5), true), s * 6.98, 2, z, 5, 3, ry, 0.6);
        else if (t === 1) for (let i = -1; i <= 1; i++) k.sign(k.atlas.rug(r.int(0, 3)), s * 6.97, 2.2, z + i * 1.8, 1.6, 2.6, ry, 0.15);
        else { k.sign(k.atlas.data(r.int(0, 3), '#40e0a0'), s * 6.97, 2.4, z, 3, 2, ry, 1.2); }
        if (Math.abs(z + 40) > 4 || s > 0) { k.m('spices', s * 6.2, 0, z, ry, 1.2); for (let j = 0; j < 6; j++) g.glow(r.pick(['#ff4020', '#ffb020', '#20a0ff', '#40e080', '#ff40a0']), 2.5).sphere(s * 5.9, 3.3 + r() * 0.8, z - 2 + j * 0.8, 0.13, 8, 1.2); }
        g.set('fabric', r.pick(['#8a2020', '#a06020', '#205060', '#5a2060'])).box(s > 0 ? 5.3 : -7, 4.3, z - 2.8, s > 0 ? 7 : -5.3, 4.9, z + 2.8, '');
        k.lamp(s * 5.8, 3, z, '#ffa860', 2, 6, { noReal: true });
      }
    }
    for (const b of k.L.blocks.slice(0, 4)) k.m('spices', (b[0] + b[2]) / 2, 0, (b[1] + b[3]) / 2, b[0] > 0 ? W : E, 1.2);
    g.set('stone').cbox(2.5, 0, 4, 1.8, 0.5, 1.2); k.mh('horse', 2.5, 0.5, 4, 2.0, 0.3, { tint: '#8a5a3a' });
    k.m('cafe', -5.8, 0, -40, 0); k.m('cafe', -5.8, 0, -42.5, 0); k.boxSign('KAHVEHANE', '#f0d8a0', '#3a1a10', -6.8, 3.8, -41, 0.7, E);
    for (let z = 9; z > -50; z -= 12) k.decal(k.atlas.rug(z & 3), 0, 0.01, z, 2.4, 3.6, 0, { tint: '#b0a090' });
    g.set('byz', '#d0c0b0').box(-8, 0, -56, 8, 10, -55, '').box(-8, 0, 18, 8, 10, 19, '');
    g.glow('#c0d0ff', 1.2).box(-1.5, 0, -54.98, 1.5, 3.5, -54.95, ''); k.lamp(0, 2, -53, '#c0d0ff', 4, 10);
    k.vista = { pos: [-1.5, 1.8, 11], at: [1, 3, -15] };
  },

  phones(k) {
    const { g, r } = k; k.amb = 'lobby'; k.music = 'istanbul';
    k.look = roomLook({ env: 'hotel', envI: 0.35, fog: null, refl: 0, reflK: 0.6, rim: ['#ffd8a0', 0.3], ambI: 0.55 });
    k.shell({ floor: ['marble', '#d0c8b8'], wall: ['plaster', '#b8a888'], ceil: ['plaster', '#c8c0b0'], wains: ['panels', '#ffffff', 1.1], trim: '#3a2a1a' });
    k.m('ctable', -2.25, 0, 4.75, E, 1.3); k.m('armchair', -2.25, 0, 6.0, N); k.m('lounge', -3.8, 0, 4.75, E);
    k.decal(k.atlas.rug(0), -2.3, 0.01, 4.5, 4, 5);
    // gift shop
    k.counter(3.2, 2.2, 4, 7.8, 1.0, ['wood', '#c0a080'], ['#d8d0c0', 0.2, 0]);
    for (let z = 2.8; z < 7.5; z += 0.8) k.m(r.pick(['vase', 'bvase', 'pot']), 3.6, 1.0, z, r() * 6, 0.8);
    k.m('shelf', 5.9, 0, 3.5, W); k.m('shelf', 5.9, 0, 6.5, W); k.mh('statue', 5, 0, 5, 1.5, W);
    k.boxSign('ANTIQUES · GIFTS', '#f0d8a0', '#2a1a10', 6.1, 3.2, 5, 0.6, W);
    k.m('chand', 0, 2.9, 4, 0, 1.3); k.lamp(0, 2.8, 4, '#ffd8a0', 4, 12, { f: 0.15 }); k.lamp(4, 2.8, 5, '#ffd8a0', 2.5, 7); k.lamp(-3, 2.8, 0, '#ffd8a0', 2.5, 8);
    for (const z of [1, 8]) k.frame(k.atlas.art(z), -6.3, 2.2, z, 1.6, 1.3, E);
    k.plant(-5.6, 9.6); k.plant(5.6, -1.6); k.plant(-5.6, -1.6);
    k.door(0, 10.3, N, { w: 2.4, h: 2.8, double: true, c: '#a08050' });
    // the rank of phones
    k.spots.phones = [];
    for (const z of [-5, -9.5]) { k.m('payphones', -1.78, 0, z, E); for (let i = 0; i < 5; i++) k.spots.phones.push([-1.5, 1.9, z + 1.6 - i * 0.8]); }
    k.spots.phones.sort((a, b) => a[2] - b[2]);
    // where a call is staged, and which way the camera faces afterwards
    k.call = { at: [-0.8, -8.4], yaw: -2.85, cam: [-0.55, -9.9], leave: 0 };
    k.m('vending', 0, 0, -13.9, S); k.lamp(0, 1.5, -13, '#ff8060', 2, 5);
    for (const z of [-4, -8, -12]) k.panelLight(0, 4, z, 0.6, 0.6, '#fff0d8', 3, 7);
    k.vista = { pos: [1.5, 1.8, 9.5], at: [-0.5, 1.5, -6] };
  },
};
