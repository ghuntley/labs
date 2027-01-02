// Canvas painters for act 2. Words stay in the edge bands from core/layout.js; the middle gets wordless shapes only.
import { layout, dock, label, measure, project } from '../../../core/layout.js';
import { clamp } from '../../../core/math.js';
export { layout, dock, label, measure, project };

export const keys = (g, s) => String(s || '').replace(/\{(\w+)\}/g, (m, a) => `[${g.input.label(a)}]`);
export const GOLD = '#ffd76a', CREAM = '#fff6dc', INK = '#3a2410', PLATE = 'rgba(38,24,10,0.74)';

export function rr(c, x, y, w, h, r) {
  r = Math.max(0, Math.min(r, w / 2, h / 2));
  c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
}

// A chunky storybook gauge. b: { v, lo, hi, color, lag }
export function gauge(c, x, y, w, h, b) {
  rr(c, x - 3, y - 3, w + 6, h + 6, h / 2 + 3); c.fillStyle = 'rgba(30,18,6,0.8)'; c.fill();
  c.lineWidth = 1.5; c.strokeStyle = 'rgba(255,215,106,0.55)'; c.stroke();
  if (b.lo !== undefined) {
    c.fillStyle = 'rgba(255,255,255,0.12)'; rr(c, x, y, w, h, h / 2); c.fill();
    c.fillStyle = b.zone || 'rgba(140,215,90,0.85)'; rr(c, x + w * b.lo, y, Math.max(2, w * (b.hi - b.lo)), h, 4); c.fill();
    // Tick marks so the zone reads without colour.
    c.fillStyle = '#fff'; c.fillRect(x + w * b.lo - 1, y - 4, 2, h + 8); c.fillRect(x + w * b.hi - 1, y - 4, 2, h + 8);
    const mx = x + w * clamp(b.v);
    c.beginPath(); c.moveTo(mx, y - h * 0.7); c.lineTo(mx + h * 0.6, y + h / 2); c.lineTo(mx, y + h * 1.7); c.lineTo(mx - h * 0.6, y + h / 2); c.closePath();
    c.fillStyle = b.color || '#fff'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#2a1808'; c.stroke();
  } else {
    if (b.lag > b.v) { c.fillStyle = 'rgba(255,240,200,0.6)'; rr(c, x, y, Math.max(h, w * clamp(b.lag)), h, h / 2); c.fill(); }
    if (b.v > 0.005) {
      c.fillStyle = b.color || '#9ccc3c'; rr(c, x, y, Math.max(h, w * clamp(b.v)), h, h / 2); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.28)'; rr(c, x + 3, y + 2, Math.max(0, w * clamp(b.v) - 6), h * 0.3, h * 0.15); c.fill();
    }
  }
}

// Standard frame for a bespoke game: instruction on top, gauges at the bottom.
export function frame(c, w, h, s, g) {
  const L = layout(w, h, g);
  if (s.text) dock(c, L, 'top', keys(g, s.text), { size: L.short ? L.px * 0.95 : L.px });
  for (const b of [...(s.bars || [])].reverse()) {
    const o = { size: Math.max(12, L.px * 0.85), max: 380, plate: false }, lh = b.label ? measure(c, b.label, o).h : 0, gh = L.short ? 9 : 12;
    const r = L.slot('bottom', lh + gh + 12, 380);
    if (b.label) label(c, b.label, r.cx, r.y + lh / 2, o);
    gauge(c, r.x + 6, r.b - gh - 6, r.w - 12, gh, b);
  }
  return L;
}

