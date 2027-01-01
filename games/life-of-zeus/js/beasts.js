// Monsters, colossi and the things Zeus breaks, eats or hides behind.
// Local space: origin at the feet (or centre where noted), y down, facing +x.
import { TAU, clamp, lerp, hash } from './util.js';
import { INK, dark, light, mix, rgba, lin, rad, limb, blob, poly, circle, ellipse, line, glow, puff, star, keraunos, rrect, strokePts } from './paint.js';

export function ink(c, fn, fill, F, lw = 4) {
  fn();
  if (F) { c.fillStyle = F; c.fill(); return; }
  c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = lw; c.stroke(); c.fillStyle = fill; c.fill();
}
function eye(c, x, y, r, col, F, slant = 0.3) {
  if (F) return;
  glow(c, x, y, r * 4, col, 0.7);
  c.save(); c.translate(x, y); c.rotate(slant); ellipse(c, 0, 0, r * 1.3, r * 0.75, col); ellipse(c, r * 0.2, 0, r * 0.6, r * 0.4, '#fff'); c.restore();
}
// A tapering tube through points.
export function tube(c, pts, r0, r1, fill, F, lw = 4, belly) {
  const n = pts.length, L = [], R = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
    const nx = -(b[1] - a[1]) / d, ny = (b[0] - a[0]) / d, r = lerp(r0, r1, i / (n - 1));
    L.push(pts[i][0] + nx * r, pts[i][1] + ny * r); R.unshift(pts[i][0] - nx * r, pts[i][1] - ny * r);
  }
  const all = [...L, ...R];
  ink(c, () => blob(c, all, null, 0.8), fill, F, lw);
  if (belly && !F) {
    c.save(); blob(c, all, null, 0.8); c.clip();
    c.strokeStyle = belly; c.lineWidth = r0 * 0.9; c.lineCap = 'round'; c.beginPath();
    for (let i = 0; i < R.length; i += 2) c.lineTo(R[i], R[i + 1]); c.stroke(); c.restore();
  }
  return all;
}
const bez = (x0, y0, x1, y1, x2, y2, x3, y3, n = 12) => { const o = []; for (let i = 0; i <= n; i++) { const t = i / n, u = 1 - t; o.push([u * u * u * x0 + 3 * u * u * t * x1 + 3 * u * t * t * x2 + t * t * t * x3, u * u * u * y0 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y3]); } return o; };

