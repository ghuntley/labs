// Painted surfaces drawn once on a canvas: rugs, hangings, stained glass, windows and screens.
import * as THREE from 'three';
import { rng, TAU, hash } from '../util.js';

const cache = new Map();
const PI = Math.PI;

function grain(g, w, h, amt = 0.08, r = rng(3)) {
  const d = g.getImageData(0, 0, w, h), p = d.data;
  for (let i = 0; i < p.length; i += 4) { const n = (r() - 0.5) * 255 * amt; p[i] += n; p[i + 1] += n; p[i + 2] += n; }
  g.putImageData(d, 0, 0);
}
function weave(g, w, h, a = 0.1) {
  g.fillStyle = `rgba(0,0,0,${a})`; for (let y = 0; y < h; y += 3) g.fillRect(0, y, w, 1);
  g.fillStyle = `rgba(255,255,255,${a * 0.5})`; for (let x = 0; x < w; x += 4) g.fillRect(x, 0, 1, 1);
}
const rect = (g, c, x, y, w, h) => { g.fillStyle = c; g.fillRect(x, y, w, h); };
const poly = (g, c, pts) => { g.fillStyle = c; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
const disc = (g, c, x, y, r) => { g.fillStyle = c; g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill(); };
const diamond = (g, c, x, y, a, b = a) => poly(g, c, [[x, y - b], [x + a, y], [x, y + b], [x - a, y]]);
function star(g, c, x, y, r, n = 8, k = 0.5, rot = 0) { const p = []; for (let i = 0; i < n * 2; i++) { const a = rot + i / (n * 2) * TAU, q = i % 2 ? r * k : r; p.push([x + Math.cos(a) * q, y + Math.sin(a) * q]); } poly(g, c, p); }
function rosette(g, c1, c2, x, y, r, n = 8) {
  g.fillStyle = c1; for (let i = 0; i < n; i++) { g.beginPath(); g.ellipse(x + Math.cos(i / n * TAU) * r * 0.55, y + Math.sin(i / n * TAU) * r * 0.55, r * 0.45, r * 0.2, i / n * TAU, 0, TAU); g.fill(); }
  disc(g, c2, x, y, r * 0.3);
}
function wear(g, w, h, r, a = 0.12) {
  for (let i = 0; i < 14; i++) { const x = r() * w, y = r() * h, R = r.r(w * 0.1, w * 0.4), gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, i % 2 ? `rgba(255,240,220,${a})` : `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - R, y - R, R * 2, R * 2); }
}

/** Age a woven piece: pull every colour toward its mean, drop saturation and add the banding of hand-dyed wool. */
function age(g, w, h, r, keep = 0.6, sat = 0.7, dim = 0.85) {
  const d = g.getImageData(0, 0, w, h), p = d.data, m = [0, 0, 0], n = w * h;
  for (let i = 0; i < p.length; i += 4) { m[0] += p[i]; m[1] += p[i + 1]; m[2] += p[i + 2]; }
  for (let i = 0; i < 3; i++) m[i] /= n;
  const ph = r() * 9, along = h > w * 2;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, u = along ? y : x, band = 1 + 0.05 * Math.sin(u * 0.045 + ph) + 0.03 * Math.sin(u * 0.21 + ph * 2);
    const c = [0, 1, 2].map(k => m[k] + (p[i + k] - m[k]) * keep), l = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
    const fuzz = 1 + (r() - 0.5) * 0.16;
    for (let k = 0; k < 3; k++) p[i + k] = (l + (c[k] - l) * sat) * dim * band * fuzz;
  }
  g.putImageData(d, 0, 0);
}
function carpet(g, w, h, r, [field, border, gold, dark, pale]) {
  rect(g, dark, 0, 0, w, h);
  const B = Math.min(w, h) * 0.13;
  rect(g, gold, 6, 6, w - 12, h - 12); rect(g, border, 10, 10, w - 20, h - 20); rect(g, gold, B - 4, B - 4, w - 2 * B + 8, h - 2 * B + 8); rect(g, dark, B, B, w - 2 * B, h - 2 * B); rect(g, field, B + 5, B + 5, w - 2 * B - 10, h - 2 * B - 10);
  const mid = (B + 8) / 2, s = (B - 14) * 0.36;
  const run = (len, fn) => { const n = Math.round(len / (s * 3.2)); for (let i = 0; i <= n; i++) fn(mid + (len - 2 * mid) * i / n, i); };
  const motif = (x, y, i) => (i % 2 ? (diamond(g, gold, x, y, s), diamond(g, field, x, y, s * 0.5)) : rosette(g, pale, gold, x, y, s));
  run(w, (x, i) => { motif(x, mid, i); motif(x, h - mid, i); }); run(h, (y, i) => { motif(mid, y, i); motif(w - mid, y, i); });
  g.save(); g.beginPath(); g.rect(B + 5, B + 5, w - 2 * B - 10, h - 2 * B - 10); g.clip();
  const st = Math.min(w, h) * 0.075;
  for (let y = B, j = 0; y < h - B + st; y += st, j++) for (let x = B + (j % 2) * st / 2; x < w - B + st; x += st) { diamond(g, dark, x, y, st * 0.22); diamond(g, gold, x, y, st * 0.1); }
  for (const [x, y] of [[B, B], [w - B, B], [B, h - B], [w - B, h - B]]) { star(g, gold, x, y, B * 1.9, 12, 0.8); star(g, border, x, y, B * 1.75, 12, 0.8); rosette(g, pale, gold, x, y, B * 1.1, 12); }
  const cx = w / 2, cy = h / 2, R = (Math.min(w, h) - 2 * B) * 0.42, k = w > h ? 1.35 : 1;
  g.translate(cx, cy); g.scale(k, 1);
  star(g, gold, 0, 0, R * 1.08, 16, 0.82); star(g, border, 0, 0, R, 16, 0.82); star(g, pale, 0, 0, R * 0.72, 8, 0.6); star(g, field, 0, 0, R * 0.62, 8, 0.6); rosette(g, gold, dark, 0, 0, R * 0.4, 10);
  g.restore();
  age(g, w, h, r, 0.55, 0.7, 0.9); wear(g, w, h, r, 0.12); weave(g, w, h);
}

function hills(g, w, h, r, y, amp, col, f = 3) {
  const ph = r() * 9; g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 6) g.lineTo(x, y + Math.sin(x / w * f + ph) * amp + Math.sin(x / w * f * 2.7 + ph * 2) * amp * 0.4);
  g.lineTo(w, h); g.fill();
}
function frameBand(g, w, h, b, c1, c2, c3) {
  g.strokeStyle = c1; g.lineWidth = b; g.strokeRect(b / 2, b / 2, w - b, h - b);
  g.strokeStyle = c2; g.lineWidth = 3; g.strokeRect(b, b, w - 2 * b, h - 2 * b); g.strokeRect(4, 4, w - 8, h - 8);
  for (let x = b / 2; x < w; x += b * 1.2) { rosette(g, c3, c2, x, b / 2, b * 0.32, 6); rosette(g, c3, c2, x, h - b / 2, b * 0.32, 6); }
  for (let y = b * 1.7; y < h - b; y += b * 1.2) { rosette(g, c3, c2, b / 2, y, b * 0.32, 6); rosette(g, c3, c2, w - b / 2, y, b * 0.32, 6); }
}
function tree(g, r, x, y, s, c1, c2) {
  rect(g, '#4a3828', x - s * 0.06, y - s, s * 0.12, s);
  for (let i = 0; i < 40; i++) { const a = r() * TAU, d = Math.sqrt(r()) * s * 0.5; disc(g, i % 3 ? c1 : c2, x + Math.cos(a) * d, y - s * 1.1 + Math.sin(a) * d * 0.9, s * r.r(0.1, 0.2)); }
}

const P = {
  rug: [512, 360, (g, w, h, r) => carpet(g, w, h, r, ['#6e2a24', '#26324a', '#b8965a', '#2a1a1c', '#c8b898'])],
  rug2: [512, 360, (g, w, h, r) => carpet(g, w, h, r, ['#2c4a4c', '#5a3a2a', '#b09a6a', '#1c2428', '#c0b8a0'])],
  rug3: [512, 360, (g, w, h, r) => carpet(g, w, h, r, ['#3e3050', '#6a4a2a', '#b8965a', '#1e1824', '#b8a8a0'])],
  rug4: [512, 512, (g, w, h, r) => { // a plain modern rug
    const c = w / 2, ring = (R, lw, col) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(c, c, R, 0, TAU); g.stroke(); };
    rect(g, '#7c7468', 0, 0, w, h);
    for (let R = 6; R < 256; R += 5) ring(R, 2.5, r() < 0.5 ? 'rgba(255,245,230,0.07)' : 'rgba(30,24,20,0.09)');
    ring(246, 14, '#5e564c'); ring(232, 3, '#a89a84'); ring(150, 5, '#6c645a'); ring(142, 2, '#9a8e7c');
    for (let i = 0; i < 2600; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 256; rect(g, r() < 0.5 ? 'rgba(255,245,230,0.08)' : 'rgba(20,16,12,0.1)', c + Math.cos(a) * d, c + Math.sin(a) * d, 3, 2); }
    wear(g, w, h, r, 0.1); grain(g, w, h, 0.08, r);
  }],
  runner: [192, 768, (g, w, h, r) => {
    rect(g, '#7a1420', 0, 0, w, h);
    for (const x of [10, w - 22]) { rect(g, '#b8924a', x, 0, 12, h); rect(g, '#4a0c14', x + 4, 0, 4, h); }
    for (const x of [28, w - 31]) rect(g, '#b8924a', x, 0, 3, h);
    for (let y = 48; y < h; y += 96) { diamond(g, '#8e1c28', w / 2, y, 52, 44); diamond(g, '#6a101a', w / 2, y, 40, 34); star(g, '#a8844a', w / 2, y, 20, 8, 0.55); disc(g, '#6a101a', w / 2, y, 6); diamond(g, '#a8844a', w / 2, y + 48, 6); }
    age(g, w, h, r, 0.6, 0.8, 0.85); wear(g, w, h, r, 0.1); weave(g, w, h);
  }],
  tapestry: [512, 384, (g, w, h, r) => { // a pastoral hanging
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#5a6a78'); gr.addColorStop(0.6, '#b0a080'); rect(g, gr, 0, 0, w, h);
    hills(g, w, h, r, h * 0.45, 18, '#6a7480', 5); hills(g, w, h, r, h * 0.55, 14, '#5c6a50', 4);
    rect(g, '#6a7a88', 0, h * 0.62, w, h * 0.1);
    for (let i = 0; i < 30; i++) rect(g, 'rgba(220,210,180,0.4)', r() * w, h * 0.62 + r() * h * 0.1, r.r(10, 40), 2);
    hills(g, w, h, r, h * 0.74, 10, '#3e4c30', 3);
    for (let i = 0; i < 6; i++) tree(g, r, 60 + i * 80 + r.r(-20, 20), h * 0.8 + r() * 30, r.r(90, 150), '#34442a', '#5a6a3a');
    for (let i = 0; i < 160; i++) disc(g, r.pick(['#b08a5a', '#c8b898', '#8a4a40']), r() * w, h * 0.78 + r() * h * 0.2, 2.5);
    g.strokeStyle = 'rgba(230,220,190,0.6)'; g.lineWidth = 5; g.beginPath(); g.arc(w * 0.5, h * 1.3, h * 1.1, PI * 1.2, PI * 1.8); g.stroke();
    frameBand(g, w, h, 30, '#5a2a24', '#b8965a', '#c8b898'); age(g, w, h, r, 0.7, 0.75, 0.85); wear(g, w, h, r); weave(g, w, h, 0.14); grain(g, w, h, 0.08, r);
  }],
  battle: [640, 400, (g, w, h, r) => { // a battle among the stars, woven in gold
    rect(g, '#141a30', 0, 0, w, h);
    for (let i = 0; i < 12; i++) { const x = r() * w, y = r() * h, R = r.r(60, 160), gr = g.createRadialGradient(x, y, 0, x, y, R); gr.addColorStop(0, i % 2 ? 'rgba(120,40,60,0.5)' : 'rgba(40,70,130,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); rect(g, gr, 0, 0, w, h); }
    for (let i = 0; i < 220; i++) { const x = r() * w, y = r() * h; if (i % 12) disc(g, '#d8c8a0', x, y, r.r(0.6, 1.6)); else star(g, '#e0c070', x, y, r.r(4, 8), 4, 0.3); }
    disc(g, '#a8783a', w * 0.72, h * 0.36, 62); g.save(); g.beginPath(); g.arc(w * 0.72, h * 0.36, 62, 0, TAU); g.clip();
    for (let i = 0; i < 9; i++) rect(g, i % 2 ? '#7a4a2a' : '#c8a060', 0, h * 0.36 - 62 + i * 14, w, r.r(3, 9)); disc(g, 'rgba(10,10,30,0.6)', w * 0.72 + 34, h * 0.36 + 20, 66); g.restore();
    g.strokeStyle = '#d8c090'; g.lineWidth = 4; g.beginPath(); g.ellipse(w * 0.72, h * 0.36, 105, 20, -0.3, 0, TAU); g.stroke();
    const ship = (x, y, s, d, c) => { poly(g, c, [[x + d * 40 * s, y], [x - d * 20 * s, y - 12 * s], [x - d * 30 * s, y - 20 * s], [x - d * 24 * s, y], [x - d * 30 * s, y + 20 * s], [x - d * 20 * s, y + 12 * s]]); poly(g, '#e8d8a8', [[x + d * 20 * s, y], [x - d * 14 * s, y - 4 * s], [x - d * 14 * s, y + 4 * s]]); };
    for (let i = 0; i < 7; i++) {
      const y = 70 + i * 42 + r.r(-8, 8), x = 90 + (i % 3) * 50 + r() * 20, tx = w - 120 - r() * 160, ty = y + r.r(-30, 30);
      g.strokeStyle = i % 2 ? '#e05a40' : '#f0c060'; g.lineWidth = 2.5; g.setLineDash([14, 6]); g.beginPath(); g.moveTo(x + 30, y); g.lineTo(tx, ty); g.stroke(); g.setLineDash([]);
      ship(x, y, 1.1, 1, '#c8a050'); if (i % 2) { star(g, '#e07030', tx, ty, 22, 10, 0.4); star(g, '#f8e0a0', tx, ty, 11, 8, 0.5); } else ship(tx + 20, ty, 0.9, -1, '#8a90a8');
    }
    frameBand(g, w, h, 32, '#5a1a20', '#c8a050', '#d8c8a0'); age(g, w, h, r, 0.65, 0.75, 0.9); wear(g, w, h, r, 0.1); weave(g, w, h, 0.14); grain(g, w, h, 0.08, r);
  }],
  banner: [128, 384, (g, w, h, r) => {
    rect(g, '#d8d8d8', 0, 0, w, h);
    for (let x = 0; x < w; x++) rect(g, `rgba(0,0,0,${0.12 + 0.12 * Math.sin(x / 9)})`, x, 0, 1, h);
    g.strokeStyle = '#c8a050'; g.lineWidth = 5; g.strokeRect(12, -10, w - 24, h - 10);
    star(g, '#d0a850', w / 2, 130, 40, 6, 0.6, PI / 6); star(g, '#3a3a3a', w / 2, 130, 26, 6, 0.6, PI / 6); disc(g, '#d0a850', w / 2, 130, 10);
    for (let i = 0; i < 3; i++) diamond(g, '#c8a050', w / 2, 210 + i * 34, 10 - i * 2, 13 - i * 2);
    weave(g, w, h); grain(g, w, h, 0.06, r);
  }],
  glass: [256, 640, (g, w, h, r) => { // leaded stained glass
    const pal = ['#8a2030', '#26387a', '#b08030', '#2a6448', '#4e2e6e', '#a04a24'];
    rect(g, '#0c0a0a', 0, 0, w, h);
    const cell = (pts, c) => { poly(g, c, pts); g.strokeStyle = '#0c0a0a'; g.lineWidth = 4; g.stroke(); };
    const s = 32;
    for (let j = -1; j < h / s + 1; j++) for (let i = -1; i < w / s + 1; i++) {
      const x = i * s + (j % 2) * s / 2, y = j * s / 1.0, edge = i < 1 || i > w / s - 1;
      const c = edge ? pal[2] : pal[(Math.floor(j / 5) % 2 ? 1 : 4)];
      cell([[x, y - s * 0.5 - 0], [x + s / 2, y], [x, y + s / 2], [x - s / 2, y]].map(([a, b]) => [a, b]), c);
      cell([[x + s / 2, y], [x + s, y + s / 2], [x + s / 2, y + s], [x, y + s / 2]], edge ? pal[5] : (j % 3 ? '#30447e' : '#3a3a6a'));
    }
    for (const [cy, R, c] of [[150, 84, 0], [330, 96, 3], [510, 84, 0]]) {
      for (let i = 0; i < 12; i++) { const a = i / 12 * TAU, b = a + TAU / 12; cell([[w / 2, cy], [w / 2 + Math.cos(a) * R, cy + Math.sin(a) * R], [w / 2 + Math.cos(b) * R, cy + Math.sin(b) * R]], i % 2 ? pal[c] : pal[2]); }
      for (let i = 0; i < 8; i++) { const a = i / 8 * TAU, b = a + TAU / 8, q = R * 0.55; cell([[w / 2, cy], [w / 2 + Math.cos(a) * q, cy + Math.sin(a) * q], [w / 2 + Math.cos(b) * q, cy + Math.sin(b) * q]], i % 2 ? '#c0a060' : pal[1]); }
      disc(g, '#0c0a0a', w / 2, cy, 18); disc(g, '#d0b880', w / 2, cy, 14);
    }
    for (let i = 0; i < 300; i++) disc(g, r() < 0.5 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.12)', r() * w, r() * h, r.r(3, 12));
    for (let y = 60; y < h; y += 90) rect(g, '#0c0a0a', 0, y, w, 5);
    g.strokeStyle = '#0c0a0a'; g.lineWidth = 12; g.strokeRect(0, 0, w, h);
  }],
  window: [128, 192, (g, w, h, r) => { // a lit window seen from outside
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffe0b0'); gr.addColorStop(1, '#c87838'); rect(g, gr, 0, 0, w, h);
    rect(g, 'rgba(90,40,20,0.35)', 0, h * 0.7, w, h * 0.3); rect(g, 'rgba(60,30,20,0.4)', r() * w * 0.6, h * 0.45, 30, h * 0.3);
    for (const s of [0, 1]) { g.fillStyle = 'rgba(120,50,30,0.55)'; g.beginPath(); g.moveTo(s * w, 0); g.lineTo(s * w + (s ? -34 : 34), 0); g.quadraticCurveTo(s * w + (s ? -8 : 8), h * 0.5, s * w + (s ? -20 : 20), h); g.lineTo(s * w, h); g.fill(); }
    rect(g, '#1a1410', w / 2 - 3, 0, 6, h); rect(g, '#1a1410', 0, h * 0.36, w, 5); rect(g, '#1a1410', 0, h * 0.68, w, 5);
    g.strokeStyle = '#1a1410'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
  }],
  pane: [128, 192, (g, w, h) => { // daylight through a window
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#ffffff'); gr.addColorStop(1, '#b8c0c8'); rect(g, gr, 0, 0, w, h);
    rect(g, '#201c18', w / 2 - 3, 0, 6, h); for (const y of [0.33, 0.66]) rect(g, '#201c18', 0, h * y, w, 5);
    g.strokeStyle = '#201c18'; g.lineWidth = 10; g.strokeRect(0, 0, w, h);
  }],
  facade: [256, 256, (g, w, h, r) => {
    rect(g, '#000', 0, 0, w, h);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) if (r() < 0.4) { const v = r.r(0.4, 1); rect(g, `rgb(${255 * v},${(170 + r() * 60) * v},${(90 + r() * 80) * v})`, i * 32 + 8, j * 32 + 8, 16, 18); }
  }],
  screen: [512, 288, (g, w, h, r) => { // a tactical display
    rect(g, '#06101c', 0, 0, w, h); g.strokeStyle = 'rgba(80,160,255,0.18)'; g.lineWidth = 1;
    for (let x = 0; x < w; x += 32) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); } for (let y = 0; y < h; y += 32) { g.beginPath(); g.moveTo(0, y); g.lineTo(w, y); g.stroke(); }
    for (let i = 0; i < 5; i++) { g.strokeStyle = `rgba(100,190,255,${0.7 - i * 0.1})`; g.lineWidth = 2; g.beginPath(); g.arc(150, 144, 24 + i * 22, 0, TAU * r.r(0.5, 1)); g.stroke(); }
    for (let i = 0; i < 14; i++) disc(g, i % 3 ? '#ffb050' : '#60e0ff', 150 + r.r(-100, 100), 144 + r.r(-100, 100), 4);
    for (let i = 0; i < 12; i++) rect(g, i % 4 ? 'rgba(120,200,255,0.8)' : '#ffb050', 300, 30 + i * 14, r.r(40, 180), 5);
    g.strokeStyle = '#60e0a0'; g.lineWidth = 2; g.beginPath(); for (let x = 0; x < 180; x += 10) g.lineTo(300 + x, 250 - r() * 40); g.stroke();
    g.strokeStyle = '#60a0ff'; g.lineWidth = 3; g.strokeRect(2, 2, w - 4, h - 4);
  }],
  ad: [256, 384, (g, w, h, r) => {
    const gr = g.createLinearGradient(0, 0, w, h); gr.addColorStop(0, '#ff2a80'); gr.addColorStop(1, '#3a20c0'); rect(g, gr, 0, 0, w, h);
    disc(g, '#ffd040', w / 2, 140, 80); disc(g, '#ff6020', w / 2 + 20, 150, 60); star(g, '#fff', w / 2, 140, 40, 6, 0.5);
    for (let i = 0; i < 4; i++) rect(g, '#fff', 30, 260 + i * 26, r.r(80, 196), 12);
  }],
  protest: [768, 128, (g, w, h, r) => {
    rect(g, '#d8d0bc', 0, 0, w, h); wear(g, w, h, r, 0.15);
    g.fillStyle = '#a01414'; g.font = 'bold 84px Impact, "Arial Narrow", sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText('GO HOME ALIEN', w / 2, h / 2 + 4, w - 50);
    weave(g, w, h, 0.06); grain(g, w, h, 0.08, r);
  }],
  painting: [256, 192, (g, w, h, r) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a4a6a'); gr.addColorStop(0.55, '#d0a070'); gr.addColorStop(0.56, '#3a5060'); gr.addColorStop(1, '#1a2430'); rect(g, gr, 0, 0, w, h);
    disc(g, '#f0d8a0', w * 0.6, h * 0.45, 14);
    g.save(); g.beginPath(); g.rect(0, 0, w, h * 0.56); g.clip(); hills(g, w, h, r, h * 0.42, 22, '#4a4050', 4); hills(g, w, h, r, h * 0.52, 10, '#2a2a34', 7); g.restore();
    for (let i = 0; i < 40; i++) rect(g, 'rgba(240,200,150,0.35)', w * 0.6 + r.r(-30, 20), h * 0.58 + r() * h * 0.35, r.r(6, 24), 2);
    grain(g, w, h, 0.08, r);
  }],
  abstract: [256, 256, (g, w, h, r) => {
    rect(g, '#d8d0c0', 0, 0, w, h);
    for (let i = 0; i < 9; i++) { g.globalAlpha = 0.75; disc(g, r.pick(['#c0603a', '#2a5a6a', '#d0a040', '#3a3a4a']), r() * w, r() * h, r.r(20, 80)); }
    g.globalAlpha = 1; g.strokeStyle = '#222'; g.lineWidth = 2; for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(w / 2, h / 2, 30 + i * 22, r() * 3, r() * 3 + 3); g.stroke(); }
    grain(g, w, h, 0.06, r);
  }],
  inlay: [512, 512, (g, w, h, r) => { // a compass rose set in a floor
    rect(g, '#b8ac98', 0, 0, w, h); const c = w / 2;
    disc(g, '#4a4038', c, c, 250); disc(g, '#c8bca8', c, c, 240); disc(g, '#8a6a40', c, c, 226); disc(g, '#cfc4b0', c, c, 220);
    for (let i = 0; i < 48; i++) { const a = i / 48 * TAU; diamond(g, '#6a5a48', c + Math.cos(a) * 205, c + Math.sin(a) * 205, 6); }
    star(g, '#7a6a58', c, c, 190, 8, 0.3, PI / 8); star(g, '#3e4a50', c, c, 195, 8, 0.28); star(g, '#a8844a', c, c, 120, 8, 0.35, PI / 8); disc(g, '#3e4a50', c, c, 30); disc(g, '#c8b088', c, c, 20);
    age(g, w, h, r, 0.4, 0.8, 0.9); wear(g, w, h, r, 0.1);
  }],
  deck: [256, 256, (g, w, h, r) => { // plated decking
    rect(g, '#6a7078', 0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) { const v = 100 + r() * 16, x = i * 128 + (j % 2) * 64; for (const o of [0, -256]) { rect(g, `rgb(${v},${v + 5},${v + 12})`, x + o + 2, j * 64 + 2, 124, 60); rect(g, 'rgba(255,255,255,0.08)', x + o + 2, j * 64 + 2, 124, 2); for (const [a, b] of [[8, 8], [120, 8], [8, 56], [120, 56]]) disc(g, 'rgba(0,0,0,0.3)', x + o + a, j * 64 + b, 2); } }
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let j = 0; j < 4; j++) { g.fillRect(0, j * 64, w, 2); for (let i = 0; i < 2; i++) g.fillRect(i * 128 + (j % 2) * 64, j * 64, 2, 64); }
    wear(g, w, h, r, 0.08); grain(g, w, h, 0.05, r);
  }],
  dance: [256, 256, (g, w, h, r) => {
    rect(g, '#080408', 0, 0, w, h);
    for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const d = Math.hypot(i - 3.5, j - 3.5); g.globalAlpha = (i + j) % 2 ? 0.9 : 0.25; rect(g, ['#ff3090', '#a030ff', '#30b0ff', '#ff6040'][Math.floor(d) % 4], i * 32 + 2, j * 32 + 2, 28, 28); }
    g.globalAlpha = 1;
  }],
  tank: [512, 256, (g, w, h, r) => { // the back of an aquarium
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#3a98a8'); gr.addColorStop(0.6, '#14505e'); gr.addColorStop(1, '#0a2a30'); rect(g, gr, 0, 0, w, h);
    for (let i = 0; i < 9; i++) { const x = r() * w; poly(g, 'rgba(180,240,255,0.08)', [[x, 0], [x + 30, 0], [x - 10, h], [x - 70, h]]); }
    hills(g, w, h, r, h * 0.86, 8, '#6a6450', 5);
    for (let i = 0; i < 26; i++) { const x = r() * w, t = r.r(40, 150); g.strokeStyle = r.pick(['#1c4a34', '#2a5a3a', '#3a6a40']); g.lineWidth = r.r(3, 7); g.beginPath(); g.moveTo(x, h * 0.9); g.bezierCurveTo(x + 20, h * 0.9 - t * 0.3, x - 20, h * 0.9 - t * 0.6, x + r.r(-15, 15), h * 0.9 - t); g.stroke(); }
    for (let i = 0; i < 8; i++) { g.fillStyle = '#2a3436'; g.beginPath(); g.ellipse(r() * w, h * 0.9, r.r(15, 40), r.r(10, 22), 0, 0, TAU); g.fill(); }
    for (let i = 0; i < 30; i++) disc(g, 'rgba(220,250,255,0.35)', r() * w, r() * h * 0.8, r.r(1, 3));
    grain(g, w, h, 0.04, r);
  }],
  spill: [128, 256, (g, w, h) => { // coloured light thrown on a floor
    rect(g, '#000', 0, 0, w, h);
    const pal = ['#a03040', '#3a50a0', '#b08030', '#3a8060', '#704090'];
    // blurred through shadows, which every browser draws (Safari has no canvas filter)
    g.save(); g.shadowBlur = 18; g.shadowOffsetX = 1000; g.globalCompositeOperation = 'lighter';
    for (let j = 0; j < 6; j++) for (let i = 0; i < 3; i++) { g.shadowColor = pal[(i * 2 + j) % 5]; rect(g, '#000', 16 + i * 33 - 1000, 16 + j * 38, 28, 32); }
    g.restore();
  }],
};

export function painted(name) {
  if (cache.has(name)) return cache.get(name);
  const [w, h, fn] = P[name] || P.rug, c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d', { willReadFrequently: true }), w, h, rng(hash(name)));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache.set(name, t); return t;
}

// How each painted surface answers light: [roughness, roughness swing, relief, metalness, gilt].
// Gilt turns the golden threads and brass inlays of the design into metal.
const WOOL = [0.95, 0.08, 1.6, 0, 0], OIL = [0.42, 0.2, 1.0, 0, 0], GLAZE = [0.4, 0.1, 0.8, 0, 0];
const FINISH = { rug: WOOL, rug2: WOOL, rug3: WOOL, rug4: WOOL, runner: [0.92, 0.1, 1.6, 0, 0.25], tapestry: WOOL, protest: WOOL, battle: [0.88, 0.12, 1.8, 0, 0.6], banner: [0.8, 0.1, 1.6, 0, 0.7],
  painting: OIL, abstract: [0.5, 0.2, 1.4, 0, 0], inlay: [0.3, 0.14, 1.2, 0, 0.8], deck: [0.5, 0.2, 2.4, 0.4, 0],
  glass: [0.3, 0.1, 1.6, 0, 0], window: GLAZE, pane: GLAZE, tank: [0.35, 0.04, 0, 0, 0], dance: [0.35, 0.1, 1.2, 0, 0], screen: [0.25, 0.05, 0, 0, 0], ad: [0.3, 0.05, 0, 0, 0] };
// depth of relief as a share of the picture's width, and how the surface ages
const POM = { deck: [0.006, [0.5, 0.6, 0.6, 0]], inlay: [0.003, [0.5, 0, 1, 0]], painting: [0.004, [0.2, 0, 0.8, 0]], abstract: [0.005, [0.2, 0, 0.8, 0]], glass: [0.004, [0, 0, 0.5, 0]], dance: [0.003, [0, 0, 0.6, 0]], runner: [0.012, [0.4, 0, 0.3, 0]] };
const reliefs = new Map();
/** Normal (rg), roughness (b) and metalness (a) maps worked out from a painting. */
export function relief(name) {
  if (reliefs.has(name)) return reliefs.get(name);
  const src = painted(name).image, w = src.width, h = src.height, [rough, swing, depth, metal, gilt] = FINISH[name] || WOOL;
  const px = src.getContext('2d').getImageData(0, 0, w, h).data, n = w * h, L = new Float32Array(n), G = new Float32Array(n);
  let mean = 0;
  for (let i = 0; i < n; i++) {
    const r = px[i * 4] / 255, g = px[i * 4 + 1] / 255, b = px[i * 4 + 2] / 255;
    L[i] = 0.3 * r + 0.59 * g + 0.11 * b; mean += L[i];
    G[i] = gilt ? Math.min(1, Math.max(0, ((r - b) / (r + 0.05) - (name === 'inlay' ? 0.2 : 0.3)) * 5)) * Math.min(1, Math.max(0, (g / (r + 0.01) - 0.6) * 8)) : 0;
  }
  mean /= n;
  // soften single-pixel grain before taking slopes
  const H = new Float32Array(n), at = (x, y) => ((y + h) % h) * w + ((x + w) % w);
  let S = L; const passes = rough < 0.7 ? 3 : 1;
  for (let k = 0; k < passes; k++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = y * w + x; H[i] = (S[i] * 4 + S[at(x - 1, y)] + S[at(x + 1, y)] + S[at(x, y - 1)] + S[at(x, y + 1)]) / 8; }
    S = k < passes - 1 ? H.slice() : H;
  }
  for (let i = 0; i < n; i++) H[i] += G[i] * 0.15;
  const out = new Uint8Array(n * 4), byte = v => Math.max(0, Math.min(255, Math.round(v * 255)));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, o = ((h - 1 - y) * w + x) * 4; // rows run bottom up, as a flipped canvas texture does
    const dx = (H[at(x + 1, y)] - H[at(x - 1, y)]) * depth * 2, dy = (H[at(x, y - 1)] - H[at(x, y + 1)]) * depth * 2, k = 1 / Math.hypot(dx, dy, 1);
    out[o] = byte(0.5 - dx * k * 0.5); out[o + 1] = byte(0.5 - dy * k * 0.5);
    out[o + 2] = byte(Math.min(1, Math.max(0.05, (rough - (H[i] - mean) * swing * 2) * (1 - G[i] * 0.5))));
    out[o + 3] = byte(Math.max(metal, G[i] * gilt));
  }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  // height for parallax, at half size
  const hw = w >> 1, hh = h >> 1, hb = new Uint8Array(hw * hh * 4), [pom, kind] = POM[name] || (FINISH[name] === GLAZE || !depth ? [0, [0.3, 0, 0.6, 0]] : [0.004, [0.4, 0, 0.3, 0]]);
  let lo = 1e9, hi = -1e9; const tmp = new Float32Array(hw * hh);
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) { const i = y * 2 * w + x * 2, v = (H[i] + H[i + 1] + H[i + w] + H[i + w + 1]) / 4; tmp[y * hw + x] = v; lo = Math.min(lo, v); hi = Math.max(hi, v); }
  for (let y = 0; y < hh; y++) for (let x = 0; x < hw; x++) {
    let v = 0; for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) v += tmp[((y + j + hh) % hh) * hw + ((x + i + hw) % hw)];
    v = Math.pow(Math.min(1, Math.max(0, (v / 9 - lo) / Math.max(hi - lo, 1e-3))), name === 'deck' ? 0.5 : 0.8);
    const o = ((hh - 1 - y) * hw + x) * 4; hb[o] = hb[o + 1] = hb[o + 2] = byte(v); hb[o + 3] = 255;
  }
  const ht = new THREE.DataTexture(hb, hw, hh, THREE.RGBAFormat);
  ht.wrapS = ht.wrapT = THREE.RepeatWrapping; ht.magFilter = THREE.LinearFilter; ht.minFilter = THREE.LinearMipmapLinearFilter; ht.generateMipmaps = true; ht.needsUpdate = true;
  t.userData = { height: ht, depth: pom, kind, cloth: rough >= 0.8 };
  reliefs.set(name, t); return t;
}
