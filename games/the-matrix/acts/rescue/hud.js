// 2D overlay painters for the rescue mechanics. Called only by the browser shell.
// Styled after the shell: condensed caps, thin segmented gauges, keycaps.
const GREEN = '#5dffa0', DIM = 'rgba(93,255,160,0.35)', RED = '#ff5a50', AMBER = '#ffc65c', INK = 'rgba(2,12,7,0.62)', TEXT = '#e6f5ec', MUTED = '#a9c6b5';
const MONO = '"MX Mono", ui-monospace, Menlo, Consolas, monospace', COND = '"MX Cond", "Arial Narrow", system-ui, sans-serif', BODY = '"MX Body", system-ui, sans-serif';
const TAU = Math.PI * 2, sat = v => Math.max(0, Math.min(1, v || 0));

const FALLBACK = { attack: 'LMB', jump: 'Space', interact: 'E', dodge: 'C', special: 'R', focus: 'Q', move: 'WASD' };
// Name of the control bound to an action on the device in use.
export function key(g, a) {
  const I = g?.input, l = I?.label?.(a);
  if (!l || l === 'Mouse0' || l === a) return FALLBACK[a] || a;
  return l === 'left stick' ? (I.device === 'touch' ? 'Stick' : 'L stick') : l;
}
const U = (w, h) => Math.max(13, Math.min(20, Math.round(Math.min(w, h * 1.7) / 64)));
const font = (px, o = {}) => `${o.w || (o.mono ? 700 : 600)} ${Math.round(px)}px ${o.mono ? MONO : o.body ? BODY : COND}`;

function text(c, s, x, y, px, o = {}) {
  c.font = font(px, o); c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
  if ('letterSpacing' in c) c.letterSpacing = (o.track ?? (o.mono || o.body ? 0 : 0.12)) * px + 'px';
  c.shadowColor = 'rgba(0,0,0,0.85)'; c.shadowBlur = o.flat ? 0 : Math.max(3, px * 0.35);
  c.fillStyle = o.color || TEXT; c.fillText(s, x, y); c.shadowBlur = 0;
  if ('letterSpacing' in c) c.letterSpacing = '0px';
}
// Row for a centred gauge that stays clear of subtitles.
const low = h => h - Math.max(h * 0.2, 96);
const gaugeW = (w, u) => Math.min(u * 15, w * 0.5);

