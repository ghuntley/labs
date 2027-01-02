// Canvas-painted textures: signs, posters, paintings, stained glass, backdrops, rugs.
import * as THREE from '../../../vendor/three.module.min.js';
import { rng } from '../../../core/math.js';

export const TITLE = '"Royal", Georgia, "Times New Roman", serif';
export const BODY = '"Storybook", "Trebuchet MS", sans-serif';
let fontsReady;
export function fonts() { return (fontsReady ||= Promise.race([Promise.all([document.fonts?.load(`800 40px "Royal"`), document.fonts?.load(`700 40px "Storybook"`)]).catch(() => {}), new Promise(r => setTimeout(r, 1500))])); }

export function canvasTex(w, h, draw, o = {}) {
  const c = document.createElement('canvas'); c.width = Math.max(2, Math.round(w)); c.height = Math.max(2, Math.round(h));
  const x = c.getContext('2d'); draw(x, c.width, c.height, rng(o.seed || 11));
  const t = new THREE.CanvasTexture(c); t.colorSpace = o.linear ? THREE.NoColorSpace : THREE.SRGBColorSpace; t.anisotropy = 4;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}
// Packs many painted rectangles into one texture so signs share a draw call.
export class Atlas {
  constructor(size = 2048) { this.size = size; this.c = document.createElement('canvas'); this.c.width = this.c.height = size; this.x = this.c.getContext('2d'); this.cx = this.cy = this.row = 0; this.pad = 4; }
  // Returns a uv rect [u0,v0,u1,v1].
  add(w, h, draw, seed = 3) {
    w = Math.round(w); h = Math.round(h);
    if (this.cx + w + this.pad > this.size) { this.cx = 0; this.cy += this.row + this.pad; this.row = 0; }
    const X = this.cx, Y = this.cy, x = this.x; this.cx += w + this.pad; this.row = Math.max(this.row, h);
    x.save(); x.beginPath(); x.rect(X, Y, w, h); x.clip(); x.translate(X, Y); draw(x, w, h, rng(seed)); x.restore();
    const S = this.size; return [(X + 1) / S, 1 - (Y + h - 1) / S, (X + w - 1) / S, 1 - (Y + 1) / S];
  }
  texture() { if (!this.t) { this.t = new THREE.CanvasTexture(this.c); this.t.colorSpace = THREE.SRGBColorSpace; this.t.anisotropy = 4; } return this.t; }
}

// ---- drawing helpers
export function fit(x, text, cx, cy, maxW, size, o = {}) {
  const fam = o.font || TITLE, wt = o.weight || 800; let s = size;
  x.font = `${wt} ${s}px ${fam}`; const m = x.measureText(text).width; if (m > maxW) { s *= maxW / m; x.font = `${wt} ${s}px ${fam}`; }
  x.textAlign = o.align || 'center'; x.textBaseline = 'middle';
  if (o.stroke) { x.lineJoin = 'round'; x.lineWidth = o.sw || s * 0.14; x.strokeStyle = o.stroke; x.strokeText(text, cx, cy); }
  x.fillStyle = o.color || '#fff'; x.fillText(text, cx, cy); return s;
}
export function lines(x, text, cx, cy, maxW, size, o = {}) {
  const L = String(text).split('\n'), lh = size * (o.lh || 1.15);
  let s = size; x.font = `${o.weight || 800} ${s}px ${o.font || TITLE}`;
  const m = Math.max(...L.map(l => x.measureText(l).width)); if (m > maxW) s *= maxW / m;
  L.forEach((l, i) => fit(x, l, cx, cy + (i - (L.length - 1) / 2) * Math.min(lh, s * 1.2), maxW, s, o));
}
export function grime(x, w, h, r, n = 40, a = 0.08, col = '40,25,10') {
  for (let i = 0; i < n; i++) { const px = r() * w, py = r() * h, rad = (0.03 + r() * 0.15) * Math.max(w, h), g = x.createRadialGradient(px, py, 0, px, py, rad); g.addColorStop(0, `rgba(${col},${a * r()})`); g.addColorStop(1, `rgba(${col},0)`); x.fillStyle = g; x.fillRect(px - rad, py - rad, rad * 2, rad * 2); }
}
export function vignette(x, w, h, a = 0.5, col = '30,18,8') { const g = x.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.75); g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(1, `rgba(${col},${a})`); x.fillStyle = g; x.fillRect(0, 0, w, h); }
export function grad(x, w, h, stops, horiz) { const g = horiz ? x.createLinearGradient(0, 0, w, 0) : x.createLinearGradient(0, 0, 0, h); stops.forEach((s, i) => g.addColorStop(stops.length > 1 ? i / (stops.length - 1) : 0, s)); x.fillStyle = g; x.fillRect(0, 0, w, h); }
export const circ = (x, cx, cy, r, col) => { x.fillStyle = col; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
export const ell = (x, cx, cy, rx, ry, col, rot = 0) => { x.fillStyle = col; x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, 7); x.fill(); };
export function poly(x, pts, col) { x.fillStyle = col; x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); x.fill(); }
export function star(x, cx, cy, r, col, n = 5) { poly(x, Array.from({ length: n * 2 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / n, q = i % 2 ? r * 0.45 : r; return [cx + Math.cos(a) * q, cy + Math.sin(a) * q]; }), col); }
export function crownShape(x, cx, cy, s, col) { poly(x, [[cx - s, cy + s * 0.5], [cx - s * 1.1, cy - s * 0.5], [cx - s * 0.5, cy], [cx, cy - s * 0.7], [cx + s * 0.5, cy], [cx + s * 1.1, cy - s * 0.5], [cx + s, cy + s * 0.5]], col); }
export function heart(x, cx, cy, s, col) { x.fillStyle = col; x.beginPath(); x.moveTo(cx, cy + s); x.bezierCurveTo(cx - s * 1.6, cy - s * 0.1, cx - s * 0.7, cy - s * 1.3, cx, cy - s * 0.4); x.bezierCurveTo(cx + s * 0.7, cy - s * 1.3, cx + s * 1.6, cy - s * 0.1, cx, cy + s); x.fill(); }

