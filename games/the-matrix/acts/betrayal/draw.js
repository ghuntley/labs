// 2D overlays for act 3 activities and screens. Painters run only in the browser.
// Words stay in the edge docks of core/layout.js; only icons, reticles and bars cross the middle.
import { layout, project as toScreen, viewFov, wrapText } from '../../core/layout.js';

const G = '#7dffa8', RED = '#ff6a55', AMB = '#ffc35a', CY = '#8fd3ff', INK = '#eef6f0';
const font = (c, px, w = 600, f = '"MX Cond", "Arial Narrow", system-ui, sans-serif') => { c.font = `${w} ${Math.max(12, Math.round(px))}px ${f}`; };
const mono = (c, px) => font(c, px, 600, '"MX Mono", ui-monospace, monospace');
const cl = v => (v < 0 ? 0 : v > 1 ? 1 : v);

// Per-frame layout state.
let cur = null, L = null, left = {};
const key = (a, d = '') => { const l = cur?.input?.label?.(a); return l ? `[${l}]` : d; };
const touch = () => !!L?.touch;
/** Wording for the current device. */
const how = (keys, fingers) => (touch() ? fingers : keys);
const small = () => Math.max(13, Math.round(L.px * 0.85));

function text(c, s, x, y, px, col = INK, align = 'center', max) {
  if (!s) return; font(c, px); c.textAlign = align; c.textBaseline = 'middle';
  c.lineWidth = Math.max(3, px / 5); c.strokeStyle = 'rgba(0,0,0,0.85)'; c.lineJoin = 'round';
  if (max) { c.strokeText(s, x, y, max); c.fillStyle = col; c.fillText(s, x, y, max); } else { c.strokeText(s, x, y); c.fillStyle = col; c.fillText(s, x, y); }
}
function plate(c, x, y, w, h, a = 0.6) { c.fillStyle = `rgba(0,6,4,${a})`; c.fillRect(x, y, w, h); }

// ---------------------------------------------------------------- docking
const DOCKS = ['top', 'bottom', 'left', 'right'];
const after = d => [d, ...DOCKS.filter(x => x !== d)];
/** First dock in `order` with `h` pixels to spare. */
const room = (order, h) => order.find(d => L[d] && left[d] >= h - 1) || null;
function claim(d, h, w) { const r = L.claim(d, h, w); left[r.dock] -= h + L.gap; return r; }
const widthOf = (d, max) => Math.min(max, L[d].w);
const roomiest = () => DOCKS.filter(d => L[d]).sort((a, b) => left[b] - left[a])[0];

/** Title and instruction on one plate. Shrinks to the instruction alone when space is short. */
function title(c, head, sub, o = {}) {
  if (!head && !sub) return null;
  const order = after(o.dock || 'top'), hs = Math.round(L.px * (L.short || L.tall ? 1.1 : 1.25)), ss = small();
  const fit = (d, withHead, cap = 9) => {
    const W = widthOf(d, 520), inner = W - L.px;
    font(c, hs); const H = withHead && head ? wrapText(c, head, inner).slice(0, cap) : [];
    let w = 0; for (const l of H) w = Math.max(w, c.measureText(l).width);
    font(c, ss); const S = sub ? wrapText(c, sub, inner).slice(0, cap + 1) : [];
    for (const l of S) w = Math.max(w, c.measureText(l).width);
    return { d, H, S, w: Math.min(W, w + L.px * 1.6), h: H.length * hs * 1.25 + S.length * ss * 1.3 + L.px * 0.6 };
  };
  let f = null;
  for (const withHead of sub ? [true, false] : [true]) {
    for (const d of order) { if (!L[d]) continue; const t = fit(d, withHead); if (left[d] >= t.h) { f = t; break; } }
    if (f) break;
  }
  f ||= fit(roomiest(), !sub, 1);
  const r = claim(f.d, f.h, f.w);
  plate(c, r.x, r.y, r.w, r.h);
  let y = r.y + L.px * 0.3;
  for (const l of f.H) { text(c, l, r.cx, y + hs * 0.62, hs, o.col || INK, 'center', r.w - 8); y += hs * 1.25; }
  for (const l of f.S) { text(c, l, r.cx, y + ss * 0.65, ss, o.sub || G, 'center', r.w - 8); y += ss * 1.3; }
  return r;
}