// Instruction line in which {action} becomes a keycap.
function hint(c, g, s, x, y, u) {
  const parts = s.split(/(\{\w+\})/).filter(p => p.trim()).map(p => {
    const k = /^\{\w+\}$/.test(p); const t = k ? key(g, p.slice(1, -1)) : p.trim();
    c.font = k ? font(u * 0.8, { mono: true }) : font(u, { body: true, w: 500 });
    return { k, t, w: c.measureText(t).width + (k ? u * 0.8 : u * 0.3) };
  });
  const total = parts.reduce((n, p) => n + p.w + (p.k ? u * 0.4 : 0), 0);
  let px = x - total / 2;
  for (const p of parts) {
    if (p.k) {
      px += u * 0.2; const hh = u * 1.35;
      c.fillStyle = 'rgba(0,20,10,0.75)'; c.fillRect(px, y - hh / 2, p.w, hh); c.strokeStyle = GREEN; c.lineWidth = 1; c.strokeRect(px + 0.5, y - hh / 2 + 0.5, p.w - 1, hh - 1);
      text(c, p.t, px + p.w / 2, y + 0.5, u * 0.8, { mono: true, color: GREEN, flat: true }); px += p.w + u * 0.2;
    } else { text(c, p.t, px + u * 0.15, y, u, { body: true, w: 500, align: 'left', color: '#d5e8dc' }); px += p.w; }
  }
  return total;
}
function veil(c, x, y, w, h, a = 0.55) {
  const gr = c.createLinearGradient(x - w / 2, 0, x + w / 2, 0);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.25, `rgba(0,6,3,${a})`); gr.addColorStop(0.75, `rgba(0,6,3,${a})`); gr.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = gr; c.fillRect(x - w / 2, y, w, h);
}
// Objective and controls at the top. The controls fade once the player has had time to read them.
function title(c, w, h, g, s, sub, t = 0, keep = 7) {
  const u = U(w, h), y = Math.max(h * 0.075, 30), a = sub ? sat((keep + 1 - t)) : 0;
  if (!s && !a) return;
  c.font = font(u, { body: true, w: 500 }); const tw = Math.max(c.measureText(sub || '').width, c.measureText(s || '').width * 1.4) + u * 12;
  veil(c, w / 2, y - u * 1.2, tw, u * (a > 0.05 ? 3.9 : 2.4), 0.5);
  if (s) text(c, s.toUpperCase(), w / 2, y, u * 1.25, { track: 0.16 });
  if (a > 0.01) { c.globalAlpha = a; hint(c, g, sub, w / 2, y + u * 1.65, u); c.globalAlpha = 1; }
}
// Thin segmented gauge.
function bar(c, x, y, w, v, label, o = {}) {
  const u = o.u || 14, col = o.color || GREEN, n = o.seg || 16, gap = 2, sw = (w - gap * (n - 1)) / n, hh = o.h || Math.max(4, Math.round(u * 0.36)), f = sat(v) * n;
  c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(x - 2, y - 2, w + 4, hh + 4);
  for (let i = 0; i < n; i++) {
    const sx = x + i * (sw + gap); c.fillStyle = 'rgba(255,255,255,0.13)'; c.fillRect(sx, y, sw, hh);
    const k = sat(f - i); if (k > 0) { c.fillStyle = col; c.fillRect(sx, y, sw * k, hh); }
  }
  if (label) text(c, label, x, y - u * 0.75, u * 0.82, { align: 'left', color: o.lc || col, track: 0.16 });
  if (o.right) text(c, o.right, x + w, y - u * 0.75, u * 0.82, { align: 'right', color: o.lc || col, track: 0.1 });
}
// Centred gauge on a soft backing.
function gauge(c, w, h, v, label, o = {}) {
  const u = U(w, h), bw = gaugeW(w, u), y = o.y ?? low(h);
  veil(c, w / 2, y - u * 1.5, bw + u * 8, u * 2.6, 0.5);
  bar(c, w / 2 - bw / 2, y, bw, v, label, { u, ...o });
}
function arc(c, x, y, r, a0, a1, color, lw = 2) { c.lineWidth = lw; c.strokeStyle = color; c.beginPath(); c.arc(x, y, r, a0, a1); c.stroke(); }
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
function callout(c, w, y, s, u, color = AMBER) { veil(c, w / 2, y - u, u * 22, u * 2, 0.45); text(c, s, w / 2, y, u * 1.15, { color, track: 0.18 }); }

