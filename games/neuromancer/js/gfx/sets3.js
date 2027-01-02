// Orbit: Zion, Marcus Garvey, Freeside, Haniwa.
import * as THREE from './three.js';
import { N, S, E, W, NEON } from './kit.js';
import { holoMat } from './fx.js';
import { canvasTex } from './assets.js';
import { nightLook, roomLook } from './sets1.js';
import { dayLook, SPINDLE_DAY, SPINDLE_NIGHT, boulder } from './sets2.js';

const RASTA = ['#c02a20', '#e0b020', '#2a8a3a'];
export const shipLook = (o = {}) => ({ env: 'studio', envI: 0.15, bg: '#050506', fog: ['#0a0a0c', 0.03], bake: 3, rim: ['#80c0ff', 0.45], fill: ['#c0d0e0', 0.15], amb: '#8090a0', ambI: 0.4, grade: { bloom: 0.08, contrast: 1.06, vig: 0.45 }, ...o });

function gliders(k, n, cx, cy, cz, R) {
  for (let i = 0; i < n; i++) { const gl = k.obj('glider', 0, 0, 0, 0, 1.6, { tint: ['#ffffff', '#ff9090', '#90c0ff', '#a0ffa0'][i % 4], shadow: false }); k.tick(t => { const a = t * (0.08 + i * 0.01) + i * 2; gl.position.set(cx + Math.cos(a) * R, cy + i * 8 + Math.sin(t * 0.4 + i) * 3, cz + Math.sin(a) * R); gl.rotation.set(0, -a, 0.35); }); }
}
// Mediterranean-style white block
function villa(k, x, z, ry, w, h, { lit = 0, sign = null, nc = '#ff60a0', i = 0, awn = '#c04030' } = {}) {
  const { g, r } = k; g.push(x, 0, z, ry);
  const c = r.pick(['#ece6da', '#e8dcc8', '#f0ece4', '#e4d4c0']);
  g.set('plaster', c).box(-w / 2, 0, -10, w / 2, h, 0, 'yz', { seg: 3 });
  g.set('plaster', '#d8ccb8').box(-w / 2 - 0.1, h, -10, w / 2 + 0.1, h + 0.4, 0.3, '');
  g.plain('#b0603a', 0.8).box(-w / 2, h + 0.4, -9, w / 2, h + 1.2, -1, 'y');
  const o = r.int(0, 50);
  g.plain('#3a3028', 0.5).box(-w / 2 + 0.7, 0, 0, w / 2 - 0.7, 3, 0.06, 'zy');
  if (i % 2) k.sign(k.atlas.goods(i % 6, true), 0, 1.6, 0.07, w - 1.8, 2.4, 0, 0.3 + lit, { r: 0.1 }); else g.set('win', '#ffd8a0', { e: 0.4 + lit * 1.4, r: 1, w: i }).panel(0, 1.6, 0.07, w - 1.8, 2.4, 0, [o, o, o + 2, o + 1]);
  g.set('fabric', awn); g.quad([-w / 2 + 0.6, 2.9, 1.6], [w - 1.2, 0, 0], [0, 0.6, -1.6]); g.quad([w / 2 - 0.6, 2.9, 1.6], [-(w - 1.2), 0, 0], [0, 0.6, -1.6]);
  for (let y = 5.5; y < h - 1; y += 3.4) {
    for (let px = -w / 2 + 1.6; px < w / 2 - 1; px += 2.6) {
      const q = r.int(0, 50); g.set('win', '#ffd090', { e: 0.3 + lit * 1.2, r: 0.6, w: q }).panel(px, y, 0.03, 1.1, 1.9, 0, [q, q, q + 1, q + 1]);
      g.plain(r.pick(['#3a6a8a', '#4a7a5a', '#8a5a3a']), 0.6).box(px - 1.05, y - 0.95, 0, px - 0.6, y + 0.95, 0.05, 'z').box(px + 0.6, y - 0.95, 0, px + 1.05, y + 0.95, 0.05, 'z');
    }
    if (r() < 0.6) { g.set('plaster', c).box(-w / 2 + 0.5, y - 1.3, 0, w / 2 - 0.5, y - 1.15, 1, 'z'); g.plain('#222', 0.5, 0.7).box(-w / 2 + 0.5, y - 0.3, 0.95, w / 2 - 0.5, y - 0.25, 1, ''); for (let px = -w / 2 + 0.5; px <= w / 2 - 0.5; px += 0.4) g.box(px, y - 1.15, 0.96, px + 0.03, y - 0.3, 0.99, 'yY'); if (k.d) for (let px = -w / 2 + 1; px < w / 2 - 1; px += 1.5) g.plain(r.pick(['#d03060', '#e06030', '#c040a0']), 0.8).sphere(px, y - 0.2, 1, 0.3, 6, 0.7); }
  }
  g.pop();
  const ox = Math.sin(ry), oz = Math.cos(ry);
  if (sign) { if (lit) k.neon(sign, nc, x + ox * 0.15, 4.1, z + oz * 0.15, 0.8, ry, { light: 5 }); else k.boxSign(sign, '#f4ecd8', '#2a3a4a', x + ox * 0.2, 4.1, z + oz * 0.2, 0.7, ry, { e: 0.2 }); }
  if (lit) k.lamp(x + ox * 2, 2, z + oz * 2, '#ffc890', 3, 8);
}

