// The four studios, painted as cutaway dioramas in a 1600 x 1000 world.
import { TAU, box, rect, circ, ell, poly, line, curve, lg, rg, glow, shadow, star, text, note, dark, light, mix, alpha } from './art.js';
import { rng } from './rng.js';

export const W = 1600, H = 1000;

// Each era tints the rooms a little.
const ERA_TINT = [
  { wall: '#d9a05b', acc: '#c8553d', acc2: '#6f8f4e', sky: ['#f7b267', '#f4845f', '#f25c54'] },
  { wall: '#b98bb0', acc: '#e0457b', acc2: '#f2b134', sky: ['#3a1c71', '#d76d77', '#ffaf7b'] },
  { wall: '#7f9cc4', acc: '#ff3d8b', acc2: '#19c3d6', sky: ['#120c3a', '#5b2a86', '#ff4f9a'] },
  { wall: '#a3ad8a', acc: '#d9622b', acc2: '#3d6a8c', sky: ['#274060', '#5c80a8', '#e8b48a'] },
  { wall: '#c9c2b8', acc: '#2f8fdd', acc2: '#22a884', sky: ['#1b2a4a', '#3f6aa0', '#9cc3e0'] },
  { wall: '#a99bd0', acc: '#ff6f91', acc2: '#7ad7c1', sky: ['#1a1440', '#6a3fa0', '#ff8fab'] },
];

export const ROOMS = [
  { // bedroom
    back: [330, 190, 940, 470], front: [150, 70, 1300, 850],
    seats: [[800, 800, 1.25]], spots: { guest: [1090, 770, 1.1] },
  },
  { back: [250, 170, 1100, 480], front: [90, 60, 1420, 870], seats: [[640, 810, 1.2], [990, 770, 1.12]], spots: { guest: [1240, 850, 1.1] } },
  { back: [190, 150, 1220, 480], front: [50, 50, 1500, 900], seats: [[720, 860, 1.12], [960, 720, 0.98], [520, 730, 1.0], [1180, 850, 1.08]], spots: { guest: [330, 880, 1.05] } },
  { back: [150, 120, 1300, 480], front: [30, 40, 1540, 920], seats: [[760, 890, 1.08], [800, 690, 0.9], [520, 770, 0.98], [1090, 770, 0.98], [290, 880, 1.05], [1320, 880, 1.05]], spots: { guest: [1010, 905, 1.02] } },
];

// Tighter blocking for tall phone screens: [x, y, scale].
export const TALL_SEATS = [null, [[690, 830, 1.2], [930, 760, 1.1]],
  [[760, 880, 1.15], [900, 700, 0.95], [610, 740, 1.0], [1010, 850, 1.1]],
  [[800, 905, 1.1], [800, 690, 0.88], [610, 770, 0.95], [990, 770, 0.95], [570, 905, 1.05], [1030, 905, 1.05]]];
export const TALL_GUEST = [[1010, 800, 1.1], [810, 700, 1.0], [560, 880, 1.05], [960, 680, 0.85]];

// ---------------------------------------------------------------- shell
function shell(c, R, o) {
  const [bx, by, bw, bh] = R.back, [fx, fy, fw, fh] = R.front, fyB = by + bh;
  // drop shadow and plinth
  shadow(c, W / 2, fh + 40, fw * 0.62, 60, 0.6);
  poly(c, [fx - 22, fh, fx + fw + 22, fh, fx + fw + 22, fh + 34, fx - 22, fh + 34], lg(c, 0, fh, 0, fh + 34, dark(o.floor, 0.45), dark(o.floor, 0.7)));
  rect(c, fx - 22, fh, fw + 44, 5, light(o.floor, 0.25));
  // outer frame
  const fr = o.frame ?? '#2a2036';
  // Open-topped cutaway: the wall tops read as a thick rim.
  const rim = o.rim ?? light(o.wall, 0.35);
  poly(c, [fx - 22, fy, fx, fy, fx, fh, fx - 22, fh], fr); poly(c, [fx + fw + 22, fy, fx + fw, fy, fx + fw, fh, fx + fw + 22, fh], fr);
  poly(c, [fx - 22, fy, bx - 22, by - 18, bx + bw + 22, by - 18, fx + fw + 22, fy, fx + fw, fy, bx + bw, by, bx, by, fx, fy], rim);
  // side walls
  poly(c, [fx, fy, bx, by, bx, fyB, fx, fh], lg(c, fx, 0, bx, 0, dark(o.wall, 0.42), dark(o.wall, 0.22)));
  poly(c, [fx + fw, fy, bx + bw, by, bx + bw, fyB, fx + fw, fh], lg(c, fx + fw, 0, bx + bw, 0, dark(o.wall, 0.5), dark(o.wall, 0.3)));
  // back wall
  rect(c, bx, by, bw, bh, lg(c, 0, by, 0, fyB, dark(o.wall, 0.12), o.wall));
  c.save(); c.beginPath(); c.rect(bx, by, bw, bh); c.clip(); o.wallTex?.(c, bx, by, bw, bh); c.restore();
  // floor
  c.save(); c.beginPath(); c.moveTo(bx, fyB); c.lineTo(bx + bw, fyB); c.lineTo(fx + fw, fh); c.lineTo(fx, fh); c.closePath(); c.clip();
  rect(c, fx, fyB, fw, fh - fyB, lg(c, 0, fyB, 0, fh, dark(o.floor, 0.3), o.floor, light(o.floor, 0.06)));
  o.floorTex?.(c, R);
  rect(c, fx, fyB, fw, 50, lg(c, 0, fyB, 0, fyB + 50, 'rgba(20,8,30,0.35)', 'rgba(20,8,30,0)'));
  c.restore();
  // ambient occlusion in corners
  rect(c, bx, by, bw, 40, lg(c, 0, by, 0, by + 40, 'rgba(20,8,30,0.3)', 'rgba(20,8,30,0)'));
  rect(c, bx, by, 40, bh, lg(c, bx, 0, bx + 40, 0, 'rgba(20,8,30,0.25)', 'rgba(20,8,30,0)'));
  rect(c, bx + bw - 40, by, 40, bh, lg(c, bx + bw, 0, bx + bw - 40, 0, 'rgba(20,8,30,0.25)', 'rgba(20,8,30,0)'));
  // skirting
  const sk = o.skirt ?? dark(o.wall, 0.4);
  rect(c, bx, fyB - 16, bw, 16, sk);
  poly(c, [fx, fh - 24, bx, fyB - 16, bx, fyB, fx, fh], dark(sk, 0.2));
  poly(c, [fx + fw, fh - 24, bx + bw, fyB - 16, bx + bw, fyB, fx + fw, fh], dark(sk, 0.3));
}
// point on floor: u 0..1 left-right, v 0..1 back-front
export function fp(R, u, v) {
  const [bx, by, bw, bh] = R.back, [fx, , fw, fh] = R.front;
  const y0 = by + bh, y = y0 + (fh - y0) * v;
  const l = bx + (fx - bx) * v, r = bx + bw + (fx + fw - bx - bw) * v;
  return [l + (r - l) * u, y];
}
const fquad = (c, R, u0, v0, u1, v1, fill) => poly(c, [...fp(R, u0, v0), ...fp(R, u1, v0), ...fp(R, u1, v1), ...fp(R, u0, v1)], fill);
// point on a side wall: side 0 left 1 right, d 0 front..1 back, h 0 top..1 bottom
function sp(R, side, d, h) {
  const [bx, by, bw, bh] = R.back, [fx, fy, fw, fh] = R.front;
  const X0 = side ? fx + fw : fx, X1 = side ? bx + bw : bx;
  const x = X0 + (X1 - X0) * d, top = fy + (by - fy) * d, bot = fh + (by + bh - fh) * d;
  return [x, top + (bot - top) * h];
}
const squad = (c, R, side, d0, h0, d1, h1, fill) => poly(c, [...sp(R, side, d0, h0), ...sp(R, side, d1, h0), ...sp(R, side, d1, h1), ...sp(R, side, d0, h1)], fill);

