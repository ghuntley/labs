// Crayon drawings for Fiona's childhood diary, painted with canvas strokes. No lettering inside the pages.
import { backOut, clamp, rng } from '../../../core/math.js';
import * as U from './ui.js';

function crayon(c, pts, color, w = 5, seed = 1) {
  const r = rng(seed); c.strokeStyle = color; c.lineCap = 'round'; c.lineJoin = 'round';
  for (let k = 0; k < 2; k++) {
    c.globalAlpha = k ? 0.45 : 0.9; c.lineWidth = w * (k ? 0.6 : 1); c.beginPath();
    pts.forEach(([x, y], i) => { const jx = x + r.range(-1.6, 1.6), jy = y + r.range(-1.6, 1.6); i ? c.lineTo(jx, jy) : c.moveTo(jx, jy); }); c.stroke();
  }
  c.globalAlpha = 1;
}
const circ = (x, y, r, n = 16, sy = 1) => Array.from({ length: n + 1 }, (_, i) => [x + Math.cos((i / n) * 6.3) * r, y + Math.sin((i / n) * 6.3) * r * sy]);
const rect = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, y]];
function fill(c, pts, color) { c.globalAlpha = 0.35; c.fillStyle = color; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.fill(); c.globalAlpha = 1; }
function shape(c, pts, color, seed) { fill(c, pts, color); crayon(c, pts, color, 4, seed); }

function kid(c, x, y, s, o = {}) {
  const col = o.col || '#d0407a', k = o.seed || 3;
  shape(c, [[x, y - 40 * s], [x + 18 * s, y], [x - 18 * s, y], [x, y - 40 * s]], col, k);
  shape(c, circ(x, y - 50 * s, 11 * s), o.skin || '#e0a070', k + 1);
  if (o.hair) crayon(c, [[x - 12 * s, y - 44 * s], [x - 10 * s, y - 60 * s], [x, y - 64 * s], [x + 10 * s, y - 60 * s], [x + 12 * s, y - (o.long ? 10 : 44) * s]], o.hair, 6 * s, k + 2);
  if (o.crown) shape(c, [[x - 9 * s, y - 60 * s], [x - 10 * s, y - 72 * s], [x - 4 * s, y - 65 * s], [x, y - 74 * s], [x + 4 * s, y - 65 * s], [x + 10 * s, y - 72 * s], [x + 9 * s, y - 60 * s], [x - 9 * s, y - 60 * s]], '#e0a800', k + 3);
  U.disc(c, x - 4 * s, y - 52 * s, 1.8 * s, '#333'); U.disc(c, x + 4 * s, y - 52 * s, 1.8 * s, '#333');
  crayon(c, o.sad ? [[x - 5 * s, y - 43 * s], [x, y - 46 * s], [x + 5 * s, y - 43 * s]] : [[x - 5 * s, y - 46 * s], [x, y - 43 * s], [x + 5 * s, y - 46 * s]], '#a33', 2.5, k + 4);
}
function sun(c, x, y) { shape(c, circ(x, y, 14), '#f0b000', 7); for (let i = 0; i < 8; i++) { const a = i * 0.785; crayon(c, [[x + Math.cos(a) * 19, y + Math.sin(a) * 19], [x + Math.cos(a) * 27, y + Math.sin(a) * 27]], '#f0b000', 4, i); } }
function tower(c, x, y, s = 1) {
  shape(c, rect(x - 18 * s, y - 110 * s, 36 * s, 110 * s), '#7a6a90', 11);
  shape(c, [[x - 26 * s, y - 110 * s], [x, y - 160 * s], [x + 26 * s, y - 110 * s], [x - 26 * s, y - 110 * s]], '#c04060', 12);
  shape(c, rect(x - 7 * s, y - 95 * s, 14 * s, 18 * s), '#403050', 13);
}
function pony(c, x, y, s, col = '#a06a40') {
  shape(c, circ(x, y - 26 * s, 22 * s, 14, 0.55), col, 21);
  for (const d of [-14, -7, 8, 15]) crayon(c, [[x + d * s, y - 18 * s], [x + d * s, y]], col, 5, d + 30);
  crayon(c, [[x + 16 * s, y - 32 * s], [x + 26 * s, y - 50 * s], [x + 38 * s, y - 44 * s]], col, 9 * s, 22);
  crayon(c, [[x - 22 * s, y - 28 * s], [x - 32 * s, y - 12 * s]], '#603818', 5, 23);
}
function castle(c, x, y) {
  shape(c, rect(x - 50, y - 60, 100, 60), '#8a80b0', 31);
  for (const d of [-50, 0, 50]) { shape(c, rect(x + d - 12, y - 90, 24, 90), '#8a80b0', 32 + d); shape(c, [[x + d - 16, y - 90], [x + d, y - 120], [x + d + 16, y - 90], [x + d - 16, y - 90]], '#4060c0', 40 + d); }
  shape(c, rect(x - 10, y - 30, 20, 30), '#604020', 35);
}
function scribbles(c, seed, n = 9, col = '#5a4a8a') {
  const r = rng(seed);
  for (let i = 0; i < n; i++) { const pts = [], len = r.range(90, 160); for (let x = 0; x < len; x += 6) pts.push([20 + x, 30 + i * 22 + Math.sin(x * 0.7 + i) * 3.5]); crayon(c, pts, col, 2.5, seed + i); }
}
const ground = c => crayon(c, [[10, 215], [60, 210], [120, 216], [190, 211]], '#50a040', 6, 5);
const fiona = (c, x, y, s, o) => kid(c, x, y, s, { col: '#e05a90', hair: '#d05020', crown: true, ...o });
const prince = (c, x, y, s, o) => kid(c, x, y, s, { col: '#3060d0', hair: '#f0c020', crown: true, seed: 50, ...o });

