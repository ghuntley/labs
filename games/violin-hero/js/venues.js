// Five painted stages. Static layers are baked once in a 1600x900 design
// space; `live` draws whatever moves. The floor line sits near y=640.
import { TAU, rng, canvas, lin, rad, rgba, mix, circle, ell, poly, line, glow, beam, blob, rrect } from './paint.js';

export const VW = 1600, VH = 900, FLOOR = 650;

function sky(g, stops) { g.fillStyle = lin(g, 0, 0, 0, FLOOR, ...stops); g.fillRect(0, 0, VW, VH); }
function stars(g, r, n, h = 500, a = 0.8) { for (let i = 0; i < n; i++) { const s = r() ** 3 * 1.8 + 0.4; circle(g, r() * VW, r() * h, s, `rgba(255,255,255,${a * (0.3 + r() * 0.7)})`); } }
function ridge(g, r, y, amp, col, rough = 8, base = VH) {
  const pts = []; let v = 0;
  const ph = [r() * 9, r() * 9, r() * 9];
  for (let x = -20; x <= VW + 20; x += 16) { v = v * 0.7 + (r() - 0.5) * rough; pts.push(x, y + Math.sin(x * 0.004 + ph[0]) * amp + Math.sin(x * 0.011 + ph[1]) * amp * 0.4 + Math.sin(x * 0.03 + ph[2]) * amp * 0.12 + v); }
  poly(g, [-20, base, ...pts, VW + 20, base], col);
  return pts;
}
function cloud(g, r, x, y, w, col, lit) {
  // Puffs on a scratch layer, then laid down softly in one go.
  const W = Math.ceil(w * 1.5), H = Math.ceil(w * 0.6), c = canvas(W / 2, H / 2), q = c.getContext('2d');
  q.scale(0.5, 0.5);
  const puff = (px, py, rx, ry, style, a) => { q.save(); q.translate(px, py); q.scale(1, ry / rx); const gr = q.createRadialGradient(0, 0, 0, 0, 0, rx); gr.addColorStop(0, style); gr.addColorStop(0.55, style); gr.addColorStop(1, 'rgba(0,0,0,0)'); q.globalAlpha = a; q.fillStyle = gr; q.fillRect(-rx, -rx, rx * 2, rx * 2); q.restore(); };
  const solid = col.replace(/,[\d.]+\)$/, ',1)'), al = parseFloat(col.match(/([\d.]+)\)$/)[1]);
  for (let i = 0; i < 16; i++) { const u = r() - 0.5, s = (1 - Math.abs(u) * 1.5) * w * 0.2 + 14; puff(W / 2 + u * w, H * 0.55 - r() * s * 0.6, s * 1.5, s * 0.75, solid, 0.5); }
  if (lit) { const ls = lit.replace(/,[\d.]+\)$/, ',1)'), la = parseFloat(lit.match(/([\d.]+)\)$/)[1]); q.globalCompositeOperation = 'source-atop'; for (let i = 0; i < 8; i++) { const u = r() - 0.5, s = w * 0.14; puff(W / 2 + u * w * 0.8, H * 0.55 + s * 0.45, s * 1.8, s * 0.5, ls, Math.min(1, la * 1.6)); } }
  g.save(); g.globalAlpha = Math.min(1, al * 1.5); g.drawImage(c, x - W / 2, y - H * 0.55, W, H); g.restore();
}
function glowDot(g, x, y, rr, col, a) { g.fillStyle = rad(g, x, y, 0, rr, rgba(col, a), rgba(col, 0)); g.fillRect(x - rr, y - rr, rr * 2, rr * 2); }
function floor(g, top, bot, plank, shine) {
  g.fillStyle = lin(g, 0, FLOOR, 0, VH, top, bot); g.fillRect(0, FLOOR, VW, VH - FLOOR);
  g.strokeStyle = plank; g.lineWidth = 2;
  for (let i = -24; i <= 24; i++) { g.beginPath(); g.moveTo(800 + i * 46, FLOOR); g.lineTo(800 + i * 190, VH); g.stroke(); }
  for (let j = 1; j < 8; j++) { const y = FLOOR + (VH - FLOOR) * (j / 8) ** 1.7; g.globalAlpha = 0.5; g.beginPath(); g.moveTo(0, y); g.lineTo(VW, y); g.stroke(); g.globalAlpha = 1; }
  g.fillStyle = lin(g, 0, FLOOR, 0, FLOOR + 160, rgba(shine, 0.35), rgba(shine, 0)); g.fillRect(0, FLOOR, VW, 160);
  g.fillStyle = rgba(shine, 0.8); g.fillRect(0, FLOOR - 2, VW, 3);
}
function truss(g, x0, y0, x1, y1, w, col = '#15121c', hi = 'rgba(255,255,255,.18)') {
  const a = Math.atan2(y1 - y0, x1 - x0), L = Math.hypot(x1 - x0, y1 - y0);
  g.save(); g.translate(x0, y0); g.rotate(a);
  g.strokeStyle = col; g.lineWidth = 5; g.beginPath(); g.moveTo(0, -w / 2); g.lineTo(L, -w / 2); g.moveTo(0, w / 2); g.lineTo(L, w / 2); g.stroke();
  g.lineWidth = 2.5; g.beginPath(); for (let x = 0, k = 0; x < L; x += w, k++) { g.lineTo(x, k % 2 ? w / 2 : -w / 2); } g.stroke();
  line(g, 0, -w / 2 - 2, L, -w / 2 - 2, hi, 1.5);
  g.restore();
}
function arch(g, x, y, w, h, point = 0) { // gothic if point>0 ; y = base
  g.beginPath(); g.moveTo(x - w / 2, y); g.lineTo(x - w / 2, y - h + w / 2);
  if (point) { g.quadraticCurveTo(x - w / 2, y - h - w * 0.1 * point, x, y - h - w * 0.45 * point); g.quadraticCurveTo(x + w / 2, y - h - w * 0.1 * point, x + w / 2, y - h + w / 2); }
  else g.arc(x, y - h + w / 2, w / 2, Math.PI, 0);
  g.lineTo(x + w / 2, y); g.closePath();
}
function curtain(g, x, w, h, col, flip, tie = 0.62) {
  g.save(); g.translate(x, 0); if (flip) g.scale(-1, 1);
  const path = () => { g.beginPath(); g.moveTo(-50, -10); g.lineTo(w, -10); g.bezierCurveTo(w * 0.95, h * 0.3, w * 0.5, h * tie * 0.9, w * 0.38, h * tie); g.bezierCurveTo(w * 0.5, h * 0.75, w * 0.62, h * 0.9, w * 0.6, h); g.lineTo(-50, h); g.closePath(); };
  path(); g.fillStyle = col; g.fill(); g.save(); g.clip();
  for (let i = 0; i < 9; i++) {
    const u = i / 8;
    g.strokeStyle = i % 2 ? 'rgba(0,0,0,.35)' : 'rgba(255,200,180,.10)'; g.lineWidth = w / 12;
    g.beginPath(); g.moveTo(u * w, -10); g.bezierCurveTo(u * w, h * 0.3, u * w * 0.45, h * tie * 0.9, u * w * 0.38, h * tie); g.bezierCurveTo(u * w * 0.5, h * 0.75, u * w * 0.6, h * 0.9, u * w * 0.6, h); g.stroke();
  }
  g.fillStyle = lin(g, 0, 0, 0, h, 'rgba(0,0,0,.5)', 'rgba(0,0,0,0)', 'rgba(0,0,0,.6)'); g.fillRect(-50, 0, w + 60, h);
  g.restore();
  g.strokeStyle = '#e0b050'; g.lineWidth = 9; g.beginPath(); g.moveTo(0, h * tie - 6); g.quadraticCurveTo(w * 0.2, h * tie + 16, w * 0.4, h * tie); g.stroke();
  line(g, w * 0.36, h * tie + 4, w * 0.36, h * tie + 50, '#e0b050', 5); circle(g, w * 0.36, h * tie + 54, 9, '#f0c860');
  g.restore();
}
function festoon(n, x0, y0, x1, y1, sag) { const o = []; for (let i = 0; i <= n; i++) { const u = i / n; o.push([lerp(x0, x1, u), lerp(y0, y1, u) + Math.sin(u * Math.PI) * sag]); } return o; }
const lerp = (a, b, t) => a + (b - a) * t;
function wire(g, pts, col = 'rgba(20,10,20,.8)') { g.strokeStyle = col; g.lineWidth = 2; g.beginPath(); pts.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }

