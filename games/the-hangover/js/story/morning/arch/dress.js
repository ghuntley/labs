// Set dressing: trim, wear, signage, fittings and the small things that fill surfaces.
// Wall pieces are drawn in a wall frame facing +Z; floor pieces face +Z before rotation.
import * as F from './furn.js';
import * as G from './green.js';
import { text, SERIF, SANS, HAND } from './art.js';
import { geo } from './kit.js';

const PI = Math.PI;

// ---------------------------------------------------------------- trim
// A profiled moulding along X in the current frame. Profiles are [out, up] in 0..1.
const PROF = {
  crown: [[0, 0], [0.15, 0.05], [0.2, 0.25], [0.45, 0.45], [0.7, 0.75], [0.95, 0.82], [1, 1], [0, 1]],
  base: [[0, 0], [1, 0], [1, 0.7], [0.7, 0.8], [0.6, 0.92], [0.3, 1], [0, 1]],
  rail: [[0, 0], [0.5, 0.1], [0.6, 0.35], [1, 0.5], [1, 0.75], [0.6, 1], [0, 1]],
  bead: [[0, 0], [0.7, 0.1], [1, 0.5], [0.7, 0.9], [0, 1]],
  cornice: [[0, 0], [0.3, 0], [0.3, 0.2], [0.5, 0.3], [0.55, 0.55], [1, 0.7], [1, 1], [0, 1]],
};
export function mould(k, m, x0, x1, y, o = {}) {
  const kind = o.kind || 'rail', d = o.d || 0.04, h = o.h || 0.06, L = x1 - x0; if (L < 0.02) return;
  if (k.lite) return k.box(m, L, h, d, (x0 + x1) / 2, y, (o.z || 0) + d / 2, 0);
  const g = geo.memo(`mould${kind}${d}${h}`, () => geo.extrudeG(PROF[kind].map(([a, b]) => [-a * d, b * h]), 1));
  // extruded along +Z with the profile's out along -X: turn so that out is +Z and the run is +X
  k.put(m, g, x0, y, o.z || 0, PI / 2, [1, 1, L]);
}
// Moulding frame around a rectangle on a wall.
export function surround(k, m, x, y, w, h, t = 0.04, d = 0.025, z = 0) {
  k.box(m, w + t * 2, t, d, x, y - t, z + d / 2, 0.006); k.box(m, w + t * 2, t, d, x, y + h, z + d / 2, 0.006);
  for (const s of [-1, 1]) k.box(m, t, h, d, x + s * (w / 2 + t / 2), y, z + d / 2, 0.006);
}
// Raised and fielded panels between x0 and x1.
export function wainscot(k, m, x0, x1, y0, y1, o = {}) {
  const L = x1 - x0, n = Math.max(1, Math.round(L / (o.pw || 0.8))), w = L / n, g = o.gap || 0.07, t = o.trim || m;
  if (w < 0.25) return;
  if (o.back !== false) k.box(o.back || m, L, y1 - y0, 0.012, (x0 + x1) / 2, y0, 0.006, 0);
  if (k.lite) return;
  for (let i = 0; i < n; i++) {
    const cx = x0 + w * (i + 0.5), W = w - g * 2, H = y1 - y0 - g * 2;
    surround(k, t, cx, y0 + g, W, H, 0.025, 0.02, 0.01);
    if (!k.lo && o.field !== false) k.box(m, W - 0.08, H - 0.08, 0.018, cx, y0 + g + 0.04, 0.018, 0.012);
  }
}
// Full trim for a run of wall: skirting, dado, picture rail and cornice.
export function trimRun(k, x0, x1, H, o = {}) {
  const m = o.m || k.c('#ece6da');
  mould(k, o.base || m, x0, x1, 0, { kind: 'base', d: 0.03, h: o.bh || 0.16 });
  if (o.dado) { wainscot(k, o.dado, x0, x1, o.bh || 0.16, (o.dh || 0.95), { trim: o.rail || m, pw: o.pw }); mould(k, o.rail || m, x0, x1, o.dh || 0.95, { kind: 'rail', d: 0.05, h: 0.06 }); }
  if (o.picture) mould(k, m, x0, x1, o.picture, { kind: 'bead', d: 0.025, h: 0.04 });
  if (o.upper) wainscot(k, o.upper, x0, x1, (o.dh || 0.95) + 0.12, (o.picture || H - 0.2) - 0.08, { trim: o.rail || m, pw: (o.pw || 0.8) * 1.4, field: false, back: false });
  if (o.crown !== false) mould(k, m, x0, x1, H - 0.16, { kind: 'crown', d: 0.14, h: 0.16 });
}
// Pilaster with base and capital.
export function pilaster(k, m, x, H, w = 0.3, d = 0.08, o = {}) {
  k.box(m, w, H, d, x, 0, d / 2, 0.01); k.box(o.cap || m, w + 0.06, 0.22, d + 0.03, x, 0, d / 2 + 0.015, 0.01);
  k.box(o.cap || m, w + 0.08, 0.1, d + 0.05, x, H - 0.3, d / 2 + 0.025, 0.015); k.box(o.cap || m, w + 0.04, 0.05, d + 0.02, x, H - 0.38, d / 2 + 0.01, 0.01);
  if (!k.lo) for (let i = -1; i <= 1; i++) k.box(o.flute || m, w * 0.12, H - 0.8, 0.015, x + i * w * 0.28, 0.35, d + 0.005, 0.005);
}

// ---------------------------------------------------------------- wear
// Grime along the foot and head of a wall run, with scuffs and the odd stain.
export function wearWall(k, x0, x1, H = 3, a = 1, z = 0.004) {
  if (k.lite) return; const A = k.atlas, L = x1 - x0, r = k.rand; if (L < 0.3) return;
  const n = Math.max(1, Math.round(L / 2.5));
  for (let i = 0; i < n; i++) {
    const w = L / n, x = x0 + w * (i + 0.5);
    A.stamp(15, x, 0.3, z, w + 0.02, 0.6, 0, 0.35 * a, 0);
    A.stamp(6, x, H - 0.25, z, w + 0.02, 0.5, 0, 0.3 * a, 0);
    if (r() < 0.7 * a) A.stamp(7, x + r.range(-w / 3, w / 3), r.range(0.3, 1.1), z + 0.002, r.range(0.5, 1.1), r.range(0.3, 0.6), 0, 0.8 * Math.min(1.2, a), 0);
    if (r() < 0.35 * a) A.stamp(2, x + r.range(-w / 3, w / 3), r.range(0.6, H - 0.6), z + 0.002, r.range(0.8, 1.6), r.range(0.8, 1.4), 0, 0.5 * a, 0);
    if (a > 1 && r() < 0.4) A.stamp(8, x, H - 0.6, z + 0.002, 1.2, 1.2, 0, 0.5 * a, 0);
  }
}
// Darken the floor where it meets the walls of a room, and wear a path across it.
export function wearFloor(k, x0, z0, x1, z1, a = 1, o = {}) {
  if (k.lite) return; const A = k.atlas, r = k.rand, y = (o.y || 0) + 0.008, e = o.edge || 0.5, cx = (x0 + x1) / 2, cz = (z0 + z1) / 2, W = x1 - x0, D = z1 - z0;
  // stamp 6 is dark at its top edge, which lies toward -Z at ry 0
  const s = o.skip || '';
  if (!s.includes('n')) A.stamp(6, cx, y, z0 + e / 2, W, e, 0, 0.4 * a);
  if (!s.includes('s')) A.stamp(6, cx, y, z1 - e / 2, W, e, PI, 0.4 * a);
  if (!s.includes('w')) A.stamp(6, x0 + e / 2, y, cz, D, e, PI / 2, 0.4 * a);
  if (!s.includes('e')) A.stamp(6, x1 - e / 2, y, cz, D, e, -PI / 2, 0.4 * a);
  const n = Math.min(o.max || 24, Math.round(W * D * 0.25 * a));
  for (let i = 0; i < n; i++) { const q = r.range(0.6, 1.8); A.stamp(r() < 0.6 ? 7 : 2, r.range(x0 + 0.3, x1 - 0.3), y + 0.002, r.range(z0 + 0.3, z1 - 0.3), q, q, r() * 6, (r() < 0.5 ? 0.5 : 0.3) * a); }
}
// Wear every wall and the floor of a room.
export function wearRoom(k, x0, z0, x1, z1, H, a = 1, o = {}) {
  if (k.lite) return; const z = o.z ?? 0.004, s = o.skip || '';
  if (!s.includes('n')) k.on('n', z0, (x0 + x1) / 2, () => wearWall(k, -(x1 - x0) / 2, (x1 - x0) / 2, H, a, z));
  if (!s.includes('s')) k.on('s', z1, (x0 + x1) / 2, () => wearWall(k, -(x1 - x0) / 2, (x1 - x0) / 2, H, a, z));
  if (!s.includes('w')) k.on('w', x0, (z0 + z1) / 2, () => wearWall(k, -(z1 - z0) / 2, (z1 - z0) / 2, H, a, z));
  if (!s.includes('e')) k.on('e', x1, (z0 + z1) / 2, () => wearWall(k, -(z1 - z0) / 2, (z1 - z0) / 2, H, a, z));
  wearFloor(k, x0, z0, x1, z1, a, o);
}
// A streak of reflected light on a glossy floor beneath a lamp.
export function sheen(k, x, z, w, d, col = '#ffe8c8', a = 0.12, ry = 0) { k.atlas.halo(x, 0.014, z, w, d, col, a, ry, -PI / 2, 14); }

