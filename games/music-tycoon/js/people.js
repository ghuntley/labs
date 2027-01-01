// Procedural musicians. A 12-bit look plus the era decides hair, clothes and colours.
import { TAU, rr, box, rect, circ, ell, poly, line, curve, lg, dark, light, alpha, shadow, star } from './art.js';

const SKIN = ['#ffd9b8', '#f1b98f', '#d99a6c', '#b9764a', '#8d5534', '#5e3824'];
const HAIR = ['#2a1c1a', '#5a3620', '#8a5a2b', '#d9a441', '#b8432a', '#17151c', '#e8d7b0', '#3b2a4a'];
const DYE = ['#ff4f9a', '#35c6e8', '#8be04a', '#9b6bff'];
const CLOTH = [
  ['#e8743b', '#e9b23a', '#7a9a3a', '#c2456b', '#3f8f8a', '#8a5aa8'],
  ['#d63a7a', '#f2f0e6', '#7b3fb0', '#f0a020', '#1fa3a3', '#2b2b33'],
  ['#ff3d8b', '#19c3d6', '#ffe03a', '#7d4dff', '#2a2a35', '#ff7a3d'],
  ['#6b7f4a', '#b33a3a', '#3d5a80', '#d9a036', '#4a4a52', '#7a4a6a'],
  ['#2f6fdd', '#e84a5f', '#f5f5f0', '#22a884', '#333344', '#f2b134'],
  ['#b8a1ff', '#ff8fab', '#7ad7c1', '#ffd166', '#2d3142', '#ff924c'],
];
const PANTS = ['#3b5b8c', '#2e2a3a', '#6a4a32', '#e8e0cc', '#44506a', '#7a2f3f'];
// hair styles favoured per era: 0 short 1 long 2 afro 3 bob 4 mop 5 curly 6 mohawk 7 bun 8 mullet 9 quiff 10 bald 11 braids
const STYLES = [[1, 3, 4, 2, 5, 9, 0, 1], [2, 5, 1, 6, 8, 3, 11, 2], [8, 5, 6, 1, 9, 0, 11, 8], [0, 4, 1, 7, 11, 10, 6, 3], [0, 3, 7, 1, 9, 11, 4, 2], [7, 11, 2, 3, 5, 0, 1, 8]];

export function lookOf(look, era = 0) {
  const b = (s, n) => ((look * 2654435761 >>> 0) >>> s) % n;
  const h = Math.imul(look + 7, 0x9e3779b1) >>> 0, h2 = Math.imul(look + 99, 0x85ebca6b) >>> 0;
  const style = STYLES[era][(h >>> 3) % 8];
  let hair = HAIR[(h >>> 7) % 8];
  if (era >= 1 && (style === 6 || (h >>> 11) % 7 === 0)) hair = DYE[(h >>> 14) % 4];
  return { skin: SKIN[look % 6], hair, style, top: CLOTH[era][(h >>> 17) % 6], top2: CLOTH[era][((h >>> 17) + 1 + (h2 % 5)) % 6], pants: PANTS[(h2 >>> 4) % 6],
    outfit: (h2 >>> 8) % 4, glasses: (h2 >>> 11) % 7, beard: [1, 3, 4, 5, 11].includes(style) ? 0 : (h2 >>> 15) % 8, hat: (h2 >>> 19) % 12, build: 0.92 + ((h2 >>> 23) % 5) * 0.045, shoe: ['#f4f0e6', '#2a2230', '#c0392b', '#7a4a2a'][b(5, 4)], era };
}

function limb(c, x0, y0, x1, y1, x2, y2, w, col) { line(c, [x0, y0, x1, y1, x2, y2], col, w); }