const barH = () => Math.max(6, Math.round(small() * 0.5));
/** One gauge row: label above a bar. band [lo,hi] turns it into a zone gauge. */
function gauge(c, x, y, bw, g) {
  const s = small(), bh = barH(), by = y + s * 1.35;
  font(c, s); const rw = g.right ? Math.min(bw * 0.55, c.measureText(g.right).width) + 8 : 0;
  text(c, g.label.toUpperCase(), x, y + s * 0.55, s, g.col || INK, 'left', Math.max(20, bw - rw));
  if (g.right) text(c, g.right, x + bw, y + s * 0.55, s, g.rcol || g.col || INK, 'right', bw * 0.55);
  c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(x, by, bw, bh);
  if (g.band) {
    const [lo, hi] = g.band.map(cl); c.fillStyle = 'rgba(125,255,168,0.45)'; c.fillRect(x + bw * lo, by, bw * (hi - lo), bh);
    c.fillStyle = G; c.fillRect(x + bw * lo - 1, by - 3, 2, bh + 6); c.fillRect(x + bw * hi - 1, by - 3, 2, bh + 6);
    const m = x + bw * cl(g.v), k = Math.max(5, bh * 0.7); c.fillStyle = g.v >= lo && g.v <= hi ? '#fff' : AMB; c.strokeStyle = '#000'; c.lineWidth = 2;
    c.beginPath(); c.moveTo(m, by - 5); c.lineTo(m + k, by + bh / 2); c.lineTo(m, by + bh + 5); c.lineTo(m - k, by + bh / 2); c.closePath(); c.stroke(); c.fill();
  } else {
    if (g.lag > g.v) { c.fillStyle = 'rgba(255,255,255,0.55)'; c.fillRect(x, by, bw * cl(g.lag), bh); }
    c.fillStyle = g.col || G; c.fillRect(x, by, bw * cl(g.v), bh);
  }
}
/** A panel of gauges, side by side when the dock is wide and shallow or `across` is set. */
function gauges(c, list, dock = 'left', across = false) {
  const s = small(), row = s * 1.9 + barH(), pad = Math.round(s * 0.6), n = list.length;
  const shape = (d, force) => {
    const W = widthOf(d, 440), tallH = row * n + pad * 1.5, mid = d === 'top' || d === 'bottom';
    if (n > 1 && (force || across || (W >= 300 && (left[d] < tallH || (L.short && mid))))) return { d, cols: n, w: W, h: row + pad * 1.5 };
    return { d, cols: 1, w: Math.min(W, 340), h: tallH };
  };
  let f = null;
  for (const d of after(dock)) { if (!L[d]) continue; const t = shape(d); if (left[d] >= t.h) { f = t; break; } }
  f ||= shape(roomiest(), true);
  const r = claim(f.d, f.h, f.w);
  plate(c, r.x, r.y, r.w, r.h);
  const cw = (r.w - pad * (f.cols + 1)) / f.cols;
  list.forEach((g, i) => gauge(c, r.x + pad + (i % f.cols) * (cw + pad), r.y + pad * 0.8 + Math.floor(i / f.cols) * row, cw, g));
  return r;
}