// ---------------------------------------------------------------- painted cells
const scribble = (c, r, x, y, w, rows, gap, col, th = 3) => { c.fillStyle = col; for (let i = 0; i < rows; i++) { let px = x; const end = x + w * (0.5 + r() * 0.5); while (px < end) { const l = 6 + r() * 22; c.fillRect(px, y + i * gap, Math.min(l, end - px), th); px += l + 5; } } };
export function cell(k, kind, i = 0) {
  const A = k.atlas, key = `dress_${kind}${i}`;
  switch (kind) {
    case 'notice': return A.cell(key, 128, 160, (c, w, h, r) => {
      const col = ['#b02020', '#2050a0', '#207a50', '#c07010'][i % 4];
      c.fillStyle = ['#f6f4ee', '#f4f0d8', '#eef4f6', '#f8f8f8'][i % 4]; c.fillRect(0, 0, w, h); c.fillStyle = col; c.fillRect(0, 0, w, 30);
      text(c, ['NOTICE', 'PLEASE READ', 'REMINDER', 'CAUTION'][i % 4], w / 2, 16, 17, '#fff', { max: w - 12 });
      scribble(c, r, 12, 44, w - 24, 9, 10, '#555'); c.fillStyle = col; c.fillRect(12, h - 18, 50, 6);
    });
    case 'cork': return A.cell(key, 384, 256, (c, w, h, r) => {
      c.fillStyle = '#a87c50'; c.fillRect(0, 0, w, h); for (let j = 0; j < 900; j++) { c.fillStyle = r() < 0.5 ? 'rgba(60,30,10,.25)' : 'rgba(255,220,170,.2)'; c.fillRect(r() * w, r() * h, 3, 3); }
      for (let j = 0; j < 16; j++) {
        c.save(); c.translate(40 + (j % 6) * 60 + r() * 14, 50 + (j / 6 | 0) * 78 + r() * 10); c.rotate((r() - 0.5) * 0.3);
        const pw = 44 + r() * 22, ph = 50 + r() * 24; c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(-pw / 2 + 3, -ph / 2 + 3, pw, ph);
        c.fillStyle = ['#f8f8f0', '#f8e890', '#f0b0c0', '#b0d8f0', '#c0e8b0', '#f8f8f0'][r() * 6 | 0]; c.fillRect(-pw / 2, -ph / 2, pw, ph);
        if (r() < 0.3) { c.fillStyle = ['#507090', '#a06040', '#608050'][r() * 3 | 0]; c.fillRect(-pw / 2 + 5, -ph / 2 + 5, pw - 10, ph * 0.5); }
        else { c.fillStyle = '#a02020'; c.fillRect(-pw / 2 + 6, -ph / 2 + 8, pw - 12, 7); scribble(c, r, -pw / 2 + 6, -ph / 2 + 22, pw - 12, 3, 7, '#666', 2); }
        c.fillStyle = ['#e02020', '#2060e0', '#f0c020'][j % 3]; c.beginPath(); c.arc(0, -ph / 2 + 4, 4, 0, 7); c.fill(); c.restore();
      }
    });
    case 'white': return A.cell(key, 384, 240, (c, w, h, r) => {
      c.fillStyle = '#f2f4f4'; c.fillRect(0, 0, w, h); for (let j = 0; j < 12; j++) { c.fillStyle = 'rgba(80,90,110,.05)'; c.fillRect(r() * w, r() * h, 80, 30); }
      const T = [['ON CALL', 'ROTA'], ['TO DO', 'NOTES'], ['TODAY', 'GOALS']][i % 3];
      text(c, T[0], 16, 26, 26, '#2040a0', { a: 'left', f: HAND }); text(c, T[1], 220, 26, 26, '#b02020', { a: 'left', f: HAND });
      c.fillStyle = '#889'; c.fillRect(200, 10, 2, h - 20);
      for (let j = 0; j < 7; j++) { scribble(c, r, 20, 56 + j * 24, 160, 1, 0, ['#2040a0', '#222', '#20804a'][j % 3], 4); c.fillStyle = '#ccd'; c.fillRect(14, 68 + j * 24, 176, 1); }
      scribble(c, r, 220, 56, 140, 5, 22, '#b02020', 4);
      for (let j = 0; j < 4; j++) { c.fillStyle = ['#f8e860', '#f8a0b0', '#a0e0f0', '#f8e860'][j]; c.fillRect(214 + j * 40, 176 + (j % 2) * 14, 32, 32); }
    });
    case 'cert': return A.cell(key, 192, 144, (c, w, h, r) => {
      c.fillStyle = '#f4eedc'; c.fillRect(0, 0, w, h); c.strokeStyle = '#8a6a30'; c.lineWidth = 5; c.strokeRect(8, 8, w - 16, h - 16); c.lineWidth = 1.5; c.strokeRect(15, 15, w - 30, h - 30);
      text(c, ['CERTIFICATE', 'DIPLOMA', 'LICENCE', 'AWARD'][i % 4], w / 2, 38, 20, '#3a2a18', { f: SERIF, max: w - 50 });
      scribble(c, r, 40, 60, w - 80, 4, 11, '#776', 3); c.fillStyle = i % 2 ? '#a02020' : '#c8a040'; c.beginPath(); c.arc(w - 46, h - 36, 14, 0, 7); c.fill(); c.fillStyle = '#334'; c.fillRect(36, h - 34, 60, 2);
    });
    case 'chart': return A.cell(key, 128, 176, (c, w, h, r) => {
      c.fillStyle = '#fafaf6'; c.fillRect(0, 0, w, h); c.fillStyle = ['#2a6470', '#8a3a3a', '#3a4a8a'][i % 3]; c.fillRect(0, 0, w, 22);
      c.strokeStyle = '#aab'; c.lineWidth = 1; for (let y = 34; y < h - 10; y += 14) { c.strokeRect(8, y, w - 16, 14); }
      c.strokeRect(40, 34, 40, 126); scribble(c, r, 44, 40, 70, 9, 14, '#234', 3);
    });
    case 'calendar': return A.cell(key, 128, 176, (c, w, h, r) => {
      c.fillStyle = '#fafafa'; c.fillRect(0, 0, w, h); c.fillStyle = ['#5a8ab0', '#c08050', '#6a9a60'][i % 3]; c.fillRect(6, 6, w - 12, 70); c.fillStyle = 'rgba(255,255,255,.5)'; c.beginPath(); c.arc(80, 34, 14, 0, 7); c.fill();
      for (let y = 0; y < 5; y++) for (let x = 0; x < 7; x++) { c.fillStyle = r() < 0.15 ? '#e06060' : '#ccd'; c.fillRect(8 + x * 16, 90 + y * 16, 13, 13); }
    });
    case 'evac': return A.cell(key, 192, 144, (c, w, h) => {
      c.fillStyle = '#f8f8f4'; c.fillRect(0, 0, w, h); c.fillStyle = '#1a7a40'; c.fillRect(0, 0, w, 26); text(c, 'EVACUATION PLAN', w / 2, 14, 16, '#fff', { max: w - 16 });
      c.strokeStyle = '#333'; c.lineWidth = 3; c.strokeRect(20, 42, w - 40, 84); for (let x = 50; x < w - 30; x += 32) { c.strokeRect(x - 30, 42, 30, 30); c.strokeRect(x - 30, 96, 30, 30); }
      c.strokeStyle = '#1a9a50'; c.lineWidth = 5; c.beginPath(); c.moveTo(90, 84); c.lineTo(w - 26, 84); c.stroke(); c.fillStyle = '#e02020'; c.beginPath(); c.arc(90, 84, 7, 0, 7); c.fill();
    });
    case 'mag': return A.cell(key, 96, 128, (c, w, h, r) => {
      const P = [['#c8202a', 'VOWS'], ['#1a5aa8', 'DRIVE'], ['#e8a020', 'DINE'], ['#2a8a6a', 'GOLF'], ['#7a2a8a', 'STRIP']][i % 5];
      c.fillStyle = P[0]; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(255,255,255,.35)'; c.beginPath(); c.arc(w / 2, h * 0.6, 30, 0, 7); c.fill(); c.fillStyle = 'rgba(0,0,0,.3)'; c.fillRect(w / 2 - 16, h * 0.6, 32, 60);
      text(c, P[1], w / 2, 20, 26, '#fff', { f: SERIF, max: w - 8 }); c.fillStyle = '#fff'; for (let j = 0; j < 3; j++) c.fillRect(8, 44 + j * 10, 20 + r() * 20, 4);
    });
    case 'menu': return A.cell(key, 128, 176, (c, w, h, r) => {
      c.fillStyle = i % 2 ? '#26302a' : '#f6f0e0'; c.fillRect(0, 0, w, h); const ink = i % 2 ? '#eee' : '#4a3020';
      text(c, i % 2 ? 'SPECIALS' : 'MENU', w / 2, 22, 22, i % 2 ? '#f0d060' : '#8a2a20', { f: i % 2 ? HAND : SERIF, max: w - 16 });
      for (let j = 0; j < 9; j++) { scribble(c, r, 14, 46 + j * 13, 70, 1, 0, ink, 3); c.fillRect(w - 28, 46 + j * 13, 14, 3); }
    });
    case 'keys': return A.cell(key, 128, 96, (c, w, h, r) => { // instrument face
      c.fillStyle = '#2a3036'; c.fillRect(0, 0, w, h); c.fillStyle = '#0a1a14'; c.fillRect(8, 8, 70, 30); text(c, ['120', '98.6', '0:45', '250'][i % 4], 43, 24, 22, ['#50ff90', '#ffb040', '#60c0ff', '#ff6050'][i % 4]);
      for (let j = 0; j < 12; j++) { c.fillStyle = ['#c8ccd0', '#c8ccd0', '#e0a020', '#40a060', '#d04040'][r() * 5 | 0]; c.fillRect(10 + (j % 6) * 19, 50 + (j / 6 | 0) * 20, 13, 12); }
      c.fillStyle = '#ddd'; c.beginPath(); c.arc(102, 23, 13, 0, 7); c.fill(); c.fillStyle = '#222'; c.fillRect(101, 12, 3, 12);
    });
    case 'gauge': return A.cell(key, 64, 64, (c, w, h, r) => {
      c.fillStyle = '#222'; c.fillRect(0, 0, w, h); c.fillStyle = '#f4f4f0'; c.beginPath(); c.arc(32, 32, 28, 0, 7); c.fill();
      c.strokeStyle = '#2a8a40'; c.lineWidth = 6; c.beginPath(); c.arc(32, 32, 20, 3.5, 5); c.stroke(); c.strokeStyle = '#c02020'; c.beginPath(); c.arc(32, 32, 20, 5.2, 6); c.stroke();
      c.strokeStyle = '#111'; c.lineWidth = 3; c.beginPath(); c.moveTo(32, 32); c.lineTo(32 + Math.cos(4 + i) * 22, 32 + Math.sin(4 + i) * 22); c.stroke();
    });
    case 'snap': return A.cell(key, 128, 96, (c, w, h, r) => { // a snapshot of people
      const sky = ['#7aa0c8', '#e0a070', '#90b0a0', '#c8b8a0', '#5070a0'][i % 5], g = c.createLinearGradient(0, 0, 0, h); g.addColorStop(0, sky); g.addColorStop(1, ['#5a7a40', '#8a6040', '#3a6a80', '#6a5040', '#a09070'][i % 5]); c.fillStyle = g; c.fillRect(0, 0, w, h);
      const n = 1 + (i % 3); for (let j = 0; j < n; j++) { const x = w / 2 + (j - (n - 1) / 2) * 34; c.fillStyle = ['#a03a3a', '#2a4a7a', '#e8e0d0', '#3a6a4a'][(i + j) % 4]; c.beginPath(); c.ellipse(x, h + 6, 20, 36, 0, 0, 7); c.fill(); c.fillStyle = ['#d8a888', '#a87050', '#e8c0a0'][(i + j) % 3]; c.beginPath(); c.arc(x, 52, 12, 0, 7); c.fill(); c.fillStyle = ['#2a1a10', '#8a6a40', '#999'][(i + j * 2) % 3]; c.beginPath(); c.arc(x, 49, 13, PI, 0); c.fill(); }
      c.fillStyle = 'rgba(255,240,220,.12)'; c.fillRect(0, 0, w, h);
    });
    case 'label': return A.cell(key, 96, 64, (c, w, h, r) => {
      c.fillStyle = '#f4f4f0'; c.fillRect(0, 0, w, h); c.fillStyle = ['#2a6ab0', '#c03a3a', '#3a9a6a', '#d89a20', '#7a4aa0'][i % 5]; c.fillRect(0, 0, w, 22); c.fillStyle = '#fff'; c.fillRect(10, 8, 50, 6); scribble(c, r, 10, 32, 70, 3, 9, '#667', 4);
    });
    case 'stripes': return A.cell(key, 64, 128, (c, w, h) => { const col = ['#2a7ab0', '#e0a020', '#d04a4a', '#3aa080', '#e07aa0', '#5a5ab0'][i % 6]; for (let j = 0; j < 8; j++) { c.fillStyle = j % 2 ? '#f4f0e6' : col; c.fillRect(0, j * 16, w, 16); } });
  }
  return A.art(i);
}

