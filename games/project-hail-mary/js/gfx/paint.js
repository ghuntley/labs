// Painted surfaces drawn once on a canvas: screens, signs, whiteboards, views through windows and cabin panels.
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

function hills(g, w, h, r, y, amp, col, f = 3) {
  const ph = r() * 9; g.fillStyle = col; g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 6) g.lineTo(x, y + Math.sin(x / w * f + ph) * amp + Math.sin(x / w * f * 2.7 + ph * 2) * amp * 0.4);
  g.lineTo(w, h); g.fill();
}
const line = (g, c, lw, pts) => { g.strokeStyle = c; g.lineWidth = lw; g.lineCap = g.lineJoin = 'round'; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.stroke(); };
const ring = (g, c, lw, x, y, r, a0 = 0, a1 = TAU) => { g.strokeStyle = c; g.lineWidth = lw; g.beginPath(); g.arc(x, y, r, a0, a1); g.stroke(); };
const text = (g, c, s, x, y, size = 16, font = 'monospace', align = 'left') => { g.fillStyle = c; g.font = `bold ${size}px ${font}`; g.textAlign = align; g.fillText(s, x, y); };
const glow = (g, x, y, r, c) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); gr.addColorStop(0, c); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(x - r, y - r, r * 2, r * 2); };
const vgrad = (g, w, h, ...stops) => { const gr = g.createLinearGradient(0, 0, 0, h); stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c)); rect(g, gr, 0, 0, w, h); };
/** Handwriting: rows of squiggles. */
function scrawl(g, c, x, y, w, rows, r, gap = 22, lw = 2) {
  for (let j = 0; j < rows; j++) {
    let u = x; const end = x + w * r.r(0.5, 1);
    while (u < end) { const L = r.r(14, 50), pts = []; for (let s = 0; s <= L; s += 4) pts.push([u + s, y + j * gap + r.r(-gap * 0.25, gap * 0.12)]); line(g, c, lw, pts); u += L + r.r(8, 14); }
  }
}
function hud(g, w, h, c = '80,170,255', bg = '#050c16') {
  rect(g, bg, 0, 0, w, h);
  for (let x = 0; x < w; x += 32) rect(g, `rgba(${c},0.1)`, x, 0, 1, h); for (let y = 0; y < h; y += 32) rect(g, `rgba(${c},0.1)`, 0, y, w, 1);
  g.strokeStyle = `rgba(${c},0.8)`; g.lineWidth = 3; g.strokeRect(3, 3, w - 6, h - 6); rect(g, `rgba(${c},0.35)`, 3, 3, w - 6, 22);
}
function shipSide(g, c, x, y, s) {
  g.strokeStyle = c; g.lineWidth = 2.5; g.beginPath();
  g.moveTo(x, y - 100 * s); g.lineTo(x + 16 * s, y - 76 * s); g.lineTo(x + 16 * s, y - 8 * s); g.lineTo(x + 40 * s, y + 30 * s); g.lineTo(x + 40 * s, y + 96 * s); g.lineTo(x - 40 * s, y + 96 * s); g.lineTo(x - 40 * s, y + 30 * s); g.lineTo(x - 16 * s, y - 8 * s); g.lineTo(x - 16 * s, y - 76 * s); g.closePath(); g.stroke();
  for (const v of [-70, -40, -14]) line(g, c, 1.5, [[x - 16 * s, y + v * s], [x + 16 * s, y + v * s]]);
  for (const v of [-13, 13]) line(g, c, 1.5, [[x + v * s, y + 30 * s], [x + v * s, y + 96 * s]]);
}
const stars = (g, w, h, r, n = 120) => { for (let i = 0; i < n; i++) { const v = r.r(90, 255); disc(g, `rgb(${v},${v},${Math.min(255, v + 20)})`, r() * w, r() * h, r() < 0.1 ? 1.8 : 0.9); } };