// ---------------------------------------------------------------- small foes
export function drawImp(c, f, F) {
  const t = f.t, wind = f.state === 'wind', hop = f.state === 'move' ? Math.abs(Math.sin(t * 12)) * 8 : 0;
  c.save(); c.translate(0, -hop); if (wind) c.scale(1.2, 0.8); if (f.state === 'attack') c.scale(1.25, 0.85);
  const col = '#3a2a5a';
  tube(c, bez(-14, -18, -34, -14, -36, -40, -46 + Math.sin(t * 8) * 5, -40, 6), 5, 2, col, F, 3);
  poly(c, [-50 + Math.sin(t * 8) * 5, -48, -40, -40, -52, -34], F || col);
  for (const s of [-1, 1]) ink(c, () => poly(c, [s * 8 - 6 + 4, -44, s * 16 + 4, -68, s * 14 + 8, -40]), '#d8c8e8', F, 3);
  ink(c, () => ellipse(c, -10, -5, 9, 6), dark(col, 0.3), F, 3); ink(c, () => ellipse(c, 12, -5, 9, 6), dark(col, 0.3), F, 3);
  ink(c, () => blob(c, [-22, -14, -18, -40, 2, -52, 22, -40, 24, -16, 4, -6]), col, F);
  if (!F) { ellipse(c, 6, -18, 12, 9, '#5a4480'); ellipse(c, -6, -40, 8, 4, '#6a5490', -0.4); }
  eye(c, 6, -32, 4.5, '#ffcf4a', F, 0.35); eye(c, 18, -32, 3.5, '#ffcf4a', F, -0.35);
  if (!F) { poly(c, [6, -22, 22, -23, 18, wind ? -12 : -17, 10, wind ? -13 : -18], '#fff4e0'); }
  c.restore();
}
export function drawShade(c, f, F, tint = '#2a2040', eyeCol = '#ff5a6a') {
  const t = f.t, wind = f.state === 'wind' ? clamp(f.st / 0.5, 0, 1) : 0, atk = f.state === 'attack';
  c.save(); c.rotate(atk ? 0.5 : -wind * 0.25 + 0.1); c.scale(1 + wind * 0.1, 1 - wind * 0.15);
  const pts = []; const n = 7;
  for (let i = 0; i <= n; i++) { const u = i / n; pts.push(lerp(26, -34, u) - 10, -6 - (i % 2) * 16 + Math.sin(t * 9 + i) * 5); }
  const body = [10, -100, 28, -84, 30, -56, 28, -30, ...pts, -30, -50, -14, -88];
  if (!F) glow(c, 0, -55, 80, eyeCol, 0.12 + wind * 0.3);
  // claws
  const reach = atk ? 30 : -wind * 14;
  tube(c, [[0, -66], [22, -56 + Math.sin(t * 5) * 4], [40 + reach, -62 - wind * 20]], 8, 4, dark(tint, 0.3), F, 3);
  ink(c, () => blob(c, body, null, 0.7), tint, F);
  if (!F) { c.strokeStyle = rgba(eyeCol, 0.35); c.lineWidth = 2.5; c.beginPath(); c.moveTo(12, -97); c.quadraticCurveTo(30, -84, 28, -50); c.stroke(); ellipse(c, 14, -76, 13, 15, '#0a0610'); }
  eye(c, 10, -78, 3.6, eyeCol, F, 0.4); eye(c, 21, -78, 3, eyeCol, F, -0.4);
  tube(c, [[-6, -60], [14, -44 + Math.cos(t * 5) * 4], [38 + reach, -48 - wind * 26]], 9, 4, light(tint, 0.08), F, 3);
  for (let i = -1; i <= 1; i++) line(c, 38 + reach, -48 - wind * 26, 50 + reach, -48 - wind * 26 + i * 7, F || '#d8d0e8', 2.5);
  c.restore();
}
function wing(c, x, y, s, flap, col, F, feathers = 5) {
  c.save(); c.translate(x, y); c.rotate(-0.6 + flap * 0.9); c.scale(s, s);
  const pts = [0, 0, -20, -50, -60, -78];
  for (let i = 0; i < feathers; i++) { const u = i / (feathers - 1); pts.push(lerp(-96, -30, u), lerp(-62, 6, u) + 8, lerp(-78, -22, u) + 6, lerp(-52, 0, u) - 4); }
  ink(c, () => poly(c, pts), col, F, 3.5);
  if (!F) { poly(c, [0, 0, -20, -50, -60, -78, -56, -50, -24, -14], light(col, 0.18)); }
  c.restore();
}
export function drawHarpy(c, f, F) {
  const t = f.t, atk = f.state === 'attack', wind = f.state === 'wind';
  const flap = atk ? -0.6 : Math.sin(t * (wind ? 22 : 13));
  c.save(); c.translate(0, -35); if (atk) c.rotate(0.6); if (wind) c.rotate(-0.3);
  wing(c, 4, -8, 0.85, flap * 0.9 + 0.2, '#5a3a4a', F);
  // talons
  for (const o of [-6, 8]) { limb(c, o, 10, o + (atk ? 22 : 6), 30, 5, 3, F || '#d8a040'); for (let i = -1; i <= 1; i++) line(c, o + (atk ? 22 : 6), 30, o + (atk ? 32 : 14), 36 + i * 5, F || INK, 2.5); }
  ink(c, () => poly(c, [-14, 0, -52, 6, -46, 16, -54, 24, -12, 16]), '#7a4a5a', F, 3);
  ink(c, () => ellipse(c, 0, 4, 24, 17, null, -0.3), '#9a5a5a', F);
  if (!F) ellipse(c, 8, 8, 13, 9, '#d8a888', -0.3);
  // head
  ink(c, () => blob(c, [10, -30, 26, -36, 36, -22, 20, -6, -6, -8, -14, -20]), '#2a1a2a', F, 3);
  ink(c, () => circle(c, 24, -20, 12), '#e0b098', F, 3);
  if (!F) { blob(c, [10, -22, 16, -34, 32, -32, 34, -26, 20, -26, 16, -12], '#2a1a2a'); eye(c, 29, -22, 2.6, '#ff4a4a', F); line(c, 28, -13, 34, -14, '#8a1a2a', 2.5); }
  wing(c, -4, -4, 1, flap, '#8a5468', F);
  c.restore();
}
export function drawEmber(c, f, F) {
  const t = f.t, k = f.state === 'wind' ? clamp(f.st / 0.75, 0, 1) : 0, s = 1 + k * 0.5 + Math.sin(t * 30) * 0.08 * k;
  c.save(); c.translate(0, -27); c.scale(s, s);
  if (!F) glow(c, 0, 0, 70 + k * 50, '#ff6a1a', 0.6 + k * 0.4);
  for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU + t * 2, r = 30 + Math.sin(t * 15 + i * 2) * 7; c.save(); c.rotate(a); blob(c, [10, -12, r + 8, 0, 10, 12], F || '#ff7a2a'); c.restore(); }
  ink(c, () => circle(c, 0, 0, 22), k > 0 && Math.sin(t * 40) > 0 ? '#fff0c0' : '#ffb03a', F);
  if (!F) { circle(c, -4, -5, 12, '#ffe08a'); poly(c, [0, -8, 10, -3, 2, 0], INK); poly(c, [20, -8, 12, -3, 19, 0], INK); ellipse(c, 10, 9, 6, 3 + k * 5, INK); }
  c.restore();
}
export function drawWisp(c, f, F) {
  const t = f.t; c.save(); c.translate(0, -35);
  if (!F) glow(c, 0, 0, 70, '#a890ff', 0.4);
  const pts = []; for (let i = 0; i < 8; i++) pts.push([-i * 9, Math.sin(t * 8 - i * 0.8) * i * 2.5 + i * 2]);
  tube(c, pts.reverse(), 2, 20, '#6a58b0', F, 3);
  ink(c, () => blob(c, [-14, -24, 10, -26, 24, -8, 20, 14, 4, 24, -14, 14]), '#e8e0f8', F, 3.5);
  if (!F) { ellipse(c, 4, -6, 5, 7, INK); ellipse(c, 16, -6, 4, 6, INK); ellipse(c, 10, 11, 4, f.state === 'wind' ? 7 : 4, INK); circle(c, 5, -6, 2, '#c8a0ff'); circle(c, 16, -6, 1.8, '#c8a0ff'); }
  c.restore();
}
// Serpent head, centred, facing +x.
export function serpentHead(c, s, jaw, col, belly, eyeCol, F, t = 0, mane = '#ff7a2a') {
  c.save(); c.scale(s, s);
  if (mane) for (let i = 0; i < 5; i++) { const a = -2.2 - i * 0.42, l = 46 + Math.sin(t * 10 + i * 1.7) * 8 - i * 3; c.save(); c.translate(-14, -4); c.rotate(a); ink(c, () => blob(c, [0, -10, l * 0.6, -8, l, 0, l * 0.6, 8, 0, 10]), i % 2 ? mane : light(mane, 0.3), F, 3); c.restore(); }
  // lower jaw
  c.save(); c.translate(-6, 8); c.rotate(jaw * 0.75);
  if (!F && jaw > 0.1) { poly(c, [0, -4, 58, -40 * jaw, 56, 2], '#5a0a18'); }
  ink(c, () => blob(c, [-8, -4, 30, -2, 58, 0, 52, 10, 20, 16, -8, 12], null, 0.6), dark(col, 0.2), F);
  if (!F) for (let i = 0; i < 4; i++) poly(c, [18 + i * 10, 0, 22 + i * 10, -9, 26 + i * 10, 0], '#fff8e8');
  c.restore();
  c.save(); c.rotate(-jaw * 0.25);
  ink(c, () => poly(c, [-10, -18, -44, -44, 4, -24]), '#f0e0c0', F, 3);
  if (!F) for (let i = 0; i < 5; i++) poly(c, [14 + i * 10, 6, 19 + i * 10, i === 4 ? 24 : 16, 24 + i * 10, 6], '#fff8e8');
  ink(c, () => blob(c, [-28, 6, -24, -18, 0, -28, 26, -20, 44, -12, 66, -8, 68, 6, 40, 10, 0, 14], null, 0.6), col, F);
  if (!F) {
    blob(c, [-20, 8, 10, 4, 66, 2, 66, 7, 40, 10, 0, 14], belly, 0.6);
    blob(c, [-14, -18, 4, -25, 26, -18, 6, -14], light(col, 0.25));
    circle(c, 60, -4, 2.5, INK);
    poly(c, [8, -16, 34, -10, 28, -2, 12, -6], INK);
    eye(c, 22, -9, 4.5, eyeCol, F, 0.25);
    line(c, 4, -20, 36, -11, dark(col, 0.5), 5);
  }
  c.restore(); c.restore();
}
export function drawSerpent(c, f, F) {
  const t = f.t, wind = f.state === 'wind' ? 1 : 0, sw = Math.sin(t * 4) * 6;
  ink(c, () => ellipse(c, -6, -12, 40, 14), '#3e6a3a', F); ink(c, () => ellipse(c, -2, -26, 30, 12), '#4e7e44', F);
  if (!F) for (let i = 0; i < 6; i++) { c.strokeStyle = '#2a4a2a'; c.lineWidth = 2; c.beginPath(); c.arc(-34 + i * 12, -12, 6, -1, 1); c.stroke(); }
  const hx = 14 - wind * 16 + sw, hy = -78 - wind * 10;
  tube(c, bez(10, -28, 40, -50, -24, -60, hx, hy, 8), 13, 10, '#4e7e44', F, 4, '#d8c878');
  c.save(); c.translate(hx, hy); serpentHead(c, 0.62, wind ? 0.9 : 0.15 + Math.sin(t * 3) * 0.1, '#5a8e4a', '#d8c878', '#ffe14a', F, t, null); c.restore();
}

