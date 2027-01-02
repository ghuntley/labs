// Pictures painted in code: emblems, old masters in the gallery and the view from a ward window.
import * as THREE from './three.js';
import { rng, hashStr } from '../util.js';

const cache = new Map();
function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; }
function texture(c) { const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
const grad = (g, y0, y1, ...stops) => { const l = g.createLinearGradient(0, y0, 0, y1); stops.forEach((s, i) => l.addColorStop(i / (stops.length - 1), s)); return l; };
const blob = (g, x, y, r, c, a = 1) => { const l = g.createRadialGradient(x, y, 0, x, y, r); l.addColorStop(0, c); l.addColorStop(1, 'rgba(0,0,0,0)'); g.globalAlpha = a; g.fillStyle = l; g.fillRect(x - r, y - r, r * 2, r * 2); g.globalAlpha = 1; };
const ell = (g, x, y, rx, ry, c, rot = 0) => { g.fillStyle = c; g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, 7); g.fill(); };

// Breaks a flat composition into brush strokes and ages it.
function varnish(c, g, r, n = 5000) {
  const w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data;
  g.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const x = r() * w | 0, y = r() * h | 0, o = (y * w + x) * 4, k = 0.9 + r() * 0.2, a = r() * 3.14, l = 3 + r() * 8;
    g.strokeStyle = `rgba(${d[o] * k},${d[o + 1] * k},${d[o + 2] * k},.5)`; g.lineWidth = 2 + r() * 4;
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l * 0.6); g.stroke();
  }
  const v = g.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, w * 0.75); v.addColorStop(0, 'rgba(60,40,10,0)'); v.addColorStop(1, 'rgba(30,18,5,.6)'); g.fillStyle = v; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(120,80,20,.12)'; g.fillRect(0, 0, w, h);
}
function hills(g, w, h, y, amp, c, r, f = 0.01) {
  const p = r() * 9; g.fillStyle = c; g.beginPath(); g.moveTo(0, h);
  for (let x = 0; x <= w; x += 8) g.lineTo(x, y + Math.sin(x * f + p) * amp + Math.sin(x * f * 2.7 + p * 2) * amp * 0.4);
  g.lineTo(w, h); g.fill();
}
function tree(g, x, y, s, r, c = '#2a3018') {
  g.fillStyle = '#2a1c10'; g.fillRect(x - 4 * s, y - 60 * s, 8 * s, 60 * s);
  for (let i = 0; i < 26; i++) ell(g, x + r.range(-35, 35) * s, y - 80 * s + r.range(-30, 20) * s, 18 * s, 14 * s, c);
  for (let i = 0; i < 10; i++) ell(g, x - 12 * s + r.range(-20, 20) * s, y - 95 * s + r.range(-15, 10) * s, 10 * s, 7 * s, 'rgba(150,140,70,.35)');
}
function face(g, x, y, s, { skin = '#d8b088', shade = '#8a6040', hair = '#2a1a10', dress = '#1c1814', smile = 0.3, long = false, ruff = false } = {}) {
  if (long) { g.fillStyle = hair; g.beginPath(); g.ellipse(x, y + 20 * s, 62 * s, 95 * s, 0, 0, 7); g.fill(); g.fillRect(x - 62 * s, y + 20 * s, 124 * s, 90 * s); }
  g.fillStyle = dress; g.beginPath(); g.moveTo(x - 130 * s, y + 260 * s); g.quadraticCurveTo(x - 120 * s, y + 90 * s, x, y + 80 * s); g.quadraticCurveTo(x + 120 * s, y + 90 * s, x + 130 * s, y + 260 * s); g.fill();
  g.fillStyle = shade; g.fillRect(x - 16 * s, y + 30 * s, 32 * s, 60 * s);
  if (long) ell(g, x, y + 100 * s, 60 * s, 26 * s, skin);
  if (ruff) for (let i = 0; i < 18; i++) { const a = i / 18 * 6.283; ell(g, x + Math.cos(a) * 50 * s, y + 72 * s + Math.sin(a) * 14 * s, 16 * s, 12 * s, i % 2 ? '#e8e0d0' : '#c8c0b0'); }
  const l = g.createRadialGradient(x - 14 * s, y - 10 * s, 4, x, y, 60 * s); l.addColorStop(0, skin); l.addColorStop(1, shade);
  ell(g, x, y, 38 * s, 50 * s, l);
  g.fillStyle = hair; g.beginPath(); g.ellipse(x, y - 18 * s, 44 * s, 42 * s, 0, Math.PI * 1.02, Math.PI * 1.98); g.quadraticCurveTo(x, y - 50 * s, x - 44 * s, y - 20 * s); g.fill();
  for (const k of [-1, 1]) { blob(g, x + k * 15 * s, y - 6 * s, 13 * s, 'rgba(70,40,20,.6)'); ell(g, x + k * 15 * s, y - 5 * s, 7 * s, 3.2 * s, '#e8dcc8'); ell(g, x + k * 14 * s, y - 5 * s, 3 * s, 3 * s, '#2a1a10'); }
  g.strokeStyle = 'rgba(90,55,30,.5)'; g.lineWidth = 2.5 * s; g.beginPath(); g.moveTo(x + 3 * s, y - 4 * s); g.quadraticCurveTo(x + 8 * s, y + 12 * s, x + 1 * s, y + 14 * s); g.stroke();
  g.strokeStyle = 'rgba(110,50,35,.7)'; g.lineWidth = 3 * s; g.beginPath(); g.moveTo(x - 12 * s, y + 25 * s - smile * 6 * s); g.quadraticCurveTo(x, y + 28 * s + smile * 6 * s, x + 12 * s, y + 25 * s - smile * 6 * s); g.stroke();
  blob(g, x - 18 * s, y + 12 * s, 14 * s, 'rgba(200,90,70,.25)');
}

