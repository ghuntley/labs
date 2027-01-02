// Where text may go during play. The middle of the screen stays clear; HUD, prompts,
// subtitles and dialogue keep to the edges. Pure, so painters and tests share it.
//
//   const L = layout(w, h, g);
//   const r = L.claim('bottom', 60);      // {x, y, w, h, cx, cy} free of the shell's HUD
//   say(c, 'Hold on', r.cx, r.cy, { max: r.w, size: L.px });
//
// Icons, reticles, rings and bars without words may sit anywhere. Single glyphs are ignored.
// Only an opaque full-frame display that replaces the 3D view (a computer screen filling the
// frame, a title card on black) may set `diegetic: true` on its screen or activity state, and
// even then instructions to the player belong at an edge.

// Fractions of the screen given to each edge.
export const EDGE = {
  wide: { top: 0.28, bottom: 0.3, side: 0.24 },
  short: { top: 0.32, bottom: 0.34, side: 0.26 },   // phones held sideways
  tall: { top: 0.34, bottom: 0.34, side: 0.1 },     // portrait
  thumbs: { top: 0.27, bottom: 0.47, side: 0.1 },   // portrait with touch controls along the bottom
};
export const shapeOf = (w, h) => (h > w * 1.05 ? 'tall' : h < 500 ? 'short' : 'wide');
const rect = (x, y, w, h) => ({ x, y, w: Math.max(0, w), h: Math.max(0, h), cx: x + w / 2, cy: y + h / 2, r: x + w, b: y + h });

// The rectangle no text may enter.
export function clearZone(w, h, thumbs = false) {
  const s = shapeOf(w, h), e = EDGE[thumbs && s === 'tall' ? 'thumbs' : s];
  return rect(w * e.side, h * e.top, w * (1 - 2 * e.side), h * (1 - e.top - e.bottom));
}
export const inClear = (w, h, x, y, bw = 0, bh = 0, thumbs = false, slack = 2) => { const z = clearZone(w, h, thumbs); return x + bw > z.x + slack && x < z.r - slack && y + bh > z.y + slack && y < z.b - slack; };

// Vertical field of view actually drawn. Portrait screens get a taller view so the sides survive.
export const viewFov = (fov, aspect) => (aspect < 1.2 ? Math.min(100, fov * (1 + (1.2 - aspect) * 0.75)) : fov);

// World point to CSS pixels through the simulation camera: [x, y, depth]. depth <= 0 is behind.
export function project(g, p, w, h) {
  const C = g.cam, n = v => { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };
  const cr = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dt = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const f = n([C.look[0] - C.pos[0], C.look[1] - C.pos[1], C.look[2] - C.pos[2]]), r = n(cr(f, [0, 1, 0])), u = cr(r, f);
  const d = [p[0] - C.pos[0], p[1] - C.pos[1], p[2] - C.pos[2]], z = dt(d, f), t = Math.tan(viewFov(C.fov, w / h) * Math.PI / 360), k = h / 2 / (Math.max(z, 0.01) * t);
  return [w / 2 + dt(d, r) * k, h / 2 - dt(d, u) * k, z];
}

// Height of the corner controls on touch screens.
export const thumbH = h => (h < 500 ? 200 : 250);

// Rough space the shell's HUD takes when nothing has measured it (headless checks).
function guess(w, h, g, shape, px) {
  const u = g?.ui || {}, cine = !!g?.cine, line = px * 1.5;
  const top = cine ? 0 : (u.timer ? 44 : 0) + (u.boss ? 40 : 0) + (u.banner ? 70 : 0) + (u.toast ? line : 0) + (shape === 'tall' ? 70 : 0);
  const bottom = (u.sub ? line * (shape === 'tall' ? 4 : 3) : 0) + (u.prompt && !cine ? 48 : 0) + (u.qte ? 76 : 0) + (u.hint ? line * 2 : 0);
  return { top, bottom };
}

/**
 * Layout for one frame. All values are CSS pixels.
 *  clear            rectangle kept free of text
 *  top, bottom      docks for painter content, clear of the shell HUD and touch controls
 *  left, right      side columns beside the clear zone (null in portrait)
 *  px, pad, gap     base text size, outer margin, spacing
 *  touch, tall, short, shape, safe {t, r, b, l}
 *  claim(dock, size, width?)  take the next slot in a dock; top fills downward, bottom upward
 */
