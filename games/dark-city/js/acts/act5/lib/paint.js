// Brushwork and lettering for signs, dials and windows painted on canvas.
// Lettering comes from the city's distance-field glyphs, so it looks alike on every device.
import * as assets from '../../../core/assets.js';

let G = null, loading = null;
export function loadType() {
  return (loading ||= assets.pack('city/glyphs.bin').then(g => { G = g; }, () => { G = null; }));
}
const clean = s => String(s).toUpperCase().replace(/[^A-Z0-9&'.,\-:!?/$#%+() ]/g, '');
const hex = c => { const n = parseInt(c.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };

export function measure(s, size, font = 'cond', track = 0.06) {
  s = clean(s);
  if (!G) return s.length * size * 0.8;
  const F = G.fonts[font] || G.fonts.cond; let w = 0;
  for (const ch of s) w += (ch === ' ' ? F.sp : F.g[ch]?.[5] ?? F.sp) + track * G.cap;
  return Math.max(0, w - track * G.cap) * size / G.cap;
}

// Rasterises one line into its own canvas. size is cap height in pixels.
// o.edge grows (+) or thins (-) the strokes in cap heights; o.soft blurs them; o.tube keeps only an outline.
function line(s, size, font, track, color, o = {}) {
  const F = G.fonts[font] || G.fonts.cond, src = G.v.sdf, k = size / G.cap, pad = G.pad;
  const W = Math.ceil(measure(s, size, font, track) + pad * 2 * k) + 2, H = Math.ceil((G.cap + pad * 2 + 12) * k) + 2;
  const field = new Float32Array(W * H);
  const base = (pad + G.cap) * k;
  let pen = pad;
  for (const ch of s) {
    const g = F.g[ch];
    if (!g) { pen += F.sp + track * G.cap; continue; }
    const [off, gw, gh, gx, gy, adv] = g, ox = (pen + gx) * k, oy = base + gy * k;
    for (let j = Math.max(0, Math.floor(oy)); j < Math.min(H, oy + gh * k); j++) {
      const v = Math.min(gh - 1.001, Math.max(0, (j + 0.5 - oy) / k - 0.5)), v0 = v | 0, fv = v - v0;
      for (let i = Math.max(0, Math.floor(ox)); i < Math.min(W, ox + gw * k); i++) {
        const u = Math.min(gw - 1.001, Math.max(0, (i + 0.5 - ox) / k - 0.5)), u0 = u | 0, fu = u - u0, p = off + v0 * gw + u0;
        const d = (src[p] * (1 - fu) + src[p + 1] * fu) * (1 - fv) + (src[p + gw] * (1 - fu) + src[p + gw + 1] * fu) * fv;
        if (d > field[j * W + i]) field[j * W + i] = d;
      }
    }
    pen += adv + track * G.cap;
  }
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d'), im = x.createImageData(W, H), [r, g, b] = hex(color);
  const edge = (o.edge || 0) * G.cap, soft = Math.max(0.7 / k, (o.soft || 0) * G.cap), tube = o.tube ? o.tube * G.cap : 0;
  for (let i = 0; i < W * H; i++) {
    let d = (field[i] - 128) / 127 * pad + edge;
    if (tube) d = tube - Math.abs(d);
    const a = Math.min(1, Math.max(0, d / soft * 0.5 + 0.5));
    im.data[i * 4] = r; im.data[i * 4 + 1] = g; im.data[i * 4 + 2] = b; im.data[i * 4 + 3] = a * 255;
  }
  x.putImageData(im, 0, 0);
  return { c, ox: pad * k, oy: pad * k };
}

// One line of capitals centred on (cx, cy). size: cap height. o: font, color, track, max, align, edge, soft, tube, alpha.
export function type(x, s, cx, cy, size, o = {}) {
  s = clean(s); const font = o.font || 'cond', track = o.track ?? 0.06, color = o.color || '#e8dcc0';
  let w = measure(s, size, font, track);
  if (o.max && w > o.max) { size *= o.max / w; w = o.max; }
  const x0 = o.align === 'left' ? cx : o.align === 'right' ? cx - w : cx - w / 2;
  x.save(); if (o.alpha !== undefined) x.globalAlpha *= o.alpha;
  if (G && x.createImageData && typeof x.getTransform === 'function') {
    const t = x.getTransform(), sc = Math.min(2, Math.max(0.25, Math.hypot(t.a, t.b)));
    const L = line(s, size * sc, font, track, color, o);
    x.drawImage(L.c, x0 - L.ox / sc, cy - size / 2 - L.oy / sc, L.c.width / sc, L.c.height / sc);
  } else { x.font = `bold ${size * 1.35}px sans-serif`; x.textAlign = 'left'; x.textBaseline = 'alphabetic'; x.fillStyle = color; x.fillText(s, x0, cy + size / 2, w); }
  x.restore();
  return w;
}
// Capitals bent over an arc of radius R about (cx, cy).
export function arcType(x, s, cx, cy, R, size, o = {}) {
  s = clean(s); const font = o.font || 'slab', track = o.track ?? 0.08, total = measure(s, size, font, track);
  let a = -total / R / 2;
  for (const ch of s) {
    const w = measure(ch, size, font, 0), m = a + w / R / 2;
    if (ch !== ' ') { x.save(); x.translate(cx + Math.sin(m) * R, cy - Math.cos(m) * R); x.rotate(m); type(x, ch, 0, 0, size, { ...o, font, max: 0 }); x.restore(); }
    a += (w + track * size) / R;
  }
}
// Neon tubing.
export function neon(x, s, cx, cy, size, color, o = {}) {
  const f = { font: 'deco', ...o, color };
  type(x, s, cx, cy, size, { ...f, tube: 0.08, soft: 0.14, alpha: 0.7 });
  type(x, s, cx, cy, size, { ...f, tube: 0.05 });
  type(x, s, cx, cy, size, { ...f, tube: 0.018, color: '#fff4e8', alpha: 0.8 });
}

export const fill = (x, c, a = 0, b = 0, w = 1e4, h = 1e4) => { x.fillStyle = c; x.fillRect(a, b, w, h); };
export const grad = (x, x0, y0, x1, y1, ...cs) => { const g = x.createLinearGradient(x0, y0, x1, y1); cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), c)); return g; };
export const radial = (x, cx, cy, r0, r1, ...cs) => { const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), c)); return g; };
export const dot = (x, cx, cy, r, c) => { x.fillStyle = c; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.fill(); };
export const ring = (x, cx, cy, r, c, w = 2) => { x.strokeStyle = c; x.lineWidth = w; x.beginPath(); x.arc(cx, cy, r, 0, 6.2832); x.stroke(); };
export function grime(x, w, h, r, n = 30, c = '40,30,15', a = 0.12, s = 0.3) {
  for (let i = 0; i < n; i++) { const px = r() * w, py = r() * h, R = (0.2 + r()) * s * Math.min(w, h); x.fillStyle = radial(x, px, py, 0, R, `rgba(${c},${a * r()})`, `rgba(${c},0)`); x.fillRect(px - R, py - R, R * 2, R * 2); }
}
export function drips(x, w, h, r, n = 20, c = '30,20,10', a = 0.18) { for (let i = 0; i < n; i++) { const px = r() * w, L = h * (0.2 + r() * 0.7), W = 1 + r() * w * 0.015; x.fillStyle = grad(x, 0, 0, 0, L, `rgba(${c},${a})`, `rgba(${c},0)`); x.fillRect(px, 0, W, L); } }
export function spiral(x, cx, cy, R, turns = 5, ph = 0) {
  x.beginPath(); const n = Math.ceil(turns * 48);
  for (let i = 0; i <= n; i++) { const t = i / n, a = ph + t * turns * 6.2832; x.lineTo(cx + Math.cos(a) * t * R, cy + Math.sin(a) * t * R); }
  x.stroke();
}

