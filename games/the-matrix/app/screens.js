// Built-in 2D overlays for g.screen({kind, ...}) and default drawing for g.activity state.
// Text keeps to the edges; see core/layout.js.
import { layout, dockText, measure, say } from '../core/layout.js';

const MONO = '"MX Mono", ui-monospace, Menlo, Consolas, monospace';
const mono = (c, px) => { c.font = `${Math.round(px)}px ${MONO}`; };
export const SCREENS = {
  // {lines:[str], cps, bg, color, title}
  terminal(c, w, h, s, g) {
    const t = g.realTime - s.t0, L = layout(w, h, g), px = Math.max(14, L.px * 1.1);
    if (s.bg !== null) { c.fillStyle = s.bg || '#000'; c.fillRect(0, 0, w, h); }
    mono(c, px); c.fillStyle = s.color || '#5f8'; c.shadowColor = '#3f6'; c.shadowBlur = 8; c.textBaseline = 'top'; c.textAlign = 'left';
    let n = s.cps === 0 ? 1e9 : Math.floor(t * (s.cps || 28));
    const x = L.safe.l + L.pad * 2, rows = Math.max(1, Math.floor((L.clear.y - L.top.y) / (px * 1.5)));
    let y = L.top.y + L.gap;
    for (const l of (s.lines || []).slice(-rows)) { const part = l.slice(0, Math.max(0, n)); c.fillText(part + (n >= 0 && n <= l.length && (t * 2 | 0) % 2 ? '█' : ''), x, y, w - 2 * x); n -= l.length + 6; y += px * 1.5; }
  },
  // {text, sub}
  card(c, w, h, s, g) {
    const t = g.realTime - s.t0, L = layout(w, h, g); c.globalAlpha = Math.min(1, t * 2);
    if (s.bg) { c.fillStyle = s.bg; c.fillRect(0, 0, w, h); }
    const o = { plate: s.bg ? false : undefined, color: s.color || '#dfd' };
    if (s.sub) dockText(c, L, 'bottom', s.sub, { ...o, size: L.px, weight: 500 });
    dockText(c, L, 'bottom', s.text, { ...o, size: Math.round(L.px * 1.7) });
  },
  // Security monitor frame {label}
  cctv(c, w, h, s, g) {
    c.fillStyle = 'rgba(40,80,50,0.18)'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
    const L = layout(w, h, g); mono(c, L.px); c.fillStyle = '#cfc'; c.textBaseline = 'alphabetic';
    const y = L.bottom.b - L.gap; c.textAlign = 'left'; c.fillText(s.label || 'CAM 01', L.bottom.x, y); c.textAlign = 'right'; c.fillText(((g.realTime * 1.5) | 0) % 2 ? '● REC' : '  REC', L.bottom.r, y);
  },
  // {color, alpha}
  tint(c, w, h, s) { c.globalAlpha = s.alpha ?? 0.3; c.fillStyle = s.color || '#000'; c.fillRect(0, 0, w, h); },
};
// state: {text, bars:[{label, v, lo, hi, color}], cursor:{x, y, tx, ty, r}} in 0..1 screen space
export function drawActivity(c, w, h, s, g) {
  const L = layout(w, h, g), px = L.px;
  if (s.text) dockText(c, L, 'top', s.text, { color: '#fff' });
  for (const b of [...(s.bars || [])].reverse()) {
    const lab = b.label ? measure(c, b.label, { size: px * 0.9, max: 420, plate: false }) : { h: 0 };
    const r = L.claim('bottom', lab.h + 18, 420), y = r.b - 14;
    if (b.label) say(c, b.label, r.cx, r.y + lab.h / 2, { size: px * 0.9, max: 420, plate: false, color: '#fff' });
    c.fillStyle = '#000b'; c.fillRect(r.x - 3, y - 3, r.w + 6, 16);
    if (b.lo !== undefined) { c.fillStyle = '#2f86'; c.fillRect(r.x + r.w * b.lo, y, r.w * (b.hi - b.lo), 10); c.fillStyle = '#fff'; c.fillRect(r.x + r.w * b.v - 3, y - 4, 6, 18); }
    else { c.fillStyle = b.color || '#5f8'; c.fillRect(r.x, y, r.w * Math.max(0, Math.min(1, b.v)), 10); }
  }
  const k = s.cursor; if (k) {
    if (k.tx !== undefined) { c.strokeStyle = '#5f8'; c.lineWidth = 3; c.beginPath(); c.arc(k.tx * w, k.ty * h, (k.r || 0.05) * h, 0, 7); c.stroke(); }
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(k.x * w, k.y * h, 10, 0, 7); c.moveTo(k.x * w - 16, k.y * h); c.lineTo(k.x * w + 16, k.y * h); c.moveTo(k.x * w, k.y * h - 16); c.lineTo(k.x * w, k.y * h + 16); c.stroke();
  }
}