// ---------------------------------------------------------------- signage
export function plaque(k, str, w, h, x, y, o = {}) {
  const px = [Math.min(384, Math.max(96, Math.round(w * 400 / 16) * 16)), 0]; px[1] = Math.max(32, Math.round(px[0] * h / w / 8) * 8);
  F.sign(k, str, w, h, x, y, o.z ?? 0.03, { bg: o.bg || '#2a2420', fg: o.fg || '#e8d0a0', f: o.f, px, back: o.back, border: o.border, lit: o.lit, sub: o.sub, worn: o.worn });
}
export function exitSign(k, x, y, z = 0.06) { F.sign(k, 'EXIT', 0.36, 0.16, x, y, z, { bg: '#f4f4f0', fg: '#e01818', lit: 1.5, px: [128, 56], back: k.c('#e8e8e8') }); }
// A sign hung from the ceiling, readable from both sides.
export function hangSign(k, str, w, h, x, y, z, ry = 0, o = {}) {
  const c = k.atlas.sign(str, { w: 384, h: Math.max(48, Math.round(384 * h / w / 8) * 8), bg: o.bg || '#2a3038', fg: o.fg || '#ffffff', f: o.f, sub: o.sub, border: o.border });
  k.at(x, 0, z, ry, () => {
    k.box(o.back || k.c(o.bg || '#2a3038'), w + 0.04, h + 0.04, 0.05, 0, y - h / 2 - 0.02, 0, 0.008);
    for (const s of [1, -1]) k.pic(c, w, h, 0, y, s * 0.028, s > 0 ? 0 : PI, { glow: o.lit });
    if (o.ceil) for (const s of [-1, 1]) k.rod(k.c('#888888', 'metal'), [s * w * 0.4, y + h / 2, 0], [s * w * 0.4, o.ceil, 0], 0.006, 4);
  });
}
// A blade sign sticking out of a wall.
export function blade(k, str, x, y, o = {}) {
  const w = o.w || 0.5, h = o.h || 0.22, c = k.atlas.sign(str, { w: 192, h: Math.round(192 * h / w / 8) * 8, bg: o.bg || '#2a6470', fg: o.fg || '#ffffff' });
  k.box(k.c(o.bg || '#2a6470'), 0.03, h, w, x, y - h / 2, w / 2 + 0.03, 0.005); k.box(k.c('#999999', 'metal'), 0.05, h * 0.8, 0.04, x, y - h * 0.4, 0.02, 0);
  for (const s of [1, -1]) k.pic(c, w - 0.02, h - 0.02, x + s * 0.018, y, w / 2 + 0.03, s * PI / 2, { glow: o.lit });
}
// A-frame pavement sign.
export function aFrame(k, x, z, ry, str, o = {}) {
  const c = typeof str === 'string' ? k.atlas.sign(str, { w: 160, h: 224, bg: o.bg || '#26302a', fg: o.fg || '#f4f0e0', f: o.f || SERIF, border: o.border || '#c8a050' }) : str;
  k.at(x, o.y || 0, z, ry, () => { for (const s of [1, -1]) k.at(0, 0, s * 0.22, s > 0 ? 0 : PI, () => { k.box(o.m || k.m('wood_dark'), 0.62, 1.0, 0.03, 0, 0, 0, 0.008); k.pic(c, 0.52, 0.74, 0, 0.55, 0.018); }, 1, -0.2); });
}
// Papers pinned or taped to a wall.
export function notices(k, x, y, n = 3, o = {}) {
  for (let i = 0; i < n; i++) k.pic(cell(k, o.kind || 'notice', (i + (o.i || 0)) % 4), 0.21, 0.28, x + (i - (n - 1) / 2) * 0.25, y + k.rand.range(-0.04, 0.04), o.z ?? 0.008, 0, { rz: k.rand.range(-0.05, 0.05) });
}
export function corkboard(k, w, h, x, y, i = 0) { F.board(k, cell(k, 'cork', i), w, h, x, y, { frame: k.m('wood_light'), tray: false }); }
export function whiteboard(k, w, h, x, y, i = 0) { F.board(k, cell(k, 'white', i), w, h, x, y); if (!k.lite) for (let j = 0; j < 3; j++) k.box(k.c(['#2040a0', '#b02020', '#222222'][j]), 0.12, 0.018, 0.018, x - 0.2 + j * 0.16, y - h / 2 - 0.03, 0.06, 0); }
// A cluster of framed pictures.
export function gallery(k, x, y, w = 1.6, o = {}) {
  const r = k.rand, fr = o.frame || k.m('wood_dark'); let px = x - w / 2, i = o.i || 0;
  while (px < x + w / 2 - 0.25) {
    const pw = r.range(0.25, 0.5), two = r() < 0.6;
    for (let j = 0; j < (two ? 2 : 1); j++) {
      const ph = two ? r.range(0.22, 0.32) : r.range(0.4, 0.6), c = o.kind === 'cert' ? cell(k, 'cert', i % 4) : o.kind ? k.atlas.art(i % 5, o.kind) : cell(k, 'snap', i % 5);
      F.picture(k, c, pw, ph, px + pw / 2, y + (two ? (j ? 0.22 : -0.2) : r.range(-0.05, 0.05)), { frame: fr, t: 0.03, mat: o.mat ?? true }); i++;
    }
    px += pw + 0.12;
  }
}

