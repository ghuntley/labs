// The live stage shown during gigs, tours and the finale.
import { W, H } from './rooms.js';
import { rect, circ, ell, poly, line, box, lg, glow, text, alpha, light, dark, mix } from './art.js';
import { rng } from './rng.js';

const VENUES = [
  { sky: ['#1a0f14', '#3a1a1c'], a: '#ffb347', b: '#ff5a5f', crowd: 44, name: 'Corner Stage' },
  { sky: ['#0f1424', '#2a2350'], a: '#4fc3ff', b: '#ff4f9a', crowd: 90, name: 'Club Night' },
  { sky: ['#1b1440', '#c8507a'], a: '#ffd166', b: '#7ad7c1', crowd: 170, name: 'Festival' },
  { sky: ['#05040f', '#1c1450'], a: '#b48cff', b: '#2de2e6', crowd: 260, name: 'Stadium' },
];
export const DUO_SEATS = [[[800, 670, 1.35]], [[670, 670, 1.3], [940, 630, 1.22]]];
export const STAGE_SEATS = [[800, 675, 1.2], [800, 540, 0.98], [550, 620, 1.1], [1050, 620, 1.1], [340, 670, 1.14], [1260, 670, 1.14]];

export function paintStage(c, tier, name, colA, colB) {
  const V = VENUES[tier], a = colA ?? V.a, b = colB ?? V.b, r = rng(tier + 5);
  rect(c, -800, -600, W + 1600, H + 1200, V.sky[0]);
  rect(c, -800, -200, W + 1600, 900, lg(c, 0, -100, 0, 700, V.sky[0], V.sky[1]));
  if (tier >= 2) for (let i = 0; i < 120; i++) circ(c, r() * 2400 - 400, r() * 500 - 150, r() * 1.8 + 0.3, 'rgba(255,255,255,0.6)');
  if (tier === 0) { // pub wall
    for (let j = 0; j < 22; j++) for (let i = -12; i < 40; i++) rect(c, i * 70 + (j % 2) * 35, j * 30 - 60, 66, 26, `rgba(255,160,120,${0.03 + r() * 0.06})`);
    for (const x of [350, 1250]) { box(c, x - 90, 200, 180, 110, 14, '#120a0c'); }
    for (let i = 0; i < 30; i++) { const x = -200 + i * 70, y = 90 + Math.sin(i * 0.8) * 14; circ(c, x, y, 6, '#ffd890'); glow(c, x, y, 30, '#ffb347', 0.5); }
  } else if (tier === 2) {
    poly(c, [-800, 700, -800, 480, 100, 380, 400, 470, 800, 360, 1200, 460, 1500, 370, 2400, 480, 2400, 700], 'rgba(30,10,50,0.5)');
  } else if (tier === 3) {
    for (let k = 0; k < 3; k++) { c.beginPath(); c.ellipse(800, 760, 1300 - k * 60, 620 - k * 90, 0, Math.PI, 0); c.strokeStyle = `rgba(120,110,255,${0.10 + k * 0.03})`; c.lineWidth = 60; c.stroke(); }
    for (let i = 0; i < 500; i++) { const an = Math.PI + r() * Math.PI, d = r(); circ(c, 800 + Math.cos(an) * (1000 + d * 330), 760 + Math.sin(an) * (380 + d * 260), 1.8, alpha(r() < 0.5 ? a : '#ffffff', 0.5)); }
  }
  // backdrop screen
  const sw = [520, 700, 900, 1100][tier], sx = 800 - sw / 2;
  if (tier >= 1) {
    box(c, sx - 14, 150, sw + 28, 380, 8, '#0b0912');
    rect(c, sx, 164, sw, 352, lg(c, sx, 164, sx + sw, 516, dark(a, 0.55), dark(b, 0.35), dark(a, 0.6)));
    c.save(); c.beginPath(); c.rect(sx, 164, sw, 352); c.clip();
    for (let i = 0; i < 18; i++) { const an = i / 18 * Math.PI * 2; poly(c, [800, 360, 800 + Math.cos(an) * 900, 360 + Math.sin(an) * 900, 800 + Math.cos(an + 0.17) * 900, 360 + Math.sin(an + 0.17) * 900], 'rgba(255,255,255,0.06)'); }
    for (let i = 5; i > 0; i--) { c.strokeStyle = alpha(i % 2 ? a : b, 0.35); c.lineWidth = 10; c.beginPath(); c.arc(800, 380, i * 60, 0, 7); c.stroke(); }
    c.restore();
  } else { for (let i = 0; i < 16; i++) rect(c, 480 + i * 40, 150, 40, 380, lg(c, 480 + i * 40, 0, 520 + i * 40, 0, '#5a0f1e', '#a3202f', '#5a0f1e')); rect(c, 470, 130, 660, 40, '#7a1424'); }
  // truss
  if (tier >= 1) {
    const tx = sx - 120, tw = sw + 240;
    for (const x of [tx, tx + tw - 30]) { rect(c, x, 90, 30, 560, 'rgba(180,180,200,0.25)'); for (let y = 90; y < 640; y += 30) line(c, [x, y, x + 30, y + 30], '#8a8aa0', 3); line(c, [x, 90, x, 650], '#a0a0b8', 4); line(c, [x + 30, 90, x + 30, 650], '#a0a0b8', 4); }
    for (let x = tx; x < tx + tw; x += 30) line(c, [x, 90, x + 30, 120], '#8a8aa0', 3);
    line(c, [tx, 90, tx + tw, 90], '#a0a0b8', 4); line(c, [tx, 120, tx + tw, 120], '#a0a0b8', 4);
    for (const x of [tx - 110, tx + tw + 20]) for (let k = 0; k < 2 + (tier > 1); k++) { box(c, x, 560 - k * 100, 90, 96, 6, '#15131c'); circ(c, x + 45, 608 - k * 100, 30, '#26232f'); circ(c, x + 45, 608 - k * 100, 11, '#3a3646'); }
  }
  c.save(); c.shadowColor = a; c.shadowBlur = 30; text(c, name, 800, tier ? 225 : 215, tier ? 64 : 50, '#fff8ee', { font: 'Shrikhand', weight: 400, max: sw - 60, stroke: dark(a, 0.3), sw: 8 }); c.restore();
  // deck
  const [d0, d1] = tier ? [120, 1480] : [400, 1200], [e0, e1] = tier ? [-100, 1700] : [300, 1300];
  if (!tier) rect(c, -800, 560, W + 1600, 400, '#150c10');
  poly(c, [d0, 500, d1, 500, e1, 700, e0, 700], lg(c, 0, 500, 0, 700, tier ? '#1c1626' : '#3a2018', tier ? mix('#3a2c48', a, 0.15) : '#7a4a2c'));
  for (let i = 0; i <= 16; i++) line(c, [d0 + i * (d1 - d0) / 16, 500, e0 + i * (e1 - e0) / 16, 700], 'rgba(255,255,255,0.05)', 2);
  rect(c, e0, 700, e1 - e0, 60, '#0e0b14'); rect(c, e0, 700, e1 - e0, 6, a);
  // backline amps and monitors
  for (const x of tier ? [d0 + 190, d1 - 190] : [520, 1080]) { box(c, x - 55, 400, 110, 120, 8, '#17141c'); box(c, x - 46, 432, 92, 80, 4, '#2e2a36'); rect(c, x - 46, 410, 92, 14, '#b8964a'); circ(c, x, 472, 26, '#1c1a22'); }
  for (const x of tier ? [420, 800, 1180] : [640, 960]) { poly(c, [x - 50, 700, x + 50, 700, x + 36, 672, x - 36, 672], '#0e0b14'); }
  if (tier) ell(c, 800, 545, 170, 30, '#120e1a');
}

