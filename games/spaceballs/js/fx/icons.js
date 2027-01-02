// Hand-inked comic accents and small props, painted once into an 8 x 4 atlas.
import * as THREE from '../gfx/three.js';
import { rng } from '../core/util.js';

const INK = '#2a1a14';
const TAU = Math.PI * 2;

function path(c, f) { c.beginPath(); f(c); c.closePath(); }
function ink(c, fill, { w = 7, line = INK, hi } = {}) {
  c.lineJoin = c.lineCap = 'round';
  c.lineWidth = w * 2; c.strokeStyle = line; c.stroke();
  c.fillStyle = fill; c.fill();
  if (hi) { c.save(); c.clip(); hi(c); c.restore(); }
}
const grad = (c, a, b, y0 = 20, y1 = 108) => { const g = c.createLinearGradient(0, y0, 0, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; };
const shine = (x, y, rx, ry, rot = -0.6, a = 0.75) => c => { c.fillStyle = `rgba(255,255,255,${a})`; c.beginPath(); c.ellipse(x, y, rx, ry, rot, 0, TAU); c.fill(); };
const under = (col, dx = -8, dy = -10) => c => { c.lineWidth = 22; c.strokeStyle = col; c.translate(dx, dy); c.stroke(); c.translate(-dx, -dy); };

function starPath(c, n, R, r, rot = -Math.PI / 2, round = 0.25, jit = 0, seed = 1) {
  const R0 = rng(seed), pts = [];
  for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, k = (i % 2 ? r : R) * (1 + (R0() - 0.5) * jit); pts.push([64 + Math.cos(a) * k, 64 + Math.sin(a) * k]); }
  path(c, () => {
    const m = pts.length, mid = (p, q, t) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
    for (let i = 0; i < m; i++) { const p = pts[(i + m - 1) % m], q = pts[i], s = pts[(i + 1) % m], a = mid(q, p, round), b = mid(q, s, round); if (i) c.lineTo(...a); else c.moveTo(...a); c.quadraticCurveTo(q[0], q[1], ...b); }
  });
}
function stroke(c, f, col, w = 12, o = 6) {
  c.lineJoin = c.lineCap = 'round';
  c.beginPath(); f(c); c.lineWidth = w + o * 2; c.strokeStyle = INK; c.stroke(); c.lineWidth = w; c.strokeStyle = col; c.stroke();
}
const drop = c => path(c, () => { c.moveTo(64, 14); c.bezierCurveTo(74, 40, 98, 62, 98, 82); c.arc(64, 82, 34, 0, Math.PI); c.bezierCurveTo(30, 62, 54, 40, 64, 14); });
const heart = c => path(c, () => { c.moveTo(64, 108); c.bezierCurveTo(20, 78, 10, 56, 16, 40); c.bezierCurveTo(24, 16, 54, 18, 64, 40); c.bezierCurveTo(74, 18, 104, 16, 112, 40); c.bezierCurveTo(118, 56, 108, 78, 64, 108); });