// ---- ready-made painters
export const sign = (text, o = {}) => (x, w, h, r) => {
  x.fillStyle = o.bg || '#3a2414'; x.fillRect(0, 0, w, h);
  if (o.wood !== false) for (let i = 0; i < 18; i++) { x.fillStyle = `rgba(0,0,0,${0.04 + r() * 0.06})`; x.fillRect(0, r() * h, w, 1 + r() * 3); }
  grime(x, w, h, r, 14, 0.15);
  if (o.border !== false) { x.strokeStyle = o.border || o.fg || '#e8c060'; x.lineWidth = Math.max(2, h * 0.04); const m = h * 0.08; x.strokeRect(m, m, w - 2 * m, h - 2 * m); }
  lines(x, text, w / 2, h / 2 + h * 0.03, w * 0.84, h * (String(text).includes('\n') ? 0.34 : 0.56), { color: o.fg || '#f0d080', font: o.font, stroke: o.stroke });
};
// A simple storybook portrait bust. o: {bg, skin, hair, cloth, crown, style}
export const portrait = (o = {}) => (x, w, h, r) => {
  grad(x, w, h, o.bg || ['#5a4a3a', '#2a2018']);
  const skin = o.skin || '#e8b890', hair = o.hair || '#6a4020', cloth = o.cloth || '#7a2030', cx = w / 2, cy = h * 0.42, s = w * 0.17;
  if (o.long) ell(x, cx, cy + s * 0.6, s * 1.35, s * 1.9, hair);
  ell(x, cx, h * 1.02, w * 0.46, h * 0.36, cloth);
  if (o.ruff) ell(x, cx, cy + s * 1.45, s * 1.7, s * 0.45, '#f4f0e4');
  x.fillStyle = skin; x.fillRect(cx - s * 0.35, cy + s * 0.6, s * 0.7, s * 0.9);
  if (o.ogre) { for (const d of [-1, 1]) { ell(x, cx + d * s * 1.15, cy - s * 0.7, s * 0.4, s * 0.16, skin, -d * 0.6); } }
  ell(x, cx, cy, o.ogre ? s * 1.15 : s, s * 1.2, skin);
  if (o.updo) { ell(x, cx, cy - s * 1.1, s * 1.3, s * 1.1, hair); ell(x, cx, cy - s * 0.7, s * 1.15, s * 0.6, hair); }
  else if (!o.bald) { x.fillStyle = hair; x.beginPath(); x.ellipse(cx, cy - s * 0.35, s * 1.08, s * 1.0, 0, Math.PI * 0.95, Math.PI * 2.05); x.fill(); }
  if (o.beard) ell(x, cx, cy + s * 0.85, s * 0.8, s * 0.6, hair);
  if (o.glasses) { x.strokeStyle = '#c8a040'; x.lineWidth = s * 0.08; for (const d of [-1, 1]) { x.beginPath(); x.arc(cx + d * s * 0.38, cy, s * 0.26, 0, 7); x.stroke(); } }
  for (const d of [-1, 1]) { circ(x, cx + d * s * 0.38, cy, s * 0.1, '#2a1a10'); ell(x, cx + d * s * 0.55, cy + s * 0.4, s * 0.2, s * 0.12, 'rgba(230,100,100,0.35)'); }
  x.strokeStyle = '#8a3028'; x.lineWidth = s * 0.09; x.beginPath(); x.arc(cx, cy + s * 0.4, s * 0.3, 0.2, Math.PI - 0.2); x.stroke();
  if (o.crown) crownShape(x, cx, cy - s * (o.updo ? 2.1 : 1.25), s * 0.55, '#e8b830');
  if (o.frog) { x.fillStyle = (o.bg || ['#3a4a3a'])[0]; x.fillRect(0, 0, w, h); ell(x, cx, h, w * 0.45, h * 0.35, '#7a2030'); ell(x, cx, cy + s * 0.4, s * 1.6, s * 1.1, '#8a9a40'); for (const d of [-1, 1]) { circ(x, cx + d * s * 0.8, cy - s * 0.5, s * 0.5, '#8a9a40'); circ(x, cx + d * s * 0.8, cy - s * 0.5, s * 0.3, '#f0e8c0'); circ(x, cx + d * s * 0.8, cy - s * 0.5, s * 0.14, '#111'); } x.strokeStyle = '#3a4010'; x.lineWidth = s * 0.1; x.beginPath(); x.arc(cx, cy + s * 0.3, s, 0.3, Math.PI - 0.3); x.stroke(); crownShape(x, cx, cy - s * 1.1, s * 0.6, '#e8b830'); }
  grime(x, w, h, r, 20, 0.12); vignette(x, w, h, 0.6);
};
export const landscape = (o = {}) => (x, w, h, r) => {
  grad(x, w, h, o.sky || ['#6a9ac8', '#e8d8b0']);
  circ(x, w * 0.7, h * 0.3, h * 0.1, '#fff0c0');
  for (let k = 0; k < 3; k++) { x.fillStyle = (o.hills || ['#7a9a8a', '#5a8a50', '#3a6a30'])[k]; x.beginPath(); x.moveTo(0, h); const b = h * (0.55 + k * 0.13), ph = r() * 6; for (let i = 0; i <= 20; i++) x.lineTo(w * i / 20, b + Math.sin(i * 0.5 + ph) * h * 0.06); x.lineTo(w, h); x.fill(); }
  if (o.castle !== false) { const cx = w * 0.4, cy = h * 0.6; x.fillStyle = '#e8e0d0'; x.fillRect(cx - w * 0.08, cy - h * 0.15, w * 0.16, h * 0.18); for (const d of [-1, 0, 1]) { x.fillStyle = '#e8e0d0'; x.fillRect(cx + d * w * 0.07 - w * 0.02, cy - h * (d ? 0.22 : 0.3), w * 0.04, h * 0.2); poly(x, [[cx + d * w * 0.07 - w * 0.03, cy - h * (d ? 0.22 : 0.3)], [cx + d * w * 0.07, cy - h * (d ? 0.32 : 0.42)], [cx + d * w * 0.07 + w * 0.03, cy - h * (d ? 0.22 : 0.3)]], '#b04040'); } }
  vignette(x, w, h, 0.5);
};
export const stained = (o = {}) => (x, w, h, r) => {
  const pal = o.pal || ['#d8402a', '#f0a030', '#3a70c8', '#e8d060', '#c85a80', '#4a9a60'];
  x.fillStyle = pal[2]; x.fillRect(0, 0, w, h);
  const n = o.n || 6, cw = w / n;
  for (let j = -1; j < h / cw + 1; j++) for (let i = -1; i <= n; i++) { const cx = (i + (j % 2) * 0.5) * cw, cy = j * cw * 0.75; poly(x, [[cx, cy - cw * 0.75], [cx + cw / 2, cy], [cx, cy + cw * 0.75], [cx - cw / 2, cy]], r() < 0.7 ? pal[(j + 20) % 2 ? 2 : (o.alt ?? 2)] : pal[Math.floor(r() * pal.length)]); x.strokeStyle = '#1a1410'; x.lineWidth = Math.max(2, w / 90); x.stroke(); }
  if (o.motif !== false) {
    circ(x, w / 2, h * 0.42, w * 0.3, '#1a1410'); circ(x, w / 2, h * 0.42, w * 0.28, pal[1]);
    for (let i = 0; i < 8; i++) { const a = i / 8 * 6.283; ell(x, w / 2 + Math.cos(a) * w * 0.16, h * 0.42 + Math.sin(a) * w * 0.16, w * 0.09, w * 0.05, pal[i % 2 ? 0 : 4], a); }
    circ(x, w / 2, h * 0.42, w * 0.08, pal[3]);
    x.strokeStyle = '#1a1410'; x.lineWidth = w / 60; x.beginPath(); x.moveTo(w / 2, h * 0.42 + w * 0.3); x.lineTo(w / 2, h); x.stroke();
    for (const d of [-1, 1]) ell(x, w / 2 + d * w * 0.1, h * 0.8, w * 0.1, w * 0.04, pal[5], d * -0.5);
  }
  x.strokeStyle = pal[0]; x.lineWidth = w * 0.08; x.strokeRect(0, 0, w, h); x.strokeStyle = '#1a1410'; x.lineWidth = w / 50; x.strokeRect(w * 0.04, w * 0.04, w * 0.92, h - w * 0.08);
};
export const rug = (o = {}) => (x, w, h, r) => {
  const [a, b, c] = o.pal || ['#8a1e24', '#d8a840', '#2a3058'];
  x.fillStyle = a; x.fillRect(0, 0, w, h);
  const m = Math.min(w, h);
  x.strokeStyle = c; x.lineWidth = m * 0.08; x.strokeRect(m * 0.08, m * 0.08, w - m * 0.16, h - m * 0.16);
  x.strokeStyle = b; x.lineWidth = m * 0.015; for (const k of [0.03, 0.13, 0.16]) x.strokeRect(m * k, m * k, w - 2 * m * k, h - 2 * m * k);
  const n = Math.floor(w / (m * 0.08)); for (let i = 1; i < n; i++) for (const y of [m * 0.08, h - m * 0.08]) poly(x, [[i * w / n, y - m * 0.025], [i * w / n + m * 0.025, y], [i * w / n, y + m * 0.025], [i * w / n - m * 0.025, y]], b);
  const n2 = Math.floor(h / (m * 0.08)); for (let i = 1; i < n2; i++) for (const xx of [m * 0.08, w - m * 0.08]) poly(x, [[xx, i * h / n2 - m * 0.025], [xx + m * 0.025, i * h / n2], [xx, i * h / n2 + m * 0.025], [xx - m * 0.025, i * h / n2]], b);
  if (o.check) { x.fillStyle = a; x.fillRect(0, 0, w, h); const q = 10; x.fillStyle = b; x.globalAlpha = 0.5; for (let i = 0; i < q; i += 2) { x.fillRect(i * w / q, 0, w / q, h); x.fillRect(0, i * h / q, w, h / q); } x.globalAlpha = 1; }
  else { star(x, w / 2, h / 2, m * 0.28, c, 8); star(x, w / 2, h / 2, m * 0.2, b, 8); circ(x, w / 2, h / 2, m * 0.08, a); for (const [i, j] of [[0.27, 0.27], [0.73, 0.27], [0.27, 0.73], [0.73, 0.73]]) star(x, w * i, h * j, m * 0.06, b, 4); }
  grime(x, w, h, r, 30, 0.15);
};
export const banner = (o = {}) => (x, w, h, r) => {
  x.fillStyle = o.bg || '#8a1a24'; x.fillRect(0, 0, w, h);
  x.fillStyle = o.fg || '#e0b040'; x.fillRect(w * 0.06, 0, w * 0.05, h); x.fillRect(w * 0.89, 0, w * 0.05, h); x.fillRect(0, h * 0.04, w, h * 0.02);
  if (o.text) fit(x, o.text, w / 2, h * 0.45, w * 0.7, w * 0.7, { color: o.fg || '#e0b040' }); else { crownShape(x, w / 2, h * 0.36, w * 0.26, o.fg || '#e0b040'); star(x, w / 2, h * 0.62, w * 0.14, o.fg || '#e0b040'); }
  for (let i = 0; i < 6; i++) { const g = x.createLinearGradient(i * w / 6, 0, (i + 1) * w / 6, 0); g.addColorStop(0, 'rgba(0,0,0,0.18)'); g.addColorStop(0.5, 'rgba(255,255,255,0.06)'); g.addColorStop(1, 'rgba(0,0,0,0.18)'); x.fillStyle = g; x.fillRect(i * w / 6, 0, w / 6, h); }
  grime(x, w, h, r, 10, 0.12);
};
export const parchment = (title, body, o = {}) => (x, w, h, r) => {
  x.fillStyle = o.bg || '#e8d8b0'; x.fillRect(0, 0, w, h); grime(x, w, h, r, 30, 0.18, '120,80,30'); vignette(x, w, h, 0.35, '110,70,20');
  if (title) lines(x, title, w / 2, h * (o.ty || 0.14), w * 0.86, h * (o.ts || 0.11), { color: o.fg || '#3a2010' });
  if (body) lines(x, body, w / 2, h * (o.by || 0.6), w * 0.84, h * (o.bs || 0.07), { color: o.fg2 || '#3a2414', font: BODY, weight: 700, lh: 1.3 });
};
export const checker = (a, b, n = 8) => (x, w, h, r) => { for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { x.fillStyle = (i + j) % 2 ? a : b; x.fillRect(i * w / n, j * h / n, w / n + 1, h / n + 1); } grime(x, w, h, r, 40, 0.1); };
