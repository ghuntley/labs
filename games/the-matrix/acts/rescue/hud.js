// 2D overlay painters for the rescue mechanics. Called only by the browser shell.
const GREEN = '#8dffb0', DIM = 'rgba(141,255,176,0.35)', RED = '#ff6a55', AMBER = '#ffc860', INK = 'rgba(4,12,8,0.62)';
const MONO = 'ui-monospace, Menlo, Consolas, monospace';

const KEY = { attack: ['Click / J', 'X', 'Fire'], jump: ['Space', 'A', 'Jump'], interact: ['E', 'Y', 'Use'], dodge: ['C', 'B', 'Dodge'], special: ['R', 'D-pad', 'Special'], focus: ['Q', 'RT', 'Focus'], move: ['WASD', 'L stick', 'Stick'] };
export function key(g, a) {
  const k = KEY[a] || [a, a, a], d = g?.input?.device;
  return d === 'pad' || d === 'gamepad' ? k[1] : d === 'touch' ? k[2] : k[0];
}
const U = (w, h) => Math.max(13, Math.min(26, Math.round(Math.min(w, h * 1.6) / 52)));

function text(c, s, x, y, px, o = {}) {
  c.font = `${o.w || 600} ${px}px ${o.mono ? MONO : 'system-ui, sans-serif'}`; c.textAlign = o.align || 'center'; c.textBaseline = 'middle';
  c.shadowColor = 'rgba(0,0,0,0.9)'; c.shadowBlur = px * 0.4; c.fillStyle = o.color || '#eafff0'; c.fillText(s, x, y); c.shadowBlur = 0;
}
// Lowest row for a bar that stays clear of subtitles.
const low = h => h - Math.max(h * 0.2, 110);
function title(c, w, h, s, sub) {
  const u = U(w, h), y = Math.max(h * 0.1, 40);
  if (s || sub) {
    c.font = `600 ${u}px system-ui, sans-serif`; const tw = Math.max(c.measureText(sub || '').width, c.measureText(s || '').width * 1.3) + 120;
    const gr = c.createLinearGradient(w / 2 - tw / 2, 0, w / 2 + tw / 2, 0); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(0.2, 'rgba(0,0,0,0.5)'); gr.addColorStop(0.8, 'rgba(0,0,0,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    c.fillStyle = gr; c.fillRect(w / 2 - tw / 2, y - u * 1.3, tw, u * (sub ? 4 : 2.6));
  }
  if (s) text(c, s, w / 2, y, Math.round(u * 1.25), { w: 700 });
  if (sub) text(c, sub, w / 2, y + u * 1.6, u, { w: 500, color: '#cfe8d6' });
}
function bar(c, x, y, w, hgt, v, label, o = {}) {
  const u = o.u || 14;
  c.fillStyle = INK; c.fillRect(x - 3, y - 3, w + 6, hgt + 6);
  c.fillStyle = o.color || GREEN; c.fillRect(x, y, w * Math.max(0, Math.min(1, v)), hgt);
  c.strokeStyle = DIM; c.lineWidth = 1; c.strokeRect(x - 3.5, y - 3.5, w + 7, hgt + 7);
  if (label) text(c, label, x, y - u * 0.8, u, { align: 'left', mono: true, color: o.color || GREEN });
  if (o.right) text(c, o.right, x + w, y - u * 0.8, u, { align: 'right', mono: true, color: o.color || GREEN });
}
function ring(c, x, y, r, v, color = GREEN, lw = 4) {
  c.lineWidth = lw; c.strokeStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.arc(x, y, r, 0, 7); c.stroke();
  c.strokeStyle = color; c.beginPath(); c.arc(x, y, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, v))); c.stroke();
}
function brackets(c, x, y, r, color, lw = 2) {
  const k = r * 0.45; c.strokeStyle = color; c.lineWidth = lw; c.beginPath();
  for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { c.moveTo(x + sx * r, y + sy * (r - k)); c.lineTo(x + sx * r, y + sy * r); c.lineTo(x + sx * (r - k), y + sy * r); }
  c.stroke();
}
function edgeGlow(c, w, h, color, a) {
  if (a <= 0.01) return;
  const gr = c.createRadialGradient(w / 2, h / 2, Math.min(w, h) * 0.35, w / 2, h / 2, Math.max(w, h) * 0.7);
  gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, color); c.globalAlpha = Math.min(1, a); c.fillStyle = gr; c.fillRect(0, 0, w, h); c.globalAlpha = 1;
}