const P = {
  rug4: [512, 512, (g, w, h, r) => { // a plain modern rug
    const c = w / 2, ring = (R, lw, col) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); g.arc(c, c, R, 0, TAU); g.stroke(); };
    rect(g, '#7c7468', 0, 0, w, h);
    for (let R = 6; R < 256; R += 5) ring(R, 2.5, r() < 0.5 ? 'rgba(255,245,230,0.07)' : 'rgba(30,24,20,0.09)');
    ring(246, 14, '#5e564c'); ring(232, 3, '#a89a84'); ring(150, 5, '#6c645a'); ring(142, 2, '#9a8e7c');
    for (let i = 0; i < 2600; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 256; rect(g, r() < 0.5 ? 'rgba(255,245,230,0.08)' : 'rgba(20,16,12,0.1)', c + Math.cos(a) * d, c + Math.sin(a) * d, 3, 2); }
    wear(g, w, h, r, 0.1); grain(g, w, h, 0.08, r);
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
  deck: [256, 256, (g, w, h, r) => { // plated decking
    rect(g, '#6a7078', 0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 2; i++) { const v = 100 + r() * 16, x = i * 128 + (j % 2) * 64; for (const o of [0, -256]) { rect(g, `rgb(${v},${v + 5},${v + 12})`, x + o + 2, j * 64 + 2, 124, 60); rect(g, 'rgba(255,255,255,0.08)', x + o + 2, j * 64 + 2, 124, 2); for (const [a, b] of [[8, 8], [120, 8], [8, 56], [120, 56]]) disc(g, 'rgba(0,0,0,0.3)', x + o + a, j * 64 + b, 2); } }
    g.fillStyle = 'rgba(0,0,0,0.35)'; for (let j = 0; j < 4; j++) { g.fillRect(0, j * 64, w, 2); for (let i = 0; i < 2; i++) g.fillRect(i * 128 + (j % 2) * 64, j * 64, 2, 64); }
    wear(g, w, h, r, 0.08); grain(g, w, h, 0.05, r);
  }],
  status: [512, 288, (g, w, h, r) => {
    hud(g, w, h); shipSide(g, '#70c0ff', 110, 156, 1.15);
    for (let i = 0; i < 3; i++) rect(g, 'rgba(255,90,60,0.55)', 68 + i * 30, 240, 24, 24);
    text(g, '#bfe0ff', 'FUEL  ASTROPHAGE', 200, 60, 18); text(g, '#ffb060', '20 906 kg', 200, 96, 30);
    text(g, '#bfe0ff', 'V  11 872 km/s', 200, 134, 20); text(g, '#bfe0ff', 'T  96.415 C', 200, 164, 20);
    for (let i = 0; i < 6; i++) { rect(g, 'rgba(80,170,255,0.2)', 200, 190 + i * 13, 280, 7); rect(g, i === 4 ? '#ff7050' : '#60d0a0', 200, 190 + i * 13, r.r(60, 270), 7); }
  }],
  nav: [512, 288, (g, w, h, r) => {
    hud(g, w, h, '90,220,170', '#04120e'); stars(g, w, h, r, 70);
    for (let i = 1; i < 5; i++) { g.strokeStyle = 'rgba(90,220,170,0.5)'; g.lineWidth = 1.5; g.beginPath(); g.ellipse(200, 156, i * 44, i * 24, -0.15, 0, TAU); g.stroke(); disc(g, '#c0ffe0', 200 + Math.cos(i * 2) * i * 44, 156 + Math.sin(i * 2) * i * 24, 5); }
    glow(g, 200, 156, 30, '#ffd080'); disc(g, '#fff0c0', 200, 156, 9);
    line(g, '#ffb050', 2.5, [[500, 250], [420, 230], [340, 200], [290, 170]]);
    text(g, '#c0ffe0', 'TAU CETI', 400, 60, 18); for (let i = 0; i < 7; i++) rect(g, 'rgba(120,240,190,0.6)', 400, 76 + i * 14, r.r(30, 95), 5);
  }],
  wave: [512, 288, (g, w, h, r) => {
    hud(g, w, h, '255,170,80', '#140c04');
    const pts = []; for (let x = 0; x < 480; x += 3) pts.push([16 + x, 110 + Math.sin(x * 0.09) * 30 * Math.sin(x * 0.013) + Math.sin(x * 0.21) * 14 + r.r(-4, 4)]); line(g, '#ffc070', 2, pts);
    for (let i = 0; i < 40; i++) { const v = (i % 7 === 2 ? 80 : 0) + r() * 25 + 6; rect(g, i % 7 === 2 ? '#ffe0a0' : 'rgba(255,150,60,0.6)', 18 + i * 12, 270 - v, 8, v); }
  }],
  radar: [512, 288, (g, w, h, r) => {
    hud(g, w, h, '120,200,255');
    for (let i = 1; i < 5; i++) ring(g, 'rgba(120,200,255,0.5)', 1.5, 150, 156, i * 28);
    line(g, 'rgba(120,200,255,0.4)', 1, [[30, 156], [270, 156]]); line(g, 'rgba(120,200,255,0.4)', 1, [[150, 36], [150, 276]]);
    poly(g, 'rgba(120,200,255,0.2)', [[150, 156], [250, 100], [230, 75]]); glow(g, 210, 110, 16, '#ff5040'); disc(g, '#fff', 150, 156, 4);
    text(g, '#ff8070', 'BLIP-A', 300, 90, 30); text(g, '#c0e0ff', '217 m', 300, 130, 24);
    for (let i = 0; i < 6; i++) rect(g, 'rgba(120,200,255,0.6)', 300, 160 + i * 16, r.r(60, 180), 6);
  }],
  alert: [512, 288, (g, w, h, r) => {
    hud(g, w, h, '255,70,50', '#1a0504'); shipSide(g, '#ff8070', 110, 156, 1.15); rect(g, 'rgba(255,40,20,0.8)', 66, 192, 28, 72);
    poly(g, '#ffb040', [[330, 50], [400, 170], [260, 170]]); rect(g, '#1a0504', 324, 90, 12, 45); rect(g, '#1a0504', 324, 145, 12, 12);
    for (let i = 0; i < 4; i++) rect(g, 'rgba(255,90,70,0.8)', 220, 200 + i * 18, r.r(120, 260), 9);
  }],
  scope: [512, 288, (g, w, h, r) => {
    rect(g, '#080203', 0, 0, w, h); glow(g, 120, 200, 90, 'rgba(160,20,20,0.7)'); disc(g, '#000', 120, 200, 46);
    g.lineCap = 'round'; for (let i = 6; i > 0; i--) { g.strokeStyle = `rgba(255,${40 + (6 - i) * 12},40,${0.12 + (6 - i) * 0.08})`; g.lineWidth = i * 5; g.beginPath(); g.moveTo(120, 154); g.bezierCurveTo(120, 20, 300, 30, 430, 150); g.stroke(); }
    glow(g, 432, 152, 22, '#ff6040'); g.strokeStyle = 'rgba(255,120,100,0.5)'; g.lineWidth = 2; g.strokeRect(4, 4, w - 8, h - 8);
  }],
  cells: [512, 288, (g, w, h, r) => {
    rect(g, '#101418', 0, 0, w, h); const gr = g.createRadialGradient(256, 144, 20, 256, 144, 140); gr.addColorStop(0, '#e8eef0'); gr.addColorStop(1, '#8a98a0'); disc(g, gr, 256, 144, 136);
    for (let i = 0; i < 26; i++) { const a = r() * TAU, d = Math.sqrt(r()) * 115; disc(g, '#050505', 256 + Math.cos(a) * d, 144 + Math.sin(a) * d, r.r(4, 7)); }
    rect(g, '#c02030', 0, 250, 110, 26); for (let i = 0; i < 5; i++) rect(g, 'rgba(255,255,255,0.5)', 410, 40 + i * 18, r.r(40, 90), 7);
  }],
  planetview: [512, 288, (g, w, h, r) => {
    rect(g, '#03060a', 0, 0, w, h); stars(g, w, h, r, 80);
    const gr = g.createRadialGradient(210, 100, 10, 256, 150, 130); gr.addColorStop(0, '#c8f0c0'); gr.addColorStop(0.6, '#5aa070'); gr.addColorStop(1, '#0a2018'); disc(g, gr, 256, 150, 120);
    g.save(); g.beginPath(); g.arc(256, 150, 120, 0, TAU); g.clip(); for (let i = 0; i < 30; i++) rect(g, i % 2 ? 'rgba(255,255,255,0.12)' : 'rgba(20,80,50,0.15)', 130, 30 + r() * 240, 260, r.r(3, 14)); g.restore();
  }],
  crest: [256, 256, (g, w, h) => {
    rect(g, '#d8d8d4', 0, 0, w, h); disc(g, '#c8a040', 128, 128, 124); disc(g, '#101c3a', 128, 128, 118); disc(g, '#060a18', 128, 128, 84); ring(g, '#c8a040', 3, 128, 128, 84);
    glow(g, 128, 128, 60, 'rgba(255,200,120,0.8)'); star(g, '#fff0c0', 128, 128, 40, 4, 0.2); disc(g, '#3a78c8', 90, 170, 16);
    g.strokeStyle = '#ff6040'; g.lineWidth = 3; g.beginPath(); g.moveTo(96, 160); g.quadraticCurveTo(80, 90, 124, 124); g.stroke();
    const arc = (s, a0, da, flip) => [...s].forEach((ch, i) => { const a = a0 + (i - (s.length - 1) / 2) * da; g.save(); g.translate(128 + Math.cos(a) * 101, 128 + Math.sin(a) * 101); g.rotate(a + (flip ? -PI / 2 : PI / 2)); g.textBaseline = 'middle'; text(g, '#f0e0b0', ch, 0, 0, 22, 'sans-serif', 'center'); g.restore(); });
    arc('HAIL MARY', -PI / 2, 0.17); arc('EARTH', PI / 2, -0.17, true);
  }],
  math: [512, 384, (g, w, h, r) => {
    rect(g, '#dcdcd8', 0, 0, w, h); const c = '#1c2430';
    text(g, c, 'g = 2d / t²', 30, 60, 34, 'cursive'); text(g, c, '= 15.0 m/s²', 60, 104, 32, 'cursive'); line(g, c, 3, [[55, 114], [260, 110]]);
    text(g, c, 'T = 2π√(L/g)', 30, 170, 30, 'cursive'); text(g, c, '346 / 600 s', 40, 214, 28, 'cursive'); text(g, c, 'a = ω²r', 40, 262, 30, 'cursive'); text(g, c, 'r > 1280 m ?!', 40, 320, 36, 'cursive');
    ring(g, c, 3, 390, 170, 90); line(g, c, 3, [[390, 170], [470, 130]]); text(g, c, 'r', 420, 140, 26, 'cursive'); ring(g, c, 3, 390, 170, 110, -1.2, -0.3);
    scrawl(g, c, 310, 310, 170, 2, r); line(g, c, 3, [[330, 60], [350, 150]]); disc(g, c, 350, 152, 8);
  }],
  board: [768, 320, (g, w, h, r) => {
    rect(g, '#e8eae6', 0, 0, w, h); wear(g, w, h, r, 0.05);
    text(g, '#1a3a8a', 'LIGHTNING ROUND', 30, 50, 34, 'cursive'); scrawl(g, '#1a3a8a', 30, 100, 260, 6, r, 32, 3);
    disc(g, '#e8a020', 420, 170, 34); ['#888', '#d08040', '#3070c0', '#c04030'].forEach((c, i) => { ring(g, 'rgba(40,40,40,0.5)', 2, 420, 170, 55 + i * 24, -1.2, 1.2); disc(g, c, 420 + Math.cos(i - 1.2) * (55 + i * 24), 170 + Math.sin(i - 1.2) * (55 + i * 24), 8 + i * 2); });
    text(g, '#b02020', 'H₂O + CO₂', 590, 90, 30, 'cursive'); text(g, '#207040', 'F = ma', 600, 150, 32, 'cursive'); text(g, '#207040', 'E = mc²', 600, 210, 32, 'cursive');
    for (let i = 0; i < 3; i++) rect(g, ['#f0e060', '#f0a0b0', '#90d0f0'][i], 600 + i * 50, 250, 40, 40);
  }],
  periodic: [512, 300, (g, w, h, r) => {
    rect(g, '#1c2434', 0, 0, w, h); const cols = ['#c05040', '#d08a40', '#c0a850', '#60a070', '#5080b0', '#8060a0'];
    for (let j = 0; j < 7; j++) for (let i = 0; i < 18; i++) { if ((j === 0 && i > 0 && i < 17) || (j < 3 && i > 1 && i < 12)) continue; rect(g, cols[i < 2 ? 0 : i < 12 ? 2 : i < 15 ? 3 : i < 17 ? 4 : 5], 22 + i * 26, 40 + j * 28, 23, 25); rect(g, 'rgba(255,255,255,0.6)', 28 + i * 26, 50 + j * 28, 10, 6); }
    for (let j = 0; j < 2; j++) for (let i = 0; i < 14; i++) rect(g, cols[1], 74 + i * 26, 244 + j * 26, 23, 23);
  }],
  poster: [256, 360, (g, w, h, r) => {
    vgrad(g, w, h, '#0c1430', '#2a1a48', '#0a0c18'); stars(g, w, h, r, 90); glow(g, 128, 150, 110, 'rgba(200,80,160,0.5)');
    const gr = g.createRadialGradient(105, 125, 5, 128, 150, 70); gr.addColorStop(0, '#f0c080'); gr.addColorStop(1, '#6a3020'); disc(g, gr, 128, 150, 64);
    g.strokeStyle = 'rgba(240,220,180,0.8)'; g.lineWidth = 7; g.beginPath(); g.ellipse(128, 150, 110, 24, -0.3, 0, TAU); g.stroke();
    text(g, '#f0e8d8', 'EXPLORE', 128, 310, 40, 'sans-serif', 'center'); rect(g, '#f0e8d8', 70, 325, 116, 4);
  }],
  notes: [384, 256, (g, w, h, r) => {
    rect(g, '#9a7048', 0, 0, w, h); grain(g, w, h, 0.2, r);
    for (let i = 0; i < 11; i++) { g.save(); g.translate(r.r(40, w - 40), r.r(40, h - 40)); g.rotate(r.r(-0.2, 0.2)); const s = r.r(30, 46); rect(g, 'rgba(0,0,0,0.25)', -s + 3, -s + 4, s * 2, s * 2.2); rect(g, r.pick(['#f0eee6', '#f0eee6', '#f0e080', '#a0c8e8', '#f0b0b0']), -s, -s, s * 2, s * 2.2); scrawl(g, 'rgba(40,40,60,0.7)', -s + 6, -s + 16, s * 2 - 20, 4, r, 12, 1.5); disc(g, '#c02020', 0, -s + 5, 4); g.restore(); }
  }],
  menu: [512, 192, (g, w, h, r) => {
    rect(g, '#1e2422', 0, 0, w, h); text(g, '#f0d080', "SALLY'S", 256, 50, 44, 'Georgia', 'center');
    ['EGGS & BACON', 'PANCAKES', 'COFFEE', 'PIE'].forEach((s, i) => { text(g, '#e8e8e0', s, 40 + (i % 2) * 240, 100 + (i >> 1) * 50, 22, 'cursive'); text(g, '#a0d0c0', '$' + (4 + i * 2), 210 + (i % 2) * 230, 100 + (i >> 1) * 50, 22, 'cursive'); });
    wear(g, w, h, r, 0.1);
  }],
  neon: [512, 160, (g, w, h) => { rect(g, '#000', 0, 0, w, h); g.shadowColor = '#ff4030'; g.shadowBlur = 22; for (let i = 0; i < 3; i++) text(g, '#ff9070', "MURPHY'S", 256, 108, 84, 'Georgia', 'center'); }],
  hazard: [256, 64, (g, w, h, r) => { rect(g, '#d8a818', 0, 0, w, h); for (let x = -64; x < w + 64; x += 64) poly(g, '#1a1a1a', [[x, h], [x + 32, h], [x + 96, 0], [x + 64, 0]]); wear(g, w, h, r, 0.2); grain(g, w, h, 0.1, r); }],
  label: [256, 128, (g, w, h, r) => {
    rect(g, '#d8d6cc', 0, 0, w, h); rect(g, '#b02820', 0, 0, w, 36); text(g, '#fff', 'CAUTION', 128, 28, 26, 'sans-serif', 'center');
    for (let i = 0; i < 5; i++) rect(g, '#333', 70, 50 + i * 14, r.r(80, 170), 6); poly(g, '#e0b020', [[36, 52], [62, 100], [10, 100]]); rect(g, '#111', 34, 68, 4, 18);
    wear(g, w, h, r, 0.15);
  }],
  switches: [512, 256, (g, w, h, r) => {
    rect(g, '#3a3e44', 0, 0, w, h);
    for (let j = 0; j < 4; j++) for (let i = 0; i < 10; i++) {
      const x = 30 + i * 50, y = 36 + j * 60; rect(g, '#b8bcc0', x - 14, y - 26, r.r(14, 28), 4); const k = r();
      if (k < 0.45) { disc(g, '#15171a', x, y, 11); line(g, '#c8ccd0', 5, [[x, y], [x, y + (r() < 0.5 ? -12 : 12)]]); }
      else if (k < 0.8) { rect(g, '#15171a', x - 14, y - 12, 28, 24); rect(g, r.pick(['#e0e0d8', '#d04030', '#e0b030', '#50a060']), x - 11, y - 9, 22, 18); }
      else { disc(g, '#15171a', x, y, 15); disc(g, '#70757c', x, y, 12); line(g, '#fff', 3, [[x, y], [x + 7, y - 8]]); }
    }
    grain(g, w, h, 0.06, r);
  }],
  vent: [256, 256, (g, w, h, r) => { rect(g, '#9aa0a6', 0, 0, w, h); rect(g, '#15171a', 20, 20, 216, 216); for (let y = 24; y < 230; y += 18) { rect(g, '#7a8086', 20, y, 216, 10); rect(g, '#a8aeb4', 20, y, 216, 2); } for (const [x, y] of [[10, 10], [246, 10], [10, 246], [246, 246]]) disc(g, '#444', x, y, 4); grain(g, w, h, 0.06, r); }],
  panelwall: [256, 256, (g, w, h, r) => { // padded cabin lining
    rect(g, '#8a8c8e', 0, 0, w, h);
    for (let j = 0; j < 2; j++) for (let i = 0; i < 2; i++) { const x = i * 128, y = j * 128, gr = g.createLinearGradient(x, y, x + 128, y + 128); gr.addColorStop(0, '#e4e4e0'); gr.addColorStop(1, '#c4c4c0'); rect(g, gr, x + 4, y + 4, 120, 120); g.strokeStyle = 'rgba(90,90,90,0.35)'; g.setLineDash([4, 4]); g.lineWidth = 1.5; g.strokeRect(x + 14, y + 14, 100, 100); g.setLineDash([]); if ((i + j) % 2) rect(g, '#8a8e94', x + 44, y + 58, 40, 12); else rect(g, '#c8b890', x + 24, y + 90, 30, 14); }
    grain(g, w, h, 0.05, r);
  }],
  hexes: [256, 296, (g, w, h, r) => {
    rect(g, '#2a2420', 0, 0, w, h); const cols = ['#8a6a48', '#6a5a50', '#a08050', '#5a6a60', '#7a5040', '#9a9080', '#6a6a78'];
    for (let j = -1; j < 6; j++) for (let i = -1; i < 5; i++) { const x = i * 64 + (j & 1 ? 32 : 0) , y = j * 74; }
    const sx = 64, sy = 74;
    for (let j = -1; j <= 4; j++) for (let i = -1; i <= 4; i++) { const cx = i * sx + (((j % 2) + 2) % 2) * sx / 2, cy = j * sy * 1, k = (((i % 4) + 4) % 4) * 7 + (((j % 4) + 4) % 4) * 3; const pts = []; for (let a = 0; a < 6; a++) pts.push([cx + Math.cos(a / 6 * TAU + PI / 6) * 35, cy + Math.sin(a / 6 * TAU + PI / 6) * 46]); poly(g, cols[k % 7], pts); }
    wear(g, w, h, r, 0.2); grain(g, w, h, 0.15, r);
  }],
  city: [512, 256, (g, w, h, r) => { // a city through a window by day
    vgrad(g, w, h, '#7aa8d8', '#c8dcec', '#e8e8e0');
    for (let l = 0; l < 3; l++) for (let x = -20; x < w;) { const bw = r.r(30, 70), bh = r.r(50, 150) * (1 - l * 0.15), v = 150 - l * 35 + r() * 20; rect(g, `rgb(${v},${v + 8},${v + 18})`, x, h - bh, bw, bh); for (let y = h - bh + 8; y < h; y += 12) for (let u = x + 6; u < x + bw - 8; u += 12) rect(g, 'rgba(230,240,255,0.35)', u, y, 6, 7); x += bw + r.r(0, 10); }
  }],
  alps: [512, 256, (g, w, h, r) => {
    vgrad(g, w, h, '#5a90d0', '#bcd4ec', '#e8eef4');
    for (let i = 0; i < 7; i++) { const x = i * 85 + r.r(-20, 20), t = r.r(50, 110); poly(g, '#8090a8', [[x - 110, 200], [x, t], [x + 110, 200]]); poly(g, '#f4f6fa', [[x - 40, t + 50], [x, t], [x + 40, t + 50], [x + 10, t + 40], [x - 10, t + 55]]); }
    rect(g, '#4a78a8', 0, 190, w, 66); for (let i = 0; i < 40; i++) rect(g, 'rgba(255,255,255,0.3)', r() * w, 195 + r() * 60, r.r(10, 40), 2);
  }],
  steppe: [512, 256, (g, w, h, r) => {
    vgrad(g, w, h, '#8aa0b8', '#d8c8b0', '#a08868', '#806848'); rect(g, '#9a8464', 0, 160, w, 96);
    rect(g, '#5a5a60', 330, 70, 8, 95); rect(g, '#5a5a60', 360, 90, 6, 75); poly(g, '#e8e8e8', [[344, 160], [344, 90], [350, 72], [356, 90], [356, 160]]);
    for (let i = 0; i < 6; i++) rect(g, '#6a645c', r() * 280, 150, r.r(20, 50), 14);
  }],
  nightcity: [512, 256, (g, w, h, r) => {
    vgrad(g, w, h, '#05070f', '#141a30', '#3a2a30');
    for (let x = -10; x < w;) { const bw = r.r(30, 70), bh = r.r(60, 170); rect(g, '#0a0c14', x, h - bh, bw, bh); for (let y = h - bh + 8; y < h; y += 12) for (let u = x + 6; u < x + bw - 8; u += 12) if (r() < 0.4) rect(g, r() < 0.8 ? '#e8b870' : '#a0c0e8', u, y, 6, 7); x += bw; }
  }],
  worldmap: [512, 288, (g, w, h, r) => {
    hud(g, w, h, '80,170,255');
    const blob = (x, y, s, n) => { for (let i = 0; i < n; i++) { x += r.r(-s, s) * 0.5; y += r.r(-s, s) * 0.4; disc(g, 'rgba(80,170,255,0.5)', x, y, s * r.r(0.5, 1)); } };
    blob(110, 90, 22, 14); blob(160, 190, 16, 10); blob(260, 90, 14, 8); blob(270, 160, 20, 12); blob(350, 100, 26, 18); blob(410, 210, 14, 6);
    const pts = []; for (let x = 0; x <= 200; x += 10) pts.push([290 + x, 270 - (x / 200) ** 3 * 60]); line(g, '#ff5040', 3, pts);
  }],
  launch: [512, 288, (g, w, h, r) => {
    vgrad(g, w, h, '#3a6aa8', '#a8c0d8', '#c8b090'); glow(g, 256, 170, 80, 'rgba(255,180,80,0.9)');
    for (let i = 0; i < 30; i++) disc(g, 'rgba(240,240,240,0.5)', 256 + r.r(-20, 20) * (1 + i / 8), 170 + i * 4, 10 + i);
    poly(g, '#f0f0f0', [[248, 160], [248, 90], [256, 70], [264, 90], [264, 160]]); rect(g, 'rgba(0,0,0,0.6)', 0, 250, w, 38); text(g, '#fff', 'T+ 00:00:14', 20, 276, 20);
  }],
  runway: [256, 512, (g, w, h, r) => {
    rect(g, '#4a4e52', 0, 0, w, h); wear(g, w, h, r, 0.2);
    rect(g, '#c8c8c0', 20, 0, 8, h); rect(g, '#c8c8c0', w - 28, 0, 8, h); for (let y = 0; y < h; y += 128) rect(g, '#c8a030', w / 2 - 5, y, 10, 80);
    for (let y = 32; y < h; y += 64) for (const x of [70, 186]) { disc(g, '#2a2c2e', x, y, 6); }
    for (let i = 0; i < 20; i++) rect(g, 'rgba(10,10,10,0.15)', r.r(80, 170), r() * h, 6, r.r(40, 160));
    grain(g, w, h, 0.12, r);
  }],
  books: [512, 128, (g, w, h, r) => {
    rect(g, '#1a1410', 0, 0, w, h);
    for (let x = 0; x < w;) { const bw = r.r(12, 28), bh = r.r(80, 124), c = r.pick(['#7a2a24', '#2a4a6a', '#3a6a4a', '#a08040', '#d0c8b0', '#4a3a5a', '#30343a', '#b05a30']); rect(g, c, x, h - bh, bw - 2, bh); rect(g, 'rgba(255,255,255,0.15)', x + 2, h - bh, 3, bh); rect(g, 'rgba(240,230,200,0.6)', x + 3, h - bh + 14, bw - 8, 5); rect(g, 'rgba(0,0,0,0.3)', x + 3, h - 24, bw - 8, 4); x += bw; }
  }],
  clock: [256, 256, (g, w, h) => {
    rect(g, '#222', 0, 0, w, h); disc(g, '#f0eee6', 128, 128, 124);
    for (let i = 0; i < 60; i++) { const a = i / 60 * TAU, l = i % 5 ? 8 : 18; line(g, '#111', i % 5 ? 2 : 6, [[128 + Math.cos(a) * 114, 128 + Math.sin(a) * 114], [128 + Math.cos(a) * (114 - l), 128 + Math.sin(a) * (114 - l)]]); }
    line(g, '#111', 9, [[128, 128], [170, 95]]); line(g, '#111', 6, [[128, 128], [128, 40]]); line(g, '#c02020', 3, [[128, 128], [70, 190]]); disc(g, '#111', 128, 128, 8);
  }],
  seal: [256, 256, (g, w, h) => { rect(g, '#5a3a24', 0, 0, w, h); disc(g, '#b08a40', 128, 128, 110); disc(g, '#2a3450', 128, 128, 92); ring(g, '#c8a050', 4, 128, 128, 80); line(g, '#d8b060', 8, [[128, 70], [128, 180]]); line(g, '#d8b060', 8, [[80, 95], [176, 95]]); line(g, '#d8b060', 8, [[100, 182], [156, 182]]); for (const s of [-1, 1]) { line(g, '#d8b060', 3, [[128 + s * 44, 95], [128 + s * 60, 140], [128 + s * 28, 140], [128 + s * 44, 95]]); } }],
  flag: [384, 240, (g, w, h) => { rect(g, '#1c3a78', 0, 0, w, h); ring(g, '#e8e8e8', 6, 192, 120, 60); ring(g, '#e8e8e8', 4, 192, 120, 34); for (let i = 0; i < 6; i++) { const a = i / 6 * PI; line(g, '#e8e8e8', 3, [[192 - Math.cos(a) * 60, 120 - Math.sin(a) * 60], [192 + Math.cos(a) * 60, 120 + Math.sin(a) * 60]]); } weave(g, w, h, 0.08); }],
  texture: [256, 256, (g, w, h, r) => { // Rocky's raised display
    rect(g, '#3a3028', 0, 0, w, h);
    for (let j = 0; j < 32; j++) for (let i = 0; i < 32; i++) { const d = Math.hypot(i - 16, j - 16), v = d < 11 ? 120 + 100 * Math.sin(j * 0.9 + Math.sin(i * 0.4) * 2) * 0.5 + 40 : 60 + r() * 20; rect(g, `rgb(${v},${v * 0.85},${v * 0.65})`, i * 8 + 1, j * 8 + 1, 6, 6); }
  }],
};