export function layout(w, h, g) {
  const shape = shapeOf(w, h), tall = shape === 'tall', short = shape === 'short', M = g?.ui?.frame;
  const live = M && M.w === w && M.h === h ? M : null;
  const touch = live ? live.touch : g?.input?.device === 'touch';
  const safe = live?.safe || { t: 0, r: 0, b: 0, l: 0 };
  const px = Math.round(Math.max(14, Math.min(22, Math.min(h, w * 1.2) / 36)) * (live?.scale || 1));
  const pad = tall || short || w < 760 ? 12 : 22, gap = Math.round(px * 0.5);
  const thumbs = touch && !g?.cine, clear = clearZone(w, h, thumbs), used = live || guess(w, h, g, shape, px);
  let top, bottom, left = null, right = null;
  const y0 = safe.t + pad + (used.top || 0), y1 = h - safe.b - pad - (used.bottom || 0);
  if (tall) {
    const x = safe.l + pad, bw = w - safe.l - safe.r - 2 * pad;
    // Thumbs own the lower corners, so everything docks above them or at the top.
    const floor = thumbs ? Math.min(y1, h - safe.b - thumbH(h) - (used.bottom || 0)) : y1;
    top = rect(x, y0, bw, clear.y - y0); bottom = rect(x, clear.b, bw, floor - clear.b);
  } else {
    const inset = thumbs ? Math.min(250, w * 0.3) : Math.max(pad, w * 0.2);
    const bw = Math.min(w - 2 * inset, 760), x = (w - bw) / 2;
    const tw = Math.min(w * 0.5, 640);
    top = rect((w - tw) / 2, y0, tw, clear.y - y0); bottom = rect(x, clear.b, bw, y1 - clear.b);
    const sh = thumbs ? Math.min(clear.h, h - safe.b - thumbH(h) - clear.y) : clear.h;
    left = rect(safe.l + pad, clear.y, clear.x - safe.l - pad - gap, sh);
    right = rect(clear.r + gap, clear.y, w - safe.r - pad - clear.r - gap, sh);
  }
  const L = { w, h, shape, tall, short, touch, thumbs, px, pad, gap, safe, clear, top, bottom, left, right, side: right || top };
  let ty = top.y, by = bottom.b, ly = left?.y || 0, ry = right?.y || 0;
  L.claim = (dock = 'bottom', size = px * 2, width) => {
    if ((dock === 'left' || dock === 'right') && (!left || left.h < size)) dock = 'top';
    // A full dock spills into the opposite one.
    if (dock === 'bottom' && by - size < bottom.y - 1 && ty + size <= top.b + 1) dock = 'top';
    else if (dock === 'top' && ty + size > top.b + 1 && by - size >= bottom.y - 1) dock = 'bottom';
    const D = L[dock], cw = Math.min(width || D.w, D.w), cx = dock === 'left' ? D.x : dock === 'right' ? D.r - cw : D.cx - cw / 2;
    let y;
    if (dock === 'bottom') { y = Math.max(D.y, by - size); by = y - gap; }
    else if (dock === 'top') { y = Math.min(ty, Math.max(safe.t + pad, D.b - size)); ty = y + size + gap; }
    else if (dock === 'left') { y = ly; ly += size + gap; } else { y = ry; ry += size + gap; }
    const r = rect(cx, y, cw, size); r.dock = dock; return r;
  };
  return L;
}

// ---------------------------------------------------------------- canvas text helpers
const FONT = '"MX Cond", "Arial Narrow", system-ui, sans-serif';
export function wrapText(c, text, max) {
  const out = [];
  for (const para of String(text).split('\n')) {
    let l = '';
    for (const wd of para.split(/\s+/)) { const n = l ? l + ' ' + wd : wd; if (l && c.measureText(n).width > max) { out.push(l); l = wd; } else l = n; }
    out.push(l);
  }
  return out;
}
const fontOf = o => `${o.weight || 600} ${Math.round(o.size || 18)}px ${o.font || FONT}`;
// Height `say` will need for this text.
export function measure(c, text, o = {}) {
  const size = o.size || 18; c.font = fontOf(o);
  const lines = wrapText(c, text, (o.max || 600) - (o.plate === false ? 0 : size * 1.4));
  return { lines, w: Math.max(...lines.map(l => c.measureText(l).width)) + (o.plate === false ? 0 : size * 1.4), h: lines.length * size * 1.3 + (o.plate === false ? 0 : size * 0.6) };
}
// Wrapped text centred on (x, y), on a dark plate unless plate:false. Returns its box.
export function say(c, text, x, y, o = {}) {
  if (!text) return null;
  const size = o.size || 18, m = measure(c, text, o), al = o.align || 'center';
  const x0 = al === 'left' ? x : al === 'right' ? x - m.w : x - m.w / 2, y0 = y - m.h / 2, inset = o.plate === false ? 0 : size * 0.7;
  c.save(); c.font = fontOf(o); c.textBaseline = 'middle'; c.textAlign = al;
  if (o.plate !== false) { c.shadowBlur = 0; c.fillStyle = o.plate || 'rgba(0,8,4,0.66)'; c.fillRect(x0, y0, m.w, m.h); }
  else { c.shadowColor = 'rgba(0,0,0,0.9)'; c.shadowBlur = size * 0.35; }
  c.fillStyle = o.color || '#eafff2';
  const tx = al === 'left' ? x0 + inset : al === 'right' ? x0 + m.w - inset : x0 + m.w / 2;
  m.lines.forEach((l, i) => c.fillText(l, tx, y0 + (o.plate === false ? 0 : size * 0.3) + size * 1.3 * (i + 0.5)));
  c.restore();
  return rect(x0, y0, m.w, m.h);
}
// Claim a slot in a dock and write into it.
export function dockText(c, L, dock, text, o = {}) {
  if (!text) return null;
  const D = L[dock] && L[dock].h > 0 ? L[dock] : L.top, opt = { size: L.px, max: Math.min(D.w, 640), ...o };
  const m = measure(c, text, opt), r = L.claim(dock, m.h, m.w);
  return say(c, text, r.cx, r.cy, opt);
}
// Draw purely decorative glyphs (falling code) that carry no words.
export function glyphs(c, draw) { const was = c.mxGlyphs; c.mxGlyphs = true; try { draw(c); } finally { c.mxGlyphs = was; } }