export function stageLights(c, tier, t, beat, colA, colB, power = 1) {
  const V = VENUES[tier], cols = [colA ?? V.a, colB ?? V.b, '#ffffff', colA ?? V.a];
  const n = [3, 5, 7, 9][tier], span = [560, 800, 1050, 1250][tier];
  c.save(); c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) {
    const x = 800 - span / 2 + span * i / (n - 1), y = tier ? 122 : 150, sw = Math.sin(t * 1.3 + i * 0.9) * (tier ? 260 : 90) * (i % 2 ? 1 : -1), col = cols[i % 4];
    const al = (0.16 + beat * 0.14) * power;
    poly(c, [x - 8, y, x + 8, y, x + sw + 120, 720, x + sw - 120, 720], lg(c, 0, y, 0, 720, alpha(col, al * 1.8), alpha(col, 0)));
    ell(c, x + sw * 0.85, 640, 110, 22, alpha(col, al));
  }
  if (tier >= 2) for (let i = 0; i < 6; i++) { const an = -Math.PI / 2 + Math.sin(t * 0.8 + i) * 0.9 + (i - 2.5) * 0.25; line(c, [800 + (i - 2.5) * 180, 500, 800 + (i - 2.5) * 180 + Math.cos(an) * 1400, 500 + Math.sin(an) * 1400], alpha(i % 2 ? cols[0] : cols[1], (0.25 + beat * 0.4) * power), 3); }
  c.restore();
  for (let i = 0; i < n; i++) { const x = 800 - span / 2 + span * i / (n - 1), y = tier ? 122 : 150; circ(c, x, y, 11, '#fff'); glow(c, x, y, 70, cols[i % 4], 0.7 * power); }
  if (tier === 0) for (const [x, s] of [[350, 'LIVE'], [1250, 'MUSIC']]) { c.save(); c.shadowColor = x < 800 ? cols[0] : cols[1]; c.shadowBlur = 20; text(c, s, x, 256, 38, light(x < 800 ? cols[0] : cols[1], 0.4), { font: 'Shrikhand', weight: 400 }); c.restore(); }
}

