// Edge-docked canvas widgets for crown activities. Importable in node.
import { layout, dockText, say, plate, project, measure } from '../../../core/layout.js';

export const GOLD = '#f2b632', GREEN = '#8cd246', RED = '#e8574a', CREAM = '#fff4dc', BLUE = '#6ac0f0';

// Reserve a rectangle that cannot spill into the clear zone.
export function slot(L, h, w = 420, dock = 'bottom') {
  const fits = d => L[d] && L[d].h >= h;
  const d = fits(dock) ? dock : fits('top') ? 'top' : fits('bottom') ? 'bottom' : null;
  if (!d) { const D = L.top.h >= L.bottom.h ? L.top : L.bottom; const hh = Math.max(10, Math.min(h, D.h)); const r = L.claim(D === L.top ? 'top' : 'bottom', hh, w); return { ...r, tight: true }; }
  return L.claim(d, h, w);
}
export function text(c, L, t, dock = 'top', o = {}) {
  if (!t) return; const opt = { size: L.px, max: Math.min(L[dock]?.w || 400, 560), ...o }; let m = measure(c, t, opt);
  let d = dock; if (L[d].h < m.h) d = d === 'top' ? 'bottom' : 'top';
  if (L[d].h < m.h) { opt.size = 13; m = measure(c, t, opt); if (L[d].h < m.h) return; }
  return dockText(c, L, d, t, opt);
}
// Horizontal gauge. {v, lo, hi, label, color, mark}
export function gauge(c, L, b) {
  const r = slot(L, 46, 420, b.dock || 'bottom'); if (r.tight && r.h < 40) { plate(c, r.x, r.y, r.w, Math.min(10, r.h), 5, 'rgba(0,0,0,0.6)'); fill(c, r.x, r.y, r.w, Math.min(10, r.h), b); return r; }
  plate(c, r.x - 8, r.y, r.w + 16, r.h, 12);
  if (b.label) say(c, b.label, r.cx, r.y + 13, { size: Math.min(16, L.px * 0.85), plate: false, max: r.w + 200 });
  const y = r.y + 27; plate(c, r.x, y, r.w, 12, 6, 'rgba(0,0,0,0.6)'); fill(c, r.x, y, r.w, 12, b); return r;
}
function fill(c, x, y, w, h, b) {
  const v = Math.max(0, Math.min(1, b.v));
  if (b.lo !== undefined) { plate(c, x + w * b.lo, y, Math.max(4, w * (b.hi - b.lo)), h, 4, b.zone || 'rgba(140,210,70,0.9)'); if (b.core) plate(c, x + w * b.core[0], y, Math.max(3, w * (b.core[1] - b.core[0])), h, 3, GOLD); plate(c, x + w * v - 4, y - 4, 8, h + 8, 4, '#fff'); }
  else if (v > 0.005) plate(c, x, y, Math.max(h, w * v), h, h / 2, b.color || GOLD);
}
// Row of pips.
export function pips(c, L, n, of, o = {}) {
  const k = Math.min(of, 12), s = 22, r = slot(L, 30, k * s + 16, o.dock || 'bottom'); if (r.h < 24) return;
  plate(c, r.x, r.y, r.w, r.h, 15);
  for (let i = 0; i < k; i++) { const on = i < Math.round(n / of * k); c.fillStyle = (o.states && o.states[i]) || (on ? o.color || GOLD : 'rgba(255,255,255,0.22)'); c.beginPath(); c.arc(r.cx + (i - (k - 1) / 2) * s, r.cy, on ? 8 : 6, 0, 7); c.fill(); }
}
// Ring marker on a world point (no text).
export function ringAt(c, g, w, h, p, r = 24, col = GOLD, lw = 3) { const [x, y, z] = project(g, p, w, h); if (z <= 0) return null; c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = lw + 3; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); return [x, y]; }
export function reticle(c, x, y, col = '#fff') { c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 14, 0, 7); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(x + a * 8, y + b * 8); c.lineTo(x + a * 22, y + b * 22); } c.stroke(); }
// Shrinking timing ring.
export function timer(c, x, y, u, col = GOLD) { c.strokeStyle = 'rgba(255,255,255,0.8)'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 18, 0, 7); c.stroke(); c.strokeStyle = col; c.lineWidth = 5; c.beginPath(); c.arc(x, y, 18 + Math.max(0, 1 - u) * 60, 0, 7); c.stroke(); }

// Standard drawing driven by state fields: s.say, s.gauges, s.pips, s.rings, s.paint
export function drawStd(c, w, h, s, g, fmt = t => t) {
  const L = layout(w, h, g);
  if (s.rings) for (const m of s.rings) if (m) ringAt(c, g, w, h, m.p || m, m.r || 24, m.col || GOLD);
  s.paint?.(c, w, h, s, g, L);
  if (s.gauges) for (const b of s.gauges) if (b) gauge(c, L, b);
  if (s.pips) pips(c, L, s.pips[0], s.pips[1], s.pips[2]);
  if (s.say) text(c, L, fmt(s.say), 'top');
}
