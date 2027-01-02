// Built-in 2D overlays for g.screen({kind, ...}) and default drawing for g.activity state.
const mono = (c, px) => { c.font = `${px}px ui-monospace, Menlo, Consolas, monospace`; };
export const SCREENS = {
  // {lines:[str], cps, bg, color, title}
  terminal(c, w, h, s, g) {
    const t = g.realTime - s.t0, px = Math.max(16, Math.round(h / 26));
    if (s.bg !== null) { c.fillStyle = s.bg || '#000'; c.fillRect(0, 0, w, h); }
    mono(c, px); c.fillStyle = s.color || '#5f8'; c.shadowColor = '#3f6'; c.shadowBlur = 8; c.textBaseline = 'top';
    let n = s.cps === 0 ? 1e9 : Math.floor(t * (s.cps || 28)), y = h * (s.y ?? 0.3); const x = w * (s.x ?? 0.12);
    for (const l of s.lines || []) { const part = l.slice(0, Math.max(0, n)); c.fillText(part + (n >= 0 && n <= l.length && (t * 2 | 0) % 2 ? '█' : ''), x, y); n -= l.length + 6; y += px * 1.5; }
  },
  // {text, sub}
  card(c, w, h, s, g) {
    const t = g.realTime - s.t0; c.globalAlpha = Math.min(1, t * 2);
    if (s.bg) { c.fillStyle = s.bg; c.fillRect(0, 0, w, h); }
    c.fillStyle = s.color || '#dfd'; c.textAlign = 'center'; c.font = `600 ${Math.round(h / 14)}px system-ui`; c.fillText(s.text || '', w / 2, h / 2);
    if (s.sub) { c.font = `${Math.round(h / 32)}px system-ui`; c.fillText(s.sub, w / 2, h / 2 + h / 14); }
  },
  // Security monitor frame {label}
  cctv(c, w, h, s, g) {
    c.fillStyle = 'rgba(40,80,50,0.18)'; c.fillRect(0, 0, w, h); c.fillStyle = 'rgba(0,0,0,0.18)'; for (let y = 0; y < h; y += 4) c.fillRect(0, y, w, 1);
    mono(c, Math.round(h / 30)); c.fillStyle = '#cfc'; c.fillText(s.label || 'CAM 01', w * 0.05, h * 0.1); c.fillText(((g.realTime * 1.5) | 0) % 2 ? '● REC' : '  REC', w * 0.82, h * 0.1);
  },
  // {color, alpha}
  tint(c, w, h, s) { c.globalAlpha = s.alpha ?? 0.3; c.fillStyle = s.color || '#000'; c.fillRect(0, 0, w, h); },
};
// state: {text, bars:[{label, v, lo, hi, color}], cursor:{x, y, tx, ty, r}} in 0..1 screen space
export function drawActivity(c, w, h, s) {
  const px = Math.max(14, Math.round(h / 36)); c.textAlign = 'center'; c.font = `600 ${px}px system-ui`;
  if (s.text) { c.fillStyle = '#000a'; const tw = c.measureText(s.text).width + 30; c.fillRect(w / 2 - tw / 2, h * 0.16 - px * 1.2, tw, px * 1.8); c.fillStyle = '#fff'; c.fillText(s.text, w / 2, h * 0.16); }
  (s.bars || []).forEach((b, i) => {
    const bw = Math.min(420, w * 0.6), x = w / 2 - bw / 2, y = h * 0.74 + i * px * 2.4;
    c.fillStyle = '#000b'; c.fillRect(x - 4, y - 4, bw + 8, px + 8);
    if (b.lo !== undefined) { c.fillStyle = '#2f86'; c.fillRect(x + bw * b.lo, y, bw * (b.hi - b.lo), px); c.fillStyle = '#fff'; c.fillRect(x + bw * b.v - 3, y - 4, 6, px + 8); }
    else { c.fillStyle = b.color || '#5f8'; c.fillRect(x, y, bw * Math.max(0, Math.min(1, b.v)), px); }
    c.fillStyle = '#fff'; c.fillText(b.label || '', w / 2, y - 10);
  });
  const k = s.cursor; if (k) {
    if (k.tx !== undefined) { c.strokeStyle = '#5f8'; c.lineWidth = 3; c.beginPath(); c.arc(k.tx * w, k.ty * h, (k.r || 0.05) * h, 0, 7); c.stroke(); }
    c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.arc(k.x * w, k.y * h, 10, 0, 7); c.moveTo(k.x * w - 16, k.y * h); c.lineTo(k.x * w + 16, k.y * h); c.moveTo(k.x * w, k.y * h - 16); c.lineTo(k.x * w, k.y * h + 16); c.stroke();
  }
}