function hairBack(c, L, sway) {
  const col = dark(L.hair, 0.18), s = L.style;
  c.fillStyle = col;
  if (s === 1 || s === 8) { const len = s === 1 ? 62 : 44, w = s === 1 ? 36 : 28; c.beginPath(); c.moveTo(-w + 4, -10); c.quadraticCurveTo(-w - 8, 30, -w + sway, len); c.quadraticCurveTo(0, len + 10, w + sway, len); c.quadraticCurveTo(w + 8, 30, w - 4, -10); c.fill(); }
  if (s === 2) { circ(c, 0, -12, 50, col); for (let i = 0; i < 9; i++) { const a = Math.PI * (0.85 + i * 0.1625); circ(c, Math.cos(a) * 40, -12 + Math.sin(a) * 40, 15, col); } }
  if (s === 3) { box(c, -38, -30, 76, 62, 26, col); }
  if (s === 5) for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; circ(c, Math.cos(a) * 32, -8 + Math.sin(a) * 30 + (Math.sin(a) > 0 ? 10 : 0), 15, col); }
  if (s === 7) circ(c, sway * 0.5, -44, 16, col);
  if (s === 11) for (const d of [-1, 1]) for (let i = 0; i < 6; i++) circ(c, d * (28 + i * 1.5) + sway * i * 0.25, 4 + i * 11, 8 - i * 0.5, i % 2 ? col : L.hair);
}
function hairFront(c, L) {
  const col = L.hair, hi = light(col, 0.22), s = L.style;
  c.fillStyle = col;
  const cap = (drop = 0) => { c.beginPath(); c.moveTo(-33, 4 + drop); c.bezierCurveTo(-40, -52, 40, -52, 33, 4 + drop); c.bezierCurveTo(28, -14, 14, -24, 0, -22); c.bezierCurveTo(-14, -24, -28, -14, -33, 4 + drop); c.fill(); };
  switch (s) {
    case 0: cap(-4); c.beginPath(); c.moveTo(-30, -12); c.quadraticCurveTo(-10, -44, 30, -16); c.quadraticCurveTo(6, -22, -8, -14); c.fill(); break;
    case 1: cap(14); c.beginPath(); c.moveTo(-34, 10); c.bezierCurveTo(-36, -50, 30, -50, 34, 6); c.bezierCurveTo(20, -20, 0, -26, -6, -28); c.bezierCurveTo(-10, -14, -24, -6, -34, 10); c.fill(); break;
    case 2: c.beginPath(); c.arc(0, -14, 46, Math.PI * 0.92, Math.PI * 2.08); c.quadraticCurveTo(20, -30, 0, -26); c.quadraticCurveTo(-20, -30, -44, -4); c.fill(); break;
    case 3: c.beginPath(); c.moveTo(-37, 26); c.bezierCurveTo(-46, -58, 46, -58, 37, 26); c.lineTo(27, 26); c.lineTo(26, -10); c.lineTo(-26, -10); c.lineTo(-27, 26); c.fill(); break;
    case 4: c.beginPath(); c.moveTo(-36, 12); c.bezierCurveTo(-44, -56, 44, -56, 36, 12); for (let i = 0; i <= 6; i++) c.lineTo(30 - i * 10, i % 2 ? -16 : -6); c.fill(); break;
    case 5: for (let i = 0; i < 8; i++) { const a = Math.PI * (1.05 + i * 0.13); circ(c, Math.cos(a) * 28, -10 + Math.sin(a) * 24, 13, col); } break;
    case 6: c.fillStyle = alpha(dark(col, 0.3), 0.35); cap(-8); c.fillStyle = col; poly(c, [-9, -22, -14, -50, -5, -46, 0, -72, 6, -48, 14, -54, 9, -22], col); break;
    case 7: cap(-2); circ(c, 0, -44, 13, col); break;
    case 8: cap(0); for (let i = -2; i <= 2; i++) poly(c, [i * 12 - 10, -26, i * 15, -50 + Math.abs(i) * 5, i * 12 + 10, -26], col); break;
    case 9: cap(-4); c.beginPath(); c.moveTo(-30, -18); c.bezierCurveTo(-30, -62, 30, -66, 34, -36); c.quadraticCurveTo(20, -30, 28, -14); c.quadraticCurveTo(0, -30, -30, -18); c.fill(); break;
    case 10: ell(c, -10, -22, 9, 5, 'rgba(255,255,255,0.25)', -0.4); break;
    case 11: cap(0); c.strokeStyle = dark(col, 0.3); c.lineWidth = 2; for (let i = -2; i <= 2; i++) { c.beginPath(); c.moveTo(i * 9, -24); c.lineTo(i * 12, -36); c.stroke(); } break;
  }
  if (s !== 10 && s !== 6 && s !== 5) curve(c, -18, -28, -8, -38, 6, -36, alpha(hi, 0.7), 4);
}

