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