// Each page draws in a 200 x 240 box.
export const PAGES = [
  c => { shape(c, circ(150, 45, 18), '#e8d060', 2); fill(c, circ(160, 40, 16), '#f6ecd0'); tower(c, 60, 212, 0.9); crayon(c, [[66, 130], [80, 160], [78, 210]], '#f0c020', 7, 9); for (let i = 0; i < 3; i++) { shape(c, circ(120 + i * 25, 120 - (i % 2) * 14, 11, 12, 1.2), ['#e04060', '#40a0e0', '#60c060'][i], i); crayon(c, [[120 + i * 25, 133 - (i % 2) * 14], [145, 200]], '#888', 2, i); } fiona(c, 150, 212, 0.8, { sad: true }); ground(c); },
  c => { sun(c, 160, 40); shape(c, [[20, 210], [65, 130], [110, 210], [20, 210]], '#e08030', 4); crayon(c, [[65, 130], [65, 210]], '#a05020', 4); pony(c, 140, 212, 1.1); pony(c, 120, 110, 0.6, '#c080c0'); ground(c); },
  c => { tower(c, 55, 212); fiona(c, 55, 140, 0.4); pony(c, 130, 212, 1.2, '#9098b0'); prince(c, 130, 180, 0.8); ground(c); },
  c => { sun(c, 30, 35); castle(c, 110, 150); kid(c, 50, 222, 0.8, { col: '#3050a0', crown: true, hair: '#aaa' }); fiona(c, 100, 222, 0.65); kid(c, 150, 222, 0.8, { col: '#d06080', crown: true, hair: '#e0c060' }); },
  c => { prince(c, 100, 200, 2.2); for (let i = 0; i < 6; i++) U.star(c, 30 + ((i * 67) % 150), 30 + ((i * 91) % 180), 10, '#f0b000', i); },
  c => { for (let i = 0; i < 6; i++) prince(c, 40 + (i % 3) * 60, 105 + Math.floor(i / 3) * 110, 1.1, { seed: i * 7 }); },
  c => { for (let i = 0; i < 12; i++) { const x = 28 + (i % 4) * 48, y = 50 + Math.floor(i / 4) * 72; shape(c, [[x - 16, y + 10], [x - 18, y - 12], [x - 8, y], [x, y - 16], [x + 8, y], [x + 18, y - 12], [x + 16, y + 10], [x - 16, y + 10]], '#e0a800', i); } },
  c => { scribbles(c, 77, 9, '#c03050'); prince(c, 100, 210, 2.4); },
];

// Open diary. s: { page, turn (0..1), show }
export function paintDiary(c, w, h, s, g) {
  const tall = h > w, beside = w > h * 1.5, ph = Math.min(h * (tall ? 0.34 : 0.56), (w * (beside ? 0.58 : 0.86)) / 1.7), pw = ph * 0.84, cx = w * (beside ? 0.66 : 0.5), cy = h * (tall ? 0.5 : 0.47);
  const k = backOut(clamp(s.show ?? 1)); if (k <= 0.01) return;
  c.save(); c.translate(cx, cy); c.scale(k, k); c.rotate(-0.03 + (s.shake || 0) * Math.sin(g.clock * 40) * 0.03);
  c.fillStyle = 'rgba(0,0,0,0.35)'; U.rr(c, -pw - 6, -ph / 2 + 4, pw * 2 + 24, ph + 16, 14); c.fill();
  c.fillStyle = '#7a3a6a'; U.rr(c, -pw - 12, -ph / 2 - 10, pw * 2 + 24, ph + 20, 12); c.fill();
  c.strokeStyle = '#d8b060'; c.lineWidth = 2; U.rr(c, -pw - 7, -ph / 2 - 5, pw * 2 + 14, ph + 10, 9); c.stroke();
  const page = (side, fn) => {
    c.save(); c.translate(side < 0 ? -pw : 0, -ph / 2);
    const gr = c.createLinearGradient(side < 0 ? pw : 0, 0, side < 0 ? 0 : pw, 0); gr.addColorStop(0, '#cdbb94'); gr.addColorStop(0.15, '#f6ecd0'); gr.addColorStop(1, '#efe2c0');
    c.fillStyle = gr; c.fillRect(0, 0, pw, ph); c.scale(pw / 200, ph / 240); fn(c); c.restore();
  };
  const i = s.page || 0, art = PAGES[i % PAGES.length];
  page(-1, i < 4 ? c => { scribbles(c, 10 + i, 8); U.star(c, 160, 215, 12, '#e070a0'); } : PAGES[(i + 1) % 4 + 4]);
  page(1, art);
  if (s.turn > 0 && s.turn < 1) {
    const sx = Math.cos(s.turn * Math.PI); c.save(); c.scale(sx, 1 + Math.sin(s.turn * Math.PI) * 0.05);
    c.fillStyle = sx > 0 ? '#f8f0d8' : '#e6d8b4'; c.fillRect(0, -ph / 2, pw, ph); c.restore();
  }
  c.restore();
}
