// Small canvas-painted textures made at load time.
import * as THREE from '../../../vendor/three.module.min.js';
import { rng } from '../../../core/math.js';

const cache = new Map();
// draw(c, w, h, r). Cached by key.
export function painted(key, w, h, draw) {
  if (cache.has(key)) return cache.get(key);
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  const c = cv.getContext('2d'); draw(c, w, h, rng(key.length * 31 + w));
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  cache.set(key, t); return t;
}

// Scuff a painted surface so the ground shows through.
export function wear(c, w, h, r, n = 900, k = 0.5) {
  c.save(); c.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < n; i++) {
    c.fillStyle = `rgba(0,0,0,${r() * k})`; const s = (0.004 + r() * r() * 0.05) * w;
    c.beginPath(); c.ellipse(r() * w, r() * h, s, s * (0.3 + r() * 0.7), r() * 3, 0, 6.3); c.fill();
  }
  c.restore();
}

// The painted roundel on the factory floor.
export const roundel = () => painted('roundel', 1024, 1024, (c, w, h, r) => {
  c.translate(w / 2, h / 2); const R = w / 2 - 8;
  const disc = (rad, col) => { c.fillStyle = col; c.beginPath(); c.arc(0, 0, rad * R, 0, 6.3); c.fill(); };
  const ring = (rad, lw, col) => { c.strokeStyle = col; c.lineWidth = lw * R; c.beginPath(); c.arc(0, 0, rad * R, 0, 6.3); c.stroke(); };
  disc(1, '#8a6a8a'); disc(0.86, '#a89a50'); disc(0.62, '#6e7a48'); disc(0.3, '#8a6a8a');
  for (const [a, b, col] of [[0.97, 0.04, '#c8a040'], [0.86, 0.035, '#c8a040'], [0.62, 0.03, '#c8a040'], [0.3, 0.025, '#c8a040']]) ring(a, b, col);
  const star = (n, r0, r1, col, rot = 0) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i <= n * 2; i++) { const a = rot + (i / (n * 2)) * 6.2832, q = (i % 2 ? r1 : r0) * R; c.lineTo(Math.cos(a) * q, Math.sin(a) * q); } c.fill(); };
  star(12, 0.84, 0.6, '#7a5a86'); star(8, 0.6, 0.3, '#c0a048', 0.2); star(5, 0.26, 0.11, '#d0b058');
  for (let i = 0; i < 36; i++) { const a = (i / 36) * 6.2832; c.fillStyle = '#d8c890'; c.beginPath(); c.arc(Math.cos(a) * 0.915 * R, Math.sin(a) * 0.915 * R, 0.014 * R, 0, 6.3); c.fill(); }
  c.setTransform(1, 0, 0, 1, 0, 0); wear(c, w, h, r, 1600, 0.45);
});