// Project a world point through the simulation camera to overlay pixels.
export function project(g, p, w, h) {
  const C = g.cam, f = norm(sub(C.look, C.pos));
  let r = norm(cross(f, [0, 1, 0])); let up = cross(r, f);
  if (C.roll) { const cs = Math.cos(C.roll), sn = Math.sin(C.roll); const r2 = r.map((v, i) => v * cs + up[i] * sn), u2 = up.map((v, i) => v * cs - r[i] * sn); r = r2; up = u2; }
  const d = sub(p, C.pos), z = dot(d, f); if (z < 0.05) return null;
  const t = Math.tan(C.fov * Math.PI / 360);
  return [w / 2 + (dot(d, r) / (z * t)) * h / 2, h / 2 - (dot(d, up) / (z * t)) * h / 2, z];
}
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

// ------------------------------------------------------------ Morpheus resisting
export function drawResist(c, w, h, s, g) {
  const u = U(w, h), bw = Math.min(560, w * 0.8), x0 = w / 2 - bw / 2, y = low(h) - 84;
  edgeGlow(c, w, h, 'rgba(160,20,10,0.9)', (1 - s.will) * 0.8 + (s.warn > 0 ? 0.25 : 0));
  title(c, w, h, s.label, `${key(g, 'move')} left and right to keep your mind steady`);
  c.fillStyle = INK; c.fillRect(x0 - 10, y - 46, bw + 20, 92);
  // waveform: chaotic while resisting, ordered as control slips
  const order = 1 - s.will;
  c.strokeStyle = s.inside ? GREEN : RED; c.lineWidth = 2; c.beginPath();
  for (let i = 0; i <= 120; i++) {
    const t = i / 120, ph = t * 30 + s.t * 6;
    const chaos = Math.sin(ph * 1.3) * 0.5 + Math.sin(ph * 2.9 + 1) * 0.3 + Math.sin(ph * 5.1 + s.t) * 0.2, calm = Math.sin(ph);
    const v = (chaos * (1 - order) + calm * order) * 16;
    i ? c.lineTo(x0 + t * bw, y - 18 + v) : c.moveTo(x0, y - 18 + v);
  }
  c.stroke();
  const X = v => x0 + (v * 0.5 + 0.5) * bw;
  c.fillStyle = 'rgba(255,255,255,0.08)'; c.fillRect(x0, y + 12, bw, 16);
  c.fillStyle = 'rgba(141,255,176,0.35)'; c.fillRect(X(s.band - s.width), y + 12, X(s.band + s.width) - X(s.band - s.width), 16);
  c.strokeStyle = GREEN; c.lineWidth = 1.5; c.strokeRect(X(s.band - s.width), y + 12, X(s.band + s.width) - X(s.band - s.width), 16);
  c.fillStyle = '#fff'; c.beginPath(); const mx = X(s.x); c.moveTo(mx, y + 8); c.lineTo(mx + 8, y + 20); c.lineTo(mx, y + 32); c.lineTo(mx - 8, y + 20); c.fill();
  bar(c, x0, y + 76, bw, 8, s.will, 'WILL', { u, color: s.will < 0.35 ? RED : GREEN, right: `${Math.ceil(Math.max(0, s.left))}s` });
  if (s.warn > 0) text(c, s.dir > 0 ? '◀  BRACE  ◀' : '▶  BRACE  ▶', w / 2, y - 70, Math.round(u * 1.3), { color: AMBER, w: 800 });
}

// ------------------------------------------------------------ loadout card
export function drawCard(c, w, h, s) {
  const u = U(w, h), bw = Math.min(420, w * 0.8), x = w / 2 - bw / 2, y = h * 0.14;
  c.fillStyle = 'rgba(10,14,12,0.78)'; c.fillRect(x, y, bw, u * 5);
  c.fillStyle = GREEN; c.fillRect(x, y, 4, u * 5);
  text(c, s.title, x + 20, y + u * 1.6, Math.round(u * 1.3), { align: 'left', w: 700 });
  text(c, s.sub, x + 20, y + u * 3.4, u, { align: 'left', w: 400, color: '#cfe8d6' });
}

