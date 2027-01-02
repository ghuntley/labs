// Built-in 2D overlays and the default drawing for minigames.
import { layout, dock, label, measure } from '../core/layout.js';
export const keys = (g, s) => String(s || '').replace(/\{(\w+)\}/g, (m, a) => (a === 'move' || g.input ? `[${g.input.label(a)}]` : m));

export const OVERLAYS = {
  // { text, sub, bg }
  card(c, w, h, s, g) { c.globalAlpha = Math.min(1, (g.clock - s.t0) * 2); if (s.bg) { c.fillStyle = s.bg; c.fillRect(0, 0, w, h); } const L = layout(w, h, g); if (s.sub) dock(c, L, 'bottom', s.sub, { weight: 500 }); dock(c, L, 'bottom', s.text, { size: L.px * 1.6, color: '#ffd76a' }); },
  // A written note, letter or label read at the side: { title, text }
  note(c, w, h, s, g) { const L = layout(w, h, g), side = L.right ? 'right' : 'top', o = { plate: 'rgba(245,228,190,0.95)', color: '#3a2410', font: 'Georgia, serif' }; if (s.title) dock(c, L, side, s.title, { ...o, size: L.px * 1.1 }); dock(c, L, side, s.text, { ...o, weight: 500, size: L.px * 0.95 }); },
  // Magic-mirror broadcast frame: { label, live }
  tv(c, w, h, s, g) { const L = layout(w, h, g); c.strokeStyle = 'rgba(212,170,70,0.9)'; c.lineWidth = Math.max(6, h * 0.015); c.strokeRect(0, 0, w, h); dock(c, L, 'bottom', (s.live === false ? '' : '● LIVE  ') + (s.label || ''), { plate: 'rgba(150,20,30,0.85)' }); },
  tint(c, w, h, s) { c.globalAlpha = s.alpha ?? 0.3; c.fillStyle = s.color || '#000'; c.fillRect(0, 0, w, h); },
  iris(c, w, h, s) { const r = Math.hypot(w, h) * 0.5 * (s.open ?? 1); c.fillStyle = '#000'; c.beginPath(); c.rect(0, 0, w, h); c.arc((s.x ?? 0.5) * w, (s.y ?? 0.5) * h, Math.max(0, r), 0, 7, true); c.fill('evenodd'); },
};

export function bar(c, x, y, w, b) {
  c.fillStyle = 'rgba(30,18,6,0.75)'; c.fillRect(x - 3, y - 3, w + 6, 18);
  if (b.lo !== undefined) { c.fillStyle = 'rgba(140,210,80,0.6)'; c.fillRect(x + w * b.lo, y, w * (b.hi - b.lo), 12); c.fillStyle = '#fff'; c.fillRect(x + w * b.v - 3, y - 5, 6, 22); }
  else { c.fillStyle = b.color || '#9ccc3c'; c.fillRect(x, y, w * Math.max(0, Math.min(1, b.v)), 12); }
}
// s: { text, bars: [{ label, v, lo, hi, color }], cursor: { x, y, tx, ty, r } }
export function drawGame(c, w, h, s, g) {
  const L = layout(w, h, g);
  if (s.text) dock(c, L, 'top', keys(g, s.text));
  for (const b of [...(s.bars || [])].reverse()) {
    const o = { size: L.px * 0.9, max: 400, plate: false }, lh = b.label ? measure(c, b.label, o).h : 0, r = L.slot('bottom', lh + 22, 400);
    if (b.label) label(c, b.label, r.cx, r.y + lh / 2, o); bar(c, r.x, r.b - 16, r.w, b);
  }
  const k = s.cursor;
  if (k) {
    if (k.tx !== undefined) { c.strokeStyle = '#ffd040'; c.lineWidth = 4; c.beginPath(); c.arc(k.tx * w, k.ty * h, (k.r || 0.06) * h, 0, 7); c.stroke(); }
    const x = k.x * w, y = k.y * h; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 12, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * 6, y + b * 6); c.lineTo(x + a * 20, y + b * 20); } c.stroke();
  }
}
