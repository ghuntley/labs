// Screen-space HUD for the training set pieces. Every word sits in an edge dock from core/layout.js,
// clear of the middle of the picture, the shell's own HUD and the touch controls.
import { layout, project as projectCore, wrapText, viewFov, thumbH } from '../../core/layout.js';
import { TUNE, clamp } from './lib.js';

export const GREEN = '#7dffa8', AMBER = '#ffc46b', RED = '#ff6a5a';
const FONT = '"MX Cond", "Arial Narrow", system-ui, sans-serif';
export const MONO = '"MX Mono", ui-monospace, Menlo, Consolas, monospace';
const INK = 'rgba(0,10,6,.66)', EDGE = 'rgba(125,255,168,.55)';

// ---------------------------------------------------------------- controls, named as bound
const TOUCH = { attack: 'Act', jump: 'Jump', interact: 'Use', dodge: 'Dodge', counter: 'Parry', heavy: 'Heavy' };
// The control we advertise. Touch gets the shell's "Act" button.
export function keyName(g, a) {
  const touch = g.input.device === 'touch', k = a || (touch ? 'attack' : 'jump');
  if (touch && !g.input.namer) return TOUCH[k] || 'Act';
  return g.input.label?.(k) || 'Space';
}
export const moveName = g => { const l = g.input.device !== 'keys' && !g.input.namer ? 'left stick' : g.input.label?.('move') || 'WASD'; return g.input.device === 'keys' ? l : 'the ' + l; };
// How to steer, for prompts.
export const steerName = g => (g.input.device === 'keys' ? moveName(g) + ' or the mouse' : g.input.device === 'touch' ? 'the stick or a drag' : moveName(g));

// World point to CSS pixels: [x, y, depth]. Follows the camera's roll as the renderer does.
export function project(g, p, w, h) {
  const q = projectCore(g, p, w, h), r = g.cam.roll; if (!r) return q;
  const x = q[0] - w / 2, y = h / 2 - q[1], cs = Math.cos(r), sn = Math.sin(r);
  return [w / 2 + x * cs + y * sn, h / 2 - (y * cs - x * sn), q[2]];
}
// Pixels per metre at depth z.
export const scaleAt = (g, z, w, h) => h / 2 / (Math.max(z, 0.01) * Math.tan(viewFov(g.cam.fov, w / h) * Math.PI / 360));

// ---------------------------------------------------------------- free space at the edges
const rect = (x, y, w, h) => ({ x, y, w: Math.max(0, w), h: Math.max(0, h), cx: x + w / 2, cy: y + h / 2, r: x + Math.max(0, w), b: y + Math.max(0, h) });
const box = (x0, y0, x1, y1) => rect(x0, y0, x1 - x0, y1 - y0);
const hits = (a, b) => a.x < b.r && a.r > b.x && a.y < b.b && a.b > b.y;
const grow = (a, m) => box(a.x - m, a.y - m, a.r + m, a.b + m);