// ---------------------------------------------------------------- Kampe
export function drawKampe(c, f, F) {
  const t = f.t, st = f.state, wind = st === 'charge' && f.n === 2, rush = st === 'charge' && f.n === 3, tired = st === 'tired';
  const skin = '#7a9a6a', hide = '#3e5a4a', belly = '#c8b878';
  c.save();
  if (rush) { c.rotate(0.25); c.translate(0, 10); } if (wind) c.translate(-10 + Math.sin(t * 60) * 3, 10); if (tired) { c.translate(0, 26); c.rotate(0.18); }
  const br = Math.sin(t * 3) * 4;
  // wings
  const flap = Math.sin(t * (f.y > 20 ? 14 : 4)) * 0.5;
  for (const [o, col] of [[20, '#3a2440'], [0, '#5a3460']]) {
    c.save(); c.translate(o - 10, -170 + br); c.rotate(-0.5 + flap + (o ? 0.4 : 0));
    ink(c, () => { c.beginPath(); c.moveTo(0, 0); c.lineTo(-50, -120); c.lineTo(-170, -150); c.quadraticCurveTo(-130, -100, -160, -60); c.quadraticCurveTo(-110, -60, -110, -10); c.quadraticCurveTo(-60, -30, 0, 10); }, col, F);
    if (!F) { for (const [x, y] of [[-170, -150], [-160, -60], [-110, -10]]) line(c, -50, -120, x, y, '#2a1830', 4); line(c, 0, 0, -50, -120, '#8a6a8a', 6); }
    c.restore();
  }
  // scorpion tail
  const strike = st === 'sting' ? Math.max(0, Math.sin(f.st * 9.6)) : 0;
  const tip = [lerp(40, 150, strike) + Math.sin(t * 2) * 10, lerp(-330, -250, strike)];
  const tail = bez(-90, -50, -260, -80, -200 + Math.sin(t * 1.5) * 20, -380, tip[0], tip[1], 11);
  tube(c, tail, 30, 13, '#6a3a2a', F, 5);
  if (!F) for (let i = 1; i < tail.length - 1; i++) { const [x, y] = tail[i], [x2, y2] = tail[i + 1], r = lerp(30, 13, i / 11), a = Math.atan2(y2 - y, x2 - x); ellipse(c, x, y, r * 0.75, r * 0.95, '#8a4c32', a); c.strokeStyle = '#3a1a14'; c.lineWidth = 3; c.stroke(); circle(c, x - r * 0.25, y - r * 0.3, r * 0.3, '#b8785a'); }
  c.save(); c.translate(tip[0], tip[1]); const pa = tail[9]; c.rotate(Math.atan2(tip[1] - pa[1], tip[0] - pa[0]));
  ink(c, () => { c.beginPath(); c.moveTo(-10, -20); c.quadraticCurveTo(40, -30, 70, 24); c.quadraticCurveTo(36, 4, -6, 18); c.closePath(); }, '#d8e060', F);
  if (!F) glow(c, 60, 20, 40, '#c8f040', 0.6 + strike * 0.4); c.restore();
  // coiled lower body
  const coil = bez(10, -110, 30, -20, -60, -30, -110, -50, 8);
  for (let i = 0; i < 4; i++) { const x = -80 + i * 36, ph = Math.sin(t * 8 + i * 1.5) * (Math.abs(f.vx) > 20 || rush ? 12 : 2); tube(c, [[x, -40], [x + 14 + ph, -22], [x + 6 + ph, 0]], 9, 4, dark(hide, 0.3), F, 3); }
  tube(c, coil.slice().reverse(), 26, 36, hide, F, 5, belly);
  // serpent girdle
  for (let i = 0; i < 5; i++) { const a = -0.4 + i * 0.7, x = 10 + Math.cos(a) * 30, y = -100 + Math.sin(a * 2) * 6, w2 = Math.sin(t * 6 + i * 2) * 10; const ex = x + Math.cos(a - 1.2 + (i - 2) * 0.3) * 50 + (i - 2) * 16, ey = y + 10 + w2 - 20; tube(c, bez(x, y, x + (i - 2) * 20, y + 20, ex, ey + 20, ex, ey, 5), 7, 5, '#6a8a3a', F, 3); ink(c, () => ellipse(c, ex, ey, 10, 7), '#8aaa4a', F, 3); if (!F) circle(c, ex + 3, ey - 2, 2, '#ff3a2a'); }
  // torso & arms
  const arm = (sx, sy, a1, a2, col) => { const ex = sx + Math.sin(a1) * 44, ey = sy + Math.cos(a1) * 44, hx = ex + Math.sin(a2) * 44, hy = ey + Math.cos(a2) * 44; ink(c, () => limb(c, sx, sy, ex, ey, 11, 9), col, F); ink(c, () => limb(c, ex, ey, hx, hy, 9, 7), col, F); for (let i = -1; i <= 1; i++) line(c, hx, hy, hx + Math.sin(a2 + i * 0.4) * 20, hy + Math.cos(a2 + i * 0.4) * 20, F || '#f0e8d0', 3.5); };
  const up = st === 'venom' || st === 'brood' || st === 'sting';
  arm(30, -180 + br, up ? 2.2 : 0.9, up ? 2.6 : 1.8, dark(skin, 0.25));
  ink(c, () => blob(c, [-14, -100, 34, -100, 36, -140, 50, -172 + br, 30, -200 + br, -6, -200 + br, -22, -170 + br, -12, -135]), skin, F);
  if (!F) { blob(c, [-16, -150, 44, -160 + br, 48, -180 + br, 20, -190 + br, -20, -176 + br], '#8a6a2a'); line(c, -14, -152, 44, -162 + br, '#e0b850', 4); blob(c, [-14, -100, 0, -100, -4, -150, -12, -140], dark(skin, 0.25)); }
  // head with serpent hair
  c.save(); c.translate(22, -226 + br); c.rotate(tired ? 0.4 : up ? -0.15 : 0);
  for (let i = 0; i < 7; i++) { const a = -1.6 - i * 0.36, l = 50 + (i % 3) * 10, w2 = Math.sin(t * 5 + i) * 10; const ex = Math.cos(a) * l, ey = Math.sin(a) * l * 0.9 + w2 * 0.5 + 10; tube(c, bez(0, -6, Math.cos(a) * 30, Math.sin(a) * 40 - 10, ex, ey - 20 + w2, ex - 6, ey, 5), 7, 4, i % 2 ? '#4a7a3a' : '#5e8e44', F, 3); circle(c, ex - 6, ey, 6, F || '#7aa850'); }
  ink(c, () => blob(c, [-18, -8, -8, -24, 12, -22, 22, -8, 28, 4, 22, 8, 20, 20, 6, 26, -12, 16]), skin, F);
  if (!F) { eye(c, 13, -5, 4, '#e8ff50', F, 0.35); line(c, 4, -14, 22, -8, INK, 3.5); const m = up || rush || wind ? 7 : 2; ellipse(c, 15, 14, 7, m, '#3a0a14'); poly(c, [10, 12 - m + 2, 13, 18 - m + 4, 15, 12 - m + 2], '#fff'); }
  c.restore();
  arm(4, -182 + br, rush ? 1.6 : up ? 2.0 + Math.sin(t * 9) * 0.2 : tired ? 0.2 : 0.5 + Math.sin(t * 2) * 0.1, rush ? 1.7 : up ? 2.4 : 1.5, skin);
  c.restore();
}