// Project a world point through the simulation camera to overlay pixels.
function basis(C, w, h) {
  const f = norm(sub(C.look, C.pos));
  let r = norm(cross(f, [0, 1, 0])); let up = cross(r, f);
  if (C.roll) { const cs = Math.cos(C.roll), sn = Math.sin(C.roll); const r2 = r.map((v, i) => v * cs + up[i] * sn), u2 = up.map((v, i) => v * cs - r[i] * sn); r = r2; up = u2; }
  const asp = w / h, fov = asp < 1.2 ? Math.min(100, C.fov * (1 + (1.2 - asp) * 0.75)) : C.fov;
  return { f, r, up, t: Math.tan(fov * Math.PI / 360) };
}
// World ray through a cursor given in -1..1 (x right, y up).
export function unproject(g, ax, ay, w, h) {
  const { f, r, up, t } = basis(g.cam, w, h), x = ax * t * w / h, y = ay * t;
  return norm([0, 1, 2].map(i => f[i] + r[i] * x + up[i] * y));
}
// Tell the simulation about the viewport and whether the mouse pointer is free to aim directly.
function report(g, s, w, h) { s.view = { w, h, free: g.input.device === 'keys' && !g.auto && typeof document !== 'undefined' && !document.pointerLockElement }; }
export function project(g, p, w, h) {
  const C = g.cam, { f, r, up, t } = basis(C, w, h);
  const d = sub(p, C.pos), z = dot(d, f); if (z < 0.05) return null;
  return [w / 2 + (dot(d, r) / (z * t)) * h / 2, h / 2 - (dot(d, up) / (z * t)) * h / 2, z];
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ------------------------------------------------------------ Morpheus resisting
export function drawResist(c, w, h, s, g) {
  const u = U(w, h), bw = Math.min(u * 20, w * 0.62), x0 = w / 2 - bw / 2, y = low(h) - u * 2.6, col = s.inside ? GREEN : RED;
  edgeGlow(c, w, h, 'rgba(160,20,10,0.9)', (1 - s.will) * 0.7 + (s.warn > 0 ? 0.2 : 0));
  title(c, w, h, g, s.label, '{move} left and right to keep your mind steady', s.t);
  veil(c, w / 2, y - u * 1.6, bw + u * 10, u * 5.2, 0.65);
  const X = v => x0 + (Math.max(-1, Math.min(1, v)) * 0.5 + 0.5) * bw;
  // waveform: chaotic while resisting, ordered as control slips
  const order = 1 - s.will, bx0 = X(s.band - s.width), bx1 = X(s.band + s.width);
  c.fillStyle = 'rgba(93,255,160,0.16)'; c.fillRect(bx0, y - u, bx1 - bx0, u * 2);
  c.fillStyle = DIM; c.fillRect(bx0, y - u, 1.5, u * 2); c.fillRect(bx1 - 1.5, y - u, 1.5, u * 2);
  c.strokeStyle = col; c.lineWidth = 1.5; c.beginPath();
  for (let i = 0; i <= 100; i++) {
    const t = i / 100, ph = t * 26 + s.t * 6, env = Math.sin(t * Math.PI);
    const chaos = Math.sin(ph * 1.3) * 0.5 + Math.sin(ph * 2.9 + 1) * 0.3 + Math.sin(ph * 5.1 + s.t) * 0.2;
    const v = (chaos * (1 - order) + Math.sin(ph) * order) * u * 0.8 * env;
    i ? c.lineTo(x0 + t * bw, y + v) : c.moveTo(x0, y + v);
  }
  c.stroke();
  const mx = X(s.x); c.fillStyle = '#fff'; c.fillRect(mx - 1, y - u * 1.1, 2, u * 2.2); diamond(c, mx, y - u * 1.1, u * 0.3, '#fff', '#fff');
  bar(c, x0, y + u * 2.7, bw, s.will, 'WILL', { u, color: s.will < 0.35 ? RED : GREEN, right: s.left > 0 ? `${Math.ceil(s.left)}s` : 'HOLD', seg: 20 });
  if (s.warn > 0) { const d = -s.dir; chevron(c, w / 2 + d * u * 4.5, y - u * 3, d > 0 ? 0 : Math.PI, u * 0.7, AMBER); callout(c, w, y - u * 3, 'BRACE', u); }
}

// ------------------------------------------------------------ loadout card
export function drawCard(c, w, h, s) {
  const u = U(w, h), x = Math.max(24, w * 0.06), y = h * 0.42;
  c.font = font(u, { body: true, w: 500 }); const bw = Math.min(w * 0.8, Math.max(u * 16, c.measureText(s.sub).width + u * 3));
  c.fillStyle = 'rgba(2,12,7,0.8)'; c.fillRect(x, y, bw, u * 4.4); c.fillStyle = GREEN; c.fillRect(x, y, 2, u * 4.4);
  text(c, s.title.toUpperCase(), x + u * 1.2, y + u * 1.5, u * 1.3, { align: 'left', color: GREEN, track: 0.14 });
  text(c, s.sub, x + u * 1.2, y + u * 3.1, u, { align: 'left', body: true, w: 500 });
}

// ------------------------------------------------------------ stunts in the lobby
// The shell shows the prompt itself; this adds the target mark and the recharge pip.
export function drawStunt(c, w, h, s, g) {
  const u = U(w, h);
  if (s.flash > 0) { c.globalAlpha = Math.min(1, s.flash * 2); callout(c, w, h * 0.3, s.flashText, u * 1.2, '#fff'); c.globalAlpha = 1; }
  const p = s.ready && s.at && project(g, s.at, w, h);
  if (p) {
    const r = u * 1.3 + Math.sin(g.realTime * 8) * 2;
    for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + g.realTime * 1.5; arc(c, p[0], p[1], r, a, a + 0.8, AMBER, 2); }
  }
}