export function painted(name) {
  if (cache.has(name)) return cache.get(name);
  const [w, h, fn] = P[name] || P.screen, c = document.createElement('canvas'); c.width = w; c.height = h;
  fn(c.getContext('2d', { willReadFrequently: true }), w, h, rng(hash(name)));
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.wrapS = t.wrapT = THREE.RepeatWrapping;
  cache.set(name, t); return t;
}

// How each painted surface answers light: [roughness, roughness swing, relief, metalness, gilt].
// Gilt turns the golden threads and brass inlays of the design into metal.
const WOOL = [0.95, 0.08, 1.6, 0, 0], OIL = [0.42, 0.2, 1.0, 0, 0], GLAZE = [0.4, 0.1, 0.8, 0, 0];
const SCREEN = [0.25, 0.05, 0, 0, 0], PAPER = [0.8, 0.1, 0.8, 0, 0], PLATE = [0.5, 0.2, 2.4, 0.4, 0];
const FINISH = { rug4: WOOL, flag: WOOL, painting: OIL, abstract: [0.5, 0.2, 1.4, 0, 0], deck: PLATE, vent: PLATE, switches: [0.5, 0.2, 2.0, 0.3, 0], hexes: [0.6, 0.3, 3, 0.2, 0], texture: [0.7, 0.2, 3, 0, 0], panelwall: [0.85, 0.1, 2.5, 0, 0], runway: [0.85, 0.1, 1.2, 0, 0],
  window: GLAZE, pane: GLAZE, board: [0.25, 0.3, 0.3, 0, 0], math: [0.45, 0.3, 0.4, 0, 0], seal: [0.4, 0.1, 1.5, 0, 0.9], crest: [0.6, 0.1, 1.2, 0, 0.5], hazard: [0.6, 0.2, 0.6, 0, 0] };
