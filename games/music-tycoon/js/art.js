// Canvas drawing helpers.
export const TAU = Math.PI * 2;
const rgbCache = new Map();
export function rgb(c) {
  let v = rgbCache.get(c);
  if (v) return v;
  if (c[0] === '#') { const h = c.length === 4 ? c.slice(1).replace(/./g, '$&$&') : c.slice(1, 7); v = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16)); }
  else v = c.match(/[\d.]+/g).slice(0, 3).map(Number);
  rgbCache.set(c, v); return v;
}
export const css = (r, g, b, a = 1) => `rgba(${r | 0},${g | 0},${b | 0},${a})`;
export const alpha = (c, a) => { const [r, g, b] = rgb(c); return css(r, g, b, a); };
export function mix(a, b, t) { const A = rgb(a), B = rgb(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); }
// Shading leans shadows toward violet and lights toward warm cream.
export const dark = (c, t = 0.25) => mix(c, '#1c1030', t);
export const light = (c, t = 0.25) => mix(c, '#fff4dc', t);

export function rr(c, x, y, w, h, r = 8) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
export function box(c, x, y, w, h, r, fill) { rr(c, x, y, w, h, r); c.fillStyle = fill; c.fill(); }
export function rect(c, x, y, w, h, fill) { c.fillStyle = fill; c.fillRect(x, y, w, h); }
export function circ(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); c.fillStyle = fill; c.fill(); }
export function ell(c, x, y, rx, ry, fill, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); c.fillStyle = fill; c.fill(); }
export function poly(c, pts, fill) { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.closePath(); c.fillStyle = fill; c.fill(); }
export function line(c, pts, stroke, w = 2, cap = 'round') { c.beginPath(); c.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]); c.strokeStyle = stroke; c.lineWidth = w; c.lineCap = cap; c.lineJoin = 'round'; c.stroke(); }
export function curve(c, x0, y0, cx, cy, x1, y1, stroke, w = 2) { c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1); c.strokeStyle = stroke; c.lineWidth = w; c.lineCap = 'round'; c.stroke(); }
export function lg(c, x0, y0, x1, y1, ...stops) { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s)); return g; }
export function rg(c, x, y, r0, r1, ...stops) { const g = c.createRadialGradient(x, y, r0, x, y, r1); stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s)); return g; }
export function glow(c, x, y, r, col, a = 0.5) {
  if (a <= 0.003 || r <= 0) return;
  const o = c.globalCompositeOperation; c.globalCompositeOperation = 'lighter';
  c.fillStyle = rg(c, x, y, 0, r, [0, alpha(col, a)], [0.4, alpha(col, a * 0.4)], [1, alpha(col, 0)]);
  c.fillRect(x - r, y - r, r * 2, r * 2); c.globalCompositeOperation = o;
}
export function shadow(c, x, y, rx, ry, a = 0.35) {
  c.save(); c.translate(x, y); c.scale(1, ry / rx);
  c.fillStyle = rg(c, 0, 0, 0, rx, [0, `rgba(20,8,30,${a})`], [0.6, `rgba(20,8,30,${a * 0.6})`], [1, 'rgba(20,8,30,0)']);
  c.fillRect(-rx, -rx, rx * 2, rx * 2); c.restore();
}
export function star(c, x, y, r, n = 5, inner = 0.45, rot = -Math.PI / 2, fill) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) { const a = rot + i * Math.PI / n, q = i % 2 ? r * inner : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); }
  c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); }
}
export function text(c, s, x, y, size, fill, { font = 'Outfit', weight = 700, align = 'center', base = 'middle', max, stroke, sw = 4 } = {}) {
  c.font = `${weight} ${size}px ${font}, system-ui, sans-serif`; c.textAlign = align; c.textBaseline = base;
  if (stroke) { c.lineJoin = 'round'; c.strokeStyle = stroke; c.lineWidth = sw; max ? c.strokeText(s, x, y, max) : c.strokeText(s, x, y); }
  c.fillStyle = fill; max ? c.fillText(s, x, y, max) : c.fillText(s, x, y);
}
export function note(c, x, y, s, fill, dbl = false) {
  c.save(); c.translate(x, y); c.scale(s / 20, s / 20); c.fillStyle = fill; c.strokeStyle = fill;
  ell(c, -4, 8, 6, 4.6, fill, -0.35); c.fillRect(0, -12, 2.6, 20);
  if (dbl) { ell(c, 12, 5, 6, 4.6, fill, -0.35); c.fillRect(16, -15, 2.6, 20); poly(c, [0, -12, 18.6, -15, 18.6, -10, 0, -7], fill); }
  else { c.beginPath(); c.moveTo(2, -12); c.quadraticCurveTo(12, -8, 10, 2); c.quadraticCurveTo(9, -5, 2, -6); c.fill(); }
  c.restore();
}
export function canvas(w, h) { const k = document.createElement('canvas'); k.width = Math.max(1, Math.ceil(w)); k.height = Math.max(1, Math.ceil(h)); return k; }
export const ease = { out: t => 1 - (1 - t) ** 3, inOut: t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2), back: t => 1 + 2.7 * (t - 1) ** 3 + 1.7 * (t - 1) ** 2 };

// A vinyl record seen face on.
export function disc(c, x, y, r, label = '#e8453c', rot = 0, body = '#17131c') {
  circ(c, x, y, r, body);
  c.strokeStyle = 'rgba(255,255,255,0.07)'; c.lineWidth = Math.max(0.5, r * 0.02);
  for (let k = 0.45; k < 0.95; k += 0.1) { c.beginPath(); c.arc(x, y, r * k, 0, TAU); c.stroke(); }
  c.fillStyle = 'rgba(255,255,255,0.10)';
  for (const a of [0.6, 0.6 + Math.PI]) { c.beginPath(); c.moveTo(x, y); c.arc(x, y, r * 0.97, a, a + 0.5); c.fill(); }
  circ(c, x, y, r * 0.36, label);
  c.fillStyle = 'rgba(0,0,0,0.25)'; c.beginPath(); c.arc(x, y, r * 0.36, rot, rot + 1.2); c.lineTo(x, y); c.fill();
  circ(c, x, y, r * 0.06, '#f4ead8');
}