const ART = {
  insignia(g, w, h, r) { // a sword and a star
    g.fillStyle = '#060c18'; g.fillRect(0, 0, w, h); blob(g, w / 2, h / 2, w / 2, '#1a3a70');
    g.strokeStyle = '#e0c070'; g.lineWidth = 8; g.beginPath(); g.arc(w / 2, h / 2, w * 0.42, 0, 7); g.stroke(); g.lineWidth = 2; g.beginPath(); g.arc(w / 2, h / 2, w * 0.38, 0, 7); g.stroke();
    g.strokeStyle = '#80b8ff'; g.lineWidth = 4; for (const a of [-0.5, 0.5]) { g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.34, w * 0.11, a, 0, 7); g.stroke(); }
    g.fillStyle = '#e8eef8'; g.beginPath(); g.moveTo(w / 2, h * 0.14); g.lineTo(w / 2 + 16, h * 0.24); g.lineTo(w / 2 + 12, h * 0.7); g.lineTo(w / 2 - 12, h * 0.7); g.lineTo(w / 2 - 16, h * 0.24); g.fill();
    g.fillStyle = '#e0c070'; g.fillRect(w / 2 - 60, h * 0.7, 120, 14); g.fillRect(w / 2 - 8, h * 0.7, 16, 70);
    g.fillStyle = '#ff5040'; g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * Math.PI / 5 - Math.PI / 2, q = i % 2 ? 22 : 55; g.lineTo(w / 2 + Math.cos(a) * q, h * 0.42 + Math.sin(a) * q); } g.fill();
    for (let i = 0; i < 40; i++) ell(g, r() * w, r() * h, 1.5, 1.5, '#fff');
  },
  emblem(g, w, h) { // a polar map inside a wreath
    g.clearRect(0, 0, w, h); g.fillStyle = '#3a78c0'; g.beginPath(); g.arc(w / 2, h / 2, w * 0.48, 0, 7); g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 5;
    for (let i = 1; i <= 4; i++) { g.beginPath(); g.arc(w / 2, h * 0.46, i * 32, 0, 7); g.stroke(); }
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; g.beginPath(); g.moveTo(w / 2, h * 0.46); g.lineTo(w / 2 + Math.cos(a) * 128, h * 0.46 + Math.sin(a) * 128); g.stroke(); }
    const r = rng(4); for (let i = 0; i < 40; i++) { const a = [0.3, 1.8, 2.6, 4.2, 5.2][i % 5] + r.range(-0.3, 0.3), d = r.range(40, 110); ell(g, w / 2 + Math.cos(a) * d, h * 0.46 + Math.sin(a) * d, 14, 10, '#fff', a); }
    for (const s of [-1, 1]) for (let i = 0; i < 12; i++) { const a = Math.PI / 2 + s * (0.15 + i * 0.2); ell(g, w / 2 + Math.cos(a) * 165, h * 0.46 + Math.sin(a) * 165, 20, 8, '#fff', a + Math.PI / 2 + s * 0.5); }
  },
  land(g, w, h, r) { g.fillStyle = grad(g, 0, h * 0.6, '#5a7088', '#c8b890', '#e8c890'); g.fillRect(0, 0, w, h); for (let i = 0; i < 20; i++) blob(g, r() * w, r() * h * 0.35, 60, 'rgba(255,245,225,.5)'); hills(g, w, h, h * 0.5, 20, '#7a8090', r); hills(g, w, h, h * 0.6, 15, '#6a6a40', r); hills(g, w, h, h * 0.75, 20, '#4a4a24', r); g.fillStyle = '#a8b0b0'; g.beginPath(); g.moveTo(w * 0.5, h * 0.62); g.bezierCurveTo(w * 0.3, h * 0.75, w * 0.7, h * 0.85, w * 0.4, h); g.lineTo(w * 0.65, h); g.bezierCurveTo(w * 0.8, h * 0.85, w * 0.45, h * 0.75, w * 0.52, h * 0.62); g.fill(); tree(g, w * 0.15, h * 0.9, 1.8, r); tree(g, w * 0.85, h * 0.85, 1.2, r); },
  land2(g, w, h, r) { g.fillStyle = grad(g, 0, h * 0.6, '#3a4a60', '#d89050', '#f0c070'); g.fillRect(0, 0, w, h); blob(g, w * 0.5, h * 0.5, 160, 'rgba(255,230,160,.9)'); g.fillStyle = grad(g, h * 0.55, h, '#c89050', '#3a3028'); g.fillRect(0, h * 0.55, w, h); for (let i = 0; i < 60; i++) { g.fillStyle = 'rgba(255,220,150,.4)'; g.fillRect(w * 0.5 + r.range(-60, 40), h * 0.56 + r() * h * 0.4, 30, 3); } for (const s of [0.1, 0.78]) { g.fillStyle = '#4a3828'; g.fillRect(w * s, h * 0.25, 70, h * 0.45); for (let i = 0; i < 4; i++) { g.fillStyle = '#8a6a48'; g.fillRect(w * s + i * 18, h * 0.3, 8, h * 0.4); } g.fillStyle = '#3a2a20'; g.beginPath(); g.moveTo(w * s - 10, h * 0.26); g.lineTo(w * s + 35, h * 0.18); g.lineTo(w * s + 80, h * 0.26); g.fill(); } },
  sea(g, w, h, r) { g.fillStyle = grad(g, 0, h * 0.6, '#2a3038', '#707880', '#a8a090'); g.fillRect(0, 0, w, h); for (let i = 0; i < 30; i++) blob(g, r() * w, r() * h * 0.4, 80, 'rgba(30,35,40,.5)'); g.fillStyle = grad(g, h * 0.55, h, '#4a5a58', '#141c1c'); g.fillRect(0, h * 0.55, w, h); for (let i = 0; i < 80; i++) { g.strokeStyle = 'rgba(200,210,200,.35)'; g.lineWidth = 3; const x = r() * w, y = h * 0.58 + r() * h * 0.4; g.beginPath(); g.arc(x, y, 20, 3.6, 5.8); g.stroke(); } g.save(); g.translate(w * 0.5, h * 0.62); g.rotate(-0.15); g.fillStyle = '#20160e'; g.beginPath(); g.moveTo(-90, 0); g.lineTo(90, 0); g.lineTo(60, 35); g.lineTo(-70, 35); g.fill(); for (const x of [-40, 10, 55]) { g.fillRect(x, -150, 5, 150); for (let j = 0; j < 3; j++) { g.fillStyle = '#d8ccb0'; g.beginPath(); g.moveTo(x - 25, -140 + j * 42); g.quadraticCurveTo(x + 10, -150 + j * 42, x + 30, -140 + j * 42); g.lineTo(x + 32, -104 + j * 42); g.quadraticCurveTo(x, -96 + j * 42, x - 28, -104 + j * 42); g.fill(); g.fillStyle = '#20160e'; } } g.restore(); },
  still(g, w, h, r) { g.fillStyle = '#1a140c'; g.fillRect(0, 0, w, h); blob(g, w * 0.4, h * 0.4, 260, 'rgba(110,80,50,.7)'); g.fillStyle = '#4a3020'; g.fillRect(0, h * 0.72, w, h); g.fillStyle = '#d8d0c0'; g.fillRect(w * 0.15, h * 0.7, w * 0.5, 40); ell(g, w * 0.45, h * 0.72, 120, 22, '#8a8c90'); for (const [x, y, c] of [[0.36, 0.66, '#c8a020'], [0.45, 0.64, '#a02018'], [0.54, 0.67, '#d08020'], [0.42, 0.58, '#7a8a30']]) { ell(g, w * x, h * y, 28, 26, c); blob(g, w * x - 8, h * y - 10, 14, 'rgba(255,255,230,.7)'); } for (let i = 0; i < 20; i++) ell(g, w * 0.6 + r.range(-20, 20), h * 0.7 + r.range(-10, 40), 9, 9, '#3a1a40'); g.fillStyle = 'rgba(180,200,190,.5)'; g.fillRect(w * 0.72, h * 0.35, 50, 90); g.fillRect(w * 0.72 + 22, h * 0.35 + 90, 6, 50); ell(g, w * 0.72 + 25, h * 0.35 + 140, 25, 6, 'rgba(180,200,190,.6)'); g.fillStyle = '#601010'; g.fillRect(w * 0.72 + 4, h * 0.35 + 40, 42, 48); },
  portrait(g, w, h) { g.fillStyle = '#1c1610'; g.fillRect(0, 0, w, h); blob(g, w * 0.45, h * 0.4, 240, 'rgba(120,90,60,.8)'); face(g, w / 2, h * 0.4, 1.3, { ruff: true, dress: '#141210', smile: 0 }); ell(g, w / 2, h * 0.4 - 62, 110, 18, '#0c0a08'); g.fillStyle = '#0c0a08'; g.fillRect(w / 2 - 55, h * 0.4 - 130, 110, 70); },
  portrait2(g, w, h) { g.fillStyle = grad(g, 0, h, '#5a1a14', '#2a0c0a'); g.fillRect(0, 0, w, h); for (let i = 0; i < 8; i++) { g.fillStyle = 'rgba(0,0,0,.2)'; g.fillRect(i * 70, 0, 30, h); } face(g, w / 2, h * 0.42, 1.3, { long: true, hair: '#6a4a20', dress: '#2a4a6a', smile: 0.4, skin: '#ecc8a8' }); for (let i = 0; i < 12; i++) ell(g, w / 2 - 40 + i * 7.3, h * 0.42 + 112 + Math.sin(i / 11 * 3.14) * 18, 4, 4, '#f0ece0'); },
  mona(g, w, h, r) {
    g.fillStyle = grad(g, 0, h, '#8a9a78', '#a8a070', '#4a4028'); g.fillRect(0, 0, w, h);
    hills(g, w, h, h * 0.3, 25, '#6a8078', r, 0.03); hills(g, w, h, h * 0.42, 15, '#6a6038', r, 0.02);
    g.strokeStyle = '#a89868'; g.lineWidth = 8; g.beginPath(); g.moveTo(0, h * 0.5); g.bezierCurveTo(80, h * 0.45, 20, h * 0.6, 120, h * 0.6); g.stroke();
    g.fillStyle = '#2a2418'; g.fillRect(0, h * 0.58, w, 20);
    face(g, w / 2, h * 0.36, 1.5, { long: true, hair: '#2a1c10', dress: '#2c2618', skin: '#d8b070', shade: '#7a5a30', smile: 0.5 });
    ell(g, w / 2 + 10, h * 0.88, 90, 30, '#3a3020', -0.1); ell(g, w / 2 + 20, h * 0.86, 50, 16, '#c8a068', -0.15); ell(g, w / 2 - 10, h * 0.9, 45, 14, '#b89058', 0.1);
  },
  mural(g, w, h, r) {
    g.fillStyle = '#c8a878'; g.fillRect(0, 0, w, h); g.fillStyle = '#2a5a8a'; g.fillRect(0, 0, w, 24); g.fillRect(0, h - 24, w, 24);
    for (let i = 0; i < 6; i++) {
      const x = 90 + i * 160, y = 110;
      ell(g, x, y, 22, 26, '#a85a30'); g.fillStyle = '#1a1a20'; g.fillRect(x - 26, y - 30, 40, 60); ell(g, x + 6, y, 18, 22, '#a85a30'); ell(g, x + 12, y - 4, 5, 3, '#fff');
      g.fillStyle = '#a85a30'; g.fillRect(x - 30, y + 30, 60, 90); g.fillRect(x - 20, y + 120, 14, 110); g.fillRect(x + 8, y + 120, 14, 110); g.fillRect(x + 25, y + 40, 50, 12);
      g.fillStyle = '#f0e8d8'; g.fillRect(x - 32, y + 110, 64, 60); g.fillStyle = '#2a6a8a'; g.fillRect(x - 30, y + 30, 60, 14);
      for (let j = 0; j < 10; j++) { g.fillStyle = ['#2a5a8a', '#8a3020', '#2a2a20'][j % 3]; g.fillRect(x + 50 + (j % 2) * 22, 60 + Math.floor(j / 2) * 50, 14, 14 + r() * 16); }
    }
  },
};