let corners = null;
// Rectangles held by the shell's corner stacks, read once per measurement it publishes.
function cornersOf(M) {
  if (corners?.M === M) return corners.out;
  const out = [], doc = globalThis.document;
  for (const id of ['tl', 'tr', 'bl', 'br', 'skip']) {
    const r = doc?.getElementById?.(id)?.getBoundingClientRect();
    if (r && r.width > 1 && r.height > 1) out.push(box(r.left, r.top, r.right, r.bottom));
  }
  corners = { M, out }; return out;
}
// Space the shell holds around the centre docks: its stacks above and below, the corners and the thumbs.
function shellSpace(L, g, w, h) {
  const u = g.ui || {}, out = [], m = L.pad, cine = !!g.cine, M = u.frame && u.frame.w === w && u.frame.h === h ? u.frame : null;
  if (M) out.push(...cornersOf(M));
  else if (!cine) {
    out.push(rect(m, m, Math.min(200, w * 0.27), u.objective ? 64 : 20), rect(w - m - 130, m - 6, 130, 80));
    if (!L.thumbs && g.combat?.hud && u.hud !== false) out.push(box(0, h - m - 70, m + 280, h));
    if (!L.thumbs && u.touch?.length && h > 520) out.push(box(w - m - 110, h - m - 30, w, h));
  }
  if (L.top.y > L.safe.t + m) out.push(box(L.top.x, 0, L.top.r, L.top.y - L.gap));
  const floor = L.tall && L.thumbs ? h - L.safe.b - thumbH(h) : h - L.safe.b - m;
  if (L.bottom.b < floor - 1) out.push(box(L.bottom.x, L.bottom.b + L.gap, L.bottom.r, h));
  if (L.thumbs) { const t = h - L.safe.b - thumbH(h), i = Math.min(250, w * 0.3); if (L.tall) out.push(box(0, t, w, h)); else out.push({ ...box(0, t, i, h), thumb: 1 }, { ...box(w - i, t, w, h), thumb: 1 }); }
  return out;
}

/**
 * Edge regions for one frame, built on core/layout.js.
 * `regions` maps top, bottom, left, right to rectangles outside the clear middle; `taken` lists what is occupied.
 */
function frame(w, h, g) {
  const L = layout(w, h, g), taken = shellSpace(L, g || {}, w, h);
  const m = L.pad, x0 = L.safe.l + m, x1 = w - L.safe.r - m, y0 = L.safe.t + m, y1 = h - L.safe.b - m, C = L.clear;
  const regions = { top: box(L.top.x, Math.min(L.top.y, C.y), L.top.r, C.y), bottom: box(L.bottom.x, C.b, L.bottom.r, Math.max(L.bottom.b, C.b)) };
  if (!L.tall) {
    // Side columns reach into whichever corners the shell and the thumbs leave free.
    regions.left = box(x0, y0, C.x - L.gap, y1); regions.right = box(C.r + L.gap, y0, x1, y1);
  }
  const px = Math.max(14, L.px);
  return { ...L, px, small: Math.max(13, Math.round(px * 0.82)), regions, taken };
}

// Largest free rectangles left inside R once the taken ones are cut away.
function free(R, taken, gap) {
  let list = [R];
  for (const t0 of taken) {
    const t = grow(t0, gap), next = [];
    for (const a of list) {
      if (!hits(a, t)) { next.push(a); continue; }
      for (const q of [box(a.x, a.y, a.r, t.y), box(a.x, t.b, a.r, a.b), box(a.x, a.y, t.x, a.b), box(t.r, a.y, a.r, a.b)]) if (q.w >= 40 && q.h >= 16) next.push(q);
    }
    list = next.filter((a, i) => !next.some((b, j) => j !== i && b.x <= a.x && b.y <= a.y && b.r >= a.r && b.b >= a.b && (j < i || b.w * b.h > a.w * a.h)));
    if (list.length > 12) list = list.sort((a, b) => b.w * b.h - a.w * a.h).slice(0, 12);
  }
  return list;
}

// Find room for one block. block.make(maxW, maxH, level, dock) -> {w, h, draw} or null.
function seat(F, taken, b, dock, level) {
  const R = F.regions[dock]; if (!R || R.w < 40 || R.h < 16) return null;
  const up = b.anchor ? b.anchor(dock) === 'bottom' : dock === 'bottom';
  let best = null, score = -1e9;
  for (const q of free(R, taken, F.gap)) {
    const p = b.make(q.w, q.h, level, dock); if (!p || p.w > q.w + 0.5 || p.h > q.h + 0.5) continue;
    const side = dock === 'left' || dock === 'right';
    const x = dock === 'left' ? q.x : dock === 'right' ? q.r - p.w : clamp(F.w / 2 - p.w / 2, q.x, q.r - p.w);
    let y = up ? q.b - p.h : q.y;
    if (side && b.anchor?.(dock) === 'middle') y = clamp(F.clear.cy - p.h / 2, q.y, q.b - p.h);
    // Prefer the outer edge and the dock's own axis.
    const s = -(up ? R.b - (y + p.h) : y - R.y) - (side ? Math.abs(dock === 'left' ? x - R.x : R.r - x - p.w) : Math.abs(x + p.w / 2 - F.w / 2) * 2);
    // Centre docks stack along the middle; nothing squeezes in beside another block.
    if (!side && Math.abs(x + p.w / 2 - F.w / 2) > 4) continue;
    if (s > score) { score = s; best = { ...p, r: rect(x, y, p.w, p.h), dock }; }
  }
  return best;
}