// ---------------------------------------------------------------- colossal Cronus (front view bust)
// Origin at the base of the chest; the head sits ~330 above.
export function drawColossus(c, o) {
  const { t = 0, mood = 'idle', mouth = 0, F = null, skin = '#8e7f98', hair = '#cfc6d6', robe = '#3a1f3e', trim = '#d8a040', eyeCol = '#ffbf4a', slump = 0, look = 0 } = o;
  const sick = mood === 'sick', rage = mood === 'rage' || mood === 'hot';
  const sk = sick ? mix(skin, '#8aa070', 0.6) : skin;
  c.save(); c.translate(sick ? Math.sin(t * 30) * 3 : 0, slump * 60 + Math.sin(t * 1.6) * 5);
  // shoulders and chest
  const body = [-330, 200, -320, -40, -250, -130, -110, -175, 110, -175, 250, -130, 320, -40, 330, 200];
  ink(c, () => blob(c, body, null, 0.7), F || lin(c, 0, -180, 0, 200, [sk, dark(sk, 0.55)]), F, 7);
  if (!F) {
    c.strokeStyle = dark(sk, 0.4); c.lineWidth = 6; c.lineCap = 'round';
    c.beginPath(); c.moveTo(-190, -60); c.quadraticCurveTo(-100, 0, -8, -50); c.moveTo(190, -60); c.quadraticCurveTo(100, 0, 8, -50); c.moveTo(0, -60); c.lineTo(0, 120); c.stroke();
    // mantle
    for (const s of [-1, 1]) {
      ink(c, () => blob(c, [s * 345, 220, s * 340, -50, s * 260, -150, s * 120, -190, s * 150, -90, s * (s > 0 ? 60 : 190), 60, s * (s > 0 ? -40 : 200), 220], null, 0.6), lin(c, 0, -190, 0, 200, [light(robe, 0.12), dark(robe, 0.5)]), F, 6);
      c.strokeStyle = trim; c.lineWidth = 7; c.beginPath(); c.moveTo(s * 125, -180); c.quadraticCurveTo(s * 165, -90, s * (s > 0 ? 60 : 190), 60); c.lineTo(s * (s > 0 ? -30 : 200), 210); c.stroke();
      ink(c, () => circle(c, s * 215, -115, 26), trim, F, 5); circle(c, s * 215, -115, 13, '#a3202e');
    }
  }
  // neck
  ink(c, () => poly(c, [-70, -150, -60, -250, 60, -250, 70, -150, 0, -120]), dark(sk, 0.3), F, 6);
  c.save(); c.translate(look * 14, -300 + slump * 30); c.rotate(slump * 0.12 + (sick ? Math.sin(t * 7) * 0.05 : Math.sin(t * 0.8) * 0.02) + look * 0.05);
  // back mane
  const mane = []; for (let i = 0; i <= 18; i++) { const a = Math.PI * 0.8 + (i / 18) * Math.PI * 1.4, r = (i % 2 ? 150 : 178) + Math.sin(t * 2 + i) * 5; mane.push(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.05 + 10 + (Math.sin(a) > 0 ? 60 : 0)); }
  ink(c, () => blob(c, mane, null, 0.8), dark(hair, 0.3), F, 7);
  // crown
  const cr = [-105, -80]; for (let i = 0; i <= 8; i++) { const u = i / 8, x = lerp(-115, 115, u); cr.push(x * 1.12, i % 2 ? -150 : -205 - (i === 4 ? 50 : 0) + Math.abs(u - 0.5) * 60); } cr.push(105, -80);
  ink(c, () => poly(c, cr), F || lin(c, 0, -250, 0, -80, ['#ffe08a', trim, '#8a5a20']), F, 6);
  // face
  const face = [-100, -70, -60, -125, 60, -125, 100, -70, 104, 10, 80, 80, 0, 120, -80, 80, -104, 10];
  ink(c, () => blob(c, face, null, 0.8), F || lin(c, -100, -100, 100, 100, [light(sk, 0.15), sk, dark(sk, 0.35)]), F, 7);
  if (!F) {
    c.fillStyle = trim; c.fillRect(-108, -112, 216, 30); c.strokeStyle = INK; c.lineWidth = 5; c.strokeRect(-108, -112, 216, 30);
    // hourglass sigil
    poly(c, [-14, -108, 14, -108, -14, -86, 14, -86], '#7a1424');
    for (const s of [-1, 1]) {
      poly(c, [s * 18, -30, s * 82, -52, s * 76, -18, s * 30, -12], dark(sk, 0.6));
      const ec = rage ? '#ff5a3a' : sick ? '#c8f070' : eyeCol;
      if (mood === 'dead' || (mood === 'drink')) line(c, s * 30, -26, s * 70, -32, INK, 6);
      else { glow(c, s * 50, -30, 70, ec, 0.8); poly(c, [s * 26, -28, s * 74, -42, s * 68, -24, s * 34, -18], ec); ellipse(c, s * 50 + look * 6, -29, 9, 5, '#fff'); }
      ink(c, () => poly(c, [s * 8, -38, s * 96, -78 + (sick ? 20 : 0) - (rage ? 6 : 0), s * 92, -56 + (sick ? 24 : 0), s * 16, -24 - (sick ? 22 : 0)]), hair, F, 4);
      line(c, s * 60, 0, s * 74, 30, dark(sk, 0.4), 4);
    }
  }
  // beard
  const m = clamp(mouth, 0, 1), drop = m * 34;
  const bd = [-108, -10, -96, 70, -70, 150 + drop * 0.5]; for (let i = 0; i <= 6; i++) { const u = i / 6; bd.push(lerp(-60, 60, u) + Math.sin(t * 2 + i) * 4, 170 + drop + Math.sin(u * Math.PI) * 90 + (i % 2 ? -26 : 10)); } bd.push(70, 150 + drop * 0.5, 96, 70, 108, -10, 70, 40, 0, 50, -70, 40);
  ink(c, () => blob(c, bd, null, 0.7), F || lin(c, 0, 0, 0, 280, [hair, dark(hair, 0.35)]), F, 7);
  if (!F) {
    c.strokeStyle = dark(hair, 0.4); c.lineWidth = 4;
    for (let i = -3; i <= 3; i++) { c.beginPath(); c.moveTo(i * 24, 90 + drop); c.quadraticCurveTo(i * 30 + 10, 150 + drop, i * 16, 190 + drop + (3 - Math.abs(i)) * 18); c.stroke(); }
    ellipse(c, 0, 78 + drop * 0.4, 40 + m * 8, 5 + m * 30, '#2a0810');
    if (m > 0.3) { ellipse(c, 0, 92 + drop * 0.6, 24, 8 * m, '#a8303a'); for (let i = -2; i <= 2; i++) poly(c, [i * 14 - 6, 78 + drop * 0.4 - m * 28, i * 14 + 6, 78 + drop * 0.4 - m * 28, i * 14, 78 + drop * 0.4 - m * 16], '#f0e8d8'); if (rage) glow(c, 0, 84, 60, '#ff6a2a', 0.5); }
    for (const s of [-1, 1]) ink(c, () => blob(c, [0, 40, s * 40, 36, s * 84, 70, s * 90, 110, s * 56, 80, 0, 62]), light(hair, 0.2), F, 5);
    ink(c, () => blob(c, [-12, -40, 12, -40, 24, 22, 0, 34, -24, 22]), light(sk, 0.08), F, 5);
  }
  c.restore(); c.restore();
}