// ------------------------------------------------------------------ venues
const harbour = {
  name: 'Sunrise Quay', rim: '#ffc27a', rim2: '#ff7aa8', key: '#ffb35c', alt: '#ff5e8a', fog: '#ff9a6a', dark: '#2a1530', crowd: '#1c0f24', band: ['keys', 'bass'], accent: '#ffcf6a',
  bake(g, r) {
    sky(g, [[0, '#2b2a6b'], [0.3, '#8a4a9a'], [0.55, '#f0708a'], [0.75, '#ffb36b'], [1, '#ffe2a0']]);
    stars(g, r, 60, 180, 0.5);
    glowDot(g, 800, 470, 620, '#ffd890', 0.75);
    for (let i = 0; i < 9; i++) cloud(g, r, r() * VW, 90 + r() * 280, 200 + r() * 300, 'rgba(150,70,140,.35)', 'rgba(255,190,140,.45)');
    circle(g, 800, 480, 92, '#fff3cf');
    ridge
(g, r, 440, 40, '#b0608a', 6, 500);
    ridge(g, r, 470, 22, '#7d4478', 5, 500);
    // headland + lighthouse
    poly(g, [1120, 500, 1200, 440, 1280, 420, 1420, 410, 1600, 380, 1600, 500], '#5a3263');
    poly(g, [1296, 425, 1304, 300, 1324, 300, 1332, 425], '#f3d9d0'); poly(g, [1300, 370, 1328, 370, 1330, 395, 1298, 395], '#c0405a'); poly(g, [1302, 325, 1326, 325, 1327, 345, 1301, 345], '#c0405a');
    g.fillStyle = '#3a2040'; g.fillRect(1298, 296, 32, 8); poly(g, [1300, 280, 1314, 262, 1328, 280], '#3a2040'); g.fillStyle = '#fff0b0'; g.fillRect(1305, 280, 18, 16);
    // town on the left hill
    poly(g, [0, 500, 0, 360, 150, 380, 300, 430, 460, 500], '#5a3263');
    for (let i = 0; i < 46; i++) { const x = r() * 400, y = 400 + x * 0.22 + r() * 60 - 10; if (y > 492) continue; const w = 16 + r() * 18, h = 14 + r() * 22; g.fillStyle = mix('#e8a0a0', '#7a4a80', r()); g.fillRect(x, y - h + 20, w, h + 10); poly(g, [x - 2, y - h + 20, x + w / 2, y - h + 8, x + w + 2, y - h + 20], '#8a3050'); if (r() < 0.7) { g.fillStyle = '#ffe08a'; g.fillRect(x + 5, y - h + 26, 4, 5); } }
    // sea
    g.fillStyle = lin(g, 0, 498, 0, FLOOR, '#ffb98a', '#c0608a', '#4a2c66'); g.fillRect(0, 498, VW, FLOOR - 498);
    for (let i = 0; i < 420; i++) { const y = 500 + r() ** 1.5 * 150, d = (y - 500) / 150, sp = 60 + d * 380; const x = r() < 0.65 ? 800 + (r() - 0.5) * 2 * sp * r() * 1.4 : r() * VW; g.fillStyle = `rgba(255,${220 + r() * 30 | 0},170,${0.15 + r() * 0.5})`; g.fillRect(x, y, 8 + r() * 40 * (0.4 + d), 1.5 + d * 2); }
    // quay railing & posts
    floor(g, '#6a3e48', '#1e1020', 'rgba(20,5,15,.35)', '#ffb070');
    g.fillStyle = '#2c1830';
    g.fillRect(0, FLOOR - 62, VW, 7); g.fillRect(0, FLOOR - 30, VW, 4);
    for (let x = 10; x < VW; x += 40) g.fillRect(x, FLOOR - 60, 5, 60);
    for (const x of [70, 560, 1040, 1530]) { g.fillStyle = lin(g, x - 9, 0, x + 9, 0, '#1e1024', '#5a3448', '#1e1024'); g.fillRect(x - 8, 120, 16, FLOOR - 110); circle(g, x, 118, 12, '#2c1830'); }
  },
  init(r) { return { lines: [festoon(16, 70, 135, 560, 135, 70), festoon(16, 560, 135, 1040, 135, 70), festoon(16, 1040, 135, 1530, 135, 70), festoon(22, -20, 40, 800, 60, 60), festoon(22, 800, 60, 1620, 40, 60)], boats: [0, 1, 2, 3].map(i => ({ x: r() * VW, y: 520 + i * 22, s: 0.5 + i * 0.22, v: 4 + r() * 6 })), gulls: [0, 1, 2, 3, 4].map(() => [r() * VW, 150 + r() * 200, r() * 9]) }; },
  live(g, S, D) {
    const { t, pulse, energy } = S;
    g.globalCompositeOperation = 'lighter';
    glow(g, '#ffcf80', 800, 470, 420 + pulse * 40 * energy, 0.35 + energy * 0.25);
    for (let i = 0; i < 9; i++) beam(g, '#ffb870', 800, 480, Math.PI + (i - 4) * 0.33 + Math.sin(t * 0.2 + i) * 0.05, 900, 190, 0.10 + 0.10 * energy * (0.5 + 0.5 * Math.sin(t + i * 2)));
    for (let i = 0; i < 26; i++) { const y = 505 + ((i * 37) % 130), x = 800 + Math.sin(i * 12.9) * (60 + (y - 500) * 2.4); const a = Math.sin(t * 3 + i * 1.7); if (a > 0) { g.fillStyle = `rgba(255,240,200,${a * 0.7})`; g.fillRect(x, y, 14 + (y - 500) * 0.3, 2); } }
    const sw = Math.sin(t * 0.8); glow(g, '#fff0b0', 1314, 288, 50, 0.6 + 0.4 * sw); beam(g, '#fff0b0', 1314, 288, Math.PI / 2 + sw * 1.3, 420, 90, 0.25);
    g.globalCompositeOperation = 'source-over';
    for (const b of D.boats) {
      const x = ((b.x + t * b.v) % (VW + 300)) - 150, y = b.y + Math.sin(t * 1.5 + b.x) * 2;
      g.save(); g.translate(x, y); g.scale(b.s, b.s); g.rotate(Math.sin(t + b.x) * 0.04);
      poly(g, [-50, -8, 50, -8, 36, 8, -38, 8], '#3a1f45'); line(g, 0, -8, 0, -120, '#3a1f45', 4);
      poly(g, [4, -116, 4, -16, 52, -16], '#ffe6d0'); poly(g, [-4, -100, -4, -16, -40, -16], '#e8a0b0'); g.restore();
    }
    g.strokeStyle = 'rgba(60,30,70,.7)'; g.lineWidth = 2.5;
    for (const [x, y, p] of D.gulls) { const gx = (x + t * 22) % (VW + 100) - 50, gy = y + Math.sin(t + p) * 12, f = Math.sin(t * 7 + p) * 7; g.beginPath(); g.moveTo(gx - 14, gy - f); g.quadraticCurveTo(gx - 6, gy - 8, gx, gy); g.quadraticCurveTo(gx + 6, gy - 8, gx + 14, gy - f); g.stroke(); }
    D.lines.forEach((pts, li) => {
      wire(g, pts);
      pts.forEach(([x, y], i) => {
        if (li >= 3) { if (i < pts.length - 1) { const [x2, y2] = pts[i + 1], fl = Math.sin(t * 5 + i) * 4; poly(g, [x, y, x2, y2, (x + x2) / 2 + fl, (y + y2) / 2 + 34], ['#ff5e7a', '#ffd166', '#3ecfb2', '#5aa9ff', '#fff1e0'][(i + li) % 5]); } return; }
        const on = 0.55 + 0.45 * Math.sin(S.beat * Math.PI - i * 0.6 + li);
        const col = ['#ffd27a', '#ff9a7a', '#fff0b0'][i % 3];
        g.globalCompositeOperation = 'lighter'; glow(g, col, x, y + 8, 26 + on * 16 * (0.5 + energy), 0.5 + on * 0.5); g.globalCompositeOperation = 'source-over';
        circle(g, x, y + 8, 5, col);
      });
    });
  },
};

