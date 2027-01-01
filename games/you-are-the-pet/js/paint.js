// Small canvas helpers shared by every painter.
export const INK = '#2a1840';
export const TAU = Math.PI * 2;
export const FONT = '"Bagel", "Arial Rounded MT Bold", "Trebuchet MS", sans-serif';
export const BODY = '"Nunito", "Trebuchet MS", system-ui, sans-serif';
export const PIX = '"Silk", ui-monospace, monospace';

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
export function ell(c, x, y, rx, ry, rot = 0) {
  c.beginPath();
  c.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot, 0, TAU);
}
export function circ(c, x, y, r) { c.beginPath(); c.arc(x, y, Math.max(0.01, r), 0, TAU); }
export function fs(c, fill, lw = 4, ink = INK) {
  if (fill) { c.fillStyle = fill; c.fill(); }
  if (lw) { c.lineWidth = lw; c.strokeStyle = ink; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke(); }
}
export function line(c, pts, lw = 4, ink = INK) {
  c.beginPath();
  c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.lineWidth = lw; c.strokeStyle = ink; c.lineJoin = 'round'; c.lineCap = 'round'; c.stroke();
}
export function curve(c, x0, y0, cx, cy, x1, y1, lw = 4, ink = INK) {
  c.beginPath(); c.moveTo(x0, y0); c.quadraticCurveTo(cx, cy, x1, y1);
  c.lineWidth = lw; c.strokeStyle = ink; c.lineCap = 'round'; c.stroke();
}
// A thick limb with an ink outline.
export function limb(c, x0, y0, cx, cy, x1, y1, w, fill, lw = 4) {
  curve(c, x0, y0, cx, cy, x1, y1, w + lw * 2, INK);
  curve(c, x0, y0, cx, cy, x1, y1, w, fill);
}
export function poly(c, pts) {
  c.beginPath(); c.moveTo(pts[0], pts[1]);
  for (let i = 2; i < pts.length; i += 2) c.lineTo(pts[i], pts[i + 1]);
  c.closePath();
}
export function star(c, x, y, r, n = 5, inner = 0.5, rot = -Math.PI / 2) {
  c.beginPath();
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, d = i % 2 ? r * inner : r;
    c.lineTo(x + Math.cos(a) * d, y + Math.sin(a) * d);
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
export function sparkle(c, x, y, r, fill = '#fff') {
  c.beginPath(); c.moveTo(x, y - r);
  c.quadraticCurveTo(x, y, x + r, y); c.quadraticCurveTo(x, y, x, y + r);
  c.quadraticCurveTo(x, y, x - r, y); c.quadraticCurveTo(x, y, x, y - r);
  c.fillStyle = fill; c.fill();
}
export function vgrad(c, y0, y1, ...stops) {
  const g = c.createLinearGradient(0, y0, 0, y1);
  stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s));
  return g;
}
export function glow(c, x, y, r, color, a = 1) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color); g.addColorStop(1, color.replace(/[\d.]+\)$/, '0)'));
  c.globalAlpha = a; c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2); c.globalAlpha = 1;
}
// Outlined display text.
export function label(c, text, x, y, size, fill = '#fff', { align = 'center', font = FONT, lw, ink = INK, weight = '', shadow = 0, base = 'middle', max } = {}) {
  c.font = `${weight} ${size}px ${font}`.trim();
  c.textAlign = align; c.textBaseline = base;
  const w = lw ?? Math.max(3, size * 0.2);
  if (w > 0) {
    c.lineJoin = 'round'; c.lineWidth = w; c.strokeStyle = ink; c.miterLimit = 2;
    if (shadow) { c.strokeText(text, x, y + shadow, max); }
    c.strokeText(text, x, y, max);
  }
  c.fillStyle = fill; c.fillText(text, x, y, max);
}
export function wrap(c, text, width) {
  const out = []; let cur = '';
  for (const word of String(text).split(' ')) {
    const next = cur ? cur + ' ' + word : word;
    if (cur && c.measureText(next).width > width) { out.push(cur); cur = word; } else cur = next;
  }
  if (cur) out.push(cur);
  return out;
}
export function canvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w)); cv.height = Math.max(1, Math.ceil(h));
  return cv;
}
export const easeOut = t => 1 - (1 - t) ** 3;
export const easeIn = t => t * t * t;
export const easeBack = t => { const k = 1.70158; t -= 1; return t * t * ((k + 1) * t + k) + 1; };
export const sat = t => (t < 0 ? 0 : t > 1 ? 1 : t);

// Chunky pixel glyphs: the toy's own idea of graphics.
const GLYPHS = {
  meal: ['....##....', '...####...', '..######..', '..######..', '.########.', '.########.', '###....###', '###.##.###', '###.##.###', '.########.'],
  cake: ['....#.....', '....#.....', '...###....', '..#####...', '.#######..', '.########.', '##########', '.#.#..#.#.', '.########.', '..######..'],
  flush: ['..........', '...###....', '..#####.#.', '.##...###.', '.##....#..', '..........', '.##..##..#', '#..##..##.', '..........', '..........'],
  toy: ['...####...', '..##..##..', '.#..##..#.', '#..####..#', '#.######.#', '#.######.#', '#..####..#', '.#..##..#.', '..##..##..', '...####...'],
  meds: ['........##', '.......###', '......###.', '..#..###..', '...####...', '...###....', '..####....', '.#..#.#...', '#....#....', '..........'],
  heart: ['.##...##.', '####.####', '#########', '#########', '.#######.', '..#####..', '...###...', '....#....'],
  bolt: ['...###', '..###.', '.###..', '######', '..###.', '.##...', '##....', '#.....'],
  note: ['..####', '..#..#', '..#..#', '..#..#', '###.##', '###.##'],
};
export function glyph(c, id, x, y, size, fill) {
  const g = GLYPHS[id]; if (!g) return;
  const n = g[0].length, p = size / n, ox = x - size / 2, oy = y - (g.length * p) / 2;
  c.fillStyle = fill; c.beginPath();
  for (let j = 0; j < g.length; j++) for (let i = 0; i < n; i++) if (g[j][i] === '#') c.rect(ox + i * p, oy + j * p, p + 0.4, p + 0.4);
  c.fill();
}