const planks = (col, n = 22) => (c, R) => {
  const r = rng(4);
  for (let i = 0; i < n; i++) {
    fquad(c, R, i / n, 0, (i + 1) / n, 1, r() < 0.5 ? `rgba(255,230,200,${r() * 0.07})` : `rgba(30,10,20,${r() * 0.1})`);
    line(c, [...fp(R, i / n, 0), ...fp(R, i / n, 1)], alpha(dark(col, 0.6), 0.45), 2);
    for (let k = 0; k < 2; k++) { const v = r(); line(c, [...fp(R, i / n, v), ...fp(R, (i + 1) / n, v)], alpha(dark(col, 0.6), 0.4), 2); }
  }
};
const rug = (c, R, u0, v0, u1, v1, a, b, kind = 0) => {
  fquad(c, R, u0, v0 + 0.012, u1, v1 + 0.012, 'rgba(20,8,30,0.3)');
  fquad(c, R, u0, v0, u1, v1, a);
  const iu = (u1 - u0) * 0.06, iv = (v1 - v0) * 0.1;
  fquad(c, R, u0 + iu, v0 + iv, u1 - iu, v1 - iv, b);
  fquad(c, R, u0 + iu * 1.6, v0 + iv * 1.6, u1 - iu * 1.6, v1 - iv * 1.6, a);
  if (kind === 0) for (let i = 1; i < 6; i++) { const u = u0 + (u1 - u0) * i / 6, v = (v0 + v1) / 2, du = (u1 - u0) * 0.06, dv = (v1 - v0) * 0.22; poly(c, [...fp(R, u, v - dv), ...fp(R, u + du, v), ...fp(R, u, v + dv), ...fp(R, u - du, v)], alpha(b, 0.8)); }
  else for (let i = 0; i < 5; i++) { const v = v0 + iv * 2.4 + i * (v1 - v0 - iv * 4.8) / 5; fquad(c, R, u0 + iu * 2.4, v, u1 - iu * 2.4, v + 0.018, alpha(b, 0.6)); }
};

