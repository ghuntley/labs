// Canvas drawing helpers.
export const INK = '#1b1530';
export const TAU = Math.PI * 2;
export const DISPLAY = '"Bungee", "Arial Black", Impact, sans-serif';
export const BODY = '"Rubik", "Trebuchet MS", system-ui, sans-serif';

export function rr(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
export function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); }
export function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); }
export function poly(c, pts, close = true) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  if (close) c.closePath();
}
export function fs(c, fill, lw = 3, stroke = INK) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (lw) { c.lineWidth = lw; c.strokeStyle = stroke; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}
export function line(c, x1, y1, x2, y2, col, lw) {
  c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2);
  c.strokeStyle = col; c.lineWidth = lw; c.lineCap = 'round'; c.stroke();
}
// A thick outlined limb.
export function limb(c, pts, w, col, lw = 3) {
  poly(c, pts, false);
  c.lineJoin = 'round'; c.lineCap = 'round';
  c.strokeStyle = INK; c.lineWidth = w + lw * 2; c.stroke();
  c.strokeStyle = col; c.lineWidth = w; c.stroke();
}
export function star(c, x, y, r1, r2, n = 5, rot = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r2 : r1, a = rot + i * Math.PI / n;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
}
export function sparkle(c, x, y, r, col = '#fff') {
  c.beginPath();
  c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r, y);
  c.quadraticCurveTo(x, y, x, y - r);
  c.fillStyle = col; c.fill();
}
export function text(c, s, x, y, size, o = {}) {
  c.font = `${o.weight ?? (o.font === BODY ? 700 : 400)} ${size}px ${o.font ?? DISPLAY}`;
  c.textAlign = o.align ?? 'center';
  c.textBaseline = o.base ?? 'middle';
  let str = String(s);
  if (o.max) {
    const w = c.measureText(str).width;
    if (w > o.max) { size = size * o.max / w; c.font = `${o.weight ?? (o.font === BODY ? 700 : 400)} ${size}px ${o.font ?? DISPLAY}`; }
  }
  if (o.drop) {
    c.lineJoin = 'round'; c.lineWidth = o.lw ?? size * 0.22; c.strokeStyle = o.stroke ?? INK;
    c.strokeText(str, x, y + o.drop); c.fillStyle = o.stroke ?? INK; c.fillText(str, x, y + o.drop);
  }
  if (o.lw !== 0 && (o.lw || o.stroke)) {
    c.lineJoin = 'round'; c.lineWidth = o.lw ?? size * 0.22; c.strokeStyle = o.stroke ?? INK; c.strokeText(str, x, y);
  }
  c.fillStyle = o.fill ?? '#fff';
  c.fillText(str, x, y);
}
export function wrap(c, s, maxW) {
  const words = String(s).split(' '), lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (cur && c.measureText(t).width > maxW) { lines.push(cur); cur = w; } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines;
}
export function canvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w)); cv.height = Math.max(1, Math.ceil(h));
  return cv;
}
export function lin(c, x0, y0, x1, y1, ...stops) {
  const g = c.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
export function rad(c, x, y, r0, r1, ...stops) {
  const g = c.createRadialGradient(x, y, r0, x, y, r1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
const glows = new Map();
export function glow(c, x, y, r, col, a = 1) {
  let g = glows.get(col);
  if (!g) {
    g = canvas(128, 128);
    const x2 = g.getContext('2d');
    const gr = x2.createRadialGradient(64, 64, 0, 64, 64, 64);
    gr.addColorStop(0, col); gr.addColorStop(0.35, col + '88'); gr.addColorStop(1, col + '00');
    x2.fillStyle = gr; x2.fillRect(0, 0, 128, 128);
    glows.set(col, g);
  }
  const pa = c.globalAlpha, op = c.globalCompositeOperation;
  c.globalAlpha = pa * Math.min(1, a); c.globalCompositeOperation = 'lighter';
  c.drawImage(g, x - r, y - r, r * 2, r * 2);
  c.globalAlpha = pa; c.globalCompositeOperation = op;
}
export function shadow(c, x, y, rx, ry, a = 0.28) {
  ell(c, x, y, rx, ry); c.fillStyle = `rgba(20,10,40,${a})`; c.fill();
}
export const easeOut = t => 1 - (1 - t) ** 3;
export const easeIn = t => t * t * t;
export const easeBack = t => { const k = 1.70158; t -= 1; return t * t * ((k + 1) * t + k) + 1; };
export const easeInOut = t => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
