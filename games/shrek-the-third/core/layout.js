// Where words may go during play. The middle of the screen stays clear.
//   const L = layout(w, h, g);  dockText(c, L, 'top', 'Keep steady!');
//   const r = L.claim('bottom', 40);  // {x, y, w, h, cx, cy}
export const EDGE = { wide: { top: 0.27, bottom: 0.3, side: 0.22 }, short: { top: 0.32, bottom: 0.34, side: 0.24 }, tall: { top: 0.33, bottom: 0.34, side: 0.08 }, thumbs: { top: 0.28, bottom: 0.46, side: 0.08 } };
export const shapeOf = (w, h) => (h > w * 1.05 ? 'tall' : h < 500 ? 'short' : 'wide');
const rect = (x, y, w, h) => ({ x, y, w: Math.max(0, w), h: Math.max(0, h), cx: x + w / 2, cy: y + h / 2, r: x + w, b: y + h });
export function clearZone(w, h, thumbs = false) { const s = shapeOf(w, h), e = EDGE[thumbs && s === 'tall' ? 'thumbs' : s]; return rect(w * e.side, h * e.top, w * (1 - 2 * e.side), h * (1 - e.top - e.bottom)); }
export const inClear = (w, h, x, y, bw = 0, bh = 0, thumbs = false) => { const z = clearZone(w, h, thumbs); return x + bw > z.x + 2 && x < z.r - 2 && y + bh > z.y + 2 && y < z.b - 2; };
// Portrait screens get a taller view so the sides survive.
export const viewFov = (fov, aspect) => (aspect < 1.2 ? Math.min(100, fov * (1 + (1.2 - aspect) * 0.7)) : fov);
export const thumbH = h => (h < 500 ? 190 : 240);