// ---------------------------------------------------------------- fittings
export function outlet(k, x, y = 0.35, z = 0) { if (k.lo) return; k.box(k.c('#e8e4dc'), 0.07, 0.11, 0.01, x, y, z + 0.005, 0); for (const d of [0.025, 0.065]) k.box(k.c('#333333'), 0.025, 0.02, 0.004, x, y + d, z + 0.011, 0); }
export function lightSwitch(k, x, y = 1.15, n = 1) { if (k.lite) return; k.box(k.c('#e8e4dc'), 0.05 + n * 0.045, 0.12, 0.012, x, y, 0.006, 0); for (let i = 0; i < n; i++) k.box(k.c('#f8f6f0'), 0.015, 0.04, 0.012, x + (i - (n - 1) / 2) * 0.045, y + 0.04, 0.016, 0); }
export function thermostat(k, x, y = 1.5) { if (k.lite) return; k.box(k.c('#e0dcd4'), 0.1, 0.14, 0.03, x, y, 0.015, 0.008); k.box(k.c('#6a8a7a', 'gloss'), 0.06, 0.04, 0.004, x, y + 0.07, 0.031, 0); }
export function alarm(k, x, y = 1.2) { if (k.lite) return; k.box(k.c('#c01818', 'gloss'), 0.1, 0.14, 0.05, x, y, 0.025, 0.008); k.box(k.c('#f0f0f0'), 0.05, 0.03, 0.01, x, y + 0.05, 0.052, 0); }
export function strobe(k, x, y = 2.3) { if (k.lite) return; k.box(k.c('#c01818', 'gloss'), 0.12, 0.15, 0.07, x, y, 0.035, 0.01); k.box(k.c('#f0f0f0', 'gloss'), 0.07, 0.05, 0.02, x, y + 0.08, 0.075, 0); }
export function smoke(k, x, y, z) { if (k.lo) return; k.cyl(k.c('#ececec'), 0.07, 0.04, x, y - 0.04, z, { seg: 10 }); }
export function sprinkler(k, x, y, z) { if (k.lo) return; k.cyl(k.c('#c0a060', 'metal'), 0.03, 0.01, x, y - 0.01, z, { seg: 8 }); k.cyl(k.c('#c0a060', 'metal'), 0.008, 0.05, x, y - 0.05, z, { seg: 4 }); }
export function diffuser(k, x, y, z, s = 0.6) {
  if (k.lite) return; k.box(k.c('#d8d8d4'), s, 0.015, s, x, y - 0.015, z, 0);
  for (let i = 0; i < 7; i++) k.box(k.c('#6a6e72', 'matte'), s * 0.84, 0.004, s * 0.05, x, y - 0.018, z + (i - 3) * s * 0.12, 0);
}
export function domeCam(k, x, y, z) { if (k.lite) return; k.cyl(k.c('#e8e8e8'), 0.08, 0.04, x, y - 0.04, z, { seg: 10 }); k.ball(k.c('#101014', 'gloss'), 0.06, x, y - 0.05, z, null, 8); }
export function wallVent(k, x, y, w = 0.5, h = 0.25) { F.vent(k, w, h, x, y, 0.01); surround(k, k.c('#d8d8d4'), x, y, w, h, 0.03, 0.03); }
export function extinguisherCab(k, x, y = 0.9) {
  k.box(k.c('#b8bcc0', 'metal'), 0.36, 0.75, 0.12, x, y, 0.06, 0.01); k.box(k.c('#2a2a2a', 'matte'), 0.28, 0.65, 0.01, x, y + 0.05, 0.121, 0);
  k.at(0, 0, 0.04, 0, () => F.extinguisher(k, x, y + 0.1)); plaque(k, 'FIRE', 0.3, 0.1, x, y + 0.9, { bg: '#c01818', fg: '#ffffff' });
}
export function handrail(k, x0, x1, y = 0.9, o = {}) {
  const m = o.m || k.m('brass'), d = o.d || 0.08, L = x1 - x0; if (L < 0.3) return;
  if (o.flat) k.box(m, L, o.h || 0.12, 0.04, (x0 + x1) / 2, y - 0.06, d, 0.015); else k.rod(m, [x0, y, d], [x1, y, d], o.r || 0.022, 8);
  const n = Math.max(1, Math.round(L / 1.2)); for (let i = 0; i <= n; i++) { const x = x0 + 0.1 + (L - 0.2) * i / n; k.rod(o.bracket || m, [x, y - 0.02, 0], [x, y - 0.02, d], 0.012, 5); }
}
export function dispenser(k, x, y, col = '#e8ecec', w = 0.13, h = 0.24) { k.box(k.c(col, 'gloss'), w, h, 0.1, x, y, 0.05, 0.02); k.box(k.c('#5a6a78', 'gloss'), w * 0.4, h * 0.3, 0.005, x, y + h * 0.5, 0.101, 0); k.box(k.c('#888c90'), w * 0.6, 0.04, 0.03, x, y + 0.01, 0.1, 0); }
// A floating shelf with odds and ends.
export function wallShelf(k, w, x, y, o = {}) {
  const d = o.d || 0.24; k.box(o.m || k.m('wood_dark'), w, 0.035, d, x, y, d / 2, 0.006);
  for (const s of [-1, 1]) k.box(o.m || k.m('wood_dark'), 0.03, 0.12, d * 0.7, x + s * (w / 2 - 0.12), y - 0.12, d * 0.35, 0);
  top(k, o.kind || 'home', x, y + 0.035, d / 2, w - 0.1, d - 0.06);
}
export function coatHooks(k, x, y = 1.7, n = 4, cols = ['#4a5a6a', '#8a6a4a', '#6a2a2a', '#3a4a3a']) {
  k.box(k.m('wood_dark'), n * 0.25, 0.1, 0.02, x, y, 0.01, 0.005);
  for (let i = 0; i < n; i++) { const px = x + (i - (n - 1) / 2) * 0.25; k.rod(k.c('#b89050', 'metal'), [px, y + 0.05, 0], [px, y + 0.08, 0.08], 0.01, 4); if (k.rand() < 0.6) k.soft(k.c(cols[i % cols.length], 'cloth'), 0.3, 0.75, 0.12, px, y - 0.68, 0.09, 0.05); }
}

