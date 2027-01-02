// 2D overlay painters for the rescue mechanics. Called only by the browser shell.
// Styled after the shell: condensed caps, thin segmented gauges, keycaps.
// Words live in the edge docks of core/layout.js; only wordless marks sit over the scene.
import { layout, project as coreProject, viewFov, wrapText } from '../../core/layout.js';
import { listen } from './touch.js';

const GREEN = '#5dffa0', DIM = 'rgba(93,255,160,0.35)', RED = '#ff6a60', AMBER = '#ffc65c', INK = 'rgba(2,12,7,0.66)', TEXT = '#e6f5ec', MUTED = '#b4cfc0';
const MONO = '"MX Mono", ui-monospace, Menlo, Consolas, monospace', COND = '"MX Cond", "Arial Narrow", system-ui, sans-serif', BODY = '"MX Body", system-ui, sans-serif';
const TAU = Math.PI * 2, sat = v => Math.max(0, Math.min(1, v || 0)), clamp = (v, a, b) => Math.max(a, Math.min(b, v));

const FALLBACK = { attack: 'LMB', jump: 'Space', interact: 'E', dodge: 'C', special: 'R', focus: 'Q', move: 'WASD' };
const TOUCH = { attack: 'Act', jump: 'Jump', interact: 'Use', dodge: 'Dodge', special: 'Power', focus: 'Focus', move: 'left stick' };
// Name of the control bound to an action on the device in use.
export function key(g, a) {
  const I = g?.input;
  const l = I?.namer || I?.device !== 'touch' ? I?.label?.(a) : g.ui?.labels?.[a] || TOUCH[a];
  if (!l || l === 'Mouse0' || l === a) return FALLBACK[a] || a;
  return l === 'left stick' ? (I.device === 'touch' ? 'Stick' : 'L stick') : l;
}
const isTouch = g => g?.input?.device === 'touch';
const U = (w, h) => Math.max(13, Math.min(20, Math.round(Math.min(w, h * 1.7) / 64)));
const size = px => Math.max(12, Math.round(px));
const font = (px, o = {}) => `${o.w || (o.mono ? 700 : o.body ? 500 : 600)} ${size(px)}px ${o.mono ? MONO : o.body ? BODY : COND}`;
const track = (px, o) => (o.track ?? (o.mono || o.body ? 0 : 0.1)) * size(px);
function setFont(c, px, o = {}) { c.font = font(px, o); if ('letterSpacing' in c) c.letterSpacing = track(px, o).toFixed(1) + 'px'; }
function width(c, s, px, o = {}) { setFont(c, px, o); return c.measureText(s).width + 1; }

function text(c, s, x, y, px, o = {}) {
  if (!s) return;
  setFont(c, px, o); c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
  c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = o.flat ? 0 : Math.max(3, px * 0.3);
  c.fillStyle = o.color || TEXT;
  if (o.max) c.fillText(s, x, y, Math.max(10, o.max)); else c.fillText(s, x, y);
  c.shadowBlur = 0;
  if ('letterSpacing' in c) c.letterSpacing = '0px';
}
function wrap(c, s, px, max, o = {}) { setFont(c, px, o); return wrapText(c, s, max); }

// ------------------------------------------------------------ docking
// One frame of layout. Tracks the room left in each dock so panels can pick a size that fits.
// `talk` keeps the room subtitles took, so a gauge does not jump back and forth as lines come and go.
function frame(c, w, h, g, talk) {
  let L = layout(w, h, g); const u = U(w, h), M = g.ui?.frame;
  if (talk) {
    const as = ui => layout(w, h, { ui: { ...g.ui, ...ui }, cine: g.cine, input: g.input });
    if (M && M.w === w && M.h === h) {
      const k = w + 'x' + h, held = Math.max(talk.held?.k === k ? talk.held.b : talk.reserve || 0, M.bottom || 0);
      talk.held = { k, b: held }; if (held > (M.bottom || 0)) L = as({ frame: { ...M, bottom: held } });
    } else if (!g.ui?.sub) L = as({ sub: true });
  }
  const F = { c, w, h, g, L, u, fs: clamp(Math.round(L.px * 0.8), 12, 17), room: {} };
  for (const d of ['top', 'bottom', 'left', 'right']) F.room[d] = L[d] ? L[d].h : 0;
  return F;
}
// Claim a slot in the first dock with room for `h` pixels. Returns the rect, or null when nothing fits and `soft`.
function slot(F, docks, h, w, soft) {
  const list = (Array.isArray(docks) ? docks : [docks, docks === 'top' ? 'bottom' : 'top']).filter(d => F.L[d]);
  let d = list.find(d => F.room[d] >= h - 0.5);
  if (!d) { if (soft) return null; d = list.filter(d => d === 'top' || d === 'bottom').sort((a, b) => F.room[b] - F.room[a])[0] || 'top'; }
  const r = F.L.claim(d, h, w); F.room[r.dock] -= h + F.L.gap;
  return r;
}
// Room available in the roomier of the preferred dock and its fallback.
function avail(F, d = 'bottom', want = 0) { const a = F.room[d] || 0, b = F.room[d === 'top' ? 'bottom' : 'top']; return a >= want ? a : Math.max(a, b); }