// ------------------------------------------------------------ stunt prompt in the lobby
export function drawStunt(c, w, h, s, g) {
  const u = U(w, h);
  if (s.flash > 0) { c.globalAlpha = Math.min(1, s.flash * 2); text(c, s.flashText, w / 2, h * 0.3, Math.round(u * 1.6), { w: 800, color: '#fff' }); c.globalAlpha = 1; }
  if (!s.ready) return;
  const p = s.at && project(g, s.at, w, h);
  if (p) brackets(c, p[0], p[1], 26 + Math.sin(g.realTime * 8) * 3, AMBER, 3);
  const label = `[${key(g, 'special')}]  ${s.label}`;
  c.font = `700 ${u}px system-ui, sans-serif`; const tw = c.measureText(label).width + 36;
  c.fillStyle = INK; c.fillRect(w / 2 - tw / 2, h * 0.78 - u, tw, u * 2);
  c.fillStyle = AMBER; c.fillRect(w / 2 - tw / 2, h * 0.78 + u - 2, tw, 2);
  text(c, label, w / 2, h * 0.78, u, { w: 700, color: AMBER });
}

// ------------------------------------------------------------ arming the charge
export function drawArm(c, w, h, s, g) {
  const u = U(w, h), bw = Math.min(520, w * 0.8), x0 = w / 2 - bw / 2, y = h - 62;
  title(c, w, h, 'Arm the charge', `Press ${key(g, 'interact')} when the mercury settles in the gate`);
  c.fillStyle = 'rgba(10,12,12,0.8)'; c.fillRect(x0 - 16, y - 36, bw + 32, 90);
  text(c, s.steps.map((_, i) => (i < s.i ? '■' : '□')).join(' ') + '   ' + s.steps[Math.min(s.i, s.steps.length - 1)], w / 2, y - 17, u, { mono: true, color: '#ff8a70' });
  c.fillStyle = '#222'; c.fillRect(x0, y, bw, 22);
  c.fillStyle = 'rgba(141,255,176,0.45)'; c.fillRect(x0 + (s.gate - s.width) * bw, y, s.width * 2 * bw, 22);
  c.strokeStyle = GREEN; c.strokeRect(x0 + (s.gate - s.width) * bw, y, s.width * 2 * bw, 22);
  c.fillStyle = '#e8eef0'; c.beginPath(); c.ellipse(x0 + s.x * bw, y + 11, 12, 9, 0, 0, 7); c.fill();
  if (s.msg) text(c, s.msg, w / 2, y + 39, u, { color: s.ok ? GREEN : RED, mono: true });
}

// ------------------------------------------------------------ cable ride
export function drawRide(c, w, h, s, g) {
  const u = U(w, h);
  edgeGlow(c, w, h, 'rgba(255,120,40,0.8)', s.hurt);
  title(c, w, h, 'Ride the cable', `${key(g, 'move')} to swing clear of the falling debris`);
  for (const o of s.obs) {
    if (o.done) continue; const p = project(g, o.pos, w, h); if (!p || p[2] > 45) continue;
    const r = Math.max(10, 300 / p[2]); c.strokeStyle = o.threat ? RED : 'rgba(255,200,96,0.5)'; c.lineWidth = o.threat ? 3 : 1.5;
    c.beginPath(); c.moveTo(p[0], p[1] - r); c.lineTo(p[0] + r, p[1] + r * 0.8); c.lineTo(p[0] - r, p[1] + r * 0.8); c.closePath(); c.stroke();
  }
  const bw = Math.min(360, w * 0.6);
  bar(c, w / 2 - bw / 2, low(h), bw, 8, s.prog, 'ASCENT', { u, right: `LEVEL ${Math.round(8 + s.prog * 33)}` });
}

