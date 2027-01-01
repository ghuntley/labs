// Canvas helpers: inked cartoon shapes, text and easing.
export const INK = '#1d1530';
export const CREAM = '#fff6e3';
export const DISPLAY = '"Bowlby One", "Arial Black", Impact, sans-serif';
export const BODY = '"Bricolage Grotesque", "Trebuchet MS", system-ui, sans-serif';
export const MONO = '"Space Mono", ui-monospace, Menlo, monospace';
export const TAU = Math.PI * 2;

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const sat = v => clamp(v, 0, 1);
export const outCubic = t => 1 - (1 - sat(t)) ** 3;
export const outBack = (t, s = 1.70158) => { t = sat(t) - 1; return 1 + (s + 1) * t * t * t + s * t * t; };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));

export function rr(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
export function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); }
export function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); }
export function poly(c, pts, close = true) {
  c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  if (close) c.closePath();
}
export function fs(c, fill, lw = 4, stroke = INK) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (lw > 0) { c.lineWidth = lw; c.strokeStyle = stroke; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}
export function line(c, pts, lw = 4, col = INK) {
  poly(c, pts, false); c.lineWidth = lw; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round'; c.stroke();
}
// A thick limb with an ink outline.
export function limb(c, x0, y0, cx, cy, x1, y1, w, col, lw = 4) {
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1);
  c.lineCap = 'round';
  c.lineWidth = w + lw * 2; c.strokeStyle = INK; c.stroke();
  c.lineWidth = w; c.strokeStyle = col; c.stroke();
}
export function star(c, x, y, r, n = 5, inner = 0.45, rot = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + i * Math.PI / n, d = i % 2 ? r * inner : r;
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
  }
  c.closePath();
}
export function burst(c, x, y, r, n = 12, jag = 0.78, rot = 0, seed = 1) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + i * Math.PI / n;
    const j = i % 2 ? jag : 1 + 0.12 * Math.sin(i * 12.9898 + seed * 78.233);
    c.lineTo(x + Math.cos(a) * r * j, y + Math.sin(a) * r * j);
  }
  c.closePath();
}
export function heart(c, x, y, s) {
  c.beginPath();
  c.moveTo(x, y + s * 0.9);
  c.bezierCurveTo(x - s * 1.5, y - s * 0.1, x - s * 0.8, y - s * 1.3, x, y - s * 0.45);
  c.bezierCurveTo(x + s * 0.8, y - s * 1.3, x + s * 1.5, y - s * 0.1, x, y + s * 0.9);
  c.closePath();
}
export function shadowBox(c, x, y, w, h, r, fill, off = 6, lw = 4) {
  rr(c, x + off * 0.4, y + off, w, h, r); c.fillStyle = INK; c.fill();
  rr(c, x, y, w, h, r); fs(c, fill, lw);
}

export function font(size, face = BODY, weight = 800) {
  return face === DISPLAY ? `${size}px ${DISPLAY}` : face === MONO ? `700 ${size}px ${MONO}` : `${weight} ${size}px ${BODY}`;
}
export function text(c, s, x, y, size, o = {}) {
  c.font = font(size, o.face ?? BODY, o.weight ?? 800);
  c.textAlign = o.align ?? 'center'; c.textBaseline = o.base ?? 'middle';
  if (o.max) {
    const w = c.measureText(s).width;
    if (w > o.max) { size = size * o.max / w; c.font = font(size, o.face ?? BODY, o.weight ?? 800); }
  }
  if (o.drop) { c.lineJoin = 'round'; c.lineWidth = o.lw ?? size * 0.18; c.strokeStyle = c.fillStyle = o.dropCol ?? INK; c.strokeText(s, x, y + o.drop); c.fillText(s, x, y + o.drop); }
  if (o.stroke) { c.lineJoin = 'round'; c.miterLimit = 2; c.lineWidth = o.lw ?? size * 0.18; c.strokeStyle = o.stroke; c.strokeText(s, x, y); }
  c.fillStyle = o.fill ?? INK; c.fillText(s, x, y);
  return size;
}
export const title = (c, s, x, y, size, o = {}) => text(c, s, x, y, size, { face: DISPLAY, fill: CREAM, stroke: INK, lw: size * 0.2, drop: size * 0.1, ...o });

