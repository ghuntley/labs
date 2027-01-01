// The world outside the glass, painted once per scene into a cache.
// Design space is 1600 x 1000; the painter covers any aspect by extending.
import { INK, TAU, ell, circ, fs, line, curve, poly, rr, star, vgrad, glow, canvas, FONT, PIX } from './paint.js';
import { rng } from './rng.js';

export const SCENES = {
  bedroom: { tint: '#ffd9a8', haze: 'rgba(255,236,214,.30)', shell: ['#ff7eb6', '#c2408f'], lcd: '#c9e8b4', name: 'bedroom' },
  class: { tint: '#cfe8c0', haze: 'rgba(235,245,225,.30)', shell: ['#4fc9c0', '#1f8a9a'], lcd: '#c4e6dc' },
  lounge: { tint: '#ffc7a0', haze: 'rgba(255,228,210,.28)', shell: ['#ffb52e', '#e0701a'], lcd: '#f6dcae' },
  night: { tint: '#3a3f8a', haze: 'rgba(20,20,70,.25)', shell: ['#7a6cf0', '#3d2f9a'], lcd: '#7f9fc0' },
  show: { tint: '#ffe08a', haze: 'rgba(255,240,200,.25)', shell: ['#ff5d73', '#b8234f'], lcd: '#f3d3ea' },
};

const R = (c, x, y, w, h, f) => { c.fillStyle = f; c.fillRect(x, y, w, h); };
function soft(c, f, lw = 5, ink = 'rgba(60,30,70,.55)') { fs(c, f, lw, ink); }

