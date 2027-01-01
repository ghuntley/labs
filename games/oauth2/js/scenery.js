// Pre-rendered plaza backdrops, one per time of day.
import { canvas, mix, lite, dark, alpha, rr, circ, ell, fillC, fillE, fillR, poly, lg, rg, text, glow, shadow, icon } from './paint.js';
import { rng, TAU } from './util.js';
import * as A from './arena.js';
import { FAMILIES, VALETS } from './content.js';

export const SKIES = [
  { name: 'Morning', sky: ['#6fb7e8', '#bfe3f0', '#ffe9cf'], sea: ['#5fb0c9', '#2f86ad'], sun: '#fff3c4', sunAt: [700, 120], hill: '#8fb4c9', hill2: '#6f9db0',
    floor: '#f1dcc0', floor2: '#e6cba9', prom: '#f6e6cf', tint: '#fff1dc', tintA: 0.0, shade: '#5a4a7a', night: 0, grade: ['#fff2d0', '#c9d8ff'] },
  { name: 'Noon', sky: ['#3f9be6', '#86c9f2', '#d8f1f7'], sea: ['#35b3c9', '#1b7fb0'], sun: '#ffffff', sunAt: [860, 60], hill: '#7fb0c4', hill2: '#5c9aa6',
    floor: '#f3e2c8', floor2: '#e8d2b2', prom: '#f8ecd8', tint: '#ffffff', tintA: 0, shade: '#4a4a7a', night: 0, grade: ['#ffffff', '#d6e4ff'] },
  { name: 'Afternoon', sky: ['#4f93d6', '#a9cfe6', '#ffe2b0'], sea: ['#3fa3bd', '#22709f'], sun: '#fff0c0', sunAt: [980, 95], hill: '#8aa6bf', hill2: '#6c93a3',
    floor: '#f2d9b8', floor2: '#e5c6a0', prom: '#f7e3c6', tint: '#ffcf8a', tintA: 0.06, shade: '#5a3f6e', night: 0, grade: ['#ffeccc', '#cfc8f0'] },
  { name: 'Golden hour', sky: ['#5b6fc0', '#e79a9a', '#ffd08a'], sea: ['#c98a8f', '#4a5a9a'], sun: '#ffe2a0', sunAt: [860, 168], hill: '#a77a9e', hill2: '#7d6292',
    floor: '#efcba6', floor2: '#e2b691', prom: '#f6d9b6', tint: '#ff9a50', tintA: 0.1, shade: '#5b2f6a', night: 0.15, grade: ['#ffd9a0', '#b9a0e0'] },
  { name: 'Dusk', sky: ['#2c2f78', '#8a4f9a', '#f58f6e'], sea: ['#8a5a94', '#2f3474'], sun: '#ffb27a', sunAt: [900, 196], hill: '#5d4682', hill2: '#463a70',
    floor: '#c4a0a6', floor2: '#b08c9c', prom: '#d4aeac', tint: '#6a3fa0', tintA: 0, shade: '#2a1850', night: 0.55, grade: ['#ffc0a0', '#8070c8'] },
  { name: 'Night', sky: ['#0d1238', '#232a66', '#4a3f86'], sea: ['#2c3a7a', '#141a48'], sun: '#f4f1ff', sunAt: [820, 84], hill: '#262c62', hill2: '#1c2150',
    floor: '#5d5c94', floor2: '#525184', prom: '#6a68a0', tint: '#2a2a80', tintA: 0, shade: '#0c0a30', night: 1, grade: ['#a0a8ff', '#6060b0'] },
];

export const tone = (S, c) => (S.night > 0.2 ? mix(c, S.night > 0.7 ? '#262a66' : '#7a4f96', S.night > 0.7 ? 0.56 : S.night * 0.48) : S.night ? mix(c, '#ff9a6a', 0.08) : c);
const X0 = -420, X1 = A.W + 420, Y0 = -420, Y1 = A.H + 520;
const BASE = 300, HORIZON = 196;
export const LAMPS = [[462, 474], [708, 474], [922, 474], [1168, 474]];

