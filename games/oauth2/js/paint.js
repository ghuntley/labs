// Canvas helpers, palette and icons.
import { TAU } from './util.js';

export const INK = '#231a3d';
export const CREAM = '#fff6e3';
export const GOLD = '#ffc93c';
export const FONT = { display: '"Fraunces GR", Georgia, serif', ui: '"Figtree GR", system-ui, sans-serif', mono: '"DM Mono GR", ui-monospace, monospace' };
export const font = (px, w = 800, f = 'ui') => f === 'display' ? `italic 900 ${px}px ${FONT.display}` : f === 'mono' ? `500 ${px}px ${FONT.mono}` : `${w} ${px}px ${FONT.ui}`;

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h));
  return c;
}
const cache = new Map();
export function rgb(hex) {
  let c = cache.get(hex);
  if (!c) { const n = parseInt(hex.slice(1), 16); c = [(n >> 16) & 255, (n >> 8) & 255, n & 255]; cache.set(hex, c); }
  return c;
}
export function mix(a, b, t) {
  const key = a + b + t;
  let m = cache.get(key);
  if (m) return m;
  const A = rgb(a), B = rgb(b);
  m = '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
  if (cache.size < 5000) cache.set(key, m);
  return m;
}
export const lite = (c, t = 0.25) => mix(c, '#fff8ec', t);
export const dark = (c, t = 0.25) => mix(c, '#1c1030', t);
export const alpha = (c, a) => { const [r, g, b] = rgb(c); return `rgba(${r},${g},${b},${a})`; };

export function rr(g, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r); g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r); g.arcTo(x, y, x + w, y, r);
  g.closePath();
}
export function circ(g, x, y, r) { g.beginPath(); g.arc(x, y, Math.max(0, r), 0, TAU); }
export function ell(g, x, y, rx, ry, rot = 0) { g.beginPath(); g.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); }
export function fillC(g, x, y, r, c) { g.fillStyle = c; circ(g, x, y, r); g.fill(); }
export function fillE(g, x, y, rx, ry, c) { g.fillStyle = c; ell(g, x, y, rx, ry); g.fill(); }
export function fillR(g, x, y, w, h, r, c) { g.fillStyle = c; rr(g, x, y, w, h, r); g.fill(); }
export function poly(g, pts, c) {
  g.beginPath(); g.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) g.lineTo(pts[i], pts[i + 1]);
  g.closePath(); if (c) { g.fillStyle = c; g.fill(); }
}
export function lg(g, x0, y0, x1, y1, ...stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => Array.isArray(s) ? gr.addColorStop(s[0], s[1]) : gr.addColorStop(i / (stops.length - 1), s));
  return gr;
}
export function rg(g, x, y, r0, r1, ...stops) {
  const gr = g.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach((s, i) => Array.isArray(s) ? gr.addColorStop(s[0], s[1]) : gr.addColorStop(i / (stops.length - 1), s));
  return gr;
}
export function star(g, x, y, r, n = 5, inner = 0.5, rot = -Math.PI / 2) {
  g.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, q = i % 2 ? r * inner : r;
    g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q);
  }
  g.closePath();
}
export function text(g, s, x, y, { size = 16, w = 800, f = 'ui', c = INK, align = 'center', base = 'middle', stroke, sw = 4, max } = {}) {
  g.font = font(size, w, f); g.textAlign = align; g.textBaseline = base;
  if (stroke) { g.lineJoin = 'round'; g.strokeStyle = stroke; g.lineWidth = sw; max ? g.strokeText(s, x, y, max) : g.strokeText(s, x, y); }
  g.fillStyle = c; max ? g.fillText(s, x, y, max) : g.fillText(s, x, y);
}
export function measure(g, s, size = 16, w = 800, f = 'ui') { g.font = font(size, w, f); return g.measureText(s).width; }
export function wrap(g, s, width, size, w = 600, f = 'ui') {
  g.font = font(size, w, f);
  const out = []; let line = '';
  for (const word of s.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (line && g.measureText(t).width > width) { out.push(line); line = word; } else line = t;
  }
  if (line) out.push(line);
  return out;
}