// ------------------------------------------------------------ arming the charge
export function drawArm(c, w, h, s, g) {
  const u = U(w, h), bw = Math.min(u * 20, w * 0.6), x0 = w / 2 - bw / 2, y = h - Math.max(h * 0.12, 56), hh = u * 1.1;
  title(c, w, h, g, 'Arm the charge', 'Press {interact} when the mercury is in the gate', s.t, 99);
  veil(c, w / 2, y - u * 2.4, bw + u * 10, u * 5.6, 0.7);
  text(c, s.steps[Math.min(s.i, s.steps.length - 1)], x0, y - u * 1.2, u * 0.9, { align: 'left', color: '#ff9a80', track: 0.16 });
  s.steps.forEach((_, i) => diamond(c, x0 + bw - (s.steps.length - 1 - i) * u * 1.1 - u * 0.3, y - u * 1.2, u * 0.32, i < s.i ? GREEN : MUTED, i < s.i ? GREEN : null));
  c.fillStyle = 'rgba(0,0,0,0.6)'; c.fillRect(x0, y, bw, hh);
  c.fillStyle = 'rgba(255,255,255,0.18)'; for (let i = 0; i <= 20; i++) c.fillRect(x0 + i * bw / 20, y + hh - (i % 5 ? 3 : 6), 1, i % 5 ? 3 : 6);
  c.fillStyle = 'rgba(93,255,160,0.35)'; c.fillRect(x0 + (s.gate - s.width) * bw, y, s.width * 2 * bw, hh);
  c.fillStyle = GREEN; c.fillRect(x0 + (s.gate - s.width) * bw, y, 2, hh); c.fillRect(x0 + (s.gate + s.width) * bw - 2, y, 2, hh);
  c.strokeStyle = 'rgba(255,255,255,0.3)'; c.lineWidth = 1; c.strokeRect(x0 + 0.5, y + 0.5, bw - 1, hh - 1);
  const gr = c.createRadialGradient(x0 + s.x * bw - 2, y + hh / 2 - 2, 1, x0 + s.x * bw, y + hh / 2, hh * 0.6); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#7c8a90');
  c.fillStyle = gr; c.beginPath(); c.ellipse(x0 + s.x * bw, y + hh / 2, hh * 0.55, hh * 0.4, 0, 0, TAU); c.fill();
  if (s.msg) text(c, s.msg, w / 2, y + hh + u, u * 0.9, { color: s.ok ? GREEN : RED, track: 0.2 });
}

// ------------------------------------------------------------ cable ride
export function drawRide(c, w, h, s, g) {
  const u = U(w, h);
  edgeGlow(c, w, h, 'rgba(255,120,40,0.8)', s.hurt);
  title(c, w, h, g, 'Ride the cable', '{move} swing clear of falling debris', s.t, 5);
  for (const o of s.obs) {
    if (o.done) continue; const p = project(g, o.pos, w, h); if (!p || p[2] > 45) continue;
    const r = Math.max(u * 0.5, Math.min(u * 2, 260 / p[2]));
    if (o.threat) { diamond(c, p[0], p[1], r, RED, 'rgba(255,60,50,0.2)'); chevron(c, p[0], p[1], Math.PI / 2, r * 0.4, RED, 1); }
    else diamond(c, p[0], p[1], r * 0.6, 'rgba(255,198,92,0.5)');
  }
  gauge(c, w, h, s.prog, 'ASCENT', { right: `LEVEL ${Math.round(8 + s.prog * 33)}` });
}

// ------------------------------------------------------------ dodge and volley
export function drawDodge(c, w, h, s, g) {
  const u = U(w, h), cx = w / 2, cy = Math.min(h * 0.64, low(h) - u * 4);
  title(c, w, h, g, s.label, s.sub, s.t, 99);
  if (s.mode === 'fire') { gauge(c, w, h, s.ammo, 'AMMUNITION', { color: s.ammo > 0.25 ? AMBER : RED, right: s.ammo > 0 ? `${Math.ceil(s.ammo * 30)}` : 'EMPTY', seg: 15 }); return; }
  edgeGlow(c, w, h, 'rgba(200,20,10,0.8)', s.hurt);
  if (s.cue) {
    const [dx, dy] = s.cue, col = s.cueT > 0.5 ? GREEN : AMBER, r = u * 1.7;
    disc(c, cx, cy, r); ring(c, cx, cy, r, 1 - s.cueT / 1.4, col, 3);
    chevron(c, cx, cy, Math.atan2(-dy, dx), u * 0.9, col);
  }
  for (let i = 0; i < s.rounds; i++) { const x = cx + (i - (s.rounds - 1) / 2) * u * 1.3, done = i < s.i, col = !done ? MUTED : s.res[i] ? GREEN : RED; diamond(c, x, cy + u * 3, u * 0.32, col, done ? col : 'rgba(0,0,0,0.4)'); }
}