export function paintBackdrop(i, scale) {
  const S = SKIES[i];
  const c = canvas((X1 - X0) * scale, (Y1 - Y0) * scale), g = c.getContext('2d');
  g.scale(scale, scale); g.translate(-X0, -Y0);
  const r = rng(11), t = col => tone(S, col), night = S.night > 0.7;

  // ---- sky
  g.fillStyle = S.sky[0]; g.fillRect(X0, Y0, X1 - X0, 700);
  g.fillStyle = lg(g, 0, -60, 0, HORIZON, S.sky[0], S.sky[1], S.sky[2]); g.fillRect(X0, -60, X1 - X0, HORIZON + 64);
  if (S.night > 0.5) for (let k = 0; k < 260; k++) fillC(g, r.range(X0, X1), r.range(Y0, 170), r.range(0.6, 1.9), `rgba(255,255,255,${r.range(0.25, 0.95) * S.night})`);
  const sx = S.sunAt[0], sy = Math.min(S.sunAt[1] + 10, 200);
  glow(g, sx, sy, 340, S.sun, night ? 0.25 : 0.6); glow(g, sx, sy, 120, S.sun, night ? 0.4 : 0.8);
  if (night) {
    const m = canvas(80, 80), q = m.getContext('2d'); fillC(q, 40, 40, 26, S.sun); q.globalCompositeOperation = 'destination-out'; fillC(q, 52, 32, 23, '#000'); g.drawImage(m, sx - 40, sy - 40);
  } else fillC(g, sx, sy, 30, mix(S.sun, '#ffffff', 0.5));
  if (!night) for (let k = 0; k < 20; k++) {
    const cx = r.range(X0, X1), cy = r.range(-200, 130), w = r.range(70, 180), sc = w / 140;
    const top = mix('#ffffff', S.sky[2], 0.2 + S.night), bot = mix(mix(S.sky[1], S.sky[2], 0.6), '#8a7ab0', 0.18);
    const puffs = Array.from({ length: 7 }, (_, j) => { const u = j / 6; return [cx + (u - 0.5) * w, (12 + 24 * Math.sin(u * Math.PI)) * r.range(0.75, 1.2) * sc]; });
    g.save(); g.globalAlpha = 0.9 - S.night * 0.8;
    g.beginPath(); g.rect(cx - w, cy - 100, w * 2, 104); g.clip();
    const blob = (dy, k2, col) => { g.fillStyle = col; g.beginPath(); for (const [px, pr] of puffs) { g.moveTo(px + pr * k2, cy + dy); g.arc(px - pr * (1 - k2) * 0.5, cy - pr * 0.3 + dy, pr * k2, 0, TAU); } g.rect(cx - w / 2, cy - 10 + dy, w, 20); g.fill(); };
    blob(0, 1, bot); blob(-5 * sc - 2, 0.93, top);
    g.restore();
  }
  // ---- headlands and a far lighthouse isle
  const ridge = (x0, x1, hgt, col, seed, peak = 0.5) => {
    const q = rng(seed); g.fillStyle = col; g.beginPath(); g.moveTo(x0, HORIZON + 2);
    const ph = q() * 9;
    for (let x = x0; x <= x1; x += 10) { const u = (x - x0) / (x1 - x0), e = Math.sin(Math.PI * Math.pow(u, Math.log(0.5) / Math.log(peak))); g.lineTo(x, HORIZON - hgt * Math.pow(e, 0.8) * (0.85 + 0.15 * Math.sin(x * 0.03 + ph) + 0.05 * Math.sin(x * 0.11))); }
    g.lineTo(x1, HORIZON + 2); g.fill();
  };
  ridge(380, 900, 70, mix(S.hill, S.sky[2], 0.35), 3, 0.3); ridge(820, 1300, 84, mix(S.hill, S.sky[2], 0.3), 5, 0.7);
  ridge(-420, 300, 120, S.hill, 8); ridge(1300, 2100, 130, S.hill, 9);
  ridge(480, 760, 44, S.hill2, 4, 0.35); ridge(930, 1200, 50, S.hill2, 6, 0.6);
  for (let k = 0; k < 40; k++) { const x = r.range(960, 1110), y = HORIZON - r.range(2, 26 * Math.sin(((x - 930) / 270) * Math.PI)); g.fillStyle = S.night > 0.5 ? (r() < 0.7 ? '#ffd98a' : '#e8a0c0') : r.pick(['#fff4e6', '#ffd9c0', '#f6c0a0', '#ffffff']); g.fillRect(x, y, r.range(5, 9), r.range(4, 8)); if (S.night < 0.5) { g.fillStyle = '#d8705a'; g.fillRect(x, y - 2, 8, 2.5); } }
  // lighthouse
  poly(g, [640, 170, 644, 132, 652, 132, 656, 170], t('#fff6ea')); g.fillStyle = t('#e0504a'); g.fillRect(642, 146, 12, 7); g.fillRect(641, 160, 14, 6);
  fillC(g, 648, 128, 5, '#fff0a0'); if (S.night > 0.1) glow(g, 648, 128, 50, '#ffe9a0', 0.8);

  // ---- sea
  g.fillStyle = lg(g, 0, HORIZON, 0, BASE, S.sea[0], S.sea[1]); g.fillRect(X0, HORIZON, X1 - X0, BASE - HORIZON);
  g.fillStyle = alpha(S.sky[2], 0.5); g.fillRect(X0, HORIZON, X1 - X0, 3);
  for (let k = 0; k < 420; k++) {
    const y = HORIZON + 4 + Math.pow(r(), 1.3) * 100, near = r() < 0.45, x = near ? sx + r.range(-1, 1) * r() * (40 + (y - HORIZON) * 2.2) : r.range(X0, X1);
    g.fillStyle = alpha(near ? S.sun : '#ffffff', near ? r.range(0.35, 0.9) : r.range(0.07, 0.22));
    g.fillRect(x, y, r.range(5, 16) * (0.6 + (y - HORIZON) / 60), 1.5 + (y - HORIZON) / 60);
  }

  // ---- ground base: garden lawn everywhere, paving laid over it
  const grass = t('#7dbb62'), grassD = t('#5a9e55');
  g.fillStyle = lg(g, 0, 440, 0, 1100, grass, grassD); g.fillRect(X0, 440, X1 - X0, Y1);
  for (let k = 0; k < 5000; k++) { const x = r.range(X0, X1), y = r.range(450, Y1); g.fillStyle = alpha(t(r() < 0.5 ? '#b5e08a' : '#3f8a50'), r.range(0.2, 0.5)); g.fillRect(x, y, 2.5, r.range(3, 7)); }

  // promenade
  g.fillStyle = S.prom; g.fillRect(X0, BASE - 10, X1 - X0, A.DIV_Y - BASE + 6);
  for (let y = BASE, row = 0; y < A.DIV_Y; y += 30, row++) {
    const h = 30 + 0;
    for (let x = X0 - (row % 2) * 50; x < X1; x += 100) {
      g.fillStyle = r() < 0.5 ? alpha('#ffffff', r.range(0, 0.16)) : alpha(S.shade, r.range(0, 0.07)); g.fillRect(x, y, 100, h);
      g.fillStyle = alpha(S.shade, 0.1); g.fillRect(x, y, 100, 1.3); g.fillRect(x, y, 1.3, h);
    }
  }
  // carpet runner along the front channel
  const run = t('#d9674f');
  g.fillStyle = alpha(run, 0.16); g.fillRect(X0, 366, X1 - X0, 62);
  g.fillStyle = alpha(run, 0.4); g.fillRect(X0, 364, X1 - X0, 3); g.fillRect(X0, 427, X1 - X0, 3);
  for (let x = X0; x < X1; x += 40) poly(g, [x, 397, x + 10, 389, x + 20, 397, x + 10, 405], alpha(run, 0.22));
  g.fillStyle = alpha(t('#b98a6a'), 0.35); for (let x = X0; x < X1; x += 20) { g.fillRect(x, 452, 10, 8); g.fillRect(x + 10, 460, 10, 8); }

  // garden paving: one soft-edged court linking the gaps and the vaults
  const court = (q, grow, col) => {
    q.fillStyle = col; q.strokeStyle = col; q.lineJoin = 'round'; q.lineCap = 'round';
    const line = (w, ...p) => { q.lineWidth = w + grow * 2; q.beginPath(); q.moveTo(p[0], p[1]); for (let k = 2; k < p.length; k += 2) q.lineTo(p[k], p[k + 1]); q.stroke(); };
    line(170, ...A.VAULTS.flatMap(v => [v.x, v.y + 6]));
    const neck = (x, w) => { q.beginPath(); q.moveTo(x - w / 2 - 40 - grow, 440); q.lineTo(x + w / 2 + 40 + grow, 440); q.lineTo(x + w / 2 + 40 + grow, 474); q.quadraticCurveTo(x + w / 2 + grow, 478, x + w / 2 + grow, 530); q.lineTo(x + w / 2 + grow, 600); q.lineTo(x - w / 2 - grow, 600); q.lineTo(x - w / 2 - grow, 530); q.quadraticCurveTo(x - w / 2 - grow, 478, x - w / 2 - 40 - grow, 474); q.fill(); };
    neck(290, 230); neck(815, 150); neck(1320, 220);
    line(110, 330, 580, 610, 650);
    line(120, 815, 580, 815, 600, 880, 742);
    line(100, 815, 590, 610, 650); line(100, 815, 590, 1150, 650);
    line(120, 1320, 580, 1300, 640, 1400, 742); line(100, 1300, 600, 1150, 650);
    for (const v of A.VAULTS) { ell(q, v.x, v.y + 8, 158 + grow, 104 + grow); q.fill(); }
    for (const v of A.VIP_SPOTS) { ell(q, v.x, v.y, 62 + grow, 40 + grow); q.fill(); }
    rr(q, 100 - grow, 530 - grow, 340 + grow * 2, 310 + grow * 2, 70 + grow); q.fill();
  };
  g.fillStyle = alpha(S.shade, 0.25); g.fillRect(X0, A.DIV_Y - 4, X1 - X0, 16);
  g.fillStyle = t('#e8d3b8'); g.fillRect(X0, A.DIV_Y - 8, X1 - X0, 10);
  g.save(); g.beginPath(); g.rect(X0, A.DIV_Y - 6, X1 - X0, 900); g.clip();
  g.save(); g.translate(0, 6); court(g, 8, alpha(S.shade, 0.25)); g.restore();
  court(g, 7, t('#fff3de'));
  const m = canvas(c.width, c.height), q = m.getContext('2d');
  q.setTransform(g.getTransform());
  court(q, 0, '#000');
  q.globalCompositeOperation = 'source-in'; q.fillStyle = S.floor; q.fillRect(X0, 380, X1 - X0, 700);
  q.globalCompositeOperation = 'source-atop';
  // fan cobbles
  for (let y = 440, row = 0; y < 900; y += 18, row++) for (let x = 60 + (row % 2) * 18; x < 1600; x += 36) {
    q.fillStyle = r() < 0.5 ? alpha(S.floor2, r.range(0.5, 1)) : alpha('#ffffff', r.range(0.05, 0.3));
    q.beginPath(); q.ellipse(x, y, 17, 10, 0, 0, Math.PI); q.fill();
    q.strokeStyle = alpha(S.shade, 0.09); q.lineWidth = 1.2; q.beginPath(); q.ellipse(x, y, 17, 10, 0, 0, Math.PI); q.stroke();
  }
  // café corner: checker tiles
  q.save(); rr(q, 112, 548, 316, 280, 60); q.clip();
  q.fillStyle = t('#e9b48c'); q.fillRect(100, 540, 340, 300);
  for (let j = 0; j < 8; j++) for (let i2 = 0; i2 < 9; i2++) { // terracotta tiles
    q.fillStyle = t(mix('#eab592', '#dc9a78', r())); rr(q, 113 + i2 * 40, 549 + j * 40, 38, 38, 5); q.fill();
    if ((i2 + j) % 2 === 0) { const x = 132 + i2 * 40, y = 568 + j * 40; poly(q, [x, y - 9, x + 9, y, x, y + 9, x - 9, y], alpha(t('#fff0d8'), 0.55)); }
  }
  q.restore();
  q.strokeStyle = t('#c9705a'); q.lineWidth = 4; rr(q, 112, 548, 316, 280, 60); q.stroke();
  q.fillStyle = lg(q, 0, 470, 0, 530, S.prom, alpha(S.prom, 0)); q.fillRect(0, 440, 1600, 90);
  // open the joins with the promenade
  g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.drawImage(m, 0, 0); g.restore(); g.restore();

  // mosaic medallions under each vault
  A.VAULTS.forEach((v, k) => {
    const F = FAMILIES[k], y = v.y + 8;
    fillE(g, v.x, y, 132, 90, mix(S.prom, t(F.color), 0.14));
    g.strokeStyle = alpha(t(F.color), 0.6); g.lineWidth = 4; ell(g, v.x, y, 132, 90); g.stroke();
    for (let n = 0; n < 24; n++) {
      const a = (n / 24) * TAU, b = a + TAU / 48;
      if (n % 2) continue;
      g.fillStyle = alpha(t(F.color), 0.3); g.beginPath();
      g.ellipse(v.x, y, 126, 85, 0, a, b + TAU / 48); g.ellipse(v.x, y, 108, 72, 0, b + TAU / 48, a, true); g.fill();
    }
    g.strokeStyle = alpha(t(F.dark), 0.25); g.lineWidth = 2; ell(g, v.x, y, 100, 66); g.stroke();
  });
  // scattered petals and flowers in the grass
  const fl = ['#ff7a8a', '#ffd35a', '#ffffff', '#c58aff', '#ff9a5a'];
  for (let k = 0; k < 90; k++) {
    const cx = r.range(X0, X1), cy = r.range(500, Y1);
    if (cx > 80 && cx < 1560 && cy < 880 && !inGrass(cx, cy)) continue;
    const col = t(r.pick(fl));
    for (let j = 0; j < 9; j++) fillC(g, cx + r.range(-26, 26), cy + r.range(-12, 12), r.range(2, 3.6), col);
  }

  // sea wall
  g.fillStyle = alpha(S.shade, 0.22); g.fillRect(X0, BASE, X1 - X0, 14);
  g.fillStyle = t('#e6d0b4'); g.fillRect(X0, BASE - 12, X1 - X0, 14);
  for (let x = X0; x < X1; x += 14) { fillR(g, x, BASE - 32, 8, 22, 3, t('#fff4e2')); g.fillStyle = t('#d8c0a4'); g.fillRect(x + 5, BASE - 30, 3, 19); }
  g.fillStyle = t('#fff8ea'); g.fillRect(X0, BASE - 40, X1 - X0, 9); g.fillStyle = t('#d3b99c'); g.fillRect(X0, BASE - 32, X1 - X0, 3);

  // back channel pylons and tube
  for (let x = 590; x < 1110; x += 104) {
    g.fillStyle = t('#3a4470'); g.fillRect(x - 4, A.TUBE_Y, 8, BASE - 36 - A.TUBE_Y);
    fillR(g, x - 9, BASE - 46, 18, 10, 3, t('#3a4470')); fillR(g, x - 8, A.TUBE_Y + 8, 16, 8, 3, t('#e0a83a'));
  }
  paintTube(g, S);

  // building shadows across the promenade
  g.save(); g.beginPath(); g.rect(X0, BASE, X1 - X0, 400); g.clip();
  for (let k = 0; k < 8; k++) { const d = 10 + k * 9; g.fillStyle = alpha(S.shade, 0.035);
    for (const [a, b] of [[90, 545], [1100, 1545]]) { poly(g, [a, BASE, b, BASE, b + d * 0.7, BASE + d, a + d * 0.7, BASE + d]); g.fill(); } }
  g.restore();

  paintHall(g, S, r);
  paintServer(g, S, r);

  // hedges framing the sides and bottom
  for (let y = 500; y < 1000; y += 30) for (let d = 0; d < 6; d++) {
    bush(g, 40 - d * 62 + r.range(-10, 10) - (y > 520 && y < 840 ? 6 : 0), y + r.range(-8, 8), r.range(26, 36), S, r, d === 0);
    bush(g, 1578 + d * 62 + r.range(-10, 10), y + r.range(-8, 8), r.range(26, 36), S, r, d === 0);
  }
  for (let row = 0; row < 5; row++) for (let x = X0; x < X1; x += r.range(40, 70)) { if (row === 0 && r() < 0.3) continue; bush(g, x, 905 + row * 70 + r.range(-10, 14), r.range(26, 40) + row * 3, S, r, r() < 0.5); }

  // pools of lamplight
  if (S.night > 0.3) {
    g.globalCompositeOperation = 'lighter';
    const pool = (x, y, rad, col, a) => { g.save(); g.translate(x, y); g.scale(1, 0.5); glow(g, 0, 0, rad, col, a * S.night); g.restore(); };
    const boost = S.night > 0.7 ? 1.25 : 0.8;
    for (const [x, y] of LAMPS) { pool(x, y + 6, 210, '#ff9a40', 0.42 * boost); pool(x, y + 6, 90, '#ffc070', 0.3 * boost); }
    for (const d of A.DOORS) pool(d.x, 335, 100, '#ff9a40', 0.3 * boost);
    pool(A.GATE.x, 345, 220, '#ffa850', 0.45 * boost); pool(270, 690, 280, '#ff9a50', 0.36 * boost); pool(830, 390, 320, '#ff9a50', 0.25 * boost);
    A.VAULTS.forEach((v, k) => pool(v.x, v.y + 10, 200, FAMILIES[k].color, 0.36 * boost));
    g.globalCompositeOperation = 'source-over';
  } else {
    // broad soft sunlight variation
    g.globalCompositeOperation = 'soft-light';
    g.fillStyle = lg(g, 200, 300, 1400, 900, 'rgba(255,240,200,.55)', 'rgba(255,255,255,0)', 'rgba(60,40,120,.35)');
    g.fillRect(X0, BASE, X1 - X0, Y1);
    g.globalCompositeOperation = 'source-over';
  }
  return { c, x: X0, y: Y0, w: X1 - X0, h: Y1 - Y0 };
}
function inGrass(x, y) {
  if (x < 470 && y > 500) return false;
  if (A.VAULTS.some(v => Math.hypot((x - v.x) / 190, (y - v.y - 8) / 150) < 1)) return false;
  if (Math.abs(x - 815) < 90 || Math.abs(x - 1300) < 90 || (y > 590 && y < 830)) return false;
  return !A.VIP_SPOTS.some(v => Math.hypot(x - v.x, y - v.y) < 90);
}

