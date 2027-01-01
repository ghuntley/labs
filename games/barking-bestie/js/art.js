// Canvas helpers shared by every painter.
export const TAU = Math.PI * 2;
export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };

const cache = new Map();
export function rgb(hex) {
  let v = cache.get(hex); if (v) return v;
  let h = hex.slice(1); if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
  const n = parseInt(h, 16); v = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; cache.set(hex, v); return v;
}
export function mix(a, b, t) {
  const k = a + b + t; let v = cache.get(k); if (v) return v;
  const A = rgb(a), B = rgb(b); v = '#' + A.map((x, i) => Math.round(x + (B[i] - x) * t).toString(16).padStart(2, '0')).join('');
  if (cache.size > 4000) cache.clear(); cache.set(k, v); return v;
}
export const lite = (c, t = 0.25) => mix(c, '#fff6e0', t);
export const dark = (c, t = 0.3) => mix(c, '#1a0c24', t);
export const rgba = (c, a) => { const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${a})`; };

export function lin(x, x0, y0, x1, y1, ...stops) {
  const g = x.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s)));
  return g;
}
export function rad(x, cx, cy, r0, r1, ...stops) {
  const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1);
  stops.forEach((s, i) => (Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s)));
  return g;
}
export function ell(x, cx, cy, rx, ry, rot = 0) { x.beginPath(); x.ellipse(cx, cy, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU); }
export function circ(x, cx, cy, r) { x.beginPath(); x.arc(cx, cy, Math.max(0.01, r), 0, TAU); }
export function rr(x, X, Y, w, h, r) { x.beginPath(); x.roundRect ? x.roundRect(X, Y, w, h, r) : x.rect(X, Y, w, h); }
export function poly(x, pts) { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.closePath(); }
// Smooth closed blob through points.
export function blob(x, p, close = true) {
  const n = p.length / 2; x.beginPath();
  const P = i => { const j = close ? (i + n) % n : Math.max(0, Math.min(n - 1, i)); return [p[j * 2], p[j * 2 + 1]]; };
  if (close) { const a = P(0), b = P(1); x.moveTo((a[0] + b[0]) / 2, (a[1] + b[1]) / 2); for (let i = 1; i <= n; i++) { const c = P(i), d = P(i + 1); x.quadraticCurveTo(c[0], c[1], (c[0] + d[0]) / 2, (c[1] + d[1]) / 2); } x.closePath(); }
  else { x.moveTo(p[0], p[1]); for (let i = 1; i < n - 1; i++) { const c = P(i), d = P(i + 1); x.quadraticCurveTo(c[0], c[1], (c[0] + d[0]) / 2, (c[1] + d[1]) / 2); } x.lineTo(p[p.length - 2], p[p.length - 1]); }
}
export const INK = '#1c0f1e';
export function ink(x, fill, w = 3, stroke = INK) { if (fill) { x.fillStyle = fill; x.fill(); } if (w) { x.lineWidth = w; x.strokeStyle = stroke; x.lineJoin = 'round'; x.lineCap = 'round'; x.stroke(); } }
export function line(x, pts, col, w) { x.beginPath(); x.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) x.lineTo(pts[i], pts[i + 1]); x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke(); }
export function curve(x, pts, col, w) { blob(x, pts, false); x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.lineJoin = 'round'; x.stroke(); }
// A limb: outlined thick stroke.
export function limb(x, pts, col, w, o = 3) { curve(x, pts, INK, w + o * 2); curve(x, pts, col, w); }

// Tapered tube along a polyline, for tails.
export function tube(x, pts, w0, w1) {
  const n = pts.length / 2, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1), b = Math.min(n - 1, i + 1);
    let dx = pts[b * 2] - pts[a * 2], dy = pts[b * 2 + 1] - pts[a * 2 + 1]; const d = Math.hypot(dx, dy) || 1; dx /= d; dy /= d;
    const w = (w0 + (w1 - w0) * (i / (n - 1))) / 2;
    L.push(pts[i * 2] - dy * w, pts[i * 2 + 1] + dx * w); R.unshift(pts[i * 2] + dy * w, pts[i * 2 + 1] - dx * w);
  }
  blob(x, [...L, ...R]);
}

const glows = new Map();
export function glowSprite(col) {
  let c = glows.get(col); if (c) return c;
  c = mk(64, 64); const x = c.getContext('2d');
  x.fillStyle = rad(x, 32, 32, 0, 32, [0, rgba(col, 1)], [0.25, rgba(col, 0.55)], [0.6, rgba(col, 0.15)], [1, rgba(col, 0)]); x.fillRect(0, 0, 64, 64);
  glows.set(col, c); return c;
}
export function glow(x, cx, cy, r, col, a = 1) {
  if (a <= 0.01 || r <= 0) return;
  const op = x.globalCompositeOperation, ga = x.globalAlpha;
  x.globalCompositeOperation = 'lighter'; x.globalAlpha = ga * Math.min(1, a);
  x.drawImage(glowSprite(col), cx - r, cy - r, r * 2, r * 2);
  x.globalCompositeOperation = op; x.globalAlpha = ga;
}
