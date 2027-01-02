// Painted surfaces for the walls of the world: noticeboards, maps, charts, screens and door plates.
import * as THREE from './three.js';
import { rng, hash } from '../util.js';
import { TEX, patch } from './mats.js';
import { loadBitmap, texOpts } from './assets.js';
import { ART } from './interiors_index.js';

const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
const cache = new Map();
const SANS = '"Helvetica Neue", Arial, sans-serif', MONO = '"Courier New", monospace';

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
const PI_ = Math.PI;
// Brush strokes that read as writing from a distance, whatever fonts the machine has.
function glyphs(x, R, X, Y, s, n, col = '#111', vertical = false) {
  x.strokeStyle = col; x.lineCap = 'round'; x.lineWidth = Math.max(1.5, s * 0.11);
  for (let i = 0; i < n; i++) {
    const ox = X + (vertical ? 0 : i * s * 1.2), oy = Y + (vertical ? i * s * 1.2 : 0), m = 4 + (R() * 5 | 0);
    x.beginPath();
    for (let j = 0; j < m; j++) {
      const a = R.int(0, 4) / 4 * s, b = R.int(0, 4) / 4 * s, l = (1 + R.int(0, 2)) / 4 * s, q = R();
      x.moveTo(ox + a, oy + b);
      if (q < 0.45) x.lineTo(ox + Math.min(s, a + l * 1.5), oy + b + (R() - 0.5) * 2); else if (q < 0.85) x.lineTo(ox + a, oy + Math.min(s, b + l * 1.5)); else x.lineTo(ox + a - l * 0.7, oy + b + l);
    }
    x.stroke();
  }
}
function wave(x, X, Y, w, h, col, f, lw = 3) { x.strokeStyle = col; x.lineWidth = lw; x.beginPath(); for (let i = 0; i <= w; i += 3) x.lineTo(X + i, Y + f(i / w) * h); x.stroke(); }
function grid(x, W, H, n, col) { x.strokeStyle = col; x.lineWidth = 1; x.beginPath(); for (let i = 0; i <= W; i += n) { x.moveTo(i, 0); x.lineTo(i, H); } for (let i = 0; i <= H; i += n) { x.moveTo(0, i); x.lineTo(W, i); } x.stroke(); }
function fill(x, W, H, c) { x.fillStyle = c; x.fillRect(0, 0, W, H); }
function dot(x, X, Y, r, c) { x.fillStyle = c; x.beginPath(); x.arc(X, Y, r, 0, 7); x.fill(); }
function glowDot(x, X, Y, r, c) { const g = x.createRadialGradient(X, Y, 0, X, Y, r); g.addColorStop(0, c); g.addColorStop(1, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(X - r, Y - r, r * 2, r * 2); }
function label(x, t, X, Y, s, c, font = MONO, al = 'left') { x.fillStyle = c; x.font = `bold ${s}px ${font}`; x.textAlign = al; x.fillText(t, X, Y); x.textAlign = 'left'; }
function orbits(x, R, X, Y, r, cols, lw = 2) {
  cols.forEach((c, i) => {
    x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); const a = R() * 6, b = 1.5 + R(), p = R() * 6; let px, py;
    for (let k = 0; k <= 200; k++) { const t = k / 200 * 9; px = X + Math.cos(t + a) * r * (0.6 + 0.4 * Math.sin(t * b * 0.37 + p)); py = Y + Math.sin(t * 1.1 + p) * r * (0.6 + 0.4 * Math.cos(t * 0.53 + i)); x.lineTo(px, py); }
    x.stroke(); dot(x, px, py, lw * 3, c);
  });
}
function aged(x, R, W, H, k = 0.1) { for (let i = 0; i < 500; i++) { x.fillStyle = `rgba(60,40,20,${R() * k})`; x.fillRect(R() * W, R() * H, 2 + R() * 6, 2 + R() * 6); } }