function windowPane(c, x, y, w, h, night, frame = '#fff6e8') {
  rr(c, x - 16, y - 16, w + 32, h + 32, 14); soft(c, frame);
  c.save(); rr(c, x, y, w, h, 6); c.clip();
  R(c, x, y, w, h, night ? vgrad(c, y, y + h, '#141a4a', '#3b3a8a') : vgrad(c, y, y + h, '#6cc8ff', '#c8f0ff'));
  if (night) {
    const r = rng(4); for (let i = 0; i < 26; i++) { circ(c, x + r() * w, y + r() * h, r() * 2.5 + 1); fs(c, '#fff8d0', 0); }
    glow(c, x + w * 0.68, y + h * 0.32, 130, 'rgba(255,250,210,.5)');
    circ(c, x + w * 0.68, y + h * 0.32, 46); fs(c, '#fff6c8', 0); circ(c, x + w * 0.68 + 20, y + h * 0.32 - 12, 40); fs(c, '#1c2258', 0);
  } else {
    glow(c, x + w * 0.75, y + h * 0.25, 160, 'rgba(255,250,200,.9)'); circ(c, x + w * 0.75, y + h * 0.25, 44); fs(c, '#fff3a0', 0);
    for (const [cx, cy, s] of [[0.25, 0.35, 1], [0.6, 0.62, 0.7]]) for (let i = 0; i < 4; i++) { circ(c, x + w * cx + i * 30 * s, y + h * cy + (i % 2) * -14 * s, 28 * s); fs(c, '#fff', 0); }
  }
  c.beginPath(); c.moveTo(x, y + h); c.lineTo(x, y + h * 0.8); c.quadraticCurveTo(x + w * 0.3, y + h * 0.62, x + w * 0.6, y + h * 0.82); c.quadraticCurveTo(x + w * 0.8, y + h * 0.7, x + w, y + h * 0.78); c.lineTo(x + w, y + h); fs(c, night ? '#232a66' : '#8fd68a', 0);
  c.restore();
  R(c, x + w / 2 - 7, y, 14, h, frame); R(c, x, y + h / 2 - 7, w, 14, frame);
  rr(c, x - 30, y + h + 10, w + 60, 22, 8); soft(c, frame);
}
function curtains(c, x, y, w, h, col, col2) {
  line(c, [x - 80, y - 34, x + w + 80, y - 34], 12, '#8a5a3a');
  for (const d of [0, 1]) {
    c.save(); c.translate(d ? x + w + 60 : x - 60, y - 34); c.scale(d ? -1 : 1, 1);
    c.beginPath(); c.moveTo(0, 0); c.lineTo(120, 0); c.quadraticCurveTo(110, h * 0.5, 50, h * 0.62); c.quadraticCurveTo(80, h * 0.9, 90, h + 70); c.lineTo(0, h + 70); c.closePath(); soft(c, col);
    curve(c, 40, 10, 44, h * 0.4, 30, h * 0.6, 6, col2); curve(c, 80, 10, 80, h * 0.35, 44, h * 0.58, 6, col2);
    rr(c, -4, h * 0.6, 62, 18, 8); soft(c, '#ffd23f', 4);
    c.restore();
  }
}
function poster(c, x, y, w, h, rot, bg, kind) {
  c.save(); c.translate(x, y); c.rotate(rot);
  R(c, -w / 2 + 8, -h / 2 + 10, w, h, 'rgba(60,30,70,.18)');
  rr(c, -w / 2, -h / 2, w, h, 4); soft(c, bg);
  if (kind === 'rocket') {
    for (let i = 0; i < 9; i++) { circ(c, -w / 2 + 15 + ((i * 53) % (w - 30)), -h / 2 + 15 + ((i * 37) % (h - 30)), 3); fs(c, '#fff', 0); }
    circ(c, w * 0.22, h * 0.25, w * 0.2); fs(c, '#ff9d5c', 0); ell(c, w * 0.22, h * 0.25, w * 0.32, w * 0.07, -0.3); fs(c, null, 5, '#ffd9a0');
    c.rotate(0.5); c.beginPath(); c.moveTo(0, -60); c.quadraticCurveTo(30, -20, 16, 30); c.lineTo(-16, 30); c.quadraticCurveTo(-30, -20, 0, -60); fs(c, '#fff', 0);
    circ(c, 0, -14, 9); fs(c, '#4fc3f7', 0); poly(c, [-10, 32, 0, 62, 10, 32]); fs(c, '#ffb52e', 0);
  } else if (kind === 'dino') {
    ell(c, -5, 20, 52, 32); fs(c, '#7ed957', 0); rr(c, 22, -50, 26, 70, 12); fs(c, '#7ed957', 0); ell(c, 48, -50, 28, 18); fs(c, '#7ed957', 0);
    poly(c, [-45, 10, -85, 40, -40, 38]); fs(c, '#7ed957', 0); R(c, -35, 35, 18, 35, '#7ed957'); R(c, 10, 35, 18, 35, '#7ed957');
    circ(c, 52, -55, 4); fs(c, INK, 0);
    for (let i = 0; i < 4; i++) { poly(c, [-45 + i * 18, -2 - i * 3, -36 + i * 18, -22 - i * 3, -27 + i * 18, -4 - i * 3]); fs(c, '#ffb52e', 0); }
  } else {
    c.fillStyle = '#fff'; c.font = `${w * 0.2}px ${FONT}`; c.textAlign = 'center'; c.textBaseline = 'middle';
    c.fillText(kind, 0, 0);
  }
  c.restore();
  c.save(); c.translate(x, y); c.rotate(rot); for (const d of [-1, 1]) { c.save(); c.translate(d * w * 0.45, -h / 2); c.rotate(d * 0.6); R(c, -20, -8, 40, 16, 'rgba(255,250,220,.8)'); c.restore(); } c.restore();
}
function bunting(c, x0, x1, y, sag, n, cols) {
  c.beginPath(); c.moveTo(x0, y); c.quadraticCurveTo((x0 + x1) / 2, y + sag * 2, x1, y); fs(c, null, 4, 'rgba(60,30,70,.6)');
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, x = x0 + (x1 - x0) * t, yy = y + sag * 4 * t * (1 - t);
    poly(c, [x - 24, yy - 2, x + 24, yy - 2, x, yy + 50]); soft(c, cols[i % cols.length], 3.5);
  }
}
function shelf(c, x, y, w, seed) {
  const r = rng(seed); let bx = x + 14;
  const cols = ['#ff6f61', '#4fb8e8', '#ffcf3f', '#8bd450', '#b48cff', '#ff8fc4'];
  while (bx < x + w - 120) { const bw = r.range(20, 36), bh = r.range(70, 115); rr(c, bx, y - bh, bw, bh, 4); soft(c, r.pick(cols), 4); R(c, bx + 4, y - bh + 16, bw - 8, 8, 'rgba(255,255,255,.6)'); bx += bw + 3; }
  // trophy-ish thing and a plant
  circ(c, x + w - 60, y - 78, 30); soft(c, '#6fcf6a', 4); circ(c, x + w - 82, y - 60, 20); soft(c, '#8bd450', 4);
  poly(c, [x + w - 88, y - 50, x + w - 32, y - 50, x + w - 40, y, x + w - 80, y]); soft(c, '#e8805a', 4);
  rr(c, x - 10, y, w + 20, 20, 5); soft(c, '#c98a55');
}