// World point -> [x, y, depth] in CSS pixels.
export function project(g, p, w, h) {
  const C = g.cam, n = v => { const l = Math.hypot(...v) || 1; return v.map(c => c / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = n([C.look[0] - C.pos[0], C.look[1] - C.pos[1], C.look[2] - C.pos[2]]), r = n(cr(f, [0, 1, 0])), u = cr(r, f), d = [p[0] - C.pos[0], p[1] - C.pos[1], p[2] - C.pos[2]];
  const z = dt(d, f), k = h / 2 / (Math.max(z, 0.01) * Math.tan(viewFov(C.fov, w / h) * Math.PI / 360));
  return [w / 2 + dt(d, r) * k, h / 2 - dt(d, u) * k, z];
}

export function layout(w, h, g) {
  const shape = shapeOf(w, h), tall = shape === 'tall', short = shape === 'short', u = g?.ui || {}, M = u.frame && u.frame.w === w && u.frame.h === h ? u.frame : null;
  const touch = M ? M.touch : g?.input?.device === 'touch', thumbs = touch && !g?.cine;
  const px = Math.round(Math.max(14, Math.min(22, Math.min(h, w * 1.2) / 36))), pad = shape === 'wide' && w > 760 ? 20 : 12, gap = Math.round(px * 0.45), line = px * 1.5;
  const used = M || { top: (g?.cine ? 0 : (u.timer ? 44 : 0) + (u.boss ? 40 : 0) + (u.banner ? 64 : 0) + (u.toast ? line : 0)) + (tall ? 80 : 0), bottom: (u.sub ? line * 3 : 0) + (u.prompt ? 46 : 0) + (u.qte ? 76 : 0) + (u.hint ? line * 2 : 0) };
  const clear = clearZone(w, h, thumbs);
  const y0 = pad + used.top, y1 = Math.min(h - pad, thumbs && tall ? h - thumbH(h) : h) - used.bottom;
  let top, bottom, left = null, right = null;
  if (tall) { top = rect(pad, y0, w - 2 * pad, clear.y - y0); bottom = rect(pad, clear.b, w - 2 * pad, y1 - clear.b); }
  else {
    const inset = thumbs ? Math.min(240, w * 0.3) : Math.max(pad, w * 0.2), bw = Math.min(w - 2 * inset, 720), tw = Math.min(w * 0.5, 600);
    top = rect((w - tw) / 2, y0, tw, clear.y - y0); bottom = rect((w - bw) / 2, clear.b, bw, y1 - clear.b);
    const sh = thumbs ? Math.min(clear.h, h - thumbH(h) - clear.y) : clear.h;
    left = rect(pad, Math.max(clear.y, y0), clear.x - pad - gap, sh); right = rect(clear.r + gap, Math.max(clear.y, y0), w - pad - clear.r - gap, sh);
  }
  const L = { w, h, shape, tall, short, touch, thumbs, px, pad, gap, clear, top, bottom, left, right };
  let ty = top.y, by = bottom.b, ly = left?.y || 0, ry = right?.y || 0;
  L.claim = (dock = 'bottom', size = px * 2, width) => {
    if ((dock === 'left' || dock === 'right') && (!left || left.h < size)) dock = 'top';
    if (dock === 'bottom' && by - size < bottom.y - 1 && ty + size <= top.b + 1) dock = 'top';
    else if (dock === 'top' && ty + size > top.b + 1 && by - size >= bottom.y - 1) dock = 'bottom';
    const D = L[dock], cw = Math.min(width || D.w, D.w), x = dock === 'left' ? D.x : dock === 'right' ? D.r - cw : D.cx - cw / 2;
    let y;
    if (dock === 'bottom') { y = Math.max(D.y, by - size); by = y - gap; } else if (dock === 'top') { y = Math.min(ty, Math.max(pad, D.b - size)); ty = y + size + gap; } else if (dock === 'left') { y = ly; ly += size + gap; } else { y = ry; ry += size + gap; }
    return Object.assign(rect(x, y, cw, size), { dock });
  };
  return L;
}

export const FONT = '"Storybook", "Trebuchet MS", system-ui, sans-serif';
const fontOf = o => `${o.weight || 700} ${Math.round(o.size || 18)}px ${o.font || FONT}`;
export function wrapText(c, text, max) {
  const out = [];
  for (const para of String(text).split('\n')) { let l = ''; for (const wd of para.split(/\s+/)) { const n = l ? l + ' ' + wd : wd; if (l && c.measureText(n).width > max) { out.push(l); l = wd; } else l = n; } out.push(l); }
  return out;
}
export function measure(c, text, o = {}) { const s = o.size || 18, pl = o.plate !== false; c.font = fontOf(o); const lines = wrapText(c, text, (o.max || 600) - (pl ? s * 1.4 : 0)); return { lines, w: Math.max(...lines.map(l => c.measureText(l).width)) + (pl ? s * 1.4 : 0), h: lines.length * s * 1.3 + (pl ? s * 0.6 : 0) }; }
export function plate(c, x, y, w, h, r = 10, fill = 'rgba(38,24,12,0.72)') { c.fillStyle = fill; c.beginPath(); if (c.roundRect) c.roundRect(x, y, w, h, Math.min(r, h / 2)); else c.rect(x, y, w, h); c.fill(); }
export function say(c, text, x, y, o = {}) {
  if (!text) return null;
  const s = o.size || 18, m = measure(c, text, o), pl = o.plate !== false, x0 = x - m.w / 2, y0 = y - m.h / 2;
  c.save(); c.font = fontOf(o); c.textBaseline = 'middle'; c.textAlign = 'center';
  if (pl) plate(c, x0, y0, m.w, m.h, s * 0.6, o.plate); else { c.shadowColor = 'rgba(0,0,0,0.9)'; c.shadowBlur = s * 0.35; }
  c.fillStyle = o.color || '#fff4dc';
  m.lines.forEach((l, i) => c.fillText(l, x, y0 + (pl ? s * 0.3 : 0) + s * 1.3 * (i + 0.5)));
  c.restore(); return rect(x0, y0, m.w, m.h);
}
export function dockText(c, L, dock, text, o = {}) {
  if (!text) return null;
  const D = L[dock] && L[dock].h > 0 ? L[dock] : L.top, opt = { size: L.px, max: Math.min(D.w, 640), ...o }, m = measure(c, text, opt), r = L.claim(dock, m.h, m.w);
  return say(c, text, r.cx, r.cy, opt);
}