function paintTube(g, S) {
  const t = c => tone(S, c), y = A.TUBE_Y, x0 = 520, x1 = 1130;
  g.fillStyle = 'rgba(20,30,70,.35)'; g.fillRect(x0, y - 13, x1 - x0, 26);
  g.fillStyle = lg(g, 0, y - 13, 0, y + 13, S.night > 0.5 ? '#6fd8ff' : '#d8f6ff', S.night > 0.5 ? '#2a78c0' : '#8fd0ea', S.night > 0.5 ? '#1c4a90' : '#5aa6cc');
  g.globalAlpha = 0.92; g.fillRect(x0, y - 11, x1 - x0, 22); g.globalAlpha = 1;
  g.fillStyle = 'rgba(255,255,255,.75)'; g.fillRect(x0, y - 8, x1 - x0, 3);
  for (let x = 590; x < 1110; x += 104) { fillR(g, x - 7, y - 15, 14, 30, 4, t('#c8862a')); fillR(g, x - 7, y - 15, 14, 12, 4, t('#ffd36a')); }
}

export function bush(g, x, y, s, S, r, flowers) {
  const t = c => tone(S, c);
  fillE(g, x + s * 0.2, y + s * 0.5, s, s * 0.45, alpha(S.shade, 0.25));
  const blobs = [[-0.5, 0.1, 0.62], [0.5, 0.12, 0.6], [0, -0.2, 0.75]];
  for (const [a, b, k] of blobs) fillC(g, x + a * s, y + b * s, k * s, t('#3f8550'));
  for (const [a, b, k] of blobs) fillC(g, x + a * s - s * 0.08, y + b * s - s * 0.12, k * s * 0.8, t('#58a35a'));
  for (const [a, b, k] of blobs) fillC(g, x + a * s - s * 0.2, y + b * s - s * 0.28, k * s * 0.42, t('#86c46a'));
  if (flowers || r() < 0.5) { const col = t(r.pick(['#ff6f91', '#ffd35a', '#ff9a5a', '#f4f0ff'])); for (let k = 0; k < 6; k++) fillC(g, x + r.range(-0.8, 0.8) * s, y + r.range(-0.6, 0.4) * s, s * 0.1, col); }
}