function bedroom(c, night) {
  R(c, -800, -600, 3200, 2400, night ? '#4a4f9a' : '#ffd7a0');
  for (let x = -800; x < 2400; x += 100) R(c, x, -600, 50, 2400, night ? 'rgba(255,255,255,.04)' : 'rgba(255,255,255,.22)');
  const r = rng(11);
  for (let i = 0; i < 70; i++) { star(c, r.range(-600, 2200), r.range(-400, 700), r.range(6, 13)); fs(c, night ? 'rgba(220,255,160,.55)' : 'rgba(255,160,90,.35)', 0); }
  R(c, -800, 640, 3200, 1200, night ? '#3a3a78' : '#f0a878'); R(c, -800, 630, 3200, 22, night ? '#5a5aa8' : '#fff0d8');
  windowPane(c, 130, 130, 360, 330, night, night ? '#8a8ad0' : '#fff6e8');
  curtains(c, 130, 130, 360, 330, night ? '#6a4aa8' : '#ff7a8a', night ? '#523a88' : '#e85a70');
  poster(c, 720, 190, 170, 220, -0.05, night ? '#2a2a66' : '#3b3f9a', 'rocket');
  poster(c, 1330, 420, 190, 170, 0.06, night ? '#a07a50' : '#ffcf5a', 'dino');
  shelf(c, 1130, 250, 360, 5);
  bunting(c, 560, 1120, 40, 40, 9, ['#ff6f61', '#ffd23f', '#4fc3f7', '#8bd450']);
  // bed head on the left, dresser right
  rr(c, -100, 560, 620, 500, 60); soft(c, night ? '#6a4a8a' : '#c98a55');
  rr(c, 20, 600, 300, 110, 50); soft(c, night ? '#a8a8e0' : '#ffffff');
  rr(c, -120, 690, 760, 400, 40); soft(c, night ? '#3f7aa8' : '#4fb8e8');
  for (let i = 0; i < 8; i++) { circ(c, -60 + i * 95, 760 + (i % 2) * 60, 20); fs(c, 'rgba(255,255,255,.3)', 0); }
  rr(c, 1180, 580, 520, 500, 16); soft(c, night ? '#5a4a8a' : '#e0a060');
  for (let i = 0; i < 3; i++) { rr(c, 1210, 610 + i * 110, 460, 90, 10); soft(c, night ? '#6a5a9a' : '#f0b878', 4); circ(c, 1440, 655 + i * 110, 11); soft(c, '#ff6f61', 4); }
  // lamp
  if (night) glow(c, 1560, 500, 260, 'rgba(255,200,120,.55)');
  R(c, 1552, 500, 16, 80, '#8a5a3a'); poly(c, [1500, 510, 1620, 510, 1595, 420, 1525, 420]); soft(c, night ? '#ffd98a' : '#fff0b0');
  if (night) {
    R(c, -800, -600, 3200, 2400, 'rgba(20,16,70,.42)');
    // digital clock
    rr(c, 1230, 520, 150, 62, 10); soft(c, '#1a1838', 4);
    glow(c, 1305, 550, 110, 'rgba(255,60,90,.35)');
    c.fillStyle = '#ff4f6d'; c.font = `700 34px ${PIX}`; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('3:07', 1305, 553);
    // moonbeam
    poly(c, [130, 460, 490, 460, 900, 1100, 300, 1100]); fs(c, 'rgba(180,190,255,.10)', 0);
  } else {
    poly(c, [130, 130, 490, 130, 1100, 1100, 500, 1100]); fs(c, 'rgba(255,255,230,.16)', 0);
  }
}

