// Snacks, buttons, pests and other things loose inside the egg.
import { INK, TAU, ell, circ, fs, line, curve, poly, rr, star, heart, sparkle, vgrad } from './paint.js';

// ---- food, drawn around its centre, about 44 units across ----
export function drawOnigiri(c, s = 1) {
  c.save(); c.scale(s, s);
  c.beginPath(); c.moveTo(0, -22); c.bezierCurveTo(8, -22, 25, 8, 23, 15); c.bezierCurveTo(21, 21, -21, 21, -23, 15); c.bezierCurveTo(-25, 8, -8, -22, 0, -22); c.closePath();
  fs(c, '#fffdf5', 0); c.save(); c.clip(); c.fillStyle = '#e6dcef'; c.fillRect(-30, 10, 60, 20); c.fillStyle = '#2f4858'; c.fillRect(-11, 2, 22, 30); c.restore();
  fs(c, null, 3.6);
  circ(c, -8, -2, 2.2); fs(c, INK, 0); circ(c, 8, -2, 2.2); fs(c, INK, 0);
  c.restore();
}
export function drawDrumstick(c, s = 1) {
  c.save(); c.scale(s, s); c.rotate(-0.6);
  line(c, [4, 0, 22, 0], 13); circ(c, 24, -5, 6.5); fs(c, INK, 0); circ(c, 24, 5, 6.5); fs(c, INK, 0);
  line(c, [4, 0, 22, 0], 6.5, '#fff8e8'); circ(c, 24, -5, 3.6); fs(c, '#fff8e8', 0); circ(c, 24, 5, 3.6); fs(c, '#fff8e8', 0);
  c.beginPath(); c.moveTo(10, -6); c.bezierCurveTo(-4, -26, -28, -16, -26, 0); c.bezierCurveTo(-28, 16, -4, 26, 10, 6); c.closePath(); fs(c, '#e8892e', 3.6);
  curve(c, -18, -6, -12, -13, -4, -10, 4, '#ffc46b');
  c.restore();
}
export function drawBurger(c, s = 1) {
  c.save(); c.scale(s, s);
  rr(c, -22, 8, 44, 12, 6); fs(c, '#f0a848', 3.4);
  rr(c, -24, 0, 48, 11, 5.5); fs(c, '#7a3b22', 3.4);
  poly(c, [-22, -2, 22, -2, 10, 8, 2, 1, -8, 7]); fs(c, '#ffd23f', 3);
  c.beginPath(); c.moveTo(-24, -3); for (let i = 0; i < 6; i++) c.quadraticCurveTo(-20 + i * 8, 5, -16 + i * 8, -3); fs(c, '#7ed957', 3);
  c.beginPath(); c.moveTo(-23, -4); c.bezierCurveTo(-23, -30, 23, -30, 23, -4); c.closePath(); fs(c, '#f5a93f', 3.6);
  for (const [x, y] of [[-9, -13], [2, -17], [10, -11]]) { ell(c, x, y, 2.6, 1.6, 0.4); fs(c, '#fff3d0', 0); }
  c.restore();
}
export function drawCupcake(c, s = 1, t = 0) {
  c.save(); c.scale(s, s);
  poly(c, [-17, 2, 17, 2, 12, 22, -12, 22]); fs(c, '#58c4f0', 3.6);
  for (const x of [-7, 0, 7]) line(c, [x * 1.2, 5, x, 19], 2.4, '#2a86c0');
  c.beginPath(); c.moveTo(-20, 4); c.bezierCurveTo(-28, -8, -14, -12, -12, -12); c.bezierCurveTo(-12, -24, 12, -24, 12, -12); c.bezierCurveTo(14, -12, 28, -8, 20, 4); c.closePath(); fs(c, '#ff8fc4', 3.6);
  curve(c, -12, -8, 0, -2, 12, -8, 3, '#ffc2de');
  const cols = ['#fff36b', '#7dffb0', '#fff'];
  [[-10, -3], [8, -4], [0, -13], [13, 0]].forEach(([x, y], i) => line(c, [x, y, x + 3, y - 2], 3, cols[i % 3]));
  circ(c, 2, -23, 6.5); fs(c, '#ff3355', 3.2); circ(c, 0, -25, 2); fs(c, '#fff', 0);
  c.restore();
}
export function drawDonut(c, s = 1, gold = false) {
  c.save(); c.scale(s, s);
  circ(c, 0, 0, 21); fs(c, gold ? '#ffcf2e' : '#e9a45a', 3.6);
  c.beginPath(); for (let i = 0; i <= 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 18 : 15; c.lineTo(Math.cos(a) * r, Math.sin(a) * r - 1); } c.closePath(); fs(c, gold ? '#fff07a' : '#b98cff', 0);
  const cols = gold ? ['#ff9d00', '#fff'] : ['#fff36b', '#7dffb0', '#ff6fae'];
  for (let i = 0; i < 7; i++) { const a = i * 0.9 + 0.3; line(c, [Math.cos(a) * 12, Math.sin(a) * 12, Math.cos(a + 0.3) * 13, Math.sin(a + 0.3) * 13], 3, cols[i % cols.length]); }
  circ(c, 0, 0, 6); fs(c, gold ? '#c77800' : '#6a4a6a', 3.2);
  c.restore();
}
export function drawCookie(c, s = 1) {
  c.save(); c.scale(s, s);
  circ(c, 0, 0, 13); fs(c, '#e0a060', 3.2);
  for (const [x, y] of [[-5, -4], [5, -2], [-1, 6]]) { circ(c, x, y, 2.6); fs(c, '#6b3a1f', 0); }
  c.restore();
}
export function drawPoop(c, s = 1, t = 0, hot = false) {
  c.save(); c.scale(s, s);
  const a = hot ? '#e8402a' : '#9a6240', b = hot ? '#ffb03a' : '#c08558';
  const w = Math.sin(t * 6) * 1.2;
  ell(c, 0, 12, 21, 10); fs(c, a, 3.6);
  ell(c, w * 0.5, 1, 15, 9); fs(c, a, 3.6);
  c.beginPath(); c.moveTo(-10 + w, -3); c.quadraticCurveTo(-6, -14, 3 + w * 2, -20); c.quadraticCurveTo(4, -12, 10 + w, -3); c.closePath(); fs(c, a, 3.6);
  ell(c, 0, 8, 15, 6); fs(c, a, 0); ell(c, w * 0.5, -3, 9, 5); fs(c, a, 0);
  curve(c, -14, 9, -11, 6, -7, 6, 3, b); curve(c, -8 + w, -2, -5, -5, -2, -5, 3, b);
  for (const d of [-1, 1]) { circ(c, d * 6, 9, 4.2); fs(c, '#fff', 2); circ(c, d * 6 + 1, 9.5, 2); fs(c, INK, 0); }
  curve(c, -3, 15, 0, 18, 3, 15, 2.2);
  c.restore();
}
export function drawBall(c, r = 24, rot = 0) {
  c.save();
  circ(c, 0, 0, r); fs(c, '#fff', 0);
  c.save(); c.clip(); c.rotate(rot);
  ['#ff4f6d', '#ffd23f', '#3fb8f0'].forEach((col, i) => { c.rotate(TAU / 3); c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r + 2, 0, TAU / 6); c.closePath(); c.fillStyle = col; c.fill(); });
  circ(c, 0, 0, r * 0.24); fs(c, '#fff', 2.5);
  c.restore();
  c.save(); circ(c, 0, 0, r); c.clip(); circ(c, r * 0.35, r * 0.4, r); c.lineWidth = r * 0.5; c.strokeStyle = 'rgba(42,24,64,.16)'; c.stroke(); c.restore();
  circ(c, 0, 0, r); fs(c, null, 3.8);
  ell(c, -r * 0.4, -r * 0.45, r * 0.22, r * 0.13, -0.7); fs(c, 'rgba(255,255,255,.9)', 0);
  c.restore();
}
export function drawBolt(c, s = 1) {
  c.save(); c.scale(s, s);
  poly(c, [5, -20, -12, 3, -2, 3, -6, 20, 12, -4, 2, -4, 8, -20]); fs(c, '#5ff5ff', 3.6);
  line(c, [3, -14, -5, -1], 2.5, '#e8ffff');
  c.restore();
}
export function drawSyringe(c, s = 1) {
  // needle points down
  c.save(); c.scale(s, s);
  line(c, [0, 14, 0, 34], 3.5, '#6d6a8a'); line(c, [0, -16, 0, -28], 6); line(c, [-9, -29, 9, -29], 6);
  rr(c, -10, -18, 20, 32, 4); fs(c, '#f4f0ff', 3.6);
  c.fillStyle = '#b46cff'; c.fillRect(-8, -4, 16, 16);
  rr(c, -10, -18, 20, 32, 4); fs(c, null, 3.6);
  line(c, [-15, -18, 15, -18], 5); line(c, [-8, 2, -2, 2], 2.4); line(c, [-8, 8, -3, 8], 2.4);
  c.restore();
}
export function drawWaveIcon(c, s = 1) {
  c.save(); c.scale(s, s);
  c.beginPath(); c.moveTo(-24, 18); c.bezierCurveTo(-22, -10, -6, -26, 12, -22); c.bezierCurveTo(24, -19, 26, -6, 18, -2); c.bezierCurveTo(16, -10, 4, -10, 4, 0); c.bezierCurveTo(4, 10, 16, 14, 24, 10); c.lineTo(24, 18); c.closePath();
  fs(c, '#e8fbff', 3.6);
  c.beginPath(); c.moveTo(-22, 16); c.bezierCurveTo(-18, 0, -8, -8, 2, -6); c.bezierCurveTo(0, 10, 12, 16, 22, 13); c.lineTo(22, 16); c.closePath(); fs(c, '#2f9fe0', 0);
  c.restore();
}