export function ring(c, x, y, r, color = GOLD, lw = 4, frac = 1) {
  c.strokeStyle = color; c.lineWidth = lw; c.beginPath(); c.arc(x, y, Math.max(0.1, r), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * frac); c.stroke();
}
export function disc(c, x, y, r, color) { c.fillStyle = color; c.beginPath(); c.arc(x, y, Math.max(0.1, r), 0, Math.PI * 2); c.fill(); }
export function star(c, x, y, r, color = GOLD, rot = 0) {
  c.beginPath();
  for (let i = 0; i < 10; i++) { const a = rot + (i * Math.PI) / 5 - Math.PI / 2, k = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * k, y + Math.sin(a) * k); }
  c.closePath(); c.fillStyle = color; c.fill();
}
export function heart(c, x, y, r, color = '#ff5c8a') {
  c.beginPath(); c.moveTo(x, y + r * 0.9);
  c.bezierCurveTo(x - r * 1.5, y - r * 0.1, x - r * 0.7, y - r * 1.3, x, y - r * 0.4);
  c.bezierCurveTo(x + r * 0.7, y - r * 1.3, x + r * 1.5, y - r * 0.1, x, y + r * 0.9);
  c.fillStyle = color; c.fill();
}
export function drop(c, x, y, r, color = '#7cc8ff') {
  c.beginPath(); c.moveTo(x, y - r * 1.6); c.bezierCurveTo(x + r * 0.4, y - r * 0.8, x + r, y - r * 0.3, x + r, y + r * 0.2);
  c.arc(x, y + r * 0.2, r, 0, Math.PI); c.bezierCurveTo(x - r, y - r * 0.3, x - r * 0.4, y - r * 0.8, x, y - r * 1.6);
  c.fillStyle = color; c.fill(); disc(c, x - r * 0.35, y, r * 0.22, 'rgba(255,255,255,0.8)');
}
export function arrow(c, x, y, r, dir, color = GOLD) {
  c.save(); c.translate(x, y); c.rotate(dir); c.beginPath();
  c.moveTo(r, 0); c.lineTo(0, -r * 0.8); c.lineTo(0, -r * 0.32); c.lineTo(-r, -r * 0.32); c.lineTo(-r, r * 0.32); c.lineTo(0, r * 0.32); c.lineTo(0, r * 0.8); c.closePath();
  c.fillStyle = color; c.fill(); c.lineWidth = 3; c.strokeStyle = 'rgba(40,20,5,0.8)'; c.stroke(); c.restore();
}
// Ground ellipse under a world point.
export function groundRing(c, g, w, h, p, r, color, fill) {
  const pts = [];
  for (let i = 0; i <= 24; i++) { const a = (i / 24) * Math.PI * 2, q = project(g, [p[0] + Math.cos(a) * r, p[1] + 0.05, p[2] + Math.sin(a) * r], w, h); if (q[2] < 0.2) return; pts.push(q); }
  c.beginPath(); pts.forEach((q, i) => (i ? c.lineTo(q[0], q[1]) : c.moveTo(q[0], q[1]))); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); }
  c.lineWidth = 3; c.strokeStyle = color; c.stroke();
}
// Marker over a world point, clamped to the screen edge when outside.
export function beacon(c, g, w, h, p, t, color = GOLD) {
  let [x, y, z] = project(g, p, w, h); const m = 28;
  if (z < 0) { x = w - x; y = h - m; }
  const off = x < m || x > w - m || y < m || y > h - m || z < 0;
  x = clamp(x, m, w - m); y = clamp(y, m, h - m);
  if (off) arrow(c, x, y, 14, Math.atan2(y - h / 2, x - w / 2), color);
  else { const r = 12 + Math.sin(t * 6) * 3; ring(c, x, y, r + 8, 'rgba(40,20,5,0.6)', 6); ring(c, x, y, r + 8, color, 3); star(c, x, y, r * 0.7, color, t); }
}
export function vignette(c, w, h, color, a) {
  if (a <= 0.01) return;
  const gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.hypot(w, h) * 0.55);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, color);
  c.save(); c.globalAlpha = clamp(a); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.restore();
}
// Pips for lives or progress.
export function pips(c, L, n, of, draw = (c, x, y, r, on) => star(c, x, y, r, on ? GOLD : 'rgba(255,255,255,0.25)')) {
  const r = L.short ? 8 : 11, r0 = L.slot('top', r * 2.6, of * r * 2.8);
  for (let i = 0; i < of; i++) draw(c, r0.cx + (i - (of - 1) / 2) * r * 2.8, r0.cy, r, i < n);
}

// A parchment card with a heading, kept to one edge.
export function card(c, w, h, s, g) {
  const L = layout(w, h, g), font = 'Georgia, serif';
  const fit = (max, k) => {
    const a = { size: Math.max(12, L.px * 1.05 * k), max, plate: false, font }, b = { size: Math.max(11, L.px * 0.9 * k), max, plate: false, font, weight: 500 };
    const A = measure(c, s.title || '', a), B = measure(c, s.text || '', b), pad = b.size * 0.7;
    return { a, b, A, B, pad, w: Math.max(A.w, B.w) + pad * 2, h: A.h + B.h + pad * 2 + 4 };
  };
  let side = L.right && L.right.w > 150 ? 'right' : 'top', F;
  for (const k of [1, 0.9, 0.8]) { F = fit(Math.min(L[side].w, 520) - 24, k); if (F.h <= L[side].h) break; }
  if (F.h > L[side].h && side === 'right') { const G = fit(Math.min(L.top.w, 520) - 24, 0.85); if (G.h <= L.top.h) { side = 'top'; F = G; } }
  const r = L.slot(side, F.h, F.w);
  c.save(); c.globalAlpha = clamp((g.clock - (s.t0 || 0)) * 5);
  rr(c, r.x, r.y, r.w, r.h, 8); c.fillStyle = 'rgba(245,230,196,0.96)'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#8a5a2a'; c.stroke();
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const put = (m, o, y, col) => { c.font = `${o.weight || 700} ${Math.round(o.size)}px ${font}`; c.fillStyle = col; m.lines.forEach((l, i) => c.fillText(l, r.cx, y + o.size * 1.3 * (i + 0.5))); };
  put(F.A, F.a, r.y + F.pad, '#7a2a18'); put(F.B, F.b, r.y + F.pad + F.A.h + 4, INK);
  c.restore();
}
