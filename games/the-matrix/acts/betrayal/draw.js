// 2D overlays for act 3 activities and screens. Painters run only in the browser.
const G = '#7dffa8', RED = '#ff6a55', AMB = '#ffc35a', CY = '#8fd3ff', INK = '#eef6f0';
const font = (c, px, w = 600, f = '"MX Cond", "Arial Narrow", system-ui, sans-serif') => { c.font = `${w} ${Math.round(px)}px ${f}`; };
const mono = (c, px) => font(c, px, 600, '"MX Mono", ui-monospace, monospace');
const U = h => Math.max(13, h / 40);
const cl = v => (v < 0 ? 0 : v > 1 ? 1 : v);

export function label(c, text, x, y, px, col = INK, align = 'center') {
  if (!text) return; font(c, px); c.textAlign = align; c.textBaseline = 'middle';
  c.lineWidth = Math.max(3, px / 4.5); c.strokeStyle = 'rgba(0,0,0,0.9)'; c.lineJoin = 'round'; c.strokeText(text, x, y); c.fillStyle = col; c.fillText(text, x, y);
}
// Title and gauges stack at the top centre, clear of hints, captions and subtitles below.
let top = 0, stack = 0, cur = null, dock = null;
/** On wide screens, move the gauges into a column at the left so the subject stays clear. */
function side(c, w, h, n) {
  if (w / h < 1.3) return;
  const u = U(h), bw = Math.min(280, w * 0.24), x = Math.max(u * 1.5, w * 0.03), y = h * 0.42;
  c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(x - u * 0.8, y - u * 0.6, bw + u * 1.6, n * u * 2.5 + u * 1.0);
  dock = { x, bw, y };
}
/** Name of the bound control, for prompts drawn on the overlay. */
const key = (a, d = '') => { const l = cur?.input?.label?.(a); return l ? `[${l}]` : d; };
const topY = h => Math.max(h * 0.1, 64);
/** Soft dark backing so text and gauges read over bright scenes. */
function plate(c, x, y, w, h, a = 0.55) {
  const gr = c.createLinearGradient(x, 0, x + w, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.15, `rgba(0,0,0,${a})`); gr.addColorStop(0.85, `rgba(0,0,0,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr; c.fillRect(x, y, w, h);
}
export function title(c, w, h, text, sub) {
  const u = U(h), y = top || topY(h);
  if (text || sub) { const pw = Math.min(w, Math.max((text || '').length * 0.8, (sub || '').length * 0.55) * u + u * 8); plate(c, w / 2 - pw / 2, y - u * 1.2, pw, u * (sub ? 3.6 : 2.4), 0.5); }
  label(c, text, w / 2, y, Math.min(u * 1.5, w / Math.max(14, (text || '').length * 0.55)));
  if (sub) label(c, sub, w / 2, y + u * 1.5, Math.min(u, w / Math.max(20, sub.length * 0.52)), G);
  stack = y + u * (sub ? 2.4 : text ? 1.2 : 0);
}
/** Horizontal gauge. band [lo,hi] turns it into a zone gauge. */
export function gauge(c, w, h, i, text, v, o = {}) {
  const u = U(h), bw = dock ? dock.bw : Math.min(380, w * 0.56), x = dock ? dock.x : w / 2 - bw / 2, y = (dock ? dock.y : stack || topY(h)) + u * 1.6 + i * u * 2.5, bh = u * 0.5;
  if (!dock) plate(c, x - u * 4, y - u * 1.6, bw + u * 8, u * 2.5, 0.5);
  label(c, text.toUpperCase(), x, y - u * 0.8, u * 0.9, o.col || INK, 'left');
  if (o.right) label(c, o.right, x + bw, y - u * 0.8, u * 0.9, o.col || INK, 'right');
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 2, y - 2, bw + 4, bh + 4);
  if (o.band) {
    const [lo, hi] = o.band; c.fillStyle = 'rgba(125,255,168,0.4)'; c.fillRect(x + bw * cl(lo), y, bw * (cl(hi) - cl(lo)), bh);
    c.fillStyle = G; c.fillRect(x + bw * cl(lo) - 1, y - 4, 2, bh + 8); c.fillRect(x + bw * cl(hi) - 1, y - 4, 2, bh + 8);
    const m = x + bw * cl(v); c.fillStyle = v >= lo && v <= hi ? '#fff' : AMB; c.beginPath(); c.moveTo(m, y - 7); c.lineTo(m + 6, y + bh / 2); c.lineTo(m, y + bh + 7); c.lineTo(m - 6, y + bh / 2); c.fill();
  } else {
    if (o.lag > v) { c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x, y, bw * cl(o.lag), bh); }
    c.fillStyle = o.col || G; c.fillRect(x, y, bw * cl(v), bh);
    if (o.mark !== undefined) { c.fillStyle = '#fff'; c.fillRect(x + bw * o.mark - 1, y - 5, 2, bh + 10); }
  }
}
export function ringGauge(c, x, y, r, v, col = G, lw = 4) {
  c.lineWidth = lw; c.strokeStyle = 'rgba(0,0,0,0.5)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
  if (v > 0) { c.strokeStyle = col; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + cl(v) * Math.PI * 2); c.stroke(); }
}
export function reticle(c, x, y, r, hot, col) {
  c.beginPath(); c.arc(x, y, r, 0, 7);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + (hot ? Math.PI / 4 : 0), dx = Math.cos(a), dy = Math.sin(a); c.moveTo(x + dx * r * 0.6, y + dy * r * 0.6); c.lineTo(x + dx * r * 1.5, y + dy * r * 1.5); }
  c.strokeStyle = 'rgba(0,0,0,0.8)'; c.lineWidth = 5; c.stroke();
  c.strokeStyle = col || (hot ? RED : '#fff'); c.lineWidth = 2.5; c.stroke();
}
export function brackets(c, x, y, r, col = G) {
  const k = r * 0.4; c.beginPath();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { c.moveTo(x + sx * r, y + sy * (r - k)); c.lineTo(x + sx * r, y + sy * r); c.lineTo(x + sx * (r - k), y + sy * r); }
  c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 5.5; c.stroke(); c.strokeStyle = col; c.lineWidth = 2.5; c.stroke();
}
export function vignette(c, w, h, col, a) {
  if (a <= 0.01) return; const gr = c.createRadialGradient(w / 2, h / 2, h * 0.3, w / 2, h / 2, Math.max(w, h) * 0.7);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, col); c.globalAlpha = cl(a); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
}
/** Project a world point to screen pixels with the simulation camera. */
export function project(g, p, w, h) {
  const C = g.cam, o = C.pos; let f = [C.look[0] - o[0], C.look[1] - o[1], C.look[2] - o[2]]; const fl = Math.hypot(...f) || 1; f = f.map(v => v / fl);
  let r = [-f[2], 0, f[0]]; const rl = Math.hypot(r[0], r[2]) || 1; r = [r[0] / rl, 0, r[2] / rl];
  const u = [r[1] * f[2] - r[2] * f[1], r[2] * f[0] - r[0] * f[2], r[0] * f[1] - r[1] * f[0]];
  const d = [p[0] - o[0], p[1] - o[1], p[2] - o[2]], z = d[0] * f[0] + d[1] * f[1] + d[2] * f[2];
  const asp = w / h, fov = asp < 1.2 ? Math.min(100, C.fov * (1 + (1.2 - asp) * 0.75)) : C.fov, t = Math.tan(fov * Math.PI / 360);
  const x = (d[0] * r[0] + d[2] * r[2]) / (z * t * asp), y = (d[0] * u[0] + d[1] * u[1] + d[2] * u[2]) / (z * t);
  return { x: (x * 0.5 + 0.5) * w, y: (0.5 - y * 0.5) * h, on: z > 0.05 && Math.abs(x) < 1 && Math.abs(y) < 1, z };
}
// Cursor space is the -1..1 frame of a 16:9 view; map it onto the real screen.
const tanH = f => Math.tan(f * Math.PI / 360);
const curK = (g, w, h) => { const a = w / h, f = g.cam.fov; return a < 1.2 ? tanH(f) / tanH(Math.min(100, f * (1 + (1.2 - a) * 0.75))) : 1; };
const sx = (v, w, h, g) => w / 2 + v * (16 / 9) * (h / 2) * curK(g, w, h), sy = (v, h, w, g) => h / 2 - v * (h / 2) * curK(g, w, h);
function arrow(c, w, h, p, col = G) {
  let dx = p.x - w / 2, dy = p.y - h / 2; if (p.z < 0) { dx = -dx || 1; dy = 0; }
  const a = Math.atan2(dy, dx), R = Math.min(w, h) * 0.4; c.save(); c.translate(w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R); c.rotate(a);
  c.fillStyle = col; c.strokeStyle = '#000'; c.lineWidth = 2; c.beginPath(); c.moveTo(16, 0); c.lineTo(-8, -11); c.lineTo(-3, 0); c.lineTo(-8, 11); c.closePath(); c.stroke(); c.fill(); c.restore();
}

export const D = {
  drop(c, w, h, s) {
    title(c, w, h, s.phase === 'watch' ? 'They are looking this way' : s.phase === 'warn' ? 'Someone is turning…' : 'Nobody is looking', s.phase === 'safe' ? `Hold ${key('interact')} to drop the phone` : 'Wait');
    const u = U(h), x = w / 2, y = stack + u * 3;
    ringGauge(c, x, y, u * 2.2, s.hold, G, 5);
    // eye: open when watched, shut when safe
    const open = s.phase === 'watch' ? 1 : s.phase === 'warn' ? 0.45 : 0.06, e = u * 1.3;
    c.strokeStyle = s.phase === 'safe' ? G : s.phase === 'warn' ? AMB : RED; c.lineWidth = 3; c.beginPath(); c.moveTo(x - e, y); c.quadraticCurveTo(x, y - e * 1.3 * open, x + e, y); c.quadraticCurveTo(x, y + e * 1.3 * open, x - e, y); c.stroke();
    if (open > 0.3) { c.fillStyle = c.strokeStyle; c.beginPath(); c.arc(x, y, e * 0.3 * open, 0, 7); c.fill(); }
  },
  look(c, w, h, s, g) {
    const u = U(h);
    for (const t of s.targets) {
      if (t.done || !t.live) continue; const p = project(g, t.pos, w, h);
      if (!p.on) { if (t.must || s.guide) arrow(c, w, h, p, t.must ? G : AMB); continue; }
      const r = u * 2.4; brackets(c, p.x, p.y, r, t.must ? G : AMB); ringGauge(c, p.x, p.y, r * 0.7, t.v / s.need, G, 3);
      label(c, t.label.toUpperCase(), p.x, p.y + r + u, u * 0.95, t.must ? G : AMB);
    }
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(w / 2, h / 2, 3, 0, 7); c.fill();
    if (s.text) title(c, w, h, s.text, s.sub);
  },
  spoon(c, w, h, s) {
    vignette(c, w, h, '#9fd8c0', s.calm * 0.35);
    title(c, w, h, s.forcing ? 'You are trying to bend it' : s.in ? 'Let it sway' : 'Sway with the spoon', s.forcing ? 'Let go of the button' : s.in ? '' : `Follow the band with ${key('move')}`);
    side(c, w, h, 2);
    gauge(c, w, h, 0, 'Sway', (s.x + 1) / 2, { band: [(s.tx - s.band + 1) / 2, (s.tx + s.band + 1) / 2] });
    gauge(c, w, h, 1, 'Belief', s.v, { col: s.forcing ? RED : G, right: s.force > 0.05 ? 'FORCING' : '' });
  },
  hands(c, w, h, s) {
    const u = U(h), cx = w / 2, cy = h * 0.6, L = Math.min(w * 0.26, 260), a = s.tilt * 0.32;
    title(c, w, h, 'One life in each hand', 'Weigh them');
    vignette(c, w, h, '#000', 0.8);
    const P = k => [cx + Math.cos(a) * L * k, cy + Math.sin(a) * L * k];
    c.strokeStyle = 'rgba(255,240,220,0.6)'; c.lineWidth = 2; c.beginPath(); c.moveTo(...P(-1)); c.lineTo(...P(1)); c.stroke();
    c.fillStyle = '#fff'; c.beginPath(); c.arc(cx, cy, 4, 0, 7); c.fill();
    [[-1, 'MORPHEUS', '#b8f0c8'], [1, 'NEO', '#f0dcb8']].forEach(([k, n, col]) => {
      const [x, y] = P(k), wgt = cl(0.5 + k * s.tilt * 0.5), r = u * (1.6 + wgt * 1.4);
      const gr = c.createRadialGradient(x, y, 0, x, y, r * 1.8); gr.addColorStop(0, col); gr.addColorStop(0.3, col + '88'); gr.addColorStop(1, col + '00');
      c.fillStyle = gr; c.beginPath(); c.arc(x, y, r * 1.8, 0, 7); c.fill();
      ringGauge(c, x, y, r, (k < 0 ? s.l : s.r) / s.need, col, 3);
      label(c, n, x, y + r + u * 1.2, u * 1.1, col);
    });
  },
  scan(c, w, h, s) {
    const u = U(h), S = Math.min(w * 0.9, h * 1.15), X = v => w / 2 + v * S / 2, Y = v => h * 0.56 - v * S * 0.32, col = s.theme === 'map' ? CY : G;
    c.fillStyle = 'rgba(0,8,6,0.86)'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(125,255,168,0.12)'; c.lineWidth = 1; c.beginPath();
    for (let i = -10; i <= 10; i++) { c.moveTo(X(i / 10), Y(-1)); c.lineTo(X(i / 10), Y(1)); c.moveTo(X(-1), Y(i / 10)); c.lineTo(X(1), Y(i / 10)); } c.stroke();
    c.strokeStyle = col; c.globalAlpha = 0.55; c.lineWidth = 2; c.beginPath();
    for (const [a, b, d, e] of s.plan) { c.moveTo(X(a), Y(b)); c.lineTo(X(d), Y(e)); } c.stroke(); c.globalAlpha = 1;
    mono(c, u * 0.8); c.fillStyle = col; c.textAlign = 'left'; c.textBaseline = 'middle';
    for (const [t, a, b] of s.tags) c.fillText(t, X(a), Y(b));
    for (const t of s.targets) {
      const x = X(t.x), y = Y(t.y);
      if (t.done) { c.fillStyle = col; c.fillRect(x - 5, y - 5, 10, 10); label(c, t.label, x, y - u * 1.3, u * 0.9, col); continue; }
      if (t !== s.cur) continue;
      const vis = Math.max(s.near, s.reveal);
      if (vis > 0.02) { c.globalAlpha = cl(vis); const pr = u * (1 + 0.3 * Math.sin(s.t * 8)); c.strokeStyle = AMB; c.lineWidth = 3; c.beginPath(); c.moveTo(x, y - pr); c.lineTo(x + pr, y); c.lineTo(x, y + pr); c.lineTo(x - pr, y); c.closePath(); c.stroke(); label(c, t.label, x, y - pr - u, u, AMB); c.globalAlpha = 1; }
      ringGauge(c, x, y, u * 1.8, s.lock, AMB, 4);
    }
    const x = X(s.x), y = Y(s.y);
    c.strokeStyle = 'rgba(255,255,255,0.25)'; c.lineWidth = 1; c.beginPath(); c.moveTo(X(-1), y); c.lineTo(X(1), y); c.moveTo(x, Y(-1)); c.lineTo(x, Y(1)); c.stroke();
    reticle(c, x, y, u * 0.8, false, '#fff');
    c.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = 0; i < h; i += 4) c.fillRect(0, i, w, 1);
    title(c, w, h, s.text, s.cur ? `${s.cur.ask}  (${s.n + 1}/${s.targets.length})` : '');
    gauge(c, w, h, 0, 'Signal', s.near, { col: s.near > 0.75 ? AMB : col, right: s.near > 0.75 ? 'LOCKING' : s.near > 0.4 ? 'WARM' : 'SEARCHING' });
  },
  climb(c, w, h, s) {
    const u = U(h);
    if (s.phase !== 'go') vignette(c, w, h, '#dfefff', s.phase === 'hold' ? 0.45 : 0.2 + 0.15 * Math.sin(s.t * 14));
    title(c, w, h, s.phase === 'hold' ? 'Hold still' : s.phase === 'warn' ? 'Footsteps outside' : 'Climb down', s.phase === 'go' ? `${key('move')} down to climb. Hold ${key('attack')} to hurry.` : s.phase === 'warn' ? 'Stop moving' : 'A patrol is passing');
    side(c, w, h, 2);
    gauge(c, w, h, 0, 'Noise', s.noise, { col: s.noise > 0.7 ? RED : AMB, right: s.noise > 0.7 ? 'LOUD' : '' });
    gauge(c, w, h, 1, 'Descent', s.p, { right: `${Math.ceil(s.left)} m` });
    if (s.phase === 'go' && s.t < 6) { const x = dock ? dock.x + dock.bw / 2 : w / 2, y = (dock ? dock.y + u * 6.6 : h * 0.5) + ((s.t * 30) % 20); c.strokeStyle = G; c.lineWidth = 3; c.beginPath(); c.moveTo(x - u, y); c.lineTo(x, y + u * 0.7); c.lineTo(x + u, y); c.stroke(); }
  },
  breath(c, w, h, s) {
    vignette(c, w, h, '#8a7c60', 0.15 + s.v * 0.45);
    title(c, w, h, s.who || 'Stifle the cough', s.v > s.hi ? `Hold ${key('interact')} to steady your breath` : s.v < s.lo ? 'Ease off' : `Hold ${key('interact')} to push it down, release to let it rise`);
    side(c, w, h, 2);
    gauge(c, w, h, 0, 'Cough', s.v, { band: [s.lo, s.hi], col: s.v > s.hi ? RED : INK });
    gauge(c, w, h, 1, 'The trooper lingers', 1 - s.p, { col: CY });
  },
  wall(c, w, h, s, g) {
    const u = U(h);
    vignette(c, w, h, '#a00', (1 - s.hp) * 0.9);
    for (const f of s.foes) {
      if (!f.alive) continue; const x = sx(f.x, w, h, g), y = sy(f.y, h, w, g), r = s.r * h / 2;
      if (f.tele > 0) { brackets(c, x, y, r * 1.1, RED); ringGauge(c, x, y, r * 1.35, f.tele, RED, 6); label(c, '! FIRING', x, y - r * 1.35 - u * 0.9, u * 1.3, RED); }
      else brackets(c, x, y, r, AMB);
      for (let i = 0; i < (s.max || 3); i++) { const px = x + (i - ((s.max || 3) - 1) / 2) * u * 0.9, py = y + r + u * 0.9; c.fillStyle = '#000'; c.fillRect(px - u * 0.4, py - u * 0.25, u * 0.8, u * 0.5); c.fillStyle = i < f.hp ? (f.tele > 0 ? RED : AMB) : '#444'; c.fillRect(px - u * 0.3, py - u * 0.15, u * 0.6, u * 0.3); }
    }
    if (s.hitT > 0) { c.strokeStyle = '#fff'; c.lineWidth = 3; const x = sx(s.x, w, h, g), y = sy(s.y, h, w, g), k = u * 0.9; c.beginPath(); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { c.moveTo(x + a * k * 0.5, y + b * k * 0.5); c.lineTo(x + a * k, y + b * k); } c.stroke(); }
    reticle(c, sx(s.x, w, h, g), sy(s.y, h, w, g), u * 0.7, s.hot);
    if (s.reload > 0) ringGauge(c, sx(s.x, w, h, g), sy(s.y, h, w, g), u * 1.6, 1 - s.reload, AMB, 3);
    if (s.reload > 0) label(c, 'RELOADING', sx(s.x, w, h, g), sy(s.y, h, w, g) + u * 2.6, u, AMB);
    if (s.t < 4) title(c, w, h, 'Fire through the wall', `Aim at the shadows. ${key('attack')} to fire.`);
    // Status sits in the corner, clear of the targets.
    const bw = Math.min(240, w * 0.4), x = u * 1.5, y = h - u * 2.2, col = s.hp < 0.35 ? RED : G;
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - u * 0.7, y - u * 3.4, bw + u * 1.4, u * 4.6);
    label(c, `${s.left} TROOPER${s.left === 1 ? '' : 'S'} LEFT`, x, y - u * 2.4, u * 1.05, AMB, 'left');
    label(c, 'NEO', x, y - u * 0.9, u, col, 'left'); label(c, s.reload > 0 ? 'RELOADING' : `${s.ammo} ROUNDS`, x + bw, y - u * 0.9, u, s.reload > 0 ? AMB : INK, 'right');
    c.fillStyle = 'rgba(255,255,255,0.15)'; c.fillRect(x, y, bw, u * 0.5);
    if (s.lag > s.hp) { c.fillStyle = 'rgba(255,255,255,0.6)'; c.fillRect(x, y, bw * cl(s.lag), u * 0.5); }
    c.fillStyle = col; c.fillRect(x, y, bw * cl(s.hp), u * 0.5);
  },
  slide(c, w, h, s, g) {
    vignette(c, w, h, '#000', 0.7);
    title(c, w, h, s.t < 4 ? 'Drop down the shaft' : '', s.t < 4 ? `Steer around the cross pipes with ${key('move')}` : '');
    side(c, w, h, 1);
    gauge(c, w, h, 0, 'Grip', s.hp, { col: s.hp < 0.4 ? RED : '#dff', right: `${Math.max(0, Math.ceil(s.left))} m` });
    if (s.warn) { const u = U(h); label(c, s.warn < 0 ? '◀◀' : '▶▶', w / 2 + s.warn * u * 6, h * 0.55, u * 2, AMB); }
  },
  rifle(c, w, h, s, g) {
    const u = U(h), p = project(g, s.aim, w, h), r = s.r * h / 2;
    brackets(c, p.x, p.y, r, s.hot ? CY : 'rgba(143,211,255,0.6)');
    const x = sx(s.x, w, h, g), y = sy(s.y, h, w, g);
    reticle(c, x, y, u * 0.8, s.hot, s.hot ? CY : '#fff');
    ringGauge(c, x, y, u * 1.8, s.charge, CY, 5);
    if (s.charge > 0) { c.strokeStyle = CY; c.lineWidth = 1.5; c.beginPath(); for (let i = 0; i < 6 * s.charge; i++) { const a = i * 2.4 + s.t * 9; c.moveTo(x + Math.cos(a) * u * 2, y + Math.sin(a) * u * 2); c.lineTo(x + Math.cos(a + 0.3) * u * 2.8, y + Math.sin(a + 0.3) * u * 2.8); c.lineTo(x + Math.cos(a) * u * 3.6, y + Math.sin(a) * u * 3.6); } c.stroke(); }
    title(c, w, h, s.text, s.charge >= 1 ? 'Release to fire' : s.hot ? `Hold ${key('attack')} to charge` : `Aim with ${key('move', 'the stick')}`);
  },
  pull(c, w, h, s) {
    const u = U(h), x = w * (w > h ? 0.8 : 0.85), y = h * 0.45;
    title(c, w, h, s.text, s.v > 0.05 ? s.sub : `${s.sub} · hold ${key('interact')}`);
    c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x - 6, y - u * 4, 12, u * 8);
    c.fillStyle = s.col || RED; c.fillRect(x - 4, y + u * 4 - u * 8 * cl(s.v), 8, u * 8 * cl(s.v));
    c.fillStyle = '#fff'; c.fillRect(x - 14, y + u * 4 - u * 8 * cl(s.v) - 4, 28, 8);
    label(c, '▲', x, y - u * 5 - ((s.t * 12) % 8), u * 1.3, '#fff');
  },
  gaze(c, w, h, s, g) {
    const u = U(h), p = project(g, s.aim, w, h), r = s.r * h / 2;
    vignette(c, w, h, '#000', 0.5 + s.v * 0.5);
    c.strokeStyle = 'rgba(255,255,255,0.35)'; c.lineWidth = 1.5; c.beginPath(); c.arc(p.x, p.y, r, 0, 7); c.stroke();
    ringGauge(c, p.x, p.y, r, s.v, '#fff', 3);
    c.fillStyle = s.hot ? '#fff' : AMB; c.beginPath(); c.arc(sx(s.x, w, h, g), sy(s.y, h, w, g), u * 0.3, 0, 7); c.fill();
    title(c, w, h, s.text, s.hot ? '' : 'Hold his gaze');
  },
  stealth(c, w, h, s, g) {
    if (g.cine) return; const u = U(h);
    vignette(c, w, h, '#ff3020', s.v * 0.8);
    if (s.v > 0.02) {
      const x = w / 2, y = h * 0.2; ringGauge(c, x, y, u * 1.3, s.v, s.v > 0.6 ? RED : AMB, 5);
      label(c, s.v > 0.6 ? '!' : '?', x, y, u * 1.6, s.v > 0.6 ? RED : AMB);
      label(c, s.seen ? 'IN THE LIGHT' : 'HIDDEN', x, y + u * 2.3, u, s.seen ? AMB : G);
      if (s.from) { const p = project(g, s.from, w, h); if (!p.on) arrow(c, w, h, p, RED); }
    }
  },
  vitals(c, w, h, s, g) {
    const t = g.realTime - s.t0, u = U(h), flat = t > (s.after ?? 1.2);
    c.fillStyle = '#020a10'; c.fillRect(0, 0, w, h);
    c.strokeStyle = 'rgba(80,180,255,0.15)'; c.lineWidth = 1; c.beginPath(); for (let x = 0; x < w; x += 40) { c.moveTo(x, 0); c.lineTo(x, h); } for (let y = 0; y < h; y += 40) { c.moveTo(0, y); c.lineTo(w, y); } c.stroke();
    c.strokeStyle = flat ? RED : CY; c.lineWidth = 3; c.shadowColor = c.strokeStyle; c.shadowBlur = 12; c.beginPath();
    for (let i = 0; i <= 300; i++) { const k = i / 300, tt = t - (1 - k) * 2.5, ph = (tt * 2.2) % 1; let v = 0; if (tt < (s.after ?? 1.2)) v = ph < 0.05 ? 0.2 : ph < 0.08 ? -0.3 : ph < 0.12 ? 1 : ph < 0.16 ? -0.5 : ph < 0.4 ? 0.15 * Math.sin((ph - 0.16) * 13) : 0; const y = h * 0.5 - v * h * 0.18; i ? c.lineTo(k * w, y) : c.moveTo(0, y); }
    c.stroke(); c.shadowBlur = 0; mono(c, u * 1.3); c.fillStyle = flat ? RED : CY; c.textAlign = 'left'; c.fillText(`${s.name || 'MOUSE'}   ${flat ? '0 BPM' : '132 BPM'}`, w * 0.08, h * 0.25);
    if (flat && (t * 2 | 0) % 2) c.fillText('NO CARRIER', w * 0.08, h * 0.72);
  },
  dial(c, w, h, s, g) {
    const t = g.realTime - s.t0, u = U(h), bw = u * 9, bh = u * 5, x = w > h ? w * 0.74 : w / 2 - bw / 2, y = w > h ? h * 0.42 : h * 0.64;
    c.fillStyle = 'rgba(150,190,110,0.92)'; c.fillRect(x, y, bw, bh); c.strokeStyle = '#111'; c.lineWidth = 6; c.strokeRect(x, y, bw, bh);
    mono(c, u); c.fillStyle = '#14200c'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText((t * 2 | 0) % 2 ? 'CALLING…' : '', x + bw / 2, y + bh * 0.35); c.fillText('00:0' + Math.min(9, t | 0), x + bw / 2, y + bh * 0.68);
  },
};

// Each painter starts from a fresh layout and records the screen shape for pointer mapping.
for (const k in D) {
  const f = D[k];
  D[k] = (c, w, h, s, g) => { top = topY(h) + (g?.ui?.timer ? 40 : 0); stack = top; dock = null; if (g) g.btrView = { w, h }; cur = g; f(c, w, h, s, g); cur = null; };
}
/** Map an unlocked pointer (-1..1 of the real screen) into cursor space. */
export function fromPointer(g, ax, ay) {
  const { w, h } = g.btrView || { w: 1600, h: 900 }, k = curK(g, w, h);
  return [ax * (w / h) / (16 / 9) / k, ay / k];
}
/** Half width of the visible frame in cursor units. */
export const visibleX = g => fromPointer(g, 1, 0)[0];
/** Pointer into the scan console's frame. */
export function fromPointerScan(g, ax, ay) {
  const { w, h } = g.btrView || { w: 1600, h: 900 }, S = Math.min(w * 0.9, h * 1.15);
  return [ax * w / S, ((0.5 - ay / 2) * h - h * 0.56) / (-S * 0.32)];
}