// ---------------------------------------------------------------- small things
const C = (k, c, kind) => k.c(c, kind);
export function drink(k, x, y, z, col, o = {}) {
  col ||= k.rand.pick(['#f0a020', '#d83a3a', '#f0d860', '#60c0a0', '#e86a90', '#7a3a18', '#c8e0e8']);
  const h = o.h || 0.15;
  k.cyl(C(k, col, 'gloss'), 0.03, h * 0.8, x, y, z, { r2: 0.038, seg: 7 });
  k.cyl(C(k, '#dfe8ea', 'gloss'), 0.038, h * 0.2, x, y + h * 0.8, z, { r2: 0.04, seg: 7, open: true });
  if (!k.lo && o.straw !== false) { k.rod(C(k, k.rand.pick(['#e83a3a', '#ffffff', '#30a0e0'])), [x, y + h * 0.6, z], [x + 0.03, y + h + 0.07, z + 0.01], 0.004, 3); if (o.fruit ?? k.rand() < 0.4) k.cyl(C(k, '#f0c020'), 0.03, 0.008, x - 0.035, y + h, z, { rx: PI / 2, seg: 8 }); }
}
export function wineGlass(k, x, y, z, col = '#7a1020') {
  k.lathe(C(k, '#d8e0e4', 'gloss'), [[0, 0], [0.035, 0], [0.005, 0.01], [0.005, 0.09], [0.03, 0.11]], x, y, z, { key: 'wstem', seg: 8 });
  k.lathe(C(k, col, 'gloss'), [[0.03, 0.11], [0.042, 0.14], [0.038, 0.19], [0, 0.17]], x, y, z, { key: 'wbowl', seg: 8 });
}
export function carafe(k, x, y, z, col = '#f0a020') { k.lathe(C(k, col, 'gloss'), [[0, 0], [0.06, 0], [0.065, 0.12], [0.04, 0.2], [0.045, 0.25], [0, 0.24]], x, y, z, { key: 'carafe', seg: 10 }); }
export function meal(k, x, y, z, ry = 0) {
  const r = k.rand;
  k.at(x, y, z, ry, () => {
    F.plate(k, 0, 0, 0);
    const kind = r.int(0, 3);
    if (kind === 0) { for (let i = 0; i < 3; i++) k.cyl(C(k, '#c88a40', 'matte'), 0.07, 0.014, 0, 0.01 + i * 0.015, 0, { seg: 10 }); k.box(C(k, '#f8e8a0'), 0.03, 0.012, 0.03, 0, 0.055, 0, 0); }
    else if (kind === 1) { k.ball(C(k, '#f8f4e8'), 0.05, -0.03, 0.015, 0, [1, 0.2, 1], 8); k.ball(C(k, '#f0b020', 'gloss'), 0.02, -0.03, 0.024, 0, [1, 0.5, 1], 6); for (let i = 0; i < 2; i++) k.box(C(k, '#8a3a20'), 0.1, 0.01, 0.022, 0.04, 0.012, -0.03 + i * 0.05, { ry: 1.2, b: 0 }); }
    else if (kind === 2) { for (let i = 0; i < 2; i++) k.ext(C(k, '#d8b070', 'matte'), [[-0.05, 0], [0.05, 0], [-0.05, 0.1]], 0.03, i * 0.03 - 0.02, 0.025 + i * 0.03, 0.05 - i * 0.02, { rx: -PI / 2, key: 'sandw' }); k.ball(C(k, '#70a030', 'matte'), 0.03, 0.06, 0.02, -0.05, [1, 0.6, 1], 6); }
    else for (let i = 0; i < 6; i++) k.ball(C(k, r.pick(['#e04a3a', '#f0a020', '#90c040', '#f0e060'])), 0.025, Math.sin(i) * 0.05, 0.03, Math.cos(i * 1.3) * 0.05, null, 6);
    if (!k.lo) { k.box(C(k, '#c8ccd0', 'metal'), 0.015, 0.004, 0.17, 0.17, 0, 0, 0); k.box(C(k, '#c8ccd0', 'metal'), 0.015, 0.004, 0.17, -0.17, 0, 0, 0); k.box(C(k, '#f4f0e8', 'cloth'), 0.08, 0.008, 0.16, -0.18, -0.001, 0, 0); }
  });
}
export function budVase(k, x, y, z, col) {
  k.cyl(C(k, '#c8d8d8', 'gloss'), 0.03, 0.14, x, y, z, { r2: 0.02, seg: 8 });
  col ||= k.rand.pick(['#f0c020', '#f07a30', '#ffffff', '#e85a7a']);
  for (let i = 0; i < 3; i++) { const a = i * 2.1, px = x + Math.sin(a) * 0.04, pz = z + Math.cos(a) * 0.04; k.rod(C(k, '#4a7a2a', 'matte'), [x, y + 0.12, z], [px, y + 0.26, pz], 0.004, 3); k.ball(C(k, col, 'matte'), 0.03, px, y + 0.27 + (i % 2) * 0.03, pz, [1, 0.7, 1], 6); }
}
export function condiments(k, x, y, z) {
  k.cyl(C(k, '#f0f0f0', 'gloss'), 0.018, 0.08, x, y, z, { seg: 6 }); k.cyl(C(k, '#3a3028', 'gloss'), 0.018, 0.08, x + 0.045, y, z, { seg: 6 });
  k.cyl(C(k, '#b01a14', 'gloss'), 0.028, 0.16, x - 0.06, y, z + 0.02, { r2: 0.02, seg: 8 }); k.box(C(k, '#c8ccd0', 'metal'), 0.12, 0.1, 0.05, x, y, z - 0.08, 0); k.box(C(k, '#fafafa', 'matte'), 0.1, 0.02, 0.04, x, y + 0.1, z - 0.08, 0);
}
export function jar(k, x, y, z, col = '#e8e8e0', s = 1) { k.cyl(C(k, col, 'gloss'), 0.045 * s, 0.12 * s, x, y, z, { seg: 8 }); k.cyl(C(k, '#8a9098', 'metal'), 0.047 * s, 0.02 * s, x, y + 0.12 * s, z, { seg: 8 }); }
export function pumpBottle(k, x, y, z, col = '#e8eef0') { k.cyl(C(k, col, 'gloss'), 0.035, 0.16, x, y, z, { seg: 8 }); k.cyl(C(k, '#f8f8f8'), 0.012, 0.05, x, y + 0.16, z, { seg: 5 }); k.box(C(k, '#f8f8f8'), 0.015, 0.015, 0.06, x, y + 0.2, z + 0.02, 0); }
export function carton(k, x, y, z, w = 0.24, h = 0.12, d = 0.14, i = 0, ry = 0) {
  k.at(x, y, z, ry, () => { k.box(C(k, ['#e8eef4', '#f4ece4', '#e4f0e8', '#f4f0e0', '#ece4f0'][i % 5]), w, h, d, 0, 0, 0, 0); k.pic(cell(k, 'label', i % 5), w * 0.8, h * 0.75, 0, h / 2, d / 2 + 0.002); });
}
export function tissues(k, x, y, z, ry = 0) { k.at(x, y, z, ry, () => { k.box(C(k, k.rand.pick(['#8ab0c8', '#c8b0d0', '#a8c8a8'])), 0.24, 0.09, 0.12, 0, 0, 0, 0); k.ball(C(k, '#ffffff', 'matte'), 0.04, 0, 0.1, 0, [1.2, 0.8, 0.5], 6); }); }
export function paperStack(k, x, y, z, n = 4, ry = 0) { for (let i = 0; i < n; i++) k.box(C(k, k.rand.pick(['#f6f4ee', '#f0ece0', '#e8d8a8', '#f6f4ee', '#c8d8e8']), 'matte'), 0.22, 0.012, 0.29, x + k.rand.range(-0.01, 0.01), y + i * 0.012, z + k.rand.range(-0.01, 0.01), { ry: ry + k.rand.range(-0.15, 0.15), b: 0 }); }
export function clipboard(k, x, y, z, ry = 0) { k.at(x, y, z, ry, () => { k.box(C(k, '#8a6a48'), 0.24, 0.008, 0.33, 0, 0, 0, 0); k.pic(cell(k, 'chart', k.rand.int(0, 2)), 0.2, 0.27, 0, 0.01, 0.02, 0, { rx: -PI / 2 }); k.box(C(k, '#b0b4b8', 'metal'), 0.1, 0.015, 0.03, 0, 0.008, -0.14, 0); }); }
export function magazine(k, x, y, z, ry = 0, i) { k.at(x, y, z, ry, () => { k.box(C(k, '#e8e8e8', 'matte'), 0.21, 0.008, 0.28, 0, 0, 0, 0); k.pic(cell(k, 'mag', (i ?? k.rand.int(0, 4)) % 5), 0.21, 0.28, 0, 0.0095, 0, 0, { rx: -PI / 2 }); }); }
export function penCup(k, x, y, z) { k.cyl(C(k, '#2a2a2e'), 0.035, 0.1, x, y, z, { seg: 8 }); for (let i = 0; i < 4; i++) k.rod(C(k, ['#2040a0', '#c02020', '#e0b020', '#111111'][i]), [x, y + 0.05, z], [x + Math.sin(i * 1.7) * 0.03, y + 0.16, z + Math.cos(i * 1.7) * 0.03], 0.005, 3); }
export function phoneDesk(k, x, y, z, ry = 0) { k.at(x, y, z, ry, () => { k.box(C(k, '#2a2c30'), 0.2, 0.06, 0.22, 0, 0, 0, 0.015); k.box(C(k, '#1a1c20', 'gloss'), 0.05, 0.04, 0.22, -0.06, 0.06, 0, 0.015); k.box(C(k, '#8a9a90', 'gloss'), 0.08, 0.004, 0.04, 0.04, 0.06, -0.06, 0); }); }
export function keyboard(k, x, y, z, ry = 0) { k.at(x, y, z, ry, () => { k.box(C(k, '#2a2c30'), 0.44, 0.02, 0.15, 0, 0, 0, 0); k.box(C(k, '#55585c'), 0.4, 0.004, 0.11, 0, 0.02, 0, 0); k.ball(C(k, '#2a2c30'), 0.03, 0.3, 0.01, 0, [1, 0.6, 1.6], 6); }); }
export function tray(k, x, y, z, w = 0.4, d = 0.3, ry = 0, col = '#b8bcc0') { k.at(x, y, z, ry, () => { const m = C(k, col, 'metal'); k.box(m, w, 0.01, d, 0, 0, 0, 0); for (const s of [-1, 1]) { k.box(m, w, 0.03, 0.01, 0, 0, s * d / 2, 0); k.box(m, 0.01, 0.03, d, s * w / 2, 0, 0, 0); } }); }
export function bowl(k, x, y, z, r = 0.14, fill) {
  k.lathe(C(k, '#ece8e0', 'gloss'), [[0, 0], [0.06, 0], [0.14, 0.08], [0.13, 0.08], [0.05, 0.01], [0, 0.01]], x, y, z, { key: 'bowl', seg: 12, s: r / 0.14 });
  if (fill !== false) for (let i = 0; i < 5; i++) { const q = i < 4 ? r * 0.4 : 0; k.ball(C(k, fill || k.rand.pick(['#d83a2a', '#f0a020', '#90b030', '#f0d040']), 'gloss'), r * 0.3, x + Math.sin(i * 1.6) * q, y + r * (i < 4 ? 0.45 : 0.75), z + Math.cos(i * 1.6) * q, null, 7); }
}
export function photoFrame(k, x, y, z, ry = 0, i = 0) { k.at(x, y, z, ry, () => k.at(0, 0, 0, 0, () => { k.box(C(k, i % 2 ? '#b8a070' : '#3a2a20', 'metal'), 0.17, 0.21, 0.015, 0, 0, 0, 0); k.pic(cell(k, 'snap', i % 5), 0.13, 0.17, 0, 0.105, 0.009); }, 1, -0.2)); }
export function succulent(k, x, y, z, s = 1) { k.cyl(C(k, k.rand.pick(['#e8e4dc', '#b86a48', '#4a6a7a']), 'gloss'), 0.05 * s, 0.09 * s, x, y, z, { r2: 0.065 * s, seg: 8 }); for (let i = 0; i < 5; i++) k.ball(C(k, '#6a9a6a', 'matte'), 0.035 * s, x + Math.sin(i * 1.26) * 0.03 * s, y + 0.11 * s, z + Math.cos(i * 1.26) * 0.03 * s, [1, 0.6, 1], 5); }
export function bookRow(k, x, y, z, w = 0.4, ry = 0) { k.at(x, y, z, ry, () => { let p = -w / 2; while (p < w / 2 - 0.03) { const t = k.rand.range(0.025, 0.05), h = k.rand.range(0.18, 0.26); k.box(C(k, k.rand.pick(F.BOOKS), 'matte'), t - 0.003, h, 0.16, p + t / 2, 0, 0, 0); p += t; } }); }
export function binders(k, x, y, z, n = 5, ry = 0) { k.at(x, y, z, ry, () => { for (let i = 0; i < n; i++) { const px = (i - n / 2) * 0.065; k.box(C(k, ['#2a4a8a', '#8a2a2a', '#2a2a2a', '#3a6a4a', '#d8d8d0'][(i + n) % 5]), 0.06, 0.3, 0.26, px, 0, 0, 0); k.box(C(k, '#f4f4f0', 'matte'), 0.035, 0.14, 0.004, px, 0.1, 0.131, 0); } }); }
export function folded(k, x, y, z, n = 3, cols = ['#f4f0e8', '#e8e4dc'], w = 0.34, d = 0.28, ry = 0) { for (let i = 0; i < n; i++) k.box(C(k, cols[i % cols.length], 'cloth'), w, 0.058, d, x + k.rand.range(-0.01, 0.01), y + i * 0.06, z, { ry: ry + k.rand.range(-0.08, 0.08), b: i === n - 1 ? 0.02 : 0 }); }
export function basket(k, x, y, z, r = 0.2, h = 0.25, fill) { k.cyl(C(k, '#b08a58', 'matte'), r * 0.85, h, x, y, z, { r2: r, seg: 12 }); k.cyl(C(k, '#9a7444', 'matte'), r * 1.04, 0.03, x, y + h - 0.025, z, { seg: 12, open: true }); if (fill) k.ball(C(k, fill, 'cloth'), r * 0.85, x, y + h, z, [1, 0.4, 1], 8); }
export function giftBox(k, x, y, z, s = 0.25, col, ry = 0) { k.at(x, y, z, ry, () => { const rb = C(k, k.rand.pick(['#f8f8f8', '#d8b050', '#c03a50']), 'gloss'); k.box(C(k, col || k.rand.pick(['#e8d8e0', '#c8d8e8', '#f0ece0', '#d8c0a0', '#a8b8a0'])), s, s * 0.7, s, 0, 0, 0, 0.005); k.box(rb, s + 0.006, s * 0.7 + 0.004, s * 0.14, 0, 0, 0, 0); k.box(rb, s * 0.14, s * 0.7 + 0.004, s + 0.006, 0, 0, 0, 0); for (const d of [-1, 1]) k.ball(rb, s * 0.1, d * s * 0.09, s * 0.7 + s * 0.05, 0, [1.3, 0.7, 0.8], 6); }); }

