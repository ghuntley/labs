// Villa Straylight and the beach.
import * as THREE from './three.js';
import { N, S, E, W } from './kit.js';
import { holoMat } from './fx.js';
import { boulder } from './sets2.js';
import { shipLook } from './sets3.js';

const villaLook = (o = {}) => ({ env: 'bar', envI: 0.12, bg: '#060404', fog: ['#0e0a08', 0.03], bake: 3, rim: ['#ffc080', 0.4], fill: ['#ffd8b0', 0.14], amb: '#a08870', ambI: 0.4, grade: { bloom: 0.08, contrast: 1.07, vig: 0.5, sat: 0.95 }, ...o });

function along(e, step, f, margin = 1) { const n = Math.floor((e.len - margin * 2) / step); for (let i = 0; i <= n; i++) { const o = (i - n / 2) * step; f(e.x + Math.cos(e.ry) * o, e.z - Math.sin(e.ry) * o, e.ry, i); } }
const out = (x, z, ry, d) => [x + Math.sin(ry) * d, z + Math.cos(ry) * d];

export const SETS4 = {
  stray(k) {
    const { g, r, v } = k, dark = v === 'dark', raw = v === 'stripped'; k.amb = raw ? 'hum' : 'villa'; k.music = 'stray';
    k.look = raw ? shipLook({ rim: ['#ffb060', 0.5] }) : villaLook(dark ? { envI: 0.02, bake: 0.5, glow: 0.15, realK: 0.3, fill: ['#8090c0', 0.08], fog: ['#040406', 0.04] } : {});
    if (raw) k.shell({ floor: ['grate', '#5a5c60'], wall: ['metal', '#6a6c70'], ceil: ['metal', '#4a4c50'], pad: 0.5 });
    else k.shell({ floor: ['carpet', '#5a1c1c'], wall: ['jacquard', '#5a4a3a'], ceil: ['panels', '#c0a090'], wains: ['panels', '#ffffff', 1.3], trim: '#2a1a10', pad: 0.5 });
    let i = 0;
    for (const e of k.walls) {
      if (e.len < 2) continue;
      along(e, 4, (x, z, ry) => {
        i++; const [ox, oz] = out(x, z, ry, 0.35);
        if (raw) { k.pipes([x, 0, z], [x, 4.5, z], 1, '#8a8c90', 0.08); const ey = 1 + r() * 2; g.plain('#c8a060', 0.3).push(x, 0, z, ry).box(-1.5, ey, 0, 1.5, ey + 0.08, 0.02, 'z').pop(); if (i % 2) { g.glow('#ffb050', 5).cbox(ox, 3.2, oz, 0.25, 0.25, 0.25, ''); k.lamp(ox, 3, oz, '#ffb050', 4, 9); } return; }
        if (Math.abs(z + 60) < 3 || Math.abs(z + 58) < 2.5 || (x < -8 && Math.abs(z + 40) < 2)) return;
        const t = i % 4;
        if (t === 0) k.sconce(x, 2.4, z, ry, '#ffc080', 3.5, 8);
        else if (t === 1) { k.m('vitrine', ox, 0, oz, ry); k.lamp(...(([a, b]) => [a, 2.6, b])(out(x, z, ry, 1.2)), '#ffd8a0', 2.5, 6); }
        else if (t === 2) { k.frame(k.atlas.art(i >> 2), x, 2.5, z, 1.8, 1.5, ry); k.lamp(...(([a, b]) => [a, 3.4, b])(out(x, z, ry, 1)), '#ffd8a0', 2.5, 6); }
        else { k.door(x, z, ry, { w: 1.4, h: 2.8, mat: 'wood', c: '#a07050', frame: '#1a100a' }); }
        g.set('wood', '#805030').push(x, 0, z, ry).box(1.9, 0, 0, 2.1, 4.5, 0.12, 'zy').pop();
      }, 1.5);
    }
    if (!raw) {
      for (let z = 8; z > -78; z -= 7) if (z > -28 || z < -48) k.decal(k.atlas.rug((z + 100) % 4), 0, 0.01, z, 2.8, 4.4, 0, { tint: '#c0b0a0' });
      for (let j = 0; j < 12; j++) k.decal(k.atlas.rug(j % 4), -6 + (j % 4) * 4, 0.01 + j * 0.001, -32 - ((j / 4) | 0) * 5.5, 3.8, 5.3, 0, { tint: '#c0b0a0' });
      for (let z = 10; z > -80; z -= 4) if (z > -29 || z < -47) g.set('wood', '#604030').box(-2.7, 4.2, z - 0.15, 2.7, 4.5, z + 0.15, 'Y');
      k.m('chandelier', 0, 0.1, -38, 0, 0.75); k.lamp(0, 2.5, -38, '#ffd8a0', 8, 16, { f: 0.08 }); k.lamp(3, 3, -35, '#ffd8a0', 2, 8); k.lamp(-3, 3, -41, '#ffd8a0', 2, 8);
      g.set('marble', '#d0c8c0').cyl(0, 0, -38, 2.2, 0.08, 32);
      k.m('door', -8.4, 0, -40, E, 1.1); k.lamp(-7, 3, -40, '#ffc080', 3, 7);
      k.m('drawers', -4.5, 0, -14.0, N); k.m('drawers', -4.5, 0, -20.0, S); k.m('drawers', -6.2, 0, -20.0, S);
      k.m('gcab', -7.8, 0, -17, E);
      k.frame(k.atlas.largeGlass(), 2.7, 2.1, -58, 1.8, 3, W, '#202020'); k.lamp(1.5, 3, -58, '#e0e8ff', 3, 6);
      k.m('cryo', -2.6, 0, -60, E, 1.1); k.m('cryo', -2.6, 0, -64.5, E, 1.1); k.lamp(-1.5, 2, -62, '#60a0ff', 3, 7);
      k.m('gcab', 8, 0, -67, W); k.m('gclock', 5, 0, -70.2, S); k.lamp(5, 3, -67, '#ff6040', 3, 8);
      k.m('cconsole', -6.5, 0, -45.9, S); k.m('drawers', 6.5, 0, -45.9, S); k.m('statue', 7.5, 0, -30.5, -0.7); k.m('statue', -7.5, 0, -30.5, 0.7);
      g.set('rock', '#3a3430').box(-2.7, 0, -80.6, 2.7, 4.5, -80.3, ''); g.plain('#000', 1).box(-1.5, 0, -80.3, 1.5, 3.2, -80.28, '');
    } else {
      for (let z = 8; z > -28; z -= 9) { k.crates(2, z, 3, 0.3); g.plain('#c08020', 0.6).cable([-2.5, 4.3, z], [2.5, 4.3, z - 3], 1, 0.03); }
      g.set('metal', '#50545a').cyl(0, 0, -38, 2, 4.5, 16); k.lamp(0, 3, -34, '#ffb050', 4, 10);
    }
    // dock end: grate and console
    g.set('grate', '#808080').box(-2.72, 0.2, 5, -2.6, 2.2, 7, '');
    k.m('console', -2.45, 0, -2, E); k.lamp(-1.5, 2, -2, '#80c0ff', 2, 5);
    g.plain('#111').box(-2.7, 2.1, -2.7, -2.6, 3.0, -1.3, ''); k.sign(k.atlas.data(3, '#80c0ff'), -2.59, 2.55, -2, 1.3, 0.8, E, 1.2);
    k.spots.screen = [-2.56, 2.55, -2, E, 1.3, 0.8];
    k.door(0, 12.5, N, { w: 2.4, h: 3, double: true, c: '#60666e', light: '#40ff80' });
    k.spots.cart = [0, 0, -12];
    k.vista = { pos: [1, 1.8, 10], at: [0, 1.8, -20] };
  },

  chamber(k) {
    const { g, r } = k; k.amb = 'villa'; k.music = 'dread';
    k.look = villaLook({ rim: ['#ff8060', 0.5], fog: ['#120806', 0.04] });
    k.shell({ floor: ['parquet', '#806050'], wall: ['velvet', '#4a1418'], ceil: ['panels', '#a08070'], wains: ['panels', '#c0a090', 1.2], trim: '#1a0e08' });
    k.decal(k.atlas.rug(0), 0.5, 0.01, 0, 5, 7);
    k.m('gbed', -4.25, 0, -4, S, 1.4);
    for (const [x, z] of [[-5.4, -5.4], [-3.1, -5.4], [-5.4, -2.6], [-3.1, -2.6]]) g.set('wood', '#604030').cyl(x, 0, z, 0.07, 3.2, 8);
    g.set('velvet', '#5a1018').box(-5.5, 3.1, -5.5, -3, 3.4, -2.5, '').box(-5.5, 0, -5.5, -5.4, 3.1, -2.5, '');
    // a quilt over a still shape
    g.set('jacquard', '#8a7a60').surf(12, 6, (u, v) => [-4.8 + u * 2, 0.02 + Math.sin(u * 3.14) ** 0.5 * Math.sin(v * 3.14) * 0.25, -2.0 - v * 0.8], { su: 2, sv: 1 });
    // throne
    k.on(2.5, -3.5, S, g => { g.set('wood', '#604030').box(-0.9, 0, -0.9, 0.9, 0.1, 0.9, 'y'); });
    k.on(2.5, -2.3, S, g => { g.set('velvet', '#6a1020').box(-0.45, 0.3, -0.4, 0.45, 0.48, 0.4, '').box(-0.5, 0.3, -0.55, 0.5, 2.2, -0.38, '').box(-0.55, 0.3, -0.4, -0.42, 0.75, 0.4, '').box(0.42, 0.3, -0.4, 0.55, 0.75, 0.4, ''); g.plain('#c8a040', 0.3, 1).box(-0.55, 2.2, -0.57, 0.55, 2.35, -0.36, '').sphere(-0.5, 2.45, -0.46, 0.1, 8).sphere(0.5, 2.45, -0.46, 0.1, 8); for (const x of [-0.45, 0.45]) for (const z of [-0.4, 0.35]) g.cyl(x, 0, z, 0.05, 0.3, 6); });
    k.seat(2.5, -2.2);
    k.m('rtable', 3.6, 0, -2.2, 0, 0.7); for (let i = 0; i < 5; i++) g.plain(r.pick(['#c08020', '#e0e0e0', '#803020']), 0.2, 0, 0.1).cyl(3.6 + r.range(-0.25, 0.25), 0.7, -2.2 + r.range(-0.25, 0.25), 0.04, 0.1 + r() * 0.2, 8);
    k.m('desk', 0.25, 0, -5.7, S, 1.1, { tint: '#806050' }); k.m('banklamp', -0.4, 0.87, -5.8); k.lamp(-0.4, 1.6, -5.4, '#c0ffc0', 1.5, 4);
    k.m('gcab', 5.7, 0, 0, W); k.m('gcab', 5.7, 0, 2, W); k.m('gclock', -5.9, 0, 3, E); k.m('drawers', -5.9, 0, 0.5, E);
    for (const [x, z, ry, i] of [[0.2, -6.3, S, 1], [4, -6.3, S, 5], [6.3, -3.5, W, 9], [-3, 6.3, N, 2]]) k.frame(k.atlas.art(i), x, 2.5, z, 1.5, 1.3, ry);
    k.m('chand', 1, 3, -0.5, 0, 1.3); k.lamp(1, 2.8, -0.5, '#ffb070', 4, 10);
    k.sconce(-6.3, 2.3, -1, E, '#ff9050', 2.5, 7); k.sconce(3, 2.3, 6.3, N, '#ff9050', 2.5, 7); k.lamp(2.5, 2.5, -0.8, '#ffc090', 2, 5);
    k.door(0, 6.3, N, { w: 1.8, h: 2.8, mat: 'wood', c: '#805040', double: true });
    k.vista = { pos: [-1.5, 1.8, 5.5], at: [1.5, 1.2, -3] };
  },

  hangar(k) {
    const { g, r } = k; k.amb = 'hangar'; k.music = 'tense';
    k.look = shipLook({ env: 'hall', envI: 0.2, fog: ['#10141a', 0.02], rim: ['#ffb060', 0.5] });
    k.shell({ floor: ['cfloor', '#5a5c60'], wall: ['corr', '#4a4e56'], ceil: ['metal', '#2a2c30'], pad: 1.5 });
    g.plain('#6a5a30', 0.6, 0.6);
    for (let z = -15; z <= 12; z += 6) { g.box(-13.5, 11, z - 0.2, 13.5, 11.5, z + 0.2, ''); for (const s of [-13, 13]) g.cbox(s, 0, z, 0.5, 14, 0.5); for (let x = -12; x < 12; x += 3) g.rod([x, 11.5, z], [x + 1.5, 13.8, z], 0.06); }
    for (const x of [-8, 0, 8]) g.box(x - 0.2, 11.5, -17, x + 0.2, 11.9, 13, '');
    k.L.blocks.forEach((b, i) => {
      g.plain('#c8a020', 0.6).lathe(b[0], 0.01, b[1], [[b[2] + 0.8, 0], [b[2] + 0.6, 0]], 32);
      g.plain('#3a3c40', 0.5, 0.7).cbox(b[0], 0, b[1], 2, 0.8, 3);
      if (i === 0) k.m('garvey', b[0], 2.0, b[1], 0.5, 0.9); else k.m('lifeboat', b[0], 2.3, b[1], i * 2, 0.75);
      k.lamp(b[0] + 3, 6, b[1] + 3, i === 1 ? '#ffb060' : '#c0d8ff', 8, 16, { f: 0.05 }); g.glow('#e0ecff', 6).cbox(b[0] + 3, 10.9, b[1] + 3, 1.5, 0.1, 1.5, ''); k.shaft(b[0] + 3, 10.9, b[1] + 3, '#c0d8ff', 4, 11, 0.06, 0.6);
      k.m('chest', b[0] + b[2] * 0.8, 0, b[1], i); k.steam.push([b[0] - 1, 1, b[1] + 1]);
    });
    for (let i = 0; i < 10; i++) k.m(r.pick(['module', 'barrel', 'crate', 'canister']), r.pick([-12.8, 12.8]), 0, r.range(-15, 12), r() * 6, 1.2);
    g.plain('#c8a020', 0.5, 0.6); g.rod([-0.3, 0, -16.5], [-0.3, 14, -16.5], 0.04).rod([0.3, 0, -16.5], [0.3, 14, -16.5], 0.04); for (let y = 0.3; y < 14; y += 0.35) g.rod([-0.3, y, -16.5], [0.3, y, -16.5], 0.02, 4);
    k.lamp(0, 3, -15, '#40ff80', 3, 8); g.glow('#40ff80', 5).cbox(0, 3.5, -17.4, 1, 0.2, 0.1, '');
    k.lamp(-9, 4, 8, '#8090c0', 3, 12, { f: 0.1 });
    k.boxSign('BAY 3', '#111', '#c8a020', 0, 7, -17.3, 1.5, S, { e: 0.5 });
    k.vista = { pos: [-10, 3, 11], at: [2, 3, -8] };
  },

  cave(k) {
    const { g, r } = k; k.amb = 'cave'; k.music = 'dread'; k.h = 4;
    k.look = villaLook({ env: 'night', envI: 0.04, fog: ['#05060a', 0.045], rim: ['#80a0ff', 0.5], fill: ['#8090c0', 0.12] });
    g.set('gravel', '#2a2624').floor(-5, -56, 5, 12);
    const nz = (a, z) => 1 + 0.12 * Math.sin(z * 0.7 + a * 3) + 0.08 * Math.sin(z * 1.9 + a * 7) + 0.05 * Math.sin(z * 4.1 + a * 11);
    g.set('rock', '#5a504a').surf(16, k.d ? 120 : 50, (u, v) => { const a = -0.3 + u * (Math.PI + 0.6), z = 12 - v * 68, n = nz(a, z); return [Math.cos(a) * 3.4 * n, Math.sin(a) * 4.2 * n, z]; }, { su: 12, sv: 68 });
    g.set('rock', '#5a504a').box(-5, 0, 11, 5, 6, 12, ''); g.glow('#20c0d0', 1.5).box(-3, 0, -54, 3, 4, -53.9, ''); k.lamp(0, 2, -51, '#20c0d0', 6, 16);
    for (const m of ['h1', 'h2', 'h3', 'h4', 'h5']) { const [x, z] = k.L.marks[m]; k.m('projector', x, -0.6, z - (m === 'h3' ? 0.8 : 0), 0, 0.8); k.lamp(x, 1.5, z, m === 'h5' ? '#ff8040' : '#ff60a0', 2.5, 7); }
    // ruined towers at h5
    const ruins = new THREE.Group(); k.add(ruins, -2, 0, -32); const hm = holoMat('#ff8040', 1, { freq: 80 });
    for (let i = 0; i < 9; i++) { const h = r.range(0.3, 1.6), m = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.15, h, 6), hm); m.position.set(r.range(-0.5, 0.5), h / 2, r.range(-0.8, 0.8)); m.rotation.z = r.range(-0.3, 0.3); ruins.add(m); }
    const horror = k.holo(new THREE.TorusKnotGeometry(0.5, 0.15, 64, 8, 3, 5), '#c040ff', 2, 1.5, -20, 1.2); k.tick(t => { horror.rotation.y = t; horror.scale.set(1, 1.5 + Math.sin(t * 3) * 0.1, 1); });
    for (let z = 4; z > -50; z -= 8) { k.lamp(0, 3, z, '#6070a0', 1.5, 9, { noReal: true }); g.glow('#8090ff', 2).cbox(z % 16 ? 2.6 : -2.6, 0.05, z, 0.1, 0.05, 0.4); }
    for (let i = 0; i < 6; i++) g.chrome('#a0a0a0', 0.3).box(2.9, 1 + (i % 2) * 0.5, 1 + (i >> 1) * 0.6, 2.95, 1.4 + (i % 2) * 0.5, 1.5 + (i >> 1) * 0.6, '');
    for (let i = 0; i < 20; i++) boulder(g, r, r.pick([-1, 1]) * 3, r.range(-50, 8), r.range(0.3, 0.7), '#4a4440');
    k.vista = { pos: [0.5, 1.7, 4], at: [0, 1.5, -20] };
  },

  pool(k) {
    const { g, r, v } = k, dark = v === 'dark'; k.amb = 'pool'; k.music = dark ? 'dread' : 'stray'; k.h = 9;
    k.look = { env: 'night', envI: 0.05, bg: '#020406', fog: ['#040a0e', 0.025], bake: 3, refl: 0.02, rim: ['#60d8e8', 0.5], fill: ['#90c0c8', 0.13], skin: 2.2, skinGrey: 0.55, amb: '#408090', ambI: 0.35, grade: { bloom: 0.1, contrast: 1.08, vig: 0.5 } };
    // floor around the pool
    g.set('dtiles', '#6a7078').floor(-22, 2, 22, 20).floor(-22, -26, 22, -8).floor(-22, -8, -3, 2).floor(3, -8, 22, 2);
    const K = dark ? 0.45 : 1;
    g.set('tiles', '#30c8d8', { e: 0.3 * K }).floor(-3, -8, 3, 2, -1.6); g.room(-3, -1.6, -8, 3, 0, 2, 'yY', {});
    k.water(-3, -8, 3, 2, -0.15, '#10a0b8', { wave: 0.3, scale: 1.5, e: 0.16 * K });
    k.look.refl = -0.15; k.look.reflK = 0.5;
    g.plain('#d8d8d0', 0.5).box(-3.3, 0, 2, 3.3, 0.08, 2.3).box(-3.3, 0, -8.3, 3.3, 0.08, -8).box(-3.3, 0, -8, -3, 0.08, 2).box(3, 0, -8, 3.3, 0.08, 2);
    for (const z of [-6, -3, 0]) k.lamp(0, 1.5, z, '#30d8f0', 7 * K, 24, { f: 0.05 });
    k.lamp(0, 7, -3, '#30c0e0', 4 * K, 25, { f: 0.03, noReal: true });
    // cavern
    g.set('rock', '#7a7c80').surf(64, 12, (u, v) => { const a = u * 6.2832, n = 1 + 0.06 * Math.sin(a * 7) + 0.04 * Math.sin(a * 13 + v * 5), rr = (1 - v * v * 0.9) * n; return [Math.cos(a) * 24 * rr, v * 12 - 0.5 + Math.sin(v * 3.14) * 3, -3 + Math.sin(a) * 26 * rr]; }, { su: 120, sv: 30 });
    for (const b of k.L.blocks.slice(1)) { g.set('stone', '#a0a0a8').box(b[0], 0, b[1], b[2], 2.6 + r() * 2, b[3], 'y', { ao: 0.4 }); }
    for (let i = 0; i < 24; i++) { const a = r() * 6.28; boulder(g, r, Math.cos(a) * 21, -3 + Math.sin(a) * 23, r.range(1.5, 4), '#4a4c50'); }
    // stairs behind the start
    for (let i = 0; i < 12; i++) g.set('stone', '#a0a0a8').box(-2, 0, 14.5 + i * 0.4, 2, 0.25 * (i + 1), 14.9 + i * 0.4);
    k.m('diveboard', 0, 0, -9.6, S); k.lift(-0.5, -10, 0.5, -7, 3.05);
    for (const m of ['chair', 'chair2', 'chair3']) { const [x, z, ry] = k.L.marks[m]; if (dark && m === 'chair') continue; k.m('poolchair', x, 0, z, ry); k.seat(x, z, -0.05); }
    k.rtable(6.3, -6, 0.45, 0.75, '#e8e8e4'); for (let i = 0; i < 3; i++) g.plain('#c0e0ff', 0.05, 0.8).cyl(6.3 + Math.cos(i * 2) * 0.2, 0.75, -6 + Math.sin(i * 2) * 0.2, 0.04, 0.15, 8);
    k.m('umbrella', 6.8, 0, -6.6, 0, 1, { tint: '#a0a0a0' });
    k.m('futon', -8, 0, 8, E, 1, { tint: '#a0a0b0' }); k.lift(-9.2, 6.8, -6.8, 9.2, 0.24);
    if (!dark) { k.lamp(5, 3, -3, '#ffd8b0', 2.5, 8); k.lamp(-8, 3, 8, '#ffd8b0', 2, 7); }
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28; k.lamp(Math.cos(a) * 17, 4, -3 + Math.sin(a) * 18, '#2a80b0', 6 * K, 16, { f: 0.06, noReal: true }); }
    k.vista = { pos: [6, 2.6, 11], at: [-1, 0.5, -5] };
  },

  stacks(k) {
    const { g } = k; k.amb = 'villa'; k.music = 'stray';
    k.look = villaLook({ rim: ['#a0c0ff', 0.4] });
    k.shell({ floor: ['parquet', '#907860'], wall: ['panels', '#ffffff'], ceil: ['panels', '#a09080'], trim: '#1a100a' });
    for (const b of k.L.blocks) {
      g.set('wood', '#604030').box(b[0], 0, b[1], b[2], 3.4, b[3]);
      for (let z = b[1]; z < b[3] - 0.1; z += 2.5) { k.sign(k.atlas.books((z * 2 + 40) % 3 | 0), b[2] + 0.01, 1.7, z + 1.25, 2.4, 3.2, E, 0.05); k.sign(k.atlas.books((z * 2 + 41) % 3 | 0), b[0] - 0.01, 1.7, z + 1.25, 2.4, 3.2, W, 0.05); }
    }
    for (let z = -8; z < 8; z += 2.5) { k.sign(k.atlas.books(1), -7.28, 2, z, 2.4, 3.8, E, 0.05); k.sign(k.atlas.books(2), 7.28, 2, z, 2.4, 3.8, W, 0.05); }
    for (const x of [-3.4, 0, 3.4]) for (const z of [-3, 3]) k.hangLamp(x, 3.2, z, 4.5, '#ffc080', 3, 7);
    k.m('desk', 0, 0, -8.85, S, 1, { tint: '#907060' }); k.m('monitor', 0, 0.79, -8.95, S, 1.6); k.m('deck', 0.6, 0.79, -8.6, S, 1.2);
    k.spots.screen = [0, 1.15, -8.66, S, 0.62, 0.5]; k.lamp(0, 1.6, -8, '#60c0ff', 3, 6);
    k.decal(k.atlas.rug(2), 0, 0.01, 3, 2.6, 4);
    k.door(0, 8.3, N, { w: 1.8, h: 2.8, mat: 'wood', c: '#805040', double: true });
    k.vista = { pos: [1, 1.8, 7], at: [0, 1.5, -8] };
  },

  core(k) {
    const { g } = k; k.amb = 'core'; k.music = 'dread';
    k.look = villaLook({ env: 'studio', envI: 0.12, rim: ['#a0d0ff', 0.6], fill: ['#c0d8ff', 0.15], fog: null });
    k.shell({ floor: ['panels', '#c0a090'], wall: ['panels', '#ffffff'], ceil: ['panels', '#c0a090'], trim: '#1a100a', pad: 0.4 });
    k.decal(k.atlas.chip(), 0, 0.01, 0, 7.6, 7.6, 0.12);
    for (const e of k.walls) along(e, 2, (x, z, ry) => g.plain('#b08a48', 0.3, 1).push(x, 0, z, ry).box(-0.03, 0, 0, 0.03, 5, 0.04, 'z').pop(), 0.9);
    k.m('pedestal', 0, 0.2, 0, 0, 1.2, { e: 0.08, tint: '#50606c' }); k.spots.head = k.obj('head', 0, 1.53, 0, S, 1.3, { wear: 0.2 });
    k.lamp(0, 1.2, 1.2, '#c0e0ff', 1.5, 7); k.lamp(0.6, 3.2, 1.5, '#ffe0c0', 3.5, 8); k.lamp(0, 2.5, -2, '#ff6080', 1.5, 6);
    g.glow('#c0e0ff', 3).lathe(0, 4.95, 0, [[1.5, 0], [1.5, 0.04]], 32); g.disc(0, 4.98, 0, 0.6, 24, -1);
    k.weather('motes', 300, '#c0e0ff', 8);
    k.floatY = 0.5;
    k.vista = { pos: [1.8, 2.0, 3.3], at: [0, 1.8, 0] };
  },

  beach(k) {
    const { g, r, v } = k; k.amb = 'surf'; k.music = 'beach'; k.open = true;
    const P = {
      dusk: { top: '#2a3040', hor: '#8a8490', sun: '#c0a0a0', si: 0.8, dir: [-1, 0.12, -0.5], env: 'dusk', ei: 0.45, fog: '#6a6874' },
      day: { top: '#7a8088', hor: '#b4b8bc', sun: '#e0e4e8', si: 1.4, dir: [-0.5, 0.8, 0.3], env: 'overcast', ei: 0.7, fog: '#a8acb0' },
      dawn: { top: '#4a5870', hor: '#d0b0a0', sun: '#ffc0a0', si: 1.6, dir: [-1, 0.15, -0.6], env: 'dawn', ei: 0.6, fog: '#a8a0a4' },
    }[v] || {};
    const p = { top: '#2a3040', hor: '#8a8490', sun: '#c0a0a0', si: 0.8, dir: [-1, 0.12, -0.5], env: 'dusk', ei: 0.45, fog: '#6a6874', ...P };
    k.look = { env: p.env, envI: p.ei, bg: p.fog, fog: [p.fog, 0.0035], sun: [p.sun, p.si, [p.dir[0], Math.max(0.3, p.dir[1]), p.dir[2]]], refl: 0, reflK: 0.9, bake: 3, rim: [p.sun, 0.4], fill: ['#c0c8d8', 0.12], ambI: 0.7, shadowR: 20, grade: { sat: 0.6, bloom: 0.06, contrast: 1.04, vig: 0.4, grain: 0.035 } };
    k.sky('atmos', { top: p.top, hor: p.hor, bot: p.fog, sun: p.sun, sunK: 0.6, dir: p.dir, p: [0.95, 0.12, 0, 0] });
    const shore = z => -15 + Math.sin(z * 0.05) * 1.5;
    const H = (x, z) => { const d = x - shore(z); let h = d < 0 ? d * 0.08 : Math.min(d, 30) * 0.035; if (x > 30) h += (x - 30) * 0.25 + Math.sin(z * 0.1 + x * 0.2) * 1.2 * Math.min(1, (x - 30) / 8); return h + Math.sin(x * 0.3 + z * 0.2) * 0.04; };
    k.ground = (x, z) => Math.max(-0.1, H(x, z));
    g.set('sand', '#8c8c90').grid(-40, -400, 90, 120, k.d ? 80 : 40, k.d ? 160 : 80, H, (x, y, z) => 0.55 + 0.45 * Math.min(1, Math.max(0, (x - shore(z) - 1) / 5)));
    k.water(-800, -800, -8, 600, 0, '#1a2026', { wave: 0.5, scale: 0.6, foam: 0.25 });
    g.set('water', '#2a3036', { r: 0.5, m: 1, w: 1 }).floor(-22, -400, -12, 120, 0.01, { seg: 50 });
    // surf washing up the sand
    {
      const P = [], U = [], I = [], n = 160;
      const O = [-9, -4, 0, 1.6, 3.2], w = O.length;
      for (let i = 0; i <= n; i++) { const z = 60 - i * 1.8, x = shore(z); O.forEach((o, j) => { P.push(x + o, Math.max(0.04, H(x + o, z) + 0.05), z); U.push(o, z); if (i < n && j < w - 1) { const a = i * w + j; I.push(a, a + 1, a + w + 1, a, a + w + 1, a + w); } }); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); geo.setIndex(I);
      const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(p.hor).lerp(new THREE.Color('#ffffff'), 0.5) } },
        vertexShader: 'varying vec2 v; void main(){ v = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
        fragmentShader: `varying vec2 v; uniform float t; uniform vec3 c;
          float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5); }
          float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
          void main(){ float a = 0.0, lace = n(v*vec2(1.6,1.1)+t*0.15)*0.6+n(v*5.0-t*0.2)*0.4;
            for (int i=0;i<3;i++){ float fi=float(i), ph=fract(t*0.07+fi/3.0+sin(v.y*0.04)*0.3), e=mix(-9.0,2.6,1.0-(1.0-ph)*(1.0-ph))+sin(v.y*0.3+fi*2.0)*0.5+(lace-0.5)*0.8;
              float d=e-v.x; a+=smoothstep(-0.15,0.1,d)*exp(-max(d,0.0)*0.9)*sin(ph*3.1416); }
            a*=smoothstep(0.25,0.7,lace+a*0.3); gl_FragColor=vec4(c, clamp(a,0.0,1.0)*0.5*smoothstep(-228.0,-180.0,v.y)*(1.0-smoothstep(30.0,60.0,v.y))); }` });
      const m = k.add(new THREE.Mesh(geo, mat)); m.renderOrder = 2; k.tick(t => { mat.uniforms.t.value = t; });
    }
    // bunker
    const by = H(19, -92);
    g.set('concrete', '#6a6a68').box(16, by - 0.5, -96, 22, by + 2.8, -88, 'y'); g.set('concrete', '#5a5a58').box(15.6, by + 2.8, -96.4, 22.4, by + 3.3, -87.6, '');
    g.plain('#1a1614', 0.9).box(15.95, by - 0.2, -92.85, 16, by + 2.15, -91.15, ''); g.glow('#ff6020', 0.7).box(15.93, by - 0.2, -92.7, 15.96, by + 2, -91.3, ''); g.glow('#ff8030', 1.1).box(15.92, by - 0.2, -92.55, 15.94, by + 1.3, -91.45, ''); g.glow('#ffb060', 1.6).box(15.91, by - 0.2, -92.35, 15.93, by + 0.7, -91.65, ''); g.glow('#ff8030', 1.8).box(15.97, by + 1.6, -95, 16, by + 1.9, -93.5, '');
    k.lamp(14.5, by + 1.5, -92, '#ff8030', 6, 14); k.halo(15.5, by + 1.2, -92, '#ff8030', 5, 0.6);
    g.plain('#3a2a20', 0.7, 0.6).cyl(20, by + 3.3, -94, 0.12, 1.5, 8);
    g.set('concrete', '#5e5e5c').box(15.5, by + 2.15, -93.2, 16, by + 2.4, -90.8, '').box(15.7, by - 0.5, -96.2, 16.2, by + 2.8, -95.6, 'y').box(15.7, by - 0.5, -88.4, 16.2, by + 2.8, -87.8, 'y');
    g.push(17.5, by + 3.3, -90, 0.3, 1, 0, 0.12); g.set('concrete', '#626260').box(-1.2, 0, -1, 1.2, 0.5, 1, 'y'); g.pop();
    for (let i = 0; i < 7; i++) { const x = 16 + r() * 5, z = -95.5 + r() * 7; g.plain('#3a2a22', 0.8, 0.5).rod([x, by + 3.2, z], [x + r.range(-0.4, 0.4), by + 3.7 + r() * 0.7, z + r.range(-0.4, 0.4)], 0.025); }
    boulder(g, r, 20.5, -92, 3, '#7c7c80', by + 2.6, 0.5); k.steam.push([20, by + 4.8, -94]);
    for (let i = 0; i < 14; i++) boulder(g, r, r.range(22, 34), r.range(-135, -122), r.range(1, 3.5), '#4a4a4e', H(28, -128) - 0.5);
    for (let i = 0; i < 16; i++) { const x = r.range(-5, 28), z = r.range(-150, 20); k.m('drift', x, H(x, z) - 0.05, z, r() * 6, r.range(0.8, 1.5), { tint: '#a0a0a0' }); }
    k.grass(30, -160, 50, 30, 500, 1.1, '#a0a090', H);
    // sea stacks and the stumps of an old groyne
    for (const [x, z, sz] of [[-55, -250, 10], [-70, -262, 6], [-70, -30, 5], [-110, -320, 16], [-48, 30, 4], [-24, -150, 2.2], [-27, -154, 1.4], [-22, -10, 1.6]]) boulder(g, r, x, z, sz, '#55565c', -sz * 0.25, 1.1);
    for (const z0 of [-45, -160]) for (let i = 0; i < 16; i++) { const x = -15 - i * 1.1, h = r.range(0.5, 1.3); if (r() < 0.2) continue; g.plain('#3c3834', 0.9).rod([x, -1, z0], [x + r.range(-0.15, 0.15), h * (1 - i / 30), z0 + r.range(-0.15, 0.15)], 0.13, 6); }
    // the far city, or ruin: broken towers fading into the haze
    const haze = new THREE.Color(p.fog), dark = new THREE.Color('#1e2026');
    for (let i = 0; i < 70; i++) {
      const z = r.range(-640, -420), x = r.range(-80, 260) + (-z - 420) * 0.3, far = (-z - 420) / 220, w = r.range(8, 20), h = r.range(15, 95) * (0.5 + Math.exp(-(((x - 90) / 110) ** 2)));
      const c = '#' + dark.clone().lerp(haze, 0.25 + far * 0.5).getHexString();
      g.push(x, -5, z, r() * 3, 1, r.range(-0.06, 0.06), r.range(-0.08, 0.08)); g.plain(c, 0.9);
      g.box(-w / 2, 0, -w / 2, w / 2, h * 0.7, w / 2, 'y', { seg: 1e9 });
      for (let q = 0; q < 4; q++) { const a = -w / 2 + (q % 2) * w / 2, b = -w / 2 + (q >> 1) * w / 2; g.box(a, h * 0.7, b, a + w / 2, h * r.range(0.75, 1.05), b + w / 2, 'y', { seg: 1e9 }); }
      if (r() < 0.3) g.box(-w / 4, h * 0.7, -w / 4, w / 4, h * 1.2, w / 4, 'y', { seg: 1e9 });
      if (r() < 0.25) for (let q = 0; q < 3; q++) g.glow('#ffb070', 2).cbox(r.range(-w / 3, w / 3), h * r.range(0.2, 0.65), w / 2 + 0.2, 1.6, 2, 0.4);
      g.pop();
    }
    g.plain('#' + dark.clone().lerp(haze, 0.3).getHexString(), 0.9).surf(30, 2, (u, q) => [-120 + u * 800, q * (10 + 8 * Math.sin(u * 9) * Math.sin(u * 23) + u * 20) * Math.min(1, u * 8) - 4, -400 - Math.sin(u * 5) * 30]);
    for (let i = 0; i < 6; i++) { const gl = k.obj('gull', 0, 0, 0, 0, 1.3, { shadow: false }); k.tick((t, dt, cam) => { const a = t * 0.25 + i * 1.1, cz = cam ? Math.round(cam.z / 60) * 60 : -40; gl.position.set(-15 + Math.cos(a) * (15 + i * 3), 12 + i * 2, cz - 20 + Math.sin(a) * 15); gl.rotation.set(0, -a, 0.3); }); }
    k.vista = { pos: [4, 2.2, -60], at: [-6, 2, -110] };
  },

  bunker(k) {
    const { g, r } = k; k.amb = 'fire'; k.music = 'beach';
    k.look = villaLook({ env: 'overcast', envI: 0.06, rim: ['#ff9040', 0.6], fill: ['#ffc090', 0.12], fog: ['#100a06', 0.04], grade: { bloom: 0.1, sat: 0.9, contrast: 1.06, vig: 0.5 } });
    k.shell({ floor: ['cfloor', '#5a5854'], wall: ['grime', '#a0a0a0'], ceil: ['concrete', '#4a4a48'] });
    k.m('stove', 0, 0, -3.2, S, 1); k.lamp(0, 0.8, -2.5, '#ff8030', 6, 10); k.fires.push([0, 0.35, -2.85]);
    for (let i = 0; i < 5; i++) k.m('drift', 1.4, i * 0.12, -3.4 + (i % 2) * 0.2, 0.1 * i, 0.4);
    // nest of blankets
    g.set('fabric', '#5a5048').box(-3.6, 0, -2.8, -1.7, 0.15, -0.4, 'y'); g.set('fabric', '#6a3a30').box(-3.5, 0.15, -1.6, -1.9, 0.22, -0.5, 'y'); g.set('fabric', '#8a8478').box(-3.5, 0.15, -2.6, -3.1, 0.3, -0.8, 'y');
    k.seat(-2.2, -1.5, -0.32);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) k.m('module', 2.6, j * 0.45, 1.9 + i * 0.5, E, [0.6, 0.55, 0.6], { tint: '#8a9070' });
    k.sign(k.atlas.box('EMERG. RATION', '#111', '#b0a880', { sub: 'HI-PRO TYPE AG-8' }), 2.3, 0.7, 2.4, 0.8, 0.2, W, 0);
    for (let z = -1.4; z < 2.6; z += 0.9) for (let j = 0; j < r.int(2, 4); j++) k.m('module', 7.9, j * 0.6, z, W, 0.75, { tint: r.pick(['#8a9070', '#a09880', '#707868']) });
    k.m('sshelf', 5.5, 0, -1.5, S); k.m('jerry', 5, 0, 2.5, 1, 1.5); k.m('canister', 6.5, 0, 2.3, 0, 0.7);
    k.lamp(6, 2, 0.5, '#ffb070', 2, 6);
    // slit windows and door
    g.glow('#8090b0', 1.2).box(-3.8, 1.7, -1, -3.78, 1.95, 1.5, ''); k.lamp(-3, 1.8, 0.2, '#8090c0', 1.5, 6);
    g.plain('#101216', 0.8).box(-0.7, 0, 3.77, 0.7, 2.1, 3.8, ''); g.glow('#60708a', 0.8).box(-0.6, 0, 3.76, 0.6, 2.0, 3.77, '');
    k.spots.wall = [3.78, 1.4, -2.6, W];
    k.spots.day = [0, 2, 0];
    k.vista = { pos: [1.8, 1.6, 3.2], at: [-1, 0.8, -3] };
  },
};