// ---------------------------------------------------------------- stock pictures
// A painted fascia board.
export const board = (s, o = {}) => (x, w, h, r) => {
  fill(x, o.bg || '#1c2420', 0, 0, w, h); grime(x, w, h, r, 24, '0,0,0', 0.25); grime(x, w, h, r, 12, '200,180,140', 0.06);
  const c = o.color || '#d8c088';
  if (o.border !== false) { x.strokeStyle = o.border || c; x.lineWidth = h * 0.025; x.strokeRect(h * 0.1, h * 0.1, w - h * 0.2, h * 0.8); }
  const f = { font: o.font || 'fat', max: w * 0.84, track: o.track ?? 0.1 };
  type(x, s, w / 2 + h * 0.03, h / 2 + h * 0.035, h * (o.size || 0.46), { ...f, color: '#000000', alpha: 0.6 });
  type(x, s, w / 2, h / 2, h * (o.size || 0.46), { ...f, color: c });
  drips(x, w, h, r, 14);
};
export const neonBoard = (s, color = '#ff5a30', o = {}) => (x, w, h) => { fill(x, '#000', 0, 0, w, h); neon(x, s, w / 2, h / 2, h * 0.55, color, { max: w * 0.9, ...o }); };
export const streetName = s => (x, w, h, r) => { fill(x, '#16261e', 0, 0, w, h); x.strokeStyle = '#d8d4c0'; x.lineWidth = h * 0.05; x.strokeRect(h * 0.1, h * 0.1, w - h * 0.2, h * 0.8); type(x, s, w / 2, h / 2, h * 0.42, { font: 'sans', color: '#e0dcc8', max: w * 0.86, track: 0.12 }); grime(x, w, h, r, 10, '0,0,0', 0.3); };

