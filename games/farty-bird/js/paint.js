export const INK = '#2b1a2e';
export const TAU = Math.PI * 2;
export const FONT = '"Lilita One", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';

export function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.ceil(w));
  c.height = Math.max(1, Math.ceil(h));
  return c;
}
export function circle(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0, r), 0, TAU); }
export function ellipse(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(0, rx), Math.max(0, ry), rot, 0, TAU); }
export function rrect(c, x, y, w, h, r) {
  r = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + r, y);
  c.arcTo(x + w, y, x + w, y + h, r);
  c.arcTo(x + w, y + h, x, y + h, r);
  c.arcTo(x, y + h, x, y, r);
  c.arcTo(x, y, x + w, y, r);
  c.closePath();
}
export function fillStroke(c, fill, lw = 3, ink = INK) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (lw) { c.lineWidth = lw; c.strokeStyle = ink; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}
export function poly(c, pts) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
}
export function line(c, x0, y0, x1, y1, lw, col) {
  c.beginPath(); c.moveTo(x0, y0); c.lineTo(x1, y1);
  c.lineWidth = lw; c.strokeStyle = col; c.lineCap = 'round'; c.stroke();
}
export function star(c, x, y, r0, r1, n, rot = 0) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const r = i % 2 ? r0 : r1, a = rot + (i * Math.PI) / n;
    c.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  c.closePath();
}
export function text(c, s, x, y, size, fill = '#fff', { align = 'center', stroke = INK, lw = size * 0.22, base = 'middle', shadow = 0 } = {}) {
  c.font = `${size}px ${FONT}`;
  c.textAlign = align;
  c.textBaseline = base;
  c.lineJoin = 'round';
  if (shadow) {
    c.fillStyle = stroke; c.strokeStyle = stroke; c.lineWidth = lw;
    c.strokeText(s, x, y + shadow); c.fillText(s, x, y + shadow);
  }
  if (lw > 0 && stroke) { c.strokeStyle = stroke; c.lineWidth = lw; c.strokeText(s, x, y); }
  c.fillStyle = fill;
  c.fillText(s, x, y);
}
export function mix(a, b, t) {
  const pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
  const ch = s => Math.round(((pa >> s) & 255) * (1 - t) + ((pb >> s) & 255) * t);
  return `rgb(${ch(16)},${ch(8)},${ch(0)})`;
}
export const easeOutBack = t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * (t - 1) ** 3 + c1 * (t - 1) ** 2; };
export const easeOut = t => 1 - (1 - t) ** 3;
