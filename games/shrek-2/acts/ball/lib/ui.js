// Canvas painters for act 3. Words go in the edge slots; the middle of the screen gets shapes only.
import { layout, dock, label, measure, project } from '../../../core/layout.js';
import { clamp } from '../../../core/math.js';
export { layout, dock, label, measure, project };

export const GOLD = '#f6c85a', CREAM = '#fff4d6', INK = '#3a220e', LEAF = '#9cc93c', RED = '#ff6a4a', PINK = '#ff7eb6', SKY = '#7fd0ff', PLATE = 'rgba(38,24,10,0.74)';
export const keys = (g, s) => String(s || '').replace(/\{(\w+)\}/g, (_, a) => (g.input.device === 'touch' ? g.input.label(a) : `[${g.input.label(a)}]`));

export function rr(c, x, y, w, h, r) { r = Math.max(0, Math.min(r, w / 2, h / 2)); c.beginPath(); if (c.roundRect) c.roundRect(x, y, Math.max(0, w), Math.max(0, h), r); else c.rect(x, y, w, h); }
export function disc(c, x, y, r, col) { c.fillStyle = col; c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, 6.2832); c.fill(); }
export function ring(c, x, y, r, col = GOLD, lw = 4, f = 1) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(x, y, Math.max(0.1, r), -1.5708, -1.5708 + 6.2832 * clamp(f)); c.stroke(); }
export function panel(c, L, h, w = 440, side = 'bottom') { const r = L.slot(side, h, w); c.fillStyle = PLATE; rr(c, r.x, r.y, r.w, r.h, 14); c.fill(); c.strokeStyle = 'rgba(244,214,150,0.35)'; c.lineWidth = 2; rr(c, r.x, r.y, r.w, r.h, 14); c.stroke(); return r; }
export const say = (c, L, s, x, y, o = {}) => label(c, s, x, y, { size: Math.max(12, L.px * 0.92), plate: false, ...o });
export const title = (c, L, g, s) => { if (s) dock(c, L, 'top', keys(g, s)); };

