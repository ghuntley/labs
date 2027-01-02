// Text during play stays at the screen edges. The middle belongs to the picture.
//   const L = layout(w, h, g);
//   dock(c, L, 'bottom', 'Hold on!');
//   const r = L.slot('top', 40, 300);  label(c, 'Score', r.cx, r.cy);
// Wordless icons, rings and bars may go anywhere.

const EDGES = { wide: [0.27, 0.3, 0.24], short: [0.32, 0.34, 0.26], tall: [0.33, 0.34, 0.1], thumbs: [0.27, 0.46, 0.1] };
export const FONT = '"Trebuchet MS", "Segoe UI", system-ui, sans-serif';
export const shapeOf = (w, h) => (h > w * 1.05 ? 'tall' : h < 500 ? 'short' : 'wide');
export const thumbsHeight = h => (h < 500 ? 190 : 240);
const box = (x, y, w, h) => ({ x, y, w: Math.max(0, w), h: Math.max(0, h), cx: x + w / 2, cy: y + h / 2, r: x + w, b: y + h });

export function clearZone(w, h, thumbs = false) {
  const s = shapeOf(w, h), [t, b, side] = EDGES[thumbs && s === 'tall' ? 'thumbs' : s];
  return box(w * side, h * t, w * (1 - 2 * side), h * (1 - t - b));
}
export const inClear = (w, h, x, y, bw, bh, thumbs, slack = 3) => { const z = clearZone(w, h, thumbs); return x + bw > z.x + slack && x < z.r - slack && y + bh > z.y + slack && y < z.b - slack; };
// Portrait screens get a taller field of view.
export const viewFov = (fov, aspect) => (aspect < 1.2 ? Math.min(100, fov * (1 + (1.2 - aspect) * 0.75)) : fov);

export function project(g, p, w, h) {
  const C = g.cam, n = v => { const l = Math.hypot(...v) || 1; return v.map(x => x / l); }, cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = n([0, 1, 2].map(i => C.look[i] - C.pos[i])), r = n(cr(f, [0, 1, 0])), u = cr(r, f), d = [0, 1, 2].map(i => p[i] - C.pos[i]), z = dt(d, f);
  const k = h / 2 / (Math.max(z, 0.01) * Math.tan((viewFov(C.fov, w / h) * Math.PI) / 360));
  return [w / 2 + dt(d, r) * k, h / 2 - dt(d, u) * k, z];
}

