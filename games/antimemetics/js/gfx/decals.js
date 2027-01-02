// Painted surfaces for the walls of the world: noticeboards, maps, charts, screens and door plates.
import * as THREE from './three.js';
import { rng, hash } from '../util.js';
import { TEX, patch } from './mats.js';

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const cache = new Map();
const SANS = '"Helvetica Neue", Arial, sans-serif', MONO = '"Courier New", monospace', HAND = '"Segoe Print", "Bradley Hand", "Comic Sans MS", cursive';

function scrawl(x, R, X, Y, w, h, col = '#333', gap = 7) {
  x.strokeStyle = col; x.lineWidth = 1.2;
  for (let y = Y + gap; y < Y + h - 3; y += gap) {
    x.beginPath(); let px = X + 4; const end = X + w * (0.5 + R() * 0.45); x.moveTo(px, y);
    while (px < end) { px += 2 + R() * 3; x.lineTo(px, y + (R() - 0.5) * 3); if (R() < 0.12) { px += 4; x.moveTo(px, y); } }
    x.stroke();
  }
}
function sheet(x, R, X, Y, w, h, col = '#e8e4d8', ink = '#444') {
  x.save(); x.translate(X + w / 2, Y + h / 2); x.rotate((R() - 0.5) * 0.16);
  x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(-w / 2 + 3, -h / 2 + 3, w, h); x.fillStyle = col; x.fillRect(-w / 2, -h / 2, w, h);
  if (R() < 0.25) { x.fillStyle = `hsl(${R() * 360},15%,${30 + R() * 30}%)`; x.fillRect(-w / 2 + 5, -h / 2 + 5, w - 10, h * 0.5); scrawl(x, R, -w / 2, 2, w, h / 2, ink); }
  else scrawl(x, R, -w / 2, -h / 2, w, h, ink);
  x.fillStyle = '#b22'; x.beginPath(); x.arc(0, -h / 2 + 5, 3, 0, 7); x.fill(); x.restore();
}
function threads(x, R, W, H, n = 12, col = 'rgba(190,20,20,.85)') {
  x.strokeStyle = col; x.lineWidth = 2;
  for (let i = 0; i < n; i++) { x.beginPath(); x.moveTo(R() * W, R() * H); x.lineTo(R() * W, R() * H); x.stroke(); }
}
function board(x, R, W, H, bg, n = 40, cols = ['#e8e4d8', '#ddd6c0', '#e8e8e8', '#e8d890']) {
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 400; i++) { x.fillStyle = `rgba(0,0,0,${R() * 0.08})`; x.fillRect(R() * W, R() * H, 3, 3); }
  for (let i = 0; i < n; i++) sheet(x, R, R() * (W - 60), R() * (H - 70), 40 + R() * 30, 50 + R() * 30, R.pick(cols));
}
function earth(x, W, H, tint, alpha = 1) {
  const img = TEX.earth?.image; x.save(); x.globalAlpha = alpha;
  if (img) x.drawImage(img, 0, 0, W, H); else { x.fillStyle = '#234'; x.fillRect(0, 0, W, H); }
  x.globalCompositeOperation = 'multiply'; x.fillStyle = tint; x.fillRect(0, 0, W, H); x.restore();
}
// Five jointed fingers around a pentagonal mouth, each sprouting smaller hands.
function sigil(x, cx, cy, r, col, depth = 2, rot = 0) {
  const ang = i => rot - Math.PI / 2 + i * Math.PI * 0.4;
  const pent = (k, o = 0) => { x.beginPath(); for (let i = 0; i < 5; i++) x.lineTo(cx + Math.cos(ang(i) + o) * r * k, cy + Math.sin(ang(i) + o) * r * k); x.closePath(); };
  x.lineCap = 'round'; x.lineJoin = 'round';
  const tips = [];
  // palm web
  x.fillStyle = col; x.globalAlpha = 0.22; pent(0.36); x.fill(); x.globalAlpha = 1;
  for (let i = 0; i < 5; i++) {
    let a = ang(i), px = cx + Math.cos(a) * r * 0.27, py = cy + Math.sin(a) * r * 0.27;
    for (let j = 0; j < 3; j++) {
      const len = r * [0.27, 0.21, 0.17][j], w0 = r * [0.085, 0.066, 0.05][j], w1 = r * [0.066, 0.05, 0.012][j];
      a += j ? 0.2 : -0.12;
      const dx = Math.cos(a), dy = Math.sin(a), qx = px + dx * len, qy = py + dy * len, nx = -dy, ny = dx, mx = (px + qx) / 2, my = (py + qy) / 2, wm = (w0 + w1) * 0.62;
      x.beginPath(); x.moveTo(px + nx * w0, py + ny * w0); x.quadraticCurveTo(mx + nx * wm, my + ny * wm, qx + nx * w1, qy + ny * w1);
      x.lineTo(qx + dx * w1 * 0.8, qy + dy * w1 * 0.8); x.lineTo(qx - nx * w1, qy - ny * w1); x.quadraticCurveTo(mx - nx * wm, my - ny * wm, px - nx * w0, py - ny * w0); x.closePath();
      x.fillStyle = col; x.globalAlpha = 0.3; x.fill(); x.globalAlpha = 1;
      x.strokeStyle = col; x.lineWidth = Math.max(1, r * 0.016); x.stroke();
      if (depth > 0) {
        x.lineWidth = Math.max(0.8, r * 0.007); x.globalAlpha = 0.7; x.beginPath();
        x.moveTo(px, py); x.lineTo(qx, qy);
        for (let k = 1; k < 4; k++) { const t = k / 4, w = (w0 + (w1 - w0) * t) * 0.8, bx = px + dx * len * t, by = py + dy * len * t; x.moveTo(bx + nx * w, by + ny * w); x.quadraticCurveTo(bx + dx * w * 0.6, by + dy * w * 0.6, bx - nx * w, by - ny * w); }
        x.stroke(); x.globalAlpha = 1;
        if (j === 0) tips.push([qx - nx * r * 0.13, qy - ny * r * 0.13, r * 0.13, a]);
      }
      x.fillStyle = col; x.beginPath(); x.arc(qx, qy, Math.max(1, w1 * 0.45), 0, 7); x.fill();
      px = qx; py = qy;
    }
    if (depth > 0) tips.push([px + Math.cos(a) * r * 0.1, py + Math.sin(a) * r * 0.1, r * 0.17, a]);
  }
  for (const [tx, ty, tr, ta] of tips) sigil(x, tx, ty, tr, col, depth - 1, ta + Math.PI / 2);
  // the mouth, ringed with teeth
  x.fillStyle = '#000'; pent(0.2); x.fill();
  x.strokeStyle = col; x.lineWidth = Math.max(1, r * 0.03); x.stroke();
  x.lineWidth = Math.max(0.8, r * 0.01); pent(0.27, Math.PI / 5); x.stroke();
  if (depth > 0) {
    x.fillStyle = col;
    for (let i = 0; i < 5; i++) for (let k = 0; k < 5; k++) {
      const a0 = ang(i), a1 = ang(i + 1), at = t => [cx + (Math.cos(a0) * (1 - t) + Math.cos(a1) * t) * r * 0.2, cy + (Math.sin(a0) * (1 - t) + Math.sin(a1) * t) * r * 0.2];
      const p = at(k / 5), q = at((k + 1) / 5), m = at((k + 0.5) / 5), d = k % 2 ? 0.62 : 0.45;
      x.beginPath(); x.moveTo(...p); x.lineTo(cx + (m[0] - cx) * d, cy + (m[1] - cy) * d); x.lineTo(...q); x.fill();
    }
  }
}