function classroom(c, party) {
  R(c, -800, -600, 3200, 2400, party ? '#ffe2a0' : '#bfe0c8');
  R(c, -800, 600, 3200, 1200, party ? '#f0a070' : '#7fb8a8'); R(c, -800, 592, 3200, 18, '#fff6e0');
  // chalkboard
  rr(c, 330, 90, 940, 420, 14); soft(c, '#c98a55', 6);
  rr(c, 352, 112, 896, 376, 6); fs(c, vgrad(c, 112, 488, '#2f6a55', '#285a4a'), 0);
  const r = rng(3);
  for (let i = 0; i < 12; i++) { ell(c, r.range(420, 1180), r.range(150, 450), r.range(60, 140), r.range(14, 30)); fs(c, 'rgba(255,255,255,.04)', 0); }
  c.fillStyle = 'rgba(255,255,255,.85)'; c.textAlign = 'left'; c.textBaseline = 'middle';
  if (party) {
    c.textAlign = 'center'; c.font = `92px ${FONT}`; c.fillStyle = '#fff3a0'; c.fillText('SHOW & TELL!', 800, 200);
    c.font = `40px ${FONT}`; c.fillStyle = '#ffb0d0'; c.fillText('Today: Duncan + ???', 800, 290);
    for (let i = 0; i < 7; i++) { star(c, 440 + i * 120, 380 + (i % 2) * 40, 22); fs(c, null, 4, 'rgba(255,255,255,.6)'); }
  } else {
    c.font = `54px ${FONT}`; c.fillText('FRACTIONS', 400, 170);
    c.font = `700 40px ${PIX}`; c.fillText('1/2 + 1/4 = ?', 400, 260); c.fillText('7 x 8 = 54', 400, 330);
    c.strokeStyle = '#ff9a9a'; c.lineWidth = 5; c.beginPath(); c.moveTo(610, 335); c.lineTo(680, 325); c.stroke();
    circ(c, 1080, 250, 90); fs(c, null, 5, 'rgba(255,255,255,.85)');
    c.beginPath(); c.moveTo(1080, 250); c.arc(1080, 250, 90, -Math.PI / 2, Math.PI * 0.25); c.closePath(); fs(c, 'rgba(255,230,120,.5)', 5, 'rgba(255,255,255,.85)');
    c.font = `30px ${FONT}`; c.fillStyle = '#ffb0b0'; c.fillText('NO BEEPING', 960, 420);
  }
  rr(c, 320, 500, 960, 22, 6); soft(c, '#b07444');
  R(c, 500, 490, 50, 12, '#fff'); R(c, 570, 490, 40, 12, '#ffb0d0'); rr(c, 1000, 478, 90, 24, 5); soft(c, '#6a6a8a', 4);
  // clock
  circ(c, 1420, 170, 70); soft(c, '#fff', 8, '#e85a70');
  for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; circ(c, 1420 + Math.cos(a) * 54, 170 + Math.sin(a) * 54, 4); fs(c, INK, 0); }
  line(c, [1420, 170, 1420, 128], 7); line(c, [1420, 170, 1450, 185], 7);
  // alphabet strip
  const cols = ['#ff6f61', '#ffb52e', '#4fc3f7', '#8bd450', '#b48cff'];
  for (let i = -10; i < 30; i++) { const x = i * 90; rr(c, x, -10, 76, 70, 8); soft(c, '#fffaf0', 3); c.fillStyle = cols[((i % 5) + 5) % 5]; c.font = `44px ${FONT}`; c.textAlign = 'center'; c.fillText(String.fromCharCode(65 + (((i % 26) + 26) % 26)), x + 38, 28); }
  // cubbies and window
  windowPane(c, -40, 150, 250, 300, false);
  rr(c, 1320, 300, 230, 250, 8); soft(c, '#e0b080');
  for (let i = 0; i < 4; i++) { c.save(); c.translate(1380 + (i % 2) * 110, 365 + Math.floor(i / 2) * 120); c.rotate((i - 1.5) * 0.08); R(c, -42, -48, 84, 96, '#fff'); circ(c, 0, -8, 22); fs(c, cols[i], 0); R(c, -28, 24, 56, 6, '#bbb'); circ(c, 0, -44, 6); fs(c, '#e33', 0); c.restore(); }
  if (party) {
    bunting(c, -100, 800, 70, 60, 12, cols); bunting(c, 800, 1700, 70, 60, 12, cols);
    for (const [x, y, k] of [[120, 420, 0], [200, 360, 2], [1480, 600, 1], [1560, 520, 4], [60, 560, 3]]) { curve(c, x, y, x + 20, y + 150, x, y + 320, 3, '#886'); ell(c, x, y, 52, 62); soft(c, cols[k]); ell(c, x - 18, y - 22, 10, 16, 0.5); fs(c, 'rgba(255,255,255,.6)', 0); }
  } else {
    for (let i = 0; i < 5; i++) { const x = -100 + i * 420; rr(c, x, 760, 300, 40, 10); soft(c, '#d9a066'); R(c, x + 30, 800, 20, 300, '#7a7a90'); R(c, x + 250, 800, 20, 300, '#7a7a90'); }
  }
}