// ------------------------------------------------------------ program search
export function searchLayout(w, h, s) {
  const u = U(w, h), pw = Math.min(u * 40, w * 0.9), ph = Math.min(pw * 0.56, h * 0.56), x0 = w / 2 - pw / 2, y0 = Math.max(h * 0.2, Math.max(h * 0.075, 30) + u * 3.4);
  const gw = pw * 0.62, cw = gw / s.cols, ch = (ph - 16) / s.rows;
  return { u, pw, ph, x0, y0, gw, cw, ch };
}
export function drawSearch(c, w, h, s, g) {
  const { u, pw, ph, x0, y0, gw, cw, ch } = searchLayout(w, h, s), CY = '#7fe0ff';
  report(g, s, w, h);
  title(c, w, h, g, 'Find the B-212 flight program', '{move} browse · {interact} load', s.t, 99);
  c.fillStyle = 'rgba(2,14,24,0.86)'; c.fillRect(x0, y0, pw, ph); c.strokeStyle = 'rgba(92,214,255,0.6)'; c.lineWidth = 1; c.strokeRect(x0 + 0.5, y0 + 0.5, pw - 1, ph - 1);
  s.items.forEach((it, i) => {
    const x = x0 + 8 + (i % s.cols) * cw, y = y0 + 8 + Math.floor(i / s.cols) * ch, sel = i === s.i, fs = Math.min(u * 0.8, cw / 4.6);
    c.fillStyle = sel ? (s.bad > 0 ? '#a33' : '#2a8fc0') : 'rgba(60,160,220,0.13)'; c.fillRect(x + 2, y + 2, cw - 4, ch - 4);
    if (sel) { c.strokeStyle = '#fff'; c.strokeRect(x + 2.5, y + 2.5, cw - 5, ch - 5); }
    text(c, it.code, x + cw / 2, y + ch / 2 - fs * 0.55, fs, { mono: true, color: '#dff6ff', flat: true });
    text(c, it.kind, x + cw / 2, y + ch / 2 + fs * 0.75, fs * 0.75, { mono: true, w: 400, color: '#9fd8f0', flat: true });
  });
  const it = s.items[s.i], px = x0 + gw + 20, mw = pw - gw - 34;
  text(c, it.code, px, y0 + u * 1.8, u * 1.4, { align: 'left', mono: true, color: '#bff0ff', flat: true });
  text(c, it.name, px, y0 + u * 3.4, Math.min(u * 0.8, mw / (it.name.length * 0.62)), { align: 'left', mono: true, w: 400, color: '#9fd8f0', flat: true });
  const gx = px + mw / 2, gy = y0 + ph * 0.55, k = Math.min(mw, ph) * 0.28; c.strokeStyle = CY; c.lineWidth = 1.5; c.beginPath();
  if (it.kind === 'ROTOR') { c.ellipse(gx, gy, k * 0.6, k * 0.32, 0, 0, 7); c.moveTo(gx + k * 0.5, gy); c.lineTo(gx + k * 1.3, gy - k * 0.15); c.moveTo(gx - k, gy - k * 0.5); c.lineTo(gx + k, gy - k * 0.5); c.moveTo(gx, gy - k * 0.5); c.lineTo(gx, gy - k * 0.3); c.moveTo(gx - k * 0.6, gy + k * 0.5); c.lineTo(gx + k * 0.6, gy + k * 0.5); }
  else if (it.kind === 'WHEEL') { c.rect(gx - k, gy - k * 0.2, k * 2, k * 0.45); c.rect(gx - k * 0.5, gy - k * 0.5, k, k * 0.3); c.moveTo(gx - k * 0.4, gy + k * 0.3); c.arc(gx - k * 0.6, gy + k * 0.3, k * 0.2, 0, 7); c.moveTo(gx + k * 0.8, gy + k * 0.3); c.arc(gx + k * 0.6, gy + k * 0.3, k * 0.2, 0, 7); }
  else if (it.kind === 'WING') { c.moveTo(gx - k, gy); c.lineTo(gx + k, gy); c.moveTo(gx, gy); c.lineTo(gx + k * 0.4, gy - k * 0.8); c.moveTo(gx, gy); c.lineTo(gx + k * 0.4, gy + k * 0.8); }
  else { c.arc(gx, gy - k * 0.5, k * 0.2, 0, 7); c.moveTo(gx, gy - k * 0.3); c.lineTo(gx, gy + k * 0.3); c.lineTo(gx - k * 0.4, gy + k * 0.8); c.moveTo(gx, gy + k * 0.3); c.lineTo(gx + k * 0.4, gy + k * 0.8); c.moveTo(gx - k * 0.6, gy - k * 0.1); c.lineTo(gx + k * 0.6, gy - k * 0.1); }
  c.stroke();
  if (s.load > 0) bar(c, px, y0 + ph - u * 1.4, mw, s.load, 'UPLOAD', { u, color: CY, seg: 12 });
  else if (s.bad > 0) text(c, 'WRONG PROGRAM', px, y0 + ph - u * 1.4, u * 0.85, { align: 'left', color: RED });
}