const ballroom = {
  name: 'The Gilded Ballroom', rim: '#ffcf70', rim2: '#ff4060', key: '#ffb347', alt: '#e0204a', fog: '#c03050', dark: '#1e0810', crowd: '#12040a', band: ['keys', 'accordion'], accent: '#f2c14e',
  bake(g, r) {
    g.fillStyle = lin(g, 0, 0, 0, FLOOR, '#1a0610', '#4a0f22', '#2a0a16'); g.fillRect(0, 0, VW, VH);
    // damask
    g.fillStyle = 'rgba(255,180,120,.035)'; for (let y = 0; y < FLOOR; y += 48) for (let x = (y / 48 % 2) * 24; x < VW; x += 48) { poly(g, [x, y - 16, x + 9, y, x, y + 16, x - 9, y], g.fillStyle); }
    for (let i = 0; i < 5; i++) {
      const x = 160 + i * 320, w = 190, h = i === 2 ? 470 : 400, big = i === 2;
      const ww = big ? 300 : w;
      arch(g, x, FLOOR - 40, ww + 36, h + 18); g.fillStyle = lin(g, x - ww / 2, 0, x + ww / 2, 0, '#7a5420', '#f0cc78', '#8a6024'); g.fill();
      arch(g, x, FLOOR - 40, ww, h); g.save(); g.clip();
      g.fillStyle = lin(g, 0, 150, 0, FLOOR, '#0c1440', '#2a3a80', '#8a4a80'); g.fillRect(x - ww, 0, ww * 2, FLOOR);
      for (let k = 0; k < 40; k++) circle(g, x - ww / 2 + r() * ww, 150 + r() * 300, r() * 1.5 + 0.3, 'rgba(255,255,255,.7)');
      if (big) { glowDot(g, x + 40, 290, 200, '#a0c0ff', 0.5); circle(g, x + 40, 290, 62, '#f4f0ff'); circle(g, x + 22, 276, 12, 'rgba(160,160,210,.35)'); circle(g, x + 60, 310, 16, 'rgba(160,160,210,.3)'); circle(g, x + 50, 262, 7, 'rgba(160,160,210,.3)'); }
      for (let k = 0; k < 14; k++) { const bx = x - ww / 2 + k * ww / 12, bh = 40 + r() * 110; g.fillStyle = '#150c2c'; g.fillRect(bx, FLOOR - 40 - bh, ww / 11, bh); for (let q = 0; q < 6; q++) if (r() < 0.6) { g.fillStyle = '#ffc860'; g.fillRect(bx + 4 + r() * 10, FLOOR - 50 - r() * bh, 3, 4); } }
      g.strokeStyle = '#1a0c10'; g.lineWidth = 6;
      for (let k = 1; k < (big ? 5 : 3); k++) { const mx = x - ww / 2 + k * ww / (big ? 5 : 3); line(g, mx, 100, mx, FLOOR, '#1a0c10', 6); }
      for (let y = FLOOR - 130; y > 150; y -= 95) line(g, x - ww, y, x + ww, y, '#1a0c10', 5);
      g.restore();
    }
    // columns
    for (let i = 0; i <= 5; i++) {
      const x = i * 320; if (i === 2 || i === 3) continue;
      g.fillStyle = lin(g, x - 30, 0, x + 30, 0, '#2a1018', '#8a4a48', '#3a1820'); g.fillRect(x - 28, 80, 56, FLOOR - 80);
      g.fillStyle = '#c89a48'; g.fillRect(x - 38, 90, 76, 22); g.fillRect(x - 36, FLOOR - 30, 72, 30);
      for (let k = -2; k <= 2; k++) line(g, x + k * 10, 116, x + k * 10, FLOOR - 34, 'rgba(0,0,0,.25)', 2);
    }
    // balcony
    g.fillStyle = '#16060c'; g.fillRect(0, 0, VW, 70); g.fillStyle = lin(g, 0, 60, 0, 84, '#f0cc78', '#7a5420'); g.fillRect(0, 62, VW, 16);
    // chequered marble floor
    g.fillStyle = '#12060c'; g.fillRect(0, FLOOR, VW, VH - FLOOR);
    const rows = 9; for (let j = 0; j < rows; j++) {
      const y0 = FLOOR + 250 * (j / rows) ** 1.6, y1 = FLOOR + 250 * ((j + 1) / rows) ** 1.6, s0 = 0.35 + (y0 - FLOOR) / 250 * 1.5, s1 = 0.35 + (y1 - FLOOR) / 250 * 1.5;
      for (let i = -22; i < 22; i++) if ((i + j) & 1) poly(g, [800 + i * 110 * s0, y0, 800 + (i + 1) * 110 * s0, y0, 800 + (i + 1) * 110 * s1, y1, 800 + i * 110 * s1, y1], '#5a2434');
    }
    g.fillStyle = lin(g, 0, FLOOR, 0, VH, 'rgba(255,120,120,.25)', 'rgba(10,0,5,.75)'); g.fillRect(0, FLOOR, VW, 250);
    g.fillStyle = '#e0b050'; g.fillRect(0, FLOOR - 3, VW, 4);
    curtain(g, 0, 250, 760, '#8a0f2a', false); curtain(g, VW, 250, 760, '#8a0f2a', true);
    for (let x = 0; x < VW; x += 200) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 40); g.quadraticCurveTo(x + 100, 130, x + 200, 40); g.lineTo(x + 200, 0); g.fillStyle = lin(g, 0, 0, 0, 90, '#4a0818', '#a01834'); g.fill(); g.strokeStyle = '#e0b050'; g.lineWidth = 5; g.beginPath(); g.moveTo(x, 40); g.quadraticCurveTo(x + 100, 130, x + 200, 40); g.stroke(); circle(g, x, 48, 10, '#f0c860'); }
  },
  init() { return {}; },
  live(g, S) {
    const { t, pulse, energy, beat } = S;
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 5; i++) { const x = 160 + i * 320; beam(g, '#8aa0ff', x, 300, (x - 800) * -0.0006 + Math.sin(t * 0.3 + i) * 0.05, 620, 380, 0.13); }
    for (let i = 0; i < 4; i++) { const sd = i % 2 ? 1 : -1, x = 800 + sd * (700 - (i >> 1) * 250); beam(g, i >> 1 ? '#ff3050' : '#ffb347', x, 60, Math.sin(t * 0.7 + i * 1.9) * 0.5 + sd * 0.35, 900, 260, 0.12 + energy * 0.3 * (0.6 + 0.4 * pulse)); }
    g.globalCompositeOperation = 'source-over';
    // chandeliers
    [[400, 190, 1], [1200, 190, 1], [800, 120, 0.8]].forEach(([x, y, s], ci) => {
      g.save(); g.translate(x, 0); g.rotate(Math.sin(t * 0.9 + ci) * 0.02 + Math.sin(beat * Math.PI) * 0.006 * energy); g.translate(0, y); g.scale(s, s);
      line(g, 0, -y, 0, -40, '#c89a48', 4);
      for (let tier = 0; tier < 3; tier++) {
        const w = 110 - tier * 34, ty = 30 - tier * 34;
        g.strokeStyle = '#d8a848'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, ty, w, w * 0.2, 0, 0, TAU); g.stroke();
        const n = 9 - tier * 2;
        for (let i = 0; i < n; i++) {
          const a = i / n * TAU + tier, cx = Math.cos(a) * w, cy = ty + Math.sin(a) * w * 0.2;
          line(g, cx, cy, cx, cy + 22, 'rgba(220,230,255,.5)', 1.5); poly(g, [cx, cy + 18, cx + 4, cy + 26, cx, cy + 34, cx - 4, cy + 26], 'rgba(230,240,255,.75)');
          g.fillStyle = '#fff4dc'; g.fillRect(cx - 3, cy - 18, 6, 18);
          const fl = 0.75 + 0.25 * Math.sin(t * 13 + i * 3 + ci);
          g.globalCompositeOperation = 'lighter'; glow(g, '#ffb850', cx, cy - 24, 30 * fl + pulse * 14 * energy, 0.8); g.globalCompositeOperation = 'source-over';
          ell(g, cx, cy - 24, 3.5, 6 * fl + 1, '#fff2c0');
        }
      }
      g.globalCompositeOperation = 'lighter'; glow(g, '#ff9a40', 0, 0, 300, 0.22 + energy * 0.15); g.restore();
    });
  },
};