const crowds = {};
export function drawCrowd(c, tier, t, beatN, energy, colA) {
  const V = VENUES[tier];
  const list = crowds[tier] ??= (() => { const r = rng(tier * 9 + 1), out = []; const rows = [3, 4, 5, 6][tier]; for (let k = 0; k < rows; k++) { const n = Math.round(V.crowd / rows); for (let i = 0; i < n; i++) out.push({ x: -300 + (i + r()) / n * 2200, y: 790 + k * (190 / rows) + r() * 30, s: 0.7 + k * 0.17 + r() * 0.12, p: r() * 6, arm: r(), hue: r() }); } return out; })();
  const col = colA ?? V.a;
  for (const m of list) {
    const jump = Math.max(0, Math.sin((beatN + m.p * 0.08) * Math.PI * 2)) * 16 * energy * m.s;
    const y = m.y - jump, s = m.s * 1.25, shade = mix('#0a0710', col, 0.10 + (1 - (m.y - 790) / 260) * 0.16);
    c.fillStyle = shade; c.strokeStyle = shade; c.lineCap = 'round';
    if (m.arm < 0.25 + energy * 0.45) {
      c.lineWidth = 11 * s; const wv = Math.sin(t * 4 + m.p) * 10 * s;
      c.beginPath(); c.moveTo(m.x + 22 * s, y); c.lineTo(m.x + 36 * s + wv, y - 70 * s); if (m.arm < 0.2) { c.moveTo(m.x - 22 * s, y); c.lineTo(m.x - 36 * s - wv, y - 70 * s); } c.stroke();
      if (m.hue < 0.12 && tier >= 1) { circ(c, m.x + 36 * s + wv, y - 76 * s, 5 * s, '#fff6d8'); glow(c, m.x + 36 * s + wv, y - 76 * s, 26 * s, col, 0.6); }
    }
    c.beginPath(); c.ellipse(m.x, y + 34 * s, 42 * s, 36 * s, 0, Math.PI, 0); c.rect(m.x - 42 * s, y + 33 * s, 84 * s, 500); c.fill();
    circ(c, m.x, y - 22 * s, 21 * s, shade);
    c.strokeStyle = alpha(col, 0.35); c.lineWidth = 2.5; c.beginPath(); c.arc(m.x, y - 22 * s, 21 * s, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
  }
}
// A fountain of stage sparks.
export function pyro(c, x, y, k, col = '#ffb347') {
  if (k <= 0 || k >= 1) return;
  const r = rng(x | 0), fadeK = 1 - k * k;
  c.save(); c.globalCompositeOperation = 'lighter'; c.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const born = r() * 0.55, age = (k - born) * 1.6, vx = (r() - 0.5) * 260, vy = -(700 + r() * 600);
    if (age < 0 || age > 0.9) continue;
    const px = x + vx * age, py = y + vy * age + 900 * age * age, a2 = Math.max(0, age - 0.04);
    c.strokeStyle = alpha(i % 3 ? col : '#fff6d8', (1 - age / 0.9) * fadeK + 0.1); c.lineWidth = 3.5;
    c.beginPath(); c.moveTo(x + vx * a2, y + vy * a2 + 900 * a2 * a2); c.lineTo(px, py); c.stroke();
  }
  c.restore(); glow(c, x, y - 40, 220, col, 0.55 * Math.sin(Math.PI * Math.min(1, k * 1.3)));
}