// A giant hand, centred on the palm, fingers pointing down.
export function drawHand(c, pose, s, skin = '#8e7f98', F = null, t = 0, trim = '#d8a040', arm = 1400) {
  c.save(); c.scale(s, s);
  const sh = dark(skin, 0.3);
  if (arm) ink(c, () => limb(c, 0, -40, 0, -arm, 46, 60), sh, F, 6);
  ink(c, () => poly(c, [-58, -70, 58, -70, 62, -130, -62, -130]), trim, F, 6);
  if (!F) { c.fillStyle = dark(trim, 0.35); c.fillRect(-60, -92, 120, 10); circle(c, 0, -104, 10, '#a3202e'); }
  if (pose === 'fist' || pose === 'rest') {
    ink(c, () => rrect(c, -72, -70, 144, 130, 40), skin, F, 6);
    for (let i = 0; i < 4; i++) { const x = -54 + i * 36; ink(c, () => rrect(c, x - 19, -6, 38, 74, 18), i % 2 ? skin : dark(skin, 0.08), F, 5); if (!F) ellipse(c, x - 4, 14, 8, 10, light(skin, 0.2)); }
    ink(c, () => limb(c, -70, -30, 10, -6, 22, 18), light(skin, 0.06), F, 5);
  } else {
    const curl = pose === 'reach' ? 0.5 + Math.sin(t * 14) * 0.2 : 0.15 + Math.sin(t * 3) * 0.08;
    for (let i = 0; i < 4; i++) {
      const x = -48 + i * 32, a = (i - 1.5) * 0.2 * (1 - curl), L = [78, 96, 92, 72][i];
      const mx = x + Math.sin(a) * L * 0.55, my = 30 + Math.cos(a) * L * 0.55, ex = mx + Math.sin(a) * L * 0.45 - (i - 1.5) * curl * 14, ey = my + L * 0.45 * (1 - curl * 0.6);
      ink(c, () => limb(c, x, 20, mx, my, 17, 15), skin, F, 5); ink(c, () => limb(c, mx, my, ex, ey, 15, 12), dark(skin, 0.1), F, 5);
      if (!F) { ellipse(c, ex, ey + 2, 7, 8, light(skin, 0.35)); if (i === 2) { c.fillStyle = trim; c.fillRect(mx - 16, my - 12, 32, 10); } }
    }
    ink(c, () => limb(c, -50, -20, -100, 30 + curl * 10, 22, 16), skin, F, 5);
    ink(c, () => rrect(c, -66, -66, 132, 116, 44), skin, F, 6);
    if (!F) { c.fillStyle = skin; c.fillRect(-60, 20, 120, 26); c.strokeStyle = sh; c.lineWidth = 4; c.beginPath(); c.arc(-10, 0, 36, 0.2, 2.2); c.moveTo(30, -30); c.quadraticCurveTo(10, 0, 30, 30); c.stroke(); }
  }
  c.restore();
}