// Place blocks together. They keep to their home docks and grow more compact before moving elsewhere.
function arrange(F, blocks) {
  const homes = blocks.map(b => b.docks.filter(d => F.regions[d]));
  const run = (level, home, strict) => {
    const taken = [...F.taken], out = [];
    for (let i = 0; i < blocks.length; i++) {
      let p = null;
      for (const d of home ? homes[i].slice(0, 1) : homes[i]) if ((p = seat(F, taken, blocks[i], d, level))) break;
      if (!p && strict) return null;
      if (p) { p.level = level; taken.push(p.r); }
      out.push(p);
    }
    return out;
  };
  const res = run(0, true, true) || run(1, true, true) || run(0, false, true) || run(1, false, true) || run(2, false, true) || Object.assign(run(2, false, false), { short: true });
  for (const p of res) if (p) F.taken.push(p.r);
  return res;
}

// ---------------------------------------------------------------- text
const font = (c, size, weight = 600, fam = FONT) => { c.font = `${weight} ${Math.round(size)}px ${fam}`; };
// Wrapped lines no wider than `max`.
function lines(c, text, max, size, weight = 600, fam = FONT) {
  font(c, size, weight, fam);
  const l = wrapText(c, text, max);
  return { l, size: Math.round(size), weight, fam, max, w: Math.min(max, Math.max(0, ...l.map(s => c.measureText(s).width))), lh: Math.round(size * 1.22), get h() { return this.l.length * this.lh; } };
}
export function write(c, T, x, y, color, align = 'center') {
  font(c, T.size, T.weight, T.fam); c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle';
  T.l.forEach((s, i) => c.fillText(s, x, y + T.lh * (i + 0.5) + 1, T.max));
}
// One line that shrinks to fit `max`, never below 12 px.
export function fitLine(c, text, max, size, weight = 600, fam = FONT) {
  font(c, size, weight, fam); const w = c.measureText(text).width;
  const s = w > max ? Math.max(12, Math.floor(size * max / w)) : Math.round(size);
  font(c, s, weight, fam);
  return { l: [text], size: s, weight, fam, max, w: Math.min(max, c.measureText(text).width), lh: Math.round(s * 1.22), h: Math.round(s * 1.22) };
}
function panel(c, r, accent = 'left') {
  c.fillStyle = INK; c.fillRect(r.x, r.y, r.w, r.h); c.fillStyle = EDGE;
  if (accent === 'left') c.fillRect(r.x, r.y, 2, r.h); else if (accent === 'bottom') c.fillRect(r.x, r.b - 2, r.w, 2); else if (accent === 'top') c.fillRect(r.x, r.y, r.w, 2);
}
function pips(c, x, y, [k, n], d) {
  for (let i = 0; i < n; i++) {
    c.beginPath(); c.arc(x + d * (i + 0.5), y, d * 0.28, 0, 7);
    c.fillStyle = i < k ? GREEN : 'rgba(0,10,6,.6)'; c.fill(); c.strokeStyle = i < k ? GREEN : 'rgba(255,255,255,.65)'; c.lineWidth = 1.5; c.stroke();
  }
}