const PAINT = {
  notes: [512, 320, (x, R, W, H) => { board(x, R, W, H, '#8a6a48', 34); threads(x, R, W, H, 10); }],
  frenzy: [1024, 512, (x, R, W, H) => { board(x, R, W, H, '#b8bcc0', 120); threads(x, R, W, H, 40); for (let i = 0; i < 8; i++) { x.strokeStyle = '#b11'; x.lineWidth = 3; x.beginPath(); x.ellipse(R() * W, R() * H, 30, 22, 0, 0, 7); x.stroke(); } }],
  world: [1024, 512, (x, R, W, H) => {
    fill(x, W, H, '#000'); earth(x, W, H, '#80c0ff');
    const P = Array.from({ length: 30 }, () => [R() * W, 80 + R() * (H - 200)]);
    x.strokeStyle = 'rgba(120,200,255,.4)'; x.lineWidth = 1.5;
    for (let i = 0; i < 40; i++) { const a = R.pick(P), b = R.pick(P); x.beginPath(); x.moveTo(...a); x.quadraticCurveTo((a[0] + b[0]) / 2, Math.min(a[1], b[1]) - 80, ...b); x.stroke(); }
    for (const p of P) { dot(x, p[0], p[1], 5, '#ff5040'); x.strokeStyle = 'rgba(255,80,60,.5)'; x.beginPath(); x.arc(p[0], p[1], 12, 0, 7); x.stroke(); }
  }],
  oldmap: [512, 320, (x, R, W, H) => { earth(x, W, H, '#d8c090'); x.globalCompositeOperation = 'screen'; fill(x, W, H, '#4a3c24'); x.globalCompositeOperation = 'source-over'; x.strokeStyle = '#a01818'; x.lineWidth = 4; x.beginPath(); x.arc(W * 0.84, H * 0.24, 14, 0, 7); x.stroke(); }],
  topo: [384, 512, (x, R, W, H) => { fill(x, W, H, '#d8ccaa'); grid(x, W, H, 48, 'rgba(80,60,30,.25)');
    for (let i = 1; i < 12; i++) { x.strokeStyle = 'rgba(110,70,30,.6)'; x.lineWidth = i % 4 ? 1.2 : 2.5; x.beginPath(); for (let a = 0; a <= 6.3; a += 0.2) { const r = i * 15 * (1 + 0.2 * Math.sin(a * 3 + i * 0.2)); x.lineTo(200 + Math.cos(a) * r, 220 + Math.sin(a) * r * 1.2); } x.stroke(); }
    x.strokeStyle = '#b01818'; x.lineWidth = 5; x.setLineDash([14, 8]); x.beginPath(); x.arc(200, 220, 110, 0, 7); x.stroke(); x.setLineDash([]);
    x.fillStyle = '#b01818'; x.beginPath(); x.moveTo(200, 200); x.lineTo(218, 232); x.lineTo(182, 232); x.fill(); glyphs(x, R, 60, 420, 30, 7, '#a01818'); aged(x, R, W, H); }],
  dazibao: [768, 384, (x, R, W, H) => { for (let i = 0; i < 9; i++) { const w = 110 + R() * 90, h = 150 + R() * 150, X = R() * (W - w), Y = R() * (H - h); x.save(); x.translate(X + w / 2, Y + h / 2); x.rotate((R() - 0.5) * 0.12); x.fillStyle = R.pick(['#d8d0b8', '#c8b898', '#d8a8a0', '#e0d8c0']); x.fillRect(-w / 2, -h / 2, w, h); for (let c = 0; c < 4; c++) glyphs(x, R, w / 2 - 34 - c * 28, -h / 2 + 14, 20, Math.floor((h - 30) / 24), c === 0 ? '#a01818' : '#222', true); x.restore(); } }],
  banner: [1024, 128, (x, R, W, H) => { fill(x, W, H, '#9a1410'); glyphs(x, R, 70, 30, 68, 11, '#f0e0c0'); for (let i = 0; i < 20; i++) { x.fillStyle = 'rgba(0,0,0,.08)'; x.fillRect(R() * W, 0, 20, H); } }],
  banner2: [128, 768, (x, R, W, H) => { fill(x, W, H, '#9a1410'); glyphs(x, R, 30, 50, 68, 8, '#f0e0c0'); }],
  chalk: [512, 256, (x, R, W, H) => { fill(x, W, H, '#1e2c26'); for (let i = 0; i < 4; i++) scrawl(x, R, 20 + (i % 2) * 160, 20 + (i > 1) * 110, 140, 90, 'rgba(230,230,220,.7)', 12); orbits(x, R, 410, 128, 80, ['rgba(230,230,220,.7)', 'rgba(240,200,160,.6)']); }],
  chalk2: [512, 256, (x, R, W, H) => { fill(x, W, H, '#18241f'); for (let i = 0; i < 30; i++) glowDot(x, R() * W, R() * H, 60, 'rgba(200,210,200,.05)'); scrawl(x, R, 14, 200, 120, 46, 'rgba(230,230,220,.4)', 10); }],
  white: [512, 256, (x, R, W, H) => { fill(x, W, H, '#e6e8e8'); for (let i = 0; i < 4; i++) scrawl(x, R, 20 + (i % 2) * 160, 20 + (i > 1) * 110, 140, 90, ['#234', '#a22', '#262'][i % 3], 12); orbits(x, R, 410, 128, 80, ['#a22', '#234', '#262']); }],
  chart: [384, 256, (x, R, W, H) => { fill(x, W, H, '#e8e2d0'); grid(x, W, H, 32, 'rgba(200,80,60,.25)'); wave(x, 0, 150, W, 100, '#222', t => Math.sin(t * 90) * 0.05 + Math.exp(-((t - 0.3) ** 2) * 900) * -1 + Math.exp(-((t - 0.72) ** 2) * 900) * -0.8, 2); x.strokeStyle = '#b11'; x.lineWidth = 3; for (const t of [0.3, 0.72]) { x.beginPath(); x.arc(t * W, 80, 30, 0, 7); x.stroke(); } }],
  schem: [512, 384, (x, R, W, H) => { fill(x, W, H, '#16305a'); grid(x, W, H, 32, 'rgba(200,225,255,.12)'); x.strokeStyle = 'rgba(200,225,255,.8)'; x.lineWidth = 3; x.beginPath(); x.moveTo(100, 90); x.quadraticCurveTo(256, 290, 412, 90); x.stroke(); x.lineWidth = 1.5; for (let i = 0; i <= 8; i++) { const t = i / 8, px = 100 + 312 * t, py = 90 + 400 * t * (1 - t); x.beginPath(); x.moveTo(px, py); x.lineTo(256, 70); x.moveTo(px, py); x.lineTo(256, 240); x.stroke(); } x.strokeRect(226, 230, 60, 90); x.strokeRect(160, 320, 192, 20); scrawl(x, R, 350, 260, 140, 90, 'rgba(200,225,255,.7)', 12); }],
  canal: [768, 432, (x, R, W, H) => { fill(x, W, H, '#0c1a14'); for (let i = 0; i < 400; i++) dot(x, R() * W, R() * H, 10 + R() * 20, `rgba(40,${70 + R() * 50},40,.25)`); x.strokeStyle = '#1c4a6a'; x.lineWidth = 70; x.beginPath(); x.moveTo(-20, 300); x.bezierCurveTo(250, 260, 450, 180, 800, 120); x.stroke(); x.strokeStyle = '#ffc860'; x.lineWidth = 4; x.beginPath(); x.moveTo(370, 160); x.lineTo(400, 270); x.stroke(); dot(x, 370, 160, 8, '#ffc860'); dot(x, 400, 270, 8, '#ffc860'); x.fillStyle = '#ff5040'; x.save(); x.translate(200, 262); x.rotate(-0.2); x.fillRect(-50, -12, 100, 24); x.restore(); label(x, 'GAILLARD CUT', 24, 40, 26, '#cfe'); label(x, '9°04′N 79°40′W', 24, 70, 18, '#8aa'); }],
  art: [256, 320, (x, R, W, H) => { const h = R() * 360; fill(x, W, H, `hsl(${h},20%,70%)`); for (let i = 0; i < 9; i++) { x.fillStyle = `hsla(${h + R() * 120},35%,${25 + R() * 45}%,.8)`; if (R() < 0.5) x.fillRect(R() * W * 0.7, R() * H * 0.7, 40 + R() * 120, 40 + R() * 140); else dot(x, R() * W, R() * H, 20 + R() * 60, x.fillStyle); } }],
  land: [384, 256, (x, R, W, H) => { const h = 180 + R() * 60, g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, `hsl(${h},30%,45%)`); g.addColorStop(0.6, `hsl(${30 + R() * 20},40%,70%)`); g.addColorStop(1, '#334'); fill(x, W, H, g); for (let l = 0; l < 4; l++) { x.fillStyle = `hsl(${90 + l * 20},20%,${35 - l * 7}%)`; x.beginPath(); x.moveTo(0, H); for (let i = 0; i <= 12; i++) x.lineTo(i * 32, 110 + l * 30 + R() * 40); x.lineTo(W, H); x.fill(); } }],
  mended: [384, 288, (x, R, W, H) => { PAINT.land[2](x, R, W, H); fill(x, W, H, 'rgba(90,60,20,.3)'); for (let i = 0; i < 3; i++) { let px = R() * W, py = 0; x.strokeStyle = 'rgba(230,220,190,.7)'; x.lineWidth = 5; x.beginPath(); x.moveTo(px, py); while (py < H) { px += (R() - 0.5) * 40; py += 20; x.lineTo(px, py); } x.stroke(); x.strokeStyle = 'rgba(40,30,20,.6)'; x.lineWidth = 1.5; x.stroke(); } }],
  ink: [192, 512, (x, R, W, H) => { fill(x, W, H, '#6a5a40'); x.fillStyle = '#d8ccb0'; x.fillRect(16, 50, W - 32, H - 90); for (let l = 0; l < 4; l++) { const g = x.createLinearGradient(0, 150 + l * 60, 0, 260 + l * 60); g.addColorStop(0, `rgba(30,30,30,${0.3 + l * 0.18})`); g.addColorStop(1, 'rgba(30,30,30,0)'); x.fillStyle = g; x.beginPath(); x.moveTo(16, 300 + l * 60); let y = 200 + l * 60; for (let i = 16; i <= W - 16; i += 8) { y += (R() - 0.5) * 30; y = Math.max(130 + l * 50, Math.min(260 + l * 50, y)); x.lineTo(i, y); } x.lineTo(W - 16, 300 + l * 60); x.fill(); } glyphs(x, R, 140, 70, 14, 6, '#222', true); x.fillStyle = '#a22'; x.fillRect(140, 180, 14, 14); }],
  callig: [192, 512, (x, R, W, H) => { fill(x, W, H, '#5a4a3a'); x.fillStyle = '#e0d6bc'; x.fillRect(20, 50, W - 40, H - 90); glyphs(x, R, 66, 80, 60, 5, '#1a1a1a', true); x.fillStyle = '#a22'; x.fillRect(40, 420, 18, 18); }],
  kids: [512, 256, (x, R, W, H) => { fill(x, W, H, '#8a7a60'); for (let i = 0; i < 10; i++) { const X = 15 + (i % 5) * 100, Y = 15 + (i > 4) * 122; x.fillStyle = '#eee'; x.fillRect(X, Y, 84, 104); for (let j = 0; j < 6; j++) { x.strokeStyle = `hsl(${R() * 360},70%,50%)`; x.lineWidth = 4; x.beginPath(); x.arc(X + 20 + R() * 44, Y + 20 + R() * 64, 6 + R() * 14, 0, R() * 7); x.stroke(); } } }],
  photo: [256, 320, (x, R, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#bbb'); g.addColorStop(1, '#666'); fill(x, W, H, g); x.strokeStyle = '#333'; x.lineWidth = 3; x.beginPath(); for (let i = -300; i < 400; i += 36) { x.moveTo(i, 0); x.lineTo(i + 200, 220); x.moveTo(i + 200, 0); x.lineTo(i, 220); } for (let y = 30; y < 220; y += 45) { x.moveTo(0, y); x.lineTo(W, y + 10); } x.stroke(); x.fillStyle = '#444'; x.fillRect(0, 210, W, 110); for (const [X, Y, s] of [[100, 150, 1], [160, 215, 0.65]]) { x.fillStyle = '#2a2a2a'; x.beginPath(); x.ellipse(X, Y + 110 * s, 42 * s, 80 * s, 0, 0, 7); x.fill(); dot(x, X, Y, 24 * s, '#aaa'); x.fillStyle = '#1a1a1a'; x.beginPath(); x.arc(X, Y - 6 * s, 26 * s, PI_, 0); x.fill(); } for (let i = 0; i < 2000; i++) { x.fillStyle = `rgba(${R() < 0.5 ? '0,0,0' : '255,255,255'},.12)`; x.fillRect(R() * W, R() * H, 2, 2); } x.strokeStyle = '#ddd'; x.lineWidth = 12; x.strokeRect(0, 0, W, H); }],
  neg: [384, 256, (x, R, W, H) => { fill(x, W, H, '#1a0e08'); for (let i = 0; i < 12; i++) { x.fillStyle = '#e8d8c0'; x.fillRect(8 + i * 32, 10, 16, 12); x.fillRect(8 + i * 32, H - 22, 16, 12); } const g = x.createLinearGradient(0, 36, 0, 220); g.addColorStop(0, '#3a2414'); g.addColorStop(1, '#b07a48'); x.fillStyle = g; x.fillRect(20, 36, W - 40, 184); x.fillStyle = '#d8a878'; for (let i = 0; i < 6; i++) x.fillRect(30 + i * 58, 90 + R() * 60, 40, 130); x.fillRect(20, 200, W - 40, 20); label(x, `${1199 - (R() * 5 | 0)}:${10 + (R() * 49 | 0)}:${10 + (R() * 49 | 0)}`, W / 2, 140, 40, '#fff', MONO, 'center'); }],
  screen: [512, 320, (x, R, W, H) => { fill(x, W, H, '#0a1420'); x.fillStyle = '#1c3a5a'; x.fillRect(0, 0, W, 30); x.fillRect(0, 30, 110, H); for (let y = 50; y < H - 20; y += 14) { x.fillStyle = R() < 0.15 ? '#c33' : 'rgba(160,210,255,.7)'; x.fillRect(130, y, 80 + R() * 280, 6); } }],
  term: [512, 384, (x, R, W, H) => { fill(x, W, H, '#021006'); x.font = `18px ${MONO}`; x.fillStyle = '#50ff80'; for (let y = 30; y < H - 10; y += 22) { let s = ''; const n = 8 + R() * 30; for (let i = 0; i < n; i++) s += R() < 0.15 ? ' ' : '0123456789ABCDEF'[R() * 16 | 0]; x.fillText(s, 20, y); } x.fillStyle = 'rgba(0,0,0,.3)'; for (let y = 0; y < H; y += 4) x.fillRect(0, y, W, 2); }],
  scope: [512, 320, (x, R, W, H) => { fill(x, W, H, '#021006'); grid(x, W, H, 32, 'rgba(60,200,100,.2)'); wave(x, 0, 160, W, 90, '#60ff90', t => Math.sin(t * 30) * 0.4 * Math.sin(t * 3) + (R() - 0.5) * 0.5); }],
  waveg: [768, 384, (x, R, W, H) => { fill(x, W, H, '#040c08'); grid(x, W, H, 48, 'rgba(60,200,100,.18)'); wave(x, 0, 192, W, 60, '#50ff80', t => Math.sin(t * 80) * 0.08 + (R() - 0.5) * 0.12); label(x, '2.725 K', 20, 40, 28, '#50ff80'); }],
  waver: [768, 384, (x, R, W, H) => { fill(x, W, H, '#100404'); grid(x, W, H, 48, 'rgba(255,80,60,.18)'); const c = '.----.-----.--------...'; wave(x, 0, 250, W, 120, '#ff5040', t => { const u = t * 60; let k = 0; for (const s of c) { const w = s === '-' ? 3 : 1; if (u >= k && u < k + w) return -1; k += w + 1; } return 0; }, 5); label(x, '±5%', 20, 44, 32, '#ff6050'); }],
  orbitmap: [768, 432, (x, R, W, H) => { fill(x, W, H, '#04060c'); for (let i = 0; i < 200; i++) dot(x, R() * W, R() * H, R() * 1.5, '#889'); glowDot(x, W / 2, H / 2, 200, 'rgba(255,140,60,.15)'); orbits(x, R, W / 2, H / 2, 170, ['#ffb050', '#ff6040', '#ffe8b0'], 2.5); }],
  stars: [512, 512, (x, R, W, H) => { fill(x, W, H, '#10182a'); x.strokeStyle = 'rgba(200,180,120,.4)'; x.lineWidth = 1.5; for (let r = 60; r < 260; r += 60) { x.beginPath(); x.arc(256, 256, r, 0, 7); x.stroke(); } for (let a = 0; a < 12; a++) { x.beginPath(); x.moveTo(256, 256); x.lineTo(256 + Math.cos(a / 1.91) * 240, 256 + Math.sin(a / 1.91) * 240); x.stroke(); } for (let c = 0; c < 12; c++) { let px = 80 + R() * 350, py = 80 + R() * 350; x.strokeStyle = 'rgba(220,200,150,.6)'; x.beginPath(); x.moveTo(px, py); for (let i = 0; i < 5; i++) { dot(x, px, py, 2 + R() * 3, '#f0e0b0'); px += (R() - 0.5) * 70; py += (R() - 0.5) * 70; x.lineTo(px, py); } x.stroke(); } }],
  game: [384, 512, (x, R, W, H) => { const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a0c18'); g.addColorStop(0.7, '#8a3a18'); g.addColorStop(1, '#1a0c08'); fill(x, W, H, g); for (const [X, Y, r, c] of [[120, 150, 50, '#ffb050'], [250, 120, 34, '#ff7040'], [220, 230, 24, '#fff0c0']]) { glowDot(x, X, Y, r * 2.2, c); dot(x, X, Y, r * 0.6, '#fff4e0'); } x.fillStyle = '#0a0606'; x.beginPath(); x.moveTo(60, 400); x.lineTo(192, 270); x.lineTo(324, 400); x.fill(); x.fillRect(0, 398, W, 120); label(x, 'THREE BODY', W / 2, 460, 44, '#e8c890', 'Georgia, serif', 'center'); }],
  faction: [384, 512, (x, R, W, H) => { fill(x, W, H, '#d8d4c8'); x.fillStyle = R.pick(['#7a1410', '#1c3a6a', '#2a5a3a']); x.fillRect(0, 0, W, 90); for (let i = 0; i < 3; i++) dot(x, 150 + i * 42, i === 1 ? 30 : 60, 14, '#eee'); for (let i = 0; i < 6; i++) { x.fillStyle = '#555'; x.fillRect(24 + (i % 3) * 116, 110 + (i >> 1) * 120, 100, 100); dot(x, 74 + (i % 3) * 116, 150 + (i >> 1) * 120, 22, '#222'); } scrawl(x, R, 24, 360, 330, 130, '#333', 14); }],
  menu: [512, 256, (x, R, W, H) => { fill(x, W, H, '#e8e0c8'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#b02018' : '#c8a020'; x.fillRect(10 + i * 62, 10, 54, H - 20); glyphs(x, R, 20 + i * 62, 24, 34, 4, '#fff', true); label(x, String(3 + (R() * 20 | 0)), 37 + i * 62, 232, 24, '#fff', SANS, 'center'); } }],
  hexagram: [512, 512, (x, R, W, H) => { fill(x, W, H, '#1a1410'); x.fillStyle = '#c8a050'; for (let i = 0; i < 8; i++) { x.save(); x.translate(256, 256); x.rotate(i * Math.PI / 4); for (let j = 0; j < 3; j++) { const y = -200 + j * 26; if ((i >> j) & 1) x.fillRect(-40, y, 80, 16); else { x.fillRect(-40, y, 34, 16); x.fillRect(6, y, 34, 16); } } x.restore(); } x.strokeStyle = '#c8a050'; x.lineWidth = 4; x.beginPath(); x.arc(256, 256, 100, 0, 7); x.stroke(); dot(x, 256, 256, 30, '#c8a050'); }],
  stained: [192, 512, (x, R, W, H) => { fill(x, W, H, '#000'); x.save(); x.beginPath(); x.moveTo(8, H); x.lineTo(8, 140); x.quadraticCurveTo(8, 40, 96, 6); x.quadraticCurveTo(184, 40, 184, 140); x.lineTo(184, H); x.clip(); for (let i = 0; i < 6; i++) for (let j = 0; j < 16; j++) { x.fillStyle = R.pick(['#a01818', '#1838a0', '#c89018', '#18704a', '#602080', '#204a90']); x.fillRect(i * 32 + 2, j * 32 + 2, 28, 28); } for (const [X, Y] of [[96, 150], [66, 210], [126, 210]]) { dot(x, X, Y, 26, '#111'); dot(x, X, Y, 22, '#ffd060'); } x.restore(); }],
  rose: [512, 512, (x, R, W, H) => { fill(x, W, H, '#000'); for (let i = 0; i < 16; i++) for (let j = 1; j < 5; j++) { x.fillStyle = ['#a01818', '#1838a0', '#c89018', '#18704a'][(i + j) % 4]; x.beginPath(); x.arc(256, 256, j * 60, i / 16 * 6.283 + 0.03, (i + 1) / 16 * 6.283 - 0.03); x.arc(256, 256, j * 60 - 54, (i + 1) / 16 * 6.283 - 0.03, i / 16 * 6.283 + 0.03, true); x.fill(); } dot(x, 256, 256, 40, '#ffd060'); }],
  lattice: [256, 256, (x, R, W, H) => { fill(x, W, H, '#e8d0a0'); x.strokeStyle = '#3a2014'; x.lineWidth = 8; x.strokeRect(4, 4, W - 8, H - 8); x.lineWidth = 5; for (let i = 32; i < W; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, H); x.moveTo(0, i); x.lineTo(W, i); x.stroke(); } x.fillStyle = '#b01818'; x.beginPath(); x.moveTo(128, 80); x.lineTo(176, 128); x.lineTo(128, 176); x.lineTo(80, 128); x.fill(); }],
  holo: [512, 320, (x, R, W, H) => { fill(x, W, H, '#000'); x.strokeStyle = '#30c0ff'; x.lineWidth = 2; x.strokeRect(6, 6, W - 12, H - 12); for (let i = 0; i < 4; i++) { x.beginPath(); x.arc(130, 160, 30 + i * 25, R() * 6, R() * 6 + 3); x.stroke(); } for (let i = 0; i < 12; i++) { x.fillStyle = i % 4 ? 'rgba(48,192,255,.7)' : '#ffb040'; x.fillRect(270, 30 + i * 22, 40 + R() * 180, 8); } }],
  frieze: [512, 128, (x, R, W, H) => { fill(x, W, H, '#1c3a4a'); x.strokeStyle = '#c8a040'; x.lineWidth = 5; x.strokeRect(4, 8, W - 8, H - 16); for (let i = 0; i < 4; i++) { const X = 64 + i * 128; x.beginPath(); x.arc(X, 64, 40, 0, 7); x.stroke(); dot(x, X, 64, 16, i % 2 ? '#a02818' : '#2a7a5a'); x.beginPath(); x.moveTo(X + 44, 64); x.lineTo(X + 64, 40); x.lineTo(X + 84, 64); x.lineTo(X + 64, 88); x.closePath(); x.stroke(); } }],
  tally: [256, 256, (x, R) => { x.strokeStyle = 'rgba(30,20,20,.85)'; x.lineWidth = 4; for (let i = 0; i < 16; i++) { const X = 20 + (i % 4) * 58, Y = 20 + (i >> 2) * 58; for (let j = 0; j < 4; j++) { x.beginPath(); x.moveTo(X + j * 9, Y); x.lineTo(X + j * 9 + R() * 3, Y + 36); x.stroke(); } x.beginPath(); x.moveTo(X - 5, Y + 30); x.lineTo(X + 34, Y + 6); x.stroke(); } }],
  hazard: [256, 64, (x, R, W, H) => { fill(x, W, H, '#d8a818'); x.fillStyle = '#151515'; for (let i = -64; i < W; i += 64) { x.beginPath(); x.moveTo(i, H); x.lineTo(i + 32, H); x.lineTo(i + 96, 0); x.lineTo(i + 64, 0); x.fill(); } }],
  helipad: [256, 256, (x) => { x.strokeStyle = '#d8d0b0'; x.lineWidth = 12; x.beginPath(); x.arc(128, 128, 110, 0, 7); x.stroke(); x.fillStyle = '#d8d0b0'; x.fillRect(80, 70, 22, 116); x.fillRect(154, 70, 22, 116); x.fillRect(80, 118, 96, 20); }],
  clock: [128, 128, (x) => { dot(x, 64, 64, 60, '#eee'); x.strokeStyle = '#222'; x.lineWidth = 6; x.stroke(); x.lineWidth = 4; x.beginPath(); x.moveTo(64, 64); x.lineTo(64, 24); x.moveTo(64, 64); x.lineTo(92, 76); x.stroke(); }],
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
  exit: [256, 96, (x, R, W, H) => { x.fillStyle = '#0a8a40'; x.fillRect(0, 0, W, H); x.fillStyle = '#fff'; x.font = `bold 56px ${SANS}`; x.textAlign = 'center'; x.fillText('EXIT', W / 2, 68); }],
};

function material(t, o) {
  let m;
  if (o.glow) { m = new THREE.MeshBasicMaterial({ map: t, transparent: !!o.alpha, depthWrite: !o.alpha, blending: o.add ? THREE.AdditiveBlending : THREE.NormalBlending, vertexColors: !!o.vc }); m.color.setScalar(o.glow); }
  else {
    m = new THREE.MeshStandardMaterial({ map: t, roughness: o.rough ?? 0.8, transparent: !!o.alpha, depthWrite: !o.alpha, alphaTest: o.cut ? 0.5 : 0, vertexColors: !!o.vc, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
    const frag = [['#include <roughnessmap_fragment>', `vec3 dw = texture2D(tWear, (vW.xy + vW.z * 0.7) * 1.3).rgb; float roughnessFactor = clamp(roughness + (dw.r - 0.5) * 0.3, 0.1, 1.0); diffuseColor.rgb *= 0.94 + dw.b * 0.12;`]];
    // paint, weave and paper have a little relief of their own, read from the picture
    if (o.bump) frag.push(['#include <normal_fragment_maps>', `{
      vec2 dx = dFdx(vMapUv), dy = dFdy(vMapUv); vec3 lw = vec3(0.3, 0.6, 0.1);
      float h0 = dot(texture2D(map, vMapUv).rgb, lw), hx = dot(texture2D(map, vMapUv + dx).rgb, lw) - h0, hy = dot(texture2D(map, vMapUv + dy).rgb, lw) - h0;
      vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx); float det = dot(sx, r1);
      vec3 g = sign(det) * (hx * r1 + hy * r2) * uBump * length(sx) * 0.5;
      normal = normalize(abs(det) * normal - g); }`]);
    patch(m, 'decal', { frag, fpars: 'uniform sampler2D tWear;\n' + (o.bump ? 'uniform float uBump;\n' : ''), ...(o.bump ? { key: 'bump', u: { uBump: { value: o.bump } } } : {}) });
  }
  m.userData.shared = true; m.userData.noShadow = true; return m;
}
function make(key, w, h, draw, o) {
  if (cache.has(key)) return cache.get(key);
  const c = cv(w, h), x = c.getContext('2d'); draw(x, rng(hash(key)), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const m = material(t, o); m.userData.aspect = w / h;
  cache.set(key, m); return m;
}
const STYLE = { world: { glow: 1.6 }, canal: { glow: 1.5 }, screen: { glow: 1.4 }, term: { glow: 1.5 }, scope: { glow: 1.6 }, waveg: { glow: 1.6 }, waver: { glow: 1.8 }, orbitmap: { glow: 1.8 }, neg: { glow: 1.2 }, stained: { glow: 1.6 }, rose: { glow: 1.6 }, lattice: { glow: 1.1 }, holo: { glow: 1.8, alpha: 1, add: 1 }, dazibao: { alpha: 1 }, helipad: { alpha: 1 }, tally: { alpha: 1 }, stain: { alpha: 1 }, grime: { alpha: 1 }, shade: { alpha: 1 }, edge: { alpha: 1 }, exit: { glow: 1.8 }, rug: { rough: 1 } };

// ---------------------------------------------------------------- pictures drawn ahead of time (assets/interiors)
const PAINTED = { ...STYLE, world: { glow: 1.5 }, canal: { glow: 1.25 }, screen: { glow: 1.5 }, orbitmap: { glow: 1.7 }, stained: { glow: 2.2 }, rose: { glow: 2.2 }, tiles: { glow: 1.4, vc: 1 }, papers: { vc: 1, rough: 0.9, bump: 0.6 }, spines: { rough: 0.7, bump: 2 }, books: { rough: 0.8, bump: 3 }, files: { rough: 0.8, bump: 3 }, bar: { rough: 0.6, bump: 2 }, galley: { rough: 0.6, bump: 2 }, hood: { rough: 0.5, bump: 1.5 },
  clock: { cut: 1, rough: 0.4 }, fu: { cut: 1 }, prints: { vc: 1, rough: 0.5 }, quilted: { vc: 1, rough: 1, bump: 6 }, news: { vc: 1, rough: 0.95, bump: 1 }, weave: { vc: 1, rough: 1, bump: 4 }, rug: { vc: 1, rough: 1, bump: 3 }, gauges: { rough: 0.5 }, pennant: { cut: 1, rough: 0.95 }, white: { rough: 0.35 }, photo: { rough: 0.4 }, mended: { rough: 0.55, bump: 2 }, art: { rough: 0.6, bump: 2 }, land: { rough: 0.6, bump: 1.5 }, grand: { rough: 0.7, bump: 1 }, mural: { rough: 0.9, bump: 1.5 }, frieze: { rough: 0.9, bump: 4 }, sign: { rough: 0.5 }, banner: { rough: 1 }, vbanner: { rough: 1 }, oldbanner: { rough: 1 }, chalk: { rough: 0.95 }, chalkb: { rough: 0.95 }, cafemenu: { rough: 0.95 } };
const COUNT = {};
for (const n in ART) { const k = n.replace(/\d+$/, ''); if (!n.startsWith('v_')) COUNT[k] = (COUNT[k] || 0) + 1; }
// Which file stands for a kind and variant. Kinds shared with other sets keep their old meaning.
const ALIAS = { banner2: 'vbanner', chalk2: 'chalkb' };
function fileOf(k, v) {
  k = ALIAS[k] || k;
  const n = COUNT[k]; if (!n) return null;
  let i = Math.abs(v | 0) % n;
  if (k === 'faction') i = (Math.max(1, v) - 1) % n;
  else if (k === 'art') i = v === 3 ? 3 : Math.abs(v | 0) % 3;
  else if (k === 'land') i = v === 7 ? 1 : v === 5 ? 0 : Math.abs(v | 0) % n;
  else if (['world', 'screen', 'rug'].includes(k)) i = Math.min(Math.abs(v | 0), n - 1);
  return k + i;
}
const pending = new Set(), images = new Map();
// Loads one picture, upright for the usual texture coordinates.
export function artImage(n, max = 2048) {
  if (!images.has(n)) {
    const cap = texOpts.max <= 256 ? 256 : texOpts.max <= 512 ? 768 : max;
    const job = loadBitmap(`interiors/${n}.webp`, cap).then(async b => {
      let t;
      try { const f = await createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); if (f !== b && f.width) { t = new THREE.Texture(f); t.flipY = false; } } catch { /* fall through */ }
      if (!t) { const c = cv(b.width, b.height); c.getContext('2d').drawImage(b, 0, 0); t = new THREE.CanvasTexture(c); }
      t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = texOpts.aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.needsUpdate = true;
      return t;
    });
    images.set(n, job);
    const done = job.catch(e => { images.delete(n); console.warn('picture', n, e?.message); }).finally(() => pending.delete(done));
    pending.add(done);
  }
  return images.get(n);
}
// Resolves once every picture asked for so far has arrived.
export const loadDecals = () => Promise.all([...pending]);
const blankTex = (() => { const t = new THREE.DataTexture(new Uint8Array([90, 90, 90, 255]), 1, 1); t.needsUpdate = true; return t; })();

export const aspect = (k, v = 0) => { if (PAINT[k]) return PAINT[k][0] / PAINT[k][1]; const f = fileOf(k, v); return f ? ART[f][0] / ART[f][1] : 3; };
export function decalMat(k, v = 0) {
  const f = fileOf(k, v);
  if (!f) { const [w, h, d] = PAINT[k]; return make(k + v, w, h, d, STYLE[k] || {}); }
  if (cache.has('@' + f)) return cache.get('@' + f);
  const m = material(blankTex, { vc: 1, ...(PAINTED[ALIAS[k] || k] || {}) }); m.userData.aspect = aspect(k, v);
  artImage(f).then(t => { m.map = t; }, () => {});
  cache.set('@' + f, m); return m;
}
// A small plate with lettering, for doors and walls.
export function plateMat(text, { bg = '#1c2024', fg = '#e8e4d8', glow = 0, wide = 3 } = {}) {
  return make(`plate|${text}|${bg}|${fg}|${glow}|${wide}`, 128 * wide, 128, (x, R, W, H) => {
    if (bg) { x.fillStyle = bg; x.fillRect(0, 0, W, H); }
    let s = 80; x.font = `bold ${s}px ${SANS}`; const w = x.measureText(text).width; if (w > W - 30) { s *= (W - 30) / w; x.font = `bold ${s}px ${SANS}`; }
    x.fillStyle = fg; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(text, W / 2, H / 2 + 4);
  }, glow ? { glow, alpha: !bg } : { alpha: !bg, rough: 0.5 });
}