// ---------------------------------------------------------------- props
function skyline(c, x, y, w, h, era, seed = 3, night = false) {
  const T = ERA_TINT[era], r = rng(seed + era);
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  const sky = night ? ['#0d0b26', '#2a1f55', '#6a3a7a'] : T.sky;
  rect(c, x, y, w, h, lg(c, 0, y, 0, y + h, ...sky));
  if (night || era === 2 || era >= 4) for (let i = 0; i < 30; i++) circ(c, x + r() * w, y + r() * h * 0.6, r() * 1.6 + 0.4, 'rgba(255,255,255,0.7)');
  const sx = x + w * 0.68, sy = y + h * 0.52;
  if (era === 2 && !night) { circ(c, sx, sy, h * 0.26, lg(c, 0, sy - h * 0.26, 0, sy + h * 0.26, '#ffe66d', '#ff4f9a')); for (let i = 0; i < 5; i++) rect(c, sx - h * 0.3, sy + i * h * 0.05, h * 0.6, 2 + i * 1.5, T.sky[1]); }
  else { glow(c, sx, sy, h * 0.5, night ? '#aab8ff' : '#ffe2a0', 0.5); circ(c, sx, sy, h * 0.13, night ? '#f4f0ff' : '#fff1c9'); }
  for (let layer = 0; layer < 2; layer++) {
    let px = x - 10; const col = mix(sky[1], '#150f2a', 0.55 + layer * 0.3);
    while (px < x + w) {
      const bw = w * (0.06 + r() * 0.1), tall = (era >= 3 ? 0.55 : 0.4) * (layer ? 0.7 : 1), bh = h * (0.15 + r() * tall);
      rect(c, px, y + h - bh, bw + 1, bh, col);
      if (era >= 4 && r() < 0.3) rect(c, px + bw / 2 - 1, y + h - bh - 20, 3, 20, col);
      if (layer) for (let wy = y + h - bh + 8; wy < y + h - 6; wy += 12) for (let wx = px + 5; wx < px + bw - 6; wx += 10) if (r() < 0.35) rect(c, wx, wy, 5, 6, r() < 0.8 ? 'rgba(255,214,130,0.85)' : alpha(T.acc2, 0.9));
      px += bw;
    }
  }
  c.restore();
}
function windowFrame(c, x, y, w, h, era, { cols = 2, rows = 2, frame = '#f3e6cc', curtain, seed, night } = {}) {
  box(c, x - 12, y - 12, w + 24, h + 24, 6, dark(frame, 0.25));
  box(c, x - 8, y - 8, w + 16, h + 16, 4, frame);
  skyline(c, x, y, w, h, era, seed, night);
  poly(c, [x + w * 0.15, y, x + w * 0.35, y, x + w * 0.1, y + h, x, y + h], 'rgba(255,255,255,0.08)');
  for (let i = 1; i < cols; i++) rect(c, x + w * i / cols - 4, y, 8, h, frame);
  for (let i = 1; i < rows; i++) rect(c, x, y + h * i / rows - 4, w, 8, frame);
  box(c, x - 20, y + h + 8, w + 40, 14, 3, light(frame, 0.2)); rect(c, x - 16, y + h + 22, w + 32, 8, 'rgba(20,8,30,0.25)');
  if (curtain) for (const d of [0, 1]) {
    const cx = d ? x + w + 26 : x - 26, dir = d ? -1 : 1;
    c.beginPath(); c.moveTo(cx, y - 26); c.lineTo(cx + dir * 70, y - 26); c.quadraticCurveTo(cx + dir * 50, y + h * 0.5, cx + dir * 22, y + h * 0.62); c.quadraticCurveTo(cx + dir * 40, y + h * 0.9, cx + dir * 44, y + h + 40); c.lineTo(cx, y + h + 40); c.fillStyle = curtain; c.fill();
    for (let k = 1; k < 4; k++) curve(c, cx + dir * k * 16, y - 20, cx + dir * k * 10, y + h * 0.4, cx + dir * k * 6, y + h * 0.6, dark(curtain, 0.25), 3);
    box(c, d ? cx - 30 : cx, y + h * 0.6, 30, 10, 4, '#f2c14e');
  }
  if (curtain) box(c, x - 40, y - 32, w + 80, 9, 4, '#5a3a2a');
}
function poster(c, x, y, w, h, k, era, rot = 0) {
  const T = ERA_TINT[era], r = rng(k * 31 + era);
  const pals = [[T.acc, '#ffe8b0', '#2a1a3a'], [T.acc2, '#1d1830', '#ffd23f'], ['#2a1a3a', T.acc, T.acc2], ['#f4e9d0', '#e8453c', '#274060']];
  const [bg, a, b] = pals[k % 4];
  c.save(); c.translate(x + w / 2, y + h / 2); c.rotate(rot); c.translate(-w / 2, -h / 2);
  rect(c, 5, 6, w, h, 'rgba(20,8,30,0.3)'); rect(c, 0, 0, w, h, bg);
  c.save(); c.beginPath(); c.rect(0, 0, w, h); c.clip();
  const kind = (k + era) % 5;
  if (kind === 0) { for (let i = 6; i > 0; i--) circ(c, w / 2, h * 0.42, i * w * 0.09, i % 2 ? a : b); }
  if (kind === 1) { for (let i = 0; i < 12; i++) { const an = i / 12 * TAU; poly(c, [w / 2, h / 2, w / 2 + Math.cos(an) * h, h / 2 + Math.sin(an) * h, w / 2 + Math.cos(an + 0.26) * h, h / 2 + Math.sin(an + 0.26) * h], alpha(a, 0.5)); } star(c, w / 2, h * 0.45, w * 0.3, 5, 0.45, -1.57, b); }
  if (kind === 2) { for (let i = 0; i < 6; i++) rect(c, 0, h * 0.3 + i * h * 0.09, w, h * 0.05, i % 2 ? a : b); circ(c, w / 2, h * 0.42, w * 0.24, bg); circ(c, w / 2, h * 0.42, w * 0.17, a); }
  if (kind === 3) { poly(c, [w * 0.58, h * 0.1, w * 0.25, h * 0.52, w * 0.47, h * 0.52, w * 0.38, h * 0.85, w * 0.75, h * 0.4, w * 0.53, h * 0.4], a); }
  if (kind === 4) { note(c, w * 0.42, h * 0.45, w * 0.6, a, true); for (let i = 0; i < 8; i++) circ(c, r() * w, r() * h, 3, b); }
  rect(c, w * 0.12, h * 0.86, w * 0.76, h * 0.06, kind === 2 ? b : a);
  c.restore();
  rect(c, w / 2 - 12, -5, 24, 10, 'rgba(255,250,230,0.6)');
  c.restore();
}
function plant(c, x, y, s = 1, pot = '#c8643c') {
  c.save(); c.translate(x, y); c.scale(s, s);
  shadow(c, 0, 0, 40, 10);
  const r = rng(x | 0);
  for (let i = 0; i < 9; i++) {
    const a = -Math.PI / 2 + (i - 4) * 0.33, len = 60 + r() * 50;
    const ex = Math.cos(a) * len, ey = -50 + Math.sin(a) * len;
    curve(c, 0, -44, ex * 0.3, ey - 10, ex, ey, '#2f6b3a', 4);
    ell(c, ex, ey, 24, 12, i % 2 ? '#3f9a52' : '#57b86a', a); line(c, [ex - Math.cos(a) * 18, ey - Math.sin(a) * 18, ex + Math.cos(a) * 18, ey + Math.sin(a) * 18], 'rgba(20,60,30,0.4)', 2);
  }
  poly(c, [-28, -52, 28, -52, 20, 0, -20, 0], pot); poly(c, [8, -52, 28, -52, 20, 0, 6, 0], 'rgba(30,10,40,0.2)'); box(c, -32, -60, 64, 14, 4, light(pot, 0.15));
  c.restore();
}
function speaker(c, x, y, w, h, col = '#2b2733', cones = 2) {
  shadow(c, x + w / 2, y + h, w * 0.7, 12);
  box(c, x, y, w, h, 8, col); box(c, x + 5, y + 5, w - 10, h - 10, 5, dark(col, 0.3)); rect(c, x + 5, y + 5, 6, h - 10, 'rgba(255,255,255,0.06)');
  const cr = w * 0.34;
  for (let i = 0; i < cones; i++) {
    const big = i === cones - 1 || cones > 2, rr_ = big ? cr : cr * 0.55, cy = cones === 1 ? y + h / 2 : y + h * (cones === 2 ? (i ? 0.64 : 0.24) : (i + 0.5) / cones);
    circ(c, x + w / 2, cy, rr_ * 1.12, '#15131a'); circ(c, x + w / 2, cy, rr_, rg(c, x + w / 2 - rr_ * 0.3, cy - rr_ * 0.3, 1, rr_ * 1.2, '#5a5566', '#1d1a24')); circ(c, x + w / 2, cy, rr_ * 0.35, '#3a3644');
  }
}
function ampStack(c, x, y, s = 1, col = '#26222b') {
  c.save(); c.translate(x, y); c.scale(s, s); shadow(c, 0, 0, 90, 14);
  box(c, -70, -150, 140, 150, 8, col); box(c, -60, -140, 120, 130, 4, '#4a4350');
  c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = 1.5; for (let i = -56; i < 60; i += 7) { c.beginPath(); c.moveTo(i, -138); c.lineTo(i, -12); c.stroke(); }
  for (let i = -136; i < -12; i += 7) { c.beginPath(); c.moveTo(-58, i); c.lineTo(58, i); c.stroke(); }
  box(c, -70, -205, 140, 52, 7, col); rect(c, -62, -180, 124, 20, '#d8b25a');
  for (let i = 0; i < 7; i++) circ(c, -50 + i * 16, -170, 5, '#1d1a20');
  circ(c, 56, -170, 3.5, '#ff3b3b'); text(c, 'ROAR', 0, -192, 13, '#f0e6d0', { weight: 800 });
  c.restore();
}
function shelf(c, x, y, w, items, seed = 1, col = '#7a4e32') {
  const r = rng(seed); let px = x + 8;
  while (px < x + w - 30) {
    const k = items[Math.floor(r() * items.length)];
    if (k === 'books' || k === 'records') { const n = 5 + (r() * 8 | 0), rec = k === 'records'; for (let i = 0; i < n && px < x + w - 14; i++) { const bh = rec ? 46 : 30 + r() * 20, bw = rec ? 5 : 9 + r() * 7; rect(c, px, y - bh, bw - 1, bh, ['#c8553d', '#e9b23a', '#3f8f8a', '#f0e6d0', '#5a4a8a', '#2b2733', '#e07a9a'][r() * 7 | 0]); px += bw; } px += 8; }
    else if (k === 'plant') { for (let i = 0; i < 5; i++) ell(c, px + 14 + (i - 2) * 7, y - 30 - (i % 2) * 8, 6, 13, '#4caf62', (i - 2) * 0.5); poly(c, [px + 2, y - 22, px + 26, y - 22, px + 22, y, px + 6, y], '#e8dcc8'); px += 38; }
    else if (k === 'box') { box(c, px, y - 30, 44, 30, 3, '#b98a5a'); rect(c, px + 14, y - 20, 16, 6, '#f0e6d0'); px += 54; }
    else if (k === 'trophy') { px += 40; trophy(c, px - 22, y, 0.8); }
    else if (k === 'radio') { box(c, px, y - 34, 60, 34, 6, '#c8553d'); circ(c, px + 18, y - 17, 11, '#f0e6d0'); rect(c, px + 34, y - 24, 20, 6, '#2b2733'); px += 70; }
  }
  rect(c, x, y, w, 10, col); rect(c, x, y + 10, w, 8, 'rgba(20,8,30,0.25)'); rect(c, x, y, w, 3, light(col, 0.2));
}
export function trophy(c, x, y, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s);
  box(c, -14, -10, 28, 10, 2, '#3a2a30'); rect(c, -3, -26, 6, 18, '#d9a52a');
  c.beginPath(); c.moveTo(-8, -24); c.lineTo(14, -58); c.quadraticCurveTo(22, -40, 20, -26); c.closePath(); c.fillStyle = lg(c, -8, -50, 20, -30, '#fff0a0', '#e0a020'); c.fill();
  ell(c, 17, -42, 6, 17, '#b87a10', -0.18);
  c.restore();
}
export function plaque(c, x, y, s, cert) {
  const col = ['', '#f2c230', '#dfe6f0', '#9fe8ff'][cert] ?? '#f2c230';
  c.save(); c.translate(x, y); c.scale(s, s);
  rect(c, -30, -36, 66, 80, 'rgba(20,8,30,0.35)'); box(c, -34, -42, 68, 84, 4, '#1e1a24'); rect(c, -28, -36, 56, 72, '#3a2f48');
  circ(c, 0, -8, 23, lg(c, -20, -30, 20, 14, light(col, 0.6), col, dark(col, 0.35)));
  c.strokeStyle = 'rgba(0,0,0,0.15)'; c.lineWidth = 1; for (const q of [18, 14]) { c.beginPath(); c.arc(0, -8, q, 0, TAU); c.stroke(); }
  circ(c, 0, -8, 7, '#c8324a'); circ(c, 0, -8, 2, '#fff'); rect(c, -14, 22, 28, 8, col);
  c.restore();
}
function fairy(c, x0, y0, x1, y1, sag, n, t, cols = ['#ffd27a', '#ff9a7a', '#fff0b0']) {
  const pts = []; for (let i = 0; i <= 20; i++) { const u = i / 20; pts.push(x0 + (x1 - x0) * u, y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag); }
  line(c, pts, '#2a2030', 2);
  for (let i = 1; i < n; i++) { const u = i / n, x = x0 + (x1 - x0) * u, y = y0 + (y1 - y0) * u + Math.sin(u * Math.PI) * sag + 6, col = cols[i % cols.length], a = 0.65 + 0.35 * Math.sin(t * 2 + i * 1.7); glow(c, x, y, 22, col, 0.45 * a); circ(c, x, y, 4.5, light(col, 0.4)); }
}
function lavaLamp(c, x, y, t, col = '#ff5a7a') {
  glow(c, x, y - 50, 80, col, 0.35);
  poly(c, [x - 16, y, x + 16, y, x + 9, y - 24, x - 9, y - 24], '#b8b8c8');
  c.save(); c.beginPath(); c.moveTo(x - 10, y - 24); c.lineTo(x + 10, y - 24); c.quadraticCurveTo(x + 20, y - 44, x + 7, y - 84); c.lineTo(x - 7, y - 84); c.quadraticCurveTo(x - 20, y - 44, x - 10, y - 24); c.fillStyle = light(col, 0.55); c.fill(); c.clip();
  for (let i = 0; i < 4; i++) circ(c, x + Math.sin(t + i * 2) * 5, y - 54 + Math.sin(t * 0.6 + i * 1.9) * 24, 7 + (i % 2) * 3, col);
  c.restore(); poly(c, [x - 8, y - 84, x + 8, y - 84, x + 4, y - 98, x - 4, y - 98], '#b8b8c8');
}
function pendant(c, x, y0, y, col, on = 1) {
  line(c, [x, y0, x, y], '#1d1824', 3);
  c.save(); c.globalCompositeOperation = 'lighter'; poly(c, [x - 30, y + 20, x + 30, y + 20, x + 190, y + 520, x - 190, y + 520], lg(c, 0, y, 0, y + 520, `rgba(255,210,140,${0.16 * on})`, 'rgba(255,210,140,0)')); c.restore();
  c.beginPath(); c.moveTo(x - 40, y + 26); c.quadraticCurveTo(x - 36, y - 8, x, y - 8); c.quadraticCurveTo(x + 36, y - 8, x + 40, y + 26); c.fillStyle = col; c.fill();
  ell(c, x, y + 26, 40, 7, '#fff0c8'); glow(c, x, y + 34, 110, '#ffcf80', 0.5 * on);
}
function sofa(c, x, y, w, col) {
  shadow(c, x + w / 2, y, w * 0.6, 16);
  box(c, x + 10, y - 130, w - 20, 90, 22, dark(col, 0.15));
  box(c, x, y - 70, w, 56, 14, col);
  const n = Math.max(2, Math.round(w / 110)); for (let i = 0; i < n; i++) box(c, x + 26 + i * (w - 52) / n, y - 82, (w - 52) / n - 4, 34, 10, light(col, 0.12));
  box(c, x - 8, y - 100, 40, 88, 16, dark(col, 0.08)); box(c, x + w - 32, y - 100, 40, 88, 16, dark(col, 0.2));
  rect(c, x + 14, y - 14, 10, 14, '#2a1a1a'); rect(c, x + w - 24, y - 14, 10, 14, '#2a1a1a');
  c.save(); c.translate(x + 62, y - 98); c.rotate(-0.2); box(c, -22, -22, 44, 44, 10, '#f2c14e'); c.restore();
}
function guitarOnStand(c, x, y, col, s = 1, rot = 0) {
  c.save(); c.translate(x, y); c.scale(s, s); c.rotate(rot);
  line(c, [-24, 0, 0, -60, 24, 0], '#222', 4);
  rect(c, -5, -190, 10, 110, '#4a2c1c'); box(c, -9, -214, 18, 30, 5, '#2a1a14');
  c.beginPath(); c.ellipse(0, -48, 32, 32, 0, 0, TAU); c.ellipse(0, -84, 24, 24, 0, 0, TAU); c.fillStyle = lg(c, -30, -100, 30, -20, light(col, 0.25), dark(col, 0.3)); c.fill();
  circ(c, 0, -74, 10, '#2a1810'); rect(c, -12, -46, 24, 6, '#2a1810');
  c.restore();
}
function foam(c, x, y, cols, rows, s, a, b) {
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
    const px = x + i * s, py = y + j * s, col = (i + j) % 2 ? a : b; rect(c, px, py, s - 3, s - 3, col);
    for (let k = 0; k < 4; k++) (i + j) % 2 ? rect(c, px + k * s / 4, py, s / 8, s - 3, 'rgba(0,0,0,0.18)') : rect(c, px, py + k * s / 4, s - 3, s / 8, 'rgba(0,0,0,0.18)');
  }
}
// The recording device of the day.
function recorder(c, x, y, era, t, on, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s);
  if (era <= 1) { // reel to reel
    box(c, -60, -110, 120, 110, 8, era ? '#8a8f9a' : '#7a5236'); box(c, -52, -102, 104, 94, 4, '#cfc8b8');
    for (const d of [-1, 1]) { const rx = d * 26; circ(c, rx, -70, 23, '#3a3440'); circ(c, rx, -70, d < 0 ? 17 : 12, '#5a3a2a'); for (let i = 0; i < 3; i++) { const a = (on ? t * 4 : 0) + i * 2.09; circ(c, rx + Math.cos(a) * 13, -70 + Math.sin(a) * 13, 5, '#cfc8b8'); } circ(c, rx, -70, 4, '#eee'); }
    for (let i = 0; i < 2; i++) { box(c, -44 + i * 34, -38, 28, 18, 2, '#fff3c8'); const a = -1.57 + (on ? Math.sin(t * 13 + i) * 0.6 : -0.7); line(c, [-30 + i * 34, -22, -30 + i * 34 + Math.cos(a) * 13, -22 + Math.sin(a) * 13], '#c0392b', 2); }
    circ(c, 36, -29, 7, on ? '#ff3b3b' : '#6a2a2a');
  } else if (era === 2) { // 4-track + boombox era
    box(c, -70, -44, 140, 44, 6, '#33303c'); box(c, -56, -38, 60, 26, 3, '#15131a'); rect(c, -48, -32, 44, 14, '#e9b23a');
    for (let i = 0; i < 4; i++) { rect(c, 14 + i * 12, -38, 4, 28, '#15131a'); rect(c, 11 + i * 12, -30 + ((i * 7) % 14), 10, 6, '#ddd'); }
    for (let i = 0; i < 8; i++) rect(c, -56 + i * 8, -9, 6, 5, on && (i < 4 + Math.sin(t * 10) * 3) ? (i > 5 ? '#ff4a4a' : '#6f6') : '#333');
  } else if (era === 3) { // beige CRT
    box(c, -20, -14, 40, 14, 2, '#cfc6b0'); box(c, -58, -112, 116, 100, 10, '#e3dbc6'); box(c, -48, -102, 96, 74, 8, '#12303a');
    for (let i = 0; i < 4; i++) for (let k = 0; k < 20; k++) { const h = 2 + Math.abs(Math.sin(k * 1.3 + i * 2 + (on ? t * 3 : 0))) * 7; rect(c, -44 + k * 4.5, -92 + i * 17 - h / 2, 3, h, ['#6f6', '#6cf', '#fc6', '#f6c'][i]); }
  } else { // laptop / widescreen
    const wdt = era === 5 ? 170 : 130;
    if (era === 5) { rect(c, -6, -30, 12, 30, '#888'); box(c, -30, -6, 60, 6, 3, '#999'); }
    box(c, -wdt / 2, era === 5 ? -128 : -96, wdt, era === 5 ? 100 : 88, 6, '#1c1b22');
    const sy = era === 5 ? -122 : -90, sh = era === 5 ? 88 : 76; rect(c, -wdt / 2 + 6, sy, wdt - 12, sh, '#25223a');
    const cols = ['#ff6f91', '#7ad7c1', '#ffd166', '#8fa8ff', '#c38fff'];
    for (let i = 0; i < 5; i++) for (let k = 0; k < 4; k++) if ((i * 3 + k) % 4 !== 3) box(c, -wdt / 2 + 12 + k * (wdt - 24) / 4, sy + 6 + i * (sh - 10) / 5, (wdt - 24) / 4 - 4, (sh - 10) / 5 - 4, 2, alpha(cols[i], 0.85));
    if (on) rect(c, -wdt / 2 + 10 + ((t * 30) % (wdt - 20)), sy + 2, 2, sh - 4, '#fff');
    if (era === 4) poly(c, [-wdt / 2 - 14, 0, wdt / 2 + 14, 0, wdt / 2, -10, -wdt / 2, -10], '#c8ccd4');
    glow(c, 0, sy + sh / 2, 120, '#8fa8ff', 0.18);
  }
  c.restore();
}
function desk(c, x, y, w, h, col = '#8a5a3a') {
  shadow(c, x + w / 2, y, w * 0.6, 14);
  rect(c, x + 10, y - h, 14, h, dark(col, 0.35)); rect(c, x + w - 24, y - h, 14, h, dark(col, 0.45));
  box(c, x + w - 110, y - h + 10, 90, 60, 3, dark(col, 0.2)); rect(c, x + w - 80, y - h + 36, 30, 5, '#e0c080');
  poly(c, [x - 6, y - h, x + w + 6, y - h, x + w - 8, y - h - 22, x + 8, y - h - 22], light(col, 0.15)); rect(c, x - 6, y - h, w + 12, 14, col);
}
function console_(c, x, y, w, t, on, era) {
  // big mixing desk seen from the front-top
  shadow(c, x + w / 2, y, w * 0.6, 20);
  const body = era < 2 ? '#7a4e32' : era < 4 ? '#3a3a48' : '#2a2833';
  poly(c, [x, y - 90, x + w, y - 90, x + w - 40, y - 190, x + 40, y - 190], '#4a4658');
  box(c, x + 40, y - 240, w - 80, 54, 6, dark(body, 0.2));
  const n = Math.floor((w - 120) / 44);
  for (let i = 0; i < n; i++) {
    const mx = x + 62 + i * 44, lv = on ? 0.5 + 0.5 * Math.sin(t * 9 + i * 1.7) * Math.sin(t * 3.1 + i) : 0.05;
    if (era < 3) { box(c, mx, y - 232, 36, 34, 3, '#ffe9b0'); const a = -2.3 + Math.abs(lv) * 1.5; line(c, [mx + 18, y - 202, mx + 18 + Math.cos(a) * 24, y - 202 + Math.sin(a) * 24], '#222', 2); }
    else for (let k = 0; k < 8; k++) rect(c, mx + 8, y - 204 - k * 4.2 + 4, 20, 3, k / 8 < Math.abs(lv) + 0.1 && on ? (k > 6 ? '#ff4a4a' : k > 4 ? '#ffd23f' : '#4f4') : '#1a1820');
  }
  const ch = Math.floor(w / 26);
  for (let i = 0; i < ch; i++) {
    const u = (i + 0.5) / ch, bx = x + 14 + u * (w - 28), tx = x + 50 + u * (w - 100);
    line(c, [bx + (tx - bx) * 0.1, y - 100, bx + (tx - bx) * 0.45, y - 135], '#1c1a24', 3);
    const f = 0.15 + ((i * 37) % 10) / 40 + (on ? Math.sin(t + i) * 0.03 : 0);
    box(c, bx + (tx - bx) * f - 7, y - 96 - f * 100, 14, 9, 2, i % 8 === 0 ? '#ff5a5f' : '#e8e8f0');
    for (let k = 0; k < 3; k++) { const v = 0.58 + k * 0.13; circ(c, bx + (tx - bx) * v, y - 92 - v * 100, 3.6, ['#ff6f61', '#ffd166', '#4ecdc4', '#8fa8ff'][(i + k) % 4]); }
  }
  box(c, x - 8, y - 96, w + 16, 22, 8, era < 2 ? '#5a3622' : '#1e1c26');
  rect(c, x + 10, y - 74, w - 20, 74, lg(c, 0, y - 74, 0, y, dark(body, 0.3), dark(body, 0.6)));
  rect(c, x + 10, y - 74, 30, 74, body); rect(c, x + w - 40, y - 74, 30, 74, body);
}
function neon(c, s, x, y, size, col, t, flick = 1) {
  const a = flick * (0.85 + 0.15 * Math.sin(t * 3)) * (Math.sin(t * 23) > 0.995 ? 0.4 : 1);
  c.save(); c.shadowColor = col; c.shadowBlur = 24 * a; c.globalAlpha = a;
  text(c, s, x, y, size, light(col, 0.55), { font: 'Shrikhand', weight: 400, stroke: col, sw: 5, max: 380 });
  c.restore(); glow(c, x, y, size * 3.2, col, 0.22 * a);
}
function cat(c, x, y, t, s = 1) {
  c.save(); c.translate(x, y); c.scale(s, s);
  const br = 1 + Math.sin(t * 2) * 0.03;
  curve(c, 30, -12, 70, -10 + Math.sin(t * 1.5) * 14, 62 + Math.sin(t * 1.5) * 8, -40, '#d9822b', 11);
  ell(c, 0, -20, 44, 22 * br, '#f0a040'); for (let i = 0; i < 3; i++) curve(c, -4 + i * 13, -40, i * 13, -28, -2 + i * 13, -18, '#c8701f', 5);
  circ(c, -36, -26, 20, '#f0a040'); poly(c, [-54, -34, -52, -56, -38, -42], '#f0a040'); poly(c, [-34, -42, -22, -56, -18, -34], '#e08a30');
  curve(c, -48, -26, -44, -22, -40, -26, '#4a2a1a', 2.5); curve(c, -34, -26, -30, -22, -26, -26, '#4a2a1a', 2.5); circ(c, -37, -19, 2.5, '#e86a7a');
  ell(c, -30, -4, 12, 6, '#ffd9a0');
  c.restore();
}
function bricks(col, seed = 2) {
  return (c, x, y, w, h) => { const r = rng(seed); rect(c, x, y, w, h, dark(col, 0.35)); for (let j = 0; j * 26 < h; j++) for (let i = -1; i * 64 < w; i++) { const v = r(); rect(c, x + i * 64 + (j % 2) * 32, y + j * 26, 61, 23, v < 0.5 ? mix(col, '#000000', v * 0.3) : mix(col, '#ffd0a0', (v - 0.5) * 0.3)); } rect(c, x, y, w, h, lg(c, 0, y, 0, y + h, 'rgba(20,8,30,0.35)', 'rgba(20,8,30,0)')); };
}
function slats(col) { return (c, x, y, w, h) => { for (let i = 0; i < w; i += 22) { rect(c, x + i, y, 15, h, col); rect(c, x + i, y, 4, h, 'rgba(255,255,255,0.08)'); rect(c, x + i + 15, y, 7, h, dark(col, 0.6)); } }; }