// ---------------------------------------------------------------- icons
function ringGauge(c, x, y, r, v, col = G, lw = 4) {
  c.lineWidth = lw; c.strokeStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
  if (v > 0) { c.strokeStyle = col; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + cl(v) * Math.PI * 2); c.stroke(); }
}
function reticle(c, x, y, r, hot, col) {
  c.beginPath(); c.arc(x, y, r, 0, 7);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + (hot ? Math.PI / 4 : 0), dx = Math.cos(a), dy = Math.sin(a); c.moveTo(x + dx * r * 0.6, y + dy * r * 0.6); c.lineTo(x + dx * r * 1.5, y + dy * r * 1.5); }
  c.strokeStyle = 'rgba(0,0,0,0.8)'; c.lineWidth = 5; c.stroke();
  c.strokeStyle = col || (hot ? RED : '#fff'); c.lineWidth = 2.5; c.stroke();
}
function brackets(c, x, y, r, col = G) {
  const k = r * 0.4; c.beginPath();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { c.moveTo(x + sx * r, y + sy * (r - k)); c.lineTo(x + sx * r, y + sy * r); c.lineTo(x + sx * (r - k), y + sy * r); }
  c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 5.5; c.stroke(); c.strokeStyle = col; c.lineWidth = 2.5; c.stroke();
}
function vignette(c, w, h, col, a) {
  if (a <= 0.01) return; const gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, col); c.globalAlpha = cl(a); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
}
function chevron(c, x, y, k, dir, col) {
  c.save(); c.translate(x, y); c.rotate(dir); c.beginPath(); c.moveTo(-k * 0.4, -k); c.lineTo(k * 0.4, 0); c.lineTo(-k * 0.4, k);
  c.lineJoin = 'round'; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 7; c.stroke(); c.strokeStyle = col; c.lineWidth = 3.5; c.stroke(); c.restore();
}
function arrow(c, w, h, p, col = G) {
  let dx = p.x - w / 2, dy = p.y - h / 2; if (p.z <= 0) { dx = -dx || 1; dy = 0; }
  const a = Math.atan2(dy, dx), rad = Math.min(w, h) * 0.4; c.save(); c.translate(w / 2 + Math.cos(a) * rad, h / 2 + Math.sin(a) * rad); c.rotate(a);
  c.fillStyle = col; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -11); c.lineTo(-3, 0); c.lineTo(-8, 11); c.closePath(); c.stroke(); c.fill(); c.restore();
}
/** Targets stay finger-sized on touch screens. */
const R = r => Math.max(r, touch() ? 22 : 12);

// ---------------------------------------------------------------- projection
/** World point to screen pixels. */
export function project(g, p, w, h) { const [x, y, z] = toScreen(g, p, w, h); return { x, y, z, on: z > 0.05 && x >= 0 && x <= w && y >= 0 && y <= h }; }
// Cursor space is the -1..1 frame of a 16:9 view at the camera's nominal field of view.
const tanH = f => Math.tan(f * Math.PI / 360);
const curK = (g, w, h) => tanH(g.cam.fov) / tanH(viewFov(g.cam.fov, w / h));
const sx = (v, w, h, g) => w / 2 + v * (16 / 9) * (h / 2) * curK(g, w, h), sy = (v, h, w, g) => h / 2 - v * (h / 2) * curK(g, w, h);
const viewOf = g => g.btrView || { w: 900 * (g.aspect || 16 / 9), h: 900 };
/** Map an unlocked pointer (-1..1 of the real screen) into cursor space. */
export function fromPointer(g, ax, ay) { const { w, h } = viewOf(g), k = curK(g, w, h); return [ax * (w / h) / (16 / 9) / k, ay / k]; }
/** Half extents of the visible frame in cursor units. */
export const visibleX = g => fromPointer(g, 1, 0)[0];
export const visibleY = g => fromPointer(g, 0, 1)[1];
/** Cursor units per CSS pixel. */
export const perPixel = g => visibleY(g) * 2 / viewOf(g).h;

// The console fills the band between the title above and the gauge below.
function scanBox(w, h, Ly) {
  const top = Ly.clear.y, bot = Ly.clear.b;
  const hw = Math.min(w * 0.44, 560), hh = Math.min((bot - top) / 2 * 0.92, hw * 0.9);
  return { cx: w / 2, cy: (top + bot) / 2, hw, hh };
}
export function fromPointerScan(g, ax, ay) {
  const { w, h } = viewOf(g), B = scanBox(w, h, layout(w, h, g));
  return [((ax / 2 + 0.5) * w - B.cx) / B.hw, ((0.5 - ay / 2) * h - B.cy) / -B.hh];
}
/** Half width of the console in CSS pixels. */
export const scanHalf = g => { const { w, h } = viewOf(g); return scanBox(w, h, layout(w, h, g)).hw; };
/** Height of the console relative to its width. */
export const scanAspect = g => { const { w, h } = viewOf(g), B = scanBox(w, h, layout(w, h, g)); return B.hh / B.hw; };

