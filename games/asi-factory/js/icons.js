// Item glyphs, drawn in a 32x32 box. Each has its own silhouette so colour is never the only cue.
import { ITEMS } from './data.js';

function poly(c, pts) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); }
function fillStroke(c, fill, stroke = '#0b0c16', lw = 2) { c.fillStyle = fill; c.fill(); if (stroke) { c.lineWidth = lw; c.strokeStyle = stroke; c.lineJoin = 'round'; c.stroke(); } }
function grad(c, a, b, x0 = 6, y0 = 4, x1 = 26, y1 = 28) { const g = c.createLinearGradient(x0, y0, x1, y1); g.addColorStop(0, a); g.addColorStop(1, b); return g; }
function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); }
function hex(c, x, y, r, rot = 0) { poly(c, Array.from({ length: 6 }, (_, i) => [x + r * Math.cos(rot + i * Math.PI / 3), y + r * Math.sin(rot + i * Math.PI / 3)])); }
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect ? c.roundRect(x, y, w, h, r) : c.rect(x, y, w, h); }
function line(c, pts, col, lw = 1.5) { c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke(); }
function rock(c, a, b, hi, seed) {
  const P = [[[5, 20], [9, 9], [18, 5], [27, 12], [26, 23], [15, 27]], [[4, 18], [11, 7], [22, 8], [28, 18], [20, 26], [9, 25]], [[7, 24], [6, 13], [15, 5], [25, 10], [27, 21], [18, 27]]][seed];
  poly(c, P); fillStroke(c, grad(c, a, b));
  poly(c, [P[1], P[2], P[3], [16, 16]]); c.fillStyle = hi; c.globalAlpha = 0.55; c.fill(); c.globalAlpha = 1;
  poly(c, [P[3], P[4], P[5], [16, 16]]); c.fillStyle = 'rgba(0,0,10,.3)'; c.fill();
}
function dataCore(c, a, b, n) {
  // tier is told by the number of pips and the frame shape
  if (n === 1) rr(c, 6, 6, 20, 20, 4); else if (n === 2) hex(c, 16, 16, 13, Math.PI / 6); else poly(c, [[16, 2], [29, 16], [16, 30], [3, 16]]);
  fillStroke(c, grad(c, a, b));
  if (n === 1) rr(c, 10, 10, 12, 12, 2); else if (n === 2) hex(c, 16, 16, 8.5, Math.PI / 6); else poly(c, [[16, 8], [24, 16], [16, 24], [8, 16]]);
  c.fillStyle = 'rgba(10,10,30,.72)'; c.fill();
  const pips = n === 1 ? [[16, 16]] : n === 2 ? [[13, 16], [19, 16]] : [[16, 12.5], [12.5, 18], [19.5, 18]];
  for (const [x, y] of pips) { circ(c, x, y, n === 1 ? 3.4 : 2.3); c.fillStyle = '#fff'; c.fill(); }
}