// ------------------------------------------------------------ dodge
export function drawDodge(c, w, h, s, g) {
  const u = U(w, h), cx = w / 2, cy = Math.min(h * 0.7, low(h) - 70);
  title(c, w, h, s.label, s.sub);
  if (s.mode === 'fire') { bar(c, cx - 150, cy, 300, 8, s.ammo, 'AMMUNITION', { u, color: s.ammo > 0 ? AMBER : RED, right: s.ammo > 0 ? '' : 'EMPTY' }); return; }
  edgeGlow(c, w, h, 'rgba(200,20,10,0.8)', s.hurt);
  if (s.cue) {
    const [dx, dy] = s.cue, r = 70;
    ring(c, cx, cy, 34, 1 - s.cueT, s.cueT > 0.55 ? GREEN : AMBER, 5);
    c.save(); c.translate(cx + dx * r, cy - dy * r); c.rotate(Math.atan2(-dy, dx));
    c.fillStyle = s.cueT > 0.55 ? GREEN : AMBER; c.beginPath(); c.moveTo(26, 0); c.lineTo(-10, -22); c.lineTo(-2, 0); c.lineTo(-10, 22); c.fill(); c.restore();
  }
  text(c, Array.from({ length: s.rounds }, (_, i) => (i < s.i ? (s.res[i] ? '◆' : '✕') : '◇')).join(' '), cx, cy + 70, u, { color: '#fff' });
}

// ------------------------------------------------------------ program search
export function drawSearch(c, w, h, s, g) {
  const u = U(w, h), pw = Math.min(760, w * 0.92), ph = Math.min(460, h * 0.58), x0 = w / 2 - pw / 2, y0 = Math.max(h * 0.2, Math.max(h * 0.1, 40) + u * 3.2);
  title(c, w, h, 'Find the B-212 flight program', `${key(g, 'move')} to browse, ${key(g, 'interact')} to load`);
  c.fillStyle = 'rgba(2,14,24,0.88)'; c.fillRect(x0, y0, pw, ph); c.strokeStyle = '#5cd6ff'; c.lineWidth = 2; c.strokeRect(x0, y0, pw, ph);
  const gw = pw * 0.6, cw = gw / s.cols, ch = (ph - 20) / s.rows;
  s.items.forEach((it, i) => {
    const x = x0 + 10 + (i % s.cols) * cw, y = y0 + 10 + Math.floor(i / s.cols) * ch, sel = i === s.i;
    c.fillStyle = sel ? (s.bad > 0 ? '#a33' : '#2a8fc0') : 'rgba(60,160,220,0.15)'; c.fillRect(x + 3, y + 3, cw - 8, ch - 8);
    if (sel) { c.strokeStyle = '#fff'; c.strokeRect(x + 3, y + 3, cw - 8, ch - 8); }
    text(c, it.code, x + cw / 2, y + ch / 2 - u * 0.5, Math.round(u * 0.9), { mono: true, color: '#dff6ff' });
    text(c, it.kind, x + cw / 2, y + ch / 2 + u * 0.7, Math.round(u * 0.65), { mono: true, w: 400, color: '#9fd8f0' });
  });
  const it = s.items[s.i], px = x0 + gw + 24, mw = pw - gw - 40;
  text(c, it.code, px, y0 + 34, Math.round(u * 1.4), { align: 'left', mono: true, color: '#bff0ff' });
  text(c, it.name, px, y0 + 34 + u * 1.8, Math.round(Math.min(u * 0.85, mw / (it.name.length * 0.62))), { align: 'left', mono: true, w: 400, color: '#9fd8f0' });
  // wireframe glyph
  const gx = px + mw / 2, gy = y0 + ph * 0.52, k = Math.min(mw, ph) * 0.3; c.strokeStyle = '#7fe0ff'; c.lineWidth = 1.5; c.beginPath();
  if (it.kind === 'ROTOR') { c.ellipse(gx, gy, k * 0.6, k * 0.32, 0, 0, 7); c.moveTo(gx + k * 0.5, gy); c.lineTo(gx + k * 1.3, gy - k * 0.15); c.moveTo(gx - k, gy - k * 0.5); c.lineTo(gx + k, gy - k * 0.5); c.moveTo(gx, gy - k * 0.5); c.lineTo(gx, gy - k * 0.3); c.moveTo(gx - k * 0.6, gy + k * 0.5); c.lineTo(gx + k * 0.6, gy + k * 0.5); }
  else if (it.kind === 'WHEEL') { c.rect(gx - k, gy - k * 0.2, k * 2, k * 0.45); c.rect(gx - k * 0.5, gy - k * 0.5, k, k * 0.3); c.moveTo(gx - k * 0.4, gy + k * 0.3); c.arc(gx - k * 0.6, gy + k * 0.3, k * 0.2, 0, 7); c.moveTo(gx + k * 0.8, gy + k * 0.3); c.arc(gx + k * 0.6, gy + k * 0.3, k * 0.2, 0, 7); }
  else if (it.kind === 'WING') { c.moveTo(gx - k, gy); c.lineTo(gx + k, gy); c.moveTo(gx, gy); c.lineTo(gx + k * 0.4, gy - k * 0.8); c.moveTo(gx, gy); c.lineTo(gx + k * 0.4, gy + k * 0.8); }
  else { c.arc(gx, gy - k * 0.5, k * 0.2, 0, 7); c.moveTo(gx, gy - k * 0.3); c.lineTo(gx, gy + k * 0.3); c.lineTo(gx - k * 0.4, gy + k * 0.8); c.moveTo(gx, gy + k * 0.3); c.lineTo(gx + k * 0.4, gy + k * 0.8); c.moveTo(gx - k * 0.6, gy - k * 0.1); c.lineTo(gx + k * 0.6, gy - k * 0.1); }
  c.stroke();
  if (s.load > 0) bar(c, px, y0 + ph - 30, mw, 10, s.load, 'UPLOAD', { u, color: '#7fe0ff' });
  else if (s.bad > 0) text(c, 'WRONG PROGRAM', px, y0 + ph - 30, u, { align: 'left', mono: true, color: RED });
}