// ---------------------------------------------------------------- blocks
const textOf = (v, g) => (typeof v === 'function' ? v(g) : v) || '';
const flashing = s => s.flashT > 0 && !!s.flash;
// A callout with nowhere else to go takes over a panel for a moment.
function swapIn(c, F, s, r) {
  let K = lines(c, s.flash, r.w - 12, Math.round(F.px * 1.15), 700); if (K.h > r.h) K = fitLine(c, s.flash, r.w - 12, K.size, 700);
  c.globalAlpha = clamp(s.flashT * 3, 0.5, 1); write(c, K, r.cx, r.cy - K.h / 2, s.flashC || GREEN); c.globalAlpha = 1;
}
// Title, prompt and progress pips, measured for a given width.
function heading(c, F, s, g, max, level) {
  const title = textOf(s.title, g), sub = textOf(s.sub, g), P = s.pips, px = F.px;
  if (!title && !sub && !P) return null;
  const ts = level ? Math.max(14, Math.round(px * 1.0)) : Math.round(px * 1.2), ss = level === 2 ? 13 : Math.max(13, Math.round(px * (level ? 0.85 : 0.92)));
  const d = Math.round(Math.max(13, px * 0.95)), pw = P ? P[1] * d : 0;
  const beside = !!P && !!title && level > 0 && pw + 100 < max;
  const T = title ? (level === 2 ? fitLine(c, title, beside ? max - pw - 10 : max, ts) : lines(c, title, beside ? max - pw - 10 : max, ts)) : null;
  // In the tightest form the prompt gives way once it has been read.
  const S = sub && !(level === 2 && T && s.t > TUNE.promptSec && !s.miss) ? lines(c, sub, max, ss, 500) : null;
  const pipH = P && !beside ? d : 0;
  return {
    w: Math.max(T ? T.w + (beside ? pw + 10 : 0) : 0, S ? S.w : 0, pw), h: (T ? T.h : 0) + (S ? S.h : 0) + pipH,
    draw(cx, y) {
      if (T) { const tw = T.w + (beside ? pw + 10 : 0), x = cx - tw / 2; write(c, T, x + T.w / 2, y, '#f2fff6'); if (beside) pips(c, x + T.w + 10, y + T.h / 2, P, d); y += T.h; }
      if (S) { c.globalAlpha = s.miss ? 1 : clamp(TUNE.promptSec + 1 - s.t, 0.75, 1); write(c, S, cx, y, '#cfe8dc'); c.globalAlpha = 1; y += S.h; }
      if (pipH) pips(c, cx - pw / 2, y + d / 2, P, d);
    },
  };
}
function header(c, F, s, g) {
  if (!heading(c, F, s, g, 300, 0)) return null;
  return {
    head: true, docks: ['top', 'bottom', 'right', 'left'],
    make(mw, mh, level, dock) {
      const side = dock === 'left' || dock === 'right', px = F.px, padX = Math.round(px * 0.75), padY = Math.round(px * (level ? 0.25 : 0.4));
      const max = Math.min(mw, side ? mw : Math.max(360, px * 28)) - padX * 2; if (max < 90) return null;
      const H = heading(c, F, s, g, max, level), p = { w: H.w + padX * 2, h: H.h + padY * 2, draw(r) { panel(c, r, dock === 'bottom' ? 'top' : 'bottom'); if (p.swap) swapIn(c, F, s, r); else H.draw(r.cx, r.y + padY); } };
      return p;
    },
  };
}