const storm = {
  name: 'Saltgale Head', rim: '#7affd8', rim2: '#ff9a40', key: '#3ee6b0', alt: '#ff8a2a', fog: '#3a8a90', dark: '#08161c', crowd: '#050d12', band: ['guitar', 'accordion'], accent: '#5ef0c0',
  bake(g, r) {
    sky(g, [[0, '#060d18'], [0.4, '#12303e'], [0.7, '#2a6068'], [1, '#e08850']]);
    glowDot(g, 420, 520, 500, '#ff9050', 0.55);
    for (let i = 0; i < 26; i++) cloud(g, r, r() * VW, 40 + r() * 330, 300 + r() * 400, `rgba(${10 + r() * 20 | 0},${25 + r() * 25 | 0},${38 + r() * 25 | 0},.55)`, r() < 0.5 ? 'rgba(120,220,210,.10)' : 'rgba(255,150,90,.16)');
    g.fillStyle = lin(g, 0, 500, 0, FLOOR, '#3a6a70', '#0e2a34', '#081820'); g.fillRect(0, 500, VW, 160);
    for (let i = 0; i < 300; i++) { const y = 502 + r() ** 1.4 * 150, x = r() * VW; g.fillStyle = Math.abs(x - 420) < 200 && r() < 0.7 ? 'rgba(255,170,110,.4)' : 'rgba(160,230,230,.18)'; g.fillRect(x, y, 10 + r() * 50, 2); }
    // sea stacks and cliffs
    const rock = (pts, c1, c2) => { poly(g, pts, lin(g, pts[0], 0, pts[pts.length - 4], 0, c1, c2)); };
    rock([560, 560, 590, 400, 620, 380, 650, 420, 670, 560], '#3a4a50', '#0e1a22');
    rock([700, 540, 715, 460, 740, 450, 760, 540], '#4a5058', '#14222a');
    rock([980, 660, 1040, 470, 1100, 430, 1180, 330, 1300, 300, 1400, 250, 1640, 220, 1640, 660], '#34505a', '#0a141a');
    poly(g, [1100, 430, 1180, 330, 1300, 300, 1400, 250, 1640, 220, 1640, 250, 1400, 275, 1300, 322, 1190, 350], '#2f6a48');
    // castle ruin
    g.fillStyle = '#0c161c'; g.fillRect(1380, 150, 70, 120); g.fillRect(1450, 190, 90, 70); g.fillRect(1530, 130, 50, 120);
    for (let i = 0; i < 4; i++) g.fillRect(1380 + i * 20, 138, 11, 14); for (let i = 0; i < 3; i++) g.fillRect(1530 + i * 19, 118, 11, 14);
    g.fillStyle = '#ffb050'; arch(g, 1415, 215, 14, 30); g.fill(); arch(g, 1555, 190, 12, 26); g.fill(); arch(g, 1495, 240, 12, 24); g.fill();
    rock([-40, 660, -40, 380, 80, 400, 180, 470, 260, 560, 330, 660], '#0a141a', '#2c4048');
    // stage deck
    floor(g, '#3a3a3a', '#0c1014', 'rgba(0,0,0,.45)', '#60c0b0');
    // standing stones framing
    for (const [x, h, w] of [[90, 420, 110], [250, 250, 80], [1500, 400, 120], [1340, 230, 76]]) {
      blob(g, [x - w / 2, FLOOR + 10, x - w / 2 + 6, FLOOR - h * 0.7, x - w * 0.2, FLOOR - h, x + w * 0.25, FLOOR - h + 12, x + w / 2, FLOOR - h * 0.6, x + w / 2 + 6, FLOOR + 10], true, 0.5);
      g.fillStyle = lin(g, x - w / 2, 0, x + w / 2, 0, '#10181e', '#3c4c54', '#18242a'); g.fill();
      g.fillStyle = 'rgba(70,140,90,.5)'; ell(g, x, FLOOR - h + 14, w * 0.25, 9, g.fillStyle);
    }
    truss(g, -20, 40, VW + 20, 40, 30);
    for (const x of [30, 1570]) truss(g, x, 40, x, FLOOR, 26);
  },
  init(r) { return { rain: Array.from({ length: 140 }, () => [r() * VW, r() * VH, 0.6 + r() * 0.8]), stones: [[90, 420], [250, 250], [1500, 400], [1340, 230]], bolt: null, nextBolt: 2 }; },
  live(g, S, D) {
    const { t, pulse, energy, beat } = S;
    // lightning on big moments, rate limited by the stage
    if (S.bolt > 0.02) {
      if (!D.bolt || S.boltId !== D.boltId) { D.boltId = S.boltId; const r = rng(S.boltId * 77 + 5); let x = 300 + r() * 1000, y = 0; D.bolt = [[x, y]]; while (y < 500) { x += (r() - 0.5) * 90; y += 30 + r() * 40; D.bolt.push([x, y]); } }
      g.globalCompositeOperation = 'lighter';
      g.fillStyle = `rgba(140,200,255,${S.bolt * 0.22})`; g.fillRect(0, 0, VW, FLOOR);
      for (const [w, a] of [[16, 0.2], [6, 0.5], [2.5, 1]]) { g.strokeStyle = `rgba(210,240,255,${a * S.bolt})`; g.lineWidth = w; g.beginPath(); D.bolt.forEach(([x, y], i) => i ? g.lineTo(x, y) : g.moveTo(x, y)); g.stroke(); }
      g.globalCompositeOperation = 'source-over';
    }
    // rolling waves, kept off the headlands
    g.save(); g.beginPath(); g.moveTo(250, 660); g.lineTo(215, 520); g.lineTo(1030, 520); g.lineTo(985, 660); g.closePath(); g.clip();
    for (let k = 0; k < 4; k++) {
      const y = 548 + k * 26; g.beginPath(); g.moveTo(200, FLOOR);
      for (let x = 200; x <= 1080; x += 40) g.lineTo(x, y + Math.sin(x * 0.012 + t * (1 + k * 0.3) + k * 2) * (5 + k * 3) * (0.6 + energy * 0.6));
      g.lineTo(1080, FLOOR); g.closePath(); g.fillStyle = `rgba(${14 - k * 2},${44 - k * 5},${56 - k * 5},.75)`; g.fill();
      g.strokeStyle = 'rgba(190,255,240,.22)'; g.lineWidth = 2; g.stroke();
    }
    g.restore();
    // runes on the stones pulse with the beat
    g.globalCompositeOperation = 'lighter';
    D.stones.forEach(([x, h], i) => {
      const on = 0.25 + 0.75 * (((Math.floor(beat) + i) % 4 === 0) ? 0.4 + pulse * 0.6 : 0.15) * (0.4 + energy);
      g.strokeStyle = rgba('#5ef0c0', on); g.lineWidth = 4; g.beginPath();
      const y = FLOOR - h * 0.55; g.moveTo(x, y - 50); g.lineTo(x, y + 50); g.moveTo(x, y - 30); g.lineTo(x + 18, y - 12); g.lineTo(x, y + 6); g.lineTo(x - 18, y + 24); g.moveTo(x - 16, y - 44); g.lineTo(x, y - 30); g.stroke();
      glow(g, '#3ee6b0', x, y, 90, on * 0.5);
    });
    for (let i = 0; i < 8; i++) { const x = 150 + i * 186, c = i % 2 ? '#ff8a2a' : '#3ee6b0'; const sw = Math.sin(t * 1.1 + i * 0.8) * 0.45 * (0.4 + energy); beam(g, c, x, 60, sw + (i < 4 ? -0.2 : 0.2), 760, 200, (0.08 + energy * 0.26) * ((i + Math.floor(beat)) % 2 ? 1 : 0.45 + 0.3 * (1 - energy))); }
    g.globalCompositeOperation = 'source-over';
    for (let i = 0; i < 8; i++) { const x = 150 + i * 186; g.fillStyle = '#0a0d12'; rrect(g, x - 16, 50, 32, 26, 6); g.fill(); circle(g, x, 76, 9, i % 2 ? '#ffc080' : '#b0ffe8'); }
    // braziers
    for (const x of [400, 1200]) {
      poly(g, [x - 34, FLOOR - 70, x + 34, FLOOR - 70, x + 18, FLOOR - 44, x - 18, FLOOR - 44], '#120c0c'); line(g, x, FLOOR - 44, x, FLOOR, '#120c0c', 8); line(g, x - 20, FLOOR, x + 20, FLOOR, '#120c0c', 6);
      flame(g, x, FLOOR - 68, 30, 60 + energy * 50 + pulse * 14, t + x);
    }
    g.strokeStyle = 'rgba(180,220,235,.22)'; g.lineWidth = 1.5; g.beginPath();
    for (const [x, y, s] of D.rain) { const yy = (y + t * 900 * s) % VH, xx = (x + yy * 0.25 + VW) % VW; g.moveTo(xx, yy); g.lineTo(xx + 6 * s, yy + 24 * s); }
    g.stroke();
  },
};