// Instruction line in which {action} becomes a keycap. Returns rows of parts.
function hintRows(c, g, s, px, max) {
  const cap = Math.max(12, px - 1), rows = [[]]; let x = 0;
  const space = Math.max(px * 0.28, width(c, 'a a', px, { body: true }) - width(c, 'aa', px, { body: true }));
  const push = p => { if (x + p.w > max && rows[rows.length - 1].length) { rows.push([]); x = 0; } p.x = x; rows[rows.length - 1].push(p); x += p.w + space; };
  for (const part of s.split(/(\{\w+\})/)) {
    if (!part.trim()) continue;
    if (/^\{\w+\}$/.test(part)) { const t = key(g, part.slice(1, -1)); push({ k: true, t, w: width(c, t, cap, { mono: true }) + 10 }); }
    else for (const wd of part.trim().split(/\s+/)) push({ t: wd, w: width(c, wd, px, { body: true }) });
  }
  return { rows: rows.map(r => ({ parts: r, w: r.length ? r[r.length - 1].x + r[r.length - 1].w : 0 })), lh: Math.round(px * 1.55), px, cap };
}
function cap(c, t, x, y, px, o = {}) {
  const w = o.w || width(c, t, px, { mono: true }) + 10, hh = Math.round(size(px) * 1.4);
  c.fillStyle = 'rgba(0,20,10,0.8)'; c.fillRect(x, y - hh / 2, w, hh); c.strokeStyle = o.color || GREEN; c.lineWidth = 1; c.strokeRect(x + 0.5, y - hh / 2 + 0.5, w - 1, hh - 1);
  text(c, t, x + w / 2, y + 0.5, px, { mono: true, color: o.color || GREEN, flat: true });
  return w;
}
function drawHint(c, H, cx, y) {
  H.rows.forEach((r, i) => {
    const x0 = cx - r.w / 2, yy = y + H.lh * (i + 0.5);
    for (const p of r.parts) p.k ? cap(c, p.t, x0 + p.x, yy, H.cap, { w: p.w }) : text(c, p.t, x0 + p.x, yy, H.px, { body: true, align: 'left', color: '#dcefe3' });
  });
}
function veil(c, x, y, w, h, a = 0.55) {
  const gr = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.2, `rgba(0,6,3,${a})`); gr.addColorStop(0.8, `rgba(0,6,3,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr; c.fillRect(x - w / 2, y, w, h);
}
function plate(c, r, col = GREEN, a) {
  c.fillStyle = a ? `rgba(2,12,7,${a})` : INK; c.fillRect(r.x, r.y, r.w, r.h);
  c.fillStyle = col; c.fillRect(r.x, r.y, 2, r.h);
}

// Objective and controls at the top. The controls fade once the player has had time to read them.
// `sub` may be [keys, touch].
function title(F, s, sub, t = 0, keep = 7) {
  const { c, g, L } = F;
  if (Array.isArray(sub)) sub = isTouch(g) ? sub[1] : sub[0];
  // Reading time starts once any banner has cleared.
  const st = g.ui?.activity;
  if (st && g.ui.banner) st.held0 = t;
  if (st?.held0) t -= st.held0;
  const a = sub ? sat(keep + 1 - t) : 0;
  if (!s && a < 0.05) return null;
  const max = Math.min(L.top.w, 560) - 20, tp = clamp(Math.round(L.px * 1.05), 15, 22), hp = clamp(Math.round(L.px * 0.85), 13, 17);
  const tl = s ? wrap(c, s.toUpperCase(), tp, max, { track: 0.14 }) : [], th = tl.length * tp * 1.3;
  const H = a > 0.01 ? hintRows(c, g, sub, hp, max) : null, hh = H ? H.rows.length * H.lh : 0;
  let showT = tl.length > 0, showH = !!H;
  const room = Math.max(F.room.top, F.room.bottom);
  if (th + hh + 8 > room) { if (showH && showT) { if (hh + 8 <= room || t < 4) showT = false; else showH = false; } }
  const total = (showT ? th : 0) + (showH ? hh : 0) + 8;
  if (total > room + 1 && (g.ui?.banner || g.ui?.toast || room < 20)) return null;   // the shell has the floor for a moment
  const tw = Math.max(showT ? Math.max(...tl.map(l => width(c, l, tp, { track: 0.14 }))) : 0, showH ? Math.max(...H.rows.map(r => r.w)) : 0);
  const r = slot(F, 'top', total, tw + 20);
  veil(c, r.cx, r.y, Math.min(F.w, r.w + 120), r.h, 0.55);
  let y = r.y + 4;
  if (showT) { tl.forEach((l, i) => text(c, l, r.cx, y + tp * 1.3 * (i + 0.5), tp, { track: 0.14, max: r.w })); y += th; }
  if (showH) { c.globalAlpha = a; drawHint(c, H, r.cx, y); c.globalAlpha = 1; }
  return r;
}

// Thin segmented gauge.
function bar(c, x, y, w, v, o = {}) {
  const col = o.color || GREEN, n = o.seg || 16, gap = 2, sw = (w - gap * (n - 1)) / n, hh = o.h || 5, f = sat(v) * n;
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x - 2, y - 2, w + 4, hh + 4);
  for (let i = 0; i < n; i++) {
    const sx = x + i * (sw + gap); c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(sx, y, sw, hh);
    const k = sat(f - i); if (k > 0) { c.fillStyle = col; c.fillRect(sx, y, sw * k, hh); }
  }
}
// Label, optional value and a gauge beneath, inside a box. Returns the height used.
const meterH = F => F.fs + 16;
function meter(F, x, y, w, v, label, o = {}) {
  const { c, fs } = F, col = o.color || GREEN, rw = o.right ? width(c, o.right, fs) + 8 : 0;
  text(c, label, x, y + fs * 0.6, fs, { align: 'left', color: o.lc || col, max: w - rw });
  if (o.right) text(c, o.right, x + w, y + fs * 0.6, fs, { align: 'right', color: o.rc || o.lc || col });
  bar(c, x, y + fs + 7, w, v, o);
}
const gaugeW = F => Math.min(F.u * 15, F.L.bottom.w - 24);
// A single gauge docked at the bottom, or wherever `o.dock` prefers.
function gauge(F, v, label, o = {}) {
  const bw = o.w || gaugeW(F), docks = [].concat(o.dock || ['bottom', 'top']);
  const first = F.room[docks[0]] || 0;
  if (Math.max(...docks.map(d => F.room[d] || 0)) < meterH(F) + 8 || (docks[0] === 'bottom' && first < meterH(F) + 8 && first >= F.fs + 12)) {
    // One line when subtitles crowd the dock.
    const r = slot(F, docks, F.fs + 12, bw + 60), { c, fs } = F, col = o.color || GREEN;
    plate(c, r, col);
    const lw = width(c, label, fs) + 8, rw = o.right ? width(c, o.right, fs) + 8 : 0;
    text(c, label, r.x + 10, r.cy, fs, { align: 'left', color: o.lc || col });
    if (o.right) text(c, o.right, r.r - 10, r.cy, fs, { align: 'right', color: o.rc || o.lc || col });
    bar(c, r.x + 10 + lw, r.cy - 2.5, Math.max(20, r.w - 20 - lw - rw), v, { ...o, seg: 10 });
    return r;
  }
  const r = slot(F, docks, meterH(F) + 8, bw + 20);
  plate(F.c, r, o.color || GREEN);
  meter(F, r.x + 10, r.y + 5, r.w - 20, v, label, o);
  return r;
}
function arc(c, x, y, r, a0, a1, color, lw = 2) { c.lineWidth = lw; c.strokeStyle = color; c.beginPath(); c.arc(x, y, Math.max(0.1, r), a0, a1); c.stroke(); }
function ring(c, x, y, r, v, color = GREEN, lw = 3) {
  arc(c, x, y, r, 0, TAU, 'rgba(0,0,0,0.4)', lw + 2); arc(c, x, y, r, 0, TAU, 'rgba(255,255,255,0.15)', lw);
  if (v > 0.005) arc(c, x, y, r, -Math.PI / 2, -Math.PI / 2 + TAU * sat(v), color, lw);
}
function disc(c, x, y, r, a = 0.55) { c.fillStyle = `rgba(2,12,7,${a})`; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill(); }
function diamond(c, x, y, r, color, fill) {
  c.beginPath(); c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath();
  if (fill) { c.fillStyle = fill; c.fill(); } c.strokeStyle = color; c.lineWidth = 1.5; c.stroke();
}
function chevron(c, x, y, ang, s, color, n = 2) {
  c.save(); c.translate(x, y); c.rotate(ang); c.lineCap = 'round'; c.lineJoin = 'round';
  for (const [col, lw] of [['rgba(0,0,0,0.5)', s * 0.5], [color, s * 0.28]]) {
    c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
    for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * s * 0.8; c.moveTo(o - s * 0.35, -s * 0.7); c.lineTo(o + s * 0.35, 0); c.lineTo(o - s * 0.35, s * 0.7); }
    c.stroke();
  }
  c.restore();
}
function edgeGlow(c, w, h, color, a) {
  if (!(a > 0.01)) return;
  const gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.4, w / 2, h / 2, Math.max(w, h) * 0.7);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, color); c.globalAlpha = Math.min(1, a); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
}
// A short shout in an edge dock, optionally flanked by a direction.
function callout(F, s, o = {}) {
  const { c } = F, px = o.px || clamp(Math.round(F.L.px * 1.05), 15, 22), col = o.color || AMBER, side = o.dir ? px * 2.6 : 0;
  const tw = Math.min(width(c, s, px, { track: 0.16 }), F.L.top.w - side * 2 - 16);
  const r = slot(F, o.dock || 'top', px * 1.7, tw + side * 2 + 16, o.soft);
  if (!r) return null;
  veil(c, r.cx, r.y, Math.min(F.w, r.w + 100), r.h, 0.55);
  text(c, s, r.cx, r.cy, px, { color: col, track: 0.16, max: tw + 4 });
  if (o.dir) chevron(c, r.cx + o.dir * (tw / 2 + side * 0.55), r.cy, o.dir > 0 ? 0 : Math.PI, px * 0.55, col, o.n || 2);
  return r;
}

// ------------------------------------------------------------ projection
const sub3 = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
function basis(C, w, h) {
  const f = norm(sub3(C.look, C.pos));
  let r = norm(cross(f, [0, 1, 0])); let up = cross(r, f);
  if (C.roll) { const cs = Math.cos(C.roll), sn = Math.sin(C.roll); const r2 = r.map((v, i) => v * cs + up[i] * sn), u2 = up.map((v, i) => v * cs - r[i] * sn); r = r2; up = u2; }
  return { f, r, up, t: Math.tan(viewFov(C.fov, w / h) * Math.PI / 360) };
}
// Pixels per metre at one metre from the lens.
export const focal = (g, w, h) => h / 2 / Math.tan(viewFov(g.cam.fov, w / h) * Math.PI / 360);
// World ray through a cursor given in -1..1 (x right, y up).
export function unproject(g, ax, ay, w, h) {
  const { f, r, up, t } = basis(g.cam, w, h), x = ax * t * w / h, y = ay * t;
  return norm([0, 1, 2].map(i => f[i] + r[i] * x + up[i] * y));
}
// World point to overlay pixels, or null behind the lens.
export function project(g, p, w, h) {
  const C = g.cam;
  if (!C.roll) { const q = coreProject(g, p, w, h); return q[2] < 0.05 ? null : q; }
  const { f, r, up, t } = basis(C, w, h);
  const d = sub3(p, C.pos), z = dot(d, f); if (z < 0.05) return null;
  return [w / 2 + (dot(d, r) / (z * t)) * h / 2, h / 2 - (dot(d, up) / (z * t)) * h / 2, z];
}
// Arrow at the edge of the clear zone toward something out of view.
function offscreen(F, p, color) {
  const { c, g, w, h, L, u } = F, { f, r, up } = basis(g.cam, w, h), d = sub3(p, g.cam.pos);
  let x = dot(d, r); const y = -dot(d, up); const z = dot(d, f);
  if (z < 0 && Math.abs(x) < 1e-3) x = 1;
  const a = Math.atan2(y * (z < 0 ? 0.2 : 1), x), Z = L.clear, rx = Math.min(w / 2 - 24, Z.w / 2 + (L.tall ? 0 : Z.w * 0.2)), ry = Z.h / 2;
  chevron(c, w / 2 + Math.cos(a) * rx, clamp(h / 2 + Math.sin(a) * ry, Z.y + 10, Z.b - 10), a, u * 0.7, color, 2);
}
const inView = (p, w, h, m = 0) => p && p[0] > -m && p[0] < w + m && p[1] > -m && p[1] < h + m;

// Tell the simulation about the viewport and whether the mouse pointer is free to aim directly.
function report(g, s, w, h) {
  const dom = typeof document !== 'undefined';
  s.view = { w, h, free: g.input.device === 'keys' && !g.auto && dom && !document.pointerLockElement };
}

// ------------------------------------------------------------ Morpheus resisting
export function drawResist(c, w, h, s, g) {
  listen(g, s, STEER);
  s.reserve = Math.round(clamp(Math.min(h, w * 1.2) / 36, 14, 22) * (h > w ? 4.6 : 4.2));
  const F = frame(c, w, h, g, s), { fs } = F, col = s.inside ? GREEN : RED;
  edgeGlow(c, w, h, 'rgba(160,20,10,0.9)', (1 - s.will) * 0.7 + (s.warn > 0 ? 0.2 : 0));
  // Subtitles run through the whole of this, so settle once on a place that keeps faces clear:
  // the bottom edge, else a side column, else the top.
  const full = 44 + meterH(F) + 14, slim = 54, key = w + 'x' + h;
  if (s.dockAt?.key !== key || (s.dockAt.d === 'bottom' && F.room.bottom < s.dockAt.h)) {
    const R = F.L.right, sideOk = R && R.w >= 200 && R.h >= full;
    const d = F.room.bottom >= full ? { d: 'bottom', h: full } : F.room.bottom >= slim ? { d: 'bottom', h: slim }
      : sideOk ? { d: 'right', h: full } : F.room.bottom >= 38 ? { d: 'bottom', h: 38 } : { d: 'top', h: F.room.top >= full ? full : slim };
    s.dockAt = { ...d, key };
  }
  const { d: dock, h: ph } = s.dockAt, tight = ph < full, line = ph < slim;
  const bw = Math.min(F.u * 19, F.L[dock].w - 24, 340), wh = line ? 26 : tight ? 24 : 40;
  const r = slot(F, [dock, 'top', 'bottom'], ph, bw + 24);
  plate(c, r, col, 0.7);
  const x0 = r.x + 12, iw = r.w - 24, y = r.y + (line ? 5 : tight ? 8 : 10) + wh / 2;
  const X = v => x0 + (clamp(v, -1, 1) * 0.5 + 0.5) * iw;
  // waveform: chaotic while resisting, ordered as control slips
  const order = 1 - s.will, bx0 = X(s.band - s.width), bx1 = X(s.band + s.width);
  c.fillStyle = 'rgba(93,255,160,0.18)'; c.fillRect(bx0, y - wh / 2, bx1 - bx0, wh);
  c.fillStyle = DIM; c.fillRect(bx0, y - wh / 2, 1.5, wh); c.fillRect(bx1 - 1.5, y - wh / 2, 1.5, wh);
  c.strokeStyle = col; c.lineWidth = 1.5; c.beginPath();
  for (let i = 0; i <= 100; i++) {
    const t = i / 100, ph = t * 26 + s.t * 6, env = Math.sin(t * Math.PI);
    const chaos = Math.sin(ph * 1.3) * 0.5 + Math.sin(ph * 2.9 + 1) * 0.3 + Math.sin(ph * 5.1 + s.t) * 0.2;
    const v = (chaos * (1 - order) + Math.sin(ph) * order) * wh * 0.42 * env;
    i ? c.lineTo(x0 + t * iw, y + v) : c.moveTo(x0, y + v);
  }
  c.stroke();
  const mx = X(s.x); c.fillStyle = '#fff'; c.fillRect(mx - 1, y - wh / 2 - 2, 2, wh + 4); diamond(c, mx, y - wh / 2 - 1, 4, '#fff', '#fff');
  const wc = s.will < 0.35 ? RED : GREEN, left = s.left > 0 ? `${Math.ceil(s.left)}s` : 'HOLD';
  if (line) bar(c, x0, r.b - 6, iw, s.will, { color: wc, seg: 20, h: 3 });
  else if (tight) {
    const by = y + wh / 2 + 12, lw = width(c, 'WILL', fs) + 8, rw = width(c, 'HOLD', fs) + 8;
    text(c, 'WILL', x0, by, fs, { align: 'left', color: wc }); text(c, left, x0 + iw, by, fs, { align: 'right', color: wc });
    bar(c, x0 + lw, by - 2.5, iw - lw - rw, s.will, { color: wc, seg: 16 });
  } else meter(F, x0, y + wh / 2 + 8, iw, s.will, 'WILL', { color: wc, right: left, seg: 20 });
  if (s.warn > 0) {
    const d = -s.dir;
    // Beside the panel where there is room, otherwise over the end of the trace.
    const out = (d > 0 ? w - r.r : r.x) > 60 ? 30 : -22;
    chevron(c, d > 0 ? r.r + out : r.x - out, y, d > 0 ? 0 : Math.PI, 11, AMBER, 2);
    if (callout(F, 'BRACE', { dir: d, dock: ['bottom', 'top'], soft: true })) return;
  }
  title(F, s.label, ['{move} left and right to keep your mind steady', '{move} left and right to hold the band'], s.t);
}

// ------------------------------------------------------------ loadout card
export function drawCard(c, w, h, s, g) {
  const F = frame(c, w, h, g), tp = clamp(Math.round(F.L.px * 1.15), 16, 24), bp = clamp(Math.round(F.L.px * 0.85), 13, 17);
  const docks = ['top', 'bottom'];
  const max = Math.min(F.L[docks[0]].w, 340) - 28;
  const tl = wrap(c, s.title.toUpperCase(), tp, max, { track: 0.12 }), bl = wrap(c, s.sub || '', bp, max, { body: true });
  const cw = Math.max(...tl.map(l => width(c, l, tp, { track: 0.12 })), ...bl.map(l => width(c, l, bp, { body: true }))) + 28;
  const r = slot(F, docks, tl.length * tp * 1.25 + bl.length * bp * 1.35 + 22, cw);
  plate(c, r, GREEN, 0.82);
  let y = r.y + 9;
  for (const l of tl) { text(c, l, r.x + 14, y + tp * 0.62, tp, { align: 'left', color: GREEN, track: 0.12, max: r.w - 24 }); y += tp * 1.25; }
  y += 4;
  for (const l of bl) { text(c, l, r.x + 14, y + bp * 0.67, bp, { align: 'left', body: true, max: r.w - 24 }); y += bp * 1.35; }
}

// ------------------------------------------------------------ stunts in the lobby
// The shell shows the prompt itself; this adds the target mark and names the stunt as it starts.
export function drawStunt(c, w, h, s, g) {
  const u = U(w, h);
  if (s.flash > 0 && s.flashText) {
    const F = frame(c, w, h, g);
    c.globalAlpha = Math.min(1, s.flash * 2);
    callout(F, s.flashText, { color: '#fff', px: clamp(Math.round(F.L.px * 1.3), 18, 28), dock: F.L.left && F.L.left.h > 60 ? ['left', 'top'] : ['top', 'bottom'] });
    c.globalAlpha = 1;
  }
  const p = s.ready && s.at && project(g, s.at, w, h);
  if (p) {
    const r = u * 1.3 + Math.sin(g.realTime * 8) * 2;
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + g.realTime * 1.5; arc(c, p[0], p[1], r, a, a + 0.8, AMBER, 2); }
  }
}

// ------------------------------------------------------------ arming the charge
const TAP = { action: 'interact', stick: false };
export function drawArm(c, w, h, s, g) {
  listen(g, s, TAP);
  const F = frame(c, w, h, g), { fs } = F, bw = Math.min(F.u * 19, F.L.bottom.w - 24, 340);
  const full = fs * 2 + 58, tight = avail(F, 'bottom', full) < full, hh = tight ? 14 : 18;
  const r = slot(F, 'bottom', tight ? fs + hh + 24 : full, bw + 24);
  plate(c, r, '#ff9a80', 0.75);
  const x0 = r.x + 12, iw = r.w - 24, ly = r.y + 8 + fs / 2, y = ly + fs / 2 + (tight ? 6 : 10);
  const pips = s.steps.length * 15;
  const step = s.steps[Math.min(s.i, s.steps.length - 1)];
  if (tight && s.msg && s.cool > -0.5) text(c, s.msg, x0, ly, fs, { align: 'left', color: s.ok ? GREEN : RED, track: 0.18 });
  else text(c, step, x0, ly, fs, { align: 'left', color: '#ffab94', max: iw - pips - 6 });
  s.steps.forEach((_, i) => diamond(c, x0 + iw - (s.steps.length - 1 - i) * 15 - 5, ly, 4.5, i < s.i ? GREEN : MUTED, i < s.i ? GREEN : null));
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x0, y, iw, hh);
  c.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i <= 20; i++) c.fillRect(x0 + i * iw / 20, y + hh - (i % 5 ? 3 : 6), 1, i % 5 ? 3 : 6);
  c.fillStyle = 'rgba(93,255,160,0.35)'; c.fillRect(x0 + (s.gate - s.width) * iw, y, s.width * 2 * iw, hh);
  c.fillStyle = GREEN; c.fillRect(x0 + (s.gate - s.width) * iw, y, 2, hh); c.fillRect(x0 + (s.gate + s.width) * iw - 2, y, 2, hh);
  c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 1; c.strokeRect(x0 + 0.5, y + 0.5, iw - 1, hh - 1);
  const mx = x0 + s.x * iw, gr = c.createRadialGradient(mx - 2, y + hh / 2 - 2, 1, mx, y + hh / 2, hh * 0.6); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#7c8a90');
  c.fillStyle = gr; c.beginPath(); c.ellipse(mx, y + hh / 2, hh * 0.55, hh * 0.4, 0, 0, TAU); c.fill();
  if (!tight && s.msg) text(c, s.msg, r.cx, y + hh + 10 + fs / 2, fs, { color: s.ok ? GREEN : RED, track: 0.2 });
  title(F, 'Arm the charge', ['Press {interact} when the mercury is in the gate', 'Tap when the mercury is in the gate'], s.t, 99);
}

// ------------------------------------------------------------ cable ride
export function drawRide(c, w, h, s, g) {
  report(g, s, w, h); listen(g, s, STEER);
  const F = frame(c, w, h, g, s), { u } = F;
  edgeGlow(c, w, h, 'rgba(255,120,40,0.8)', s.hurt);
  for (const o of s.obs) {
    if (o.done) continue; const p = project(g, o.pos, w, h); if (!p || p[2] > 45) continue;
    const r = Math.max(u * 0.5, Math.min(u * 2, 260 / p[2]));
    if (o.threat) { diamond(c, p[0], p[1], r, RED, 'rgba(255,60,50,0.2)'); chevron(c, p[0], p[1], Math.PI / 2, r * 0.4, RED, 1); }
    else diamond(c, p[0], p[1], r * 0.6, 'rgba(255,198,92,0.5)');
  }
  gauge(F, s.prog, 'ASCENT', { right: `LEVEL ${Math.round(8 + s.prog * 33)}` });
  title(F, 'Ride the cable', '{move} swing clear of falling debris', s.t, 5);
}

// ------------------------------------------------------------ dodge and volley
// Direction cue with a closing timer. Wordless, so it may sit in the lower part of the clear zone.
function cue(F, dx, dy, v, col, inner = col) {
  const { c, L, u } = F, r = Math.max(24, u * 1.7), x = F.w / 2, y = Math.min(L.clear.b - r - 8, F.h * 0.64);
  disc(c, x, y, r); ring(c, x, y, r, v, col, 3);
  chevron(c, x, y, Math.atan2(-dy, dx), r * 0.52, inner);
}
const HOLD_FIRE = { action: 'attack', stick: false }, SWIPE = { stick: false }, STEER = {};
export function drawDodge(c, w, h, s, g) {
  const F = frame(c, w, h, g);
  if (s.mode === 'fire') {
    listen(g, s, HOLD_FIRE);
    gauge(F, s.ammo, 'AMMUNITION', { color: s.ammo > 0.25 ? AMBER : RED, right: s.ammo > 0 ? `${Math.ceil(s.ammo * 30)}` : 'EMPTY', seg: 15 });
    title(F, s.label, [s.sub, 'Hold {attack} or touch the screen'], s.t, 99);
    return;
  }
  listen(g, s, SWIPE);
  edgeGlow(c, w, h, 'rgba(200,20,10,0.8)', s.hurt);
  if (s.cue) { const [dx, dy] = s.cue; cue(F, dx, dy, 1 - s.cueT / 1.4, s.cueT > 0.5 ? GREEN : AMBER); }
  const r = slot(F, 'bottom', 22, s.rounds * 22 + 16);
  for (let i = 0; i < s.rounds; i++) { const x = r.cx + (i - (s.rounds - 1) / 2) * 22, done = i < s.i, col = !done ? MUTED : s.res[i] ? GREEN : RED; diamond(c, x, r.cy, 5.5, col, done ? col : 'rgba(0,0,0,0.5)'); }
  title(F, s.label, [s.sub, 'Swipe or tap {dodge} as each shot comes'], s.t, 99);
}

// ------------------------------------------------------------ program search
// A browser docked at the bottom edge. Cells are finger sized and the whole list shows wherever it
// fits. On very small screens the rest scrolls, with arrow buttons at either end.
export function searchLayout(w, h, s, g) {
  const L = layout(w, h, g), n = s.items.length;
  const key = w + 'x' + h, pin = s.grid?.key === key ? s.grid : null;
  const dock = pin ? pin.dock : L.bottom.h >= 56 || L.bottom.h >= L.top.h ? 'bottom' : 'top', D = L[dock];
  const side = pin ? pin.side : !L.tall && D.w >= 600 && D.h >= 110;
  const info = side ? 210 : 0, maxW = Math.min(D.w, side ? 720 : 520), inner = maxW - info - 12;
  let ch = pin ? pin.ch : 46, across, vis, head, arrow = 0;
  if (pin) ({ across, vis, head, arrow } = pin);
  else {
    const rowsFor = c => Math.ceil(n / c), tall = (c, hd = 0) => rowsFor(c) * ch + hd + 12;
    across = (side ? [6, 4] : [4, 6]).find(c => inner / c >= 66 && tall(c) <= D.h) || [6, 4].find(c => inner / c >= 52 && tall(c) <= D.h);
    if (!across && inner / 6 >= 52 && 2 * 44 + 12 <= D.h) { across = 6; ch = 44; }
    if (across) { vis = rowsFor(across); head = !side && tall(across, 26) <= D.h ? 26 : 0; }
    else {
      arrow = 44; head = 0;
      across = clamp(Math.floor((inner - 2 * arrow) / 60), 2, 6);
      vis = clamp(Math.floor((D.h - 12) / ch), 1, Math.max(1, Math.ceil(n / across) - 1));
    }
  }
  const strip = vis === 1, cols = strip ? n : across, rows = Math.ceil(n / cols);
  const cw = Math.min(84, (inner - 2 * arrow) / across), pw = cw * across + info + 12 + 2 * arrow, ph = Math.max(vis * ch + head + 12, side ? 110 : 0);
  let r = L.claim(pin?.r.dock || dock, ph, pw);
  // When a subtitle leaves, stay put instead of sliding away from under the finger.
  if (pin && r.dock === pin.r.dock && r.x === pin.r.x && (r.dock === 'bottom' ? r.y > pin.r.y : r.y < pin.r.y)) r = pin.r;
  let first;
  if (strip) {
    // Hold still under a finger; otherwise keep a neighbour in view on each side.
    first = clamp(pin ? s.first || 0 : 0, 0, n - across); const m = s.picked === s.i || across < 3 ? 0 : 1;
    if (s.i < first + m) first = s.i - m; else if (s.i > first + across - 1 - m) first = s.i - across + 1 + m;
    first = clamp(first, 0, n - across);
  } else {
    const row = Math.floor(s.i / cols);
    first = clamp(pin ? s.first || 0 : 0, 0, Math.max(0, rows - vis));
    if (row < first) first = row; else if (row >= first + vis) first = row - vis + 1;
  }
  return { key, L, dock, cols, rows, across, vis, strip, first, start: strip ? first : first * cols, cw, ch, side, head, info, arrow, r, gx: r.x + 6 + arrow, gy: r.y + 6 + head };
}
// Index of the cell under a point, or -1.
export function searchCell(G, s, x, y) {
  const c = Math.floor((x - G.gx) / G.cw), r = Math.floor((y - G.gy) / G.ch);
  if (c < 0 || c >= G.across || r < 0 || r >= G.vis) return -1;
  const i = G.start + r * G.across + c; return i < s.items.length ? i : -1;
}
// -1 or 1 when a point is on one of the page arrows.
export function searchArrow(G, x, y) {
  if (!G.arrow || y < G.gy || y > G.gy + G.vis * G.ch) return 0;
  const x1 = G.gx + G.cw * G.across;
  return x >= G.gx - G.arrow && x < G.gx ? -1 : x >= x1 && x <= x1 + G.arrow ? 1 : 0;
}
function glyph(c, kind, gx, gy, k) {
  c.beginPath();
  if (kind === 'ROTOR') { c.ellipse(gx, gy, k * 0.6, k * 0.32, 0, 0, 7); c.moveTo(gx + k * 0.5, gy); c.lineTo(gx + k * 1.3, gy - k * 0.15); c.moveTo(gx - k, gy - k * 0.5); c.lineTo(gx + k, gy - k * 0.5); c.moveTo(gx, gy - k * 0.5); c.lineTo(gx, gy - k * 0.3); c.moveTo(gx - k * 0.6, gy + k * 0.5); c.lineTo(gx + k * 0.6, gy + k * 0.5); }
  else if (kind === 'WHEEL') { c.rect(gx - k, gy - k * 0.2, k * 2, k * 0.45); c.rect(gx - k * 0.5, gy - k * 0.5, k, k * 0.3); c.moveTo(gx - k * 0.4, gy + k * 0.3); c.arc(gx - k * 0.6, gy + k * 0.3, k * 0.2, 0, 7); c.moveTo(gx + k * 0.8, gy + k * 0.3); c.arc(gx + k * 0.6, gy + k * 0.3, k * 0.2, 0, 7); }
  else if (kind === 'WING') { c.moveTo(gx - k, gy); c.lineTo(gx + k, gy); c.moveTo(gx, gy); c.lineTo(gx + k * 0.4, gy - k * 0.8); c.moveTo(gx, gy); c.lineTo(gx + k * 0.4, gy + k * 0.8); }
  else { c.arc(gx, gy - k * 0.5, k * 0.2, 0, 7); c.moveTo(gx, gy - k * 0.3); c.lineTo(gx, gy + k * 0.3); c.lineTo(gx - k * 0.4, gy + k * 0.8); c.moveTo(gx, gy + k * 0.3); c.lineTo(gx + k * 0.4, gy + k * 0.8); c.moveTo(gx - k * 0.6, gy - k * 0.1); c.lineTo(gx + k * 0.6, gy - k * 0.1); }
  c.stroke();
}
const inPanel = (s, x, y) => { const G = s.grid; return !!G && x >= G.r.x && x <= G.r.r && y >= G.r.y && y <= G.r.b; };
// Subtitles coming and going can shift the panel between two taps. A quick second tap where the
// cell was picked still means that cell.
export function searchRetap(s, x, y) {
  const p = s.pick, G = s.grid;
  return !!p && !!G && p.t > 0 && p.i === s.i && s.picked === s.i && (p.gx !== G.gx || p.gy !== G.gy) && Math.hypot(x - p.x, y - p.y) < Math.min(G.cw, G.ch) / 2;
}
// A tap means what was under the finger when it landed.
const PICK = { hit: (s, x, y) => { s.seen = s.grid; return inPanel(s, x, y) || searchRetap(s, x, y); }, only: true };
export function drawSearch(c, w, h, s, g) {
  const G = searchLayout(w, h, s, g), { r, across: cols, vis, first, cw, ch, gx, gy } = G, CY = '#7fe0ff', PALE = '#b4e4f6';
  report(g, s, w, h); s.grid = G; s.first = first; listen(g, s, PICK);
  const F = frame(c, w, h, g); F.L = G.L; F.room[G.dock] -= r.h + G.L.gap;
  c.fillStyle = 'rgba(2,14,24,0.9)'; c.fillRect(r.x, r.y, r.w, r.h); c.strokeStyle = 'rgba(92,214,255,0.6)'; c.lineWidth = 1; c.strokeRect(r.x + 0.5, r.y + 0.5, r.w - 1, r.h - 1);
  const tint = { ROTOR: '#7fe0ff', WING: '#a8c8ff', WHEEL: '#8fb0b8', BODY: '#8fb0b8' };
  for (let k = 0; k < vis * cols; k++) {
    const i = G.start + k, it = s.items[i]; if (!it) break;
    const x = gx + (k % cols) * cw, y = gy + Math.floor(k / cols) * ch, sel = i === s.i;
    c.fillStyle = sel ? (s.bad > 0 ? '#a33' : s.found ? '#1f9a60' : '#2a8fc0') : 'rgba(60,160,220,0.14)'; c.fillRect(x + 2, y + 2, cw - 4, ch - 4);
    if (sel) { c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.strokeRect(x + 2.5, y + 2.5, cw - 5, ch - 5); }
    const small = cw < 64;
    text(c, it.code, x + cw / 2, y + ch / 2 - 7, small ? 13 : 14, { mono: true, color: '#eafaff', flat: true, max: cw - 6 });
    text(c, it.kind, x + cw / 2, y + ch / 2 + 9, 12, { color: sel ? '#fff' : tint[it.kind], flat: true, track: small ? 0.02 : 0.06, max: cw - 6 });
  }
  if (G.arrow) for (const d of [-1, 1]) {
    const ax = d < 0 ? gx - G.arrow : gx + cw * cols, ah = vis * ch, more = d < 0 ? G.start > 0 : G.start + vis * cols < s.items.length;
    c.fillStyle = 'rgba(60,160,220,0.22)'; c.fillRect(ax + 2, gy + 2, G.arrow - 4, ah - 4);
    chevron(c, ax + G.arrow / 2, gy + ah / 2, (d > 0 ? 0 : Math.PI) + (G.strip ? 0 : Math.PI / 2), 8, more ? CY : 'rgba(127,224,255,0.25)', 1);
  }
  if (G.strip) {
    c.fillStyle = 'rgba(92,214,255,0.2)'; c.fillRect(gx, r.b - 4, cw * cols, 2); c.fillStyle = CY; c.fillRect(gx + cw * cols * first / s.items.length, r.b - 4, cw * cols * cols / s.items.length, 2);
  } else if (vis < G.rows) {   // scroll thumb
    const th = vis * ch, sx = gx + cw * cols + 1;
    c.fillStyle = 'rgba(92,214,255,0.2)'; c.fillRect(sx, gy, 2, th); c.fillStyle = CY; c.fillRect(sx, gy + th * first / G.rows, 2, th * vis / G.rows);
  }
  const it = s.items[s.i], status = s.load > 0 ? 'UPLOADING' : s.bad > 0 ? 'WRONG PROGRAM' : '', sc = s.load > 0 ? GREEN : RED;
  if (G.side) {
    const px = gx + cw * cols + 14, mw = r.r - px - 12;
    text(c, it.code, px, r.y + 22, 20, { align: 'left', mono: true, color: '#c8f2ff', flat: true });
    c.strokeStyle = CY; c.lineWidth = 1.5; glyph(c, it.kind, r.r - 44, r.y + 28, 20);
    const lines = wrap(c, it.name, 14, mw, { body: true });
    lines.slice(0, 2).forEach((l, i) => text(c, l, px, r.y + 58 + i * 18, 14, { align: 'left', body: true, color: PALE, flat: true }));
    if (status) text(c, status, px, r.b - (s.load > 0 ? 28 : 18), 14, { align: 'left', color: sc, flat: true });
    if (s.load > 0) bar(c, px, r.b - 16, mw, s.load, { color: GREEN, seg: 12 });
  } else if (!G.head) {
    const q = slot(F, 'top', 30, Math.min(360, F.L.top.w));
    c.fillStyle = 'rgba(2,14,24,0.9)'; c.fillRect(q.x, q.y, q.w, q.h); c.fillStyle = status ? sc : CY; c.fillRect(q.x, q.y, 2, q.h);
    text(c, status || `${it.code}  ${it.name}`, q.x + 10, q.cy, 14, { align: 'left', body: !status, color: status ? sc : PALE, flat: true, max: q.w - 110 });
    if (s.load > 0) bar(c, q.r - 90, q.cy - 2.5, 80, s.load, { color: GREEN, seg: 8 });
    else text(c, `${s.i + 1}/${s.items.length}`, q.r - 10, q.cy, 12, { align: 'right', mono: true, w: 400, color: PALE, flat: true });
  } else {
    const y = r.y + 6 + G.head / 2 - 2, iw = r.w - 20;
    text(c, status || it.name, r.x + 10, y, 14, { align: 'left', body: !status, color: status ? sc : PALE, flat: true, max: iw - 60 });
    if (s.load > 0) bar(c, r.r - 90, y - 2.5, 80, s.load, { color: GREEN, seg: 8 });
    else text(c, `${s.i + 1}/${s.items.length}`, r.r - 10, y, 12, { align: 'right', mono: true, w: 400, color: PALE, flat: true });
  }
  title(F, 'Find the B-212 flight program', ['{move} browse · {interact} load', G.arrow ? 'Browse with the arrows, tap a program twice to load' : 'Tap a program, then tap it again to load'], s.t, 99);
}

// ------------------------------------------------------------ flight
export function drawFlight(c, w, h, s, g) {
  report(g, s, w, h); listen(g, s, STEER);
  const F = frame(c, w, h, g, s), { u, L, fs } = F, k = focal(g, w, h);
  if (s.hurt) edgeGlow(c, w, h, 'rgba(255,90,30,0.8)', s.hurt);
  let range = null;
  (s.gates || []).forEach((gt, i) => {
    if (i < s.gi || i > s.gi + 1) return;
    const p = project(g, gt, w, h);
    if (i === s.gi) { const d = sub3(gt, g.cam.pos); range = Math.round(Math.hypot(...d)); }
    if (i === s.gi && !inView(p, w, h)) offscreen(F, gt, GREEN);
    if (!p) return;
    const r = Math.max(8, (s.gateR / p[2]) * k);
    if (i > s.gi) { arc(c, p[0], p[1], r, 0, TAU, 'rgba(93,255,160,0.25)', 1); return; }
    for (let q = 0; q < 4; q++) { const a = q * TAU / 4 + s.t * 0.6; arc(c, p[0], p[1], r, a + 0.2, a + TAU / 4 - 0.2, 'rgba(0,0,0,0.35)', 4); arc(c, p[0], p[1], r, a + 0.2, a + TAU / 4 - 0.2, GREEN, 2); }
  });
  if (s.target) {
    const p = project(g, s.target, w, h), col = s.locked ? GREEN : AMBER;
    if (inView(p, w, h)) { const r = u * 2; diamond(c, p[0], p[1], r, col, 'rgba(0,0,0,0.15)'); diamond(c, p[0], p[1], u * 0.3, col, col); if (s.hold > 0) ring(c, p[0], p[1], r + u * 0.6, s.hold, GREEN, 3); }
    else offscreen(F, s.target, col);
  }
  // compact instrument cluster
  const R = L.short || F.room.bottom < 54 ? 13 : 20, cells = [['ALT', `${Math.round(s.alt || 0)}`], ['KT', `${Math.round((s.speed || 0) * 1.94)}`]];
  if (range !== null) cells.push(['GATE', `${range} M`]); else if (s.target) cells.push(['HOLD', `${Math.round(sat(s.hold) * 100)}%`]);
  const cwid = Math.max(58, fs * 4.6), ph = R < 20 ? 44 : Math.max(R * 2 + 14, fs * 2 + 24), pw = R * 2 + 28 + cwid * cells.length;
  const sideOk = L.left && L.left.h >= ph && L.left.w >= 200;
  const docks = sideOk && !L.touch && L.left.h >= 60 ? ['left', 'bottom', 'top'] : sideOk ? ['bottom', 'left', 'top'] : ['bottom', 'top'];
  const r = slot(F, docks, ph, pw);
  plate(c, r, s.warn ? AMBER : GREEN);
  const ax = r.x + 12 + R, ay = r.cy;
  c.save(); c.translate(ax, ay); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip(); c.rotate(-(s.bank || 0));
  const hz = (s.pitch || 0) * R * 1.6; c.fillStyle = 'rgba(93,255,160,0.14)'; c.fillRect(-R * 2, hz, R * 4, R * 3);
  c.strokeStyle = GREEN; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-R * 2, hz); c.lineTo(R * 2, hz); c.stroke(); c.restore();
  arc(c, ax, ay, R, 0, TAU, DIM, 1);
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(ax - R * 0.5, ay); c.lineTo(ax - R * 0.15, ay); c.moveTo(ax + R * 0.15, ay); c.lineTo(ax + R * 0.5, ay); c.stroke();
  const tx = ax + R + 12, cw2 = (r.r - 8 - tx) / cells.length, prog = s.prog !== undefined, y0 = r.cy - (prog ? 4 : 0);
  cells.forEach(([a, b], i) => {
    text(c, a, tx + i * cw2, y0 - fs * 0.6, 12, { align: 'left', color: MUTED });
    text(c, b, tx + i * cw2, y0 + fs * 0.55, fs + 1, { align: 'left', mono: true, color: GREEN, max: cw2 - 4 });
  });
  if (prog) bar(c, tx, r.b - 8, r.r - 10 - tx, s.prog, { h: 3, seg: 12, color: s.warn ? AMBER : GREEN });
  if (s.warn && s.t > 3) { callout(F, s.warn, { dir: s.gustDir > 0 ? -1 : 1, n: 3, dock: ['top', 'bottom'] }); return; }
  if (s.warn) { title(F, s.label, s.sub, s.t, 6); callout(F, s.warn, { dir: s.gustDir > 0 ? -1 : 1, n: 3, dock: ['top', 'bottom'], soft: true }); return; }
  title(F, s.label, s.sub || '{move} steer through the gates', s.t, 6);
}

// ------------------------------------------------------------ minigun
export function drawGun(c, w, h, s, g) {
  report(g, s, w, h); listen(g, s, STEER);
  const F = frame(c, w, h, g, s), { u, L } = F;
  edgeGlow(c, w, h, 'rgba(220,40,20,0.8)', s.hurt * 0.8);
  const sides = { '-1': null, 1: null };
  for (const t of s.targets) {
    if (!t.a.alive) continue;
    const p = project(g, [t.a.pos[0], t.a.pos[1] + 2.15, t.a.pos[2]], w, h);
    if (!p || p[0] < 0 || p[0] > w) {
      const { r } = basis(g.cam, w, h), sd = dot(sub3(t.a.chest, g.cam.pos), r) < 0 ? -1 : 1;
      if (!sides[sd] || t.tele > 0) sides[sd] = t;
      continue;
    }
    const hot = t === s.over_t || t.tele > 0, hurtK = t.hp / t.max;
    if (t.tele > 0) {
      // a closing ring on the shooter about to fire
      const q = project(g, t.a.chest, w, h), k = sat(t.tele / 0.8);
      if (q) arc(c, q[0], q[1], u * (1.0 + k * 1.2), 0, TAU, 'rgba(255,90,80,0.85)', 1.5);
      text(c, '!', p[0], p[1] - u * 1.5, u * 1.3, { color: RED });
    }
    const col = t.tele > 0 ? RED : t.dodge > 0 ? 'rgba(210,220,255,0.7)' : hot ? AMBER : 'rgba(255,198,92,0.75)';
    chevron(c, p[0], p[1], Math.PI / 2, u * 0.42, col, 1);
    if (hurtK < 1 || hot) {
      const bw = u * 2.6; c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(p[0] - bw / 2 - 1, p[1] - u * 0.75 - 1, bw + 2, 5);
      c.fillStyle = t.tele > 0 ? RED : AMBER; c.fillRect(p[0] - bw / 2, p[1] - u * 0.75, bw * sat(hurtK), 3);
    }
  }
  for (const sd of [-1, 1]) { const t = sides[sd]; if (t) offscreen(F, t.a.chest, t.tele > 0 ? RED : AMBER); }
  if (s.friend) {
    const p = project(g, [s.friend[0], s.friend[1] + 0.75, s.friend[2]], w, h);
    if (p) {
      const col = s.danger ? RED : GREEN;
      diamond(c, p[0], p[1], u * 0.4, col, s.danger ? RED : 'rgba(0,40,20,0.6)');
      // a shield arc marks the man to spare
      arc(c, p[0], p[1], u * 0.75, Math.PI * 1.15, Math.PI * 1.85, col, 1.5);
      if (s.danger) { const q = project(g, s.friend, w, h); if (q) arc(c, q[0], q[1], u * 1.8, 0, TAU, RED, 2); }
    }
  }
  // reticle with the heat gauge wrapped around it
  const p = project(g, s.aim, w, h) || [w / 2, h / 2], r = u * (0.9 + s.spin * 0.35), col = s.over > 0 || s.danger ? RED : s.on ? AMBER : '#f2fff6';
  for (const [cc, lw] of [['rgba(0,0,0,0.45)', 4], [col, 2]]) {
    c.strokeStyle = cc; c.lineWidth = lw; c.beginPath();
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a); c.moveTo(p[0] + ca * r * 0.55, p[1] + sa * r * 0.55); c.lineTo(p[0] + ca * r * 1.15, p[1] + sa * r * 1.15); }
    c.stroke();
  }
  c.fillStyle = col; c.fillRect(p[0] - 1.5, p[1] - 1.5, 3, 3);
  if (s.heat > 0.02) { const a0 = Math.PI * 0.2, span = Math.PI * 0.6; arc(c, p[0], p[1], r * 1.7, a0, a0 + span, 'rgba(0,0,0,0.4)', 4); arc(c, p[0], p[1], r * 1.7, a0 + span * (1 - sat(s.heat)), a0 + span, s.heat > 0.75 ? RED : AMBER, 2.5); }
  if (s.hitT > 0) { c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(p[0] + a * r * 0.9, p[1] + b * r * 0.9); c.lineTo(p[0] + a * r * 1.4, p[1] + b * r * 1.4); } c.stroke(); }

  const left = s.targets.filter(t => t.a.alive).length, hc = s.hull < 0.35 ? RED : GREEN;
  gauge(F, s.hull, 'AIRFRAME', { seg: 12, color: hc, right: `${left} LEFT`, lc: s.hull < 0.35 ? RED : TEXT, rc: AMBER, w: Math.min(F.u * 12, L.bottom.w - 24),
    dock: L.left && L.left.h >= 44 && L.left.w >= 150 ? ['left', 'bottom', 'top'] : ['bottom', 'top'] });
  if (s.danger) callout(F, 'CHECK FIRE · MORPHEUS', { color: RED });
  else if (s.over > 0) callout(F, 'OVERHEATED', { color: RED });
  else title(F, s.t < 6 ? 'Clear the office' : '', ['{move} aim · hold {attack} to fire · spare Morpheus', 'Touch a target or hold {attack} · spare Morpheus'], s.t, 6);
}

// ------------------------------------------------------------ catch
// Centre and scale of the catch field.
export function catchField(w, h, g) {
  const L = layout(w, h, g);
  return { x: w / 2, y: L.tall ? L.clear.cy : h / 2, k: Math.min(w * (L.tall ? 0.42 : 0.3), h * 0.3) };
}
export function drawCatch(c, w, h, s, g) {
  report(g, s, w, h); listen(g, s, STEER);
  const F = frame(c, w, h, g), { u } = F, C = catchField(w, h, g), k = C.k, X = v => C.x + v * k, Y = v => C.y - v * k, col = s.inside ? GREEN : AMBER;
  const tx = X(s.tx), ty = Y(s.ty), r = Math.max(22, s.r * k);
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + s.t; arc(c, tx, ty, r, a + 0.25, a + TAU / 4 - 0.25, 'rgba(0,0,0,0.4)', 4); arc(c, tx, ty, r, a + 0.25, a + TAU / 4 - 0.25, col, 2); }
  if (s.hold > 0) ring(c, tx, ty, r + 6, s.hold, GREEN, 3);
  diamond(c, X(s.x), Y(s.y), u * 0.7, '#fff', 'rgba(255,255,255,0.25)');
  gauge(F, 1 - s.prog, 'DISTANCE', { color: s.prog > 0.7 ? RED : TEXT });
  title(F, 'Reach him', ['{move} steer your dive onto Morpheus', 'Drag or use {move} to steer onto Morpheus'], s.t, 99);
}

// ------------------------------------------------------------ rope and other strain
const GRIP = { action: 'interact' };
export function drawRope(c, w, h, s, g) {
  listen(g, s, s.lean ? GRIP : TAP);
  const F = frame(c, w, h, g), { L } = F;
  const col = s.fill ? GREEN : s.grip < 0.35 ? RED : s.grip < 0.6 ? AMBER : GREEN;
  if (!s.fill) edgeGlow(c, w, h, 'rgba(200,30,10,0.8)', 1 - s.grip * 1.8);
  const R = 17, ph = Math.max(R * 2 + 14, meterH(F) + 10);
  const pref = s.side && L.right && L.right.h >= ph && L.right.w >= 190 ? [s.side > 0.5 ? 'right' : 'left', 'bottom', 'top'] : ['bottom', 'top'];
  const r = slot(F, pref, ph, s.lean ? 250 : 220), d = -(s.pull || 0);
  plate(c, r, d ? AMBER : col);
  const x = r.x + 12 + R, y = r.cy, pulse = s.pulse ? 1 + s.pulse * 0.1 : 1;
  ring(c, x, y, R * pulse, s.grip, col, 4);
  if (s.prog !== undefined) arc(c, x, y, R - 6, -Math.PI / 2, -Math.PI / 2 + TAU * sat(s.prog), 'rgba(230,245,236,0.75)', 1.5);
  // Wordless glyph in the ring: a held dot, a tapping pulse, or the way to lean.
  const hold = s.hold || g.opts?.autoMash;
  if (d) chevron(c, x, y, d > 0 ? 0 : Math.PI, 6.5, AMBER, 1);
  else if (hold) { c.fillStyle = '#fff'; c.beginPath(); c.arc(x, y, 4, 0, TAU); c.fill(); }
  else chevron(c, x, y, -Math.PI / 2, 6, '#fff', 1);
  const mx = x + R + 12;
  meter(F, mx, y - meterH(F) / 2, r.r - 12 - mx, s.grip, d ? (d > 0 ? 'LEAN RIGHT' : 'LEAN LEFT') : s.gripLabel || 'GRIP', { color: col, lc: d ? AMBER : col, seg: 10, right: d ? '' : hold ? 'HOLD' : 'TAP', rc: MUTED });
  if (d) {
    // Big arrows flank the panel, or sit just above it when the dock is narrow.
    const side = r.dock === 'left' || r.dock === 'right';
    const out = !side && (d > 0 ? w - r.r : r.x) > 70 && !(L.thumbs && r.dock === 'bottom' && !L.tall);
    const ax = side ? r.cx + d * Math.min(70, r.w / 3) : out ? (d > 0 ? r.r + 34 : r.x - 34) : w / 2 + d * (L.tall ? Math.min(170, w * 0.36) : 110);
    const ay = side ? r.y + r.h + 30 : out ? y : Math.min(L.clear.b - 26, r.dock === 'bottom' ? r.y - 30 : L.clear.b - 26);
    chevron(c, ax, ay, d > 0 ? 0 : Math.PI, 14, AMBER, 3);
  }
  let sub = s.sub;
  if (sub && g.opts?.autoMash) sub = sub.replace('Tap {interact} rapidly', 'Hold {interact}');
  if (sub && isTouch(g) && s.lean) sub = sub.replace('{move} lean against the pull', 'swipe against the pull');
  title(F, s.label, sub, s.t, 99);
}

// ------------------------------------------------------------ breakout sprint
export function drawRun(c, w, h, s, g) {
  report(g, s, w, h); listen(g, s, STEER);
  const F = frame(c, w, h, g, s);
  edgeGlow(c, w, h, 'rgba(200,20,10,0.8)', s.hurt);
  if (s.cue) cue(F, s.cue, 0, 1 - s.ct, RED, GREEN);
  gauge(F, s.prog, 'WINDOW');
  title(F, 'Run for the window', ['Hold {move} forward or {jump} · sidestep the shots', 'Push {move} forward and swerve past the shots'], s.t, 99);
}

// ------------------------------------------------------------ monitor insert
export function drawVitals(c, w, h, s, g) {
  const F = frame(c, w, h, g), { L } = F, t = g.realTime - s.t0;
  // Stay inside the picture between the letterbox bars.
  const lb = (g.post?.letterbox || 0) * (L.tall ? 0.07 : 0.105) * h;
  const docks = L.right && L.right.h >= 120 ? ['right', 'top', 'bottom'] : ['top', 'bottom'];
  const inset = docks[0] === 'top' ? Math.max(0, Math.max(lb, g.cine && L.tall ? 56 : 0) - L.top.y + 6) : 0;
  const room = docks[0] === 'top' ? L.top.h - inset : L.right.h;
  const ph = clamp(room, 70, 170), pw = Math.min(docks[0] === 'top' ? 420 : 300, L[docks[0]].w);
  const r0 = slot(F, docks, ph + inset, pw), x0 = r0.x, y0 = r0.y + (r0.dock === 'top' ? inset : 0), W = r0.w, H = r0.h - (r0.dock === 'top' ? inset : 0);
  c.fillStyle = 'rgba(2,16,26,0.88)'; c.fillRect(x0, y0, W, H); c.strokeStyle = 'rgba(88,200,240,0.7)'; c.lineWidth = 1; c.strokeRect(x0 + 0.5, y0 + 0.5, W - 1, H - 1);
  c.fillStyle = 'rgba(88,200,240,0.08)'; for (let i = 1; i < 16; i++) c.fillRect(x0 + i * W / 16, y0, 1, H); for (let i = 1; i < 8; i++) c.fillRect(x0, y0 + i * H / 8, W, 1);
  text(c, s.title || 'NEURAL MONITOR // CAPTAIN', x0 + 12, y0 + 15, 12, { align: 'left', mono: true, color: '#9fe4ff', flat: true, max: W - 24 });
  const order = s.order ?? sat((t - 1.5) / 2), n = H < 110 ? 2 : 4, top = y0 + 28, span = H - 34;
  for (let k = 0; k < n; k++) {
    const y = top + span * (k + 0.5) / n; c.strokeStyle = k === n - 1 ? '#ff9a70' : '#6fd8ff'; c.lineWidth = 1.5; c.beginPath();
    for (let i = 0; i <= 120; i++) {
      const f = i / 120, ph2 = f * 40 + t * 5 + k;
      const chaos = Math.sin(ph2 * 1.7) * 0.4 + Math.sin(ph2 * 3.3 + k) * 0.35 + Math.sin(ph2 * 7.9) * 0.25;
      const v = (chaos * (1 - order) + Math.sin(ph2 * 0.8) * order) * span / n * 0.42;
      i ? c.lineTo(x0 + 12 + f * (W - 24), y + v) : c.moveTo(x0 + 12, y + v);
    }
    c.stroke();
  }
}
