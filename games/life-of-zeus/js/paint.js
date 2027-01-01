// Canvas helpers: colour, cached glows, shapes, lightning and lettering.
import { TAU, clamp, rng } from './util.js';

export const INK = '#170d14';
export const SERIF = 'Cinzel, "Trajan Pro", Georgia, serif';
export const SANS = 'Alegreya, "Gill Sans", "Trebuchet MS", sans-serif';

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}

const rgbCache = new Map();
export function rgb(hex) {
  let v = rgbCache.get(hex);
  if (!v) {
    let h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    const n = parseInt(h.slice(0, 6), 16);
    v = [(n >> 16) & 255, (n >> 8) & 255, n & 255];
    rgbCache.set(hex, v);
  }
  return v;
}
export const rgba = (hex, a) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };
const mixCache = new Map();
export function mix(a, b, t) {
  const q = Math.round(clamp(t, 0, 1) * 64), key = a + b + q;
  let v = mixCache.get(key);
  if (!v) {
    const A = rgb(a), B = rgb(b), k = q / 64;
    v = '#' + A.map((x, i) => Math.round(x + (B[i] - x) * k).toString(16).padStart(2, '0')).join('');
    if (mixCache.size > 4000) mixCache.clear();
    mixCache.set(key, v);
  }
  return v;
}
export const dark = (c, t = 0.3) => mix(c, '#1a0c24', t);
export const light = (c, t = 0.3) => mix(c, '#fff6e0', t);

export function lin(c, x0, y0, x1, y1, stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s));
  return g;
}
export function rad(c, x, y, r0, r1, stops) {
  const g = c.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach((s, i) => Array.isArray(s) ? g.addColorStop(s[0], s[1]) : g.addColorStop(i / (stops.length - 1), s));
  return g;
}

const glows = new Map();
export function glowSprite(col) {
  let s = glows.get(col);
  if (!s) {
    s = canvas(128, 128);
    const c = s.getContext('2d');
    c.fillStyle = rad(c, 64, 64, 0, 64, [[0, rgba(col, 1)], [0.18, rgba(col, 0.62)], [0.45, rgba(col, 0.2)], [1, rgba(col, 0)]]);
    c.fillRect(0, 0, 128, 128);
    glows.set(col, s);
  }
  return s;
}
export function glow(c, x, y, r, col, a = 1, sy = 1) {
  if (a <= 0.003 || r <= 0) return;
  const pa = c.globalAlpha, op = c.globalCompositeOperation;
  c.globalCompositeOperation = 'lighter'; c.globalAlpha = Math.min(1, pa * a);
  c.drawImage(glowSprite(col), x - r, y - r * sy, r * 2, r * 2 * sy);
  c.globalAlpha = pa; c.globalCompositeOperation = op;
}
const puffs = new Map();
export function puff(c, x, y, r, col, a = 1, sy = 1) {
  if (a <= 0.003 || r <= 0) return;
  let s = puffs.get(col);
  if (!s) {
    s = canvas(96, 96); const g = s.getContext('2d');
    g.fillStyle = rad(g, 48, 48, 0, 48, [[0, rgba(col, 1)], [0.5, rgba(col, 0.7)], [1, rgba(col, 0)]]);
    g.fillRect(0, 0, 96, 96); puffs.set(col, s);
  }
  const pa = c.globalAlpha; c.globalAlpha = Math.min(1, pa * a);
  c.drawImage(s, x - r, y - r * sy, r * 2, r * 2 * sy);
  c.globalAlpha = pa;
}

export function circle(c, x, y, r, fill) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } }
export function ellipse(c, x, y, rx, ry, fill, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); if (fill) { c.fillStyle = fill; c.fill(); } }
export function poly(c, pts, fill) {
  c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); }
}
// Smooth closed blob through points.
export function blob(c, pts, fill, k = 1) {
  const n = pts.length / 2;
  c.beginPath();
  const P = i => [pts[((i + n) % n) * 2], pts[((i + n) % n) * 2 + 1]];
  c.moveTo(pts[0], pts[1]);
  for (let i = 0; i < n; i++) {
    const a = P(i - 1), b = P(i), d = P(i + 1), e = P(i + 2), s = k / 6;
    c.bezierCurveTo(b[0] + (d[0] - a[0]) * s, b[1] + (d[1] - a[1]) * s, d[0] - (e[0] - b[0]) * s, d[1] - (e[1] - b[1]) * s, d[0], d[1]);
  }
  c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); }
}
export function rrect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}
export function line(c, x0, y0, x1, y1, col, w) { c.strokeStyle = col; c.lineWidth = w; c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1); c.stroke(); }