export function picture(kind) {
  if (cache.has(kind)) return cache.get(kind);
  const [w, h] = kind === 'insignia' || kind === 'emblem' ? [512, 512] : kind === 'mona' ? [384, 552] : kind === 'mural' ? [1000, 480] : [560, 400];
  const [c, g] = canvas(w, h), r = rng(hashStr(kind));
  (ART[kind] || ART.land)(g, w, h, r);
  if (kind !== 'insignia' && kind !== 'emblem') varnish(c, g, r, kind === 'mural' ? 2500 : 5000);
  const t = texture(c); cache.set(kind, t); return t;
}

// The underground forest city seen through glass.
export function cityView() {
  if (cache.has('city')) return cache.get('city');
  const w = 1024, h = 512, [c, g] = canvas(w, h), r = rng(77);
  g.fillStyle = grad(g, 0, h, '#3a78c8', '#9cc8ec', '#d8ecf4'); g.fillRect(0, 0, w, h);
  for (let i = 0; i < 30; i++) blob(g, r() * w, r() * 200, 70, 'rgba(255,255,255,.35)');
  for (let layer = 0; layer < 3; layer++) for (let i = 0; i < 7; i++) {
    const x = r() * w, s = 0.5 + layer * 0.45, top = h * (0.55 - layer * 0.15) - r() * 80, col = ['#8aa8c0', '#6a7a80', '#4a3c34'][layer];
    g.strokeStyle = col; g.lineCap = 'round';
    const branch = (x, y, a, l, wd, n) => { const x2 = x + Math.cos(a) * l, y2 = y + Math.sin(a) * l; g.lineWidth = wd; g.beginPath(); g.moveTo(x, y); g.lineTo(x2, y2); g.stroke(); if (n) for (let k = 0; k < 3; k++) branch(x2, y2, a + r.range(-0.9, 0.9), l * 0.7, wd * 0.6, n - 1); else for (let k = 0; k < 5; k++) ell(g, x2 + r.range(-20, 20) * s, y2 + r.range(0, 25) * s, 5 * s, 10 * s, ['rgba(220,240,255,.8)', 'rgba(255,230,170,.8)', 'rgba(160,230,220,.8)'][k % 3]); };
    branch(x, h, -Math.PI / 2, (h - top) * 0.6, 26 * s, 3);
  }
  for (let i = 0; i < 4; i++) for (let j = 0; j < 60; j++) { const x = j * 18, y = 180 + i * 60 + Math.sin(j * 0.1 + i) * 20; ell(g, x, y, 4, 1.6, ['#fff', '#ffd890', '#ff9070', '#a0e0ff'][i]); }
  g.fillStyle = grad(g, h * 0.8, h, 'rgba(80,130,70,0)', '#4a7a40'); g.fillRect(0, h * 0.8, w, h);
  const t = texture(c); t.wrapS = THREE.RepeatWrapping; cache.set('city', t); return t;
}