function face(c, L, o) {
  const { blink, mouth = 0, lookX = 0, mood = 0, eyesShut } = o;
  const ink = '#2a1a22';
  // ears + head
  circ(c, -31, 4, 7, dark(L.skin, 0.1)); circ(c, 31, 4, 7, dark(L.skin, 0.1));
  c.beginPath(); c.moveTo(-31, -6); c.bezierCurveTo(-32, -46, 32, -46, 31, -6); c.bezierCurveTo(31, 22, 16, 35, 0, 35); c.bezierCurveTo(-16, 35, -31, 22, -31, -6);
  c.fillStyle = L.skin; c.fill();
  c.save(); c.clip(); ell(c, 26, 14, 22, 40, alpha(dark(L.skin, 0.35), 0.28)); c.restore();
  if (L.beard === 1) { c.fillStyle = L.hair; c.beginPath(); c.moveTo(-31, 4); c.bezierCurveTo(-31, 48, 31, 48, 31, 4); c.bezierCurveTo(26, 20, 14, 22, 12, 24); c.quadraticCurveTo(0, 30, -12, 24); c.bezierCurveTo(-14, 22, -26, 20, -31, 4); c.fill(); }
  if (L.beard === 2) { ell(c, 0, 31, 9, 8, L.hair); }
  const fx = lookX * 4;
  for (const d of [-1, 1]) ell(c, fx + d * 19, 13, 6, 4, 'rgba(255,90,90,0.22)');
  for (const d of [-1, 1]) {
    const ex = fx + d * 12;
    if (blink || eyesShut || mood > 0.5) curve(c, ex - 5, 3, ex, mood > 0.5 || eyesShut ? -3 : 5, ex + 5, 3, ink, 3);
    else { ell(c, ex, 2, 4.3, 5.6, ink); circ(c, ex + 1.5, 0, 1.6, '#fff'); }
    const by = mood < -0.3 ? -7 : -10 - (o.brow ?? 0) * 3;
    line(c, [ex - 6, by + (mood < -0.3 ? -d * 3 : 0), ex + 6, by + (mood < -0.3 ? d * 3 : 0) - 1], dark(L.hair, 0.3), 3);
  }
  curve(c, fx, 6, fx + 4, 12, fx - 1, 13, dark(L.skin, 0.3), 2.5);
  if (L.beard === 3 || L.beard === 1) { c.fillStyle = L.hair; ell(c, fx - 6, 17, 8, 3.5, L.hair, 0.15); ell(c, fx + 6, 17, 8, 3.5, L.hair, -0.15); }
  if (mouth > 0.12) { ell(c, fx, 22, 6 + mouth * 2, 2 + mouth * 7, '#5a1626'); if (mouth > 0.4) ell(c, fx, 25 + mouth * 2, 4, 2.5, '#e86a7a'); }
  else if (mood < -0.3) curve(c, fx - 7, 24, fx, 18, fx + 7, 24, ink, 3);
  else if (mood > 0.5) { c.beginPath(); c.moveTo(fx - 9, 19); c.quadraticCurveTo(fx, 34, fx + 9, 19); c.closePath(); c.fillStyle = '#5a1626'; c.fill(); rect(c, fx - 6, 19.5, 12, 2.5, '#fff'); }
  else curve(c, fx - 7, 20, fx, 26, fx + 7, 20, ink, 3);
  if (L.glasses === 1 || L.glasses === 2) {
    const sh = L.glasses === 2;
    for (const d of [-1, 1]) { rr(c, fx + d * 12 - 10, -6, 20, 15, sh ? 5 : 7.5); if (sh) { c.fillStyle = '#1d1830'; c.fill(); line(c, [fx + d * 12 - 5, 3, fx + d * 12, -3], 'rgba(255,255,255,0.4)', 2); } c.strokeStyle = sh ? '#1d1830' : '#3a2a20'; c.lineWidth = 2.5; c.stroke(); }
    line(c, [fx - 2, 0, fx + 2, 0], '#1d1830', 2.5);
  }
}

function hat(c, L) {
  if (L.style === 2 || L.style === 6 || L.style === 7) return;
  if (L.hat === 1) { // beanie / cap by era
    if (L.era >= 3) { c.fillStyle = L.top2; c.beginPath(); c.ellipse(0, -16, 35, 30, 0, Math.PI, 0); c.fill(); box(c, -36, -22, 72, 12, 6, dark(L.top2, 0.2)); circ(c, 0, -47, 7, light(L.top2, 0.4)); }
    else { ell(c, 0, -24, 54, 10, '#6a4630'); box(c, -26, -58, 52, 36, 12, '#7d5538'); rect(c, -26, -34, 52, 8, L.top2); }
  } else if (L.hat === 2) { c.fillStyle = L.top2; c.beginPath(); c.arc(0, -16, 34, Math.PI, 0); c.fill(); box(c, -4, -22, 52, 9, 4, dark(L.top2, 0.25)); }
  else if (L.hat === 3 && L.era < 2) { box(c, -33, -24, 66, 9, 4, L.top2); circ(c, 22, -22, 7, '#ffd23f'); circ(c, 22, -22, 3, '#e8743b'); }
}
function headphones(c, col = '#2b2833') {
  c.beginPath(); c.arc(0, -6, 38, Math.PI * 1.05, Math.PI * 1.95); c.strokeStyle = col; c.lineWidth = 7; c.stroke();
  for (const d of [-1, 1]) { box(c, d * 36 - 8, -10, 16, 28, 7, col); box(c, d * 38 - 3, -4, 6, 16, 3, '#ff5a5f'); }
}