const wrapCache = new Map();
export function wrap(c, s, maxW) {
  const key = c.font + '|' + Math.round(maxW) + '|' + s;
  let out = wrapCache.get(key);
  if (out) return out;
  out = [];
  let cur = '';
  for (const word of s.split(' ')) {
    const next = cur ? cur + ' ' + word : word;
    if (cur && measure(c, next) > maxW) { out.push(cur); cur = word; } else cur = next;
  }
  if (cur) out.push(cur);
  if (wrapCache.size > 400) wrapCache.clear();
  wrapCache.set(key, out);
  return out;
}
export const clearWrap = () => wrapCache.clear();
const bleepW = c => c.measureText('#@$%!').width * 1.12;
export function measure(c, s) {
  if (!s.includes('{bleep}')) return c.measureText(s).width;
  const parts = s.split('{bleep}');
  return parts.reduce((w, p) => w + c.measureText(p).width, 0) + (parts.length - 1) * (bleepW(c) + 8);
}
// Draws one line that may hold a censor bar. Uses the current font.
export function richLine(c, s, x, y, size, fill, align = 'left', shown = Infinity) {
  const w = measure(c, s);
  let cx = align === 'center' ? x - w / 2 : align === 'right' ? x - w : x;
  c.textAlign = 'left'; c.textBaseline = 'middle';
  const f = c.font;
  let left = shown;
  const parts = s.split('{bleep}');
  parts.forEach((p, i) => {
    if (i > 0) {
      const bw = bleepW(c) + 8;
      if (left > 0) {
        rr(c, cx + 1, y - size * 0.66, bw - 2, size * 1.28, size * 0.2); c.fillStyle = '#120c1e'; c.fill();
        c.lineWidth = Math.max(1, size * 0.08); c.strokeStyle = '#ff3b4f'; c.stroke();
        c.font = font(size * 0.95, BODY, 800); c.fillStyle = '#ffd23f'; c.textAlign = 'center';
        c.fillText('#@$%!', cx + bw / 2, y + size * 0.03, bw - 6);
        c.font = f; c.textAlign = 'left';
      }
      left -= 7; cx += bw;
    }
    if (left > 0 && p) { c.fillStyle = fill; c.fillText(left >= p.length ? p : p.slice(0, Math.max(0, Math.floor(left))), cx, y); }
    left -= p.length; cx += c.measureText(p).width;
  });
  return w;
}
// Fit a paragraph into a box; returns the layout used.
export function fit(c, s, maxW, maxH, size, min = 12, lh = 1.18, weight = 700, face = BODY) {
  for (let z = size; ; z -= 1) {
    c.font = font(z, face, weight);
    const lines = wrap(c, s, maxW);
    if (lines.length * z * lh <= maxH || z <= min) return { lines, size: z, lh: z * lh, h: lines.length * z * lh, font: c.font };
  }
}
export function para(c, L, x, y, fill, align = 'center', shown = Infinity) {
  c.font = L.font;
  let left = shown;
  L.lines.forEach((ln, i) => { richLine(c, ln, x, y + L.lh * (i + 0.5), L.size, fill, align, left); left -= ln.length + 1; });
}