function arch(g, x, y, w, h) { // x centre, y bottom
  g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h + w / 2); g.arc(x, y - h + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w / 2, y); g.closePath();
}
function windowAt(g, x, y, w, h, S, lit, frame = '#fff6e6') {
  arch(g, x, y + 3, w + 8, h + 7); g.fillStyle = tone(S, frame); g.fill();
  arch(g, x, y, w, h);
  g.fillStyle = lit ? lg(g, 0, y - h, 0, y, '#ffe7a0', '#ffb85a') : lg(g, x - w / 2, y - h, x + w / 2, y, tone(S, '#7fb6d6'), tone(S, '#3d5f8f'));
  g.fill();
  g.fillStyle = tone(S, frame); g.fillRect(x - 1.5, y - h, 3, h); g.fillRect(x - w / 2, y - h * 0.5, w, 3);
}


function awning(g, x, y, w, col, S, drop = 20) {
  const n = 6, t = c => tone(S, c);
  g.fillStyle = 'rgba(50,20,50,.18)'; g.fillRect(x - w / 2 + 4, y + drop, w - 8, 12);
  for (let k = 0; k < n; k++) {
    const a = x - w / 2 + (k * w) / n, b = a + w / n, ia = x - w / 2 + 8 + (k * (w - 16)) / n, ib = ia + (w - 16) / n;
    const cc = k % 2 ? t('#fffaf0') : t(col);
    g.fillStyle = cc; g.beginPath(); g.moveTo(ia, y); g.lineTo(ib, y); g.lineTo(b, y + drop); g.arc((a + b) / 2, y + drop, w / n / 2, 0, Math.PI); g.closePath(); g.fill();
  }
  g.fillStyle = lg(g, 0, y, 0, y + drop, 'rgba(255,255,255,.25)', 'rgba(60,20,60,.12)');
  poly(g, [x - w / 2 + 8, y, x + w / 2 - 8, y, x + w / 2, y + drop, x - w / 2, y + drop]); g.fill();
}