export function drawIcon(c, id, s = 1, t = 0) {
  switch (id) {
    case 'meal': return drawBurger(c, s);
    case 'cake': return drawCupcake(c, s * 0.95, t);
    case 'flush': return drawWaveIcon(c, s);
    case 'toy': c.save(); c.scale(s, s); drawBall(c, 20, 0.4 + t); c.restore(); return;
    case 'meds': c.save(); c.rotate(-0.75); c.translate(0, -2); drawSyringe(c, s * 0.95); c.restore(); return;
  }
}

export function drawProp(c, q, x, y, t) {
  const k = q.kind;
  c.save();
  if (k === 'ball') { c.translate(x, y - 24); drawBall(c, 24, q.rot); c.restore(); return; }
  const bob = q.ground ? 0 : 0;
  c.translate(x, y - 20 + bob);
  if (k === 'poop') { c.rotate(q.ground ? 0 : q.rot); const sq = q.ground ? 1 + Math.sin(t * 5 + q.seed * 9) * 0.03 : 1; c.scale(2 - sq, sq); drawPoop(c, 1, t, q.hot); }
  else {
    c.rotate(q.ground ? Math.sin(t * 3 + q.seed * 7) * 0.06 : Math.sin(q.age * 8) * 0.3 + (q.fly > 0 ? q.rot : 0));
    if (k === 'meal') [drawOnigiri, drawBurger, drawDrumstick][Math.floor(q.seed * 3) % 3](c, 1.05);
    else if (k === 'cake') (q.seed < 0.6 ? drawCupcake : drawDonut)(c, 1.1);
    else if (k === 'crumb') { c.translate(0, 8); drawCookie(c, 1.05); }
    else if (k === 'gold') { c.rotate(t * 2); star(c, 0, 0, 44, 8, 0.6); fs(c, 'rgba(255,230,90,.45)', 0); c.rotate(-t * 2); drawDonut(c, 1.35, true); sparkle(c, 18, -18, 10 + Math.sin(t * 9) * 4); }
    else if (k === 'zap') { c.translate(0, -6 + Math.sin(t * 6) * 3); circ(c, 0, 0, 22); fs(c, 'rgba(95,245,255,.3)', 0); drawBolt(c, 1); }
    else if (k === 'heart') { c.translate(0, -6 + Math.sin(t * 6) * 3); heart(c, 0, 0, 15); fs(c, '#ff4f6d', 3.6); }
    else if (k === 'coin') { star(c, 0, 0, 15, 5, 0.5, t * 3); fs(c, '#ffd23f', 3.2); }
  }
  c.restore();
}