// Fill a surface w x d centred at (x, y, z) with things of a kind.
const TOPS = {
  home: [(k, x, y, z) => F.books(k, x, y, z, k.rand.int(2, 4)), (k, x, y, z) => photoFrame(k, x, y, z, k.rand.range(-0.4, 0.4), k.rand.int(0, 4)), (k, x, y, z) => succulent(k, x, y, z), (k, x, y, z) => F.candle(k, x, y, z, 0.1), (k, x, y, z) => bowl(k, x, y, z, 0.1), (k, x, y, z) => budVase(k, x, y, z), (k, x, y, z) => magazine(k, x, y, z, k.rand() * 3)],
  study: [(k, x, y, z) => F.books(k, x, y, z, k.rand.int(2, 5)), (k, x, y, z) => paperStack(k, x, y, z, 4, k.rand()), (k, x, y, z) => penCup(k, x, y, z), (k, x, y, z) => photoFrame(k, x, y, z, 0.3, k.rand.int(0, 4)), (k, x, y, z) => drink(k, x, y, z, '#b86a20', { h: 0.09, straw: false }), (k, x, y, z) => bookRow(k, x, y, z, 0.3)],
  office: [(k, x, y, z) => paperStack(k, x, y, z, k.rand.int(2, 7), k.rand()), (k, x, y, z) => penCup(k, x, y, z), (k, x, y, z) => F.mug(k, x, y, z, k.rand.pick(['#f4f0f0', '#c03a3a', '#3a6aa0'])), (k, x, y, z) => clipboard(k, x, y, z, k.rand() * 3), (k, x, y, z) => binders(k, x, y, z, 3), (k, x, y, z) => k.box(C(k, '#f8e860', 'matte'), 0.08, 0.02, 0.08, x, y, z, 0), (k, x, y, z) => k.box(C(k, '#222222', 'gloss'), 0.04, 0.05, 0.14, x, y, z, { ry: k.rand() * 3, b: 0 })],
  clinic: [(k, x, y, z) => carton(k, x, y, z, 0.24, 0.1, 0.13, k.rand.int(0, 4), k.rand.range(-0.3, 0.3)), (k, x, y, z) => { jar(k, x, y, z, '#e8f0f0'); jar(k, x + 0.1, y, z + 0.03, '#c8dce8', 0.8); }, (k, x, y, z) => pumpBottle(k, x, y, z, k.rand.pick(['#e8eef0', '#8ac0d8', '#e8c8a0'])), (k, x, y, z) => tissues(k, x, y, z, k.rand()), (k, x, y, z) => clipboard(k, x, y, z, k.rand() * 3), (k, x, y, z) => { tray(k, x, y, z, 0.3, 0.22); for (let i = 0; i < 3; i++) k.box(C(k, '#f4f4f4', 'matte'), 0.07, 0.02, 0.07, x - 0.08 + i * 0.08, y + 0.01, z, 0); }, (k, x, y, z) => folded(k, x, y, z, 3, ['#a8c8d8', '#e8eef0'], 0.26, 0.22)],
  kitchen: [(k, x, y, z) => jar(k, x, y, z, k.rand.pick(['#e8d8b0', '#c8a070', '#f0f0e8']), 1.4), (k, x, y, z) => bowl(k, x, y, z), (k, x, y, z) => F.mug(k, x, y, z), (k, x, y, z) => F.bottle(k, x, y, z), (k, x, y, z) => { for (let i = 0; i < 4; i++) F.plate(k, x, y + i * 0.015, z); }, (k, x, y, z) => k.box(C(k, '#b88a58', 'matte'), 0.36, 0.02, 0.24, x, y, z, { ry: 0.2, b: 0 })],
  bar: [(k, x, y, z) => F.bottle(k, x, y, z), (k, x, y, z) => drink(k, x, y, z), (k, x, y, z) => wineGlass(k, x, y, z, k.rand.pick(['#7a1020', '#e8d890'])), (k, x, y, z) => carafe(k, x, y, z, k.rand.pick(['#f0a020', '#c8e0e8', '#c83a3a']))],
  shop: [(k, x, y, z) => carton(k, x, y, z, 0.2, 0.16, 0.12, k.rand.int(0, 4)), (k, x, y, z) => { for (let i = 0; i < 3; i++) F.can(k, x + i * 0.07 - 0.07, y, z); }, (k, x, y, z) => magazine(k, x, y, z, k.rand()), (k, x, y, z) => k.box(C(k, k.rand.pick(['#e03a2a', '#f0b020', '#2a7ad0', '#40a040']), 'gloss'), 0.18, 0.24, 0.07, x, y, z, { ry: k.rand() - 0.5, b: 0.02 })],
  gift: [(k, x, y, z) => giftBox(k, x, y, z, k.rand.range(0.14, 0.24), null, k.rand()), (k, x, y, z) => F.mug(k, x, y, z, '#f8e8ee'), (k, x, y, z) => photoFrame(k, x, y, z, k.rand.range(-0.3, 0.3), k.rand.int(0, 4)), (k, x, y, z) => budVase(k, x, y, z, '#f0a0b8')],
};
export function top(k, kind, x, y, z, w, d = 0.3, o = {}) {
  if (k.lite) return; const L = TOPS[kind] || TOPS.home, gap = (o.gap || 0.3) * (k.lo ? 1.6 : 1);
  const nx = Math.max(1, Math.floor(w / gap)), nz = Math.max(1, Math.floor(d / gap));
  k.at(x, y, z, o.ry || 0, () => {
    for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) {
      if (k.rand() > (o.fill ?? 0.8)) continue;
      const px = (i + 0.5) / nx * w - w / 2 + k.rand.range(-0.04, 0.04), pz = (j + 0.5) / nz * d - d / 2 + k.rand.range(-0.03, 0.03);
      if (o.avoid?.(px, pz)) continue;
      k.rand.pick(L)(k, px, 0, pz);
    }
  });
}