// ---------------------------------------------------------------- Typhon's body
export function drawTyphon(c, o) {
  const { t = 0, open = 0, F = null, hot = false } = o;
  const hide = '#4a1e2a', hide2 = '#6e2a34';
  c.save(); c.translate(0, Math.sin(t * 1.4) * 8);
  // vast wings
  for (const s of [-1, 1]) {
    c.save(); c.scale(s, 1); c.rotate(Math.sin(t * 1.2) * 0.05 - 0.05);
    const tips = [[640, -430], [720, -220], [660, -20], [500, 110], [180, 80]];
    ink(c, () => { c.beginPath(); c.moveTo(80, -80); c.lineTo(300, -380); c.lineTo(...tips[0]); for (let i = 1; i < tips.length; i++) { const [ax, ay] = tips[i - 1], [bx, by] = tips[i]; c.quadraticCurveTo(lerp((ax + bx) / 2, 300, 0.3), lerp((ay + by) / 2, -300, 0.3), bx, by); } c.closePath(); }, F || lin(c, 100, -300, 600, 100, ['#7a1e24', '#2a0c18']), F, 7);
    if (!F) { for (const [x, y] of tips.slice(0, 4)) line(c, 300, -380, x, y, '#1e0a12', 9); limb(c, 80, -80, 300, -380, 26, 16, hide2); poly(c, [285, -390, 300, -450, 318, -385], '#f0e0c0'); }
    c.restore();
  }
  const body = [-230, 400, -250, 60, -200, -120, -90, -190, 90, -190, 200, -120, 250, 60, 230, 400];
  ink(c, () => blob(c, body, null, 0.7), F || lin(c, 0, -190, 0, 300, [hide2, hide, '#1a0a12']), F, 8);
  if (!F) {
    c.save(); blob(c, body, null, 0.7); c.clip();
    c.strokeStyle = 'rgba(20,5,10,0.45)'; c.lineWidth = 4;
    for (let r = 0; r < 12; r++) for (let i = -6; i <= 6; i++) { c.beginPath(); c.arc(i * 44 + (r % 2) * 22, -170 + r * 36, 22, 0.1, Math.PI - 0.1); c.stroke(); }
    // chest furnace
    const cy = 30, R0 = 40 + open * 60;
    glow(c, 0, cy, 160 + open * 200, '#ff6a1a', 0.35 + open * 0.65);
    for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + 0.3; c.strokeStyle = `rgba(255,${140 + open * 80},40,${0.5 + open * 0.5})`; c.lineWidth = 4 + open * 5; c.beginPath(); c.moveTo(Math.cos(a) * R0 * 0.8, cy + Math.sin(a) * R0 * 0.8); c.lineTo(Math.cos(a + 0.15) * (R0 + 50), cy + Math.sin(a + 0.15) * (R0 + 50)); c.lineTo(Math.cos(a - 0.05) * (R0 + 110), cy + Math.sin(a - 0.05) * (R0 + 110)); c.stroke(); }
    circle(c, 0, cy, R0 + 10, '#1a0a10');
    circle(c, 0, cy, R0, rad(c, 0, cy, 0, R0, ['#fffbe0', '#ffc040', '#ff4a10']));
    if (open < 0.9) for (let i = -2; i <= 2; i++) { const gap = open * 70; for (const s of [-1, 1]) { c.fillStyle = hide; c.strokeStyle = INK; c.lineWidth = 3; c.beginPath(); c.ellipse(s * (R0 * 0.55 + gap), cy + i * R0 * 0.4, R0 * 0.6 * (1 - open), R0 * 0.24, 0, 0, TAU); c.fill(); c.stroke(); } }
    c.restore();
  }
  // central horned head
  c.save(); c.translate(0, -230 + open * 20); c.rotate(Math.sin(t * 0.9) * 0.05);
  for (let i = 0; i < 11; i++) { const a = Math.PI + (i / 10) * Math.PI, l = 150 + Math.sin(t * 8 + i * 2) * 22 + (i % 2) * 30; c.save(); c.rotate(a); blob(c, [60, -30, l * 0.8, -18, l + 30, 0, l * 0.8, 18, 60, 30], F || (i % 2 ? '#ff6a1a' : '#ffb03a')); c.restore(); }
  for (const s of [-1, 1]) ink(c, () => { c.beginPath(); c.moveTo(s * 60, -60); c.bezierCurveTo(s * 200, -80, s * 220, -200, s * 150, -270); c.bezierCurveTo(s * 170, -180, s * 130, -130, s * 40, -110); c.closePath(); }, '#e8d8b8', F, 6);
  const jaw = 10 + open * 30 + (hot ? 10 : 0) + Math.sin(t * 3) * 5;
  ink(c, () => blob(c, [-70, 40, 70, 40, 50, 110 + jaw, 0, 130 + jaw, -50, 110 + jaw]), dark(hide, 0.2), F, 6);
  if (!F) { blob(c, [-56, 50, 56, 50, 36, 96 + jaw, 0, 108 + jaw, -36, 96 + jaw], '#ff7a1a'); glow(c, 0, 80 + jaw * 0.5, 90, '#ff8a2a', 0.8); }
  ink(c, () => blob(c, [-110, -40, -70, -120, 0, -135, 70, -120, 110, -40, 90, 40, 40, 76, -40, 76, -90, 40], null, 0.7), hide2, F, 7);
  if (!F) {
    for (let i = -3; i <= 3; i++) poly(c, [i * 16 - 8, 66 - Math.abs(i) * 3, i * 16 + 8, 66 - Math.abs(i) * 3, i * 16, 96 - Math.abs(i) * 5 + (Math.abs(i) === 2 ? 14 : 0)], '#fff4e0');
    for (const s of [-1, 1]) { poly(c, [s * 16, -10, s * 84, -44, s * 70, -6, s * 30, 6], INK); glow(c, s * 52, -16, 70, '#ffd040', 0.9); poly(c, [s * 26, -12, s * 76, -36, s * 64, -12, s * 34, -2], '#ffe060'); line(c, s * 52, -26, s * 52, -8, INK, 4); ellipse(c, s * 16, 44, 7, 5, INK); line(c, s * 10, -30, s * 96, -66, '#2a0c14', 12); }
    poly(c, [0, -120, 18, -70, 0, -40, -18, -70], '#ffb03a');
  }
  c.restore(); c.restore();
}