const DRAW = {
  iron: c => rock(c, '#b9c8e6', '#56658a', '#ffffff', 0),
  copper: c => { rock(c, '#ffab70', '#9a4420', '#ffe0c0', 1); circ(c, 13, 19, 2); circ(c, 20, 15, 1.6); c.fillStyle = '#5fe0c0'; c.fill(); },
  carbon: c => { rock(c, '#77708f', '#1d1a28', '#c8c0ff', 2); line(c, [[11, 14], [15, 10]], '#e6e0ff', 1.5); },
  quartz: c => {
    poly(c, [[16, 2], [22, 10], [21, 27], [11, 27], [10, 10]]); fillStroke(c, grad(c, '#ffffff', '#7cc4ee'));
    poly(c, [[16, 3], [16, 26], [11.5, 26], [10.8, 10.5]]); c.fillStyle = 'rgba(255,255,255,.6)'; c.fill();
    poly(c, [[23, 14], [28, 17], [26, 27], [22, 27]]); fillStroke(c, '#9fd8f5', '#0b0c16', 1.5);
  },
  star: c => {
    const p = []; for (let i = 0; i < 8; i++) { const r = i % 2 ? 5 : 14, a = i * Math.PI / 4 - Math.PI / 2; p.push([16 + r * Math.cos(a), 16 + r * Math.sin(a)]); }
    poly(c, p); fillStroke(c, grad(c, '#fffbe0', '#ffb52e')); circ(c, 16, 16, 3.5); c.fillStyle = '#fff'; c.fill();
  },
  plate: c => {
    poly(c, [[4, 12], [16, 6], [28, 12], [28, 20], [16, 26], [4, 20]]); fillStroke(c, '#7d88a6');
    poly(c, [[4, 12], [16, 6], [28, 12], [16, 18]]); fillStroke(c, grad(c, '#ffffff', '#b4c0da'), '#0b0c16', 1.5);
    line(c, [[16, 18], [16, 26]], '#0b0c16', 1.5);
  },
  wire: c => {
    for (let i = 0; i < 3; i++) { c.beginPath(); c.ellipse(11 + i * 5, 16, 6, 10, 0, 0, 7); c.lineWidth = 5.5; c.strokeStyle = '#0b0c16'; c.stroke(); c.lineWidth = 3; c.strokeStyle = i === 1 ? '#ffc890' : '#ff9a4a'; c.stroke(); }
  },
  silicon: c => {
    circ(c, 16, 16, 12.5); fillStroke(c, grad(c, '#c4d0ff', '#4256c8'));
    c.save(); circ(c, 16, 16, 11); c.clip();
    for (let i = 6; i < 28; i += 5) { line(c, [[i, 2], [i, 30]], 'rgba(20,30,110,.55)', 1); line(c, [[2, i], [30, i]], 'rgba(20,30,110,.55)', 1); }
    line(c, [[8, 14], [14, 8]], 'rgba(255,255,255,.8)', 2.5); c.restore();
  },
  frame: c => {
    c.lineJoin = 'miter';
    for (const [col, lw] of [['#0b0c16', 7], ['#e8bd72', 4]]) { c.strokeStyle = col; c.lineWidth = lw; c.strokeRect(7, 7, 18, 18); }
    line(c, [[8, 24], [24, 8]], '#0b0c16', 5.5); line(c, [[8, 24], [24, 8]], '#c8924a', 2.8);
    for (const [x, y] of [[7, 7], [25, 7], [7, 25], [25, 25]]) { circ(c, x, y, 2.2); c.fillStyle = '#fff0c8'; c.fill(); }
  },
  circuit: c => {
    rr(c, 4, 7, 24, 18, 3); fillStroke(c, grad(c, '#7af5a8', '#1f9a58'));
    line(c, [[8, 12], [14, 12], [17, 16], [24, 16]], '#0c4a2c', 1.8); line(c, [[8, 20], [13, 20]], '#0c4a2c', 1.8); line(c, [[19, 21], [24, 21]], '#0c4a2c', 1.8);
    rr(c, 9, 14.5, 6, 4, 1); c.fillStyle = '#10261c'; c.fill();
    for (const [x, y] of [[8, 12], [24, 16], [24, 21], [22, 11]]) { circ(c, x, y, 1.7); c.fillStyle = '#ffe27a'; c.fill(); }
  },
  chip: c => {
    for (let i = 0; i < 4; i++) for (const s of [0, 1]) { const o = 10 + i * 4; line(c, s ? [[o, 3], [o, 29]] : [[3, o], [29, o]], '#0b0c16', 3.6); line(c, s ? [[o, 3.5], [o, 28.5]] : [[3.5, o], [28.5, o]], '#d8e6f0', 1.6); }
    rr(c, 7, 7, 18, 18, 3); fillStroke(c, '#1c2a44');
    rr(c, 11, 11, 10, 10, 2); c.fillStyle = grad(c, '#b0f4ff', '#18a8e8'); c.fill();
  },
  graphene: c => {
    for (const [x, y] of [[11, 11], [21, 11], [16, 19.7], [11, 11]]) { hex(c, x, y + 1, 6, Math.PI / 6); fillStroke(c, 'rgba(60,30,120,.9)', '#0b0c16', 4.5); }
    for (const [x, y] of [[11, 12], [21, 12], [16, 20.7]]) { hex(c, x, y, 5.6, Math.PI / 6); c.fillStyle = grad(c, '#8a5cf0', '#3a2470'); c.fill(); c.lineWidth = 2; c.strokeStyle = '#d8c0ff'; c.stroke(); }
  },
  lattice: c => {
    circ(c, 16, 16, 13); fillStroke(c, grad(c, '#ff9be6', '#a01c86'));
    const P = [[16, 7], [24, 13], [21, 23], [11, 23], [8, 13], [16, 16]];
    for (let i = 0; i < 5; i++) { line(c, [P[i], P[(i + 1) % 5]], '#fff', 1.3); line(c, [P[i], P[5]], 'rgba(255,255,255,.8)', 1.1); }
    for (const [x, y] of P) { circ(c, x, y, 2.3); c.fillStyle = '#fff'; c.fill(); }
  },
  d1: c => dataCore(c, '#ffe08a', '#f08a10', 1),
  d2: c => dataCore(c, '#a0fff0', '#10a898', 2),
  d3: c => dataCore(c, '#ffa0c8', '#d01c68', 3),
  swarm: c => { for (const [x, y] of [[16, 9], [9, 21], [23, 21]]) { poly(c, [[x, y - 7], [x + 6, y + 6], [x, y + 3], [x - 6, y + 6]]); fillStroke(c, grad(c, '#d0ffe0', '#30c878'), '#0b0c16', 1.8); } },
  frigate: c => {
    poly(c, [[16, 2], [20, 12], [28, 22], [27, 27], [19, 24], [16, 29], [13, 24], [5, 27], [4, 22], [12, 12]]); fillStroke(c, grad(c, '#d0e6ff', '#3a78e0'));
    line(c, [[16, 8], [16, 22]], '#fff', 2);
  },
  colossus: c => {
    poly(c, [[16, 1.5], [22, 8], [23, 14], [30, 20], [29, 29], [20, 27], [16, 30], [12, 27], [3, 29], [2, 20], [9, 14], [10, 8]]); fillStroke(c, grad(c, '#fff0b0', '#d08a18'));
    poly(c, [[16, 8], [19.5, 16], [16, 24], [12.5, 16]]); c.fillStyle = '#6a3c08'; c.fill(); circ(c, 16, 16, 2.2); c.fillStyle = '#fff'; c.fill();
  },
};

export function drawItem(c, i, x, y, size) {
  c.save(); c.translate(x - size / 2, y - size / 2); c.scale(size / 32, size / 32); DRAW[ITEMS[i].id](c); c.restore();
}

const sprites = [], urls = [];
export function itemSprite(i) {
  if (!sprites[i]) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 64;
    drawItem(cv.getContext('2d'), i, 32, 32, 60); sprites[i] = cv;
  }
  return sprites[i];
}
export function itemURL(i) { return (urls[i] ||= itemSprite(i).toDataURL()); }
export const ico = (i, cls = '') => `<img class="ico ${cls}" src="${itemURL(i)}" alt="${ITEMS[i].name}" draggable="false">`;