function lounge(c) {
  R(c, -800, -600, 3200, 2400, '#f7b7a3');
  for (let y = -600; y < 700; y += 90) for (let x = -800 + ((y / 90) % 2 ? 45 : 0); x < 2400; x += 90) { circ(c, x, y, 12); fs(c, 'rgba(255,255,255,.25)', 0); }
  R(c, -800, 700, 3200, 1200, '#c98a6a');
  // crayon scribbles at toddler height
  const r = rng(8); const cols = ['#e8455a', '#3f8ae0', '#3aa860', '#8a4fd0'];
  for (let k = 0; k < 6; k++) { c.beginPath(); let x = r.range(0, 1600), y = r.range(520, 640); c.moveTo(x, y); for (let i = 0; i < 14; i++) { x += r.range(-10, 30); y += r.range(-40, 40); c.lineTo(x, y); } fs(c, null, 6, cols[k % 4]); }
  // frames
  const frame = (x, y, w, h, rot, k) => { c.save(); c.translate(x, y); c.rotate(rot); rr(c, -w / 2, -h / 2, w, h, 8); soft(c, '#a8683a', 6); R(c, -w / 2 + 16, -h / 2 + 16, w - 32, h - 32, ['#bfe8ff', '#fff0b0', '#d8f5c8'][k]); circ(c, 0, 0, w * 0.2); fs(c, '#ffcfa3', 0); circ(c, -10, -5, 4); fs(c, INK, 0); circ(c, 10, -5, 4); fs(c, INK, 0); curve(c, -12, 10, 0, 22, 12, 10, 4); if (k === 1) { R(c, -w * 0.2, -w * 0.3, w * 0.4, 16, '#ff4f5e'); } c.restore(); };
  frame(260, 220, 200, 240, -0.04, 0); frame(500, 170, 150, 150, 0.05, 1); frame(1250, 200, 240, 180, 0.12, 2);
  // sofa
  rr(c, 820, 380, 900, 420, 80); soft(c, '#6a8ae0', 6);
  rr(c, 760, 520, 160, 400, 60); soft(c, '#5a78d0', 6);
  rr(c, 900, 600, 380, 130, 40); soft(c, '#7f9cf0', 5); rr(c, 1280, 600, 380, 130, 40); soft(c, '#7f9cf0', 5);
  c.save(); c.translate(1080, 520); c.rotate(-0.2); rr(c, -80, -70, 160, 140, 36); soft(c, '#ffcf3f'); circ(c, 0, 0, 30); fs(c, '#ff8a5c', 0); c.restore();
  // floor lamp + plant
  R(c, 640, 250, 14, 500, '#7a5a4a'); poly(c, [560, 280, 735, 280, 700, 150, 595, 150]); soft(c, '#fff0c0', 6);
  glow(c, 648, 260, 240, 'rgba(255,240,180,.5)');
  for (let i = 0; i < 7; i++) { c.save(); c.translate(150, 640); c.rotate(-1.2 + i * 0.4); ell(c, 0, -130, 34, 110); soft(c, i % 2 ? '#4fae6a' : '#6fcf7a'); c.restore(); }
  poly(c, [70, 620, 230, 620, 210, 780, 90, 780]); soft(c, '#fff0e0', 6);
  // rug and scattered toys
  ell(c, 800, 930, 900, 160); fs(c, '#ffd98a', 0); ell(c, 800, 930, 700, 110); fs(c, null, 14, '#ff9d7a');
}

export function paintScene(id) {
  const S = 0.75, padX = 500, padY = 500, W = 1600 + padX * 2, H = 1000 + padY * 2;
  const cv = canvas(W * S, H * S), c = cv.getContext('2d');
  c.scale(S, S); c.translate(padX, padY);
  if (id === 'bedroom') bedroom(c, false);
  else if (id === 'night') bedroom(c, true);
  else if (id === 'class') classroom(c, false);
  else if (id === 'show') classroom(c, true);
  else lounge(c);
  return { cv, x: -padX, y: -padY, w: W, h: H };
}