// ---------------------------------------------------------------- floor pieces
export function suitcase(k, x, y, z, ry = 0, col, s = 1, up = true) {
  col ||= k.rand.pick(['#2a2e38', '#7a2a2a', '#3a5a7a', '#8a7a60', '#5a5e64', '#b05a7a', '#c8a040']);
  k.at(x, y, z, ry, () => {
    const m = C(k, col, 'gloss'), d = C(k, '#1a1a1a');
    if (up) { k.box(m, 0.42, 0.62, 0.26, 0, 0.05, 0, { b: 0.04, seg: 2 }); k.box(d, 0.43, 0.6, 0.02, 0, 0.06, 0, 0); for (const q of [-0.1, 0.1]) k.rod(C(k, '#aaaaaa', 'metal'), [q, 0.66, -0.1], [q, 0.98, -0.1], 0.01, 4); k.box(d, 0.24, 0.03, 0.03, 0, 0.97, -0.1, 0); for (const q of [-0.16, 0.16]) k.ball(d, 0.03, q, 0.03, 0, null, 6); }
    else { k.box(m, 0.7, 0.26, 0.46, 0, 0, 0, { b: 0.04, seg: 2 }); k.box(d, 0.71, 0.02, 0.47, 0, 0.12, 0, 0); }
  }, s);
}
export function duffel(k, x, y, z, ry = 0, col) { k.at(x, y, z, ry, () => { const m = C(k, col || k.rand.pick(['#5a3a24', '#2a3a4a', '#3a4a3a', '#6a6a6a']), 'cloth'); k.soft(m, 0.6, 0.3, 0.3, 0, 0, 0, 0.12); k.tube(C(k, '#2a1a10'), [[-0.12, 0.28, 0], [0, 0.42, 0], [0.12, 0.28, 0]], 0.012, { smooth: 5, seg: 4 }); }); }
export function tote(k, x, y, z, ry = 0, col) { k.at(x, y, z, ry, () => { const m = C(k, col || k.rand.pick(['#d8c098', '#e8e0d0', '#3a8aa0', '#e07a5a']), 'cloth'); k.box(m, 0.4, 0.34, 0.16, 0, 0, 0, { b: 0.03 }); k.box(C(k, '#f4f0e8', 'cloth'), 0.405, 0.06, 0.165, 0, 0.14, 0, 0); for (const s of [-1, 1]) k.tube(C(k, '#8a6a48'), [[-0.1, 0.33, s * 0.07], [0, 0.5, s * 0.05], [0.1, 0.33, s * 0.07]], 0.01, { smooth: 5, seg: 4 }); }); }
export function backpack(k, x, y, z, ry = 0, col) { k.at(x, y, z, ry, () => { const c = col || k.rand.pick(['#a83a3a', '#3a6aa8', '#3a3a44', '#4a8a5a', '#d8a030']); k.soft(C(k, c, 'cloth'), 0.32, 0.44, 0.2, 0, 0, 0, 0.07); k.soft(C(k, '#2a2a30', 'cloth'), 0.24, 0.18, 0.08, 0, 0.05, 0.11, 0.03); }); }
// Brass bellhop trolley loaded with luggage.
export function bellCart(k, x, z, ry = 0) {
  k.at(x, 0, z, ry, () => {
    const g = k.m('brass'); k.box(C(k, '#7a1a20', 'cloth'), 1.1, 0.06, 0.62, 0, 0.2, 0, 0.01); k.box(g, 1.14, 0.05, 0.66, 0, 0.16, 0, 0.01);
    for (const s of [-1, 1]) { k.tube(g, [[s * 0.54, 0.2, -0.3], [s * 0.54, 1.6, -0.3], [s * 0.54, 1.9, 0], [s * 0.54, 1.6, 0.3], [s * 0.54, 0.2, 0.3]], 0.02, { smooth: 10 }); for (const t of [-1, 1]) k.ball(C(k, '#1a1a1a'), 0.08, s * 0.45, 0.08, t * 0.25, [0.5, 1, 1], 8); }
    k.rod(g, [-0.54, 1.9, 0], [0.54, 1.9, 0], 0.02);
    suitcase(k, -0.15, 0.26, 0, 0.05, null, 1, false); suitcase(k, -0.15, 0.52, 0, -0.1, null, 0.9, false); duffel(k, -0.12, 0.76, 0, 0.2); suitcase(k, 0.36, 0.26, 0, PI / 2, null, 0.8);
    if (!k.lo) k.piece('suit', 0.3, 1.9, 0, PI / 2, { cloth: C(k, '#2a2e3a', 'cloth') });
    k.ao(0, 0, 1.1, 0.6, 0.4);
  });
}
export function wasteBin(k, x, z, col = '#5a5e64', h = 0.4, r = 0.15) { k.cyl(C(k, col), r * 0.85, h, x, 0, z, { r2: r, seg: 12 }); k.cyl(C(k, '#1e1e20', 'matte'), r * 0.9, 0.005, x, h, z, { seg: 12 }); }
export function cooler(k, x, z, ry = 0, col = '#2a6ab0') { k.at(x, 0, z, ry, () => { k.box(C(k, col, 'gloss'), 0.6, 0.34, 0.38, 0, 0, 0, 0.03); k.box(C(k, '#f4f4f0', 'gloss'), 0.62, 0.08, 0.4, 0, 0.34, 0, 0.02); }); }
export function waterCooler(k, x, z, ry = 0) { k.at(x, 0, z, ry, () => { k.box(C(k, '#e4e4e0'), 0.32, 1.0, 0.32, 0, 0, 0, 0.02); k.box(C(k, '#555a60'), 0.22, 0.2, 0.02, 0, 0.68, 0.16, 0); k.box(C(k, '#3060c0'), 0.03, 0.04, 0.04, -0.05, 0.8, 0.18, 0); k.box(C(k, '#c03030'), 0.03, 0.04, 0.04, 0.05, 0.8, 0.18, 0); k.lathe(C(k, '#8ac0e8', 'gloss'), [[0.04, 0], [0.14, 0.08], [0.14, 0.4], [0, 0.44]], 0, 1.0, 0, { key: 'wjug', seg: 12 }); k.cyl(C(k, '#f4f4f4'), 0.04, 0.3, 0.2, 0.8, 0, { seg: 8 }); }); }
export function wetFloor(k, x, z, ry = 0) { aFrame(k, x, z, ry, 'CAUTION\nWET\nFLOOR', { bg: '#f0c820', fg: '#1a1a1a', f: SANS, border: '#1a1a1a', m: C(k, '#f0c820', 'gloss') }); }
export function stanchions(k, pts, o = {}) {
  const m = o.m || k.m('brass'), rope = C(k, o.rope || '#8a1020', 'cloth');
  pts.forEach(([x, z], i) => {
    k.cyl(m, 0.16, 0.04, x, 0, z, { r2: 0.1, seg: 12 }); k.cyl(m, 0.025, 0.95, x, 0, z, { seg: 8 }); k.ball(m, 0.045, x, 0.97, z, null, 8);
    if (i) { const [a, b] = pts[i - 1]; k.tube(rope, Array.from({ length: 7 }, (_, j) => { const t = j / 6; return [a + (x - a) * t, 0.9 - 0.8 * t * (1 - t), b + (z - b) * t]; }), 0.02, { seg: 5 }); }
  });
}
// A planter box overflowing with greenery and flowers.
export function planter(k, x, z, w = 1.6, d = 0.6, ry = 0, o = {}) {
  const h = o.h || 0.5;
  k.at(x, o.y || 0, z, ry, () => {
    const m = o.m || k.m('limestone', '#d8d0c0'); k.box(m, w, h, d, 0, 0, 0, 0.02); k.box(o.rim || m, w + 0.06, 0.06, d + 0.06, 0, h - 0.04, 0, 0.015); k.floor(C(k, '#3a2a1e', 'matte'), -w / 2 + 0.05, -d / 2 + 0.05, w / 2 - 0.05, d / 2 - 0.05, h + 0.025);
    if (k.lite) return k.box(C(k, '#4c6a2a', 'matte'), w - 0.1, 0.3, d - 0.1, 0, h, 0, 0);
    const n = Math.max(1, Math.round(w / 0.55));
    for (let i = 0; i < n; i++) k.at((i + 0.5) / n * w - w / 2, h - (o.kind === 'fern' ? 0.3 : 0.1), 0, k.rand() * 6, () => G.plant(k, o.kind || 'bush', { color: o.leaf }), (o.s || 0.6) * k.rand.range(0.85, 1.15));
    const cols = o.colors ?? ['#f4f0e8', '#e8607a'];
    cols.forEach(c => G.blooms(k, Array.from({ length: Math.round(w * 5) }, () => [k.rand.range(-w / 2 + 0.1, w / 2 - 0.1), h + k.rand.range(0.3, 0.5) * (o.s || 0.6) / 0.6, k.rand.range(-d / 2, d / 2)]), c, 0.14));
    if (!k.noAO && !o.y) k.ao(0, 0, w, d, 0.4);
  });
}
// A big potted plant.
export function pot(k, x, z, s = 1, o = {}) {
  const m = o.m || C(k, o.col || '#b86a48', 'matte');
  k.at(x, o.y || 0, z, k.rand() * 6, () => {
    k.lathe(m, [[0, 0], [0.2, 0], [0.3, 0.45], [0.33, 0.46], [0.33, 0.52], [0.28, 0.52], [0.27, 0.47], [0, 0.47]], 0, 0, 0, { key: 'pot', seg: 14 });
    if (k.lite) k.ball(C(k, '#4c6a2a', 'matte'), 0.35, 0, 0.8, 0, null, 6);
    else k.at(0, o.kind === 'bush' || o.kind === 'ball' ? (o.kind === 'ball' ? 0.95 : 0.4) : 0.15, 0, 0, () => G.plant(k, o.kind || 'fern', { color: o.leaf }), o.ps || 1.1);
    if (o.colors) G.blooms(k, Array.from({ length: 8 }, () => [k.rand.range(-0.3, 0.3), k.rand.range(0.75, 1.0), k.rand.range(-0.3, 0.3)]), o.colors, 0.13);
  }, s);
  if (!o.y && !k.noAO) k.ao(x, z, 0.6 * s, 0.6 * s, 0.4);
}
// A cloth-covered trestle or round table.
export function trestle(k, x, z, ry, w = 1.8, d = 0.75, o = {}) {
  F.table(k, w, d, 0.76, x, z, ry, { cloth: o.cloth || C(k, o.col || '#f4f0e8', 'cloth'), drop: o.drop || 0.7, top: o.top });
  if (o.fill) top(k, o.fill, x, 0.765, z, w - 0.2, d - 0.15, { ry, gap: o.gap });
}
export function chairStack(k, x, z, ry, n = 6, col = '#e8e8e4') { for (let i = 0; i < n; i++) k.at(x, i * 0.07, z, ry, () => { k.box(C(k, col), 0.42, 0.03, 0.4, 0, 0.44, 0, 0); k.box(C(k, col), 0.42, 0.16, 0.025, 0, 0.68, -0.22 - i * 0.01, 0); }); for (const s of [-0.2, 0.2]) for (const t of [-0.18, 0.18]) k.at(x, 0, z, ry, () => k.rod(C(k, '#8a8e92', 'metal'), [s, 0, t], [s, 0.45 + n * 0.07, t], 0.012, 4)); }
// Buckets of cut flowers.
export function flowerBuckets(k, x, z, n = 5, cols = ['#ffffff', '#f0b0c0', '#f0d060', '#e86a7a']) {
  for (let i = 0; i < n; i++) {
    const a = i * 2.4, d = i ? 0.3 + (i % 3) * 0.12 : 0, px = x + Math.sin(a) * d, pz = z + Math.cos(a) * d;
    k.cyl(C(k, i % 2 ? '#a8acb0' : '#3a3a3a', i % 2 ? 'metal' : 'satin'), 0.11, 0.32, px, 0, pz, { r2: 0.15, seg: 10 });
    if (k.lite) { k.ball(C(k, cols[i % cols.length], 'matte'), 0.18, px, 0.6, pz, null, 6); continue; }
    k.at(px, 0.3, pz, a, () => G.plant(k, 'bush'), 0.32);
    G.blooms(k, Array.from({ length: 7 }, () => [px + k.rand.range(-0.16, 0.16), k.rand.range(0.55, 0.75), pz + k.rand.range(-0.16, 0.16)]), cols[i % cols.length], 0.11);
  }
}
export function cone(k, x, z) { k.box(C(k, '#e8601a'), 0.36, 0.03, 0.36, x, 0, z, 0); k.cyl(C(k, '#e8601a'), 0.14, 0.68, x, 0.03, z, { r2: 0.03, seg: 10 }); k.cyl(C(k, '#f0f0f0'), 0.105, 0.12, x, 0.3, z, { r2: 0.085, seg: 10, open: true }); }
export function bollard(k, x, z, col = '#3a3a3a') { k.cyl(C(k, col, 'metal'), 0.09, 0.9, x, 0, z, { seg: 10 }); k.ball(C(k, col, 'metal'), 0.09, x, 0.9, z, [1, 0.5, 1], 10); k.cyl(C(k, '#c8a050', 'metal'), 0.095, 0.05, x, 0.75, z, { seg: 10, open: true }); }
export function stepLadder(k, x, z, ry) { k.at(x, 0, z, ry, () => { const m = C(k, '#c8a040', 'metal'); for (const s of [-0.22, 0.22]) { k.rod(m, [s, 0, 0.35], [s * 0.8, 1.7, 0], 0.02, 4); k.rod(m, [s, 0, -0.35], [s * 0.8, 1.7, 0], 0.018, 4); } for (let i = 1; i < 6; i++) k.box(C(k, '#b8bcc0', 'metal'), 0.42 - i * 0.012, 0.025, 0.09, 0, i * 0.28, 0.35 - i * 0.058, 0); k.box(m, 0.4, 0.05, 0.2, 0, 1.7, 0, 0); }); }
// Bunting or festoon between points.
export function bunting(k, a, b, sag = 0.5, cols = ['#ffffff', '#f0c0c8', '#e8d8a0']) {
  if (k.lite) return; const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(3, Math.round(L / 0.4)), ry = Math.atan2(-(b[2] - a[2]), b[0] - a[0]);
  const P = t => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
  k.tube(C(k, '#dddddd'), Array.from({ length: 9 }, (_, i) => P(i / 8)), 0.006, { seg: 3 });
  const g = geo.memo('flag', () => { const q = new geo.G(); q.v(-0.13, 0, 0, 0, 0, 1, 0, 0); q.v(0.13, 0, 0, 0, 0, 1, 1, 0); q.v(0, -0.3, 0, 0, 0, 1, 0.5, 1); q.i.push(0, 2, 1); return q.done(); });
  for (let i = 0; i < n; i++) k.put(C(k, cols[i % cols.length], 'cloth'), g, ...P((i + 0.5) / n), ry);
}
// A draped swag of fabric between two points.
export function swag(k, m, a, b, sag = 0.4, drop = 0.3) {
  if (k.lite) return; const dx = b[0] - a[0], dz = b[2] - a[2], L = Math.hypot(dx, dz) || 1, nx = -dz / L, nz = dx / L;
  const f = (u, v) => { const s = 4 * u * (1 - u), o = Math.sin(v * 9) * 0.025 * s; return [a[0] + dx * u + nx * o, a[1] + (b[1] - a[1]) * u - (sag + drop * (1 - v)) * s - (1 - v) * 0.05, a[2] + dz * u + nz * o]; };
  k.grid(m, 12, 6, f, L, drop); if (!m.mat.side) k.grid(m, 12, 6, (u, v) => f(1 - u, v), L, drop);
}