// Soft round shadow and glow sprites.
const sprites = new Map();
export function glowSprite(color) {
  let s = sprites.get(color);
  if (s) return s;
  s = canvas(64, 64);
  const g = s.getContext('2d');
  g.fillStyle = rg(g, 32, 32, 0, 32, [0, alpha(color, 1)], [0.35, alpha(color, 0.45)], [1, alpha(color, 0)]);
  g.fillRect(0, 0, 64, 64);
  sprites.set(color, s);
  return s;
}
export function glow(g, x, y, r, color, a = 1) {
  if (a <= 0.01 || r <= 0) return;
  const o = g.globalAlpha; g.globalAlpha = o * Math.min(1, a);
  g.drawImage(glowSprite(color), x - r, y - r, r * 2, r * 2);
  g.globalAlpha = o;
}
let shadowS;
export function shadow(g, x, y, rx, ry = rx * 0.42, a = 0.3) {
  if (!shadowS) {
    shadowS = canvas(64, 64);
    const s = shadowS.getContext('2d');
    s.fillStyle = rg(s, 32, 32, 0, 32, [0, 'rgba(40,16,50,1)'], [0.6, 'rgba(40,16,50,0.75)'], [1, 'rgba(40,16,50,0)']);
    s.fillRect(0, 0, 64, 64);
  }
  const o = g.globalAlpha; g.globalAlpha = o * a;
  g.drawImage(shadowS, x - rx, y - ry, rx * 2, ry * 2);
  g.globalAlpha = o;
}

// ---------- icons, drawn in a box of size s centred on x,y ----------
export function icon(g, name, x, y, s, c = '#fff', c2 = 'rgba(0,0,0,0.25)') {
  g.save(); g.translate(x, y); g.scale(s / 24, s / 24);
  g.fillStyle = c; g.strokeStyle = c; g.lineWidth = 2.6; g.lineCap = 'round'; g.lineJoin = 'round';
  const P = (...p) => { g.beginPath(); g.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); };
  switch (name) {
    case 'photo':
      rr(g, -11, -8, 22, 17, 3.5); g.fill();
      g.fillStyle = c2 === 'rgba(0,0,0,0.25)' ? 'rgba(60,20,40,.45)' : c2;
      P(-8, 6, -3, -1, 1, 4, 4, 1, 8, 6); g.fill(); circ(g, 4.5, -3.5, 2.2); g.fill();
      break;
    case 'mail':
      rr(g, -11, -8, 22, 16, 3); g.fill();
      g.strokeStyle = c2 === 'rgba(0,0,0,0.25)' ? 'rgba(20,40,90,.5)' : c2; g.lineWidth = 2.2;
      P(-8.5, -5, 0, 1.5, 8.5, -5); g.stroke();
      break;
    case 'cal':
      rr(g, -10, -8, 20, 18, 3.5); g.fill();
      g.fillRect(-6.5, -11.5, 3.4, 6); g.fillRect(3.1, -11.5, 3.4, 6);
      g.fillStyle = c2 === 'rgba(0,0,0,0.25)' ? 'rgba(10,60,40,.5)' : c2;
      g.fillRect(-10, -4, 20, 2.2);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) g.fillRect(-7 + i * 5.3, 0.5 + j * 4.4, 3.4, 2.8);
      break;
    case 'music':
      ell(g, -5.5, 6.5, 4.6, 3.8, -0.3); g.fill(); ell(g, 6, 4.5, 4.6, 3.8, -0.3); g.fill();
      g.fillRect(-3.6, -8, 3, 14); g.fillRect(7.6, -10, 3, 14);
      P(-3.6, -8, 10.6, -11.5, 10.6, -6, -3.6, -2.5); g.fill();
      break;
    case 'skull': case 'wild':
      circ(g, 0, -2, 9.5); g.fill(); rr(g, -5.5, 3, 11, 8, 2); g.fill();
      g.fillStyle = c2 === 'rgba(0,0,0,0.25)' ? 'rgba(60,0,20,.7)' : c2;
      circ(g, -3.8, -1.5, 2.7); g.fill(); circ(g, 3.8, -1.5, 2.7); g.fill();
      g.fillRect(-2.6, 7, 1.6, 4); g.fillRect(1, 7, 1.6, 4);
      break;
    case 'key':
      g.lineWidth = 3.4; circ(g, -5.5, 0, 4.8); g.stroke();
      P(-0.5, 0, 11, 0); g.stroke(); P(7, 0, 7, 5); g.stroke(); P(11, 0, 11, 4); g.stroke();
      break;
    case 'lock':
      g.lineWidth = 3; g.beginPath(); g.arc(0, -3, 5.5, Math.PI, 0); g.lineTo(5.5, 1); g.moveTo(-5.5, -3); g.lineTo(-5.5, 1); g.stroke();
      rr(g, -9, -1, 18, 13, 3); g.fill();
      g.fillStyle = c2 === 'rgba(0,0,0,0.25)' ? 'rgba(40,20,0,.55)' : c2; circ(g, 0, 4.5, 2.3); g.fill(); g.fillRect(-1, 5, 2, 4);
      break;
    case 'eye':
      g.beginPath(); g.moveTo(-11, 0); g.quadraticCurveTo(0, -11, 11, 0); g.quadraticCurveTo(0, 11, -11, 0); g.fill();
      g.fillStyle = c2 === 'rgba(0,0,0,0.25)' ? 'rgba(30,20,50,.75)' : c2; circ(g, 0, 0, 4); g.fill();
      break;
    case 'pen':
      P(6, -10, 10, -6, -3, 7, -9, 9, -7, 3); g.closePath(); g.fill();
      break;
    case 'check': g.lineWidth = 4; P(-8, 0.5, -2.5, 6, 8.5, -6); g.stroke(); break;
    case 'cross': g.lineWidth = 4; P(-7, -7, 7, 7); g.stroke(); P(7, -7, -7, 7); g.stroke(); break;
    case 'refresh':
      g.lineWidth = 3.2;
      g.beginPath(); g.arc(0, 0, 8, -0.2, Math.PI * 0.8); g.stroke();
      g.beginPath(); g.arc(0, 0, 8, Math.PI - 0.2, Math.PI * 1.8); g.stroke();
      P(11.5, -7, 11, 1.5, 3.5, -2); g.fill(); P(-11.5, 7, -11, -1.5, -3.5, 2); g.fill();
      break;
    case 'revoke':
      g.lineWidth = 3.4; circ(g, 0, 0, 9); g.stroke(); P(-6, 6, 6, -6); g.stroke(); break;
    case 'bolt': P(3, -12, -8, 2, -1, 2, -3, 12, 8, -3, 1, -3); g.closePath(); g.fill(); break;
    case 'shield':
      g.beginPath(); g.moveTo(0, -11); g.lineTo(9, -7); g.quadraticCurveTo(9, 6, 0, 11); g.quadraticCurveTo(-9, 6, -9, -7); g.closePath(); g.fill(); break;
    case 'clock': g.lineWidth = 2.8; circ(g, 0, 0, 9.5); g.stroke(); P(0, -5, 0, 0, 4, 3); g.stroke(); break;
    case 'crown': P(-10, 7, -11, -6, -5, -1, 0, -9, 5, -1, 11, -6, 10, 7); g.closePath(); g.fill(); break;
    case 'person': circ(g, 0, -5, 5); g.fill(); g.beginPath(); g.arc(0, 11, 9.5, Math.PI, 0); g.fill(); break;
    case 'arrow': g.lineWidth = 3.6; P(-9, 0, 8, 0); g.stroke(); P(2, -7, 9, 0, 2, 7); g.stroke(); break;
    case 'ticket':
      g.beginPath(); g.moveTo(-11, -7); g.lineTo(11, -7); g.lineTo(11, -2.5); g.arc(11, 0, 2.5, -Math.PI / 2, Math.PI / 2, true); g.lineTo(11, 7); g.lineTo(-11, 7); g.lineTo(-11, 2.5); g.arc(-11, 0, 2.5, Math.PI / 2, -Math.PI / 2, true); g.fill();
      break;
  }
  g.restore();
}