// ------------------------------------------------------------ flight
export function drawFlight(c, w, h, s, g) {
  const u = U(w, h);
  title(c, w, h, s.label, s.sub || `${key(g, 'move')} to steer through the gates`);
  if (s.hurt) edgeGlow(c, w, h, 'rgba(255,90,30,0.8)', s.hurt);
  (s.gates || []).forEach((gt, i) => {
    if (i < s.gi || i > s.gi + 1) return;
    const p = project(g, gt, w, h); if (!p) return;
    const r = Math.max(8, (s.gateR / p[2]) * (h / 2) / Math.tan(g.cam.fov * Math.PI / 360));
    c.strokeStyle = i === s.gi ? GREEN : DIM; c.lineWidth = i === s.gi ? 3 : 1.5; c.setLineDash([r * 0.3, r * 0.12]);
    c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.stroke(); c.setLineDash([]);
    if (i === s.gi) text(c, `${Math.round(p[2])} m`, p[0], p[1] + r + u, u, { mono: true, color: GREEN });
  });
  if (s.target) {
    const p = project(g, s.target, w, h);
    if (p) { brackets(c, p[0], p[1], 40, s.locked ? GREEN : AMBER, 3); if (s.hold > 0) ring(c, p[0], p[1], 54, s.hold); }
  }
  // attitude
  const ax = Math.max(64, w * 0.07), ay = low(h) - 30;
  c.save(); c.translate(ax, ay); c.fillStyle = INK; c.beginPath(); c.arc(0, 0, 44, 0, 7); c.fill(); c.clip(); c.rotate(-(s.bank || 0));
  c.strokeStyle = GREEN; c.lineWidth = 2; c.beginPath(); c.moveTo(-50, (s.pitch || 0) * 80); c.lineTo(50, (s.pitch || 0) * 80); c.stroke(); c.restore();
  c.strokeStyle = '#fff'; c.lineWidth = 2; c.beginPath(); c.moveTo(ax - 18, ay); c.lineTo(ax - 5, ay); c.moveTo(ax + 5, ay); c.lineTo(ax + 18, ay); c.stroke();
  text(c, `ALT ${Math.round(s.alt || 0)}`, ax + 58, ay - u * 0.7, u, { align: 'left', mono: true, color: GREEN });
  text(c, `${Math.round((s.speed || 0) * 1.94)} KT`, ax + 58, ay + u * 0.7, u, { align: 'left', mono: true, color: GREEN });
  if (s.prog !== undefined) { const bw = Math.min(220, w * 0.25); bar(c, w - bw - 30, low(h), bw, 8, s.prog, s.progLabel || 'APPROACH', { u, color: s.warn ? AMBER : GREEN }); }
  if (s.warn) text(c, s.warn, w / 2, h * 0.3, Math.round(u * 1.3), { color: AMBER, w: 800 });
}