// Tapered limb between two points with round ends.
export function limb(c, x0, y0, x1, y1, r0, r1, fill, bulge = 0) {
  const dx = x1 - x0, dy = y1 - y0, a = Math.atan2(dy, dx), nx = -Math.sin(a), ny = Math.cos(a);
  c.beginPath();
  c.arc(x0, y0, r0, a + Math.PI / 2, a + Math.PI * 1.5);
  if (bulge) c.quadraticCurveTo(x0 + dx * 0.4 - nx * (r0 + bulge), y0 + dy * 0.4 - ny * (r0 + bulge), x1 - nx * r1, y1 - ny * r1);
  else c.lineTo(x1 - nx * r1, y1 - ny * r1);
  c.arc(x1, y1, r1, a - Math.PI / 2, a + Math.PI / 2);
  if (bulge) c.quadraticCurveTo(x0 + dx * 0.4 + nx * (r0 + bulge), y0 + dy * 0.4 + ny * (r0 + bulge), x0 + nx * r0, y0 + ny * r0);
  c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
}

export function star(c, x, y, r, n = 4, inner = 0.3, rot = 0, fill) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, q = i % 2 ? r * inner : r;
    c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  c.closePath(); if (fill) { c.fillStyle = fill; c.fill(); }
}

// The classic keraunos: a zigzag bolt held in the fist, along +x.
export function keraunos(c, len, w) {
  // Two mirrored zigzag halves meeting at the grip.
  const L = len / 2, H = [[0, -0.3], [0.5, -1.15], [0.42, -0.3], [1, -0.75], [0.3, 0.55], [0.36, -0.05], [0, 0.3]];
  c.beginPath();
  for (const [x, y] of H) c.lineTo(x * L, y * w);
  for (const [x, y] of H.slice(1, -1)) c.lineTo(-x * L, -y * w);
  c.closePath();
}

export function boltPath(x0, y0, x1, y1, seed, jag = 0.16, depth = 5) {
  const r = rng(seed);
  let pts = [[x0, y0], [x1, y1]];
  let amp = Math.hypot(x1 - x0, y1 - y0) * jag;
  for (let d = 0; d < depth; d++) {
    const out = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
      const dx = bx - ax, dy = by - ay, l = Math.hypot(dx, dy) || 1, o = (r() - 0.5) * 2 * amp;
      out.push([(ax + bx) / 2 - (dy / l) * o, (ay + by) / 2 + (dx / l) * o], pts[i]);
    }
    pts = out; amp *= 0.55;
  }
  return pts;
}
export function strokePts(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.stroke(); }

export function lightning(c, x0, y0, x1, y1, { seed = 1, w = 4, col = '#6fc8ff', a = 1, branches = 2, jag = 0.14 } = {}) {
  if (a <= 0.01) return;
  const pts = boltPath(x0, y0, x1, y1, seed, jag, 5);
  const r = rng(seed * 7 + 3), len = Math.hypot(x1 - x0, y1 - y0), ang = Math.atan2(y1 - y0, x1 - x0);
  const br = [];
  for (let i = 0; i < branches; i++) {
    const p = pts[4 + Math.floor(r() * (pts.length - 10))], ba = ang + (r() < 0.5 ? -1 : 1) * (0.35 + r() * 0.6), bl = len * (0.15 + r() * 0.25);
    br.push(boltPath(p[0], p[1], p[0] + Math.cos(ba) * bl, p[1] + Math.sin(ba) * bl, seed + i * 31, 0.2, 3));
  }
  c.save();
  c.globalCompositeOperation = 'lighter'; c.lineJoin = 'round'; c.lineCap = 'round';
  const base = c.globalAlpha * a;
  for (const [k, al, cc] of [[5, 0.12, col], [2.6, 0.3, col], [1.3, 0.8, col], [0.6, 1, '#ffffff']]) {
    c.globalAlpha = base * al; c.strokeStyle = cc; c.lineWidth = w * k; strokePts(c, pts);
    c.lineWidth = w * k * 0.5; for (const b of br) strokePts(c, b);
  }
  c.restore();
}