function bar(c, b, x, y, w, h) {
  const v = clamp(b.v || 0, 0, 1);
  c.fillStyle = 'rgba(255,255,255,.16)'; c.fillRect(x, y, w, h);
  if (b.lo !== undefined) {
    const inb = v >= b.lo && v <= b.hi, lo = clamp(b.lo, 0, 1), hi = clamp(b.hi, 0, 1);
    c.fillStyle = inb ? 'rgba(125,255,168,.75)' : 'rgba(125,255,168,.35)'; c.fillRect(x + w * lo, y - 2, w * (hi - lo), h + 4);
    c.strokeStyle = GREEN; c.lineWidth = 1; c.strokeRect(x + w * lo, y - 2, w * (hi - lo), h + 4);
    if (b.core) { c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(x + w * b.core[0], y, w * (b.core[1] - b.core[0]), h); }
    c.fillStyle = inb ? '#fff' : AMBER; c.fillRect(x + w * v - 2, y - 4, 4, h + 8);
  } else { c.fillStyle = b.color || GREEN; c.fillRect(x, y, w * v, h); }
}

// Gauges, with a round dial beside or above them. Returns {w, h, draw(x, y)} without padding.
function gauges(c, F, s, g, want, mh, level, side) {
  const G = s.gauges || [], n = G.length, D = s.dial, px = F.px, gap = Math.round(px * 0.6);
  if (want < 100) return null;
  const ls = level === 2 ? 12 : F.small, bh = Math.max(5, Math.round(px * (s.centre ? 0.5 : 0.36) * (level ? 0.85 : 1)));
  const labels = G.map(b => (b.label || '').toUpperCase());
  font(c, ls); const lw = Math.min(Math.max(0, ...labels.map(t => c.measureText(t).width)), want * 0.5);
  let R = D ? px * (D.k || 2.6) * [1, 0.82, 0.66][level] : 0;
  const extra = D?.foot ? Math.round(px * 0.8) : 0, stack = !!D && side && level === 0 && n > 0;
  if (D) { R = Math.min(R, (stack ? Math.min(want, mh * 0.55) : Math.min(mh - extra, n ? want * 0.4 : want)) / 2); if (R < 15) return null; }
  const dw = R * 2, dh = D ? R * 2 + extra : 0, inner = want - (D && !stack && n ? dw + gap : 0);
  const inline = n > 0 && (level > 0 || (D && !stack)) && inner - lw > 80;
  const lh = Math.round(ls * 1.25), sp = level ? 3 : 6, row = inline ? Math.max(lh, bh + 8) + sp : lh + bh + Math.round(px * 0.5);
  const gh = n ? n * row - (inline ? sp : Math.round(px * 0.5) - 3) : 0;
  const w = n ? want : dw, h = stack ? dh + gap + gh : Math.max(dh, gh);
  return { w, h, draw(x, y) {
    let gx = x, gy = y + (h - gh) / 2;
    if (D) {
      c.save(); D.draw(c, stack || !n ? x + w / 2 : x + R, stack ? y + R : y + (h - extra) / 2, R, s, g, px); c.restore();
      if (stack) gy = y + dh + gap; else gx += dw + gap;
    }
    G.forEach((b, i) => {
      const yy = gy + i * row;
      if (inline) { const T = fitLine(c, labels[i], lw + 1, ls); write(c, T, gx, yy + (row - sp - T.h) / 2, '#d8ecdf', 'left'); bar(c, b, gx + lw + 10, yy + (row - sp - bh) / 2, inner - lw - 10, bh); }
      else { write(c, fitLine(c, labels[i], inner, ls), gx, yy, '#d8ecdf', 'left'); bar(c, b, gx, yy + lh + 1, inner, bh); }
    });
  } };
}
const padOf = (F, level) => Math.round(F.px * [0.65, 0.45, 0.35][level]);
const gaugeW = (F, s, mw, side) => (side ? Math.min(mw, F.px * 15) : Math.min(mw, s.centre ? F.px * 21 : F.px * (s.dial ? 22 : 18)));
const low = d => (d === 'top' ? 'top' : 'bottom');