// ------------------------------------------------------------ minigun
export function drawGun(c, w, h, s, g) {
  const u = U(w, h);
  edgeGlow(c, w, h, 'rgba(220,40,20,0.8)', s.hurt);
  if (s.t < 6) title(c, w, h, 'Clear the office', `${key(g, 'move')} to aim, hold ${key(g, 'attack')} to fire. Keep off Morpheus.`);
  for (const t of s.targets) {
    if (!t.a.alive) continue; const p = project(g, t.a.chest, w, h); if (!p) continue;
    const r = Math.max(14, h * 0.6 / p[2]);
    brackets(c, p[0], p[1], r, t.tele > 0 ? RED : t.dodge > 0 ? 'rgba(200,200,255,0.6)' : AMBER, t.tele > 0 ? 3 : 2);
    c.fillStyle = INK; c.fillRect(p[0] - r, p[1] - r - 10, r * 2, 5); c.fillStyle = RED; c.fillRect(p[0] - r, p[1] - r - 10, r * 2 * Math.max(0, t.hp / t.max), 5);
    if (t.tele > 0) text(c, '!', p[0], p[1] - r - 24, Math.round(u * 1.4), { color: RED, w: 900 });
    if (t.dodge > 0) text(c, 'EVADING', p[0], p[1] + r + 12, Math.round(u * 0.75), { mono: true, color: '#ccf' });
  }
  if (s.friend) {
    const p = project(g, s.friend, w, h);
    if (p) { const r = Math.max(14, h * 0.55 / p[2]); c.strokeStyle = s.danger ? RED : GREEN; c.lineWidth = 2; c.setLineDash([5, 5]); c.beginPath(); c.arc(p[0], p[1], r, 0, 7); c.stroke(); c.setLineDash([]); text(c, s.danger ? 'CHECK FIRE' : 'MORPHEUS', p[0], p[1] + r + 12, Math.round(u * 0.8), { mono: true, color: s.danger ? RED : GREEN }); }
  }
  const p = project(g, s.aim, w, h) || [w / 2, h / 2], r = 16 + s.spin * 6;
  c.strokeStyle = s.over > 0 ? RED : s.on ? AMBER : '#fff'; c.lineWidth = 2.5; c.beginPath(); c.arc(p[0], p[1], r, 0, 7);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + s.rot; c.moveTo(p[0] + Math.cos(a) * (r - 6), p[1] + Math.sin(a) * (r - 6)); c.lineTo(p[0] + Math.cos(a) * (r + 10), p[1] + Math.sin(a) * (r + 10)); }
  c.stroke();
  if (s.hitT > 0) { c.strokeStyle = '#fff'; c.beginPath(); for (const [a, b] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { c.moveTo(p[0] + a * 8, p[1] + b * 8); c.lineTo(p[0] + a * 16, p[1] + b * 16); } c.stroke(); }
  const bw = Math.min(240, w * 0.24), y = h - Math.max(40, h * 0.08);
  bar(c, 30, y, bw, 8, s.heat, s.over > 0 ? 'OVERHEATED' : 'BARREL HEAT', { u, color: s.heat > 0.75 ? RED : AMBER });
  bar(c, 30, y - u * 2.8, bw, 8, s.hull, 'AIRFRAME', { u, color: s.hull < 0.35 ? RED : GREEN, right: `${s.targets.filter(t => t.a.alive).length} LEFT` });
}

