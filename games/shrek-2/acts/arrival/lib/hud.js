// Canvas cues for the act's mechanics. Words stay docked at the edges; the middle gets only wordless shapes.
import { layout, dock, label, measure, project } from '../../../core/layout.js';
import { clamp } from '../../../core/math.js';

export const C = { ink: 'rgba(38,24,10,0.78)', gold: '#ffd76a', cream: '#fff6dc', green: '#9ccc3c', red: '#e8604a', pink: '#ff8fc8', blue: '#7cc4ff', dim: 'rgba(255,246,220,0.25)' };
export const keys = (g, s) => String(s || '').replace(/\{(\w+)\}/g, (m, a) => `[${g.input.label(a)}]`);

export function pill(c, x, y, w, h, fill, stroke) {
  c.beginPath(); if (c.roundRect) c.roundRect(x, y, Math.max(0, w), h, Math.min(h / 2, 10)); else c.rect(x, y, w, h);
  if (fill) { c.fillStyle = fill; c.fill(); } if (stroke) { c.strokeStyle = stroke; c.lineWidth = 2; c.stroke(); }
}
export function ring(c, x, y, r, color = C.gold, width = 4, frac = 1) {
  c.strokeStyle = 'rgba(30,18,6,0.6)'; c.lineWidth = width + 3; c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2); c.stroke();
  c.strokeStyle = color; c.lineWidth = width; c.beginPath(); c.arc(x, y, Math.max(0.1, r), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(frac)); c.stroke();
}
export function star(c, x, y, r, fill, n = 5) {
  c.beginPath(); for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.closePath(); c.fillStyle = fill; c.fill();
}
export function arrow(c, x, y, r, dir, fill) {
  c.save(); c.translate(x, y); c.rotate({ up: 0, right: Math.PI / 2, down: Math.PI, left: -Math.PI / 2 }[dir] || 0);
  c.beginPath(); c.moveTo(0, -r); c.lineTo(r * 0.9, 0); c.lineTo(r * 0.35, 0); c.lineTo(r * 0.35, r); c.lineTo(-r * 0.35, r); c.lineTo(-r * 0.35, 0); c.lineTo(-r * 0.9, 0); c.closePath();
  c.fillStyle = fill; c.fill(); c.strokeStyle = C.ink; c.lineWidth = 2; c.stroke(); c.restore();
}
// A docked gauge. b: { label, v, lo, hi, color, ghost, ticks }
export function gauge(c, L, b, side = 'bottom') {
  if (b.label && L.short) {
    // Short screens: the label sits beside the bar.
    const o = { size: 12, max: 130, plate: false }, m = measure(c, b.label, o), r = L.slot(side, 20, 400), x = r.x + m.w + 10, w = r.r - x;
    label(c, b.label, r.x + m.w / 2, r.cy, o); return bar(c, { x, w, r: r.r, b: r.b }, b);
  }
  const o = { size: Math.max(13, L.px * 0.85), max: 380, plate: false }, lh = b.label ? measure(c, b.label, o).h : 0;
  const r = L.slot(side, lh + 20, 360);
  if (lh) label(c, b.label, r.cx, r.y + lh / 2, o);
  return bar(c, r, b);
}
function bar(c, r, b) {
  const y = r.b - 16;
  pill(c, r.x - 3, y - 3, r.w + 6, 18, C.ink, 'rgba(255,215,106,0.5)');
  if (b.ghost !== undefined) pill(c, r.x, y, r.w * clamp(b.ghost), 12, 'rgba(255,240,220,0.6)');
  if (b.lo !== undefined) {
    pill(c, r.x + r.w * b.lo, y, r.w * (b.hi - b.lo), 12, b.color || C.green);
    if (b.core) pill(c, r.x + r.w * b.core[0], y, r.w * (b.core[1] - b.core[0]), 12, C.gold);
    if (b.fill) pill(c, r.x, y + 4, r.w * clamp(b.v), 4, C.cream);
    const x = r.x + r.w * clamp(b.v); c.fillStyle = '#fff'; c.strokeStyle = C.ink; c.lineWidth = 2;
    c.beginPath(); c.moveTo(x, y - 8); c.lineTo(x + 7, y + 6); c.lineTo(x, y + 20); c.lineTo(x - 7, y + 6); c.closePath(); c.fill(); c.stroke();
  } else pill(c, r.x, y, r.w * clamp(b.v), 12, b.color || C.green);
  return r;
}
export function pips(c, L, n, of, color = C.gold, side = 'bottom') {
  const s = L.short ? 16 : 22, r = L.slot(side, s + 4, of * (s + 6));
  for (let i = 0; i < of; i++) star(c, r.x + (i + 0.5) * (r.w / of), r.cy, s / 2, i < n ? color : C.dim);
  return r;
}
// Standard frame: instruction on top, gauges and pips below, then any world cues.
export function hud(c, w, h, s, g) {
  const L = layout(w, h, g);
  if (s.cues) s.cues(c, w, h, s, g, L);
  if (s.text) dock(c, L, 'top', keys(g, s.text), { size: L.short ? 14 : L.px });
  if (s.pips) pips(c, L, s.pips[0], s.pips[1], s.pipColor);
  for (const b of [...(s.gauges || [])].reverse()) if (b) gauge(c, L, b);
  return L;
}
// World-anchored ring.
export function mark(c, g, w, h, p, r = 26, color = C.gold, frac = 1) { const [x, y, z] = project(g, p, w, h); if (z > 0.1) ring(c, x, y, r, color, 4, frac); return [x, y, z]; }
export { project, layout, dock };