// Each valet's `state` mark: a shape as well as a colour.
export function sigil(g, i, x, y, r, c) {
  g.fillStyle = c; g.strokeStyle = c;
  switch (i % 7) {
    case 0: star(g, x, y, r * 1.15, 5, 0.5); g.fill(); break;
    case 1: poly(g, [x, y - r * 1.1, x + r, y, x, y + r * 1.1, x - r, y], c); break;
    case 2: g.beginPath(); g.moveTo(x, y + r); g.bezierCurveTo(x - r * 1.7, y - r * 0.1, x - r * 0.7, y - r * 1.5, x, y - r * 0.45); g.bezierCurveTo(x + r * 0.7, y - r * 1.5, x + r * 1.7, y - r * 0.1, x, y + r); g.fill(); break;
    case 3: poly(g, [x, y - r, x + r, y + r * 0.8, x - r, y + r * 0.8], c); break;
    case 4: circ(g, x, y, r * 0.9); g.fill(); break;
    case 5: g.fillRect(x - r * 0.8, y - r * 0.8, r * 1.6, r * 1.6); break;
    case 6: g.lineWidth = r * 0.6; g.lineCap = 'round'; g.beginPath(); g.moveTo(x - r * 0.7, y - r * 0.7); g.lineTo(x + r * 0.7, y + r * 0.7); g.moveTo(x + r * 0.7, y - r * 0.7); g.lineTo(x - r * 0.7, y + r * 0.7); g.stroke(); break;
  }
}