const ROMAN = ['XII', 'I', 'II', 'III', 'IIII', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'];
// A clock dial. o.time in hours draws hands; leave out for a bare dial.
export const dial = (o = {}) => (x, w, h, r) => {
  const c = w / 2, R = w / 2, ink = o.ink || '#1a1612';
  fill(x, o.rim || '#2a2420', 0, 0, w, h);
  dot(x, c, c, R * 0.98, radial(x, c * 0.9, c * 0.85, 0, R, o.face || '#f2e8cc', o.face2 || '#cdbf9a'));
  grime(x, w, h, r, 16, '110,80,40', 0.12);
  ring(x, c, c, R * 0.93, ink, R * 0.02); ring(x, c, c, R * 0.85, ink, R * 0.008); ring(x, c, c, R * 0.6, ink, R * 0.008);
  x.strokeStyle = ink;
  for (let i = 0; i < 60; i++) { const a = i / 60 * 6.2832, big = i % 5 === 0; x.lineWidth = R * (big ? 0.025 : 0.01); x.beginPath(); x.moveTo(c + Math.sin(a) * R * 0.85, c - Math.cos(a) * R * 0.85); x.lineTo(c + Math.sin(a) * R * 0.93, c - Math.cos(a) * R * 0.93); x.stroke(); }
  for (let i = 0; i < 12; i++) {
    const a = i / 12 * 6.2832; x.save(); x.translate(c + Math.sin(a) * R * 0.725, c - Math.cos(a) * R * 0.725); if (!o.arabic) x.rotate(a);
    if (o.arabic) type(x, String(i || 12), 0, 0, R * 0.13, { font: 'fat', color: ink, track: 0 });
    else { x.scale(0.8, 1); type(x, ROMAN[i], 0, 0, R * 0.14, { font: 'fat', color: ink, track: 0.02 }); }
    x.restore();
  }
  if (o.label) type(x, o.label, c, c - R * 0.3, R * 0.06, { font: 'fat', color: ink, max: R * 0.6 });
  if (o.time !== undefined) {
    const hand = (a, L, W) => { x.save(); x.translate(c, c); x.rotate(a); x.fillStyle = ink; x.beginPath(); x.moveTo(-W, R * 0.12); x.lineTo(-W * 0.6, -L * 0.7); x.lineTo(-W * 1.6, -L * 0.78); x.lineTo(0, -L); x.lineTo(W * 1.6, -L * 0.78); x.lineTo(W * 0.6, -L * 0.7); x.lineTo(W, R * 0.12); x.fill(); x.restore(); };
    hand(o.time / 12 * 6.2832, R * 0.5, R * 0.03); hand((o.time % 1) * 6.2832, R * 0.8, R * 0.022); dot(x, c, c, R * 0.05, ink);
  }
};

// What shows through a window. kind: 'sheer' 'drape' 'blind' 'shade' 'dark' 'room' 'lace'.
export const pane = (kind, o = {}) => (x, w, h, r) => {
  const warm = o.warm || ['#ffe2a8', '#e8b060', '#8a5a28'];
  if (kind === 'dark') { fill(x, grad(x, 0, 0, w, h, '#1a2024', '#0a0c0e', '#141a1c'), 0, 0, w, h); fill(x, 'rgba(160,180,190,.06)', 0, 0, w, h * 0.4); return; }
  fill(x, grad(x, 0, 0, 0, h, warm[2], warm[1], warm[0], warm[1]), 0, 0, w, h);
  fill(x, radial(x, w * (0.3 + r() * 0.4), h * 0.35, 0, w * 0.8, 'rgba(255,250,230,.7)', 'rgba(255,250,230,0)'), 0, 0, w, h);
  const folds = (x0, x1, c, a) => { for (let i = x0; i < x1; i += w / 22) { const k = 0.5 + 0.5 * Math.sin(i * 0.21 + r()); fill(x, `rgba(${c},${a * k})`, i, 0, w / 22 + 1, h); } };
  if (kind === 'sheer') { folds(0, w, '120,80,40', 0.28); fill(x, 'rgba(255,240,210,.25)', 0, 0, w, h); }
  if (kind === 'lace') { folds(0, w, '120,90,50', 0.2); for (let j = 0; j < h; j += w / 10) for (let i = 0; i < w; i += w / 10) ring(x, i + (j / (w / 10) % 2) * w / 20, j, w / 28, 'rgba(255,250,235,.35)', 1.5); }
  if (kind === 'room' || kind === 'drape') {
    fill(x, 'rgba(60,35,15,.35)', 0, h * 0.72, w, h * 0.28); fill(x, 'rgba(60,35,15,.5)', w * 0.55, h * 0.3, w * 0.2, h * 0.16);
    fill(x, 'rgba(50,30,15,.6)', w * 0.2, h * 0.6, w * 0.3, h * 0.4); dot(x, w * 0.7, h * 0.55, w * 0.08, 'rgba(255,250,220,.9)');
  }
  if (kind === 'drape') {
    const c = o.drape || '70,24,18';
    for (const s of [0, 1]) { x.save(); if (s) { x.translate(w, 0); x.scale(-1, 1); } x.fillStyle = `rgba(${c},.95)`; x.beginPath(); x.moveTo(0, 0); x.lineTo(w * 0.34, 0); x.quadraticCurveTo(w * 0.3, h * 0.45, w * 0.14, h * 0.62); x.quadraticCurveTo(w * 0.2, h * 0.85, w * 0.24, h); x.lineTo(0, h); x.fill(); x.clip(); folds(0, w * 0.4, '0,0,0', 0.5); x.restore(); }
    fill(x, `rgba(${c},.95)`, 0, 0, w, h * 0.08);
  }
  if (kind === 'blind') { const d = h * (o.down ?? 0.7); for (let j = 0; j < d; j += h / 26) fill(x, 'rgba(70,50,30,.72)', 0, j, w, h / 40); fill(x, 'rgba(50,35,20,.9)', 0, d, w, h / 30); }
  if (kind === 'shade') { const d = h * (o.down ?? 0.55); fill(x, grad(x, 0, 0, 0, d, '#a88a50', '#d8b878'), 0, 0, w, d); fill(x, '#4a3a20', 0, d, w, h / 40); ring(x, w / 2, d + h / 18, h / 40, '#4a3a20', 2); }
  fill(x, radial(x, w / 2, h / 2, w * 0.3, h * 0.75, 'rgba(40,20,5,0)', 'rgba(40,20,5,.55)'), 0, 0, w, h);
};
