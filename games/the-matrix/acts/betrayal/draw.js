// 2D overlays for act 3 activities and screens. Painters run only in the browser.
const G = '#7dffa8', RED = '#ff6a55', AMB = '#ffc35a', CY = '#8fd3ff', INK = '#eef6f0';
const font = (c, px, w = 600, f = '"MX Cond", "Arial Narrow", system-ui, sans-serif') => { c.font = `${w} ${Math.round(px)}px ${f}`; };
const mono = (c, px) => font(c, px, 600, '"MX Mono", ui-monospace, monospace');
const U = h => Math.max(13, h / 40);
const cl = v => (v < 0 ? 0 : v > 1 ? 1 : v);

export function label(c, text, x, y, px, col = INK, align = 'center') {
  if (!text) return; font(c, px); c.textAlign = align; c.textBaseline = 'middle';
  c.lineWidth = Math.max(3, px / 5); c.strokeStyle = 'rgba(0,0,0,0.75)'; c.lineJoin = 'round'; c.strokeText(text, x, y); c.fillStyle = col; c.fillText(text, x, y);
}
export function title(c, w, h, text, sub) {
  const u = U(h), y = Math.max(h * 0.13, 70);
  label(c, text, w / 2, y, u * 1.5);
  if (sub) label(c, sub, w / 2, y + u * 1.6, u, G);
}
/** Horizontal gauge. band [lo,hi] turns it into a zone gauge. */
export function gauge(c, w, h, i, text, v, o = {}) {
  const u = U(h), bw = Math.min(380, w * 0.56), x = w / 2 - bw / 2, y = h * 0.86 - i * u * 2.6 - (o.lift || 0), bh = u * 0.5;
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
  c.strokeStyle = col || (hot ? RED : '#fff'); c.lineWidth = 2; c.shadowColor = '#000'; c.shadowBlur = 4;
  c.beginPath(); c.arc(x, y, r, 0, 7);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + (hot ? Math.PI / 4 : 0), dx = Math.cos(a), dy = Math.sin(a); c.moveTo(x + dx * r * 0.6, y + dy * r * 0.6); c.lineTo(x + dx * r * 1.5, y + dy * r * 1.5); }
  c.stroke(); c.shadowBlur = 0;
}
export function brackets(c, x, y, r, col = G) {
  c.strokeStyle = col; c.lineWidth = 2.5; const k = r * 0.4; c.beginPath();
  for (const sx of [-1, 1]) for (const sy of [-1, 1]) { c.moveTo(x + sx * r, y + sy * (r - k)); c.lineTo(x + sx * r, y + sy * r); c.lineTo(x + sx * (r - k), y + sy * r); }
  c.stroke();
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
    title(c, w, h, s.phase === 'watch' ? 'They are looking this way' : s.phase === 'warn' ? 'Someone is turning…' : 'Nobody is looking', s.phase === 'safe' ? 'Hold to drop the phone' : 'Wait');
    const u = U(h), x = w / 2, y = h * 0.62;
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
    const u = U(h);
    vignette(c, w, h, '#9fd8c0', s.calm * 0.35);
    title(c, w, h, s.forcing ? 'You are trying to bend it' : s.in ? 'Let it sway' : 'Sway with the spoon', s.forcing ? 'Let go of the button' : s.in ? '' : 'Keep the marker inside the band');
    const lift = h * 0.06;
    gauge(c, w, h, 1, 'Sway', (s.x + 1) / 2, { band: [(s.tx - s.band + 1) / 2, (s.tx + s.band + 1) / 2], lift });
    gauge(c, w, h, 0, 'Belief', s.v, { col: s.forcing ? RED : G, right: s.force > 0.05 ? 'FORCING' : '', lift });
    // breath ring
    const r = u * (2 + 1.2 * Math.sin(s.t * 1.6)); c.strokeStyle = `rgba(200,255,230,${0.15 + s.calm * 0.3})`; c.lineWidth = 1.5; c.beginPath(); c.arc(w / 2, h / 2, r * 3, 0, 7); c.stroke();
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
    const u = U(h), S = Math.min(w * 0.9, h * 1.25), X = v => w / 2 + v * S / 2, Y = v => h / 2 - v * S * 0.32, col = s.theme === 'map' ? CY : G;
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
    title(c, w, h, s.phase === 'hold' ? 'Hold still' : s.phase === 'warn' ? 'Footsteps outside' : 'Climb down', s.phase === 'go' ? s.sub : s.phase === 'warn' ? 'Stop moving' : 'A patrol is passing');
    gauge(c, w, h, 1, 'Noise', s.noise, { col: s.noise > 0.7 ? RED : AMB, right: s.noise > 0.7 ? 'LOUD' : '' });
    gauge(c, w, h, 0, 'Descent', s.p, { right: `${Math.ceil(s.left)} m` });
    if (s.phase === 'go' && s.t < 6) { const y = h * 0.5 + ((s.t * 30) % 20); c.strokeStyle = G; c.lineWidth = 3; c.beginPath(); c.moveTo(w / 2 - u, y); c.lineTo(w / 2, y + u * 0.7); c.lineTo(w / 2 + u, y); c.stroke(); }
  },
  breath(c, w, h, s) {
    vignette(c, w, h, '#c8b890', 0.25 + s.v * 0.6);
    title(c, w, h, 'Stifle the cough', s.v > s.hi ? 'Hold to steady your breath' : s.v < s.lo ? 'Ease off' : 'Keep it in the band');
    gauge(c, w, h, 1, 'Cough', s.v, { band: [s.lo, s.hi], col: s.v > s.hi ? RED : INK });
    gauge(c, w, h, 0, 'The trooper lingers', 1 - s.p, { col: CY });
  },
  wall(c, w, h, s, g) {
    const u = U(h);
    vignette(c, w, h, '#a00', (1 - s.hp) * 0.9);
    for (const f of s.foes) {
      if (!f.alive) continue; const x = sx(f.x, w, h, g), y = sy(f.y, h, w, g), r = s.r * h / 2;
      if (f.tele > 0) { ringGauge(c, x, y, r * 1.25, f.tele, RED, 4); label(c, '!', x, y - r * 1.25 - u * 0.8, u * 1.8, RED); }
      else { c.setLineDash([4, 6]); c.strokeStyle = 'rgba(255,230,180,0.6)'; c.lineWidth = 2; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke(); c.setLineDash([]); }
    }
    if (s.hitT > 0) { c.strokeStyle = '#fff'; c.lineWidth = 3; const x = sx(s.x, w, h, g), y = sy(s.y, h, w, g), k = u * 0.9; c.beginPath(); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { c.moveTo(x + a * k * 0.5, y + b * k * 0.5); c.lineTo(x + a * k, y + b * k); } c.stroke(); }
    reticle(c, sx(s.x, w, h, g), sy(s.y, h, w, g), u * 0.7, s.hot);
    if (s.reload > 0) ringGauge(c, sx(s.x, w, h, g), sy(s.y, h, w, g), u * 1.6, 1 - s.reload, AMB, 3);
    title(c, w, h, s.t < 5 ? 'Fire through the wall' : '', s.t < 5 ? 'Aim at the shadows behind the plaster' : '');
    gauge(c, w, h, 0, 'Neo', s.hp, { lag: s.lag, col: s.hp < 0.35 ? RED : '#dff', right: `${s.reload > 0 ? 'RELOADING' : s.ammo + ' RDS'}   ${s.left} LEFT` });
  },
  slide(c, w, h, s, g) {
    vignette(c, w, h, '#000', 0.7);
    if (s.t < 4) title(c, w, h, 'Drop down the shaft', 'Steer around the cross pipes');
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
    title(c, w, h, s.text, s.charge >= 1 ? 'Release to fire' : s.hot ? 'Hold to charge' : 'Aim');
  },
  pull(c, w, h, s) {
    const u = U(h), x = w / 2, y = h * 0.6;
    title(c, w, h, s.text, s.sub);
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
    const t = g.realTime - s.t0, u = U(h), bw = u * 9, bh = u * 5, x = w / 2 - bw / 2, y = h * 0.62;
    c.fillStyle = 'rgba(150,190,110,0.92)'; c.fillRect(x, y, bw, bh); c.strokeStyle = '#111'; c.lineWidth = 6; c.strokeRect(x, y, bw, bh);
    mono(c, u); c.fillStyle = '#14200c'; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText((t * 2 | 0) % 2 ? 'CALLING…' : '', w / 2, y + bh * 0.35); c.fillText('00:0' + Math.min(9, t | 0), w / 2, y + bh * 0.68);
  },
};