export function layout(w, h, g) {
  const shape = shapeOf(w, h), tall = shape === 'tall', short = shape === 'short', u = g?.ui || {};
  const live = u.frame && u.frame.w === w && u.frame.h === h ? u.frame : null;
  const touch = live ? live.touch : g?.input?.device === 'touch', thumbs = touch && !g?.cine;
  const safe = live?.safe || { t: 0, r: 0, b: 0, l: 0 };
  const px = Math.round(Math.max(14, Math.min(22, Math.min(h, w * 1.2) / 36)) * (live?.scale || 1)), pad = tall || short ? 12 : 22, gap = Math.round(px / 2), line = px * 1.6;
  const used = live || { top: (u.timer || u.meter || u.counter ? 46 : 0) + (u.boss ? 40 : 0) + (u.banner ? 64 : 0) + (u.toast ? line : 0) + (tall ? 64 : 0), bottom: (u.sub ? line * (tall ? 4 : 3) : 0) + (u.prompt ? 48 : 0) + (u.timing ? 76 : 0) + (u.hint ? line * 2 : 0) };
  const clear = clearZone(w, h, thumbs), y0 = safe.t + pad + used.top, y1 = h - safe.b - pad - used.bottom;
  let top, bottom, left = null, right = null;
  if (tall) {
    const x = safe.l + pad, bw = w - safe.l - safe.r - 2 * pad, floor = thumbs ? Math.min(y1, h - safe.b - (live?.pad || ((u.buttons?.length ?? 9) <= 1 && u.game?.noStick ? 125 : thumbsHeight(h))) - used.bottom) : y1;
    top = box(x, y0, bw, clear.y - y0); bottom = box(x, clear.b, bw, floor - clear.b);
  } else {
    const inset = thumbs ? Math.min(250, w * 0.3) : Math.max(pad, w * 0.2), bw = Math.min(w - 2 * inset, 760), tw = Math.min(w * 0.5, 640), sh = thumbs ? Math.min(clear.h, h - thumbsHeight(h) - clear.y) : clear.h;
    top = box((w - tw) / 2, y0, tw, clear.y - y0); bottom = box((w - bw) / 2, clear.b, bw, y1 - clear.b);
    left = box(safe.l + pad, clear.y, clear.x - safe.l - pad - gap, sh); right = box(clear.r + gap, clear.y, w - safe.r - pad - clear.r - gap, sh);
  }
  const L = { w, h, shape, tall, short, touch, thumbs, px, pad, gap, safe, clear, top, bottom, left, right };
  let ty = top.y, by = bottom.b, ly = left?.y || 0, ry = right?.y || 0, under = false;
  // Lowest edge a bottom panel may use when the subtitles step up above it.
  const base = bottom.b + used.bottom;
  L.slot = (side = 'bottom', size = px * 2, width) => {
    if ((side === 'left' || side === 'right') && (!left || left.h < size)) side = 'top';
    if (side === 'bottom' && by - size < bottom.y - 1 && ty + size <= top.b + 1) side = 'top';
    else if (side === 'top' && ty + size > top.b + 1 && by - size >= bottom.y - 1) side = 'bottom';
    const D = L[side], cw = Math.min(width || D.w, D.w), x = side === 'left' ? D.x : side === 'right' ? D.r - cw : D.cx - cw / 2;
    let y;
    if (side === 'bottom') {
      // No room above the subtitles: the panel takes the edge and the subtitles rise over it.
      if (live && !under && used.bottom > 0 && by === bottom.b && by - size < bottom.y - 1 && !u.choices) { under = true; by = base; }
      if (under) { y = by - size; by = y - gap; live.lift = Math.max(live.lift || 0, Math.ceil(base - by)); }
      else { y = Math.max(D.y, by - size); by = y - gap; }
    } else if (side === 'top') { y = Math.min(ty, Math.max(safe.t + pad, D.b - size)); ty = y + size + gap; }
    else if (side === 'left') { y = ly; ly += size + gap; } else { y = ry; ry += size + gap; }
    return box(x, y, cw, size);
  };
  return L;
}

const font = o => `${o.weight || 700} ${Math.round(o.size || 18)}px ${o.font || FONT}`;
export function measure(c, text, o = {}) {
  const size = o.size || 18, max = (o.max || 600) - (o.plate === false ? 0 : size * 1.4), lines = []; c.font = font(o);
  for (const para of String(text).split('\n')) { let l = ''; for (const wd of para.split(/\s+/)) { const n = l ? l + ' ' + wd : wd; if (l && c.measureText(n).width > max) { lines.push(l); l = wd; } else l = n; } lines.push(l); }
  const pl = o.plate !== false;
  return { lines, w: Math.max(...lines.map(l => c.measureText(l).width)) + (pl ? size * 1.4 : 0), h: lines.length * size * 1.3 + (pl ? size * 0.6 : 0) };
}
export function label(c, text, x, y, o = {}) {
  if (!text) return null;
  const size = o.size || 18, m = measure(c, text, o), pl = o.plate !== false, x0 = x - m.w / 2, y0 = y - m.h / 2;
  c.save(); c.font = font(o); c.textBaseline = 'middle'; c.textAlign = 'center';
  if (pl) { c.fillStyle = o.plate || 'rgba(38,24,10,0.72)'; c.beginPath(); c.roundRect ? c.roundRect(x0, y0, m.w, m.h, size * 0.5) : c.rect(x0, y0, m.w, m.h); c.fill(); }
  else { c.shadowColor = 'rgba(0,0,0,0.9)'; c.shadowBlur = size * 0.35; }
  c.fillStyle = o.color || '#fff6dc';
  m.lines.forEach((l, i) => c.fillText(l, x, y0 + (pl ? size * 0.3 : 0) + size * 1.3 * (i + 0.5)));
  c.restore(); return box(x0, y0, m.w, m.h);
}
export function dock(c, L, side, text, o = {}) {
  if (!text) return null;
  const D = L[side]?.h > 0 ? L[side] : L.top, opt = { size: L.px, max: Math.min(D.w, 640), ...o }, m = measure(c, text, opt), r = L.slot(side, m.h, m.w);
  return label(c, text, r.cx, r.cy, opt);
}