function paintHall(g, S, r) {
  const t = c => tone(S, c), lit = S.night > 0.3;
  const x0 = 92, x1 = 526, top = 168, cx = 309;
  // side face for depth
  poly(g, [x1, top, x1 + 22, top + 12, x1 + 22, BASE - 4, x1, BASE], t('#d9b48e'));
  // roof block
  const roof = [x0 - 16, top + 4, x0 + 34, top - 58, x1 - 30, top - 58, x1 + 30, top + 8];
  poly(g, roof, t('#c9503f'));
  g.save(); poly(g, roof); g.clip();
  for (let y = top - 60, k = 0; y < top + 8; y += 10, k++) for (let x = x0 - 20 + (k % 2) * 9; x < x1 + 40; x += 18) { g.fillStyle = t(mix('#f08462', '#c24a3c', r())); g.beginPath(); g.arc(x, y, 9.5, 0, Math.PI); g.fill(); }
  g.fillStyle = lg(g, x0, top - 60, x1, top, 'rgba(255,240,210,.3)', 'rgba(70,10,50,.3)'); g.fillRect(x0 - 20, top - 62, 520, 80);
  g.restore();
  fillR(g, x0 + 30, top - 63, x1 - x0 - 56, 8, 4, t('#a83c38'));
  // chimneys
  for (const x of [150, 462]) { fillR(g, x, top - 84, 24, 40, 2, t('#f3dcc0')); fillR(g, x - 4, top - 90, 32, 10, 3, t('#c9503f')); }
  // gable sign
  g.fillStyle = t('#fff1dc'); g.beginPath(); g.moveTo(cx - 120, top); g.lineTo(cx - 120, top - 40); g.quadraticCurveTo(cx, top - 110, cx + 120, top - 40); g.lineTo(cx + 120, top); g.fill();
  g.strokeStyle = t('#2fa39a'); g.lineWidth = 7; g.beginPath(); g.moveTo(cx - 124, top - 38); g.quadraticCurveTo(cx, top - 114, cx + 124, top - 38); g.stroke();
  fillC(g, cx, top - 84, 9, t('#f0b840'));
  // body
  g.fillStyle = lg(g, 0, top, 0, BASE, t('#fff3de'), t('#f4d6b2')); g.fillRect(x0, top, x1 - x0, BASE - top);
  fillR(g, x0 - 18, top - 4, x1 - x0 + 44, 13, 5, t('#fffaf0'));
  g.fillStyle = 'rgba(90,40,60,.16)'; g.fillRect(x0, top + 9, x1 - x0, 7);
  fillR(g, cx - 104, top - 46, 208, 40, 12, t('#1f6f78'));
  g.strokeStyle = t('#ffd36a'); g.lineWidth = 2.5; rr(g, cx - 99, top - 41, 198, 30, 8); g.stroke();
  text(g, 'Client Hall', cx, top - 26, { size: 27, f: 'display', c: '#fff3d0' });
  A.DOORS.forEach((d, k) => {
    arch(g, d.x, BASE, 80, 104); g.fillStyle = t('#e0b892'); g.fill();
    arch(g, d.x, BASE, 68, 96); g.fillStyle = '#2a2140'; g.fill();
  });
  for (const x of [203, 309, 415]) {
    fillR(g, x - 6, BASE - 84, 12, 84, 2, t('#fffaf0'));
    fillR(g, x - 8, BASE - 70, 16, 20, 5, t('#3a3350')); fillR(g, x - 5, BASE - 67, 10, 14, 3, lit ? '#ffe9a0' : '#ffe2a8');
    if (lit) glow(g, x, BASE - 60, 46, '#ffb860', 0.8);
  }
  A.DOORS.forEach((d, k) => awning(g, d.x, BASE - 122, 100, VALETS[k].color, S, 18));
  // tube socket
  fillR(g, x1 + 6, A.TUBE_Y - 20, 26, 40, 6, t('#c8862a')); fillR(g, x1 + 6, A.TUBE_Y - 20, 26, 14, 6, t('#ffd36a'));
}