const PAINT = {
  notes: [512, 320, (x, R, W, H) => { board(x, R, W, H, '#8a6a48', 34); threads(x, R, W, H, 10); }],
  frenzy: [1024, 512, (x, R, W, H) => { board(x, R, W, H, '#c8ccd0', 150); threads(x, R, W, H, 40); for (let i = 0; i < 8; i++) { x.strokeStyle = '#b11'; x.lineWidth = 3; x.beginPath(); x.ellipse(R() * W, R() * H, 30, 22, 0, 0, 7); x.stroke(); } }],
  redwall: [1024, 512, (x, R, W, H) => {
    board(x, R, W, H, '#5a1414', 0); earth(x, W, H, '#c08070', 0.55);
    for (let i = 0; i < 70; i++) sheet(x, R, R() * (W - 50), R() * (H - 60), 34 + R() * 16, 42 + R() * 16, '#e4dcc8');
    threads(x, R, W, H, 30, 'rgba(240,230,210,.7)');
    for (let i = 0; i < 14; i++) { x.fillStyle = '#000'; x.beginPath(); x.arc(R() * W, R() * H, 6 + R() * 12, 0, 7); x.fill(); }
  }],
  world: [1024, 512, (x, R, W, H) => {
    x.fillStyle = '#000'; x.fillRect(0, 0, W, H); earth(x, W, H, '#80c0ff');
    const P = Array.from({ length: 40 }, () => [R() * W, 80 + R() * (H - 200)]);
    x.strokeStyle = 'rgba(120,255,160,.5)'; x.lineWidth = 1.5;
    for (let i = 0; i < 70; i++) { const a = R.pick(P), b = R.pick(P); x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); }
    x.fillStyle = '#ff5040'; for (const p of P) { x.beginPath(); x.arc(p[0], p[1], 5, 0, 7); x.fill(); }
  }],
  sigil: [1536, 768, (x, R, W, H) => {
    x.fillStyle = '#020604'; x.fillRect(0, 0, W, H); earth(x, W, H, '#1c3a2a', 0.6);
    const g = x.createRadialGradient(W / 2, H / 2, 20, W / 2, H / 2, 520); g.addColorStop(0, 'rgba(40,160,80,.35)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
    x.strokeStyle = 'rgba(80,255,140,.22)'; x.lineWidth = 1.5;
    for (let i = 0; i < 90; i++) { const a = R() * 6.283, d = 200 + R() * 500, px = W / 2 + Math.cos(a) * d * 1.5, py = H / 2 + Math.sin(a) * d * 0.8; x.beginPath(); x.moveTo(W / 2, H / 2); x.lineTo(px, py); x.stroke(); x.fillStyle = 'rgba(255,80,60,.8)'; x.fillRect(px - 3, py - 3, 6, 6); }
    for (let i = 0; i < 14; i++) { const s = i % 2 ? 1 : -1; x.globalAlpha = 1; sigil(x, W / 2 + s * (430 + R() * 300), 80 + R() * (H - 160), 30 + R() * 50, '#1f8a4c', 0, R() * 3); }
    x.shadowColor = '#20ff70'; x.shadowBlur = 18;
    sigil(x, W / 2, H / 2 + 12, 330, '#58ff98', 1);
  }],
  oldmap: [512, 320, (x, R, W, H) => { earth(x, W, H, '#d8c090'); x.globalCompositeOperation = 'screen'; x.fillStyle = '#4a3c24'; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; x.strokeStyle = '#a01818'; x.lineWidth = 4; x.beginPath(); x.arc(W * 0.17, H * 0.31, 16, 0, 7); x.stroke(); x.beginPath(); x.moveTo(W * 0.17, H * 0.31); x.quadraticCurveTo(W * 0.33, H * 0.05, W * 0.495, H * 0.21); x.stroke(); }],
  ukmap: [384, 512, (x, R, W, H) => { x.fillStyle = '#cbbd98'; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(80,60,30,.3)'; for (let i = 0; i < W; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.moveTo(0, i * 1.33); x.lineTo(W, i * 1.33); x.stroke(); }
    x.fillStyle = '#8a7a58'; x.beginPath(); [[200, 30], [250, 90], [230, 160], [270, 260], [330, 380], [300, 450], [120, 470], [180, 400], [150, 330], [190, 260], [140, 180], [160, 80]].forEach(p => x.lineTo(...p)); x.fill();
    x.fillStyle = '#a01818'; x.font = `bold 22px ${MONO}`; for (const [a, b, t] of [[215, 400, 'W'], [225, 150, 'S']]) { x.beginPath(); x.arc(a, b, 9, 0, 7); x.fill(); x.fillText(t, a + 14, b + 8); } }],
  chalk: [512, 256, (x, R, W, H) => { x.fillStyle = '#1e2c26'; x.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) scrawl(x, R, 20 + (i % 3) * 160, 20 + (i > 2) * 110, 140, 90, 'rgba(230,230,220,.7)', 12); x.strokeStyle = 'rgba(230,230,220,.7)'; x.lineWidth = 2; x.beginPath(); x.arc(400, 180, 40, 0, 7); x.stroke(); }],
  white: [512, 256, (x, R, W, H) => { x.fillStyle = '#e6e8e8'; x.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) scrawl(x, R, 20 + (i % 3) * 160, 20 + (i > 2) * 110, 140, 90, ['#234', '#a22', '#262'][i % 3], 12); }],
  chart: [384, 256, (x, R, W, H) => { x.fillStyle = '#e8e2d0'; x.fillRect(0, 0, W, H); x.strokeStyle = '#333'; x.lineWidth = 2; x.strokeRect(40, 20, 320, 200); x.strokeStyle = '#a22'; x.lineWidth = 4; x.beginPath(); for (let i = 0; i <= 15; i++) x.lineTo(45 + i * 20, 50 + (i < 3 ? i * 4 : 12 + (i - 3) ** 1.3 * 6) + R() * 6); x.stroke(); x.fillStyle = '#333'; x.font = `14px ${MONO}`; x.fillText('1991', 40, 240); x.fillText('2006', 320, 240); }],
  plans: [512, 384, (x, R, W, H) => { x.fillStyle = '#1c3a66'; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(200,220,255,.7)'; x.lineWidth = 2; for (let i = 0; i < 30; i++) x.strokeRect(180, 20 + i * 8, 150, 8); x.strokeRect(60, 270, 390, 90); x.strokeStyle = '#f84'; x.lineWidth = 4; x.strokeRect(60, 270, 390, 90); x.fillStyle = '#f84'; x.font = `bold 30px ${MONO}`; x.fillText('B30', 225, 326); }],
  schem: [512, 384, (x, R, W, H) => { x.fillStyle = '#16305a'; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(200,225,255,.75)'; x.lineWidth = 2; for (let i = 1; i < 7; i++) { x.beginPath(); x.ellipse(256, 220, i * 30, i * 22, 0, Math.PI, 0); x.stroke(); } for (let i = 0; i < 10; i++) { x.beginPath(); x.moveTo(80 + i * 39, 220); x.quadraticCurveTo(80 + i * 39, 120, 256, 80); x.stroke(); } x.strokeRect(70, 220, 372, 20); scrawl(x, R, 60, 260, 400, 100, 'rgba(200,225,255,.7)', 12); }],
  poster: [256, 384, (x, R, W, H) => { x.fillStyle = '#c8b48a'; x.fillRect(0, 0, W, H); x.fillStyle = '#7a1c14'; x.beginPath(); x.moveTo(128, 40); x.lineTo(220, 220); x.lineTo(36, 220); x.fill(); x.fillStyle = '#c8b48a'; x.beginPath(); x.ellipse(128, 160, 50, 26, 0, 0, 7); x.fill(); x.fillStyle = '#111'; x.beginPath(); x.arc(128, 160, 18, 0, 7); x.fill(); x.font = `bold 34px Georgia, serif`; x.textAlign = 'center'; x.fillText('THINK', 128, 280); x.fillText('NOTHING', 128, 325); }],
  art: [256, 320, (x, R, W, H) => { const h = R() * 360; x.fillStyle = `hsl(${h},20%,70%)`; x.fillRect(0, 0, W, H); for (let i = 0; i < 9; i++) { x.fillStyle = `hsla(${h + R() * 120},35%,${25 + R() * 45}%,.8)`; if (R() < 0.5) x.fillRect(R() * W * 0.7, R() * H * 0.7, 40 + R() * 120, 40 + R() * 140); else { x.beginPath(); x.arc(R() * W, R() * H, 20 + R() * 60, 0, 7); x.fill(); } } }],
  land: [384, 256, (x, R, W, H) => { const h = 180 + R() * 60, g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `hsl(${h},30%,45%)`); g.addColorStop(0.6, `hsl(${30 + R() * 20},40%,70%)`); g.addColorStop(1, '#334'); x.fillStyle = g; x.fillRect(0, 0, W, H); for (let l = 0; l < 4; l++) { x.fillStyle = `hsl(${90 + l * 20},20%,${35 - l * 7}%)`; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= 12; i++) x.lineTo(i * 32, 110 + l * 30 + R() * 40); x.lineTo(W, H); x.fill(); } }],
  kids: [512, 256, (x, R, W, H) => { x.fillStyle = '#3a5a8a'; x.fillRect(0, 0, W, H); for (let i = 0; i < 10; i++) { const X = 15 + (i % 5) * 100, Y = 15 + (i > 4) * 122; x.fillStyle = '#eee'; x.fillRect(X, Y, 84, 104); for (let j = 0; j < 6; j++) { x.strokeStyle = `hsl(${R() * 360},70%,50%)`; x.lineWidth = 4; x.beginPath(); x.arc(X + 20 + R() * 44, Y + 20 + R() * 64, 6 + R() * 14, 0, R() * 7); x.stroke(); } } }],
  cctv: [512, 320, (x, R, W, H) => { x.fillStyle = '#000'; x.fillRect(0, 0, W, H); for (let i = 0; i < 6; i++) { const X = (i % 3) * 170 + 4, Y = (i > 2) * 160 + 4; const g = x.createLinearGradient(X, Y, X, Y + 150); g.addColorStop(0, '#1a2420'); g.addColorStop(1, '#4a5a50'); x.fillStyle = g; x.fillRect(X, Y, 162, 152); x.fillStyle = '#0c100e'; x.fillRect(X + 50 + R() * 40, Y + 40, 30, 70); x.fillStyle = 'rgba(255,255,255,.06)'; for (let y = 0; y < 150; y += 4) x.fillRect(X, Y + y, 162, 1); } }],
  screen: [512, 320, (x, R, W, H) => { x.fillStyle = '#0a1420'; x.fillRect(0, 0, W, H); x.fillStyle = '#1c3a5a'; x.fillRect(0, 0, W, 30); x.fillRect(0, 30, 110, H); for (let y = 50; y < H - 20; y += 14) { x.fillStyle = R() < 0.15 ? '#000' : 'rgba(160,210,255,.7)'; if (x.fillStyle === '#000000') { x.fillStyle = '#c33'; } x.fillRect(130, y, 80 + R() * 280, 6); } }],
  rec: [512, 320, (x, R, W, H) => { const g = x.createRadialGradient(256, 150, 20, 256, 160, 300); g.addColorStop(0, '#5a6a70'); g.addColorStop(1, '#10161a'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = '#1a1e22'; x.beginPath(); x.ellipse(256, 330, 130, 110, 0, 0, 7); x.fill(); x.beginPath(); x.ellipse(256, 150, 58, 74, 0, 0, 7); x.fill(); x.fillStyle = '#6a5a50'; x.beginPath(); x.ellipse(256, 160, 40, 54, 0, 0, 7); x.fill(); x.strokeStyle = '#36c'; x.lineWidth = 4; x.strokeRect(226, 146, 26, 16); x.strokeRect(260, 146, 26, 16); x.fillStyle = '#f22'; x.beginPath(); x.arc(30, 30, 9, 0, 7); x.fill(); x.fillStyle = 'rgba(0,0,0,.2)'; for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 2); }],
  graffiti: [1024, 512, (x, R, W, H) => { x.clearRect(0, 0, W, H); const W8 = ['HELP', 'REMEMBER ME', 'I WAS HERE', 'GAGE', '7175', 'DON\'T FORGET', 'ANNA', 'WHO AM I', 'B8', 'IT EATS']; x.textAlign = 'center'; for (let i = 0; i < 26; i++) { x.save(); x.translate(80 + R() * (W - 160), 40 + R() * (H - 60)); x.rotate((R() - 0.5) * 0.4); x.font = `${24 + R() * 30}px ${HAND}`; x.fillStyle = R.pick(['rgba(240,240,230,.8)', 'rgba(255,90,70,.8)', 'rgba(140,255,170,.8)']); x.fillText(R.pick(W8), 0, 0); x.restore(); } }],
  tally: [256, 256, (x, R) => { x.strokeStyle = 'rgba(30,20,20,.85)'; x.lineWidth = 4; for (let i = 0; i < 16; i++) { const X = 20 + (i % 4) * 58, Y = 20 + (i >> 2) * 58; for (let j = 0; j < 4; j++) { x.beginPath(); x.moveTo(X + j * 9, Y); x.lineTo(X + j * 9 + R() * 3, Y + 36); x.stroke(); } x.beginPath(); x.moveTo(X - 5, Y + 30); x.lineTo(X + 34, Y + 6); x.stroke(); } }],
  buttons: [128, 384, (x, R, W, H) => { x.fillStyle = '#8a8e92'; x.fillRect(0, 0, W, H); for (let i = 0; i < 12; i++) { x.fillStyle = i === 9 ? '#ffb040' : '#2a2c30'; x.beginPath(); x.arc(40 + (i % 2) * 48, 50 + (i >> 1) * 52, 15, 0, 7); x.fill(); } }],
  buttons2: [128, 512, (x, R, W, H) => { x.fillStyle = '#1a1010'; x.fillRect(0, 0, W, H); x.font = `bold 13px ${MONO}`; x.textAlign = 'center'; for (let i = 0; i < 22; i++) { const X = 36 + (i % 2) * 56, Y = 30 + (i >> 1) * 44; x.fillStyle = i === 21 ? '#ff3010' : '#c8a080'; x.beginPath(); x.arc(X, Y, 17, 0, 7); x.fill(); x.fillStyle = '#000'; x.fillText('B' + (9 + i), X, Y + 5); } }],
  portal: [256, 512, (x, R, W, H) => { x.fillStyle = '#020101'; x.fillRect(0, 0, W, H); const g = x.createRadialGradient(128, 260, 10, 128, 260, 220); g.addColorStop(0, 'rgba(120,20,5,.55)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.strokeStyle = 'rgba(160,40,10,.5)'; x.lineWidth = 3; x.strokeRect(3, 3, W - 6, H - 6); }],
  hazard: [256, 64, (x, R, W, H) => { x.fillStyle = '#d8a818'; x.fillRect(0, 0, W, H); x.fillStyle = '#151515'; for (let i = -64; i < W; i += 64) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + 32, H); x.lineTo(i + 96, 0); x.lineTo(i + 64, 0); x.fill(); } }],
  clock: [128, 128, (x) => { x.fillStyle = '#eee'; x.beginPath(); x.arc(64, 64, 60, 0, 7); x.fill(); x.strokeStyle = '#222'; x.lineWidth = 6; x.stroke(); x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(64, 24); x.moveTo(64, 64); x.lineTo(92, 76); x.stroke(); }],
  stain: [256, 256, (x, R) => { for (let i = 0; i < 30; i++) { const X = 60 + R() * 136, Y = 60 + R() * 136, r = 20 + R() * 50, g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, 'rgba(20,16,10,.18)'); g.addColorStop(1, 'rgba(20,16,10,0)'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); } }],
  grime: [256, 256, (x, R) => { for (let i = 0; i < 40; i++) { const X = R() * 256, l = 60 + R() * 190, g = x.createLinearGradient(0, 0, 0, l); g.addColorStop(0, 'rgba(15,12,8,.3)'); g.addColorStop(1, 'rgba(15,12,8,0)'); x.fillStyle = g; x.fillRect(X, 0, 3 + R() * 14, l); } }],
  shade: [128, 128, (x) => { const g = x.createRadialGradient(64, 64, 8, 64, 64, 64); g.addColorStop(0, 'rgba(0,0,0,.75)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 128, 128); }],
  edge: [8, 128, (x) => { const g = x.createLinearGradient(0, 0, 0, 128); g.addColorStop(0, 'rgba(0,0,0,.6)'); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, 8, 128); }],
  rug: [512, 340, (x, R, W, H) => {
    const h = R() * 30; x.fillStyle = `hsl(${h},32%,22%)`; x.fillRect(0, 0, W, H);
    const dia = (cx, cy, a, b, c) => { x.fillStyle = c; x.beginPath(); x.moveTo(cx, cy - b); x.lineTo(cx + a, cy); x.lineTo(cx, cy + b); x.lineTo(cx - a, cy); x.fill(); };
    for (let i = 0; i < 14; i++) for (let j = 0; j < 9; j++) dia(i * 40 + (j % 2) * 20, j * 40, 9, 12, 'rgba(200,170,120,.18)');
    dia(256, 170, 110, 80, 'rgba(25,32,48,.8)'); dia(256, 170, 80, 58, 'rgba(150,120,80,.6)'); dia(256, 170, 50, 36, `hsl(${h},30%,20%)`); dia(256, 170, 16, 12, 'rgba(180,150,100,.6)');
    x.strokeStyle = '#1e2430'; x.lineWidth = 34; x.strokeRect(30, 30, W - 60, H - 60); x.strokeStyle = 'rgba(190,160,110,.55)'; x.lineWidth = 3; x.strokeRect(12, 12, W - 24, H - 24); x.strokeRect(48, 48, W - 96, H - 96);
    for (let i = 0; i < 24; i++) { dia(30 + i * 19.6, 30, 6, 8, 'rgba(160,90,60,.6)'); dia(30 + i * 19.6, H - 30, 6, 8, 'rgba(160,90,60,.6)'); }
    for (let i = 0; i < 15; i++) { dia(30, 30 + i * 20, 8, 6, 'rgba(160,90,60,.6)'); dia(W - 30, 30 + i * 20, 8, 6, 'rgba(160,90,60,.6)'); }
    for (let i = 0; i < 9000; i++) { x.fillStyle = R() < 0.5 ? 'rgba(0,0,0,.14)' : 'rgba(255,240,220,.06)'; x.fillRect(R() * W, R() * H, 3, 1); }
  }],
  mem0: [256, 192, (x, R, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#200808'); g.addColorStop(1, '#a03a20'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = '#000'; x.beginPath(); x.arc(170, 110, 18, 0, 7); x.fill(); x.fillRect(0, 140, W, 60); x.fillRect(80, 100, 8, 40); }],
  mem1: [256, 192, (x, R, W, H) => { x.fillStyle = '#0c0e12'; x.fillRect(0, 0, W, H); const g = x.createRadialGradient(128, 100, 5, 128, 100, 90); g.addColorStop(0, '#8a8070'); g.addColorStop(1, '#0c0e12'); x.fillStyle = g; x.fillRect(0, 0, W, H); x.fillStyle = '#eee'; x.fillRect(112, 80, 32, 46); x.fillStyle = '#e8641c'; x.fillRect(112, 98, 32, 8); }],
  mem2: [256, 192, (x, R, W, H) => { x.fillStyle = '#6a6c70'; x.fillRect(0, 0, W, H); x.fillStyle = '#1a1c24'; x.beginPath(); x.moveTo(60, 192); x.lineTo(80, 80); x.lineTo(176, 80); x.lineTo(196, 192); x.fill(); x.fillStyle = '#6a6c70'; x.beginPath(); x.arc(128, 60, 28, 0, 7); x.arc(128, 135, 26, 0, 7); x.fill(); }],
  mem3: [256, 192, (x, R, W, H) => { x.fillStyle = '#141a2c'; x.fillRect(0, 0, W, H); x.fillStyle = '#c8a060'; x.beginPath(); x.moveTo(150, 20); x.lineTo(200, 20); x.lineTo(200, 130); x.lineTo(90, 192); x.lineTo(20, 192); x.lineTo(150, 130); x.fill(); x.fillStyle = '#0a0c14'; x.beginPath(); x.arc(175, 50, 12, 0, 7); x.fill(); x.fillRect(162, 62, 26, 70); }],
  exit: [256, 96, (x, R, W, H) => { x.fillStyle = '#0a8a40'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.font = `bold 56px ${SANS}`; x.textAlign = 'center'; x.fillText('EXIT', W / 2, 68); }],
};

function make(key, w, h, draw, o) {
  if (cache.has(key)) return cache.get(key);
  const c = cv(w, h), x = c.getContext('2d'); draw(x, rng(hash(key)), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  let m;
  if (o.glow) { m = new THREE.MeshBasicMaterial({ map: t, transparent: !!o.alpha, depthWrite: !o.alpha, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending }); m.color.setScalar(o.glow); }
  else { m = new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.8, transparent: !!o.alpha, depthWrite: !o.alpha, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }); patch(m, 'decal', { frag: [['#include <roughnessmap_fragment>', `vec3 dw = texture2D(tWear, (vW.xy + vW.z * 0.7) * 1.3).rgb; float roughnessFactor = clamp(roughness + (dw.r - 0.5) * 0.3, 0.1, 1.0); diffuseColor.rgb *= 0.94 + dw.b * 0.12;`]], fpars: 'uniform sampler2D tWear;\n' }); }
  m.userData.shared = true; m.userData.noShadow = true; m.userData.aspect = w / h;
  cache.set(key, m); return m;
}
const STYLE = { world: { glow: 1.6 }, sigil: { glow: 1.5 }, cctv: { glow: 1.3 }, screen: { glow: 1.4 }, rec: { glow: 1.3 }, graffiti: { glow: 1.2, alpha: 1 }, tally: { alpha: 1 }, buttons2: { glow: 1.5 }, portal: { glow: 1.5 }, stain: { alpha: 1 }, grime: { alpha: 1 }, shade: { alpha: 1 }, edge: { alpha: 1 }, exit: { glow: 1.8 }, mem0: { glow: 1.1 }, mem1: { glow: 1.1 }, mem2: { glow: 1.1 }, mem3: { glow: 1.1 }, rug: { rough: 1 } };
export const aspect = k => (PAINT[k] ? PAINT[k][0] / PAINT[k][1] : 3);
export function decalMat(k, v = 0) { const [w, h, d] = PAINT[k]; return make(k + v, w, h, d, STYLE[k] || {}); }
// A small plate with lettering, for doors and walls.
export function plateMat(text, { bg = '#1c2024', fg = '#e8e4d8', glow = 0, wide = 3 } = {}) {
  return make(`plate|${text}|${bg}|${fg}|${glow}|${wide}`, 128 * wide, 128, (x, R, W, H) => {
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, H); }
    let s = 80; x.font = `bold ${s}px ${SANS}`; const w = x.measureText(text).width; if (w > W - 30) { s *= (W - 30) / w; x.font = `bold ${s}px ${SANS}`; }
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, W / 2, H / 2 + 4);
  }, glow ? { glow, alpha: !bg } : { alpha: !bg, rough: 0.5 });
}