function instruments(c, F, s, g) {
  if (!s.gauges?.length && !s.dial) return null;
  // Passive gauges keep to the lower left on desktop; gauges the player aims with sit low in the centre.
  const corner = !s.centre && !F.thumbs && !F.tall;
  return {
    docks: corner ? ['left', 'bottom', 'top', 'right'] : ['bottom', 'top', 'left', 'right'], anchor: low,
    make(mw, mh, level, dock) {
      const pad = padOf(F, level), side = dock === 'left' || dock === 'right';
      const I = gauges(c, F, s, g, gaugeW(F, s, mw, side) - pad * 2, mh - pad * 2, level, side); if (!I) return null;
      return { w: I.w + pad * 2, h: I.h + pad * 2, draw(r) { panel(c, r); I.draw(r.x + pad, r.y + pad); } };
    },
  };
}
// Everything in one panel, for screens with a single free edge.
function merged(c, F, s, g) {
  return {
    head: true, docks: ['top', 'bottom', 'left', 'right'], anchor: low,
    make(mw, mh, level, dock) {
      const pad = padOf(F, level), side = dock === 'left' || dock === 'right', w = Math.min(mw, Math.max(gaugeW(F, s, mw, side), 300)) - pad * 2;
      const H = heading(c, F, s, g, w, Math.max(1, level)); if (!H) return null;
      const I = gauges(c, F, s, g, w, mh - pad * 3 - H.h, Math.max(1, level), false); if (!I) return null;
      const p = { w: w + pad * 2, h: H.h + I.h + pad * 3, draw(r) { panel(c, r); if (p.swap) swapIn(c, F, s, rect(r.x, r.y + pad, r.w, H.h)); else H.draw(r.cx, r.y + pad); I.draw(r.x + (r.w - I.w) / 2, r.y + pad * 2 + H.h); } };
      return p;
    },
  };
}

function ring(c, cx, cy, R, r) {
  c.fillStyle = 'rgba(0,10,6,.55)'; c.beginPath(); c.arc(cx, cy, R + 5, 0, 7); c.fill();
  c.lineWidth = Math.max(3, R * 0.16); c.strokeStyle = 'rgba(255,255,255,.2)'; c.beginPath(); c.arc(cx, cy, R, 0, 7); c.stroke();
  c.strokeStyle = r.color || GREEN; c.beginPath(); c.arc(cx, cy, R, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * clamp(r.v, 0, 1)); c.stroke();
  if (r.pulse > 0.02) { c.globalAlpha = Math.min(1, r.pulse * 1.6); c.lineWidth = 2; c.beginPath(); c.arc(cx, cy, R * (1.4 - r.pulse * 0.7), 0, 7); c.stroke(); c.globalAlpha = 1; }
}
function ringBlock(c, F, s, g) {
  const r = s.ring; if (!r?.low) return null;
  const key = g ? keyName(g) : '';
  return {
    docks: ['bottom', 'top', 'right', 'left'], anchor: low,
    make(mw, mh, level) {
      const R = Math.min(F.px * [1.8, 1.4, 1.1][level], mh / 2 - 6); if (R < 12) return null;
      const T = fitLine(c, key, 200, Math.max(13, Math.round(F.px * 0.85)), 700);
      if (T.w <= R * 1.6) return { w: R * 2 + 12, h: R * 2 + 12, draw(q) { ring(c, q.cx, q.cy, R, r); write(c, T, q.cx, q.cy - T.h / 2, '#fff'); } };
      // Too small to hold the name: set it beside the ring.
      const K = fitLine(c, key, Math.max(30, mw - R * 2 - 30), Math.max(13, F.small), 700);
      return { w: R * 2 + K.w + 30, h: R * 2 + 12, draw(q) { panel(c, q, 'none'); ring(c, q.x + R + 8, q.cy, R, r); write(c, K, q.x + R * 2 + 18, q.cy - K.h / 2, '#fff', 'left'); } };
    },
  };
}