// ------------------------------------------------------------ flight
export function drawFlight(c, w, h, s, g) {
  const u = U(w, h);
  title(c, w, h, g, s.label, s.sub || '{move} steer through the gates', s.t, 6);
  if (s.hurt) edgeGlow(c, w, h, 'rgba(255,90,30,0.8)', s.hurt);
  (s.gates || []).forEach((gt, i) => {
    if (i < s.gi || i > s.gi + 1) return;
    const p = project(g, gt, w, h); if (!p) return;
    const r = Math.max(8, (s.gateR / p[2]) * (h / 2) / Math.tan(g.cam.fov * Math.PI / 360));
    if (i > s.gi) { arc(c, p[0], p[1], r, 0, TAU, 'rgba(93,255,160,0.25)', 1); return; }
    for (let k = 0; k < 4; k++) { const a = k * TAU / 4 + s.t * 0.6; arc(c, p[0], p[1], r, a + 0.2, a + TAU / 4 - 0.2, 'rgba(0,0,0,0.35)', 4); arc(c, p[0], p[1], r, a + 0.2, a + TAU / 4 - 0.2, GREEN, 2); }
    text(c, `${Math.round(p[2])} M`, p[0], p[1] + r + u, u * 0.8, { color: GREEN });
  });
  if (s.target) {
    const p = project(g, s.target, w, h);
    if (p) { const col = s.locked ? GREEN : AMBER, r = u * 2; diamond(c, p[0], p[1], r, col, 'rgba(0,0,0,0.15)'); diamond(c, p[0], p[1], u * 0.3, col, col); if (s.hold > 0) ring(c, p[0], p[1], r + u * 0.6, s.hold, GREEN, 3); }
  }
  // compact instrument cluster, bottom left (top left on touch, where the stick lives)
  const touch = g.input.device === 'touch', R = u * 1.7, ax = u * 1.6 + R, ay = touch ? u * 7 : h - u * 1.8 - R;
  c.fillStyle = INK; c.fillRect(ax - R - u * 0.6, ay - R - u * 0.6, R * 2 + u * 8.4, R * 2 + u * 1.2);
  c.fillStyle = GREEN; c.fillRect(ax - R - u * 0.6, ay - R - u * 0.6, 2, R * 2 + u * 1.2);
  c.save(); c.translate(ax, ay); c.beginPath(); c.arc(0, 0, R, 0, TAU); c.clip(); c.rotate(-(s.bank || 0));
  const hz = (s.pitch || 0) * R * 1.6; c.fillStyle = 'rgba(93,255,160,0.12)'; c.fillRect(-R * 2, hz, R * 4, R * 3);
  c.strokeStyle = GREEN; c.lineWidth = 1.5; c.beginPath(); c.moveTo(-R * 2, hz); c.lineTo(R * 2, hz); c.stroke(); c.restore();
  arc(c, ax, ay, R, 0, TAU, DIM, 1);
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(ax - R * 0.5, ay); c.lineTo(ax - R * 0.15, ay); c.moveTo(ax + R * 0.15, ay); c.lineTo(ax + R * 0.5, ay); c.stroke();
  const tx = ax + R + u * 0.8;
  text(c, 'ALT', tx, ay - R * 0.62, u * 0.72, { align: 'left', color: MUTED }); text(c, `${Math.round(s.alt || 0)}`, tx + u * 6, ay - R * 0.62, u * 0.85, { align: 'right', mono: true, color: GREEN });
  text(c, 'KT', tx, ay, u * 0.72, { align: 'left', color: MUTED }); text(c, `${Math.round((s.speed || 0) * 1.94)}`, tx + u * 6, ay, u * 0.85, { align: 'right', mono: true, color: GREEN });
  if (s.prog !== undefined) bar(c, tx, ay + R * 0.55, u * 6, s.prog, '', { u, h: 3, seg: 10, color: s.warn ? AMBER : GREEN });
  if (s.warn) { const d = s.gustDir > 0 ? -1 : 1; callout(c, w, h * 0.27, s.warn, u); chevron(c, w / 2 + d * u * 8, h * 0.27, d > 0 ? 0 : Math.PI, u * 0.8, AMBER, 3); }
}