function guitar(c, kind, col, strum, t) {
  // drawn in local space: body at origin, neck toward -x rotated by caller
  c.save();
  const bass = kind === 'bass', acoustic = kind === 'acoustic';
  const neck = bass ? 118 : 96;
  box(c, -neck - 10, -5, neck, 10, 2, '#5a3622');
  box(c, -neck - 34, -8, 28, 16, 5, acoustic ? '#4a2c1c' : dark(col, 0.2));
  for (let i = 0; i < 3; i++) { circ(c, -neck - 28 + i * 8, -10, 2.2, '#ddd'); circ(c, -neck - 28 + i * 8, 10, 2.2, '#ddd'); }
  c.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 1; i < 8; i++) c.fillRect(-neck - 8 + i * 12, -5, 1.5, 10);
  const body = acoustic ? '#d99a4e' : col;
  c.beginPath();
  if (acoustic) { c.ellipse(8, 0, 27, 30, 0, 0, TAU); c.ellipse(-18, 0, 20, 23, 0, 0, TAU); }
  else { c.moveTo(-30, -22); c.bezierCurveTo(-44, -30, -30, -6, -26, 0); c.bezierCurveTo(-30, 8, -40, 26, -26, 22); c.bezierCurveTo(-10, 18, -6, 34, 14, 32); c.bezierCurveTo(44, 28, 44, -28, 14, -32); c.bezierCurveTo(-6, -34, -12, -14, -30, -22); }
  c.fillStyle = lg(c, 0, -30, 0, 30, light(body, 0.2), dark(body, 0.25)); c.fill();
  c.strokeStyle = dark(body, 0.45); c.lineWidth = 2; if (!acoustic) c.stroke();
  if (acoustic) { circ(c, -8, 0, 9, '#3a2014'); box(c, 14, -10, 6, 20, 2, '#4a2c1c'); }
  else { ell(c, 2, 6, 18, 14, 'rgba(255,255,255,0.85)'); rect(c, -8, -8, 5, 16, '#222'); rect(c, 6, -8, 5, 16, '#222'); circ(c, 22, 16, 3, '#222'); }
  c.strokeStyle = 'rgba(255,255,255,0.6)'; c.lineWidth = 0.8;
  for (let i = -1; i <= 1; i++) { c.beginPath(); c.moveTo(-neck - 8, i * 2.5); c.lineTo(16, i * 2.5 + (i === 0 ? strum * Math.sin(t * 90) * 1.5 : 0)); c.stroke(); }
  c.restore();
}

function torso(c, L, y) {
  const w = 30 * L.build, col = L.top;
  c.beginPath(); c.moveTo(-w + 6, y); c.quadraticCurveTo(-w - 4, y + 2, -w - 2, y + 22); c.lineTo(-w + 3, y + 78); c.lineTo(w - 3, y + 78); c.lineTo(w + 2, y + 22); c.quadraticCurveTo(w + 4, y + 2, w - 6, y); c.closePath();
  c.fillStyle = col; c.fill();
  c.save(); c.clip();
  const e = L.era, o = L.outfit;
  if (o === 1) { // open jacket
    rect(c, -11, y, 22, 80, e === 1 || e === 4 ? '#f4f0e6' : L.top2);
    if (e === 3) { c.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = -40; i < 40; i += 12) c.fillRect(i, y, 5, 80); for (let j = 0; j < 80; j += 12) c.fillRect(-40, y + j, 80, 5); rect(c, -11, y, 22, 80, '#e9e4da'); }
    poly(c, [-11, y, -22, y, -11, y + 34], dark(col, 0.25)); poly(c, [11, y, 22, y, 11, y + 34], dark(col, 0.25));
  } else if (o === 2) {
    if (e === 0) for (let i = 0; i < 9; i++) circ(c, ((i * 37) % 60) - 30, y + 10 + ((i * 23) % 64), 6, alpha(L.top2, 0.8));
    else if (e === 2) { poly(c, [-40, y + 20, 40, y + 4, 40, y + 22, -40, y + 40], L.top2); poly(c, [-40, y + 50, 40, y + 34, 40, y + 42, -40, y + 58], '#fff'); }
    else if (e >= 4) { box(c, -16, y + 48, 32, 20, 6, dark(col, 0.15)); line(c, [-6, y + 6, -6, y + 26], '#fff', 2); line(c, [6, y + 6, 6, y + 26], '#fff', 2); }
    else for (let j = 12; j < 80; j += 16) rect(c, -40, y + j, 80, 7, L.top2);
  } else if (o === 3) {
    if (e === 1) { for (let i = 0; i < 26; i++) circ(c, ((i * 29) % 64) - 32, y + ((i * 41) % 78), 2.2, 'rgba(255,255,255,0.7)'); poly(c, [-14, y, 14, y, 0, y + 30], L.skin); }
    else if (e === 0) { poly(c, [-12, y, 12, y, 0, y + 40], '#f6e7c8'); rect(c, -40, y + 60, 80, 6, L.top2); }
    else { star(c, 0, y + 34, 14, 5, 0.45, -Math.PI / 2, L.top2 === col ? '#fff' : light(L.top2, 0.2)); }
  } else { curve(c, -12, y + 1, 0, y + 14, 12, y + 1, dark(col, 0.3), 4); if (e >= 3) { circ(c, 0, y + 36, 11, alpha('#ffffff', 0.75)); circ(c, 0, y + 36, 4, col); } }
  rect(c, w * 0.35, y, 40, 80, 'rgba(30,10,50,0.16)');
  c.restore();
  if (e === 1 && o !== 3) { poly(c, [-4, y + 4, -24, y - 2, -16, y + 18], light(col, 0.5)); poly(c, [4, y + 4, 24, y - 2, 16, y + 18], light(col, 0.5)); }
}