export const SETS3 = {
  zion(k) {
    const { g, r, v } = k, night = v === 'night'; k.amb = 'zion'; k.music = 'dub';
    k.look = shipLook({ env: 'bar', envI: night ? 0.05 : 0.2, fog: ['#140e08', 0.03], rim: [night ? '#6080ff' : '#ffb050', 0.5], fill: [night ? '#6080c0' : '#ffd0a0', night ? 0.1 : 0.15] });
    k.shell({ floor: ['grate', '#5a5650'], wall: ['rust', '#c0b0a0'], ceil: ['corr', '#4a4640'], pad: 0.5 });
    // patchwork plates
    for (const e of k.walls) k.on(e.x, e.z, e.ry, g => {
      for (let x = -e.len / 2; x < e.len / 2 - 1; x += r.range(1.5, 3.5)) {
        const w = Math.min(r.range(1.2, 3), e.len / 2 - x), y = r.range(0, 4), h = r.range(1, 2);
        g.set(r.pick(['corr', 'metal', 'rust', 'shutter']), r.pick(['#8a6a50', '#5a6a60', '#7a7a80', '#a04a30', '#b08a30', '#3a6a40', '#c0c0c0'])).box(x, y, 0, x + w, y + h, 0.04 + r() * 0.04, 'z');
        if (r() < 0.35) k.sign(k.atlas.tags(r.int(0, 4)), x + w / 2, y + h / 2, 0.1, w, w / 2, 0, 0.1, { cut: true });
      }
      for (let x = -e.len / 2; x <= e.len / 2; x += 4) g.plain('#3a3834', 0.5, 0.7).box(x - 0.12, 0, 0, x + 0.12, 6, 0.25, 'zy');
    });
    for (let z = -10; z <= 10; z += 4) g.plain('#3a3834', 0.5, 0.7).box(-9.5, 5.6, z - 0.15, 9.5, 6, z + 0.15, 'Y');
    k.pipes([-9, 5.3, -12], [-9, 5.3, 10], 4, '#7a6a58', 0.08); k.pipes([8, 5.3, -12], [8, 5.3, 10], 3, '#5a6a60', 0.08);
    // yellow sheets on cables
    for (const b of k.L.blocks.slice(0, 3)) {
      const alongX = b[2] - b[0] > b[3] - b[1], len = alongX ? b[2] - b[0] : b[3] - b[1];
      g.plain('#111').rod([b[0] - (alongX ? 3 : 0), 2.8, b[1] - (alongX ? 0 : 3)], [b[2] + (alongX ? 3 : 0), 2.8, b[3] + (alongX ? 0 : 3)], 0.015);
      g.set('fabric', '#d8b030', { e: night ? 0 : 0.08 });
      const f = (u, v) => { const w = Math.sin(u * 14) * 0.06 + Math.sin(u * 5) * 0.05, y = 0.3 + v * 2.5 - Math.sin(u * 3.14) * 0.15 * v; return alongX ? [b[0] + u * len, y, b[1] + 0.1 + w] : [b[0] + 0.1 + w, y, b[1] + u * len]; };
      g.surf(24, 4, f, { su: len, sv: 2.5 }); g.surf(24, 4, f, { su: len, sv: 2.5, flip: true });
    }
    for (let i = 0; i < 8; i++) g.plain(r.pick(['#111', '#802020', '#204080']), 0.6).cable([-9, r.range(3.5, 5), r.range(-12, 10)], [9, r.range(3.5, 5), r.range(-12, 10)], r.range(0.5, 1.5), 0.02);
    k.m('projector', 0, 0, -5, 0, 1.2); k.spots.holo = [0, 2.0, -5];
    // nests
    k.m('gweb', -8.6, 0, -3, 0, 1.2); k.m('gweb', 8.2, 0, 1, 0, 1.2); k.m('futon', 8.4, 0, 3.5, 0, 0.7, { tint: '#c0a060' });
    k.m('gweb', 7, 0, 1, 0, 1); k.lift(6.5, 0, 7.5, 2, 0.5); k.seat(7, 1, 0.05);
    // hatch
    g.plain('#6a6a64', 0.5, 0.8).push(0, 1.4, -12.45, 0, 1, Math.PI / 2).cyl(0, 0, 0, 1.4, 0.2, 24).pop();
    g.plain('#2a2a2a', 0.5, 0.8).push(0, 1.4, -12.25, 0, 1, Math.PI / 2).cyl(0, 0, 0, 1.1, 0.05, 24).pop();
    RASTA.forEach((c, i) => g.plain(c, 0.7).box(-3, 3.2 + i * 0.5, -12.4, 3, 3.7 + i * 0.5, -12.3, 'z'));
    k.boxSign('ZION', '#f0d040', '#1a1a1a', 0, 3.95, -12.1, 0.9, S, { e: night ? 0.3 : 0.8 });
    // hydroponics and speakers
    for (let i = 0; i < 6; i++) { const x = -8 + i * 1.3; if (Math.abs(x) < 2) continue; g.plain('#555', 0.5, 0.6).cbox(x + 10, 0, -11.5, 1.1, 0.8, 1); k.m('fern', x + 10, 0.8, -11.5, i, 1); }
    k.strip(2, 3, -11.5, 8.5, -11.5, '#ff40c0', night ? 1 : 4, 0.1); k.lamp(5, 2.6, -11, '#ff50c0', night ? 1.5 : 3, 8);
    for (const x of [-8.5, 8.5]) { g.plain('#1a1a1a', 0.7).cbox(x, 0, 9.5, 1.2, 2.2, 1); for (const y of [0.6, 1.6]) g.plain('#333', 0.5).push(x, y, 9, 0, 1, -Math.PI / 2).cyl(0, 0, 0, 0.4, 0.05, 16).pop(); }
    k.m('scrubber', -8.9, 0, 6, E); k.crates(-7.5, -10, 5); k.m('barrel', 8.5, 0, -6); k.m('barrel', 8.6, 0, -5.2);
    if (night) { k.lamp(0, 3, -11, '#ff3020', 3, 10); k.lamp(-6, 3, 0, '#4060c0', 2, 12); k.lamp(4, 3, 4, '#4060c0', 1.5, 12); g.glow('#ff3020', 5).cbox(0, 3, -12.3, 0.4, 0.15, 0.1); }
    else for (const [x, z, c] of [[-4, 5, '#ffb060'], [4, 5, '#ffb060'], [0, -5, '#80c0ff'], [-5, -8, '#ffa050'], [5, -2, '#ffc070']]) k.hangLamp(x, 4, z, 6, c, 5, 12);
    k.vista = { pos: [3, 2, 9.5], at: [-1, 2, -8] };
  },

  founders(k) {
    const { g, r } = k; k.amb = 'zion'; k.music = 'dub'; k.h = 7;
    k.look = shipLook({ env: 'day', envI: 0.25, fog: ['#0c1a10', 0.03], rim: ['#ffd890', 0.4], fill: ['#f0f0d8', 0.22], ambI: 0.5 });
    const uv = k.atlas.jungle(), R = 7.5;
    // painted sphere
    g.set('sign', '#c0c0c0', { e: 0.1, r: 0.9 });
    const n = 4;
    for (let i = 0; i < n; i++) {
      const b = g.cur.nv;
      g.surf(8, 10, (u, v) => { const a = (i + u) / n * 6.2832, e = -0.75 + v * 1.6; return [Math.cos(a) * Math.cos(e) * R, 2.5 + Math.sin(e) * R, Math.sin(a) * Math.cos(e) * R]; });
      for (let j = 0; j <= 10; j++) for (let q = 0; q <= 8; q++) { const idx = (b + j * 9 + q) * 2; g.cur.uv[idx] = uv[0] + (uv[2] - uv[0]) * (q / 8); g.cur.uv[idx + 1] = uv[3] + (uv[1] - uv[3]) * (j / 10); }
    }
    g.plain('#0e1a10', 0.9).lathe(0, 2.5, 0, [[0.01, -R], [R * 0.38, -R * 0.92], [R * 0.735, -R * 0.68]], 24, { inside: true }); g.plain('#a8703a', 0.9, 0, 0.12).lathe(0, 2.5, 0, [[R * 0.665, R * 0.748], [R * 0.38, R * 0.92], [0.01, R]], 24, { inside: true });
    g.glow('#ffd060', 5).sphere(0, 8.5, 0, 0.8, 12);
    k.lamp(0, 6, 0, '#ffe0a0', 6, 16, { f: 0.06 }); k.lamp(0, 1, 3, '#c0d8c0', 2.5, 12);
    for (let i = 0; i < 14; i++) { const a = i / 14 * 6.28 + r() * 0.3, e = r.range(-0.7, -0.45); k.m('fern', Math.cos(a) * Math.cos(e) * 7.2, 2.5 + Math.sin(e) * 7.2, Math.sin(a) * Math.cos(e) * 7.2, -a, 2.2, { rz: 0.8 }); }
    for (let i = 0; i < 12; i++) { const a = i / 12 * 6.28; g.plain(RASTA[i % 3], 0.9).cable([Math.cos(a) * 7, 4, Math.sin(a) * 7], [Math.cos(a + 1) * 7, 4.5, Math.sin(a + 1) * 7], 1.5, 0.03); }
    k.weather('motes', 400, '#ffe080', 12);
    k.floatY = 0.8;
    k.vista = { pos: [2, 2.2, 5.5], at: [0, 2.2, -2] };
  },

  garvey(k) {
    const { g, r } = k; k.amb = 'ship'; k.music = 'space'; k.h = 2.8; k.camAreas = [[-1.3, -4.4, 1.3, 4.4]];
    k.look = shipLook({ envI: 0.15, rim: ['#ff90d0', 0.35], fill: ['#c0c0d0', 0.2], fog: null });
    // drum hull
    g.push(0, 1.3, 0, 0, 1, Math.PI / 2);
    g.set('metal', '#6a6a64').lathe(0, -5, 0, [[1.9, 0], [1.9, 10]], 20, { inside: true });
    g.plain('#3a3a38', 0.5, 0.7); for (let z = -4.5; z <= 4.5; z += 1.5) g.lathe(0, z, 0, [[1.9, 0], [1.8, 0.02], [1.8, 0.14], [1.9, 0.16]], 20, { inside: true });
    g.set('metal', '#55554f').disc(0, -5, 0, 1.9, 20, 1); g.disc(0, 5, 0, 1.9, 20, -1);
    g.pop();
    g.set('grate', '#55554f').floor(-1.4, -5, 1.4, 5, 0);
    k.m('cockpit', 0, 0.1, -4.3, S, 1.1); k.lamp(0, 1.5, -3.4, '#ff60c0', 2, 5);
    k.m('scrubber', -1.55, 0.2, -1.5, E, 0.8);
    for (let i = 0; i < 3; i++) g.plain(RASTA[i], 0.7).box(1.72, 1.6 + i * 0.12, -1, 1.8, 1.72 + i * 0.12, 2.5, '');
    k.sign(k.atlas.tags(2), -1.85, 1.5, 1.5, 2, 1, E, 0.1, { cut: true }); k.sign(k.atlas.tags(0), 1.85, 1.0, 3, 1.6, 0.8, W, 0.1, { cut: true });
    k.m('gweb', -1.25, 0.3, 0.8, 0, 1); k.m('gweb', 1.3, 0.3, 2.2, 0, 1);
    // deck station
    g.plain('#3a3c40', 0.5, 0.6).box(1.1, 0.8, -2.8, 1.8, 0.85, -1.6, '');
    k.m('deck', 1.35, 0.85, -2.2, W, 1.1); k.m('construct', 1.4, 0.85, -1.75, 0.3, 1.1); k.m('kuangcart', 1.5, 0.85, -2.65, 0, 1.2); k.m('hosaka', 1.5, 0, -2.2, W, 0.9);
    g.plain('#111').box(1.62, 1.2, -2.75, 1.7, 1.95, -1.65, ''); k.sign(k.atlas.data(0, '#40ffa0'), 1.61, 1.57, -2.2, 1.0, 0.68, W, 1.3);
    k.spots.screen = [1.58, 1.57, -2.2, W, 1.0, 0.68];
    k.lamp(1.0, 1.5, -2.2, '#60ffb0', 1.1, 4);
    for (let i = 0; i < 10; i++) { const a = r.range(0.75, 2.4), x = Math.cos(a) * 1.78, y = 1.3 + Math.sin(a) * 1.78; g.plain(r.pick(['#1a1a1a', '#5a1c18', '#6a5a20', '#1c2a50']), 0.6).cable([x, y, -4.8], [x * 0.98, y - 0.03, 4.8], r.range(0.04, 0.15), 0.015); }
    for (const z of [-1, 2.5]) { g.glow('#ffd8a0', 4).cbox(0, 3.05, z, 0.3, 0.06, 1, ''); k.lamp(0, 2.5, z, '#ffd8a0', 3, 7); }
    g.plain('#55554f', 0.5, 0.8).push(0, 1.3, 4.9, 0, 1, -Math.PI / 2).cyl(0, 0, 0, 0.9, 0.15, 20).pop(); g.glow('#ff3020', 4).cbox(0, 2.4, 4.9, 0.3, 0.1, 0.1, '');
    k.m('module', -1.3, 0, 3.6, E, 0.6); k.m('module', -1.3, 0.5, 3.6, E, 0.6);
    k.floatY = 0.3;
    k.vista = { pos: [0.5, 1.7, 3.8], at: [0, 1.2, -4] };
  },

  freeside(k) {
    const { g, r, v } = k, night = v === 'night'; k.amb = night ? 'nightlife' : 'resort'; k.music = night ? 'tense' : 'free';
    k.look = night ? nightLook({ envI: 0.12, fog: ['#10142a', 0.008], wet: 0.35, rim: ['#8090ff', 0.5], reflK: 0.6 }) : dayLook({ sun: ['#fff0dc', 3, [0.35, 1, 0.25]], fog: ['#b8d0e4', 0.003] });
    k.sky('spindle', night ? SPINDLE_NIGHT : SPINDLE_DAY);
    g.set('cobble', night ? '#909098' : '#e0d8cc').floor(-10, -130, 10, 40);
    const named = [[-1, 4, 'BEAUTIFUL GIRL', '#ff70b0'], [1, -6, 'FOURRURES', '#ffd080'], [-1, -20, 'PRESSE', '#60c0ff'], [1, -40, 'EMERGENCY', '#30ffb0'], [-1, -34, 'PARADISE', '#ff40a0'], [1, -58, 'DESIDERATA', '#ffc040'], [-1, -62, 'INTERCONTINENTAL', '#a0c0ff']];
    const other = ['HI-LO', 'LE MONDE', 'CRICKETEER', 'SHOZOKU SMITH', 'CAFÉ', 'BIJOUX', 'GALERIE', 'TABAC'];
    let i = 0;
    for (const s of [-1, 1]) for (let z = 30; z > -120; z -= 10) {
      const cz = z - 5, nm = named.find(n => n[0] === s && Math.abs(n[1] - cz) <= 5); i++;
      const oi = i % 8, hotel = nm && nm[2] === 'INTERCONTINENTAL';
      villa(k, s * 8, cz, s > 0 ? W : E, 10, hotel ? 30 : r.range(8, 14), { lit: night ? 1 : 0, sign: nm ? nm[2] : (i % 2 ? other[oi] : null), nc: nm ? nm[3] : NEON[oi], i, awn: ['#b03a30', '#2a5a8a', '#3a7a4a', '#c08a30'][i % 4] });
      if (i % 2 === 0 && !nm) k.m('cafe', s * 7.4, 0, cz + 2, 0);
    }
    // planters and fountain on blockers
    for (const b of k.L.blocks) {
      if (b.length === 3) { g.set('marble', '#f0ece4').lathe(b[0], 0, b[1], [[1.5, 0], [1.5, 0.6], [1.3, 0.6], [1.3, 0.4]], 28); g.set('water', '#2a8a9a', { r: 0.4, w: 2 }).disc(b[0], 0.5, b[1], 1.3, 28); g.set('marble', '#f0ece4').cyl(b[0], 0.4, b[1], 0.2, 1.6, 10, 0.12); k.mh('statue', b[0], 1.9, b[1], 1.3, 0, { tint: [1.6, 1.6, 1.6] }); k.steam.push([b[0], 1.5, b[1]]); if (night) k.lamp(b[0], 2.5, b[1], '#60c0ff', 4, 9); continue; }
      const cx = (b[0] + b[2]) / 2, cz = (b[1] + b[3]) / 2;
      g.set('plaster', '#e0d8c8').box(b[0], 0, b[1], b[2], 0.6, b[3]); k.m('fern', cx, 0.6, cz, r() * 6, 1.1); k.tree(cx, cz, 6, 0.5, night ? '#7080a0' : '#ffffff', 1);
    }
    for (let z = 10; z > -100; z -= 12) for (const s of [-1, 1]) { const zz = z + (s > 0 ? 5 : 0); if (Math.abs(zz + 29) < 3 && s > 0) continue; k.m('slamp', s * 7.3, 0, zz); if (night) { k.lamp(s * 6.5, 3.6, zz, '#ffc080', 4.5, 12); k.halo(s * 7.3, 3.6, zz, '#ffc080', 1.8, 0.7); } }
    k.m('slamp', 7.2, 0, -29); if (night) k.lamp(6.5, 3.6, -29, '#ffc080', 4, 10);
    // stairs down to Desiderata
    g.plain('#1a1a1a', 0.8).box(7.2, 0, -60, 8, 0.02, -56); k.rail(7.2, -60, 8, -60); k.rail(7.2, -56, 8, -56);
    // end of the avenue: terraces climbing
    for (let j = 0; j < 30; j++) { const x = r.range(-80, 80), z = r.range(-260, -125), h = r.range(6, 18) + (-z - 125) * 0.15; k.tower(x, z, r.range(8, 16), r.range(8, 16), h, { c: night ? '#40404a' : '#e0d6c4', mat: 'plaster', on: night ? 0.5 : 0.02, e: night ? 1.2 : 0.3, beacon: false }); }
    for (let j = 0; j < 30; j++) k.tree(r.range(-60, 60), r.range(-200, -122), r.range(10, 18), 0, night ? '#50607a' : '#ffffff');
    g.set('grass', night ? '#203020' : '#5a8a40').floor(-300, -400, 300, 100, -0.05, { seg: 1e9 });
    villa(k, 0, 32, N, 20, 14, { lit: night ? 1 : 0 });
    if (!night) gliders(k, 4, 0, 40, -80, 40);
    else { const d = k.obj('glider', 0, 0, 0, 0, 1.2); k.tick(t => { const a = t * 0.2; d.position.set(Math.cos(a) * 20, 22, -50 + Math.sin(a) * 20); d.rotation.set(0, -a, 0.4); }); }
    k.vista = { pos: [3, 2, 13], at: [-1, 6, -25] };
  },

  meadow(k) {
    const { g, r } = k; k.amb = 'resort'; k.music = 'free'; k.open = true;
    k.look = dayLook({ sun: ['#fff0dc', 3.2, [0.4, 1, 0.3]], fog: ['#b8d0e4', 0.0025], shadowR: 20, refl: 0.05 });
    k.sky('spindle', SPINDLE_DAY);
    // two mesas
    const mesa = (x0, z0, x1, z1) => { g.set('grass', '#58783c').floor(x0, z0, x1, z1, 0, { seg: 6 }); g.set('rock', '#a89880').box(x0, -80, z0, x1, -0.01, z1, 'yY', { seg: 1e9 }); };
    mesa(-16, -14.5, 16, 30); mesa(-12, -75, 12, -39.5);
    g.set('paving', '#f0e8dc').floor(2.5, -3.5, 9.5, 7.5, 0.01);
    // pool
    g.set('tiles', '#40c0d0', { e: 0.2 }).floor(4, -2, 8, 6, 0.02); k.water(4, -2, 8, 6, 0.05, '#10a0b8', { wave: 0.25, scale: 2, e: 0.25 });
    g.plain('#f4f0e8', 0.5).box(3.8, 0, -2.2, 8.2, 0.1, -2).box(3.8, 0, 6, 8.2, 0.1, 6.2).box(3.8, 0, -2, 4, 0.1, 6).box(8, 0, -2, 8.2, 0.1, 6);
    for (let z = -1; z < 6; z += 2.2) k.on(10.5, z, W, g => { g.plain('#f0f0f0', 0.5).box(-0.35, 0.25, -1, 0.35, 0.35, 1, ''); g.push(0, 0.35, -0.9, 0, 1, 0.7).box(-0.35, 0, -0.05, 0.35, 0.7, 0.05, '').pop(); });
    // breakfast table
    k.m('dintable', -7, 0, -6, 0, 1.05); k.m('umbrella', -7, 0, -6);
    for (const m of ['table2', 'table3', 'table4']) { const [x, z, ry] = k.L.marks[m]; k.chair(x, z, ry, null, 'poolchair'); }
    for (const b of k.L.blocks.slice(2)) { k.tree(b[0], b[1], r.range(7, 10), 0, '#ffffff', r.int(0, 1)); }
    for (let i = 0; i < 12; i++) k.tree(r.range(-15, 15), r.range(16, 28), r.range(8, 12));
    for (let i = 0; i < 10; i++) k.tree(r.range(-11, 11), r.range(-74, -58), r.range(8, 12));
    k.grass(-15, -14, 2, 14, 250, 0.45, '#c0e0a0'); k.grass(-11, -57, 11, -40, 150, 0.45, '#c0e0a0');
    // iron bridge
    g.set('planks', '#c0b0a0').box(-2.2, -0.25, -39.5, 2.2, 0, -14.5, '');
    k.rail(-2.2, -14.5, -2.2, -39.5, 0, 1.1, '#1e2a24', 2); k.rail(2.2, -14.5, 2.2, -39.5, 0, 1.1, '#1e2a24', 2);
    g.plain('#1e2a24', 0.5, 0.7);
    for (const s of [-2.2, 2.2]) { const pts = [], lo = []; for (let i = 0; i <= 16; i++) { const t = i / 16, z = -14.5 - t * 25; pts.push([s, Math.sin(t * Math.PI) * 5, z]); lo.push([s, -Math.sin(t * Math.PI) * 3, z]); if (i % 2 === 0) g.rod([s, 0, z], pts[i], 0.04); } g.tube(pts, 0.12, 6); g.tube(lo, 0.12, 6); }
    for (const [x0, x1, z] of [[-16, -2.2, -14.5], [2.2, 16, -14.5], [-12, -2.2, -39.5], [2.2, 12, -39.5]]) k.rail(x0, z, x1, z, 0, 1, '#1e2a24', 2);
    // Desiderata far below
    g.set('grass', '#4a7a3a').floor(-600, -600, 600, 600, -70, { seg: 1e9 });
    g.set('paving', '#d0c8b8').floor(-600, -32, 600, -22, -69.8, { seg: 1e9 });
    for (let i = 0; i < (k.d ? 90 : 40); i++) { const x = r.range(-300, 300), z = r.range(-350, 150); if (Math.abs(x) < 25 && z > -80 && z < 35) continue; if (Math.abs(z + 27) < 10) continue; const h = r.range(6, 30); const bw = r.range(4, 10); g.plain(r.pick(['#f0ece4', '#e8dcc8', '#f4f0e8']), 0.7).box(x - bw, -70, z - bw, x + bw, -70 + h, z + bw, 'y', { seg: 1e9 }); if (r() < 0.4) g.plain('#20c0d0', 0.2, 0, 0.4).cbox(x, -70 + h, z, 5, 0.1, 3); }
    g.set('water', '#1a6a90', { r: 0.3, w: 0.2 }).disc(-150, -69.5, -200, 90, 24);
    for (let i = 0; i < 6; i++) { const x = r.range(-200, 200), z = r.range(-400, -150); g.plain('#f4f4f0', 0.4).lathe(x, -70, z, [[20, 0], [18, 20], [10, 40], [0.1, 60]], 16); }
    gliders(k, 5, 0, -10, -60, 45);
    k.spots.span = [0, 0, -24];
    k.vista = { pos: [-1, 2.6, 12], at: [2, 0, -25] };
  },

  resto(k) {
    const { g, r } = k; k.amb = 'cafe'; k.music = 'calm'; k.h = 6; k.camAreas = [[-8, -8, 8, 8]];
    k.look = { env: 'dusk', envI: 0.2, bg: '#0a0c18', fog: ['#141830', 0.006], bake: 3, refl: -1, rim: ['#ffc890', 0.4], fill: ['#ffd8c0', 0.14], ambI: 0.4, grade: { bloom: 0.09, contrast: 1.05, vig: 0.4 } };
    k.sky('spindle', { ...SPINDLE_NIGHT, hor: '#2a2440', p: [0.85, 1, 0, 0] });
    g.set('parquet', '#a08060').floor(-8.5, -8.5, 8.5, 8.5); g.set('planks').floor(-2.3, 8.5, 2.3, 14.5);
    g.set('wood', '#806050').box(-8.5, -1.5, -8.5, 8.5, -0.01, 8.5, 'Y').box(-2.3, -0.5, 8.5, 2.3, -0.01, 14.5, 'Y');
    k.water(-500, -500, 500, 500, -1, '#08101c', { wave: 0.2, scale: 0.4 });
    // pavilion
    g.set('velvet', '#5a1a20').ceil(-8.5, -8.5, 8.5, 8.5, 6); g.plain('#e8e0d0', 0.5).box(-9, 6, -9, 9, 6.5, 9, 'y');
    g.plain('#e8e0d0', 0.4); for (let i = -8.5; i <= 8.5; i += 4.25) for (const [x, z] of [[i, -8.5], [i, 8.5], [-8.5, i], [8.5, i]]) if (!(z === 8.5 && i === 0)) g.cyl(x, 0, z, 0.15, 6, 10);
    for (const [a, b, c, d] of [[-8.5, -8.5, -8.5, 8.5], [8.5, -8.5, 8.5, 8.5], [-8.5, 8.5, -2.3, 8.5], [2.3, 8.5, 8.5, 8.5], [-2.3, 8.5, -2.3, 14.5], [2.3, 8.5, 2.3, 14.5], [-2.3, 14.5, 2.3, 14.5]]) k.rail(a, b, c, d, 0, 1, '#c8a050');
    g.set('velvet', '#4a1018').box(-8.5, 0, -8.7, 8.5, 6, -8.5, '');
    g.set('wood', '#604030').box(-4, 0, -8.5, 4, 0.4, -5.5); k.lift(-4, -8.5, 4, -5.5, 0.4); k.strip(-4, 0.4, -5.5, 4, -5.5, '#ffc080', 2);
    k.spots.stage = [0, 0.4, -6.8];
    for (const b of k.L.blocks.slice(0, 5)) {
      k.m('dintable', b[0], 0, b[1], r() * 6); k.lamp(b[0], 1.5, b[1], '#ffb060', 2.5, 5);
      if (b[0] === 0) { k.chair(-1.4, 0, E, null, 'chair'); k.chair(1.4, 0, W, null, 'chair'); k.chair(0, -1.4, S, null, 'chair'); }
      else for (let i = 0; i < 3; i++) { const a = i * 2.1 + b[0]; k.m('chair', b[0] + Math.sin(a) * 1.15, 0, b[1] + Math.cos(a) * 1.15, a + Math.PI); }
    }
    k.m('chand', 0, 4.2, 0, 0, 2); k.lamp(0, 4, 0, '#ffc890', 5, 14, { f: 0.1 }); k.lamp(0, 4, -5, '#ffc890', 3, 10);
    // 3Jane's box
    g.set('velvet', '#6a1a24').box(5.5, 0, -8.4, 8.4, 0.3, -7.4); k.sofa(7, -7.8, S, 2, '#7a1a24', 'velvet'); k.lamp(6.5, 2.5, -6.5, '#ffd0a0', 2, 5);
    for (let i = -8; i <= 8; i += 2) { g.glow('#ffc070', 4).sphere(i, 5.6, 8.5, 0.08, 6).sphere(8.5, 5.6, i, 0.08, 6).sphere(-8.5, 5.6, i, 0.08, 6); }
    k.lamp(0, 2.5, 12, '#8090ff', 2, 8);
    // other floating restaurants and the shore
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.28 + 0.3, d = r.range(50, 120), x = Math.cos(a) * d, z = Math.sin(a) * d; g.plain('#2a2420').cbox(x, -1, z, 16, 2, 10); g.glow(r.pick(['#ffc070', '#ff9060', '#c0d0ff']), 2).cbox(x, 1, z, 14, 3, 8); g.plain('#3a3030').cbox(x, 4, z, 17, 1, 11); }
    k.skyline(0, 0, 220, 320, 40, { y: -2, h0: 10, h1: 50, on: 0.5, beacon: false });
    k.vista = { pos: [4, 2.2, 7.5], at: [-1, 1.5, -6] };
  },

  cells(k) {
    const { g } = k; k.amb = 'club'; k.music = 'tense';
    k.look = shipLook({ env: 'night', envI: 0.06, fog: ['#06081a', 0.05], rim: ['#4060ff', 0.7], fill: ['#6070ff', 0.14], refl: 0, reflK: 0.6 });
    k.shell({ floor: ['polish', '#202028'], wall: ['velvet', '#2a2040'], ceil: ['plain', '#101018'] });
    let n = 30;
    for (let z = -2; z > -24; z -= 3) for (const s of [-1, 1]) {
      const num = z === -8 && s > 0 ? 35 : z === -20 && s < 0 ? 43 : n++; if (n === 35 || n === 43) n++;
      k.door(s * 1.7, z, s > 0 ? W : E, { c: '#3a3a50', mat: 'leather', light: num === 35 ? '#4080ff' : '#ff3060' });
      k.sign(k.atlas.box(String(num), '#c0d0ff', '#101020', { w: 128 }), s * 1.68, 2.5, z, 0.4, 0.3, s > 0 ? W : E, 1.5);
    }
    for (let z = 4; z > -24; z -= 4) { k.strip(-1.6, 0.05, z, -1.6, z - 3, '#3050ff', 3); k.strip(1.6, 0.05, z, 1.6, z - 3, '#3050ff', 3); k.lamp(0, 2.3, z, z % 8 ? '#4050ff' : '#a040ff', 2.5, 6); g.glow('#6070ff', 3).cbox(0, 2.77, z, 0.5, 0.03, 0.5, ''); }
    g.plain('#15151c', 0.3, 0.5).box(1.3, 0, 2, 1.7, 1.1, 4, 'y'); k.strip(1.3, 1.1, 2, 1.3, 4, '#ff3060', 3); k.lamp(0.5, 2, 3, '#ff4080', 2.5, 5);
    // spiral stair hint
    g.plain('#6a5a40', 0.4, 0.8); for (let i = 0; i < 12; i++) g.push(0, i * 0.22, 7.5, i * 0.5).box(0, 0, -0.2, 1.2, 0.05, 0.2, '').pop();
    k.vista = { pos: [0.5, 1.6, 5.5], at: [0, 1.3, -15] };
  },

  haniwa(k) {
    const { g, r } = k; k.amb = 'ship'; k.music = 'tense';
    k.look = shipLook({ env: 'hotel', envI: 0.25, rim: ['#ffd0a0', 0.4], fill: ['#ffe0c0', 0.15], refl: 0, reflK: 0.6, fog: ['#100c0a', 0.03] });
    k.shell({ floor: ['dtiles', '#c0b0a0'], wall: ['panels', '#807080'], ceil: ['leather', '#c8b8a0'], trim: '#b09050', pad: 0.5 });
    for (const e of k.walls) { const dx = Math.cos(e.ry) * e.len / 2, dz = -Math.sin(e.ry) * e.len / 2, ox = Math.sin(e.ry) * 0.03, oz = Math.cos(e.ry) * 0.03; k.strip(e.x - dx + ox, 2.8, e.z - dz + oz, e.x + dx + ox, e.z + dz + oz, '#ffd8a0', 2.5); }
    for (let z = 8; z > -6; z -= 4) k.lamp(0, 2.4, z, '#ffd8a0', 2.5, 7);
    k.lamp(0, 2.4, -10, '#ffd8a0', 4, 10); k.lamp(-2.5, 2.4, -12, '#ffd8a0', 2, 7);
    k.chair(0.6, -2, W, '#5a3a2a'); g.plain('#15151a', 0.3, 0.5).box(1.2, 0, -2.8, 1.7, 1, -1.2, 'y'); k.sign(k.atlas.screen(['00000000', '00000000', '00000000'], '#ff6040'), 1.68, 1.6, -2, 1.2, 0.75, W, 1.3);
    k.sofa(-2.5, -10.5, E, 1.6, '#c8b8a0', 'leather'); k.rtable(2.5, -8.5, 0.5, 0.7, '#1a1410');
    g.plain('#d8d8d4', 0.4).box(3.9, 0.8, -12.5, 4.5, 1.3, -11.5, ''); k.lamp(3.5, 1.5, -12, '#ffffff', 1, 4);
    k.m('hosaka', -4.1, 0.9, -12.5, E, 1.2); g.plain('#1a1410', 0.3).box(-4.5, 0, -13, -3.8, 0.9, -12, 'y');
    for (let i = 0; i < 20; i++) g.chrome().sphere(-3.7 + r.range(-0.3, 0.4), 1.2 + r.range(-0.4, 0.5), -12.5 + r.range(-0.5, 0.5), 0.015 + r() * 0.02, 6);
    k.lamp(-3.4, 1.6, -12.5, '#ff4020', 1.5, 4); k.steam.push([-3.8, 1.3, -12.5]);
    k.door(0, -14.5, S, { w: 1.8, h: 2.4, c: '#8a8e94', double: true, light: '#ff2010' });
    k.door(0, 10.5, N, { w: 1.4, c: '#8a8e94' });
    // drifting printout
    const paper = canvasTex(64, 96, (c, w, h) => { c.fillStyle = '#f0f0ea'; c.fillRect(0, 0, w, h); c.fillStyle = '#333'; c.font = '8px monospace'; for (let y = 10; y < h; y += 9) c.fillText('0000000000', 6, y); });
    const pm = new THREE.MeshStandardMaterial({ map: paper, side: THREE.DoubleSide, emissive: '#404040', emissiveMap: paper }), pg = new THREE.PlaneGeometry(0.22, 0.3), grp = new THREE.Group(); k.add(grp);
    for (let i = 0; i < (k.d ? 70 : 25); i++) { const m = new THREE.Mesh(pg, pm), inL = i > 15; m.position.set(inL ? r.range(-4, 4) : r.range(-1.4, 1.4), r.range(0.3, 2.7), inL ? r.range(-14, -6) : r.range(-5, 6)); m.rotation.set(r() * 6, r() * 6, r() * 6); grp.add(m); }
    k.tick((t, dt) => grp.children.forEach((m, i) => { m.rotation.x += dt * 0.2; m.rotation.y += dt * 0.15; m.position.y += Math.sin(t * 0.5 + i) * 0.001; }));
    k.floatY = 0.3;
    k.vista = { pos: [0.3, 1.6, 6], at: [0, 1.3, -10] };
  },
};