// ---------------------------------------------------------------- props
export function drawGoat(c, t, chew = 1) {
  const w = '#f1e8d8', sh = '#cbbfae';
  for (const [x, k] of [[-34, 1], [26, 1], [-22, 0], [38, 0]]) { ink(c, () => limb(c, x, -50, x + (k ? -3 : 3), -6, 8, 6), k ? sh : w, null, 3.5); c.fillStyle = '#4a3a34'; c.fillRect(x + (k ? -3 : 3) - 7, -10, 14, 10); }
  ink(c, () => ellipse(c, -52, -84, 10, 7, null, -0.6 + Math.sin(t * 6) * 0.3), w);
  ink(c, () => blob(c, [-54, -70, -40, -98, 10, -96, 44, -100, 56, -70, 40, -44, -10, -42, -46, -48]), w);
  blob(c, [-48, -60, 0, -56, 48, -62, 40, -46, -10, -43, -44, -50], sh);
  ellipse(c, -14, -44, 10, 8, '#e8a8a0');
  c.save(); c.translate(50, -104 + Math.sin(t * 1.3) * 3); c.rotate(Math.sin(t * 0.7) * 0.08);
  ink(c, () => limb(c, -14, 30, 0, 0, 18, 14), w); ellipse(c, -16, 34, 17, 14, w);
  // the famous horn, one tip famously broken in some tellings; here both gleam
  for (const o of [0, 9]) { c.lineCap = 'round'; for (const [lw, col] of [[13, INK], [8, o ? '#e8b850' : '#b8862e']]) { c.strokeStyle = col; c.lineWidth = lw; c.beginPath(); c.moveTo(-4 + o, -12); c.bezierCurveTo(-10 + o, -50, -50 + o, -50, -48 + o, -18); c.stroke(); } }
  const ch = Math.sin(t * 9) * 2 * chew;
  ink(c, () => poly(c, [22, 20, 34, 20, 26 + ch, 44]), sh, null, 3);
  ink(c, () => blob(c, [-16, -6, -4, -20, 16, -14, 40, 6, 40, 20, 24, 24 + ch, -6, 16]), w);
  ink(c, () => ellipse(c, -14, 0, 14, 6, null, 0.5), sh, null, 3);
  ellipse(c, 12, -3, 5, 4, '#e8b850'); c.fillStyle = INK; c.fillRect(8, -4, 8, 2.5);
  circle(c, 36, 9, 2.2, INK); line(c, 28, 18, 39, 16 + ch * 0.5, INK, 2);
  c.restore();
  // garland
  for (let i = 0; i < 6; i++) circle(c, 34 + i * 3 + (i % 2) * 6, -96 + i * 8, 5, ['#ff7a8a', '#ffd860', '#ffffff'][i % 3]);
}

export function drawFern(c, t, r = 90, front = false, lit = 0) {
  const n = 9;
  for (let i = 0; i < n; i++) {
    if ((i % 2 === 0) !== front) continue;
    const u = i / (n - 1) - 0.5, a = -Math.PI / 2 + u * 2.3 + Math.sin(t * 1.5 + i) * 0.04, L = (r * 1.35) * (1 - Math.abs(u) * 0.5);
    const bx = u * r * 0.9, ex = bx + Math.cos(a) * L, ey = Math.sin(a) * L - 10, mx = bx + Math.cos(a) * L * 0.4, my = ey - 30;
    const col = front ? '#2f6a44' : '#1f4a36', col2 = front ? '#4a8e54' : '#2c6044';
    for (let k = 1; k < 9; k++) {
      const q = k / 9, v = 1 - q, x = v * v * bx + 2 * v * q * mx + q * q * ex, y = 2 * v * q * my + q * q * ey, s = 20 * (1 - q * 0.7);
      for (const d of [-1, 1]) { ellipse(c, x + Math.cos(a + d * 1.1) * s * 0.7, y + Math.sin(a + d * 1.1) * s * 0.7, s, s * 0.36, (k + i) % 2 ? col : col2, a + d * 1.1); }
    }
    c.strokeStyle = '#173a2a'; c.lineWidth = 3; c.beginPath(); c.moveTo(bx, 0); c.quadraticCurveTo(mx, my, ex, ey); c.stroke();
  }
  if (lit && !front) glow(c, 0, -50, r * 1.8, '#7af0a0', lit * 0.5);
}
export function drawComb(c, t, full, top) {
  c.strokeStyle = '#3a2a20'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -top); c.lineTo(0, -30); c.stroke();
  c.save(); c.rotate(Math.sin(t * 2) * 0.05);
  if (full) glow(c, 0, 0, 80, '#ffb020', 0.45 + Math.sin(t * 4) * 0.1);
  ink(c, () => blob(c, [-30, -26, 0, -38, 30, -26, 36, 6, 14, 36, -14, 36, -36, 6]), full ? '#f0a020' : '#8a6a48');
  for (let i = 0; i < 7; i++) { const a = (i / 6) * TAU, x = i === 6 ? 0 : Math.cos(a) * 17, y = i === 6 ? 0 : Math.sin(a) * 17; c.beginPath(); for (let k = 0; k < 6; k++) c.lineTo(x + Math.cos(k * 1.047 + 0.52) * 9, y + Math.sin(k * 1.047 + 0.52) * 9); c.closePath(); c.fillStyle = full ? (i % 2 ? '#ffd050' : '#ffbe30') : '#5a4030'; c.fill(); c.strokeStyle = full ? '#b86a10' : '#3a2a20'; c.lineWidth = 2; c.stroke(); }
  if (full) { const d = (t * 0.8) % 1; ellipse(c, 6, 38 + d * 16, 4, 6, `rgba(255,190,40,${1 - d})`); for (let i = 0; i < 2; i++) { const a = t * 3 + i * 3; circle(c, Math.cos(a) * 48, Math.sin(a * 1.3) * 30, 4, '#2a1a10'); circle(c, Math.cos(a) * 48 + 2, Math.sin(a * 1.3) * 30, 2.5, '#ffd040'); } }
  c.restore();
}

export function drawPickup(c, kind, t, s = 1) {
  c.save(); c.scale(s, s);
  const pulse = 1 + Math.sin(t * 6) * 0.08;
  switch (kind) {
    case 'honey': glow(c, 0, 0, 34, '#ffb020', 0.5); ink(c, () => { c.beginPath(); c.moveTo(0, -16); c.bezierCurveTo(8, -4, 13, 2, 12, 7); c.arc(0, 6, 12, 0, Math.PI); c.bezierCurveTo(-13, 2, -8, -4, 0, -16); }, '#ffb21e', null, 3.5); ellipse(c, -4, 5, 3, 5, '#fff0b0', 0.3); break;
    case 'ambrosia': glow(c, 0, 0, 40 * pulse, '#ffe9a0', 0.7); c.rotate(t); star(c, 0, 0, 17, 4, 0.42, 0, '#fff6d0'); star(c, 0, 0, 10, 4, 0.42, 0.785, '#ffd860'); circle(c, 0, 0, 4, '#fff'); break;
    case 'nectar': glow(c, 0, 0, 44 * pulse, '#ff5a7a', 0.6); ink(c, () => blob(c, [-5, -18, 5, -18, 5, -8, 14, 4, 10, 16, -10, 16, -14, 4, -5, -8], null, 0.7), '#ff4a6a', null, 3.5); c.fillStyle = '#f0c050'; c.fillRect(-7, -21, 14, 6); c.fillStyle = '#fff'; c.fillRect(-2, -1, 4, 13); c.fillRect(-6.5, 3.5, 13, 4); break;
    case 'charge': glow(c, 0, 0, 40 * pulse, '#40b0ff', 0.7); ink(c, () => circle(c, 0, 0, 14), '#2a7ae0', null, 3); c.rotate(-1.2); keraunos(c, 26, 6); c.fillStyle = '#fff'; c.fill(); break;
    case 'glory': glow(c, 0, 0, 26, '#ffd040', 0.5); c.scale(Math.abs(Math.cos(t * 5)) * 0.7 + 0.3, 1); ink(c, () => circle(c, 0, 0, 11), '#f6c640', null, 3); c.strokeStyle = '#b8801e'; c.lineWidth = 2; circle(c, 0, 0, 6); c.stroke(); break;
    case 'ember': case 'memory': {
      const col = kind === 'ember' ? '#ff9a50' : '#ffe080';
      glow(c, 0, 0, 60 * pulse, col, 0.7);
      if (kind === 'ember') { const f = Math.sin(t * 12) * 3; blob(c, [-11, 8, -8, -6, f, -24, 8, -6, 11, 8, 0, 14], '#ff8a3a'); blob(c, [-5, 8, 0, -10, 5, 8, 0, 12], '#fff0b0'); }
      else { c.rotate(Math.sin(t * 2) * 0.3); for (const d of [-1, 1]) for (let i = 0; i < 4; i++) ellipse(c, d * (5 + Math.sin(i * 0.9 + 0.5) * 8), 12 - i * 8, 7, 3.4, '#ffe9a0', -d * (0.5 + i * 0.25)); circle(c, 0, 0, 5, '#fff'); }
      break;
    }
  }
  c.restore();
}