export function flame(g, x, y, w, h, t, c1 = '#ff6a1a', c2 = '#ffd36a') {
  g.save(); g.globalCompositeOperation = 'lighter';
  glow(g, c1, x, y - h * 0.4, h * 1.9, 0.55);
  for (let i = 0; i < 5; i++) {
    const o = (i - 2) / 2, hh = h * (1 - Math.abs(o) * 0.45) * (0.8 + 0.25 * Math.sin(t * 11 + i * 2.1) + 0.1 * Math.sin(t * 23 + i)), sway = Math.sin(t * 7 + i) * w * 0.3;
    const bx = x + o * w * 0.6;
    g.beginPath(); g.moveTo(bx - w * 0.45, y); g.quadraticCurveTo(bx - w * 0.5, y - hh * 0.5, bx + sway, y - hh); g.quadraticCurveTo(bx + w * 0.5, y - hh * 0.5, bx + w * 0.45, y); g.fillStyle = rgba(i % 2 ? c2 : c1, 0.55); g.fill();
  }
  g.restore();
}

const neon = {
  name: 'Skyline 2099', rim: '#40f0ff', rim2: '#ff40c0', key: '#ff3ec8', alt: '#30e0ff', fog: '#a040ff', dark: '#0c0620', crowd: '#07031a', band: ['keys', 'guitar'], accent: '#ff4fd0',
  bake(g, r) {
    sky(g, [[0, '#070320'], [0.45, '#2a0c5a'], [0.8, '#a0207a'], [1, '#ff6a8a']]);
    stars(g, r, 160, 380);
    // striped sun
    glowDot(g, 800, 400, 520, '#ff3c9a', 0.5);
    const c = canvas(440, 440), q = c.getContext('2d');
    q.fillStyle = lin(q, 0, 0, 0, 440, '#fff07a', '#ff8a5a', '#ff2a9a'); q.beginPath(); q.arc(220, 220, 210, 0, TAU); q.fill();
    q.globalCompositeOperation = 'destination-out'; for (let i = 0; i < 9; i++) q.fillRect(0, 200 + i * 26, 440, 3 + i * 2.4);
    g.drawImage(c, 580, 170);
    for (let layer = 0; layer < 3; layer++) {
      const base = ['#3a1470', '#220c4c', '#120830'][layer];
      for (let x = -20; x < VW;) {
        const w = 50 + r() * 90 + layer * 20, mid = Math.abs(x - 800) / 800, h = (120 + r() * 260 + mid * 260) * (1 - layer * 0.22);
        const y = FLOOR - h;
        g.fillStyle = base; g.fillRect(x, y, w - 4, h);
        if (r() < 0.3) { g.fillRect(x + w / 2 - 2, y - 50, 3, 50); circle(g, x + w / 2, y - 50, 3, '#ff4060'); }
        if (r() < 0.25) poly(g, [x, y, x + w - 4, y, x + w - 4, y - 40], base);
        const wc = ['#ff5ad0', '#50e0ff', '#ffd36a', '#9a7aff'][r() * 4 | 0];
        for (let wy = y + 10; wy < FLOOR - 6; wy += 14) for (let wx = x + 7; wx < x + w - 12; wx += 11) if (r() < 0.28 - layer * 0.05) { g.fillStyle = rgba(wc, 0.25 + r() * 0.5 - (2 - layer) * 0.08); g.fillRect(wx, wy, 6, 7); }
        if (layer > 0 && r() < 0.4) { g.fillStyle = wc; g.fillRect(x, y, w - 4, 3); g.globalAlpha = 0.6; g.fillRect(x + (r() < 0.5 ? 0 : w - 7), y, 3, h); g.globalAlpha = 1; }
        x += w;
      }
      g.fillStyle = lin(g, 0, FLOOR - 260, 0, FLOOR, 'rgba(255,60,160,0)', 'rgba(255,60,160,.22)'); g.fillRect(0, FLOOR - 260, VW, 260);
    }
    g.fillStyle = lin(g, 0, FLOOR, 0, VH, '#1c0c40', '#05020f'); g.fillRect(0, FLOOR, VW, VH - FLOOR);
    g.fillStyle = '#ff4fd0'; g.fillRect(0, FLOOR - 2, VW, 4);
  },
  init(r) { return { cars: Array.from({ length: 16 }, (_, i) => [r() * VW, 180 + r() * 300, (r() < 0.5 ? -1 : 1) * (60 + r() * 160), i % 2]), eq: new Float32Array(32) }; },
  live(g, S, D) {
    const { t, pulse, energy, beat } = S;
    g.globalCompositeOperation = 'lighter';
    // perspective grid floor
    g.strokeStyle = rgba('#ff3ec8', 0.35 + energy * 0.3); g.lineWidth = 2; g.beginPath();
    for (let i = -16; i <= 16; i++) { g.moveTo(800 + i * 50, FLOOR); g.lineTo(800 + i * 260, VH); }
    for (let j = 0; j < 9; j++) { const u = ((j + (beat % 1) * (energy > 0.5 ? 1 : 0)) / 9), y = FLOOR + 250 * u * u; g.moveTo(0, y); g.lineTo(VW, y); }
    g.stroke();
    // equaliser skyline
    for (let i = 0; i < 32; i++) {
      const target = (0.15 + 0.85 * energy) * (0.35 + 0.65 * Math.abs(Math.sin(i * 1.7 + Math.floor(beat * 2) * 2.3))) * (0.55 + 0.45 * pulse);
      D.eq[i] += (target - D.eq[i]) * 0.35;
      const x = i * 50 + 6, n = Math.floor(D.eq[i] * 16);
      for (let k = 0; k < n; k++) { g.fillStyle = k > 11 ? 'rgba(255,220,90,.55)' : k > 6 ? 'rgba(255,60,200,.45)' : 'rgba(50,220,255,.38)'; g.fillRect(x, FLOOR - 14 - k * 13, 38, 9); }
    }
    for (const [x, y, v, c] of D.cars) { const xx = (((x + t * v) % 1800) + 1800) % 1800 - 100; g.fillStyle = lin(g, xx, 0, xx - Math.sign(v) * 90, 0, c ? 'rgba(80,230,255,.9)' : 'rgba(255,90,200,.9)', 'rgba(0,0,0,0)'); g.fillRect(Math.min(xx, xx - Math.sign(v) * 90), y, 90, 3); }
    // lasers
    const n = energy > 0.7 ? 10 : 4;
    for (let i = 0; i < n; i++) {
      const sd = i % 2 ? 1 : -1, ox = 800 + sd * 620, a = Math.PI + sd * (0.5 + 0.35 * Math.sin(t * 1.3 + (i >> 1) * 0.5)) + ((i >> 1) - 2) * 0.16;
      const col = (i + Math.floor(beat)) % 3 === 0 ? '#30e0ff' : (i % 2 ? '#ff3ec8' : '#9a6aff');
      const al = (0.15 + energy * 0.5) * (0.5 + 0.5 * pulse);
      const ex = ox + Math.sin(a) * -1400, ey = FLOOR + Math.cos(a) * 1400;
      line(g, ox, FLOOR, ex, ey, rgba(col, al * 0.25), 10); line(g, ox, FLOOR, ex, ey, rgba(col, al), 2.5);
    }
    // halo rings
    for (let i = 0; i < 3; i++) { const u = ((beat / 2 + i / 3) % 1); g.strokeStyle = rgba(i % 2 ? '#30e0ff' : '#ff3ec8', (1 - u) * 0.5 * energy); g.lineWidth = 6 * (1 - u) + 1; g.beginPath(); g.arc(800, 390, 210 + u * 380, 0, TAU); g.stroke(); }
    glow(g, '#ff3ec8', 800, 390, 380, 0.15 + pulse * 0.2 * energy);
    g.globalCompositeOperation = 'source-over';
    // speaker stacks
    for (const sd of [0, 1]) for (let k = 0; k < 3; k++) {
      const x = sd ? 1440 : 40, y = FLOOR - 110 - k * 112, thump = 1 + pulse * 0.08 * energy;
      g.fillStyle = '#0b0718'; rrect(g, x, y, 120, 108, 8); g.fill(); g.strokeStyle = k % 2 ? '#30e0ff' : '#ff3ec8'; g.lineWidth = 2; g.stroke();
      circle(g, x + 60, y + 54, 38 * thump, '#1c1434'); circle(g, x + 60, y + 54, 24 * thump, '#07040f'); circle(g, x + 60, y + 54, 9, '#3a2c66');
    }
  },
};

