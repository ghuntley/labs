// Helpers for drawing set-piece overlays on the 2D canvas above the scene.
// Words stay out of the middle of the screen: put them in one of the docks.

// The part of the screen that must stay free of text, in pixels.
export function clearZone(w, h) {
  const tall = h > w;
  return tall ? { x0: w * 0.12, x1: w * 0.88, y0: h * 0.32, y1: h * 0.62 } : { x0: w * 0.25, x1: w * 0.75, y0: h * 0.28, y1: h * 0.7 };
}

export const INK = { text: '#fbf3e4', dim: '#cbbfae', gold: '#f2c14e', hot: '#ff6b5a', cool: '#6fd3c7', panel: 'rgba(18,12,10,0.72)', font: '"Barlow", "Helvetica Neue", Arial, sans-serif' };

// Builds the `ui` argument handed to minigame draw(ctx, w, h, s, ui).
export function overlay(ctx, w, h, g, o = {}) {
  const tall = h > w, zone = clearZone(w, h), px = Math.round(Math.max(13, Math.min(20, Math.min(w, h) / 34)));
  const touch = !!o.touch, pad = Math.round(px * 0.9);
  const used = { top: o.top ?? (tall ? 96 : 70), bottom: h - (o.bottom ?? (g?.ui.sub ? 120 : 24) + (touch && tall ? 170 : 0)), left: zone.y0, right: Math.max(zone.y0, o.right || 0) };
  const ui = {
    w, h, px, tall, touch, zone, ink: INK, g,
    label: a => g.input.label(a),
    // Reserve a box in a dock: 'top' | 'bottom' | 'left' | 'right'. Side docks fall back to top on tall screens.
    dock(side, bw, bh) {
      if (tall && (side === 'left' || side === 'right')) side = 'top';
      bw = Math.min(bw, w - pad * 2); let x = (w - bw) / 2, y;
      if (side === 'top') { y = used.top; used.top += bh + 6; }
      else if (side === 'bottom') { used.bottom -= bh; y = Math.min(h - bh - 8, Math.max(used.bottom, zone.y1 + 4)); used.bottom -= 6; }
      else { bw = Math.min(bw, zone.x0 - pad * 1.5); x = side === 'left' ? pad : w - pad - bw; y = used[side]; used[side] += bh + 6; }
      return { x, y, w: bw, h: bh, cx: x + bw / 2, cy: y + bh / 2 };
    },
    font(size = 1, weight = 600) { ctx.font = `${weight} ${Math.max(12, Math.round(px * size))}px ${INK.font}`; },
    panel(b, fill = INK.panel, r = 10) { ctx.fillStyle = fill; ctx.beginPath(); ctx.roundRect ? ctx.roundRect(b.x, b.y, b.w, b.h, r) : ctx.rect(b.x, b.y, b.w, b.h); ctx.fill(); },
    // One line of text centred in a fresh dock slot.
    text(side, str, p = {}) {
      ui.font(p.size || 1, p.weight || 600);
      const tw = ctx.measureText(str).width + px * 1.4, b = ui.dock(side, tw, px * (p.size || 1) * 1.9);
      if (p.panel !== false) ui.panel(b);
      ctx.fillStyle = p.color || INK.text; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(str, b.cx, b.cy + 1, b.w - 8);
      return b;
    },
    // A labelled bar in a dock. p: { color, lo, hi (target band), text }
    bar(side, label, v, p = {}) {
      const b = ui.dock(side, p.w || Math.min(320, w * 0.7), px * 2.6); ui.panel(b);
      ui.font(0.85); ctx.fillStyle = INK.dim; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, b.x + 10, b.y + px * 0.85);
      if (p.text) { ctx.textAlign = 'right'; ctx.fillStyle = INK.text; ctx.fillText(p.text, b.x + b.w - 10, b.y + px * 0.85); }
      const x = b.x + 10, y = b.y + px * 1.6, bw = b.w - 20, bh = px * 0.55;
      ctx.fillStyle = 'rgba(255,255,255,0.15)'; ctx.fillRect(x, y, bw, bh);
      if (p.lo !== undefined) { ctx.fillStyle = 'rgba(111,211,199,0.45)'; ctx.fillRect(x + bw * p.lo, y - 2, bw * (p.hi - p.lo), bh + 4); ctx.fillStyle = INK.text; ctx.fillRect(x + bw * v - 2, y - 4, 4, bh + 8); }
      else { ctx.fillStyle = p.color || INK.gold; ctx.fillRect(x, y, bw * Math.max(0, Math.min(1, v)), bh); }
      return b;
    },
    // World point to pixels, or null.
    project: p => (o.project ? o.project(p) : project(g, p, w, h)),
  };
  return ui;
}

// Projection without three.js, matching the view's camera.
export function project(g, p, w, h) {
  const c = g.cam, f = c.forward, asp = w / h;
  let r = [-f[2], 0, f[0]]; const rl = Math.hypot(r[0], r[2]) || 1; r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [p[0] - c.pos[0], p[1] - c.pos[1], p[2] - c.pos[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  if (z < 0.05) return null;
  const fov = asp < 1.2 ? Math.min(c.mode === 'chase' ? 80 : 75, c.fov * (1 + (1.2 - asp) * 0.75)) : c.fov, t = Math.tan(fov * Math.PI / 360);
  const x = (d[0] * r[0] + d[2] * r[2]) / (z * t * asp), y = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t);
  return [(x * 0.5 + 0.5) * w, (0.5 - y * 0.5) * h, z];
}