// ---------------------------------------------------------------- the rooms
// state: { era, certs:[..], awards, gear:Set, name }
export function paintRoom(c, tier, S) {
  const T = ERA_TINT[S.era], R = ROOMS[tier], [bx, by, bw] = R.back;
  const certs = S.certs ?? [];
  if (tier === 0) {
    const wall = mix(T.wall, '#e8c9a0', 0.35);
    shell(c, R, { wall, floor: '#a8703f', floorTex: planks('#a8703f', 18), skirt: '#f0e2c8',
      wallTex: (c, x, y, w, h) => { for (let i = 0; i < w; i += 60) rect(c, x + i, y, 30, h, 'rgba(255,255,255,0.10)'); if (S.era === 0) for (let i = 0; i < 40; i++) { const px = x + (i % 8) * 120 + (i / 8 | 0) % 2 * 60 + 30, py = y + 40 + (i / 8 | 0) * 100; for (let k = 0; k < 5; k++) circ(c, px + Math.cos(k * 1.257) * 9, py + Math.sin(k * 1.257) * 9, 7, 'rgba(200,90,50,0.18)'); } } });
    rug(c, R, 0.3, 0.3, 0.78, 0.86, T.acc, '#f2dcae');
    // door on the left wall, shelf on the right
    squad(c, R, 0, 0.3, 0.3, 0.72, 1, '#7a4e32'); squad(c, R, 0, 0.34, 0.33, 0.68, 1, '#f0e2c8'); squad(c, R, 0, 0.39, 0.4, 0.63, 0.6, '#e0d0b4'); squad(c, R, 0, 0.39, 0.68, 0.63, 0.92, '#e0d0b4');
    circ(c, ...sp(R, 0, 0.4, 0.65), 6, '#d9a52a');
    squad(c, R, 1, 0.25, 0.25, 0.7, 0.55, dark(T.acc2, 0.2)); squad(c, R, 1, 0.3, 0.29, 0.65, 0.51, dark(T.acc, 0.1));
    { const [px, py] = sp(R, 1, 0.475, 0.4); c.save(); c.translate(px, py); c.transform(0.6, 0.25, 0, 1, 0, 0); star(c, 0, 0, 50, 5, 0.45, -1.57, '#ffe8b0'); c.restore(); }
    windowFrame(c, 660, 270, 250, 210, S.era, { curtain: T.acc, seed: 5 });
    poster(c, 400, 260, 120, 160, 0, S.era, -0.04); poster(c, 1010, 250, 100, 130, 1, S.era, 0.05);
    if (S.gear?.has('acoustic') || S.gear?.size > 2) foam(c, 380, 450, 5, 2, 40, '#8a8090', '#a098a8'); else poster(c, 535, 300, 80, 105, 3, S.era, 0.03);
    shelf(c, 990, 480, 250, ['records', 'books', 'plant', 'radio'], 7);
    for (let i = 0; i < Math.min(3, S.awards ?? 0); i++) trophy(c, 1030 + i * 40, 480, 0.9);
    certs.slice(0, 1).forEach(k => plaque(c, 1185, 320, 1.1, k));
    // bed on the left
    shadow(c, 420, 800, 230, 30);
    box(c, 300, 520, 250, 150, 14, '#7a4e32'); box(c, 312, 532, 226, 60, 10, '#94623f');
    poly(c, [300, 640, 550, 640, 560, 760, 190, 760], '#f4ecdc');
    poly(c, [262, 680, 553, 680, 560, 770, 180, 770], T.acc2); poly(c, [180, 770, 560, 770, 560, 815, 180, 815], dark(T.acc2, 0.3));
    for (let i = 1; i < 6; i++) { const u = i / 6; line(c, [262 + 291 * u, 680, 180 + 380 * u, 770], alpha('#ffffff', 0.25), 8); }
    line(c, [222, 725, 556, 725], alpha('#ffd166', 0.7), 10);
    box(c, 330, 610, 110, 50, 20, '#ffffff'); box(c, 430, 618, 100, 44, 18, '#efe6f4');
    rect(c, 186, 815, 14, 20, '#5a3622'); rect(c, 540, 815, 14, 20, '#5a3622');
    // desk on the right
    desk(c, 1010, 720, 270, 120);
    speaker(c, 590, 590, 70, 100, '#5a3a2a');
    plant(c, 960, 690, 0.9);
    // clutter on the floor
    for (let i = 0; i < 3; i++) { c.save(); c.translate(1010 + i * 26, 800 + (i % 2) * 12); c.transform(1, 0, -0.5, 0.45, 0, 0); rect(c, 0, 0, 70, 70, [T.acc, '#2b2733', '#f2c14e'][i]); c.restore(); }
  } else if (tier === 1) {
    shell(c, R, { wall: '#8d8794', floor: '#8a8490', skirt: '#5d5866', frame: '#231d2c',
      wallTex: (c, x, y, w, h) => { const r = rng(8); for (let j = 0; j < h; j += 48) for (let i = -60; i < w; i += 110) { rect(c, x + i + (j / 48 % 2) * 55, y + j, 106, 44, `rgba(${r() < 0.5 ? '255,255,255' : '20,10,30'},${r() * 0.08})`); } },
      floorTex: (c, R) => { const r = rng(3); for (let i = 0; i < 60; i++) { const [x, y] = fp(R, r(), r()); ell(c, x, y, 10 + r() * 40, 3 + r() * 8, 'rgba(30,20,40,0.08)'); } for (let i = 1; i < 4; i++) line(c, [...fp(R, i / 4, 0), ...fp(R, i / 4, 1)], 'rgba(30,20,40,0.25)', 2); } });
    // roller door
    rect(c, 560, 250, 480, 400, '#4a4552');
    for (let i = 0; i < 10; i++) { rect(c, 570, 258 + i * 39, 460, 36, lg(c, 0, 258 + i * 39, 0, 294 + i * 39, '#c9c4cc', '#a39dab')); }
    for (let i = 0; i < 4; i++) { skyline(c, 590 + i * 112, 304, 86, 24, S.era, i); }
    // egg-carton foam and posters over the door
    foam(c, 580, 380, 6, 4, 44, '#c8b48c', '#b09c78');
    poster(c, 870, 370, 130, 170, 2, S.era, 0.03);
    rug(c, R, 0.22, 0.28, 0.8, 0.9, '#7a2f4a', '#e0a85a', 1);
    // pegboard left
    box(c, 290, 260, 230, 170, 4, '#b98a5a'); for (let i = 0; i < 11; i++) for (let j = 0; j < 8; j++) circ(c, 302 + i * 20.5, 272 + j * 20.5, 2, '#7a5434');
    line(c, [330, 290, 330, 390], '#c0392b', 9); rect(c, 312, 284, 36, 16, '#555'); line(c, [380, 290, 390, 400], '#888c98', 8); circ(c, 380, 292, 12, '#888c98'); c.strokeStyle = '#e8743b'; c.lineWidth = 7; c.beginPath(); c.arc(460, 345, 36, 0, TAU); c.stroke(); c.beginPath(); c.arc(460, 345, 26, 0, TAU); c.stroke();
    shelf(c, 1080, 330, 240, ['box', 'records', 'radio'], 11, '#5d5866'); shelf(c, 1080, 440, 240, ['records', 'box', 'books'], 12, '#5d5866');
    squad(c, R, 0, 0.2, 0.3, 0.75, 0.62, dark(T.acc, 0.25)); squad(c, R, 1, 0.25, 0.28, 0.7, 0.6, dark(T.acc2, 0.3));
    for (let i = 0; i < Math.min(4, certs.length); i++) { const [px, py] = sp(R, i % 2, 0.36 + (i >> 1) * 0.24, 0.45); c.save(); c.translate(px, py); c.transform(0.55, i % 2 ? 0.3 : -0.3, 0, 1, 0, 0); plaque(c, 0, 0, 1.2, certs[i]); c.restore(); }
    for (let i = 0; i < Math.min(4, S.awards ?? 0); i++) trophy(c, 1110 + i * 50, 440, 1);
    sofa(c, 270, 700, 250, '#6a7a4a');
    ampStack(c, 1130, 700, 1.05); ampStack(c, 1270, 720, 0.8, '#3a2a22');
    guitarOnStand(c, 560, 690, T.acc, 0.95, 0.05);
    box(c, 300, 760, 60, 70, 6, '#c0392b'); rect(c, 300, 780, 60, 22, '#f0e6d0'); ell(c, 330, 760, 30, 8, '#ddd');
  } else if (tier === 2) {
    shell(c, R, { wall: '#9a5444', floor: '#7a4a30', floorTex: planks('#7a4a30', 26), wallTex: bricks('#a65a48'), skirt: '#2e2430', frame: '#1f1826', rim: '#d8c8b8' });
    // big factory windows
    windowFrame(c, 250, 200, 300, 300, S.era, { cols: 3, rows: 3, frame: '#2a2630', seed: 21 });
    // vocal booth on the right
    box(c, 1040, 230, 330, 400, 6, '#2e2836');
    rect(c, 1060, 250, 290, 380, lg(c, 0, 250, 0, 630, '#3d3350', '#5a4870'));
    foam(c, 1070, 262, 9, 6, 30, '#6a5a88', '#7d6c9c');
    rect(c, 1060, 560, 290, 70, '#4a3a50');
    line(c, [1205, 630, 1205, 420], '#15131a', 5); box(c, 1193, 380, 24, 50, 12, '#d0d0dc'); c.strokeStyle = '#15131a'; c.lineWidth = 3; c.beginPath(); c.arc(1240, 400, 20, 0, TAU); c.stroke();
    // wooden diffuser centre
    c.save(); c.beginPath(); c.rect(610, 330, 380, 200); c.clip(); slats('#b07a48')(c, 610, 330, 380, 200); c.restore();
    rug(c, R, 0.18, 0.22, 0.84, 0.92, dark(T.acc2, 0.35), '#e8c48a');
    for (let i = 0; i < 6; i++) { const [px, py] = sp(R, i % 2, 0.25 + (i >> 1) * 0.25, 0.42); if (i < certs.length) { c.save(); c.translate(px, py); c.transform(0.55, i % 2 ? 0.3 : -0.3, 0, 1, 0, 0); plaque(c, 0, 0, 1.25 - (i >> 1) * 0.12, certs[i]); c.restore(); } else squad(c, R, i % 2, 0.17 + (i >> 1) * 0.25, 0.3, 0.33 + (i >> 1) * 0.25, 0.56, i % 4 < 2 ? '#3d3350' : dark(T.acc, 0.4)); }
    // pipes
    rect(c, bx, by + 14, bw, 12, '#3a3440'); rect(c, bx, by + 16, bw, 3, '#6a6474');
    speaker(c, 600, 520, 80, 130); speaker(c, 930, 520, 80, 130);
    for (let i = 0; i < Math.min(5, S.awards ?? 0); i++) trophy(c, 720 + i * 42, 560, 1);
    rect(c, 700, 560, 210, 10, '#3a2a22'); rect(c, 700, 570, 210, 70, '#2e2430');
    for (let i = 0; i < 26; i++) rect(c, 708 + i * 7.6, 584, 6, 50, ['#c8553d', '#e9b23a', '#3f8f8a', '#f0e6d0', '#5a4a8a'][(i * 7) % 5]);
    sofa(c, 215, 690, 270, dark(T.acc, 0.25));
    plant(c, 540, 668, 1.15, '#e8dcc8'); plant(c, 1400, 700, 1.2, '#2e2836');
    guitarOnStand(c, 1010, 668, '#e9b23a', 0.9, -0.06);
  } else {
    const wood = '#8a5434';
    shell(c, R, { wall: '#3a2c44', floor: '#9a6a44', floorTex: planks('#9a6a44', 30), wallTex: slats(wood), skirt: '#241a2a', frame: '#17121e', rim: '#c89a4a' });
    // control room glass with the skyline beyond
    box(c, 440, 196, 720, 230, 10, '#17121e');
    skyline(c, 456, 212, 688, 198, S.era, 44, S.era !== 0 && S.era !== 3);
    for (const x of [685, 915]) rect(c, x, 212, 8, 198, '#17121e');
    poly(c, [520, 212, 600, 212, 530, 410, 456, 410, 456, 390], 'rgba(255,255,255,0.06)');
    // diffusers and plaques
    for (const sx of [190, 1200]) { box(c, sx, 180, 210, 300, 6, '#241a2a'); const r = rng(sx); for (let i = 0; i < 6; i++) for (let j = 0; j < 9; j++) { const v = r(); rect(c, sx + 10 + i * 32, 190 + j * 31.5, 29, 28, mix('#5a3622', '#d8a066', v)); rect(c, sx + 10 + i * 32, 190 + j * 31.5 + 28 - v * 8, 29, v * 8, 'rgba(0,0,0,0.3)'); } }
    certs.slice(0, 8).forEach((k, i) => plaque(c, 245 + (i % 2) * 100 + (i >= 4 ? 1010 : 0), 260 + ((i >> 1) % 2) * 130, 1.25, k));
    for (let i = 0; i < 6; i++) squad(c, R, i % 2, 0.12 + (i >> 1) * 0.29, 0.2, 0.34 + (i >> 1) * 0.29, 0.75, (i >> 1) % 2 ? dark(T.acc, 0.5) : '#4a3a58');
    rug(c, R, 0.12, 0.3, 0.88, 0.95, '#5a1f3a', '#d9a52a');
    speaker(c, 455, 450, 100, 170, '#1e1a26', 3); speaker(c, 1045, 450, 100, 170, '#1e1a26', 3);
    // velvet lounge on the left
    sofa(c, 175, 668, 250, '#3d2c5a');
    // lounge right with trophies
    box(c, 1210, 520, 200, 110, 6, '#241a2a'); rect(c, 1210, 520, 200, 8, '#d9a52a'); rect(c, 1220, 575, 180, 5, '#d9a52a');
    for (let i = 0; i < Math.min(8, S.awards ?? 0); i++) trophy(c, 1240 + (i % 4) * 46, i < 4 ? 520 : 575 + 50, 0.95);
    plant(c, 1180, 660, 1.1, '#d9a52a');
  }
}