// Bottle labels. 1: the front, 2: the fine print, or any other name to print.
export const label = n => painted('label' + n, 512, 320, (c, w, h, r) => {
  c.fillStyle = '#e6d6b0'; c.fillRect(0, 0, w, h);
  for (let i = 0; i < 40; i++) { const x = r() * w, y = r() * h, q = 20 + r() * 70, g = c.createRadialGradient(x, y, 0, x, y, q); g.addColorStop(0, `rgba(120,80,30,${0.05 + r() * 0.08})`); g.addColorStop(1, 'rgba(120,80,30,0)'); c.fillStyle = g; c.fillRect(x - q, y - q, q * 2, q * 2); }
  const e = c.createRadialGradient(w / 2, h / 2, h * 0.4, w / 2, h / 2, w * 0.62); e.addColorStop(0, 'rgba(90,60,20,0)'); e.addColorStop(1, 'rgba(90,60,20,.35)'); c.fillStyle = e; c.fillRect(0, 0, w, h);
  c.strokeStyle = '#8a5a2a'; c.lineWidth = 8; c.strokeRect(10, 10, w - 20, h - 20); c.lineWidth = 2; c.strokeRect(22, 22, w - 44, h - 44);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const lines = (y0, k) => { c.fillStyle = 'rgba(60,40,20,.55)'; for (let i = 0; i < k; i++) { let x = 50; while (x < w - 80) { const l = 10 + r() * 40; c.fillRect(x, y0 + i * 13, Math.min(l, w - 50 - x), 4); x += l + 7; } } };
  if (n === 2) {
    c.fillStyle = '#a82020'; c.fillRect(40, 40, w - 80, 80); c.fillStyle = '#fff4e0'; c.font = 'bold 60px Georgia, serif'; c.fillText('WARNING!', w / 2, 82);
    lines(140, 4); c.fillStyle = '#3a2410'; c.font = 'bold 34px Georgia, serif'; c.fillText('*Kiss by midnight', w / 2, 222); lines(252, 3);
  } else if (typeof n === 'string') {
    const [a, ...b] = n.split(' '); c.fillStyle = '#3a2410'; c.font = 'italic bold 64px Georgia, serif';
    c.fillText(a, w / 2, 95, w - 90); c.fillText(b.join(' '), w / 2, 165, w - 90); lines(225, 4);
  } else {
    c.fillStyle = '#3a2410'; c.font = 'italic bold 64px Georgia, serif'; c.fillText('Happily', w / 2, 90); c.fillText('Ever After', w / 2, 160);
    c.fillStyle = '#c03050'; c.font = '40px Georgia, serif'; c.fillText('♥', w / 2, 215); lines(250, 3);
  }
});

// A handsome stranger looking back out of the water.
export const reflection = () => painted('reflection', 512, 512, (c, w, h) => {
  const g = c.createRadialGradient(256, 256, 20, 256, 256, 256); g.addColorStop(0, '#6a7a80'); g.addColorStop(1, '#1e2a30'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const el = (x, y, rx, ry, col, a = 0) => { c.fillStyle = col; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 6.3); c.fill(); };
  el(256, 470, 190, 90, '#cfc4a8'); el(256, 390, 45, 60, '#c8946c');
  el(256, 230, 125, 150, '#5a3a20');
  c.fillStyle = '#dcaa80'; c.beginPath(); c.moveTo(165, 200); c.bezierCurveTo(160, 330, 210, 380, 256, 385); c.bezierCurveTo(302, 380, 352, 330, 347, 200); c.bezierCurveTo(340, 110, 172, 110, 165, 200); c.fill();
  c.fillStyle = '#6a4426'; c.beginPath(); c.moveTo(140, 260); c.bezierCurveTo(120, 60, 400, 60, 372, 260); c.bezierCurveTo(350, 170, 300, 150, 250, 175); c.bezierCurveTo(200, 160, 165, 190, 140, 260); c.fill();
  for (const s of [-1, 1]) {
    el(256 + s * 40, 245, 17, 10, '#fff'); el(256 + s * 40, 245, 8, 8, '#4a6a8a'); el(256 + s * 40, 245, 4, 4, '#111');
    c.strokeStyle = '#4a2e18'; c.lineWidth = 8; c.beginPath(); c.moveTo(256 + s * 18, 222); c.quadraticCurveTo(256 + s * 42, 208, 256 + s * 64, 222); c.stroke();
  }
  c.strokeStyle = '#a8744e'; c.lineWidth = 5; c.beginPath(); c.moveTo(258, 250); c.lineTo(250, 295); c.lineTo(264, 298); c.stroke();
  el(256, 330, 22, 14, '#6a2a24');
  c.globalAlpha = 0.35; c.fillStyle = '#3a6a80'; c.fillRect(0, 0, w, h); c.globalAlpha = 0.25; c.strokeStyle = '#fff'; c.lineWidth = 3;
  for (let i = 1; i < 6; i++) { c.beginPath(); c.arc(256, 256, i * 45, 0, 6.3); c.stroke(); }
});