// Each painter works in a 128 x 128 cell. White-filled ones take their colour from the sprite.
const PAINT = {
  star: c => { starPath(c, 5, 54, 26, -Math.PI / 2, 0.22); ink(c, grad(c, '#fff27a', '#ffb21e'), { hi: x => { under('#f08a10')(x); shine(50, 50, 9, 5)(x); } }); },
  heart: c => { heart(c); ink(c, grad(c, '#ff7a9a', '#e8204e'), { hi: x => { under('#b8103a')(x); shine(38, 44, 11, 7)(x); shine(50, 36, 3, 3)(x); } }); },
  drop: c => { drop(c); ink(c, grad(c, '#bfeaff', '#3a9cf0'), { line: '#12304e', w: 6, hi: x => { under('#2a78d0', -7, -7)(x); shine(50, 78, 6, 12, 0.4, 0.9)(x); } }); },
  z: c => { stroke(c, () => { c.moveTo(36, 34); c.lineTo(92, 32); c.lineTo(38, 94); c.lineTo(94, 94); }, '#dfe6ff', 15, 7); },
  note: c => { stroke(c, () => { c.moveTo(70, 92); c.lineTo(70, 22); c.quadraticCurveTo(84, 40, 102, 44); }, '#ffffff', 10, 6); path(c, () => c.ellipse(54, 94, 20, 15, -0.35, 0, TAU)); ink(c, '#ffffff', { w: 6 }); },
  notes: c => { stroke(c, () => { c.moveTo(44, 96); c.lineTo(44, 34); c.lineTo(100, 22); c.lineTo(100, 84); }, '#ffffff', 10, 6); stroke(c, () => { c.moveTo(44, 36); c.lineTo(100, 24); }, '#ffffff', 14, 5); for (const [x, y] of [[32, 98], [88, 86]]) { path(c, () => c.ellipse(x, y, 16, 12, -0.35, 0, TAU)); ink(c, '#ffffff', { w: 6 }); } },
  anger: c => { for (let i = 0; i < 4; i++) { c.save(); c.translate(64, 64); c.rotate(i * TAU / 4); stroke(c, () => { c.moveTo(12, -46); c.quadraticCurveTo(12, -12, 46, -12); }, '#ff3b30', 13, 6); c.restore(); } },
  bang: c => { path(c, () => { c.moveTo(50, 16); c.quadraticCurveTo(64, 8, 78, 16); c.lineTo(71, 76); c.quadraticCurveTo(64, 82, 57, 76); }); ink(c, grad(c, '#ffe14a', '#ff8a1e')); path(c, () => c.arc(64, 102, 11, 0, TAU)); ink(c, '#ff9a1e'); },
  query: c => { stroke(c, () => { c.moveTo(42, 42); c.bezierCurveTo(42, 8, 92, 10, 88, 42); c.bezierCurveTo(86, 60, 64, 58, 64, 78); }, '#8fd8ff', 15, 7); path(c, () => c.arc(64, 106, 10, 0, TAU)); ink(c, '#8fd8ff', { w: 6 }); },
  bonk: c => { starPath(c, 11, 58, 34, 0, 0.08, 0.35, 4); ink(c, grad(c, '#ffcf3a', '#ff6a1e'), { w: 5 }); starPath(c, 9, 36, 22, 0.3, 0.1, 0.3, 9); c.fillStyle = '#fff6c8'; c.fill(); },
  bonk2: c => { starPath(c, 8, 58, 28, 0.2, 0.05, 0.4, 12); ink(c, grad(c, '#ffffff', '#ffe680'), { w: 5 }); starPath(c, 7, 30, 18, 0, 0.1, 0.3, 3); c.fillStyle = '#fff'; c.fill(); },
  sparkle: c => { path(c, () => { c.moveTo(64, 8); c.quadraticCurveTo(70, 58, 120, 64); c.quadraticCurveTo(70, 70, 64, 120); c.quadraticCurveTo(58, 70, 8, 64); c.quadraticCurveTo(58, 58, 64, 8); }); ink(c, '#ffffff', { w: 4, line: 'rgba(60,40,10,.55)' }); },
  bolt: c => { path(c, () => { c.moveTo(74, 10); c.lineTo(34, 70); c.lineTo(60, 70); c.lineTo(50, 118); c.lineTo(96, 52); c.lineTo(68, 52); c.lineTo(88, 10); }); ink(c, grad(c, '#fff27a', '#ffb21e'), { w: 6 }); },
  stink: c => { stroke(c, () => { c.moveTo(64, 114); c.bezierCurveTo(30, 96, 98, 80, 64, 62); c.bezierCurveTo(34, 46, 90, 32, 66, 14); }, '#a8d040', 11, 5); },
  bulb: c => { path(c, () => { c.arc(64, 52, 32, Math.PI * 0.72, Math.PI * 2.28); c.lineTo(76, 96); c.lineTo(52, 96); }); ink(c, grad(c, '#fffbd0', '#ffd23a'), { w: 6, hi: shine(52, 40, 9, 6) }); path(c, () => c.rect(52, 98, 24, 14)); ink(c, '#9aa0a8', { w: 5 }); },
  swirl: c => { stroke(c, () => { for (let t = 0; t < 15; t += 0.2) { const r = 3 + t * 3.1; c.lineTo(64 + Math.cos(t) * r, 64 + Math.sin(t) * r); } }, '#ffffff', 8, 5); },
  // props without heavy ink
  bill: c => { c.fillStyle = '#5f9a58'; c.fillRect(8, 36, 112, 56); c.strokeStyle = '#d8ecc8'; c.lineWidth = 4; c.strokeRect(14, 42, 100, 44); c.fillStyle = '#d8ecc8'; c.beginPath(); c.ellipse(64, 64, 17, 18, 0, 0, TAU); c.fill(); c.fillStyle = '#3f7a40'; c.font = 'bold 28px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('$', 64, 66); for (const x of [28, 100]) { c.fillStyle = '#d8ecc8'; c.beginPath(); c.arc(x, 64, 6, 0, TAU); c.fill(); } },
  coin: c => { path(c, () => c.arc(64, 64, 50, 0, TAU)); ink(c, grad(c, '#fff09a', '#d89a18'), { w: 4, line: '#7a4a08' }); c.strokeStyle = '#b87a10'; c.lineWidth = 5; c.beginPath(); c.arc(64, 64, 36, 0, TAU); c.stroke(); starPath(c, 5, 24, 11); c.fillStyle = '#c8860e'; c.fill(); },
  paper: c => { c.fillStyle = '#f6f3ea'; c.fillRect(26, 10, 76, 108); c.strokeStyle = '#b8b4a8'; c.lineWidth = 2; c.strokeRect(26, 10, 76, 108); c.fillStyle = '#8a8c94'; const R = rng(3); for (let y = 24; y < 106; y += 10) c.fillRect(36, y, 30 + R() * 26, 4); },
  feather: c => { path(c, () => { c.moveTo(64, 8); c.bezierCurveTo(100, 30, 92, 84, 64, 104); c.bezierCurveTo(40, 84, 34, 34, 64, 8); }); c.fillStyle = grad(c, '#ffffff', '#d8dce4'); c.fill(); c.strokeStyle = 'rgba(120,120,130,.6)'; c.lineWidth = 2; c.stroke(); c.beginPath(); c.moveTo(64, 20); c.quadraticCurveTo(60, 70, 66, 122); c.lineWidth = 3; c.strokeStyle = '#b0a898'; c.stroke(); c.lineWidth = 1.5; for (let y = 34; y < 96; y += 12) { c.beginPath(); c.moveTo(63, y + 10); c.lineTo(46, y); c.moveTo(63, y + 10); c.lineTo(82, y); c.stroke(); } },
  petal: c => { path(c, () => { c.moveTo(64, 116); c.bezierCurveTo(14, 90, 20, 24, 54, 14); c.lineTo(64, 26); c.lineTo(74, 14); c.bezierCurveTo(108, 24, 114, 90, 64, 116); }); c.fillStyle = grad(c, '#ffffff', '#e0c8d0'); c.fill(); },
  shard: c => { path(c, () => { c.moveTo(60, 8); c.lineTo(104, 92); c.lineTo(40, 118); c.lineTo(28, 60); }); c.fillStyle = 'rgba(220,240,255,.55)'; c.fill(); c.strokeStyle = '#fff'; c.lineWidth = 5; c.stroke(); c.fillStyle = 'rgba(255,255,255,.7)'; c.beginPath(); c.moveTo(60, 16); c.lineTo(70, 70); c.lineTo(44, 64); c.fill(); },
  confetti: c => { c.fillStyle = '#fff'; c.fillRect(14, 34, 100, 60); c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(14, 64, 100, 30); },
  streamer: c => { c.strokeStyle = '#fff'; c.lineWidth = 14; c.lineCap = 'round'; c.beginPath(); c.moveTo(20, 110); c.bezierCurveTo(120, 100, 10, 40, 108, 18); c.stroke(); },
  flake: c => { c.strokeStyle = '#fff'; c.lineWidth = 8; c.lineCap = 'round'; c.translate(64, 64); for (let i = 0; i < 6; i++) { c.rotate(TAU / 6); c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -52); c.moveTo(0, -30); c.lineTo(12, -42); c.moveTo(0, -30); c.lineTo(-12, -42); c.stroke(); } },
  crumb: c => { const R = rng(8); path(c, () => { for (let i = 0; i < 7; i++) { const a = i / 7 * TAU, r = 30 + R() * 24; c.lineTo(64 + Math.cos(a) * r, 64 + Math.sin(a) * r); } }); c.fillStyle = grad(c, '#ffffff', '#a89880'); c.fill(); },
  // more accents
  lines: c => { for (const [a, l] of [[-0.6, 40], [0, 50], [0.6, 40]]) { c.save(); c.translate(64, 110); c.rotate(a); stroke(c, () => { c.moveTo(0, -50); c.lineTo(0, -50 - l); }, '#ffffff', 9, 5); c.restore(); } },
  broken: c => { heart(c); ink(c, grad(c, '#ff7a9a', '#c81a44')); c.globalCompositeOperation = 'destination-out'; c.lineWidth = 9; c.beginPath(); c.moveTo(64, 34); c.lineTo(54, 56); c.lineTo(72, 68); c.lineTo(58, 86); c.lineTo(64, 116); c.stroke(); c.globalCompositeOperation = 'source-over'; },
  dollar: c => { c.font = 'bold 104px Georgia, serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineWidth = 14; c.strokeStyle = INK; c.strokeText('$', 64, 68); c.fillStyle = grad(c, '#b8f08a', '#3aa04a'); c.fillText('$', 64, 68); },
  skull: c => { path(c, () => { c.arc(64, 56, 40, Math.PI * 0.8, Math.PI * 2.2); c.lineTo(84, 108); c.lineTo(44, 108); }); ink(c, '#f4f0e6', { w: 6 }); c.fillStyle = INK; for (const x of [48, 80]) { c.beginPath(); c.ellipse(x, 60, 10, 12, 0, 0, TAU); c.fill(); } for (const x of [56, 70]) c.fillRect(x, 94, 4, 14); },
  cloud: c => { path(c, () => { for (const [x, y, r] of [[40, 70, 24], [64, 54, 30], [90, 70, 24], [64, 80, 24]]) { c.moveTo(x + r, y); c.arc(x, y, r, 0, TAU); } }); c.lineWidth = 12; c.strokeStyle = INK; c.stroke(); c.fillStyle = '#f4f4f8'; c.fill(); },
  tick: c => { stroke(c, () => { c.moveTo(28, 66); c.lineTo(54, 92); c.lineTo(102, 36); }, '#6ae06a', 16, 7); },
};
export const I = Object.fromEntries(Object.keys(PAINT).map((k, i) => [k, i]));

let tex = null;
export function iconAtlas(size = 128) {
  if (tex) return tex;
  const cv = document.createElement('canvas'); cv.width = size * 8; cv.height = size * 4;
  const c = cv.getContext('2d');
  Object.values(PAINT).forEach((f, i) => {
    c.save(); c.translate((i % 8) * size, Math.floor(i / 8) * size); c.beginPath(); c.rect(2, 2, size - 4, size - 4); c.clip();
    c.scale(size / 128, size / 128); c.translate(64, 64); c.scale(0.86, 0.86); c.translate(-64, -64); f(c); c.restore();
  });
  tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 2;
  return tex;
}