for (const n of ['screen', 'status', 'nav', 'wave', 'radar', 'alert', 'scope', 'cells', 'planetview', 'neon', 'city', 'alps', 'steppe', 'nightcity', 'worldmap', 'launch', 'facade']) FINISH[n] = SCREEN;
// depth of relief as a share of the picture's width, and how the surface ages
const POM = { deck: [0.006, [0.5, 0.6, 0.6, 0]], vent: [0.03, [0.6, 0.6, 0.6, 0]], switches: [0.012, [0.3, 0.4, 0.6, 0]], hexes: [0.02, [0.5, 0.3, 0.5, 0]], texture: [0.03, [0.2, 0, 0.3, 0]], panelwall: [0.012, [0.3, 0, 0.3, 0]], painting: [0.004, [0.2, 0, 0.8, 0]], abstract: [0.005, [0.2, 0, 0.8, 0]], books: [0.03, [0.3, 0, 0.5, 0]], seal: [0.01, [0.3, 0.5, 0.6, 0]] };
const reliefs = new Map();
/** Normal (rg), roughness (b) and metalness (a) maps worked out from a painting. */
export function relief(name) {
  if (reliefs.has(name)) return reliefs.get(name);
  const src = painted(name).image, w = src.width, h = src.height, [rough, swing, depth, metal, gilt] = FINISH[name] || PAPER;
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