export const D = {
  drop(c, w, h, s) {
    const col = s.phase === 'safe' ? G : s.phase === 'warn' ? AMB : RED;
    title(c, s.phase === 'watch' ? 'They are looking this way' : s.phase === 'warn' ? 'Someone is turning…' : 'Nobody is looking', s.phase === 'safe' ? `Hold ${key('interact')} to drop the phone` : 'Wait', { sub: col });
    // Docked with the instruction so the watchers stay in view.
    const u = Math.min(L.px, 18), d = room(['top', 'left', 'bottom'], u * 4.8), r = d ? claim(d, u * 4.8, u * 4.8) : { cx: w / 2, cy: L.clear.y + u * 2.6 };
    const x = r.cx, y = r.cy;
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.arc(x, y, u * 2.2, 0, 7); c.fill();
    ringGauge(c, x, y, u * 2.2, s.hold, G, 5);
    // eye: open when watched, shut when safe
    const open = s.phase === 'watch' ? 1 : s.phase === 'warn' ? 0.45 : 0.06, e = u * 1.3;
    c.strokeStyle = col; c.lineWidth = 3; c.beginPath(); c.moveTo(x - e, y); c.quadraticCurveTo(x, y - e * 1.3 * open, x + e, y); c.quadraticCurveTo(x, y + e * 1.3 * open, x - e, y); c.stroke();
    if (open > 0.3) { c.fillStyle = col; c.beginPath(); c.arc(x, y, e * 0.3 * open, 0, 7); c.fill(); }
  },
  look(c, w, h, s, g) {
    const u = L.px; let seen = null, near = Infinity;
    for (const t of s.targets) {
      if (t.done || !t.live) continue; const p = project(g, t.pos, w, h);
      if (!p.on) { if (t.must || s.guide) arrow(c, w, h, p, t.must ? G : AMB); continue; }
      const r = Math.max(u * 2.2, 30); brackets(c, p.x, p.y, r, t.must ? G : AMB); ringGauge(c, p.x, p.y, r * 0.7, t.v / s.need, G, 3);
      const d = Math.hypot(p.x - w / 2, p.y - h / 2); if (d < near && t.label?.length > 1) { near = d; seen = t; }
    }
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.beginPath(); c.arc(w / 2, h / 2, 5, 0, 7); c.fill();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(w / 2, h / 2, 3, 0, 7); c.fill();
    if (seen) title(c, seen.label, s.sub || 'Hold your gaze', { sub: seen.must ? G : AMB });
    else if (s.text) title(c, s.text, s.sub);
  },
  spoon(c, w, h, s) {
    vignette(c, w, h, '#9fd8c0', s.calm * 0.35);
    title(c, s.forcing ? 'You are trying to bend it' : s.in ? 'Let it sway' : 'Sway with the spoon', s.forcing ? 'Let go of the button' : s.in ? '' : how(`Follow the band with ${key('move')}`, 'Follow the band with the stick or by dragging'));
    gauges(c, [
      { label: 'Sway', v: (s.x + 1) / 2, band: [(s.tx - s.band + 1) / 2, (s.tx + s.band + 1) / 2] },
      { label: 'Belief', v: s.v, col: s.forcing ? RED : G, right: s.force > 0.05 ? 'FORCING' : '' },
    ], 'bottom');
  },
  hands(c, w, h, s) {
    const u = L.px, cx = w / 2, cy = L.clear.cy, len = Math.min(w * 0.24, 260), a = s.tilt * 0.32;
    vignette(c, w, h, '#000', 0.8);
    const P = k => [cx + Math.cos(a) * len * k, cy + Math.sin(a) * len * k];
    c.strokeStyle = 'rgba(255,240,220,0.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(...P(-1)); c.lineTo(...P(1)); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, 4, 0, 7); c.fill();
    const lives = [[-1, 'Morpheus', '#b8f0c8', s.l], [1, 'Neo', '#f0c890', s.r]];
    for (const [k, , col, v] of lives) {
      const [x, y] = P(k), wgt = cl(0.5 + k * s.tilt * 0.5), r = Math.min(u, w / 30, L.clear.h / 9) * (1.6 + wgt * 1.4);
      const gr = c.createRadialGradient(x, y, 0, x, y, r * 1.8); gr.addColorStop(0, col); gr.addColorStop(0.3, col + '88'); gr.addColorStop(1, col + '00');
      c.fillStyle = gr; c.beginPath(); c.arc(x, y, r * 1.8, 0, 7); c.fill();
      ringGauge(c, x, y, r, v / s.need, col, 3);
      if (v < s.need) chevron(c, x + k * (r + 14), y, 8, k < 0 ? Math.PI : 0, col);
    }
    title(c, 'One life in each hand', how(`Weigh each with ${key('move')}`, 'Tilt toward each life with the stick'));
    // Each name sits on the same side as its light.
    const pair = lives.map(([, label, col, v]) => ({ label, v: v / s.need, col }));
    const need = small() * 1.9 + barH() + small();
    if (L.left && left.left >= need && left.right >= need) { gauges(c, [pair[0]], 'left'); gauges(c, [pair[1]], 'right'); }
    else gauges(c, pair, 'bottom', true);
  },
  scan(c, w, h, s) {
    const u = L.px, B = scanBox(w, h, L), X = v => B.cx + v * B.hw, Y = v => B.cy - v * B.hh, col = s.theme === 'map' ? CY : G;
    c.fillStyle = 'rgba(0,8,6,0.88)'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(125,255,168,0.12)'; c.lineWidth = 1; c.beginPath();
    for (let i = -10; i <= 10; i++) { c.moveTo(X(i / 10), Y(1)); c.lineTo(X(i / 10), Y(-1)); c.moveTo(X(-1), Y(i / 10)); c.lineTo(X(1), Y(i / 10)); } c.stroke();
    c.strokeStyle = col; c.globalAlpha = 0.55; c.lineWidth = 2; c.beginPath();
    for (const [a, b, d, e] of s.plan) { c.moveTo(X(a), Y(b)); c.lineTo(X(d), Y(e)); } c.stroke(); c.globalAlpha = 1;
    for (const t of s.targets) {
      const x = X(t.x), y = Y(t.y);
      if (t.done) { c.fillStyle = col; c.fillRect(x - 5, y - 5, 10, 10); continue; }
      if (t !== s.cur) continue;
      const vis = Math.max(s.near, s.reveal);
      if (vis > 0.02) { c.globalAlpha = cl(vis); const pr = u * (1 + 0.3 * Math.sin(s.t * 8)); c.strokeStyle = AMB; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y - pr); c.lineTo(x + pr, y); c.lineTo(x, y + pr); c.lineTo(x - pr, y); c.closePath(); c.stroke(); c.globalAlpha = 1; }
      ringGauge(c, x, y, R(Math.max(u * 1.8, (s.r || 0) * B.hw)), s.lock, AMB, 4);
    }
    const x = X(s.x), y = Y(s.y);
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(X(-1), y); c.lineTo(X(1), y); c.moveTo(x, Y(-1)); c.lineTo(x, Y(1)); c.stroke();
    reticle(c, x, y, u * 0.8, false, '#fff');
    c.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = 0; i < h; i += 4) c.fillRect(0, i, w, 1);
    title(c, s.text, s.cur ? `${s.cur.ask}${s.targets.length > 1 ? ` (${s.n + 1}/${s.targets.length})` : ''}` : '');
    const found = s.cur && Math.max(s.near, s.reveal) > 0.5;
    gauges(c, [{ label: found ? s.cur.label : 'Signal', v: s.near, col: s.near > 0.75 ? AMB : col, right: s.near > 0.75 ? 'LOCKING' : s.near > 0.4 ? 'WARM' : 'SEARCHING' }], 'bottom');
  },
  climb(c, w, h, s) {
    const u = L.px;
    if (s.phase !== 'go') vignette(c, w, h, '#dfefff', s.phase === 'hold' ? 0.45 : 0.2 + 0.15 * Math.sin(s.t * 14));
    title(c, s.phase === 'hold' ? 'Hold still' : s.phase === 'warn' ? 'Footsteps outside' : 'Climb down',
      s.phase === 'go' ? how(`${key('move')} down to climb. Hold ${key('attack')} to hurry.`, `Pull the stick down. Hold ${key('attack')} to hurry.`) : s.phase === 'warn' ? 'Stop moving' : 'A patrol is passing',
      { sub: s.phase === 'go' ? G : AMB });
    gauges(c, [{ label: 'Noise', v: s.noise, col: s.noise > 0.7 ? RED : AMB, right: s.noise > 0.7 ? 'LOUD' : '' }, { label: 'Descent', v: s.p, right: `${Math.ceil(s.left)} m` }]);
    if (s.phase === 'go' && s.t < 6) chevron(c, w / 2 + Math.min(w * 0.22, u * 7), L.clear.cy + ((s.t * 30) % 20), u * 0.8, Math.PI / 2, G);
  },
  breath(c, w, h, s) {
    vignette(c, w, h, '#8a7c60', 0.15 + s.v * 0.45);
    title(c, s.who || 'Stifle the cough', s.v > s.hi ? `Hold ${key('interact')} to steady your breath` : s.v < s.lo ? 'Ease off' : `Hold ${key('interact')} to push it down, release to let it rise`, { sub: s.v > s.hi ? AMB : G });
    gauges(c, [{ label: 'Cough', v: s.v, band: [s.lo, s.hi], col: s.v > s.hi ? RED : INK }, { label: 'Trooper lingers', v: 1 - s.p, col: CY }]);
  },
  wall(c, w, h, s, g) {
    const u = L.px; let firing = false;
    vignette(c, w, h, '#a00', (1 - s.hp) * 0.9);
    for (const f of s.foes) {
      if (!f.alive) continue; const x = sx(f.x, w, h, g), y = sy(f.y, h, w, g), r = R(s.r * h / 2 * curK(g, w, h));
      if (f.tele > 0) {
        firing = true; brackets(c, x, y, r * 1.1, RED); ringGauge(c, x, y, r * 1.35, f.tele, RED, 6);
        // Warning mark above the target.
        const ty = y - r * 1.35 - u; c.fillStyle = RED; c.strokeStyle = '#000'; c.lineWidth = 3; c.beginPath(); c.moveTo(x, ty - u * 0.7); c.lineTo(x + u * 0.8, ty + u * 0.6); c.lineTo(x - u * 0.8, ty + u * 0.6); c.closePath(); c.stroke(); c.fill();
        c.fillStyle = '#000'; c.fillRect(x - 1.5, ty - u * 0.3, 3, u * 0.5); c.fillRect(x - 1.5, ty + u * 0.3, 3, 3);
      } else brackets(c, x, y, r, AMB);
      for (let i = 0; i < (s.max || 3); i++) { const px = x + (i - ((s.max || 3) - 1) / 2) * u * 0.9, py = y + r + u * 0.9; c.fillStyle = '#000'; c.fillRect(px - u * 0.4, py - u * 0.25, u * 0.8, u * 0.5); c.fillStyle = i < f.hp ? (f.tele > 0 ? RED : AMB) : '#444'; c.fillRect(px - u * 0.3, py - u * 0.15, u * 0.6, u * 0.3); }
    }
    const x = sx(s.x, w, h, g), y = sy(s.y, h, w, g);
    if (s.hitT > 0) { c.strokeStyle = '#fff'; c.lineWidth = 3; const k = u * 0.9; c.beginPath(); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { c.moveTo(x + a * k * 0.5, y + b * k * 0.5); c.lineTo(x + a * k, y + b * k); } c.stroke(); }
    reticle(c, x, y, u * 0.7, s.hot);
    if (s.reload > 0) ringGauge(c, x, y, u * 1.6, 1 - s.reload, AMB, 3);
    if (firing) title(c, '', 'Trooper about to fire!', { sub: RED });
    else if (s.t < 5) title(c, 'Fire through the wall', how(`Aim at the shadows. ${key('attack')} to fire.`, `Aim with the stick or drag. ${key('attack')} to fire.`));
    gauges(c, [{ label: `${s.left} trooper${s.left === 1 ? '' : 's'} left`, v: s.hp, lag: s.lag, col: s.hp < 0.35 ? RED : G, right: s.reload > 0 ? 'RELOADING' : `${s.ammo} ROUNDS`, rcol: s.reload > 0 ? AMB : INK }], 'top');
  },
  slide(c, w, h, s) {
    vignette(c, w, h, '#000', 0.7);
    if (s.t < 4) title(c, 'Drop down the shaft', how(`Steer around the cross pipes with ${key('move')}`, 'Steer around the cross pipes with the stick'));
    gauges(c, [{ label: 'Grip', v: s.hp, col: s.hp < 0.4 ? RED : '#dff', right: `${Math.max(0, Math.ceil(s.left))} m` }]);
    if (s.warn) for (let i = 0; i < 2; i++) chevron(c, w / 2 + s.warn * (Math.min(w * 0.25, L.px * 6) + i * L.px), L.clear.cy, L.px * 0.8, s.warn < 0 ? Math.PI : 0, AMB);
  },
  rifle(c, w, h, s, g) {
    const u = L.px, p = project(g, s.aim, w, h), r = R(s.r * h / 2 * curK(g, w, h));
    brackets(c, p.x, p.y, r, s.hot ? CY : 'rgba(143,211,255,0.6)');
    const x = sx(s.x, w, h, g), y = sy(s.y, h, w, g);
    reticle(c, x, y, u * 0.8, s.hot, s.hot ? CY : '#fff');
    ringGauge(c, x, y, u * 1.8, s.charge, CY, 5);
    if (s.charge > 0) { c.strokeStyle = CY; c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < 6 * s.charge; i++) { const a = i * 2.4 + s.t * 9; c.moveTo(x + Math.cos(a) * u * 2, y + Math.sin(a) * u * 2); c.lineTo(x + Math.cos(a + 0.3) * u * 2.8, y + Math.sin(a + 0.3) * u * 2.8); c.lineTo(x + Math.cos(a) * u * 3.6, y + Math.sin(a) * u * 3.6); } c.stroke(); }
    title(c, s.text, s.charge >= 1 ? 'Release to fire' : s.hot ? `Hold ${key('attack')} to charge` : how(`Aim with ${key('move', 'the stick')}`, 'Aim with the stick or drag'), { sub: CY });
  },
  pull(c, w, h, s) {
    const u = L.px, x = L.tall ? w - L.safe.r - L.pad - 16 : w * 0.8, y = L.clear.cy, len = Math.min(u * 4, L.clear.h * 0.35);
    title(c, s.text, s.v > 0.05 ? s.sub : `${s.sub} · hold ${key('interact')}`);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 6, y - len, 12, len * 2);
    c.fillStyle = s.col || RED; c.fillRect(x - 4, y + len - len * 2 * cl(s.v), 8, len * 2 * cl(s.v));
    c.fillStyle = '#fff'; c.fillRect(x - 14, y + len - len * 2 * cl(s.v) - 4, 28, 8);
    chevron(c, x, y - len - u - ((s.t * 12) % 8), u * 0.6, -Math.PI / 2, '#fff');
  },
  gaze(c, w, h, s, g) {
    const u = L.px, p = project(g, s.aim, w, h), r = R(s.r * h / 2 * curK(g, w, h));
    vignette(c, w, h, '#000', 0.5 + s.v * 0.5);
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.5; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.stroke();
    ringGauge(c, p.x, p.y, r, s.v, '#fff', 3);
    c.fillStyle = s.hot ? '#fff' : AMB; c.beginPath(); c.arc(sx(s.x, w, h, g), sy(s.y, h, w, g), u * 0.3, 0, 7); c.fill();
    title(c, s.text, s.hot ? '' : 'Hold his gaze');
  },
  stealth(c, w, h, s, g) {
    if (g.cine) return; const u = L.px;
    vignette(c, w, h, '#ff3020', s.v * 0.8);
    if (s.v <= 0.02) return;
    const col = s.v > 0.6 ? RED : AMB, H = u * 2.6, r = claim(room(['top', 'left', 'right', 'bottom'], H) || 'top', H, u * 9);
    plate(c, r.x, r.y, r.w, r.h);
    const x = r.x + H / 2 + 4, y = r.cy;
    ringGauge(c, x, y, u * 0.95, s.v, col, 4);
    text(c, s.v > 0.6 ? '!' : '?', x, y, u * 1.2, col);
    text(c, s.seen ? 'IN THE LIGHT' : 'HIDDEN', x + u * 1.5, y, small(), s.seen ? AMB : G, 'left', r.w - H - u);
    if (s.from) { const p = project(g, s.from, w, h); if (!p.on) arrow(c, w, h, p, RED); }
  },
  vitals(c, w, h, s, g) {
    const t = g.realTime - s.t0, flat = t > (s.after ?? 1.2), col = flat ? RED : CY, mid = L.clear.cy, amp = Math.min(h * 0.18, L.clear.h * 0.45);
    c.fillStyle = '#020a10'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(80,180,255,0.15)'; c.lineWidth = 1; c.beginPath(); for (let x = 0; x < w; x += 40) { c.moveTo(x, 0); c.lineTo(x, h); } for (let y = 0; y < h; y += 40) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke();
    c.strokeStyle = col; c.lineWidth = 3; c.shadowColor = col; c.shadowBlur = 12; c.beginPath();
    for (let i = 0; i <= 300; i++) { const k = i / 300, tt = t - (1 - k) * 2.5, ph = (tt * 2.2) % 1; let v = 0; if (tt < (s.after ?? 1.2)) v = ph < 0.05 ? 0.2 : ph < 0.08 ? -0.3 : ph < 0.12 ? 1 : ph < 0.16 ? -0.5 : ph < 0.4 ? 0.15 * Math.sin((ph - 0.16) * 13) : 0; const y = mid - v * amp; i ? c.lineTo(k * w, y) : c.moveTo(0, y); }
    c.stroke(); c.shadowBlur = 0;
    const px = Math.round(L.px * 1.2), r = claim('top', px * 1.6, 600);
    mono(c, px); c.fillStyle = col; c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillText(s.name || 'MOUSE', r.x, r.cy, r.w / 2);
    c.textAlign = 'right'; c.fillText(flat ? '0 BPM' : '132 BPM', r.r, r.cy, r.w / 2);
    if (flat && (t * 2 | 0) % 2) { const q = claim(room(['bottom', 'top'], px * 1.6) || 'top', px * 1.6, 600); c.textAlign = 'center'; c.fillText('NO CARRIER', q.cx, q.cy, q.w); }
  },
  dial(c, w, h, s, g) {
    const t = g.realTime - s.t0, px = small(), bw = px * 10, bh = px * 4.4;
    const r = claim(room(['right', 'bottom', 'top'], bh) || 'top', bh, bw);
    c.fillStyle = 'rgba(150,190,110,0.94)'; c.fillRect(r.x, r.y, r.w, r.h); c.strokeStyle = '#111'; c.lineWidth = 5; c.strokeRect(r.x, r.y, r.w, r.h);
    mono(c, px); c.fillStyle = '#14200c'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText((t * 2 | 0) % 2 ? 'CALLING…' : '', r.cx, r.y + r.h * 0.35, r.w - 8); c.fillText('00:0' + Math.min(9, t | 0), r.cx, r.y + r.h * 0.68, r.w - 8);
  },
};

// Each painter starts from a fresh layout and records the screen shape for pointer mapping.
for (const k in D) {
  const f = D[k];
  D[k] = (c, w, h, s, g) => {
    if (g) g.btrView = { w, h };
    cur = g; L = layout(w, h, g); left = {};
    for (const d of DOCKS) left[d] = L[d] ? L[d].h : -1;
    try { f(c, w, h, s, g); } finally { cur = null; L = null; }
  };
}
