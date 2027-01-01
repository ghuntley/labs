// Small canvas helpers shared by the scenery, the cast and the highway.
export const TAU = Math.PI * 2;
export const clamp = (v, a = 0, b = 1) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const easeOut = t => 1 - (1 - clamp(t)) ** 3;
export const easeBack = t => { t = clamp(t) - 1; return 1 + 2.7 * t * t * t + 1.7 * t * t; };
export const smooth = t => { t = clamp(t); return t * t * (3 - 2 * t); };

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
const rgbCache = new Map();
export function rgb(hex) {
  let v = rgbCache.get(hex);
  if (!v) { const n = parseInt(hex.slice(1), 16); v = [n >> 16, (n >> 8) & 255, n & 255]; rgbCache.set(hex, v); }
  return v;
}
export const rgba = (hex, a) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };
export function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
export function lin(g, x0, y0, x1, y1, ...stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  const n = stops.length;
  stops.forEach((s, i) => Array.isArray(s) ? gr.addColorStop(s[0], s[1]) : gr.addColorStop(n === 1 ? 0 : i / (n - 1), s));
  return gr;
}
export function rad(g, x, y, r0, r1, ...stops) {
  const gr = g.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach((s, i) => Array.isArray(s) ? gr.addColorStop(s[0], s[1]) : gr.addColorStop(i / (stops.length - 1), s));
  return gr;
}
export function circle(g, x, y, r, fill) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } }
export function ell(g, x, y, rx, ry, fill, rot = 0) { g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } }
export function poly(g, pts, fill, stroke, lw = 1) {
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath();
  if (fill) { g.fillStyle = fill; g.fill(); }
  if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
}
export function rrect(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath(); g.moveTo(x + r, y); g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r); g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r); g.closePath();
}
export function line(g, x0, y0, x1, y1, stroke, lw = 1) { g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.strokeStyle = stroke; g.lineWidth = lw; g.stroke(); }
// Smooth closed or open curve through points.
export function blob(g, pts, close = true, k = 1) {
  const n = pts.length / 2, P = i => { i = close ? (i + n) % n : clamp(i, 0, n - 1); return [pts[i * 2], pts[i * 2 + 1]]; };
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2), s = k / 6;
    g.bezierCurveTo(b[0] + (c[0] - a[0]) * s, b[1] + (c[1] - a[1]) * s, c[0] - (d[0] - b[0]) * s, c[1] - (d[1] - b[1]) * s, c[0], c[1]);
  }
  if (close) g.closePath();
}
// Tapered limb between two points.
export function limb(g, x0, y0, x1, y1, w0, w1, fill) {
  const a = Math.atan2(y1 - y0, x1 - x0);
  g.beginPath();
  g.arc(x0, y0, w0, a + Math.PI / 2, a + Math.PI * 1.5);
  g.arc(x1, y1, w1, a - Math.PI / 2, a + Math.PI / 2);
  g.closePath(); g.fillStyle = fill; g.fill();
}
// Two-bone IK. Returns the middle joint.
export function ik(x0, y0, x1, y1, l1, l2, bend = 1) {
  let dx = x1 - x0, dy = y1 - y0, d = Math.hypot(dx, dy) || 1;
  const max = (l1 + l2) * 0.999;
  if (d > max) d = max;
  d = Math.max(d, Math.abs(l1 - l2) + 0.01);
  const a = Math.atan2(dy, dx), c = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
  const b = a + Math.acos(c) * bend;
  return [x0 + Math.cos(b) * l1, y0 + Math.sin(b) * l1];
}

const glows = new Map();
export function glowSprite(color) {
  let c = glows.get(color);
  if (c) return c;
  c = canvas(128, 128); const g = c.getContext('2d');
  g.fillStyle = rad(g, 64, 64, 0, 64, [0, rgba(color, 1)], [0.15, rgba(color, 0.55)], [0.4, rgba(color, 0.18)], [1, rgba(color, 0)]);
  g.fillRect(0, 0, 128, 128);
  glows.set(color, c);
  return c;
}
export function glow(g, color, x, y, r, a = 1, sy = 1) {
  if (a <= 0.003 || r <= 0) return;
  const o = g.globalAlpha; g.globalAlpha = o * Math.min(1, a);
  g.drawImage(glowSprite(color), x - r, y - r * sy, r * 2, r * 2 * sy);
  g.globalAlpha = o;
}
const beams = new Map();
// A soft cone of light, apex at top centre.
export function beamSprite(color) {
  let c = beams.get(color);
  if (c) return c;
  c = canvas(128, 256); const g = c.getContext('2d');
  const img = g.createImageData(128, 256), [r, gg, b] = rgb(color);
  for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) {
    const v = y / 255, half = 0.06 + 0.94 * v, u = Math.abs(x - 63.5) / 63.5 / half;
    const a = u >= 1 ? 0 : (1 - u * u) ** 1.5 * (1 - v) ** 1.3 * Math.min(1, v * 30);
    const i = (y * 128 + x) * 4; img.data[i] = r; img.data[i + 1] = gg; img.data[i + 2] = b; img.data[i + 3] = a * 255;
  }
  g.putImageData(img, 0, 0);
  beams.set(color, c);
  return c;
}
export function beam(g, color, x, y, ang, len, wid, a) {
  if (a <= 0.003) return;
  g.save(); g.translate(x, y); g.rotate(ang); g.globalAlpha *= Math.min(1, a);
  g.drawImage(beamSprite(color), -wid / 2, 0, wid, len); g.restore();
}
export function star(g, x, y, r, n = 5, inner = 0.45, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) { const rr = i % 2 ? r * inner : r, a = rot + i * Math.PI / n; g.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); }
  g.closePath();
}