function paintServer(g, S, r) {
  const t = c => tone(S, c), lit = S.night > 0.3;
  const x0 = 1200, x1 = 1540, top = 150, cx = A.GATE.x;
  const navy = t('#34408f'), navyD = t('#232a66'), navyL = t('#5468cc'), stone = t('#fdf3e2'), stoneD = t('#e2cdb2'), gold = t('#f0b840');
  // dome
  g.fillStyle = lg(g, cx - 90, 0, cx + 90, 0, stone, stoneD); g.fillRect(cx - 88, top - 44, 176, 50);
  for (let k = -3; k <= 3; k++) { arch(g, cx + k * 24, top - 12, 12, 24); g.fillStyle = lit ? '#ffd27a' : navy; g.fill(); }
  const dome = () => { g.beginPath(); g.moveTo(cx - 96, top - 42); g.bezierCurveTo(cx - 96, top - 138, cx + 96, top - 138, cx + 96, top - 42); g.closePath(); };
  g.save(); dome(); g.fillStyle = lg(g, cx - 96, top - 110, cx + 96, top - 40, navyL, navy, navyD); g.fill(); g.clip();
  g.strokeStyle = gold; g.lineWidth = 3;
  for (let k = -4; k <= 4; k++) { g.beginPath(); g.moveTo(cx + k * 26, top - 40); g.quadraticCurveTo(cx + k * 27, top - 96, cx, top - 116); g.stroke(); }
  g.fillStyle = 'rgba(255,255,255,.18)'; ell(g, cx - 44, top - 82, 18, 34, 0.7); g.fill();
  g.restore();
  fillR(g, cx - 102, top - 48, 204, 10, 5, gold);
  fillR(g, cx - 11, top - 132, 22, 22, 4, stone); g.fillStyle = gold; g.beginPath(); g.arc(cx, top - 131, 13, Math.PI, 0); g.fill();
  g.fillRect(cx - 2, top - 168, 4, 28);
  // roof
  poly(g, [x0 - 8, top + 4, x0 + 20, top - 18, x1 - 20, top - 18, x1 + 8, top + 4], navyD);
  // body
  g.fillStyle = lg(g, x0, 0, x1, 0, stone, t('#f6e6d0'), stoneD); g.fillRect(x0, top, x1 - x0, BASE - top);
  g.fillStyle = navy; g.fillRect(x0, top + 10, x1 - x0, 32);
  g.fillStyle = gold; g.fillRect(x0, top + 42, x1 - x0, 4);
  fillR(g, x0 - 12, top - 3, x1 - x0 + 24, 14, 5, t('#ffffff'));
  text(g, 'Authorization Server', cx, top + 26, { size: 25, f: 'display', c: '#ffd978' });
  // flanking windows and banners
  for (const s of [-1, 1]) {
    for (const o of [92, 138]) windowAt(g, cx + s * o, BASE - 20, 26, 62, S, lit);
    const bx = cx + s * 115;
    fillR(g, bx - 5, BASE - 100, 10, 100, 1, t('#fffaf0'));
  }
  for (const o of [-160, -62, 62, 160]) {
    const x = cx + o;
    g.fillStyle = 'rgba(60,40,90,.16)'; g.fillRect(x + 5, top + 48, 9, BASE - top - 48);
    g.fillStyle = lg(g, x - 8, 0, x + 8, 0, t('#ffffff'), stoneD); g.fillRect(x - 8, top + 50, 16, BASE - top - 54);
    fillR(g, x - 12, top + 46, 24, 8, 2, gold); fillR(g, x - 12, BASE - 9, 24, 9, 2, stoneD);
  }
  // grand door
  arch(g, cx, BASE, 104, 108); g.fillStyle = gold; g.fill();
  arch(g, cx, BASE, 94, 102); g.fillStyle = navyD; g.fill();
  arch(g, cx, BASE, 78, 94); g.fillStyle = lg(g, 0, BASE - 94, 0, BASE, '#17143a', lit ? '#a0603a' : '#46397a'); g.fill();
  for (let k = 0; k < 3; k++) { fillR(g, cx - 64 - k * 9, BASE - 3 + k * 6, 128 + k * 18, 8, 3, k % 2 ? stoneD : t('#fffaf0')); }

  // /token annex: a squat armoured turret where the tube lands
  const hx = A.HATCH.x;
  g.fillStyle = lg(g, hx - 50, 0, hx + 56, 0, navyL, navy, navyD); rr(g, hx - 48, top + 22, 108, BASE - top - 22, 10); g.fill();
  g.fillStyle = 'rgba(10,10,50,.22)'; for (let y = top + 44; y < BASE; y += 20) g.fillRect(hx - 48, y, 108, 2);
  g.fillStyle = lg(g, hx - 50, 0, hx + 50, 0, t('#ffe08a'), gold, t('#b87a20'));
  g.beginPath(); g.moveTo(hx - 50, top + 26); g.bezierCurveTo(hx - 50, top - 30, hx + 56, top - 30, hx + 56, top + 26); g.fill();
  fillR(g, hx - 56, top + 20, 118, 12, 5, t('#c8862a'));
  fillC(g, hx + 3, top - 18, 7, gold);
  fillC(g, hx, A.TUBE_Y, 35, t('#8a5a1a')); fillC(g, hx, A.TUBE_Y, 32, gold); fillC(g, hx, A.TUBE_Y, 25, '#17143a');
  for (let k = 0; k < 10; k++) { const a = (k / 10) * TAU; fillC(g, hx + Math.cos(a) * 28.5, A.TUBE_Y + Math.sin(a) * 28.5, 2, '#fff3c0'); }
  fillR(g, hx - 38, BASE - 24, 76, 20, 6, '#17143a');
  text(g, '/token', hx, BASE - 13.5, { size: 15, f: 'mono', c: '#ffe08a' });
  if (lit) glow(g, hx, A.TUBE_Y, 70, '#ffc860', 0.5);
}

// ---------- y-sorted props ----------
function sprite(w, h, ax, ay, scale, draw) {
  const c = canvas(w * scale, h * scale), g = c.getContext('2d');
  g.scale(scale, scale); g.translate(ax, ay); draw(g);
  return { c, w, h, ax, ay };
}
function drum(g, x, y, rx, ry, h, c0, c1, c2) {
  g.fillStyle = lg(g, x - rx, 0, x + rx, 0, [0, c1], [0.25, c0], [0.6, c1], [1, c2]);
  g.beginPath(); g.moveTo(x - rx, y - h); g.lineTo(x - rx, y); g.ellipse(x, y, rx, ry, 0, Math.PI, 0, true); g.lineTo(x + rx, y - h); g.closePath(); g.fill();
}