// ------------------------------------------------------------ minigun
export function drawGun(c, w, h, s, g) {
  const u = U(w, h); report(g, s, w, h);
  edgeGlow(c, w, h, 'rgba(220,40,20,0.8)', s.hurt * 0.8);
  title(c, w, h, g, s.t < 6 ? 'Clear the office' : '', '{move} aim · hold {attack} to fire · keep off Morpheus', s.t, 6);
  for (const t of s.targets) {
    if (!t.a.alive) continue;
    const p = project(g, [t.a.pos[0], t.a.pos[1] + 2.15, t.a.pos[2]], w, h); if (!p) continue;
    const hot = t === s.over_t || t.tele > 0, hurtK = t.hp / t.max;
    if (t.tele > 0) {
      // a closing ring on the shooter about to fire
      const q = project(g, t.a.chest, w, h), k = sat(t.tele / 0.8);
      if (q) { arc(c, q[0], q[1], u * (1.0 + k * 1.2), 0, TAU, 'rgba(255,90,80,0.85)', 1.5); }
      text(c, '!', p[0], p[1] - u * 0.9, u * 1.3, { color: RED });
    }
    const col = t.tele > 0 ? RED : t.dodge > 0 ? 'rgba(210,220,255,0.7)' : hot ? AMBER : 'rgba(255,198,92,0.75)';
    chevron(c, p[0], p[1], Math.PI / 2, u * 0.42, col, 1);
    if (hurtK < 1 || hot) {
      const bw = u * 2.6; c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(p[0] - bw / 2 - 1, p[1] - u * 0.75 - 1, bw + 2, 5);
      c.fillStyle = t.tele > 0 ? RED : AMBER; c.fillRect(p[0] - bw / 2, p[1] - u * 0.75, bw * sat(hurtK), 3);
    }
  }
  if (s.friend) {
    const p = project(g, [s.friend[0], s.friend[1] + 0.75, s.friend[2]], w, h);
    if (p) {
      const col = s.danger ? RED : GREEN;
      diamond(c, p[0], p[1], u * 0.4, col, s.danger ? RED : 'rgba(0,40,20,0.6)');
      if (s.danger || s.t < 5) text(c, s.danger ? 'CHECK FIRE' : 'MORPHEUS', p[0], p[1] - u * 1.2, u * (s.danger ? 1 : 0.75), { color: col });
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
  if (s.over > 0) text(c, 'OVERHEATED', p[0], p[1] + r * 1.7 + u, u * 0.85, { color: RED });
  if (s.hitT > 0) { c.strokeStyle = '#fff'; c.lineWidth = 1.5; c.beginPath(); for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { c.moveTo(p[0] + a * r * 0.9, p[1] + b * r * 0.9); c.lineTo(p[0] + a * r * 1.4, p[1] + b * r * 1.4); } c.stroke(); }
  const touch = g.input.device === 'touch', bw = u * 10, x = u * 1.6, y = touch ? u * 7 : h - u * 2;
  c.fillStyle = INK; c.fillRect(x - u * 0.7, y - u * 1.7, bw + u * 1.4, u * 2.8); c.fillStyle = GREEN; c.fillRect(x - u * 0.7, y - u * 1.7, 2, u * 2.8);
  bar(c, x, y, bw, s.hull, 'AIRFRAME', { u, seg: 12, color: s.hull < 0.35 ? RED : GREEN, right: `${s.targets.filter(t => t.a.alive).length} LEFT`, lc: s.hull < 0.35 ? RED : TEXT });
}

// ------------------------------------------------------------ catch
export function drawCatch(c, w, h, s, g) {
  report(g, s, w, h);
  const u = U(w, h), k = Math.min(w, h) * 0.3, X = v => w / 2 + v * k, Y = v => h / 2 - v * k, col = s.inside ? GREEN : AMBER;
  title(c, w, h, g, 'Reach him', '{move} steer your dive onto Morpheus', s.t, 99);
  const tx = X(s.tx), ty = Y(s.ty), r = s.r * k;
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + s.t; arc(c, tx, ty, r, a + 0.25, a + TAU / 4 - 0.25, 'rgba(0,0,0,0.4)', 4); arc(c, tx, ty, r, a + 0.25, a + TAU / 4 - 0.25, col, 2); }
  if (s.hold > 0) ring(c, tx, ty, r + 6, s.hold, GREEN, 3);
  diamond(c, X(s.x), Y(s.y), u * 0.6, '#fff', 'rgba(255,255,255,0.25)');
  gauge(c, w, h, 1 - s.prog, 'DISTANCE', { color: s.prog > 0.7 ? RED : TEXT });
}

// ------------------------------------------------------------ rope and other strain
export function drawRope(c, w, h, s, g) {
  const u = U(w, h), x = w * (s.side || 0.5), y = Math.min(h * 0.72, low(h) - u * 1.5), r = u * 2;
  const col = s.fill ? GREEN : s.grip < 0.35 ? RED : s.grip < 0.6 ? AMBER : GREEN;
  if (!s.fill) edgeGlow(c, w, h, 'rgba(200,30,10,0.8)', 1 - s.grip * 1.8);
  title(c, w, h, g, s.label, s.sub, s.t, 99);
  const pulse = s.pulse ? 1 + s.pulse * 0.08 : 1;
  disc(c, x, y, r + 3, 0.6);
  ring(c, x, y, r * pulse, s.grip, col, Math.max(3, u * 0.3));
  if (s.prog !== undefined) arc(c, x, y, r + u * 0.6, -Math.PI / 2, -Math.PI / 2 + TAU * sat(s.prog), 'rgba(230,245,236,0.7)', 1.5);
  const k = key(g, 'interact'); text(c, k, x, y - u * 0.3, Math.min(u * 1.2, r * 2.6 / Math.max(2, k.length)), { mono: true, color: '#fff' });
  text(c, s.gripLabel || 'GRIP', x, y + u * 0.85, u * 0.62, { color: col, track: 0.1 });
  if (s.pull) { const d = -s.pull; chevron(c, x + d * (r + u * 2.6), y, d > 0 ? 0 : Math.PI, u, AMBER, 3); text(c, 'LEAN', x + d * (r + u * 2.6), y + u * 1.8, u * 0.85, { color: AMBER }); }
}

// ------------------------------------------------------------ breakout sprint
export function drawRun(c, w, h, s, g) {
  const u = U(w, h), cx = w / 2, cy = Math.min(h * 0.6, low(h) - u * 4);
  edgeGlow(c, w, h, 'rgba(200,20,10,0.8)', s.hurt);
  title(c, w, h, g, 'Run for the window', 'Hold {move} forward or {jump} · sidestep the shots', s.t, 99);
  if (s.cue) { const r = u * 1.7; disc(c, cx, cy, r); ring(c, cx, cy, r, 1 - s.ct, RED, 3); chevron(c, cx, cy, s.cue > 0 ? 0 : Math.PI, u * 0.9, GREEN); }
  gauge(c, w, h, s.prog, 'WINDOW');
}

// ------------------------------------------------------------ monitor insert
export function drawVitals(c, w, h, s, g) {
  const t = g.realTime - s.t0, u = U(w, h), pw = Math.min(u * 32, w * 0.8), ph = pw * 0.5, x0 = w / 2 - pw / 2, y0 = h * 0.24;
  c.fillStyle = 'rgba(2,16,26,0.88)'; c.fillRect(x0, y0, pw, ph); c.strokeStyle = 'rgba(88,200,240,0.7)'; c.lineWidth = 1; c.strokeRect(x0 + 0.5, y0 + 0.5, pw - 1, ph - 1);
  c.fillStyle = 'rgba(88,200,240,0.08)'; for (let i = 1; i < 16; i++) c.fillRect(x0 + i * pw / 16, y0, 1, ph); for (let i = 1; i < 8; i++) c.fillRect(x0, y0 + i * ph / 8, pw, 1);
  text(c, s.title || 'NEURAL MONITOR // CAPTAIN', x0 + 14, y0 + u * 1.2, u * 0.8, { align: 'left', mono: true, color: '#9fe4ff', flat: true });
  const order = s.order ?? sat((t - 1.5) / 2);
  for (let k = 0; k < 4; k++) {
    const y = y0 + ph * (0.3 + k * 0.18); c.strokeStyle = k === 3 ? '#ff9a70' : '#6fd8ff'; c.lineWidth = 1.5; c.beginPath();
    for (let i = 0; i <= 160; i++) {
      const f = i / 160, ph2 = f * 40 + t * 5 + k;
      const chaos = Math.sin(ph2 * 1.7) * 0.4 + Math.sin(ph2 * 3.3 + k) * 0.35 + Math.sin(ph2 * 7.9) * 0.25;
      const v = (chaos * (1 - order) + Math.sin(ph2 * 0.8) * order) * ph * 0.06;
      i ? c.lineTo(x0 + 14 + f * (pw - 28), y + v) : c.moveTo(x0 + 14, y + v);
    }
    c.stroke();
  }
}