// ---- pests, feet at origin ----
export function drawGerm(c, t, { stun = false, s = 1, face = 1, born = 1, flash = false } = {}) {
  c.save(); c.scale(s * face * born, s * born);
  const hop = stun ? 0 : Math.abs(Math.sin(t * 10)) * 5;
  c.translate(0, -22 - hop); c.rotate(stun ? Math.sin(t * 20) * 0.15 : Math.sin(t * 10) * 0.08);
  c.beginPath();
  for (let i = 0; i <= 48; i++) { const a = (i / 48) * TAU, r = 21 + Math.max(0, Math.sin(a * 9 + t * 3)) * 8; c.lineTo(Math.cos(a) * r, Math.sin(a) * r * 0.92); }
  c.closePath(); fs(c, flash ? '#fff' : '#9be03a', 3.6);
  circ(c, -9, 9, 4); fs(c, '#6cb52a', 0); circ(c, 11, 8, 3); fs(c, '#6cb52a', 0); circ(c, -4, -13, 3); fs(c, '#d4ff8a', 0);
  for (const d of [-1, 1]) {
    if (stun) { line(c, [d * 8 - 4, -8, d * 8 + 4, 0], 3); line(c, [d * 8 + 4, -8, d * 8 - 4, 0], 3); }
    else { circ(c, d * 8 + 2, -4, 6.5); fs(c, '#fff', 2.6); circ(c, d * 8 + 4, -3, 3); fs(c, INK, 0); line(c, [d * 15 + 2, -14, d * 3 + 2, -9], 3.6); }
  }
  c.beginPath(); c.moveTo(-7, 10); c.lineTo(-3, 6); c.lineTo(1, 10); c.lineTo(5, 6); c.lineTo(10, 10); fs(c, null, 3);
  c.restore();
}
export function drawFly(c, t, { s = 1, face = 1, born = 1 } = {}) {
  c.save(); c.translate(0, -18); c.scale(s * face * born, s * born);
  const f = Math.sin(t * 60) * 0.5;
  for (const d of [-1, 1]) { c.save(); c.rotate(d * (0.6 + f)); ell(c, 0, -15, 8, 13); fs(c, 'rgba(230,250,255,.9)', 2.8); c.restore(); }
  ell(c, 0, 0, 16, 13); fs(c, '#5a5480', 3.4);
  line(c, [-8, -10, -10, 10], 3.5, '#38335a');
  for (const d of [0, 1]) { circ(c, 6 + d * 8, -3, 6.5); fs(c, '#ff4f6d', 2.6); circ(c, 8 + d * 8, -5, 2); fs(c, '#fff', 0); }
  c.restore();
}

