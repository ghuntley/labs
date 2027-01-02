// Built-in 2D overlays for g.screen() and default drawing for activities. Words stay at the edges.
import { layout, dockText, measure, say, plate, project } from '../core/layout.js';

export const SCREENS = {
  // {text, sub, bg}
  card(c, w, h, s, g) {
    const L = layout(w, h, g); c.globalAlpha = Math.min(1, (g.realTime - s.t0) * 2.5);
    if (s.bg) { c.fillStyle = s.bg; c.fillRect(0, 0, w, h); }
    if (s.sub) dockText(c, L, 'bottom', s.sub, { size: L.px, weight: 600 });
    dockText(c, L, 'bottom', s.text, { size: Math.round(L.px * 1.6), color: s.color || '#ffe08a' });
  },
  // A written note, sign or headline read at the edge: {title, text, lines}
  note(c, w, h, s, g) {
    const L = layout(w, h, g), dock = L.right ? 'right' : 'top', o = { plate: 'rgba(244,228,190,0.96)', color: '#3a2410', max: L.right ? Math.max(L.right.w, 200) : Math.min(w - 24, 420) };
    dockText(c, L, dock, s.title, { ...o, size: L.px * 1.15, weight: 800 });
    dockText(c, L, dock, s.text || (s.lines || []).join('\n'), { ...o, size: L.px * 0.95, weight: 600 });
  },
  tint(c, w, h, s) { c.globalAlpha = s.alpha ?? 0.3; c.fillStyle = s.color || '#000'; c.fillRect(0, 0, w, h); },
  // Looking through something round: {kind:'scope'}
  scope(c, w, h) { const r = Math.min(w, h) * 0.46, gr = c.createRadialGradient(w / 2, h / 2, r * 0.85, w / 2, h / 2, r); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, '#000'); c.fillStyle = gr; c.fillRect(0, 0, w, h); },
};

export function bar(c, L, b, dock = 'bottom') {
  const px = L.px, lab = b.label ? measure(c, b.label, { size: px * 0.9, max: 400, plate: false }) : { h: 0 };
  const r = L.claim(dock, lab.h + 22, 400), y = r.b - 16;
  plate(c, r.x - 8, r.y - 4, r.w + 16, r.h + 8, 12);
  if (b.label) say(c, b.label, r.cx, r.y + lab.h / 2, { size: px * 0.9, max: 400, plate: false });
  plate(c, r.x, y, r.w, 12, 6, 'rgba(0,0,0,0.55)');
  const v = Math.max(0, Math.min(1, b.v));
  if (b.lo !== undefined) { plate(c, r.x + r.w * b.lo, y, r.w * (b.hi - b.lo), 12, 4, 'rgba(140,210,70,0.8)'); plate(c, r.x + r.w * v - 4, y - 5, 8, 22, 4, '#fff'); }
  else if (v > 0) plate(c, r.x, y, Math.max(12, r.w * v), 12, 6, b.color || '#f2b632');
  return r;
}

// state: {text, bars:[{label,v,lo,hi,color}], cursor:{x,y,tx,ty,r}}
export function drawActivity(c, w, h, s, g, fmt = t => t) {
  const L = layout(w, h, g);
  if (s.text) dockText(c, L, 'top', fmt(s.text));
  for (const b of [...(s.bars || [])].reverse()) bar(c, L, b);
  if (s.notes) {
    const r = L.claim('bottom', 44, 520), x0 = r.x + 30; plate(c, r.x, r.y, r.w, r.h, 22);
    c.strokeStyle = '#ffe08a'; c.lineWidth = 4; c.beginPath(); c.arc(x0, r.cy, 16, 0, 7); c.stroke();
    for (const n of s.notes) { const x = x0 + (n.t - s.t) * 220; if (n.hit === 1 || x > r.r - 10 || x < r.x) continue; c.fillStyle = n.hit < 0 ? '#777' : ['#f2b632', '#8cd246', '#6ac0f0'][n.lane] || '#fff'; c.beginPath(); c.arc(x, r.cy, 11, 0, 7); c.fill(); }
  }
  if (s.targets && s.posOf) for (const m of s.targets) if (!m.hit) { const [x, y, z] = project(g, s.posOf(m), w, h); if (z > 0) { c.strokeStyle = '#ffd34a'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 22, 0, 7); c.stroke(); } }
  const k = s.cursor;
  if (k) {
    if (k.tx !== undefined) { c.strokeStyle = '#8cd246'; c.lineWidth = 3; c.beginPath(); c.arc(k.tx * w, k.ty * h, (k.r || 0.05) * h, 0, 7); c.stroke(); }
    const x = k.x * w, y = k.y * h; c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(x, y, 12, 0, 7); c.moveTo(x - 20, y); c.lineTo(x - 6, y); c.moveTo(x + 6, y); c.lineTo(x + 20, y); c.moveTo(x, y - 20); c.lineTo(x, y - 6); c.moveTo(x, y + 6); c.lineTo(x, y + 20); c.stroke();
  }
}
export const hasDrawing = a => !!(a && (a.draw || a.bars || a.text || a.cursor || a.notes || a.targets));