export function paintProps(i, scale) {
  const S = SKIES[i], t = c => tone(S, c), r = rng(99), lit = S.night > 0.3;
  const P = {}, gold = t('#f0b840'), cream = t('#fff6e6');
  P.vaults = FAMILIES.map((F, k) => sprite(220, 250, 110, 200, scale, g => {
    const col = S.night > 0.5 ? mix(F.color, '#34357a', 0.2) : F.color, dk = t(F.dark), lt = lite(col, 0.35);
    shadow(g, 34, 20, 70, 26, 0.3);
    shadow(g, 6, 12, 74, 32, 0.5);
    drum(g, 0, 12, 62, 28, 8, cream, t('#ecdcc6'), t('#c9b098')); fillE(g, 0, 4, 62, 28, cream); fillE(g, 0, 4, 54, 23, mix(cream, col, 0.2));
    drum(g, 0, 2, 43, 19, 62, lt, col, dk);
    g.save(); g.beginPath(); g.rect(-43, -60, 86, 90); g.clip();
    g.fillStyle = 'rgba(255,255,255,.16)'; for (const x of [-34, -24, 26, 35]) g.fillRect(x, -60, 4, 80);
    g.restore();
    g.strokeStyle = gold; g.lineWidth = 4; g.beginPath(); g.ellipse(0, -2, 43, 19, 0, 0, Math.PI); g.stroke();
    arch(g, 0, 21, 48, 64); g.fillStyle = t('#b87a20'); g.fill(); arch(g, 0, 20, 44, 61); g.fillStyle = gold; g.fill();
    arch(g, 0, 20, 35, 55); g.fillStyle = lg(g, 0, -35, 0, 20, '#1e1634', dark(F.dark, 0.45)); g.fill();
    const R = -60;
    drum(g, 0, R + 6, 52, 22, 8, cream, t('#ecdcc6'), t('#c9b098')); fillE(g, 0, R - 2, 52, 22, cream);
    if (k === 0) { // a box camera
      fillR(g, -16, R - 74, 34, 18, 5, dk);
      fillR(g, -42, R - 60, 84, 56, 13, dk); fillR(g, -42, R - 62, 84, 52, 13, lg(g, -40, R - 60, 40, R - 10, lt, col, dk));
      g.save(); rr(g, -42, R - 62, 84, 52, 13); g.clip(); g.fillStyle = cream; g.fillRect(-42, R - 62, 84, 15); g.restore();
      fillR(g, 22, R - 70, 13, 9, 3, gold); fillR(g, -35, R - 58, 14, 8, 2, '#3a3350');
      fillC(g, 2, R - 33, 23, '#2a2440'); fillC(g, 2, R - 33, 19, '#c8c0d8'); fillC(g, 2, R - 33, 15, '#1e1a34');
      g.fillStyle = rg(g, -2, R - 38, 1, 14, '#9ad0ff', '#3a4aa0', '#1e1a34'); circ(g, 2, R - 33, 12); g.fill(); fillC(g, -3, R - 38, 4, '#fff');
    } else if (k === 1) { // pillar box
      drum(g, 0, R - 6, 38, 15, 44, lt, col, dk);
      g.fillStyle = lg(g, -40, 0, 40, 0, lt, col, dk); g.beginPath(); g.ellipse(0, R - 50, 40, 30, 0, Math.PI, 0); g.fill();
      drum(g, 0, R - 46, 44, 17, 7, lt, col, dk); fillE(g, 0, R - 53, 44, 17, col);
      g.fillStyle = lg(g, -40, 0, 40, 0, lt, col, dk); g.beginPath(); g.ellipse(0, R - 54, 38, 28, 0, Math.PI, 0); g.fill();
      fillE(g, -14, R - 68, 10, 5, 'rgba(255,255,255,.4)'); fillC(g, 0, R - 84, 7, gold);
      fillR(g, -20, R - 36, 40, 8, 4, '#1e1634');
      g.save(); g.translate(4, R - 40); g.rotate(-0.2); fillR(g, -15, -22, 30, 22, 3, '#c8d8f0'); icon(g, 'mail', 0, -11, 32, '#ffffff', F.dark); g.restore();
      fillR(g, -20, R - 32, 40, 5, 2, dk);
    } else if (k === 2) { // clock tower
      fillR(g, -32, R - 70, 64, 68, 6, dk); fillR(g, -32, R - 70, 54, 68, 6, lg(g, -32, 0, 22, 0, lt, col));
      poly(g, [-42, R - 66, 0, R - 118, 42, R - 66], dk); poly(g, [-42, R - 66, 0, R - 118, 6, R - 66], col); poly(g, [-42, R - 66, 0, R - 118, -18, R - 66], lt);
      fillR(g, -44, R - 70, 88, 8, 4, gold); fillC(g, 0, R - 120, 6, gold);
      fillR(g, -24, R - 56, 40, 42, 6, '#fffaf0'); g.save(); rr(g, -24, R - 56, 40, 42, 6); g.clip(); g.fillStyle = '#e8504a'; g.fillRect(-24, R - 56, 40, 12); g.restore();
      text(g, '31', -4, R - 28, { size: 22, c: '#2a2440' });
      for (const x of [-14, 6]) fillR(g, x - 2.5, R - 62, 5, 12, 2.5, '#2a2440');
    } else { // gramophone
      fillR(g, -34, R - 32, 68, 30, 7, dk); fillR(g, -34, R - 34, 68, 26, 7, lg(g, -34, 0, 34, 0, lt, col, dk));
      fillR(g, -36, R - 38, 72, 9, 4, gold);
      fillE(g, -4, R - 39, 24, 7, '#1e1a34'); fillE(g, -4, R - 39, 8, 2.6, '#ff7a8a');
      icon(g, 'music', 0, R - 20, 17, '#fff');
      g.strokeStyle = t('#c8862a'); g.lineWidth = 8; g.lineCap = 'round'; g.beginPath(); g.moveTo(24, R - 38); g.bezierCurveTo(40, R - 60, 30, R - 66, 14, R - 70); g.stroke();
      g.fillStyle = lg(g, -30, R - 120, 0, R - 50, t('#fff0a8'), t('#f0b840'), t('#b87a20'));
      g.beginPath(); g.moveTo(18, R - 74); g.quadraticCurveTo(0, R - 80, -22, R - 124); g.lineTo(-40, R - 58); g.quadraticCurveTo(-8, R - 70, 16, R - 64); g.fill();
      g.save(); g.translate(-31, R - 91); g.rotate(0.27);
      fillE(g, 0, 0, 19, 36, t('#ffe08a')); g.fillStyle = rg(g, 4, 2, 2, 32, '#5a300c', t('#b87a20'), t('#f0b840')); ell(g, 0, 0, 15, 31); g.fill();
      g.restore();
    }
    if (lit) glow(g, 0, -8, 54, F.color, 0.55);
  }));

  P.planter = sprite(140, 170, 70, 130, scale, g => {
    shadow(g, 12, 10, 50, 20, 0.45);
    drum(g, 0, 6, 27, 11, 26, cream, t('#ecdcc6'), t('#c9b098'));
    g.strokeStyle = t('#3a78b8'); g.lineWidth = 4; g.beginPath(); g.ellipse(0, -8, 27, 11, 0, 0.1, Math.PI - 0.1); g.stroke();
    fillE(g, 0, -20, 31, 13, cream); fillE(g, 0, -20, 25, 9, t('#6a4438'));
    g.fillStyle = t('#7a5040'); g.fillRect(-3.5, -52, 7, 32);
    const bl = [[-13, -62, 19], [13, -62, 19], [0, -80, 22], [0, -60, 20]];
    for (const [x, y, s] of bl) fillC(g, x, y, s, t('#357a4e'));
    for (const [x, y, s] of bl) fillC(g, x - 3, y - 4, s * 0.8, t('#55a05a'));
    for (const [x, y, s] of bl) fillC(g, x - 7, y - 9, s * 0.42, t('#8ccb6e'));
    for (let n = 0; n < 11; n++) { const a = n * 2.4, d = 6 + ((n * 7) % 20); fillE(g, Math.cos(a) * d, -68 + Math.sin(a) * d * 0.9, 4.2, 3.4, t('#ffd84a')); }
  });
  P.walls = A.WALLS.map(w => {
    const len = w.x1 - w.x0;
    return sprite(len + 60, 120, 30, 80, scale, g => {
      fillR(g, -2, 0, len + 14, 26, 13, alpha(S.shade, 0.28));
      fillR(g, 0, -14, len, 32, 12, t('#d6bea4')); fillR(g, 0, -18, len, 28, 12, cream); fillR(g, 7, -14, len - 14, 18, 9, t('#6a4438'));
      const q = rng(len + w.x0), pal = w.x0 < 800 ? ['#ff6f91', '#ffd35a', '#ffffff'] : ['#c58aff', '#ff9a5a', '#ffffff'];
      for (let x = 18; x < len - 10; x += 15) fillC(g, x, -14 + q.range(-3, 3), 14, t('#3a8050'));
      for (let x = 18; x < len - 10; x += 15) fillC(g, x - 2, -19 + q.range(-4, 2), 11, t('#58a65c'));
      for (let x = 20; x < len - 10; x += 19) fillC(g, x - 3, -24 + q.range(-3, 2), 6, t('#8ccb6e'));
      for (let n = 0; n < len / 5; n++) { const x = q.range(10, len - 10), y = q.range(-30, -6), c = t(q.pick(pal)); fillC(g, x, y, 4, c); fillC(g, x, y, 1.5, t('#e89a20')); }
    });
  });
  P.lamp = sprite(80, 150, 40, 130, scale, g => {
    shadow(g, 6, 3, 16, 7, 0.4);
    const iron = t('#2f3560');
    fillR(g, -8, -14, 16, 16, 4, iron); g.fillStyle = iron; g.fillRect(-3, -96, 6, 86);
    fillR(g, -6, -40, 12, 5, 2, gold); fillR(g, -9, -98, 18, 5, 2, iron);
    fillC(g, 0, -108, 11, S.night > 0.1 ? '#fff0b8' : '#fffaf0'); fillC(g, -4, -112, 4, '#fff');
    g.strokeStyle = iron; g.lineWidth = 2.5; circ(g, 0, -108, 11); g.stroke();
    poly(g, [-10, -116, 0, -127, 10, -116], iron); fillC(g, 0, -128, 3, gold);
  });
  P.cafe = ['#ff7a5a', '#2fa39a', '#f0b030'].map(cc => sprite(170, 180, 85, 140, scale, g => {
    const col = t(cc);
    shadow(g, 16, 8, 62, 24, 0.35);
    for (const s of [-1, 1]) { fillR(g, s * 36 - 9, -22, 18, 6, 3, t('#8a5a44')); g.fillStyle = t('#6a4a40'); g.fillRect(s * 36 - 8, -18, 3, 18); g.fillRect(s * 36 + 5, -18, 3, 18); g.fillRect(s * 44 - 1.5, -38, 3, 20); }
    g.fillStyle = t('#6a4a40'); g.fillRect(-2.5, -84, 5, 88);
    fillE(g, 0, -24, 22, 9, t('#d8c2a8')); fillE(g, 0, -27, 22, 9, '#fffaf0');
    fillC(g, 9, -30, 4, t('#e8504a')); fillC(g, -9, -29, 4, t('#7a4a30'));
    const n = 8, W = 60;
    for (let k = 0; k < n; k++) {
      const a = -Math.cos((k / n) * Math.PI) * W, b = -Math.cos(((k + 1) / n) * Math.PI) * W;
      const ya = -80 + Math.sin((k / n) * Math.PI) * 10, yb = -80 + Math.sin(((k + 1) / n) * Math.PI) * 10;
      g.fillStyle = k % 2 ? cream : (k > 4 ? dark(col, 0.12) : col);
      g.beginPath(); g.moveTo(0, -122); g.quadraticCurveTo(a * 0.7, -112, a, ya); g.quadraticCurveTo((a + b) / 2, Math.max(ya, yb) + 10, b, yb); g.quadraticCurveTo(b * 0.7, -112, 0, -122); g.fill();
    }
    fillC(g, 0, -123, 4.5, gold);
  }));
  const tree = (seed, fruit) => sprite(220, 260, 110, 220, scale, g => {
    const q = rng(seed);
    shadow(g, 22, 8, 76, 28, 0.4);
    g.fillStyle = t('#7a4e3c'); g.beginPath(); g.moveTo(-11, 4); g.quadraticCurveTo(-5, -40, -7, -90); g.lineTo(7, -90); g.quadraticCurveTo(6, -40, 12, 4); g.fill();
    const bl = [[-38, -104, 36], [38, -100, 36], [-18, -146, 40], [22, -140, 38], [0, -108, 44], [0, -170, 28]];
    for (const [x, y, s] of bl) fillC(g, x, y, s, t('#2f7049'));
    for (const [x, y, s] of bl) fillC(g, x - 5, y - 7, s * 0.82, t('#4c9a58'));
    for (const [x, y, s] of bl) fillC(g, x - 12, y - 15, s * 0.5, t('#74b862'));
    for (const [x, y, s] of bl) fillC(g, x - 16, y - 20, s * 0.24, t('#a5d67c'));
    for (let n = 0; n < 18; n++) { const [x, y, s] = q.pick(bl), a = q() * TAU, d = q() * s * 0.8; fillC(g, x + Math.cos(a) * d, y + Math.sin(a) * d, 4.5, t(fruit)); }
  });
  P.trees = [tree(1, '#ff9a3a'), tree(2, '#ffd84a'), tree(3, '#ff8aa8')];
  P.cypress = sprite(80, 220, 40, 200, scale, g => {
    shadow(g, 12, 4, 28, 10, 0.4);
    g.fillStyle = t('#6a4438'); g.fillRect(-4, -20, 8, 22);
    const sp = (dx, c, k) => { g.fillStyle = c; g.beginPath(); g.moveTo(dx, -190 + (1 - k) * 120); g.bezierCurveTo(dx + 34 * k, -110, dx + 30 * k, -14, dx, -14); g.bezierCurveTo(dx - 30 * k, -14, dx - 34 * k, -110, dx, -190 + (1 - k) * 120); g.fill(); };
    sp(0, t('#2a6446'), 1); sp(-5, t('#3d8252'), 0.75); sp(-9, t('#5aa060'), 0.4);
  });
  return P;
}