export function bar(c, x, y, w, h, v, col = LEAF, lag) {
  c.fillStyle = 'rgba(0,0,0,0.55)'; rr(c, x, y, w, h, h / 2); c.fill();
  if (lag > v) { c.fillStyle = 'rgba(255,240,200,0.55)'; rr(c, x, y, Math.max(h, w * clamp(lag)), h, h / 2); c.fill(); }
  if (v > 0.01) { c.fillStyle = col; rr(c, x, y, Math.max(h, w * clamp(v)), h, h / 2); c.fill(); }
  c.strokeStyle = 'rgba(255,240,210,0.7)'; c.lineWidth = 1.5; rr(c, x, y, w, h, h / 2); c.stroke();
}
// A track with a target zone and a marker. The zone is bracketed so it reads without colour.
export function zone(c, x, y, w, h, v, lo, hi, o = {}) {
  c.fillStyle = 'rgba(0,0,0,0.55)'; rr(c, x, y, w, h, 6); c.fill();
  if (o.fill) { c.fillStyle = o.fill; rr(c, x, y, Math.max(4, w * clamp(v)), h, 6); c.fill(); }
  const a = x + w * clamp(lo), b = x + w * clamp(hi);
  c.fillStyle = o.zone || 'rgba(150,220,80,0.6)'; c.fillRect(a, y - 4, b - a, h + 8);
  c.strokeStyle = '#fff'; c.lineWidth = 2.5; c.strokeRect(a, y - 4, b - a, h + 8);
  const m = x + w * clamp(v), inside = v >= lo && v <= hi;
  c.beginPath(); c.moveTo(m, y - 10); c.lineTo(m + 9, y + h / 2); c.lineTo(m, y + h + 10); c.lineTo(m - 9, y + h / 2); c.closePath();
  c.fillStyle = inside ? '#fff' : o.bad || GOLD; c.fill(); c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
}
export function star(c, x, y, r, col = GOLD, rot = 0) {
  c.beginPath(); for (let i = 0; i < 10; i++) { const a = rot + (i * Math.PI) / 5 - 1.5708, k = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  c.closePath(); c.fillStyle = col; c.fill();
}
export function heart(c, x, y, r, col = PINK) {
  c.beginPath(); c.moveTo(x, y + r * 0.9); c.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.3, x, y - r * 0.4); c.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
  c.fillStyle = col; c.fill();
}
export function arrow(c, x, y, r, dir, col = GOLD) {
  c.save(); c.translate(x, y); c.rotate(dir); c.beginPath();
  c.moveTo(r, 0); c.lineTo(0, -r * 0.8); c.lineTo(0, -r * 0.32); c.lineTo(-r, -r * 0.32); c.lineTo(-r, r * 0.32); c.lineTo(0, r * 0.32); c.lineTo(0, r * 0.8); c.closePath();
  c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(40,20,5,0.8)'; c.stroke(); c.restore();
}
export function eye(c, x, y, r, open = 1, col = CREAM) {
  c.beginPath(); c.moveTo(x - r, y); c.quadraticCurveTo(x, y - r * 1.1 * open, x + r, y); c.quadraticCurveTo(x, y + r * 1.1 * open, x - r, y); c.closePath();
  c.fillStyle = col; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
  if (open > 0.3) { disc(c, x, y, r * 0.36 * open, INK); disc(c, x - r * 0.1, y - r * 0.1, r * 0.1, '#fff'); }
}
export function note(c, x, y, r, col = GOLD) {
  disc(c, x, y, r * 0.5, col); c.fillStyle = col; c.fillRect(x + r * 0.3, y - r * 1.6, r * 0.22, r * 1.6); c.fillRect(x + r * 0.3, y - r * 1.6, r * 0.8, r * 0.35);
}
export function pips(c, x, y, n, of, r = 9, draw) {
  for (let i = 0; i < of; i++) { const px = x + (i - (of - 1) / 2) * r * 2.7; if (draw) draw(c, px, y, r, i < n); else { star(c, px, y, r * 1.2, i < n ? GOLD : 'rgba(255,255,255,0.25)'); } }
}
export function vignette(c, w, h, col, a) {
  if (a <= 0.01) return;
  const gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.55);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, col);
  c.save(); c.globalAlpha = clamp(a); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.restore();
}
// Ring over a world point; an arrow at the edge when off screen.
export function beacon(c, g, w, h, p, col = GOLD, icon) {
  let [x, y, z] = project(g, p, w, h); const m = 30, t = g.clock;
  if (z < 0) { x = w - x; y = h - m; }
  const off = z < 0 || x < m || x > w - m || y < m || y > h - m;
  x = clamp(x, m, w - m); y = clamp(y, m, h - m);
  if (off) return arrow(c, x, y, 14, Math.atan2(y - h / 2, x - w / 2), col);
  const r = 13 + Math.sin(t * 6) * 3;
  ring(c, x, y, r + 7, 'rgba(40,20,5,0.6)', 6); ring(c, x, y, r + 7, col, 3);
  (icon || star)(c, x, y, r * 0.7, col);
}
export function at(g, p, w, h) { const q = project(g, p, w, h); return q[2] > 0.1 ? q : null; }

// Standard frame: instruction on top, labelled bars below. s.bars: [{ label, v, color, lo, hi, fill, lag }]
export function frame(c, w, h, s, g) {
  const L = layout(w, h, g); title(c, L, g, s.text);
  const bars = s.bars || []; if (!bars.length) return L;
  const row = L.short ? 40 : 50, r = panel(c, L, row * bars.length + 12, 440);
  bars.forEach((b, i) => {
    const y = r.y + 6 + i * row, x = r.x + 22, W = r.w - 44, bh = L.short ? 10 : 13;
    if (b.label) say(c, L, keys(g, b.label), r.cx, y + row * 0.3, { max: r.w - 20, color: b.tint || CREAM, size: Math.max(12, L.px * (L.short ? 0.85 : 0.92)) });
    if (b.lo !== undefined) zone(c, x, y + row * 0.62, W, bh, b.v, b.lo, b.hi, b); else bar(c, x, y + row * 0.62, W, bh, b.v, b.color, b.lag);
  });
  return L;
}