// Draws a musician with feet at (x, y). Height is about 230 units at scale 1.
// p: { t, inst, play 0..1, hit 0..1, beat (phase 0..1), sing 0..1, mode, jump, seed }
export function drawPerson(c, x, y, s, L, p = {}) {
  const t = p.t ?? 0, play = p.play ?? 0, hit = p.hit ?? 0, ph = p.beat ?? 0, mode = p.mode ?? 'idle', seed = p.seed ?? 0;
  const inst = p.inst ?? 'none';
  const seated = inst === 'drums' && mode === 'play' || mode === 'write' || mode === 'sit';
  const bounce = mode === 'play' ? Math.abs(Math.sin(ph * Math.PI)) * 5 * play : mode === 'cheer' ? Math.abs(Math.sin(t * 9 + seed)) * 22 : 0;
  const breathe = Math.sin(t * 2.2 + seed) * 1.5;
  const sway = mode === 'play' ? Math.sin(ph * Math.PI + (p.bar ?? 0) * Math.PI) * 0.05 * play : Math.sin(t * 1.3 + seed) * 0.012;
  c.save(); c.translate(x, y); c.scale(s * (p.flip ? -1 : 1), s);
  shadow(c, 0, 0, 52, 13, 0.4);
  if (mode === 'cheer' || p.jump) c.translate(0, -(bounce + (p.jump ?? 0)));
  const sq = p.squash ?? 0; c.scale(1 + sq, 1 - sq);

  const sitDrop = seated ? 34 : 0;
  const hipY = -82 + sitDrop + (mode === 'play' && !seated ? bounce * 0.6 : 0);
  const skinD = dark(L.skin, 0.12), sleeve = L.outfit === 3 && L.era !== 1 ? L.skin : dark(L.top, 0.08);
  const w = 30 * L.build;

  // legs
  if (seated) {
    if (mode !== 'play') { box(c, -34, -52, 68, 14, 6, '#6b4a3a'); rect(c, -28, -40, 8, 40, '#4a3228'); rect(c, 20, -40, 8, 40, '#4a3228'); }
    for (const d of [-1, 1]) { limb(c, d * 14, hipY, d * 26, hipY + 6, d * 26, -10, 20, d > 0 ? dark(L.pants, 0.15) : L.pants); ell(c, d * 30, -6, 15, 8, L.shoe); }
  } else {
    const flare = L.era <= 1 ? 6 : 0;
    for (const d of [-1, 1]) {
      const col = d > 0 ? dark(L.pants, 0.15) : L.pants, lift = mode === 'play' && d > 0 ? hit * 4 : 0;
      line(c, [d * 13, hipY, d * 16, -12 - lift], col, 21);
      if (flare) poly(c, [d * 16 - 10, -40, d * 16 + 10, -40, d * 16 + 10 + flare, -10 - lift, d * 16 - 10 - flare, -10 - lift], col);
      ell(c, d * 20, -7 - lift, 16, 8.5, L.shoe);
    }
  }

  c.save(); c.translate(0, hipY); c.rotate(sway + (mode === 'write' ? 0.06 : 0) + (p.slump ?? 0) * 0.05);
  const ty = -74 + breathe * 0.5;
  const shY = ty + 12;
  // back arm targets resolved per instrument: [lx, ly, rx, ry] in torso space (origin at hip)
  let lh = [-w - 8, -6 + breathe], rh = [w + 8, -6 + breathe], front = null, after = null;
  const gcol = p.color ?? L.top2;
  if (mode === 'cheer') { const k = Math.sin(t * 9 + seed) * 8; lh = [-w - 22, ty - 50 + k]; rh = [w + 22, ty - 50 - k]; }
  else if (mode === 'sad') { lh = [-10, ty - 20]; rh = [10, ty - 20]; }
  else if (mode === 'write') {
    const scr = Math.sin(t * 14 + seed) * 4;
    if (inst === 'guitar' || inst === 'bass' || inst === 'acoustic') { lh = [-62, -44]; rh = [8, -18 + Math.sin(t * 5) * 5]; front = () => { c.save(); c.translate(14, -20); c.rotate(0.35); c.scale(0.9, 0.9); guitar(c, 'acoustic', gcol, 0.5, t); c.restore(); }; }
    else { lh = [-16, -22]; rh = [8 + scr, -28 + Math.cos(t * 11) * 2]; front = () => { c.save(); c.translate(0, -22); c.rotate(-0.08); box(c, -26, -18, 52, 36, 3, '#fbf3df'); rect(c, -1, -18, 2, 36, '#d8cbb0'); for (let i = 0; i < 4; i++) { rect(c, -21, -11 + i * 7, 16, 1.5, '#b9ab92'); rect(c, 5, -11 + i * 7, 8 + ((i * 7 + (t * 2 | 0)) % 9), 1.5, '#6a5a8a'); } c.restore(); }; }
  } else if (mode === 'play' || mode === 'hold') {
    const k = mode === 'play' ? 1 : 0;
    if (inst === 'guitar' || inst === 'bass' || inst === 'acoustic') {
      const fr = Math.sin(t * 1.7 + seed) * 10 * k;
      lh = [-58 + fr, -50 + fr * 0.4]; rh = [14, -22 + (Math.sin(ph * TAU * 2) * 9 * play + hit * 4) * k];
      front = () => { line(c, [-w + 8, ty + 4, 22, -14], '#3a2a2a', 6); c.save(); c.translate(16, -20); c.rotate(0.42); guitar(c, inst, gcol, hit * k, t); c.restore(); };
    } else if (inst === 'mic') {
      rh = [24, ty + 8]; const g = Math.sin(t * 2.4 + seed);
      lh = k ? [-w - 26 - g * 8, ty - 6 - (p.sing ?? 0) * 30 - g * 8] : [-w - 8, -8];
      front = () => { line(c, [26, ty + 12, 30, 82], '#2a2730', 4); line(c, [30, 62, 8, 84], '#2a2730', 4); line(c, [30, 62, 52, 84], '#2a2730', 4); };
    } else if (inst === 'keys' || inst === 'deck') {
      const a = Math.sin(ph * TAU * 2) * 4 * k, b = Math.cos(ph * TAU * 2) * 4 * k;
      lh = [-22 + Math.sin(t * 1.3 + seed) * 12 * k, -30 + a]; rh = [22 + Math.cos(t * 1.1 + seed) * 12 * k, -30 + b]; p = { ...p, hands: [lh, rh] };
    } else if (inst === 'drums') {
      const a = Math.max(0, Math.sin(ph * TAU * 2)) * k, b = Math.max(hit, Math.max(0, -Math.sin(ph * TAU * 2)) * 0.7) * k;
      lh = [-44, -52 - a * 20]; rh = [44, -52 - b * 20];
      front = () => { line(c, [lh[0], lh[1], lh[0] - 22, lh[1] - 6 + (1 - a) * 22 - 8], '#e8c48a', 4); line(c, [rh[0], rh[1], rh[0] + 22, rh[1] - 6 + (1 - b) * 22 - 8], '#e8c48a', 4); };
    } else if (inst === 'sax') {
      lh = [8, ty + 26]; rh = [16, ty + 52];
      after = () => { c.save(); c.translate(4, ty - 6); c.scale(0.85, 0.85); c.rotate(-0.2 + Math.sin(t * 3) * 0.04 * k - hit * 0.05);
        const gold = lg(c, -10, 0, 30, 0, '#b8862b', '#ffe08a', '#c8902e');
        line(c, [0, 0, 8, 8], '#222', 6); c.beginPath(); c.moveTo(8, 8); c.quadraticCurveTo(14, 12, 12, 30); c.lineTo(14, 78); c.quadraticCurveTo(16, 100, 32, 92); c.lineTo(40, 62); c.strokeStyle = gold; c.lineWidth = 13; c.lineCap = 'round'; c.stroke();
        ell(c, 42, 58, 15, 8, '#ffe08a', 0.3); ell(c, 42, 58, 10, 5, '#7a5418', 0.3);
        for (let i = 0; i < 4; i++) circ(c, 13, 36 + i * 11, 3, '#fff6d0'); c.restore(); };
    }
  } else if (mode === 'rest') { lh = [-w - 4, -4]; rh = [18, ty + 6]; after = () => { box(c, 12, ty - 8, 16, 18, 3, '#fff'); c.strokeStyle = '#fff'; c.lineWidth = 3; c.beginPath(); c.arc(29, ty + 1, 5, -1.5, 1.5); c.stroke(); }; }
  else if (mode === 'wave') { rh = [w + 24 + Math.sin(t * 10) * 8, ty - 44]; }

  const arm = (d, h, col) => {
    const sx = d * (w - 4), ex = (sx + h[0]) / 2 + d * 14, ey = (shY + h[1]) / 2 + 10;
    limb(c, sx, shY, ex, ey, h[0], h[1], 15, col);
    if (sleeve === L.skin) line(c, [sx, shY, sx + (ex - sx) * 0.6, shY + (ey - shY) * 0.6], L.top, 17);
  };
  const hand = h => circ(c, h[0], h[1], 8.5, L.skin);

  // head behind-hair sits behind torso top; draw order: hair back, torso, neck, head
  const hx = 0, hy = ty - 30 + (mode === 'play' ? hit * 3 + bounce * 0.3 : 0) + (p.slump ?? 0) * 8 + (mode === 'write' ? 5 : 0);
  const tilt = (mode === 'play' ? Math.sin(ph * Math.PI) * 0.06 * play + (inst === 'sax' ? -0.12 : 0) : Math.sin(t * 0.9 + seed) * 0.03) + (mode === 'write' ? 0.1 : 0);
  const hs = Math.sin(t * 6 + seed) * 3 * (0.3 + play) + (mode === 'cheer' ? 5 : 0);
  c.save(); c.translate(hx, hy); c.rotate(tilt); hairBack(c, L, hs); c.restore();
  rect(c, -8, ty - 12, 16, 18, skinD);
  torso(c, L, ty);
  box(c, -w + 3, -6, w * 2 - 6, 12, 5, dark(L.pants, 0.1));
  const armsFront = !!front || inst === 'keys' || inst === 'deck' || mode === 'write';
  if (!armsFront) { arm(-1, lh, sleeve); arm(1, rh, dark(sleeve, 0.1)); }
  c.save(); c.translate(hx, hy); c.rotate(tilt);
  const blink = ((t + seed * 1.7) % 3.7) < 0.12;
  face(c, L, { blink, mouth: p.sing ?? 0, lookX: p.lookX ?? 0, mood: mode === 'cheer' ? 1 : mode === 'sad' ? -1 : p.mood ?? 0, eyesShut: mode === 'play' && (p.sing ?? 0) > 0.6, brow: hit });
  hairFront(c, L); hat(c, L);
  if (p.phones) headphones(c);
  c.restore();
  if (armsFront) {
    if (front && inst !== 'mic') { arm(-1, lh, sleeve); front(); arm(1, rh, dark(sleeve, 0.1)); }
    else { if (front) front(); arm(-1, lh, sleeve); arm(1, rh, dark(sleeve, 0.1)); }
  }
  if (after) after();
  if (inst === 'mic' && (mode === 'play' || mode === 'hold')) { line(c, [27, ty + 13, 17, ty - 1], '#33303a', 7); circ(c, 15, ty - 3, 7.5, '#c9ccd6'); circ(c, 13, ty - 5, 2.6, '#fff'); }
  hand(lh); hand(rh);
  c.restore();

  // instruments that stand in front of the body
  if ((mode === 'play' || mode === 'hold') && inst === 'keys') drawKeys(c, L, gcol, hit, t);
  if ((mode === 'play' || mode === 'hold') && inst === 'deck') drawDeck(c, L, hit, t, ph);
  if (p.hands) for (const h of p.hands) ell(c, h[0], hipY + h[1] + 2, 10, 7.5, L.skin);
  if (mode === 'play' && inst === 'drums' || p.kit) drawKit(c, gcol, hit, p.kick ?? hit, t, ph, L);
  c.restore();
}