const cathedral = {
  name: 'Cathedral of Embers', rim: '#ffae40', rim2: '#ff3020', key: '#ff7a20', alt: '#ff2a1a', fog: '#ff5020', dark: '#160404', crowd: '#0c0202', band: ['guitar', 'cello'], accent: '#ff8a2a',
  bake(g, r) {
    g.fillStyle = lin(g, 0, 0, 0, FLOOR, '#0c0306', '#3a0a0c', '#7a1e0c'); g.fillRect(0, 0, VW, VH);
    // stone courses
    g.strokeStyle = 'rgba(0,0,0,.25)'; g.lineWidth = 2;
    for (let y = 0; y < FLOOR; y += 36) { g.beginPath(); g.moveTo(0, y); g.lineTo(VW, y); for (let x = (y / 36 % 2) * 40; x < VW; x += 80) { g.moveTo(x, y); g.lineTo(x, y + 36); } g.stroke(); }
    // lancet windows
    const glass = ['#ff3a2a', '#ffae2a', '#c0206a', '#ff6a1a', '#7a2ac0'];
    for (const x of [130, 330, 1270, 1470]) {
      arch(g, x, 560, 130, 380, 1); g.fillStyle = '#0c0304'; g.fill();
      arch(g, x, 548, 104, 360, 1); g.save(); g.clip();
      for (let j = 0; j < 16; j++) for (let i = 0; i < 5; i++) { g.fillStyle = mix(glass[(r() * 5) | 0], '#200000', 0.25 + r() * 0.5); g.fillRect(x - 52 + i * 21, 100 + j * 30, 21, 30); }
      g.strokeStyle = '#0c0304'; g.lineWidth = 4; for (let j = 0; j < 30; j++) { line(g, x - 60, 100 + j * 30, x + 60, 160 + j * 30, '#0c0304', 3); line(g, x + 60, 100 + j * 30, x - 60, 160 + j * 30, '#0c0304', 3); }
      line(g, x, 80, x, 560, '#0c0304', 8);
      g.restore();
    }
    // great arch
    arch(g, 800, FLOOR, 640, 520, 1); g.fillStyle = '#120406'; g.fill(); g.strokeStyle = '#6a2a18'; g.lineWidth = 10; g.stroke();
    // organ pipes
    for (let i = -11; i <= 11; i++) {
      if (Math.abs(i) < 4) continue;
      const x = 800 + i * 25, h = 180 + Math.sin(Math.abs(i) * 0.55) * 90 + (12 - Math.abs(i)) * 12;
      g.fillStyle = lin(g, x - 11, 0, x + 11, 0, '#3a2018', '#e8b878', '#8a5a30', '#2a140e'); g.fillRect(x - 11, FLOOR - h - 60, 22, h);
      poly(g, [x - 11, FLOOR - 60, x + 11, FLOOR - 60, x, FLOOR - 30], '#6a4024');
      g.fillStyle = '#1a0a06'; g.fillRect(x - 7, FLOOR - 130, 14, 9);
    }
    g.fillStyle = '#1e0a08'; g.fillRect(500, FLOOR - 40, 600, 40);
    // pillars
    for (const x of [30, 230, 440, 1160, 1370, 1570]) {
      g.fillStyle = lin(g, x - 34, 0, x + 34, 0, '#0c0405', '#5a2a22', '#1a0808'); g.fillRect(x - 32, 0, 64, FLOOR);
      for (const k of [-16, 0, 16]) line(g, x + k, 0, x + k, FLOOR, 'rgba(0,0,0,.35)', 3);
      g.fillStyle = '#2a100c'; g.fillRect(x - 44, FLOOR - 36, 88, 36); g.fillRect(x - 42, 150, 84, 20);
    }
    floor(g, '#3a1410', '#0a0303', 'rgba(0,0,0,.5)', '#ff6a20');
    // lava fissures
    g.strokeStyle = 'rgba(255,110,30,.55)'; g.lineWidth = 2.5;
    for (let i = 0; i < 12; i++) { let x = r() * VW, y = FLOOR + 20 + r() * 200; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 6; k++) { x += (r() - 0.3) * 50; y += (r() - 0.5) * 22; g.lineTo(x, y); } g.stroke(); }
  },
  init(r) {
    const c = canvas(400, 400), q = c.getContext('2d'); q.translate(200, 200);
    const cols = ['#ff3a1a', '#ffb02a', '#d01a4a', '#ff7a1a'];
    for (let ring = 0; ring < 4; ring++) { const n = [8, 12, 16, 24][ring], r0 = [10, 60, 110, 155][ring], r1 = [60, 110, 155, 190][ring];
      for (let i = 0; i < n; i++) { q.beginPath(); q.arc(0, 0, r1, i / n * TAU, (i + 1) / n * TAU); q.arc(0, 0, r0, (i + 1) / n * TAU, i / n * TAU, true); q.closePath(); q.fillStyle = rad(q, 0, 0, r0, r1, mix(cols[(i + ring) % 4], '#fff0a0', 0.4), cols[(i + ring) % 4], mix(cols[(i * 3 + ring) % 4], '#400000', 0.5)); q.fill(); q.strokeStyle = '#140404'; q.lineWidth = 6; q.stroke();
        const a = (i + 0.5) / n * TAU, rm = (r0 + r1) / 2; circle(q, Math.cos(a) * rm, Math.sin(a) * rm, (r1 - r0) * 0.22, 'rgba(255,240,200,.35)'); } }
    return { rose: c, embers: Array.from({ length: 70 }, () => [r() * VW, r() * VH, 0.5 + r(), r() * 9]) };
  },
  live(g, S, D) {
    const { t, pulse, energy, beat } = S;
    g.save(); g.translate(800, 300); g.rotate(t * 0.05 + S.spin); const sc = 1 + pulse * 0.025 * energy; g.scale(sc, sc); g.globalAlpha = 0.65 + 0.35 * energy; g.drawImage(D.rose, -200, -200); g.restore();
    g.strokeStyle = '#1a0806'; g.lineWidth = 16; g.beginPath(); g.arc(800, 300, 200, 0, TAU); g.stroke();
    g.globalCompositeOperation = 'lighter';
    glow(g, '#ff5a1a', 800, 300, 420, 0.3 + energy * 0.3 + pulse * 0.15 * energy);
    for (let i = 0; i < 7; i++) beam(g, i % 2 ? '#ff7a20' : '#ff2a1a', 800, 300, (i - 3) * 0.42 + Math.sin(t * 0.4) * 0.2, 900, 240, 0.08 + energy * 0.16);
    for (const x of [130, 330, 1270, 1470]) beam(g, '#ff6a2a', x, 260, (800 - x) * -0.0007, 640, 260, 0.12 + 0.08 * Math.sin(t + x));
    // footlight wash
    g.fillStyle = lin(g, 0, FLOOR - 200, 0, FLOOR, 'rgba(255,80,20,0)', `rgba(255,80,20,${0.18 + energy * 0.2})`); g.fillRect(0, FLOOR - 200, VW, 200);
    for (const [x, y, s, p] of D.embers) { const yy = VH - ((y + t * 60 * s * (0.6 + energy)) % VH), xx = x + Math.sin(t * 1.3 + p) * 30; g.fillStyle = `rgba(255,${120 + (p * 12 | 0)},40,${0.4 + 0.5 * Math.sin(t * 5 + p) ** 2})`; g.fillRect(xx, yy, 3 * s + 1, 3 * s + 1); }
    g.globalCompositeOperation = 'source-over';
    for (const x of [230, 440, 1160, 1370]) {
      // hanging censers
      const sw = Math.sin(t * 1.2 + x) * 0.08, L = 250 + (x % 100);
      const cx = x + 60 + Math.sin(sw) * L, cy = Math.cos(sw) * L;
      line(g, x + 60, 0, cx, cy, '#0c0404', 3);
      poly(g, [cx - 22, cy, cx + 22, cy, cx + 10, cy + 26, cx - 10, cy + 26], '#1a0a08', '#a0602a', 2);
      flame(g, cx, cy, 22, 40 + energy * 40 + (((Math.floor(beat)) % 2) ? pulse * 10 : 0), t + x);
    }
  },
};

export const VENUES = [harbour, ballroom, storm, neon, cathedral];

const baked = new Map();
export function venueArt(i, scale = 1) {
  const key = i + ':' + scale;
  if (baked.has(key)) return baked.get(key);
  if (baked.size > 3) baked.delete(baked.keys().next().value);
  const V = VENUES[i], c = canvas(VW * scale, VH * scale), g = c.getContext('2d');
  g.scale(scale, scale); g.lineJoin = 'round';
  V.bake(g, rng(1234 + i * 99));
  // vignette keeps the eye centre-stage
  g.fillStyle = rad(g, 800, 430, 300, 1050, 'rgba(0,0,0,0)', 'rgba(0,0,0,.6)'); g.fillRect(0, 0, VW, VH);
  const art = { V, img: c, D: V.init(rng(99 + i)) };
  baked.set(key, art);
  return art;
}