// ------------------------------------------------------------ catch
export function drawCatch(c, w, h, s, g) {
  const u = U(w, h), k = Math.min(w, h) * 0.3, X = v => w / 2 + v * k, Y = v => h / 2 - v * k;
  title(c, w, h, 'Reach him', `${key(g, 'move')} to steer your dive onto Morpheus`);
  c.strokeStyle = s.inside ? GREEN : AMBER; c.lineWidth = 3; c.beginPath(); c.arc(X(s.tx), Y(s.ty), s.r * k, 0, 7); c.stroke();
  ring(c, X(s.tx), Y(s.ty), s.r * k + 8, s.hold, GREEN, 5);
  c.strokeStyle = '#fff'; c.lineWidth = 3; const x = X(s.x), y = Y(s.y); c.beginPath(); c.moveTo(x - 18, y); c.lineTo(x + 18, y); c.moveTo(x, y - 18); c.lineTo(x, y + 18); c.stroke();
  bar(c, 30, low(h), Math.min(220, w * 0.25), 8, 1 - s.prog, 'DISTANCE', { u, color: s.prog > 0.7 ? RED : '#cfe8d6' });
}

// ------------------------------------------------------------ rope
export function drawRope(c, w, h, s, g) {
  const u = U(w, h), bw = Math.min(360, w * 0.6), y = Math.max(h * 0.1, 40) + u * 5;
  edgeGlow(c, w, h, 'rgba(200,30,10,0.8)', 1 - s.grip * 1.6);
  title(c, w, h, s.label, s.sub);
  bar(c, w / 2 - bw / 2, y, bw, 12, s.grip, s.gripLabel || 'GRIP', { u, color: s.grip < 0.35 ? RED : GREEN });
  if (s.prog !== undefined) bar(c, w / 2 - bw / 2, y + 22, bw, 5, s.prog, '', { u, color: '#cfe8d6' });
  if (s.pull) text(c, s.pull > 0 ? '◀ ◀  LEAN' : 'LEAN  ▶ ▶', w / 2, low(h), Math.round(u * 1.3), { color: AMBER, w: 800 });
}

// ------------------------------------------------------------ breakout sprint
export function drawRun(c, w, h, s, g) {
  const u = U(w, h), cx = w / 2, cy = Math.min(h * 0.66, low(h) - 80);
  edgeGlow(c, w, h, 'rgba(200,20,10,0.8)', s.hurt);
  title(c, w, h, 'Run for the window', `Hold ${key(g, 'move')} forward, or ${key(g, 'jump')}, and sidestep the shots`);
  if (s.cue) {
    ring(c, cx, cy, 34, 1 - s.ct, RED, 5);
    c.save(); c.translate(cx + s.cue * 80, cy); c.rotate(s.cue > 0 ? 0 : Math.PI);
    c.fillStyle = GREEN; c.beginPath(); c.moveTo(30, 0); c.lineTo(-10, -24); c.lineTo(-2, 0); c.lineTo(-10, 24); c.fill(); c.restore();
  }
  bar(c, cx - 140, low(h), 280, 8, s.prog, 'WINDOW', { u });
}

// ------------------------------------------------------------ monitor insert
export function drawVitals(c, w, h, s, g) {
  const t = g.realTime - s.t0, u = U(w, h), pw = Math.min(640, w * 0.86), ph = pw * 0.5, x0 = w / 2 - pw / 2, y0 = h * 0.22;
  c.fillStyle = 'rgba(2,16,26,0.9)'; c.fillRect(x0, y0, pw, ph); c.strokeStyle = '#58c8f0'; c.lineWidth = 2; c.strokeRect(x0, y0, pw, ph);
  text(c, s.title || 'NEURAL MONITOR // CAPTAIN', x0 + 16, y0 + 22, u, { align: 'left', mono: true, color: '#9fe4ff' });
  const order = s.order ?? Math.min(1, Math.max(0, (t - 1.5) / 2));
  for (let k = 0; k < 4; k++) {
    const y = y0 + ph * (0.28 + k * 0.18); c.strokeStyle = k === 3 ? '#ff9a70' : '#6fd8ff'; c.lineWidth = 1.6; c.beginPath();
    for (let i = 0; i <= 160; i++) {
      const f = i / 160, ph2 = f * 40 + t * 5 + k;
      const chaos = Math.sin(ph2 * 1.7) * 0.4 + Math.sin(ph2 * 3.3 + k) * 0.35 + Math.sin(ph2 * 7.9) * 0.25;
      const v = (chaos * (1 - order) + Math.sin(ph2 * 0.8) * order) * ph * 0.06;
      i ? c.lineTo(x0 + 16 + f * (pw - 32), y + v) : c.moveTo(x0 + 16, y + v);
    }
    c.stroke();
  }
}