function callout(c, F, s, near) {
  return {
    docks: [...new Set([near, 'top', 'bottom'].filter(Boolean))], anchor: d => (d === 'bottom' ? 'bottom' : 'top'),
    make(mw, mh, level) {
      const size = Math.round(F.px * (level ? 1.05 : 1.25)), T = lines(c, s.flash, Math.min(mw, 420) - size * 1.4, size, 700);
      return { w: T.w + size * 1.4, h: T.h + size * 0.4, draw(r) { c.globalAlpha = Math.min(1, s.flashT * 2); c.fillStyle = INK; c.fillRect(r.x, r.y, r.w, r.h); write(c, T, r.cx, r.y + size * 0.2, s.flashC || GREEN); c.globalAlpha = 1; } };
    },
  };
}

// ---------------------------------------------------------------- the shared HUD
// Where everything goes this frame. A display under the HUD (`screen.block`) is arranged with it.
export function plan(c, w, h, s, g) {
  const F = frame(w, h, g), scr = g?.ui?.screen, base = [...F.taken];
  const under = scr?.block ? [scr.block(c, F, scr, g)] : [];
  const I = s && instruments(c, F, s, g), blocks = s ? [I, ringBlock(c, F, s, g), header(c, F, s, g)].filter(Boolean) : [];
  const all = [...blocks, ...under];
  let placed = arrange(F, all), list = all;
  if (placed.short && I && blocks.length > 1) {
    const keep = F.taken, alt = [merged(c, F, s, g), ...under]; F.taken = [...base];
    const got = arrange(F, alt); if (got[0]) { list = alt; placed = got; } else F.taken = keep;
  }
  const hi = list.findIndex(b => b.head), hd = hi >= 0 ? placed[hi] : null;
  let call = null;
  if (s && flashing(s)) {
    const b = callout(c, F, s, hd?.dock);
    for (const d of b.docks) if ((call = seat(F, F.taken, b, d, hd?.level ? 1 : 0))) break;
    if (call) F.taken.push(call.r); else if (hd) hd.swap = true;
  }
  const mine = placed.slice(0, list.length - under.length), below = under.length ? placed[placed.length - 1] : null;
  F.stage = stageRect(F);
  return { F, mine, below, call };
}
export function hud(c, w, h, s, g) {
  c.save(); c.shadowBlur = 0; c.globalAlpha = 1; c.textAlign = 'center'; c.textBaseline = 'middle';
  const { F, mine, call } = plan(c, w, h, s, g);
  if (s.paint) { c.save(); c.textAlign = 'center'; c.textBaseline = 'middle'; s.paint(c, w, h, s, g, F.px, F); c.restore(); }
  for (const p of mine) if (p) p.draw(p.r);
  if (call) call.draw(call.r);
  if (s.ring && !s.ring.low) ring(c, w / 2, h / 2, F.px * 1.2, s.ring);
  else if (s.reticle) { c.strokeStyle = 'rgba(255,255,255,.8)'; c.shadowColor = '#000'; c.shadowBlur = 4; c.lineWidth = 2; c.beginPath(); c.arc(w / 2, h / 2, 7, 0, 7); c.stroke(); }
  c.restore();
}
// The largest open rectangle around the middle of the screen, for wordless boards.
function stageRect(F) {
  const m = F.pad, all = box(F.safe.l + m, F.safe.t + m, F.w - F.safe.r - m, F.h - F.safe.b - m);
  // On a phone held sideways the board may reach over the upper edge of the thumb corners.
  const taken = F.short && F.thumbs ? F.taken.map(t => (t.thumb ? box(t.x, t.y + 50, t.r, t.b) : t)) : F.taken;
  let best = F.clear, score = 0;
  for (const q of free(all, taken, F.gap)) { const cx = F.w / 2, cy = F.clear.cy; if (cx < q.x || cx > q.r || cy < q.y || cy > q.b) continue; const sc = Math.min(q.w, 700) * Math.min(q.h, 460); if (sc > score) { score = sc; best = q; } }
  return best;
}