// ---- the big flush wave; origin at the front-bottom, moving toward +x ----
export function drawWave(c, t, h = 80) {
  c.save();
  c.beginPath(); c.moveTo(-260, 4);
  c.bezierCurveTo(-160, 0, -90, -h * 0.5, -50, -h);
  c.bezierCurveTo(-20, -h * 1.45, 50, -h * 1.3, 52, -h * 0.82);
  c.bezierCurveTo(40, -h * 1.0, 14, -h * 0.95, 16, -h * 0.62);
  c.bezierCurveTo(18, -h * 0.25, 50, -6, 70, 4); c.closePath();
  c.fillStyle = vgrad(c, -h * 1.3, 0, '#8fe8ff', '#2f9fe8', '#2563c9'); c.fill(); fs(c, null, 4.5);
  c.beginPath(); c.moveTo(-50, -h); c.bezierCurveTo(-20, -h * 1.45, 50, -h * 1.3, 52, -h * 0.82); c.bezierCurveTo(40, -h * 1.0, 14, -h * 0.95, 16, -h * 0.66);
  c.bezierCurveTo(0, -h * 0.95, -20, -h * 0.9, -34, -h * 0.72); c.bezierCurveTo(-40, -h * 0.9, -50, -h * 0.85, -64, -h * 0.8); c.closePath(); fs(c, '#fff', 3.5);
  for (let i = 0; i < 4; i++) { const o = (t * 200 + i * 60) % 200; curve(c, -60 - o, -14 - (i % 2) * 12, -45 - o, -22 - (i % 2) * 12, -30 - o, -14 - (i % 2) * 12, 3.5, 'rgba(255,255,255,.7)'); }
  // a rubber duck, for some reason
  c.save(); c.translate(-70, -h * 0.72 + Math.sin(t * 12) * 3); c.rotate(-0.4);
  ell(c, 0, 0, 15, 10); fs(c, '#ffd23f', 3.2); circ(c, 9, -12, 9); fs(c, '#ffd23f', 3.2); poly(c, [16, -13, 25, -10, 16, -8]); fs(c, '#ff8a2a', 2.5); circ(c, 11, -14, 2); fs(c, INK, 0);
  c.restore();
  c.restore();
}

export function drawBlock(c, s, seed) {
  const cols = ['#ff5d5d', '#ffc93f', '#4fc3f7', '#8bd450'];
  const i = Math.floor(seed * 4) % 4;
  c.save(); c.scale(s, s);
  rr(c, -30, -30, 60, 60, 9); fs(c, cols[i], 4.5);
  rr(c, -21, -21, 42, 42, 5); fs(c, 'rgba(255,255,255,.35)', 3);
  c.fillStyle = INK; c.font = '34px "Bagel", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('TANK'[i], 0, 2);
  c.restore();
}