// Moving parts, drawn every frame behind the band. A: { t, on, beat (0..1 pulse), level, rec }
export function animateRoom(c, tier, S, A) {
  const T = ERA_TINT[S.era], { t, on, beat = 0 } = A;
  const pulse = on ? beat : 0;
  if (tier === 0) {
    // sunlight / moonlight from the window
    c.save(); c.globalCompositeOperation = 'lighter';
    poly(c, [660, 660, 910, 660, 1010, 850, 640, 850], lg(c, 0, 660, 0, 850, alpha(T.sky[2], 0.16), alpha(T.sky[2], 0)));
    c.restore();
    fairy(c, 335, 205, 800, 200, 46, 12, t); fairy(c, 800, 200, 1265, 205, 46, 12, t + 2);
    recorder(c, 1110, 590, S.era, t, on, 1);
    if (S.era <= 1 || S.era === 5) lavaLamp(c, 1235, 590, t, S.era === 5 ? '#b48cff' : '#ff5a7a');
    else { line(c, [1240, 590, 1250, 520, 1215, 495], '#2b2733', 6); poly(c, [1195, 480, 1230, 490, 1215, 520, 1180, 505], T.acc); ell(c, 1240, 590, 20, 6, '#2b2733'); glow(c, 1195, 520, 120, '#ffd890', 0.45); }
    cat(c, 400, 715, t, 1.05);
    if (pulse) glow(c, 625, 650, 70, T.acc, 0.3 * pulse);
  } else if (tier === 1) {
    pendant(c, 800, 170, 212, '#3f6a5a');
    fairy(c, 255, 190, 1345, 190, 60, 26, t, [T.acc, '#ffd27a', T.acc2]);
    // worklight sign
    box(c, 300, 470, 200, 60, 8, '#1d1824');
    if (A.rec) { glow(c, 400, 500, 130, '#ff3b3b', 0.5); text(c, 'RECORDING', 400, 501, 28, '#ff6a5a', { weight: 800 }); } else text(c, 'RECORDING', 400, 501, 28, '#5a2a30', { weight: 800 });
    if (pulse) { glow(c, 1130, 620, 120, T.acc, 0.25 * pulse); glow(c, 1270, 660, 90, T.acc2, 0.25 * pulse); }
    // flight case with the recorder on top
    shadow(c, 800, 700, 90, 14); box(c, 725, 630, 150, 70, 6, '#2b2733'); c.strokeStyle = '#a8a8b8'; c.lineWidth = 4; c.strokeRect(729, 634, 142, 62);
    for (const x of [760, 840]) rect(c, x - 8, 655, 16, 12, '#c8c8d4');
    recorder(c, 800, 630, S.era, t, on, 0.85);
  } else if (tier === 2) {
    neon(c, S.name || 'Live', 815, 268, 46, T.acc === '#2f8fdd' ? '#4fc3ff' : light(T.acc, 0.1), t);
    // booth glass
    rect(c, 1060, 250, 290, 380, 'rgba(160,200,255,0.08)'); poly(c, [1100, 250, 1160, 250, 1080, 630, 1060, 630, 1060, 440], 'rgba(255,255,255,0.07)');
    rect(c, 1200, 250, 8, 380, '#2e2836');
    box(c, 1150, 196, 110, 30, 6, '#1d1824'); text(c, 'ON AIR', 1205, 212, 20, A.rec ? '#ff5a5a' : '#5a2a30', { weight: 800 }); if (A.rec) glow(c, 1205, 212, 90, '#ff3b3b', 0.5);
    for (const x of [400, 585]) pendant(c, x, 150, x > 500 ? 180 : 196, '#1f1a26', 0.9);
    if (pulse) for (const x of [640, 970]) glow(c, x, 600, 90, T.acc2, 0.35 * pulse);
    c.save(); c.globalCompositeOperation = 'lighter'; poly(c, [260, 630, 560, 630, 700, 900, 250, 900], lg(c, 0, 630, 0, 900, alpha(T.sky[2], 0.14), alpha(T.sky[2], 0))); c.restore();
  } else {
    // moving stage lights
    const cols = [T.acc, T.acc2, '#ffd166', '#b48cff'];
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 6; i++) {
      const x = 300 + i * 200, sw = Math.sin(t * (on ? 1.2 : 0.4) + i * 1.3) * (on ? 160 : 50), col = cols[i % 4], a = (on ? 0.13 + pulse * 0.1 : 0.06);
      poly(c, [x - 10, 130, x + 10, 130, x + sw + 110, 900, x + sw - 110, 900], lg(c, 0, 130, 0, 900, alpha(col, a * 1.6), alpha(col, 0)));
      ell(c, x + sw, 860 - (i % 2) * 120, 120, 26, alpha(col, a));
    }
    c.restore();
    rect(c, 250, 112, 1100, 10, '#0e0b12');
    for (let i = 0; i < 6; i++) { const x = 300 + i * 200; box(c, x - 14, 116, 28, 20, 6, '#0e0b12'); circ(c, x, 136, 8, light(cols[i % 4], 0.5)); glow(c, x, 140, 44, cols[i % 4], 0.6); }
    // LED strips
    for (let i = 0; i < 24; i++) { const k = on ? 0.5 + 0.5 * Math.sin(t * 6 - i * 0.6) : 0.35; rect(c, 440 + i * 30, 432, 26, 6, alpha(cols[(i >> 2) % 4], 0.3 + k * 0.7)); }
    c.save(); c.strokeStyle = alpha(T.acc2, 0.5 + pulse * 0.5); c.lineWidth = 4; c.beginPath(); c.ellipse(800, 686, 190, 44, 0, 0, Math.PI); c.stroke(); c.restore();
    c.save(); c.translate(800, 612); c.scale(0.62, 0.62); console_(c, -330, 0, 660, t, on, S.era); c.restore();
    // drum riser
    const [rx, ry] = [800, 700];
    ell(c, rx, ry + 6, 190, 44, '#1e1626'); rect(c, rx - 190, ry - 14, 380, 20, '#1e1626'); ell(c, rx, ry - 14, 190, 44, '#3a2c48'); ell(c, rx, ry - 14, 170, 36, dark(T.acc, 0.4));
    neon(c, S.name || 'Live', 800, 168, 36, '#ffcf4a', t);
    if (pulse) for (const x of [505, 1095]) glow(c, x, 540, 130, T.acc, 0.35 * pulse);
  }
}