// Greek key band.
export function meander(c, x, y, w, h, col, lw = Math.max(1, h / 7)) {
  c.save(); c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'butt'; c.lineJoin = 'miter';
  const u = h, n = Math.max(1, Math.floor(w / u)), sx = w / n;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const X = x + i * sx, f = (a, b) => [X + a * sx, y + b * h];
    c.moveTo(...f(0, 0.9)); c.lineTo(...f(0.1, 0.9)); c.lineTo(...f(0.1, 0.1)); c.lineTo(...f(0.8, 0.1));
    c.lineTo(...f(0.8, 0.65)); c.lineTo(...f(0.38, 0.65)); c.lineTo(...f(0.38, 0.38)); c.lineTo(...f(0.56, 0.38));
    c.moveTo(...f(0.1, 0.9)); c.lineTo(...f(1, 0.9));
  }
  c.stroke(); c.restore();
}

export function laurel(c, x, y, r, side, col, n = 7, from = 0.35, to = 2.3) {
  c.save(); c.translate(x, y); c.scale(side, 1); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = r * 0.05;
  c.beginPath(); c.arc(0, 0, r, Math.PI / 2 - to, Math.PI / 2 - from); c.stroke();
  for (let i = 0; i < n; i++) {
    const a = Math.PI / 2 - from - ((to - from) * (i + 0.5)) / n, px = Math.cos(a) * r, py = Math.sin(a) * r;
    for (const s of [-1, 1]) {
      const o = a - Math.PI / 2 + s * 0.6;
      ellipse(c, px + Math.cos(o) * r * 0.13, py + Math.sin(o) * r * 0.13, r * 0.17, r * 0.07, col, o);
    }
  }
  c.restore();
}

export function text(c, s, x, y, { size = 20, font = SANS, weight = 800, col = '#fff', align = 'center', base = 'alphabetic', stroke = null, sw = 4, spacing = 0, shadow = null } = {}) {
  c.font = `${weight} ${size}px ${font}`; c.textAlign = align; c.textBaseline = base;
  if ('letterSpacing' in c) c.letterSpacing = spacing + 'px';
  if (shadow) { c.fillStyle = shadow; c.fillText(s, x, y + Math.max(2, size * 0.07)); }
  if (stroke) { c.lineJoin = 'round'; c.strokeStyle = stroke; c.lineWidth = sw; c.strokeText(s, x, y); }
  c.fillStyle = col; c.fillText(s, x, y);
  if (spacing && 'letterSpacing' in c) c.letterSpacing = '0px';
}
export function measure(c, s, size, font = SANS, weight = 800) { c.font = `${weight} ${size}px ${font}`; return c.measureText(s).width; }
export function wrap(c, s, maxW, size, font = SANS, weight = 500) {
  c.font = `${weight} ${size}px ${font}`;
  const out = []; let cur = '';
  for (const w of s.split(' ')) {
    const t = cur ? cur + ' ' + w : w;
    if (cur && c.measureText(t).width > maxW) { out.push(cur); cur = w; } else cur = t;
  }
  if (cur) out.push(cur);
  return out;
}
export const goldFill = (c, y, size) => lin(c, 0, y - size * 0.8, 0, y + size * 0.05, [[0, '#fff7d6'], [0.45, '#f6cf6a'], [0.55, '#d99a32'], [1, '#ffe39a']]);

let grainC;
export function grain(c, w, h, a = 0.06) {
  if (!grainC) {
    grainC = canvas(192, 192); const g = grainC.getContext('2d'), d = g.createImageData(192, 192), r = rng(9);
    for (let i = 0; i < d.data.length; i += 4) { const v = r() < 0.5 ? 0 : 255; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = r() * 255; }
    g.putImageData(d, 0, 0);
  }
  c.save(); c.globalAlpha = a; c.fillStyle = c.createPattern(grainC, 'repeat'); c.fillRect(0, 0, w, h); c.restore();
}