function drawKeys(c, L, col, hit, t) {
  line(c, [-40, 0, 40, -92], '#2c2a33', 6); line(c, [40, 0, -40, -92], '#2c2a33', 6);
  const body = L.era === 0 ? '#8a4b2a' : L.era === 1 ? '#c8402f' : L.era === 2 ? '#e8e4f0' : '#34313f';
  poly(c, [-70, -112, 70, -112, 78, -96, -78, -96], '#f7f3ea');
  c.fillStyle = '#1e1b24'; for (let i = 0; i < 17; i++) if ([0, 1, 3, 4, 5].includes(i % 7)) c.fillRect(-64 + i * 8 + 3, -112, 5, 9);
  if (hit > 0.1) rect(c, -60 + ((t * 7 | 0) * 37 % 14) * 8, -103, 8, 7, alpha('#ffcf4a', hit));
  box(c, -80, -97, 160, 20, 5, body); rect(c, -80, -84, 160, 5, 'rgba(0,0,0,0.2)');
  for (let i = 0; i < 4; i++) circ(c, 40 + i * 9, -88, 2.5, i === (t * 4 | 0) % 4 ? '#7CFC9a' : 'rgba(255,255,255,0.5)');
}
function drawDeck(c, L, hit, t, ph) {
  box(c, -78, -96, 156, 96, 6, '#2a2633'); rect(c, -78, -96, 156, 10, '#45405a');
  box(c, -60, -70, 120, 50, 6, '#1c1924');
  for (let i = 0; i < 8; i++) { const h = 8 + 30 * Math.abs(Math.sin(t * 5 + i * 1.3)) * (0.4 + hit * 0.6); rect(c, -50 + i * 13, -26 - h, 9, h, i % 2 ? '#ff5fa2' : '#35c6e8'); }
  poly(c, [-84, -98, 84, -98, 70, -116, -70, -116], '#55506a');
  if (L.era >= 1 && L.era <= 4) for (const d of [-1, 1]) { ell(c, d * 42, -107, 26, 7, '#15131a'); ell(c, d * 42 + Math.cos(t * 6) * 8, -107 + Math.sin(t * 6) * 2, 7, 2.5, '#ff5a5f'); }
  else for (let i = 0; i < 8; i++) box(c, -56 + i * 15, -111, 10, 8, 2, (i + (ph * 4 | 0) + (t * 2 | 0)) % 3 ? '#ffcf4a' : '#7CFC9a');
}
export function drawKit(c, col, hit, kick, t, ph, L) {
  const shell = L && L.era === 2 ? '#e9e9f2' : col;
  // stands + cymbals
  line(c, [-78, 0, -78, -128], '#8d8d99', 4); line(c, [80, 0, 80, -150], '#8d8d99', 4);
  const sw = Math.sin(t * 30) * hit * 0.12;
  ell(c, -78, -128, 30, 6, '#e0b040', sw); ell(c, -78, -124, 30, 5, '#b8862b');
  ell(c, 82, -150, 38, 8, '#f0c24e', -0.15 - sw); ell(c, 82, -153, 8, 4, '#fff0b0');
  // floor tom + snare
  box(c, 34, -70, 50, 46, 6, dark(shell, 0.15)); ell(c, 59, -70, 25, 8, '#f4efe4'); line(c, [40, -26, 38, 0], '#8d8d99', 3); line(c, [78, -26, 80, 0], '#8d8d99', 3);
  line(c, [-52, -50, -52, 0], '#8d8d99', 4); box(c, -76, -72, 48, 20, 4, '#cfd3dc'); ell(c, -52, -72, 24, 8, hit > 0.5 ? '#ffffff' : '#f4efe4');
  // rack toms
  for (const d of [-1, 1]) { c.save(); c.translate(d * 25, -96); c.rotate(d * 0.18); box(c, -19, -14, 38, 28, 5, dark(shell, d > 0 ? 0.2 : 0.05)); ell(c, 0, -14, 19, 6, '#f4efe4'); c.restore(); }
  const k = 1 + kick * 0.05;
  c.save(); c.translate(0, -44); c.scale(k, k);
  circ(c, 0, 0, 46, dark(shell, 0.3)); circ(c, 0, 0, 40, '#f7f0e1');
  c.strokeStyle = shell; c.lineWidth = 5; c.beginPath(); c.arc(0, 0, 30, 0, TAU); c.stroke();
  star(c, 0, 0, 17, 5, 0.45, -Math.PI / 2, shell);
  c.restore();
}

// Head-and-shoulders portrait for menus.
export function drawPortrait(c, size, L, bg = '#3a2d55', mood = 0) {
  c.save(); c.clearRect(0, 0, size, size);
  c.beginPath(); c.arc(size / 2, size / 2, size / 2, 0, TAU); c.clip();
  c.fillStyle = lg(c, 0, 0, 0, size, light(bg, 0.15), dark(bg, 0.3)); c.fillRect(0, 0, size, size);
  const s = size / 150; c.translate(size / 2, size * 0.56); c.scale(s, s);
  hairBack(c, L, 0);
  rect(c, -9, 20, 18, 30, dark(L.skin, 0.12));
  c.save(); c.translate(0, 44); c.scale(1.35, 1.2); torso(c, L, 0); c.restore();
  face(c, L, { mood }); hairFront(c, L); hat(c, L);
  c.restore();
}