// ---------------------------------------------------------------- icons (boons, prayers, lots)
export function icon(c, name, x, y, s, col = '#ffe08a') {
  c.save(); c.translate(x, y); c.scale(s / 40, s / 40); c.fillStyle = col; c.strokeStyle = col; c.lineWidth = 4; c.lineCap = 'round'; c.lineJoin = 'round';
  const P = (...a) => { c.beginPath(); c.moveTo(a[0], a[1]); for (let i = 2; i < a.length; i += 2) c.lineTo(a[i], a[i + 1]); };
  switch (name) {
    case 'shield': c.beginPath(); c.moveTo(0, -18); c.lineTo(15, -12); c.quadraticCurveTo(15, 10, 0, 19); c.quadraticCurveTo(-15, 10, -15, -12); c.closePath(); c.stroke(); circle(c, 0, 0, 5, col); break;
    case 'chain': P(-16, 10, -6, -8, 4, 6, 16, -12); c.stroke(); for (const [a, b] of [[-16, 10], [-6, -8], [4, 6], [16, -12]]) circle(c, a, b, 4.5, col); break;
    case 'rain': case 'drop': c.beginPath(); c.moveTo(0, -19); c.bezierCurveTo(10, -4, 14, 2, 13, 7); c.arc(0, 6, 13, 0, Math.PI); c.bezierCurveTo(-14, 2, -10, -4, 0, -19); c.fill(); break;
    case 'twin': for (const d of [-8, 8]) { c.save(); c.translate(d, 0); c.rotate(-1.3); keraunos(c, 36, 7); c.fill(); c.restore(); } break;
    case 'bolt': c.rotate(-1.2); keraunos(c, 44, 9); c.fill(); break;
    case 'clap': circle(c, 0, 0, 6, col); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P(Math.cos(a) * 11, Math.sin(a) * 11, Math.cos(a) * 18, Math.sin(a) * 18); c.stroke(); } break;
    case 'wing': c.beginPath(); c.moveTo(-14, 14); c.quadraticCurveTo(-14, -16, 18, -16); c.lineTo(8, -8); c.lineTo(16, -6); c.lineTo(4, 2); c.lineTo(11, 4); c.lineTo(-2, 10); c.closePath(); c.fill(); break;
    case 'heart': c.beginPath(); c.moveTo(0, 16); c.bezierCurveTo(-26, -2, -12, -24, 0, -9); c.bezierCurveTo(12, -24, 26, -2, 0, 16); c.fill(); break;
    case 'laurel': for (const d of [-1, 1]) for (let i = 0; i < 5; i++) { const a = Math.PI / 2 + d * (0.4 + i * 0.5); ellipse(c, Math.cos(a) * 14, Math.sin(a) * 14 - 2, 6, 3, col, a + Math.PI / 2 + d * 0.6); } break;
    case 'sun': circle(c, 0, 0, 8, col); for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; P(Math.cos(a) * 13, Math.sin(a) * 13, Math.cos(a) * 18, Math.sin(a) * 18); c.lineWidth = 3; c.stroke(); } break;
    case 'axe': P(0, -18, 0, 18); c.stroke(); for (const d of [-1, 1]) { c.beginPath(); c.moveTo(0, -8); c.quadraticCurveTo(d * 10, -10, d * 16, -18); c.quadraticCurveTo(d * 21, -5, d * 16, 8); c.quadraticCurveTo(d * 10, 0, 0, -2); c.fill(); } break;
    case 'olive': P(-12, 16, 10, -14); c.lineWidth = 3; c.stroke(); ellipse(c, -8, -2, 8, 4, col, -1.2); ellipse(c, 8, 6, 8, 4, col, -0.2); circle(c, 10, -12, 5, col); ellipse(c, -2, -12, 7, 3.5, col, -1.4); break;
    case 'crown': poly(c, [-17, 12, -19, -10, -8, 0, 0, -16, 8, 0, 19, -10, 17, 12], col); break;
    case 'leaf': c.beginPath(); c.moveTo(-14, 14); c.quadraticCurveTo(-16, -14, 16, -16); c.quadraticCurveTo(16, 14, -14, 14); c.fill(); break;
    case 'skull': circle(c, 0, -4, 14, col); c.fillRect(-8, 4, 16, 12); c.fillStyle = INK; circle(c, -5.5, -4, 4, INK); circle(c, 5.5, -4, 4, INK); c.fillRect(-1.5, 9, 3, 8); break;
    case 'wave': for (let i = 0; i < 3; i++) { c.beginPath(); for (let k = -18; k <= 18; k += 3) c.lineTo(k, -10 + i * 10 + Math.sin(k * 0.35) * 4); c.stroke(); } break;
    case 'cloud': circle(c, -8, 2, 9, col); circle(c, 3, -5, 12, col); circle(c, 11, 4, 8, col); c.fillRect(-8, 2, 19, 10); break;
    case 'flame': c.beginPath(); c.moveTo(0, -19); c.bezierCurveTo(6, -8, 16, -2, 13, 8); c.bezierCurveTo(10, 20, -10, 20, -13, 8); c.bezierCurveTo(-15, 0, -6, -4, 0, -19); c.fill(); break;
    case 'eye': c.beginPath(); c.moveTo(-19, 0); c.quadraticCurveTo(0, -18, 19, 0); c.quadraticCurveTo(0, 18, -19, 0); c.stroke(); circle(c, 0, 0, 6, col); break;
  }
  c.restore();
}