export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(lerp((pa >> s) & 255, (pb >> s) & 255, t));
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}
export function rgba(h, a) { const p = parseInt(h.slice(1), 16); return `rgba(${p >> 16},${(p >> 8) & 255},${p & 255},${a})`; }
export function vgrad(c, y0, y1, ...stops) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
export function glow(c, x, y, r, col, a = 0.5) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, rgba(col, a)); g.addColorStop(1, rgba(col, 0));
  c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2);
}
export function canvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w)); cv.height = Math.max(1, Math.ceil(h));
  return cv;
}
// Cheap deterministic hash noise in 0..1.
export const rnd = i => { const x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

// ---------------------------------------------------------------- icons
// Family badges: shape carries the meaning as well as colour.
export const KCOL = ['#ffb21e', '#22c7b8', '#a77bff', '#ff5c8a'];
export const KDARK = ['#b86a00', '#0b7f80', '#6238c4', '#b81f55'];
export const KLIGHT = ['#ffe7a8', '#b5f5ea', '#e2d6ff', '#ffd0dd'];

export function badgeShape(c, k, x, y, r) {
  if (k === 0) { c.beginPath(); const q = r * 1.18; c.moveTo(x, y - q); c.lineTo(x + q, y); c.lineTo(x, y + q); c.lineTo(x - q, y); c.closePath(); }
  else if (k === 1) circ(c, x, y, r);
  else if (k === 2) rr(c, x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8, r * 0.25);
  else if (k === 3) { c.beginPath(); for (let i = 0; i < 8; i++) { const a = Math.PI / 8 + i * TAU / 8; c.lineTo(x + Math.cos(a) * r * 1.08, y + Math.sin(a) * r * 1.08); } c.closePath(); }
  else circ(c, x, y, r);
}
export function badge(c, k, x, y, r, lw = Math.max(2, r * 0.16)) {
  badgeShape(c, k, x, y, r); fs(c, k < 0 ? '#8d86a3' : KCOL[k], lw);
  if (k < 0) text(c, '?', x, y + r * 0.08, r * 1.3, { face: DISPLAY, fill: '#fff' });
  else glyph(c, k, x, y, r * 0.62, INK);
}
// Counter glyphs: 0 gavel-ish down arrow / "!", 1 target, 2 photo, 3 heart.
export function glyph(c, k, x, y, s, col = INK) {
  c.save(); c.translate(x, y); c.fillStyle = col; c.strokeStyle = col; c.lineCap = 'round'; c.lineJoin = 'round';
  const lw = s * 0.3; c.lineWidth = lw;
  if (k === 0) { // Y/N split: an exclamation pressed down onto a bar
    rr(c, -s * 0.2, -s * 1.0, s * 0.4, s * 1.05, s * 0.18); c.fill();
    circ(c, 0, s * 0.42, s * 0.22); c.fill();
    rr(c, -s * 0.75, s * 0.78, s * 1.5, s * 0.26, s * 0.13); c.fill();
  } else if (k === 1) { // target
    c.lineWidth = s * 0.24; circ(c, 0, 0, s * 0.68); c.stroke();
    circ(c, 0, 0, s * 0.24); c.fill();
    for (let i = 0; i < 4; i++) { c.rotate(TAU / 4); c.beginPath(); c.moveTo(s * 0.62, 0); c.lineTo(s * 1.02, 0); c.stroke(); }
  } else if (k === 2) { // receipt
    c.beginPath(); c.moveTo(-s * 0.68, -s * 0.95); c.lineTo(s * 0.68, -s * 0.95); c.lineTo(s * 0.68, s * 0.95);
    for (let i = 0; i < 4; i++) { c.lineTo(s * 0.68 - (i * 2 + 1) * s * 0.17, s * 0.72); c.lineTo(s * 0.68 - (i * 2 + 2) * s * 0.17, s * 0.95); }
    c.closePath(); c.lineWidth = s * 0.2; c.stroke();
    c.lineWidth = s * 0.18;
    for (let i = 0; i < 3; i++) { c.beginPath(); c.moveTo(-s * 0.32, -s * 0.5 + i * s * 0.42); c.lineTo(i === 2 ? s * 0.05 : s * 0.32, -s * 0.5 + i * s * 0.42); c.stroke(); }
  } else if (k === 3) { heart(c, 0, s * 0.08, s * 0.92); c.fill(); }
  c.restore();
}

export function icon(c, name, x, y, s, col = INK, alt = CREAM) {
  c.save(); c.translate(x, y); c.scale(s / 20, s / 20);
  c.lineCap = 'round'; c.lineJoin = 'round'; c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 4;
  const P = (...p) => { poly(c, p, false); c.stroke(); };
  switch (name) {
    case 'flame': c.beginPath(); c.moveTo(0, -18); c.bezierCurveTo(6, -8, 15, -4, 13, 7); c.bezierCurveTo(11, 19, -11, 19, -13, 7); c.bezierCurveTo(-14, 0, -8, -3, -7, -9); c.bezierCurveTo(-4, -6, -3, -4, -3, -2); c.bezierCurveTo(0, -8, -2, -12, 0, -18); c.fill();
      c.fillStyle = alt; c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(8, 6, 7, 14, 0, 14); c.bezierCurveTo(-7, 14, -7, 7, 0, 0); c.fill(); break;
    case 'clock': circ(c, 0, 2, 14); c.stroke(); P(0, -6, 0, 2, 6, 6); P(-5, -17, 5, -17); break;
    case 'lens': circ(c, -3, -3, 11); c.stroke(); c.lineWidth = 6; P(6, 6, 15, 15); break;
    case 'shield': c.beginPath(); c.moveTo(0, -17); c.lineTo(14, -11); c.quadraticCurveTo(14, 10, 0, 18); c.quadraticCurveTo(-14, 10, -14, -11); c.closePath(); c.fill(); c.strokeStyle = alt; P(-6, 0, -1, 5, 7, -5); break;
    case 'star': star(c, 0, 1, 18, 5, 0.48); c.fill(); c.lineWidth = 2; c.stroke(); break;
    case 'grill': rr(c, -16, -4, 32, 7, 3); c.fill(); P(-10, 3, -13, 17); P(10, 3, 13, 17); P(-11, 11, 11, 11);
      c.lineWidth = 3.4; for (const i of [-8, 0, 8]) { c.beginPath(); c.moveTo(i, -9); c.quadraticCurveTo(i - 4, -12, i, -14); c.quadraticCurveTo(i + 4, -16, i, -19); c.stroke(); } break;
    case 'slip': rr(c, -16, -14, 32, 22, 9); c.fill(); poly(c, [-8, 6, -10, 16, 2, 6]); c.fill(); c.fillStyle = alt; for (const i of [-7, 0, 7]) { circ(c, i, -3, 2.6); c.fill(); } break;
    case 'swat': rr(c, -15, -13, 30, 26, 5); c.stroke(); P(-6, -5, 6, 7); P(6, -5, -6, 7); break;
    case 'hand': case 'grab':
      c.lineWidth = 5.5; P(-8, 2, -8, -9); P(-2.5, 0, -2.5, -15); P(3, 0, 3, -14); P(8.5, 2, 8.5, -9); P(-8, 6, -15, 0);
      c.beginPath(); c.moveTo(-11, 0); c.lineTo(11, 0); c.lineTo(11, 7); c.quadraticCurveTo(10, 17, 0, 17); c.quadraticCurveTo(-11, 17, -11, 7); c.fill(); break;
    case 'heart': heart(c, 0, 1, 16); c.fill(); break;
    case 'note': ell(c, -8, 11, 6.5, 5, -0.3); c.fill(); ell(c, 9, 8, 6.5, 5, -0.3); c.fill(); P(-3, 10, -3, -11, 14, -15, 14, 7); break;
    case 'eye': c.beginPath(); c.moveTo(-18, 0); c.quadraticCurveTo(0, -18, 18, 0); c.quadraticCurveTo(0, 18, -18, 0); c.stroke(); circ(c, 0, 0, 6); c.fill(); break;
    case 'bolt': poly(c, [4, -19, -12, 3, -1, 3, -4, 19, 12, -4, 1, -4]); c.fill(); break;
    case 'mic': rr(c, -6, -18, 12, 22, 6); c.fill(); c.beginPath(); c.arc(0, -1, 11, 0.1, Math.PI - 0.1); c.stroke(); P(0, 10, 0, 17); P(-6, 17, 6, 17); break;
    case 'lock': rr(c, -12, -3, 24, 19, 4); c.fill(); c.beginPath(); c.arc(0, -5, 7.5, Math.PI, 0); c.lineTo(7.5, -2); c.moveTo(-7.5, -5); c.lineTo(-7.5, -2); c.stroke(); break;
    case 'pin': circ(c, 0, -7, 10); c.fill(); P(0, 2, 0, 18); c.fillStyle = alt; circ(c, -3, -10, 3); c.fill(); break;
    case 'check': c.lineWidth = 6; P(-12, 1, -4, 10, 13, -10); break;
    case 'cross': c.lineWidth = 6; P(-10, -10, 10, 10); P(10, -10, -10, 10); break;
    case 'swerve': c.beginPath(); c.moveTo(-16, 8); c.bezierCurveTo(-4, 8, -4, -10, 10, -10); c.stroke(); P(5, -17, 13, -10, 5, -3); break;
    case 'shh': circ(c, 0, 0, 16); c.stroke(); P(-6, 6, 6, 6); c.lineWidth = 5; P(0, 12, 0, -2); circ(c, -6, -5, 2.5); c.fill(); circ(c, 6, -5, 2.5); c.fill(); break;
    case 'scissors': circ(c, -10, 10, 5.5); c.stroke(); circ(c, 10, 10, 5.5); c.stroke(); P(-6, 6, 10, -16); P(6, 6, -10, -16); break;
    case 'people': circ(c, -7, -7, 6); c.fill(); circ(c, 9, -5, 5); c.fill(); c.beginPath(); c.arc(-7, 14, 11, Math.PI, 0); c.fill(); c.beginPath(); c.arc(10, 14, 9, Math.PI, 0); c.fill(); break;
  }
  c.restore();
}
