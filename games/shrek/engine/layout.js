// Where overlay text may go. The middle of the screen stays clear of words.
// Use dock(ctx, w, h, g) in any 2D painter.

export const FONT = '"Shrek Sans", "Trebuchet MS", "Gill Sans", "Segoe UI", system-ui, sans-serif';
export const TITLE_FONT = '"Shrek Serif", Georgia, "Palatino Linotype", "Book Antiqua", serif';

// The clear middle, in pixels.
export function clearZone(w, h, touch = false) {
  const tall = h > w;
  const [x0, x1, y0, y1] = tall ? [0.1, 0.9, 0.32, touch ? 0.56 : 0.68] : [0.24, 0.76, 0.27, 0.7];
  return { x: x0 * w, y: y0 * h, w: (x1 - x0) * w, h: (y1 - y0) * h, r: x1 * w, b: y1 * h };
}
// Wider vertical view on tall screens so subjects stay in frame.
export const viewFov = (fov, aspect) => (aspect >= 1.3 ? fov : Math.min(100, fov * (1 + (1.3 - aspect) * 0.75)));
export function project(g, p, w, h) {
  const c = g.cam, f = c.forward; let r = [-f[2], 0, f[0]]; const rl = Math.hypot(r[0], r[2]) || 1; r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [p[0] - c.pos[0], p[1] - c.pos[1], p[2] - c.pos[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  const t = Math.tan(viewFov(c.fov, w / h) * Math.PI / 360), x = (d[0] * r[0] + d[2] * r[2]) / (z * t * w / h), y = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t);
  return [(x * 0.5 + 0.5) * w, (0.5 - y * 0.5) * h, z];
}
export function wrap(ctx, text, max) {
  const out = [];
  for (const para of String(text).split('\n')) { let line = ''; for (const word of para.split(/\s+/)) { const t = line ? line + ' ' + word : word; if (line && ctx.measureText(t).width > max) { out.push(line); line = word; } else line = t; } out.push(line); }
  return out;
}

const stacked = new WeakMap();
// dock() hands out slots at the edges, avoiding the shell's own HUD.
export function dock(ctx, w, h, g) {
  const touch = g?.input?.device === 'touch', tall = h > w, clear = clearZone(w, h, touch);
  const px = Math.round(Math.max(13, Math.min(24, Math.min(w, h) * 0.03))), pad = Math.round(px * 0.8);
  const ui = g?.ui || {};
  let top = pad + (ui.goal || ui.timer || ui.count || ui.meter || ui.boss ? px * 4.2 : px * 2.6);
  let bottom = h - pad - (touch && tall ? Math.min(230, h * 0.28) : 0) - (ui.sub ? px * 5 : 0) - (ui.use || ui.prompt || ui.hint ? px * 3.2 : 0);
  // The shell reports where its own panels end, so painted ones stack clear of them.
  const M = g?.hudBox; if (M && M.w === w && M.h === h) { top = Math.max(pad, M.top + pad * 0.5); bottom = Math.min(h - pad, M.bottom - pad * 0.5); }
  const maxW = Math.min(w - pad * 2 - (touch && !tall ? 360 : 0), 620);
  // When last frame's stack of bars would reach into the middle, pair them side by side.
  const owner = ui.game || ui.card, was = owner ? stacked.get(owner) || 0 : 0;
  const squat = !tall && was > 1 && bottom - was * (Math.max(14, Math.round(px * 0.9) + 2) + pad * 0.5) < clear.b;
  let half = null, count = 0;
  const D = {
    w, h, px, pad, touch, tall, clear,
    // Reserve a box at 'top' or 'bottom'.
    slot(edge, bw, bh) {
      half = null; bw = Math.min(bw, Math.max(200, maxW)); const x = (w - bw) / 2; let y;
      if (edge === 'top') { y = top; top += bh + pad * 0.5; } else { bottom -= bh; y = bottom; bottom -= pad * 0.5; }
      return { x, y, w: bw, h: bh, cx: x + bw / 2, cy: y + bh / 2 };
    },
    text(edge, str, o = {}) {
      if (!str) return null;
      const size = Math.max(12, o.size || px); ctx.font = `${o.weight || 700} ${size}px ${o.font || FONT}`;
      const lines = wrap(ctx, str, Math.max(180, maxW) - pad * 2), lh = size * 1.3, tw = Math.max(...lines.map(l => ctx.measureText(l).width));
      const b = D.slot(edge, tw + pad * 2, lines.length * lh + pad);
      if (o.plate !== false) { ctx.fillStyle = o.bg || 'rgba(38,26,14,0.72)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(b.x, b.y, b.w, b.h, size * 0.5) : ctx.rect(b.x, b.y, b.w, b.h); ctx.fill(); }
      ctx.fillStyle = o.color || '#fbf1d8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      lines.forEach((l, i) => ctx.fillText(l, b.cx, b.y + pad / 2 + lh * (i + 0.5)));
      return b;
    },
    bar(edge, label, v, o = {}) {
      const size = Math.max(12, Math.round(px * 0.9)), bh = Math.max(14, size + 2);
      let lw = 0; if (label) { ctx.font = `700 ${size}px ${FONT}`; lw = Math.min(Math.max(200, maxW) * 0.45, ctx.measureText(label).width + pad * 1.4); }
      let S; if (owner && edge === 'bottom') stacked.set(owner, ++count);
      if (squat && edge === 'bottom') {
        const full = Math.min(Math.max(200, maxW), 560), bw = full / 2 - 5;
        if (half && half.edge === edge) { S = { ...half, x: half.x + bw + 10, cx: half.cx + bw + 10 }; half = null; }
        else { const R = D.slot(edge, full, bh); S = { ...R, w: bw, cx: R.x + bw / 2 }; half = { ...S, edge }; }
        lw = Math.min(lw, bw * 0.5);
      } else S = D.slot(edge, Math.min(440, w * 0.86), bh);
      ctx.fillStyle = 'rgba(38,26,14,0.8)'; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(S.x - 3, S.y - 3, S.w + 6, S.h + 6, 6) : ctx.rect(S.x - 3, S.y - 3, S.w + 6, S.h + 6); ctx.fill();
      if (label) { ctx.fillStyle = '#fbf1d8'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(label, S.x + lw / 2, S.cy + 1, lw - pad * 0.6); }
      const b = { ...S, x: S.x + lw, w: S.w - lw, cx: S.x + lw + (S.w - lw) / 2 };
      if (o.lo !== undefined) { ctx.fillStyle = 'rgba(150,200,70,0.55)'; ctx.fillRect(b.x + b.w * o.lo, b.y, b.w * (o.hi - o.lo), b.h); ctx.fillStyle = '#fff6dc'; ctx.fillRect(b.x + b.w * v - 4, b.y - 5, 8, b.h + 10); }
      else { ctx.fillStyle = o.color || '#a8c93a'; ctx.fillRect(b.x, b.y, b.w * Math.max(0, Math.min(1, v)), b.h); }
      return b;
    },
  };
  return D;
}