// Leaded-glass window seen from outside while eavesdropping.
export function lattice(c, w, h, s = {}) {
  const a = s.a ?? 0.5; c.save(); c.globalAlpha = a; c.strokeStyle = '#1c1612'; c.lineWidth = Math.max(3, h * 0.006);
  const R = Math.max(46, h * 0.11), dx = R * 1.75, dy = R * 1.5; c.beginPath();
  for (let j = -1; j * dy < h + R; j++) for (let i = -1; i * dx < w + R; i++) {
    const x = i * dx + (j % 2 ? dx / 2 : 0), y = j * dy;
    // Keep the centre clearer.
    if (Math.hypot((x - w / 2) / w, (y - h / 2) / h) < 0.3) continue;
    for (let k = 0; k < 8; k++) { const an = (k / 8) * 6.2832 + 0.39; k ? c.lineTo(x + Math.cos(an) * R * 0.92, y + Math.sin(an) * R * 0.92) : c.moveTo(x + Math.cos(an) * R * 0.92, y + Math.sin(an) * R * 0.92); } c.closePath();
  }
  c.stroke(); c.restore(); vignette(c, w, h, '#0c0806', 0.9);
}
// Handheld police-show camera.
export function copcam(c, w, h, s, g) {
  const L = layout(w, h, g), m = Math.max(14, h * 0.04), k = Math.min(w, h) * 0.08;
  c.strokeStyle = 'rgba(255,255,255,0.75)'; c.lineWidth = 3; c.beginPath();
  for (const [x, y, i, j] of [[m, m, 1, 1], [w - m, m, -1, 1], [m, h - m, 1, -1], [w - m, h - m, -1, -1]]) { c.moveTo(x + i * k, y); c.lineTo(x, y); c.lineTo(x, y + j * k); }
  c.stroke();
  if (Math.floor(g.clock * 1.5) % 2 === 0) disc(c, m + 18, h - m - 18, 7, '#ff3030');
  c.fillStyle = 'rgba(0,0,0,0.06)'; for (let y = 0; y < h; y += 6) c.fillRect(0, y, w, 2);
  if (s.label && !g.ui.game) dock(c, L, L.left ? 'left' : 'bottom', s.label, { plate: 'rgba(20,40,110,0.85)', size: L.px * 0.9 });
  if (s.rew) { c.fillStyle = 'rgba(255,255,255,0.12)'; for (let i = 0; i < 5; i++) c.fillRect(0, ((g.clock * 400 + i * 173) % h), w, 6 + i * 3); }
}
// A clock face tucked at the edge.
export function clockFace(c, x, y, r, mins, glow = 0) {
  if (glow > 0) disc(c, x, y, r * (1.25 + glow * 0.3), `rgba(255,210,110,${0.35 * glow})`);
  disc(c, x, y, r + 4, '#8a6420'); disc(c, x, y, r, '#f6e7c0');
  c.fillStyle = INK; for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; disc(c, x + Math.sin(a) * r * 0.82, y - Math.cos(a) * r * 0.82, i % 3 ? 1.6 : 3, INK); }
  const hand = (a, l, wd) => { c.strokeStyle = INK; c.lineWidth = wd; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.sin(a) * l, y - Math.cos(a) * l); c.stroke(); };
  hand((-mins / 720) * 6.2832, r * 0.5, 5); hand((-mins / 60) * 6.2832, r * 0.75, 3); disc(c, x, y, 4, '#8a6420');
}
