// Painted backdrops. Static layers are rendered once per scene into offscreen
// canvases in a 1600×900 design space; `live` adds motion every frame.
import { TAU, mk, ell, circ, rr, poly, blob, line, curve, lin, rad, lite, dark, mix, rgba, glow } from './art.js';
import { rng } from './util.js';

export const W = 1600, H = 900, GROUND = 700;
const R = rng(1);
const rnd = (a = 0, b = 1) => a + R() * (b - a);

// ------------------------------------------------------------ brushes
function sky(x, ...c) { x.fillStyle = lin(x, 0, 0, 0, H * 0.75, ...c); x.fillRect(0, 0, W, H); }
function sun(x, cx, cy, r, col, halo = col) { glow(x, cx, cy, r * 6, halo, 0.55); glow(x, cx, cy, r * 2.4, col, 0.7); circ(x, cx, cy, r); x.fillStyle = lite(col, 0.6); x.fill(); }
function ridge(x, y, amp, col, rough = 1, base = H) {
  x.beginPath(); x.moveTo(0, base); const p1 = rnd(0, 9), p2 = rnd(0, 9);
  for (let i = 0; i <= W; i += 20) x.lineTo(i, y - amp * (0.5 + 0.3 * Math.sin(i * 0.004 * rough + p1) + 0.2 * Math.sin(i * 0.013 * rough + p2)) - rnd(0, amp * 0.04));
  x.lineTo(W, base); x.closePath(); x.fillStyle = col; x.fill();
}
function canopy(x, y, amp, col, n = 40, r = 70) { x.fillStyle = col; x.fillRect(0, y, W, H - y); for (let i = 0; i < n * 2; i++) { const px = rnd(-50, W + 50), py = y + rnd(-amp, amp * 0.3), s = rnd(r * 0.35, r * 0.9); x.fillStyle = col; circ(x, px, py, s); x.fill(); x.fillStyle = lite(col, 0.08); circ(x, px - s * 0.2, py - s * 0.25, s * 0.6); x.fill(); } x.fillStyle = lin(x, 0, y - 20, 0, y + 60, rgba(col, 0), col); x.fillRect(0, y - 20, W, 90); }
function cloud(x, cx, cy, s, col, a = 0.8) {
  x.save(); x.globalAlpha *= a; x.beginPath();
  for (let i = 0; i < 9; i++) { const k = 1 - Math.abs(i - 4) / 5, r = (22 + k * 34 + rnd(0, 12)) * s, px = cx + (i - 4) * 30 * s, py = cy - k * 22 * s; x.moveTo(px + r, py); x.arc(px, py, r, 0, TAU); }
  x.clip(); x.fillStyle = lin(x, 0, cy - 80 * s, 0, cy + 30 * s, col, mix(col, '#c8a0b8', 0.45)); x.fillRect(cx - 200 * s, cy - 120 * s, 400 * s, 150 * s); x.restore();
}
// A clump of foliage: many small dabs, lit from the upper left.
function clump(x, cx, cy, r, c1, c2, n = 26) {
  for (let i = 0; i < n; i++) { const a = rnd(0, TAU), d = Math.sqrt(R()) * r, px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d * 0.75, l = Math.max(0, Math.min(1, 0.5 - ((px - cx) + (py - cy) * 1.4) / (r * 2.6) + rnd(-0.2, 0.2))); leaf(x, px, py, rnd(0, TAU), r * rnd(0.35, 0.6), r * 0.16, mix(c1, c2, Math.round(l * 5) / 5)); }
}
function mass(x, cx, cy, r, c1, c2) { circ(x, cx, cy, r * 0.8); x.fillStyle = c1; x.fill(); clump(x, cx, cy, r, c1, c2, Math.round(14 + r / 5)); }
function haze(x, y0, y1, col, a) { x.fillStyle = lin(x, 0, y0, 0, y1, rgba(col, 0), rgba(col, a), rgba(col, 0)); x.fillRect(0, y0, W, y1 - y0); }
function floor(x, y, c1, c2) { x.fillStyle = lin(x, 0, y, 0, H, c1, c2); x.fillRect(0, y, W, H - y); }
function rays(x, cx, cy, col, n = 7, a = 0.12, spread = 1.6, dir = Math.PI / 2) {
  x.save(); x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < n; i++) { const an = dir + (i / (n - 1) - 0.5) * spread + rnd(-0.05, 0.05), w = rnd(0.03, 0.08), L = 1300; x.fillStyle = lin(x, cx, cy, cx + Math.cos(an) * L * 0.8, cy + Math.sin(an) * L * 0.8, rgba(col, a), rgba(col, 0)); poly(x, [cx, cy, cx + Math.cos(an - w) * L, cy + Math.sin(an - w) * L, cx + Math.cos(an + w) * L, cy + Math.sin(an + w) * L]); x.fill(); }
  x.restore();
}
function frond(x, cx, cy, ang, L, col, droop = 0.5, wid = 1) {
  x.strokeStyle = col; x.fillStyle = col; x.lineCap = 'round';
  const pt = u => [cx + Math.cos(ang) * L * u, cy + Math.sin(ang) * L * u + droop * L * u * u];
  x.lineWidth = Math.max(2, L * 0.025); x.beginPath(); x.moveTo(cx, cy); for (let i = 1; i <= 10; i++) x.lineTo(...pt(i / 10)); x.stroke();
  for (let i = 1; i < 16; i++) {
    const u = i / 16, [px, py] = pt(u), [qx, qy] = pt(u + 0.05), a = Math.atan2(qy - py, qx - px), l = L * 0.3 * Math.sin(u * Math.PI * 0.95 + 0.15) * wid;
    for (const d of [-1, 1]) { const b = a + d * 0.9; x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(b) * l * 0.6, py + Math.sin(b) * l * 0.6, px + Math.cos(b - d * 0.5) * l, py + Math.sin(b - d * 0.5) * l + l * 0.35); x.quadraticCurveTo(px + Math.cos(b) * l * 0.3 + Math.cos(a) * 8, py + Math.sin(b) * l * 0.3 + 6, px, py); x.fill(); }
  }
}
function palm(x, cx, by, h, lean, col, trunk = col) {
  const tx = cx + lean, ty = by - h;
  x.strokeStyle = trunk; x.lineCap = 'round';
  for (let i = 0; i < 12; i++) { const u = i / 12, v = (i + 1) / 12; x.lineWidth = h * 0.06 * (1 - u * 0.5); x.beginPath(); x.moveTo(cx + lean * u * u, by - h * u); x.lineTo(cx + lean * v * v, by - h * v); x.stroke(); }
  for (let i = 0; i < 8; i++) frond(x, tx, ty, -Math.PI + (i / 7) * Math.PI + rnd(-0.1, 0.1) - 0.0, h * rnd(0.38, 0.5), col, 0.55);
}
function leaf(x, cx, cy, ang, L, w, col, vein) {
  x.save(); x.translate(cx, cy); x.rotate(ang);
  x.beginPath(); x.moveTo(0, 0); x.bezierCurveTo(L * 0.3, -w, L * 0.7, -w, L, 0); x.bezierCurveTo(L * 0.7, w, L * 0.3, w, 0, 0); x.fillStyle = col; x.fill();
  if (vein) { x.strokeStyle = vein; x.lineWidth = Math.max(1, L * 0.015); x.beginPath(); x.moveTo(0, 0); x.lineTo(L, 0); for (let i = 1; i < 6; i++) { const u = (i / 6.5) * L; x.moveTo(u, 0); x.lineTo(u + L * 0.12, -w * 0.55); x.moveTo(u, 0); x.lineTo(u + L * 0.12, w * 0.55); } x.stroke(); }
  x.restore();
}
function bush(x, cx, cy, s, col, n = 9) { for (let i = 0; i < n; i++) { const a = -Math.PI + (i / (n - 1)) * Math.PI + rnd(-0.15, 0.15); const c = mix(col, i % 2 ? '#000000' : '#c8e080', rnd(0, 0.18)); leaf(x, cx, cy, a, s * rnd(0.7, 1.2), s * 0.28, c, rgba('#000000', 0.18)); } }
function speckle(x, y0, y1, n, col, a = 0.15, s = 3) { x.fillStyle = rgba(col, a); for (let i = 0; i < n; i++) { const y = rnd(y0, y1), k = 0.5 + ((y - y0) / (y1 - y0)) * 1.5; x.fillRect(rnd(0, W), y, s * k * 2, s * k * 0.6); } }
function stars(x, n, ymax, col = '#ffffff') { for (let i = 0; i < n; i++) { x.fillStyle = rgba(col, rnd(0.2, 0.9)); circ(x, rnd(0, W), rnd(0, ymax), rnd(0.6, 2)); x.fill(); } }
function column(x, cx, y0, y1, w, col) { x.fillStyle = lin(x, cx - w / 2, 0, cx + w / 2, 0, dark(col, 0.35), lite(col, 0.2), col, dark(col, 0.45)); x.fillRect(cx - w / 2, y0, w, y1 - y0); x.fillStyle = dark(col, 0.15); x.fillRect(cx - w * 0.7, y0, w * 1.4, w * 0.35); x.fillRect(cx - w * 0.7, y1 - w * 0.35, w * 1.4, w * 0.35); x.fillStyle = rgba('#e8c060', 0.5); x.fillRect(cx - w / 2, y0 + w * 0.5, w, 6); }
function arch(x, cx, by, w, h, fill) { x.beginPath(); x.moveTo(cx - w / 2, by); x.lineTo(cx - w / 2, by - h + w / 2); x.arc(cx, by - h + w / 2, w / 2, Math.PI, 0); x.lineTo(cx + w / 2, by); x.closePath(); x.fillStyle = fill; x.fill(); }
function persp(x, y, col, a, n = 18, rows = 7) {
  x.strokeStyle = rgba(col, a); x.lineWidth = 2; x.beginPath();
  for (let i = -n; i <= n; i++) { x.moveTo(W / 2 + i * 50, y); x.lineTo(W / 2 + i * 190, H); }
  for (let j = 1; j <= rows; j++) { const yy = y + (H - y) * (j / rows) ** 1.7; x.moveTo(0, yy); x.lineTo(W, yy); } x.stroke();
}
function bunting(x, y, sag, cols, n = 22) { curve(x, [0, y, W / 2, y + sag * 2, W, y], 'rgba(40,20,20,0.6)', 2); for (let i = 0; i < n; i++) { const u = (i + 0.5) / n, px = u * W, py = y + sag * 4 * u * (1 - u) * 1.0; poly(x, [px - 16, py, px + 16, py, px, py + 34]); x.fillStyle = cols[i % cols.length]; x.fill(); } }
function deadTree(x, cx, by, h, col, w = 10) {
  const br = (px, py, a, L, wd, d) => { const qx = px + Math.cos(a) * L, qy = py + Math.sin(a) * L; line(x, [px, py, qx, qy], col, wd); if (d > 0) { br(qx, qy, a - rnd(0.2, 0.7), L * 0.68, wd * 0.65, d - 1); br(qx, qy, a + rnd(0.2, 0.7), L * 0.68, wd * 0.65, d - 1); } };
  br(cx, by, -Math.PI / 2 + rnd(-0.15, 0.15), h * 0.45, w, 4);
}
function frame(x, col, kind = 'leaf') { // dark foreground framing
  if (kind === 'leaf') { for (let i = 0; i < 7; i++) { leaf(x, -30, H + 20, -1.5 + i * 0.22, rnd(200, 330), 60, col, 'rgba(255,255,255,0.05)'); leaf(x, W + 30, H + 20, Math.PI + 1.5 - i * 0.22, rnd(200, 330), 60, col, 'rgba(255,255,255,0.05)'); } for (let i = 0; i < 4; i++) { frond(x, -20, -20, 0.2 + i * 0.35, 380, col, 0.3); frond(x, W + 20, -20, Math.PI - 0.2 - i * 0.35, 380, col, 0.3); } }
  else { x.fillStyle = lin(x, 0, 0, 160, 0, col, rgba(col, 0)); x.fillRect(0, 0, 160, H); x.fillStyle = lin(x, W, 0, W - 160, 0, col, rgba(col, 0)); x.fillRect(W - 160, 0, 160, H); }
}
function table(x, cx, by, s, cloth) {
  x.fillStyle = '#3a2418'; x.fillRect(cx - 5 * s, by - 70 * s, 10 * s, 70 * s); ell(x, cx, by, 30 * s, 7 * s); x.fill();
  for (const d of [-1, 1]) { x.strokeStyle = '#4a2c1c'; x.lineWidth = 6 * s; x.beginPath(); x.ellipse(cx + d * 95 * s, by - 70 * s, 22 * s, 30 * s, 0, 0, TAU); x.stroke(); line(x, [cx + d * 75 * s, by - 40 * s, cx + d * 115 * s, by - 40 * s], '#4a2c1c', 7 * s); line(x, [cx + d * 78 * s, by - 40 * s, cx + d * 74 * s, by], '#4a2c1c', 5 * s); line(x, [cx + d * 112 * s, by - 40 * s, cx + d * 116 * s, by], '#4a2c1c', 5 * s); }
  poly(x, [cx - 70 * s, by - 78 * s, cx + 70 * s, by - 78 * s, cx + 80 * s, by - 44 * s, cx - 80 * s, by - 44 * s]); x.fillStyle = cloth; x.fill();
  ell(x, cx, by - 78 * s, 70 * s, 12 * s); x.fillStyle = lite(cloth, 0.3); x.fill();
  x.fillStyle = '#3a6a3a'; x.fillRect(cx + 10 * s, by - 112 * s, 9 * s, 34 * s); x.fillRect(cx + 12.5 * s, by - 124 * s, 4 * s, 14 * s);
  x.fillStyle = 'rgba(255,240,220,0.8)'; x.fillRect(cx - 26 * s, by - 96 * s, 11 * s, 17 * s);
}

// ------------------------------------------------------------ scenes
// tint: rim/ambient colour for fighters. fx: ambient particle kind.
export const SCENES = {
  bazaar: { tint: '#ffb060', fx: 'dust', grade: '#ff8a3a', music: 'chase',
    far(x) { sky(x, '#3a6ab0', '#e89a7a', '#ffd890'); sun(x, 1150, 330, 60, '#ffd890', '#ff9a50'); cloud(x, 400, 160, 1.6, '#ffe0c0', 0.5); cloud(x, 1300, 120, 1.2, '#ffe0c0', 0.4);
      // domes and towers of a far city, with a rift above
      x.fillStyle = '#c88a78'; for (let i = 0; i < 26; i++) { const bx = i * 64 + rnd(-10, 10), h = rnd(80, 200); x.fillRect(bx, 560 - h, 60, h + 100); if (i % 4 === 0) { circ(x, bx + 30, 560 - h, 34); x.fill(); x.fillRect(bx + 28, 560 - h - 60, 4, 30); } if (i % 7 === 3) { x.fillRect(bx + 20, 560 - h - 120, 20, 130); poly(x, [bx + 16, 560 - h - 120, bx + 30, 560 - h - 160, bx + 44, 560 - h - 120]); x.fill(); } }
      palm(x, 180, 600, 330, 40, '#a86a68'); palm(x, 1420, 600, 380, -50, '#a86a68'); haze(x, 380, 640, '#ffd8a0', 0.6); },
    mid(x) {
      const walls = ['#e8c8a0', '#d8a888', '#f0dcc0', '#c89878'];
      for (let i = 0; i < 6; i++) { const bx = i * 280 - 40, top = rnd(250, 330), c = walls[i % 4]; x.fillStyle = lin(x, 0, top, 0, 640, c, dark(c, 0.3)); x.fillRect(bx, top, 270, 660 - top); x.fillStyle = dark(c, 0.35); x.fillRect(bx - 6, top - 12, 282, 16);
        for (let j = 0; j < 3; j++) { arch(x, bx + 50 + j * 85, top + 110, 44, 76, '#5a3a3a'); x.fillStyle = '#3a7a7a'; x.fillRect(bx + 22 + j * 85, top + 60, 8, 50); x.fillRect(bx + 70 + j * 85, top + 60, 8, 50); } }
      bunting(x, 250, 50, ['#e8402a', '#f0b020', '#2a9a8a', '#e86aa0']);
      const aw = [['#d8402e', '#f8e8c8'], ['#2a8a8a', '#f8e8c8'], ['#e8a020', '#a83a2a'], ['#7a3a8a', '#f0c8a0'], ['#3a7a3a', '#f8e8c8']];
      for (let i = 0; i < 5; i++) { const sx = 40 + i * 320, [a, b] = aw[i];
        x.fillStyle = '#4a2a24'; x.fillRect(sx + 10, 440, 250, 200); x.fillStyle = '#6a4028'; x.fillRect(sx + 6, 420, 10, 230); x.fillRect(sx + 254, 420, 10, 230);
        for (let k = 0; k < 9; k++) { x.fillStyle = k % 2 ? b : a; poly(x, [sx + 20 + k * 25.5, 400, sx + 45.5 + k * 25.5, 400, sx + 30 + k * 30, 460, sx + k * 30, 460]); x.fill(); circ(x, sx + 15 + k * 30, 460, 15); x.fill(); }
        x.fillStyle = 'rgba(0,0,0,0.25)'; x.fillRect(sx + 10, 470, 250, 20);
        x.fillStyle = '#8a5a34'; x.fillRect(sx, 570, 270, 80); x.fillStyle = '#a8743e'; x.fillRect(sx - 6, 562, 282, 14);
        const sp = ['#e8501a', '#f0b81a', '#b8202a', '#7aa02a', '#f08a1a'];
        for (let k = 0; k < 5; k++) { const c = sp[(k + i) % 5], px = sx + 30 + k * 52; x.fillStyle = c; x.beginPath(); x.moveTo(px - 26, 564); x.quadraticCurveTo(px, 500, px + 26, 564); x.fill(); x.fillStyle = 'rgba(255,255,255,0.2)'; ell(x, px - 6, 545, 8, 10); x.fill(); }
        for (let k = 0; k < 4; k++) { line(x, [sx + 50 + k * 55, 470, sx + 50 + k * 55, 500], '#2a1a10', 2); circ(x, sx + 50 + k * 55, 508, 10); x.fillStyle = k % 2 ? '#e8b040' : '#c8502a'; x.fill(); }
      }
      x.fillStyle = 'rgba(255,190,120,0.12)'; x.fillRect(0, 240, W, 420); },
    near(x) { floor(x, 640, '#c8946a', '#7a4a34'); persp(x, 640, '#4a2a1a', 0.18); speckle(x, 640, H, 300, '#ffe0b0', 0.15); x.fillStyle = lin(x, 0, 640, 0, 700, 'rgba(60,20,10,0.4)', 'rgba(60,20,10,0)'); x.fillRect(0, 640, W, 60); },
    fore(x) { for (const [cx, s] of [[60, 1.2], [1540, 1.3]]) { ell(x, cx, 880, 90 * s, 80 * s); x.fillStyle = '#5a3420'; x.fill(); for (let i = 0; i < 6; i++) { circ(x, cx - 60 + i * 24, 810 + (i % 2) * 8, 22); x.fillStyle = i % 2 ? '#e88a1a' : '#c8401a'; x.fill(); } } for (let i = 0; i < 3; i++) frond(x, W + 20, -30, Math.PI - 0.3 - i * 0.4, 360, '#2a3a1a', 0.3); },
  },
  cafe: { tint: '#ffd8a0', fx: 'dust', grade: '#ffb070', music: 'lounge',
    far(x) { x.fillStyle = lin(x, 0, 0, 0, 640, '#6a5a48', '#c8b088', '#a88a68'); x.fillRect(0, 0, W, H);
      for (let i = 0; i < 5; i++) { const cx = 160 + i * 320; arch(x, cx, 520, 190, 360, lin(x, 0, 160, 0, 520, '#bfe8ff', '#fff4d8')); x.save(); x.beginPath(); x.rect(cx - 95, 160, 190, 360); x.clip(); palm(x, cx - 40 + i * 13, 560, 260, 30, 'rgba(90,140,110,0.55)'); x.restore(); x.strokeStyle = '#5a4030'; x.lineWidth = 6; x.beginPath(); x.moveTo(cx, 165); x.lineTo(cx, 520); for (let j = 0; j < 4; j++) { x.moveTo(cx - 95, 280 + j * 60); x.lineTo(cx + 95, 280 + j * 60); } x.stroke(); glow(x, cx, 340, 260, '#fff0c8', 0.35); }
      x.fillStyle = '#4a6a5a'; x.fillRect(0, 520, W, 130); x.fillStyle = '#c8a050'; x.fillRect(0, 516, W, 8); x.fillRect(0, 120, W, 10);
      for (let i = 0; i < 20; i++) { x.strokeStyle = 'rgba(200,160,80,0.5)'; x.lineWidth = 3; x.strokeRect(i * 80 + 10, 540, 60, 80); } },
    mid(x) { for (let i = 0; i < 6; i++) column(x, i * 320, 60, 650, 54, '#e0d0b0');
      x.fillStyle = '#3a2a20'; x.fillRect(0, 0, W, 70); x.fillStyle = '#c8a050'; x.fillRect(0, 66, W, 6);
      for (let i = 0; i < 5; i++) { const cx = 160 + i * 320; line(x, [cx, 70, cx, 150], '#2a1a10', 3); x.beginPath(); x.arc(cx, 175, 30, Math.PI, 0); x.fillStyle = '#2a6a5a'; x.fill(); glow(x, cx, 185, 90, '#ffc870', 0.6); }
      rays(x, 800, -100, '#fff0c0', 9, 0.08, 2.2);
      for (let i = 0; i < 4; i++) table(x, 200 + i * 400, 650, 0.9, '#e8a8a0');
      for (const cx of [330, 1290]) { x.fillStyle = '#8a4a2a'; poly(x, [cx - 30, 590, cx + 30, 590, cx + 22, 650, cx - 22, 650]); x.fill(); bush(x, cx, 595, 110, '#3a7a4a'); } },
    near(x) { floor(x, 640, '#b89a78', '#5a4030'); for (let j = 0; j < 7; j++) for (let i = -20; i < 20; i++) { if ((i + j) & 1) continue; const y0 = 640 + 260 * (j / 7) ** 1.6, y1 = 640 + 260 * ((j + 1) / 7) ** 1.6, k0 = 60 + (y0 - 640) * 0.6, k1 = 60 + (y1 - 640) * 0.6; poly(x, [800 + i * k0, y0, 800 + (i + 1) * k0, y0, 800 + (i + 1) * k1, y1, 800 + i * k1, y1]); x.fillStyle = 'rgba(50,25,15,0.28)'; x.fill(); } x.fillStyle = lin(x, 0, 640, 0, H, 'rgba(255,230,180,0.15)', 'rgba(30,10,5,0.4)'); x.fillRect(0, 640, W, 260); },
    fore(x) { frame(x, '#1a100c', 'side'); bush(x, 40, 900, 220, '#16301e'); bush(x, 1580, 910, 200, '#16301e'); },
    live(x, t) { for (const cx of [480, 1120]) { line(x, [cx, 60, cx, 110], '#2a1a10', 5); for (let i = 0; i < 4; i++) { const a = t * 7 + (i * TAU) / 4; ell(x, cx + Math.cos(a) * 60, 114 + Math.sin(a) * 6, 60 * Math.abs(Math.cos(a)) + 8, 6); x.fillStyle = 'rgba(60,36,24,0.85)'; x.fill(); } circ(x, cx, 112, 10); x.fillStyle = '#c8a050'; x.fill(); } },
  },
  neon: { tint: '#e080ff', fx: 'rain', grade: '#b040ff', music: 'night',
    far(x) { sky(x, '#0c0620', '#2a0c4a', '#7a1a6a'); stars(x, 60, 250); sun(x, 1250, 150, 46, '#ffd0f0', '#ff40c0');
      for (let l = 0; l < 2; l++) for (let i = 0; i < 18; i++) { const bx = i * 95 + rnd(-20, 20), h = rnd(200, 480) - l * 120, w = rnd(70, 120); x.fillStyle = l ? '#1e0c34' : '#2e1450'; x.fillRect(bx, 640 - h, w, h); for (let k = 0; k < 26; k++) { x.fillStyle = ['rgba(255,200,120,0.7)', 'rgba(120,220,255,0.6)', 'rgba(255,100,200,0.6)'][k % 3]; if (R() < 0.6) x.fillRect(bx + 8 + ((k % 4) * (w - 16)) / 4, 640 - h + 14 + Math.floor(k / 4) * 26, 9, 12); } }
      haze(x, 400, 700, '#ff40c0', 0.35); },
    mid(x) {
      const signs = [['HOWL', '#ff3aa0'], ['OPEN', '#3ae8ff'], ['BAR', '#ffb03a'], ['DISCO', '#b06aff'], ['NO CATS', '#5aff9a']];
      for (let i = 0; i < 5; i++) { const bx = i * 320 + 5, top = 180 + ((i * 97) % 120); x.fillStyle = lin(x, 0, top, 0, 650, '#241436', '#120a20'); x.fillRect(bx, top, 310, 660 - top); x.fillStyle = '#3a2450'; x.fillRect(bx, top, 310, 10);
        for (let k = 0; k < 3; k++) { x.fillStyle = k === i % 3 ? 'rgba(255,190,110,0.75)' : 'rgba(90,70,140,0.35)'; x.fillRect(bx + 30 + k * 95, top + 40, 60, 70); x.fillStyle = '#120a20'; x.fillRect(bx + 58 + k * 95, top + 40, 4, 70); }
        x.fillStyle = lin(x, 0, 500, 0, 640, rgba(signs[i][1], 0.55), rgba(signs[i][1], 0.12)); x.fillRect(bx + 30, 500, 250, 140); x.fillStyle = '#120a20'; for (let k = 0; k < 4; k++) x.fillRect(bx + 30 + k * 82, 500, 6, 140);
        poly(x, [bx + 14, 470, bx + 296, 470, bx + 310, 505, bx, 505]); x.fillStyle = dark(signs[i][1], 0.55); x.fill();
        const [txt, col] = signs[i]; x.font = `italic 800 ${txt.length > 5 ? 40 : txt.length > 4 ? 50 : 58}px Condensed, Impact, sans-serif`; x.textAlign = 'center'; x.shadowColor = col; x.shadowBlur = 28; x.fillStyle = col; x.fillText(txt, bx + 155, 438, 190); x.fillText(txt, bx + 155, 438, 190); x.shadowBlur = 0; x.fillStyle = lite(col, 0.7); x.fillText(txt, bx + 155, 438, 190);
        x.strokeStyle = col; x.lineWidth = 3; x.shadowColor = col; x.shadowBlur = 16; rr(x, bx + 50, 380, 210, 76, 12); x.stroke(); x.shadowBlur = 0; }
      for (let i = 0; i < 4; i++) curve(x, [0, 120 + i * 30, 800, 260 + i * 20, W, 110 + i * 34], 'rgba(10,5,20,0.9)', 3); },
    near(x) { floor(x, 640, '#2a1840', '#0c0818'); const cols = ['#ff3aa0', '#3ae8ff', '#ffb03a', '#b06aff', '#5aff9a']; cols.forEach((c, i) => { const cx = 160 + i * 320; x.fillStyle = lin(x, 0, 640, 0, H, rgba(c, 0.45), rgba(c, 0)); x.fillRect(cx - 110, 640, 220, 260); for (let k = 0; k < 14; k++) { x.fillStyle = rgba(c, 0.25); x.fillRect(cx - rnd(20, 120), rnd(650, 880), rnd(40, 160), 3); } }); x.fillStyle = 'rgba(255,255,255,0.08)'; x.fillRect(0, 640, W, 4); },
    fore(x) { frame(x, '#07030e', 'side'); x.fillStyle = '#07030e'; x.fillRect(70, 0, 22, H); x.fillRect(40, 120, 90, 14); },
    live(x, t) { const on = Math.sin(t * 13) > -0.7 || Math.sin(t * 1.3) > 0; if (on) glow(x, 480, 410, 160, '#3ae8ff', 0.25 + Math.sin(t * 3) * 0.1); glow(x, 1120, 410, 170, '#b06aff', 0.25 + Math.sin(t * 5) * 0.12); },
  },
  river: { tint: '#d8f0a0', fx: 'fireflies', grade: '#a0c060', music: 'chase',
    far(x) { sky(x, '#8ac0c8', '#e0ecc0', '#f8f0c8'); sun(x, 500, 260, 50, '#fff4c0'); ridge(x, 430, 120, '#9ab8a0', 1); canopy(x, 440, 40, '#6a9a70', 50, 60); canopy(x, 480, 30, '#4a7a50', 50, 55);
      x.fillStyle = lin(x, 0, 480, 0, 700, '#a8c0a0', '#4a7a68'); x.fillRect(0, 480, W, 300); for (let i = 0; i < 80; i++) { x.fillStyle = `rgba(255,255,230,${rnd(0.1, 0.4)})`; x.fillRect(rnd(0, W), rnd(490, 680), rnd(20, 120), 2); } haze(x, 400, 560, '#f0f8e0', 0.6); },
    mid(x) {
      for (const [cx, s, d] of [[120, 1.2, 1], [420, 0.7, 1], [1250, 0.8, -1], [1500, 1.3, -1]]) { const by = 560 + s * 60;
        for (let i = 0; i < 7; i++) curve(x, [cx, by - 150 * s, cx + (i - 3) * 40 * s, by - 120 * s, cx + (i - 3) * 62 * s, by + 10], '#3a2c20', 12 * s);
        x.fillStyle = '#3e3024'; poly(x, [cx - 34 * s, by - 110 * s, cx - 20 * s, 0, cx + 24 * s, 0, cx + 34 * s, by - 110 * s]); x.fill(); curve(x, [cx, by - 300 * s, cx + d * 120 * s, by - 360 * s, cx + d * 240 * s, by - 350 * s], '#3e3024', 18 * s);
        const top = by - 470 * s; x.fillStyle = '#3e3024'; for (let i = 0; i < 12; i++) mass(x, cx + rnd(-140, 230) * s * d, Math.max(30, top + rnd(0, 200) * s) + (i < 4 ? -top * 0.5 : 0), rnd(70, 120) * Math.max(0.8, s), '#24502c', '#7aa850');
        for (let i = 0; i < 6; i++) { const vx = cx + d * rnd(40, 230) * s; curve(x, [vx, top + 150 * s, vx + 10, top + 230 * s, vx - 5, top + rnd(260, 360) * s], '#3a6a30', 3); } }
      // canoe
      x.save(); x.translate(820, 590); poly(x, [-150, -14, 150, -18, 110, 12, -120, 12]); x.fillStyle = '#7a4a2a'; x.fill(); x.fillStyle = '#a8703e'; x.fillRect(-140, -18, 280, 7); x.fillStyle = 'rgba(30,50,40,0.3)'; x.fillRect(-120, 14, 230, 8); x.restore();
      rays(x, 500, 100, '#fff8c0', 8, 0.1, 1.8); },
    near(x) { x.beginPath(); x.moveTo(0, 660); x.bezierCurveTo(400, 630, 1200, 650, W, 640); x.lineTo(W, H); x.lineTo(0, H); x.fillStyle = lin(x, 0, 640, 0, H, '#7a6a44', '#3a3020'); x.fill(); speckle(x, 650, H, 400, '#c8b080', 0.18); for (let i = 0; i < 40; i++) { const gx = rnd(0, W); for (let k = 0; k < 4; k++) line(x, [gx + k * 5, 668, gx + k * 9 - 10, 668 - rnd(14, 40)], '#4a6a2a', 3); } },
    fore(x) { frame(x, '#10240f'); },
    live(x, t) { x.fillStyle = 'rgba(255,255,240,0.35)'; for (let i = 0; i < 18; i++) { const px = ((i * 197 + t * 20) % W), py = 500 + ((i * 53) % 130); x.fillRect(px, py, 30 + (i % 4) * 14, 2); } },
  },
  bridge: { tint: '#f0ffd0', fx: 'leaves', grade: '#80c080', music: 'chase',
    far(x) { sky(x, '#5aa0d8', '#bfe0e8', '#f0f4e0'); cloud(x, 300, 150, 1.5, '#ffffff', 0.8); cloud(x, 1100, 110, 1.8, '#ffffff', 0.7); cloud(x, 800, 240, 1, '#ffffff', 0.6);
      ridge(x, 480, 260, '#8ab0c0', 1.3); ridge(x, 560, 200, '#6a9a98', 1.7); haze(x, 380, 640, '#ffffff', 0.6); ridge(x, 680, 200, '#4a8068', 2.1);
      x.fillStyle = 'rgba(255,255,255,0.75)'; x.fillRect(1040, 420, 26, 300); x.fillRect(1074, 440, 10, 280); haze(x, 600, 900, '#e8f4f0', 0.8); },
    mid(x) { for (const d of [0, 1]) { x.save(); if (d) { x.translate(W, 0); x.scale(-1, 1); } x.beginPath(); x.moveTo(0, 180); x.lineTo(120, 200); x.lineTo(190, 330); x.lineTo(170, 480); x.lineTo(240, 700); x.lineTo(260, H); x.lineTo(0, H); x.fillStyle = lin(x, 0, 0, 260, 0, '#3a3a30', '#6a6450'); x.fill(); x.strokeStyle = 'rgba(20,20,10,0.3)'; x.lineWidth = 4; for (let i = 0; i < 10; i++) { const yy = 260 + i * 60; x.beginPath(); x.moveTo(0, yy); x.lineTo(rnd(80, 170), yy + rnd(10, 40)); x.stroke(); } for (let i = 0; i < 9; i++) mass(x, rnd(0, 170), i > 5 ? rnd(440, 560) : rnd(180, 250), rnd(40, 70), '#1e5428', '#7ab048'); palm(x, 80, 220, 200, 60, '#2a5a2a'); x.restore(); }
      // a second, distant bridge
      curve(x, [150, 380, 800, 560, 1450, 380], 'rgba(80,60,40,0.6)', 4); curve(x, [150, 350, 800, 520, 1450, 350], 'rgba(80,60,40,0.5)', 2); },
    near(x) { x.fillStyle = lin(x, 0, 760, 0, H, 'rgba(40,80,70,0)', 'rgba(30,60,50,0.8)'); x.fillRect(0, 760, W, 140);
      for (let i = 0; i < 34; i++) { const px = i * 48 - 10, sag = Math.sin((px / W) * Math.PI) * 26; x.fillStyle = i % 2 ? '#8a6038' : '#7a5230'; poly(x, [px, 690 + sag, px + 44, 690 + sag, px + 50 + (px - 800) * 0.03, 770 + sag, px - 4 + (px - 800) * 0.03, 770 + sag]); x.fill(); x.fillStyle = 'rgba(255,230,180,0.18)'; x.fillRect(px, 690 + sag, 44, 5); x.fillStyle = '#4a3020'; x.fillRect(px - 2, 770 + sag, 50, 12); }
      for (const [y, w] of [[600, 7], [650, 4], [700, 8]]) { x.beginPath(); for (let i = 0; i <= 32; i++) x.lineTo(i * 50, y + Math.sin((i / 32) * Math.PI) * 26 - (y < 700 ? 0 : -8)); x.strokeStyle = '#c8a870'; x.lineWidth = w; x.stroke(); }
      for (let i = 0; i <= 20; i++) { const px = i * 80, sag = Math.sin((px / W) * Math.PI) * 26; line(x, [px, 600 + sag, px + 10, 695 + sag], '#b89860', 3); } },
    fore(x) { for (let i = 0; i < 4; i++) { frond(x, -20, -20, 0.3 + i * 0.35, 340, '#14301a', 0.3); frond(x, W + 20, -20, Math.PI - 0.3 - i * 0.35, 340, '#14301a', 0.3); } for (const cx of [60, 1540]) { x.fillStyle = '#3a2616'; x.fillRect(cx - 22, 520, 44, 400); x.fillStyle = '#c8a870'; for (let k = 0; k < 4; k++) x.fillRect(cx - 25, 590 + k * 12, 50, 8); } },
  },
  flats: { tint: '#c8e0ff', fx: 'mist', grade: '#80a0d0', music: 'lounge',
    far(x) { sky(x, '#6a88b8', '#c8c8d8', '#f4d8c8'); sun(x, 800, 400, 70, '#fff0e0', '#ffc0b0'); cloud(x, 400, 200, 2, '#f0d8e0', 0.4); cloud(x, 1200, 260, 1.6, '#f0d8e0', 0.4); ridge(x, 450, 110, '#8a94b0', 0.8); ridge(x, 460, 50, '#707c9c', 1.6);
      x.fillStyle = lin(x, 0, 455, 0, 720, '#e8d0d0', '#7a8aa8'); x.fillRect(0, 455, W, 300); x.fillStyle = 'rgba(255,240,230,0.5)'; for (let i = 0; i < 40; i++) { const y = 460 + i * 6; x.fillRect(800 - rnd(20, 60 + i * 4), y, rnd(40, 120 + i * 8), 2.5); }
      for (let i = 0; i < 9; i++) deadTree(x, rnd(50, 1550), 470 + rnd(0, 30), rnd(60, 130), 'rgba(70,76,100,0.8)', 5); haze(x, 400, 540, '#ffffff', 0.6); },
    mid(x) { for (const [cx, h] of [[180, 420], [420, 240], [1300, 300], [1480, 460]]) { deadTree(x, cx, 640, h, '#3e4258', h / 18); x.fillStyle = 'rgba(60,66,90,0.3)'; x.fillRect(cx - 8, 640, 16, 60); }
      for (let i = 0; i < 5; i++) { const cx = 560 + i * 60 + rnd(0, 30), by = 560 + rnd(0, 20); line(x, [cx, by, cx, by - 30], '#4a4a60', 2); ell(x, cx, by - 36, 12, 7); x.fillStyle = '#f4f0f0'; x.fill(); curve(x, [cx + 8, by - 38, cx + 16, by - 52, cx + 10, by - 60, cx + 18, by - 64], '#f4f0f0', 3); } },
    near(x) { x.beginPath(); x.moveTo(0, 670); x.bezierCurveTo(500, 640, 1100, 650, W, 668); x.lineTo(W, H); x.lineTo(0, H); x.fillStyle = lin(x, 0, 650, 0, H, '#6a8a5a', '#2a3a30'); x.fill(); speckle(x, 660, H, 500, '#b8d090', 0.2, 4); for (let i = 0; i < 6; i++) { ell(x, rnd(100, 1500), rnd(720, 860), rnd(60, 160), rnd(8, 16)); x.fillStyle = 'rgba(200,210,235,0.35)'; x.fill(); } },
    fore(x) { x.strokeStyle = '#141c1c'; x.lineCap = 'round'; for (let i = 0; i < 40; i++) { const left = i < 20, cx = left ? rnd(-20, 220) : rnd(1380, 1620), h = rnd(120, 300); x.lineWidth = 5; x.beginPath(); x.moveTo(cx, H); x.quadraticCurveTo(cx, H - h * 0.6, cx + rnd(-40, 40), H - h); x.stroke(); if (i % 4 === 0) { x.fillStyle = '#141c1c'; rr(x, cx - 6, H - h * 0.8, 12, 44, 6); x.fill(); } } },
  },
  jungle: { tint: '#c8ff90', fx: 'fireflies', grade: '#60c040', music: 'chase',
    far(x) { sky(x, '#1a4a2a', '#6aa84a', '#d8f0a0'); sun(x, 820, 300, 60, '#f8ffd0', '#c0ff80'); for (let i = 0; i < 16; i++) { x.fillStyle = `rgba(40,90,50,${rnd(0.3, 0.6)})`; const tx = rnd(0, W); x.fillRect(tx, 0, rnd(20, 60), 700); } for (let i = 0; i < 26; i++) clump(x, rnd(-50, W + 50), rnd(80, 300), rnd(70, 120), '#3a7a44', '#6aa860', 22); canopy(x, 560, 60, '#3a7a40', 40, 80); rays(x, 820, -50, '#f0ffb0', 11, 0.16, 1.5); },
    mid(x) { for (const [cx, w] of [[100, 130], [360, 60], [1240, 70], [1500, 150]]) { x.fillStyle = lin(x, cx - w / 2, 0, cx + w / 2, 0, '#1e2a14', '#4a4a2a', '#1a2010'); x.beginPath(); x.moveTo(cx - w, 680); x.quadraticCurveTo(cx - w / 2, 600, cx - w / 2, 400); x.lineTo(cx - w / 2.4, 0); x.lineTo(cx + w / 2.4, 0); x.lineTo(cx + w / 2, 400); x.quadraticCurveTo(cx + w / 2, 600, cx + w, 680); x.fill(); }
      x.fillStyle = '#14381a'; x.fillRect(0, 0, W, 50); for (let i = 0; i < 30; i++) mass(x, rnd(-50, W + 50), rnd(-20, 120), rnd(80, 130), '#12341a', '#4a8a34');
      for (let i = 0; i < 14; i++) { const vx = rnd(0, W), L = rnd(200, 460); curve(x, [vx, 80, vx + 20, L * 0.6, vx - 6, L], '#2a5a20', 4); for (let k = 1; k < 6; k++) leaf(x, vx + 8, 80 + ((L - 80) * k) / 6, k % 2 ? 0.5 : 2.6, 26, 9, '#4a8a30'); }
      for (let i = 0; i < 12; i++) bush(x, i * 150 + rnd(-30, 30), 680, rnd(110, 190), mix('#2a6a2a', '#4a8a30', rnd()));
      for (let i = 0; i < 16; i++) { const fx = rnd(0, W), fy = rnd(560, 660); for (let k = 0; k < 5; k++) { circ(x, fx + Math.cos(k * 1.26) * 8, fy + Math.sin(k * 1.26) * 8, 7); x.fillStyle = i % 2 ? '#ff5a4a' : '#ffa02a'; x.fill(); } circ(x, fx, fy, 4); x.fillStyle = '#ffe060'; x.fill(); }
      glow(x, 800, 560, 420, '#e0ff90', 0.25); },
    near(x) { floor(x, 660, '#5a6a2a', '#1e2410'); speckle(x, 660, H, 500, '#c8d080', 0.16, 5); for (let i = 0; i < 50; i++) leaf(x, rnd(0, W), rnd(680, 890), rnd(0, 3), rnd(14, 30), 7, ['#8a6a2a', '#a8842a', '#6a7a2a'][i % 3]); ell(x, 800, 740, 520, 70); x.fillStyle = rad(x, 800, 740, 10, 520, 'rgba(240,255,170,0.28)', 'rgba(240,255,170,0)'); x.fill(); },
    fore(x) { frame(x, '#0a1e0c'); },
  },
  temple: { tint: '#ffd890', fx: 'dust', grade: '#e0a040', music: 'dread',
    far(x) { x.fillStyle = lin(x, 0, 0, 0, H, '#1a1410', '#5a4024', '#2a1c10'); x.fillRect(0, 0, W, H);
      for (let j = 0; j < 12; j++) for (let i = 0; i < 17; i++) { x.fillStyle = `rgba(${150 + rnd(0, 60)},${110 + rnd(0, 40)},60,${rnd(0.08, 0.22)})`; x.fillRect(i * 100 + (j % 2) * 50 - 50, j * 56, 96, 52); }
      // great cat idol
      const stone = lin(x, 640, 0, 960, 0, '#b8945a', '#8a6a3a', '#4a3418'); x.fillStyle = stone;
      blob(x, [620, 640, 650, 480, 720, 340, 880, 340, 950, 480, 980, 640]); x.fill();
      poly(x, [700, 250, 705, 105, 800, 190]); x.fill(); poly(x, [900, 250, 895, 105, 800, 190]); x.fill();
      blob(x, [690, 280, 710, 190, 800, 165, 890, 190, 910, 280, 860, 350, 800, 370, 740, 350]); x.fill();
      x.fillStyle = 'rgba(40,24,10,0.45)'; poly(x, [718, 215, 720, 140, 765, 185]); x.fill(); poly(x, [882, 215, 880, 140, 835, 185]); x.fill(); poly(x, [785, 300, 815, 300, 800, 318]); x.fill();
      x.fillRect(745, 440, 8, 200); x.fillRect(847, 440, 8, 200);
      for (let k = 0; k < 3; k++) { x.beginPath(); x.ellipse(800, 345, 70 + k * 16, 40 + k * 18, 0, 0.1 * Math.PI, 0.9 * Math.PI); x.strokeStyle = k % 2 ? '#2a8a8a' : '#e0b048'; x.lineWidth = 14; x.stroke(); }
      for (const d of [-1, 1]) { glow(x, 800 + d * 42, 265, 60, '#30ffd0', 0.8); ell(x, 800 + d * 42, 265, 22, 11, d * -0.3); x.fillStyle = '#a0ffe8'; x.fill(); }
      for (let i = 0; i < 30; i++) { x.strokeStyle = 'rgba(230,190,110,0.25)'; x.lineWidth = 3; const gx = (i % 2 ? 1000 : 380) + ((i >> 1) % 3) * 70, gy = 120 + Math.floor(i / 6) * 80; x.strokeRect(gx, gy, 40, 50); circ(x, gx + 20, gy + 20, 9); x.stroke(); }
      rays(x, 800, -100, '#ffe0a0', 7, 0.16, 0.9); },
    mid(x) { for (const cx of [120, 400, 1200, 1480]) { column(x, cx, 80, 660, 90, '#a8844a'); for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(40,110,110,0.5)'; x.fillRect(cx - 45, 180 + k * 70, 90, 12); } }
      x.fillStyle = '#3a2a18'; x.fillRect(0, 0, W, 90); x.fillStyle = '#c8a050'; for (let i = 0; i < 40; i++) { poly(x, [i * 40, 90, i * 40 + 20, 110, i * 40 + 40, 90]); x.fill(); }
      for (let i = 0; i < 8; i++) { const vx = rnd(0, W); curve(x, [vx, 80, vx + 30, 200, vx, rnd(250, 400)], '#3a5a2a', 6); }
      for (let k = 0; k < 4; k++) { x.fillStyle = mix('#6a5030', '#2a1c10', k / 5); x.fillRect(560 - k * 40, 560 + k * 24, 480 + k * 80, 26); }
      for (const cx of [560, 1040]) { x.fillStyle = '#2a1c10'; x.fillRect(cx - 8, 520, 16, 130); poly(x, [cx - 36, 500, cx + 36, 500, cx + 20, 528, cx - 20, 528]); x.fillStyle = '#c89030'; x.fill(); } },
    near(x) { floor(x, 650, '#7a6038', '#241a10'); persp(x, 650, '#1a1008', 0.35, 14, 6); speckle(x, 650, H, 200, '#ffe0a0', 0.1); },
    fore(x) { frame(x, '#0c0804', 'side'); for (let i = 0; i < 5; i++) leaf(x, -20, -10, 0.3 + i * 0.3, 260, 50, '#0c1408'); },
    live(x, t) { for (const cx of [560, 1040]) fire(x, cx, 500, 1, t + cx); },
  },
  ballroom: { tint: '#ff9090', fx: 'embers', grade: '#ff3050', music: 'dread',
    far(x) { x.fillStyle = lin(x, 0, 0, 0, 660, '#1a0410', '#5a0c24', '#2a0614'); x.fillRect(0, 0, W, H);
      for (let i = 0; i < 40; i++) { x.fillStyle = 'rgba(255,180,120,0.04)'; x.fillRect(i * 40, 0, 20, 660); }
      for (let i = 0; i < 5; i++) { const cx = 160 + i * 320; arch(x, cx, 560, 170, 400, lin(x, 0, 160, 0, 560, '#ffb040', '#e8401a', '#6a0a1a')); x.save(); x.beginPath(); x.rect(cx - 85, 300, 170, 260); x.clip(); ridge(x, 560, 140, 'rgba(58,10,20,0.7)', 6, 600); x.restore(); glow(x, cx, 380, 200, '#ff5020', 0.35); x.strokeStyle = '#e8b850'; x.lineWidth = 6; x.beginPath(); x.moveTo(cx - 85, 560); x.lineTo(cx - 85, 245); x.arc(cx, 245, 85, Math.PI, 0); x.lineTo(cx + 85, 560); x.moveTo(cx, 160); x.lineTo(cx, 560); x.moveTo(cx - 85, 330); x.lineTo(cx + 85, 330); x.stroke(); } },
    mid(x) { x.fillStyle = '#1a0410';
      for (let i = 0; i < 6; i++) { const cx = i * 320; for (const d of [-1, 1]) { x.beginPath(); x.moveTo(cx, 60); x.lineTo(cx + d * 110, 60); x.quadraticCurveTo(cx + d * 90, 300, cx + d * 30, 420); x.quadraticCurveTo(cx + d * 70, 560, cx + d * 80, 660); x.lineTo(cx, 660); x.fillStyle = lin(x, cx, 0, cx + d * 100, 0, '#4a0a1e', '#a01a3a'); x.fill(); } column(x, cx, 60, 660, 40, '#3a1420'); circ(x, cx, 420, 12); x.fillStyle = '#e8b850'; x.fill(); }
      x.fillStyle = '#6a0c28'; for (let i = 0; i < 10; i++) { x.beginPath(); x.ellipse(i * 160 + 80, 50, 90, 70, 0, 0, Math.PI); x.fill(); } x.fillRect(0, 0, W, 50); x.fillStyle = '#e8b850'; x.fillRect(0, 46, W, 5); },
    near(x) { floor(x, 650, '#3a0c1c', '#0e0208'); for (let j = 0; j < 7; j++) for (let i = -20; i < 20; i++) { if ((i + j) & 1) continue; const y0 = 650 + 250 * (j / 7) ** 1.6, y1 = 650 + 250 * ((j + 1) / 7) ** 1.6, k0 = 70 + (y0 - 650) * 0.6, k1 = 70 + (y1 - 650) * 0.6; poly(x, [800 + i * k0, y0, 800 + (i + 1) * k0, y0, 800 + (i + 1) * k1, y1, 800 + i * k1, y1]); x.fillStyle = 'rgba(255,120,100,0.10)'; x.fill(); } for (let i = 0; i < 5; i++) { x.fillStyle = lin(x, 0, 650, 0, 850, 'rgba(255,120,50,0.3)', 'rgba(255,120,50,0)'); x.fillRect(90 + i * 320, 650, 140, 200); } },
    fore(x) { frame(x, '#0a0006', 'side'); },
    live(x, t) { for (const cx of [480, 1120]) { const sw = Math.sin(t + cx) * 6; x.save(); x.translate(cx + sw, 0); line(x, [0, 40, 0, 170], '#c8a050', 3); for (let r = 0; r < 3; r++) { const w = 110 - r * 32, y = 230 - r * 34; x.strokeStyle = '#e8b850'; x.lineWidth = 4; x.beginPath(); x.ellipse(0, y, w, 16, 0, 0, Math.PI); x.stroke(); for (let k = -2; k <= 2; k++) { const px = (k / 2) * w; x.fillStyle = '#fff0d8'; x.fillRect(px - 3, y - 16, 6, 18); glow(x, px, y - 22, 22, '#ffa040', 0.9); } } glow(x, 0, 210, 200, '#ff8040', 0.3); x.restore(); } },
  },
  abyss: { tint: '#ff9050', fx: 'embers', grade: '#ff5a20', music: 'dread',
    far(x) { sky(x, '#0e0406', '#4a1008', '#e8501a'); for (let i = 0; i < 8; i++) cloud(x, rnd(0, W), rnd(80, 300), rnd(1.5, 3), '#1a0808', 0.5); ridge(x, 520, 300, '#3a100c', 2.5); glow(x, 800, 560, 600, '#ff4a10', 0.5); ridge(x, 600, 200, '#240a08', 3.2);
      x.strokeStyle = '#ff7a20'; x.lineWidth = 5; x.shadowColor = '#ff5010'; x.shadowBlur = 20; for (let i = 0; i < 6; i++) { let px = rnd(100, 1500), py = rnd(500, 540); x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 8; k++) { px += rnd(-20, 20); py += 30; x.lineTo(px, py); } x.stroke(); } x.shadowBlur = 0; },
    mid(x) { x.fillStyle = lin(x, 0, 590, 0, 680, 'rgba(255,90,20,0)', '#ff8a20', '#ffcf50'); x.fillRect(0, 590, W, 100); for (let i = 0; i < 40; i++) { ell(x, rnd(0, W), rnd(625, 665), rnd(20, 70), rnd(3, 7)); x.fillStyle = 'rgba(120,30,10,0.5)'; x.fill(); }
      for (let i = 0; i < 12; i++) { const cx = rnd(0, W), h = rnd(150, 520) * (Math.abs(cx - 800) / 800 + 0.2), w = rnd(50, 110); poly(x, [cx - w, 680, cx - w * 0.3, 680 - h * 0.7, cx, 680 - h, cx + w * 0.4, 680 - h * 0.6, cx + w, 680]); x.fillStyle = lin(x, cx - w, 0, cx + w, 0, '#120808', '#3a1c18'); x.fill(); line(x, [cx + w * 0.4, 680 - h * 0.6, cx + w, 680], 'rgba(255,120,40,0.6)', 3); }
      for (let i = 0; i < 16; i++) { const cx = rnd(0, W), h = rnd(60, 220); poly(x, [cx - 50, 0, cx, h, cx + 50, 0]); x.fillStyle = '#120808'; x.fill(); } },
    near(x) { x.beginPath(); x.moveTo(0, 668); for (let i = 0; i <= 16; i++) x.lineTo(i * 100, 660 + rnd(-8, 10)); x.lineTo(W, H); x.lineTo(0, H); x.fillStyle = lin(x, 0, 660, 0, H, '#4a2c24', '#120a0a'); x.fill(); speckle(x, 670, H, 600, '#c8a890', 0.14, 4);
      x.strokeStyle = '#ff6a1a'; x.shadowColor = '#ff5010'; x.shadowBlur = 12; x.lineWidth = 3; for (let i = 0; i < 9; i++) { let px = rnd(0, W), py = rnd(700, 880); x.beginPath(); x.moveTo(px, py); for (let k = 0; k < 6; k++) { px += rnd(10, 40); py += rnd(-10, 10); x.lineTo(px, py); } x.stroke(); } x.shadowBlur = 0; },
    fore(x) { x.fillStyle = '#080404'; poly(x, [0, H, 0, 600, 80, 700, 130, 780, 260, H]); x.fill(); poly(x, [W, H, W, 560, 1530, 690, 1470, 800, 1330, H]); x.fill(); },
    live(x, t) { glow(x, 800, 650, 500, '#ff5010', 0.18 + Math.sin(t * 2) * 0.06); },
  },
  casino: { tint: '#ffd870', fx: 'sparkle', grade: '#ffb030', music: 'night',
    far(x) { x.fillStyle = rad(x, 800, 400, 50, 900, '#7a1a4a', '#2a0a2a', '#0e0414'); x.fillRect(0, 0, W, H); x.save(); x.translate(800, 420); for (let i = 0; i < 24; i++) { x.rotate(TAU / 24); poly(x, [0, 0, 1400, -90, 1400, 90]); x.fillStyle = i % 2 ? 'rgba(255,200,80,0.07)' : 'rgba(255,60,160,0.06)'; x.fill(); } x.restore();
      for (let r = 0; r < 4; r++) { x.strokeStyle = `rgba(255,210,100,${0.5 - r * 0.1})`; x.lineWidth = 6; x.beginPath(); x.arc(800, 460, 200 + r * 50, Math.PI, 0); x.stroke(); }
      x.font = '120px Shrikhand, Georgia, serif'; x.textAlign = 'center'; x.shadowColor = '#ffb020'; x.shadowBlur = 40; x.fillStyle = '#ffd860'; x.fillText('9 LIVES', 800, 420, 560); x.shadowBlur = 0; x.lineWidth = 4; x.strokeStyle = '#a8501a'; x.strokeText('9 LIVES', 800, 420, 560); },
    mid(x) { for (let i = 0; i < 8; i++) { if (i === 3 || i === 4) continue; const cx = 100 + i * 200, c = ['#e83a5a', '#3a8ae8', '#e8a020', '#a04ae8'][i % 4]; rr(x, cx - 60, 400, 120, 260, 16); x.fillStyle = lin(x, cx - 60, 0, cx + 60, 0, dark(c, 0.5), c, dark(c, 0.5)); x.fill(); x.beginPath(); x.arc(cx, 410, 60, Math.PI, 0); x.fillStyle = lite(c, 0.2); x.fill(); glow(x, cx, 380, 70, c, 0.6);
        x.fillStyle = '#fff8e8'; x.fillRect(cx - 44, 450, 88, 60); x.fillStyle = '#c81a2a'; x.font = 'bold 40px Georgia'; x.textAlign = 'center'; for (let k = 0; k < 3; k++) x.fillText('79$'[(i + k) % 3], cx - 28 + k * 28, 494); x.fillStyle = '#1a0a14'; x.fillRect(cx - 40, 540, 80, 16); line(x, [cx + 60, 520, cx + 80, 520, cx + 80, 450], '#ccc', 6); circ(x, cx + 80, 446, 10); x.fillStyle = '#f33'; x.fill(); }
      rr(x, 560, 540, 480, 120, 30); x.fillStyle = '#5a2a14'; x.fill(); rr(x, 580, 552, 440, 60, 24); x.fillStyle = '#1a7a4a'; x.fill();
      for (let i = 0; i < 14; i++) { const cx = rnd(620, 980), n = 2 + ((i * 7) % 5); for (let k = 0; k < n; k++) { ell(x, cx, 590 - k * 6, 14, 6); x.fillStyle = ['#e83a3a', '#f8f8f8', '#3a6ae8', '#222'][(i + 0) % 4]; x.fill(); } } },
    near(x) { floor(x, 655, '#6a1434', '#1e0614'); x.strokeStyle = 'rgba(255,200,90,0.22)'; x.lineWidth = 3; for (let i = -10; i < 30; i++) { x.beginPath(); x.moveTo(i * 90, 655); x.lineTo(i * 90 + 400, H); x.moveTo(i * 90, 655); x.lineTo(i * 90 - 400, H); x.stroke(); } },
    fore(x) { frame(x, '#0a0210', 'side'); },
    live(x, t) { for (let i = 0; i < 28; i++) { const a = Math.PI + (i / 27) * Math.PI, on = (i + Math.floor(t * 8)) % 3 === 0; const px = 800 + Math.cos(a) * 350, py = 460 + Math.sin(a) * 350; circ(x, px, py, 7); x.fillStyle = on ? '#fff4c0' : '#8a5a2a'; x.fill(); if (on) glow(x, px, py, 26, '#ffc040', 0.8); } },
  },
  throne: { tint: '#ffb050', fx: 'embers', grade: '#ff6a20', music: 'dread',
    far(x) { sky(x, '#0a0410', '#3a0c2a', '#c8401a', '#ffb040'); stars(x, 120, 350, '#ffd8c0');
      // eclipse
      glow(x, 800, 300, 520, '#ff6a1a', 0.7); rays(x, 800, 300, '#ffa040', 18, 0.14, TAU, 0); circ(x, 800, 300, 170); x.fillStyle = '#ffd890'; x.fill(); circ(x, 800, 300, 160); x.fillStyle = '#12060e'; x.fill();
      for (const d of [-1, 1]) { x.beginPath(); x.moveTo(800 + d * 110, 290); x.quadraticCurveTo(800 + d * 60, 250, 800 + d * 20, 300); x.quadraticCurveTo(800 + d * 70, 320, 800 + d * 110, 290); x.fillStyle = '#ffb030'; x.fill(); x.fillStyle = '#12060e'; x.fillRect(800 + d * 64 - 4, 272, 8, 36); glow(x, 800 + d * 64, 292, 70, '#ff9010', 0.7); }
      ridge(x, 640, 260, '#1e0a1a', 2.4); },
    mid(x) { for (let i = 0; i < 4; i++) for (const d of [-1, 1]) { const cx = 800 + d * (330 + i * 150), h = 300 + i * 90; poly(x, [cx - 40, 670, cx - 30, 670 - h, cx, 640 - h - 40, cx + 30, 670 - h, cx + 40, 670]); x.fillStyle = lin(x, cx - 40, 0, cx + 40, 0, '#120810', '#3a1a2a', '#120810'); x.fill(); x.strokeStyle = '#ff9a30'; x.lineWidth = 4; for (let k = 0; k < 4; k++) { x.beginPath(); x.moveTo(cx - 30, 640 - h + 60 + k * 60); x.lineTo(cx + 10, 660 - h + 80 + k * 60); x.stroke(); } }
      // throne
      poly(x, [640, 660, 660, 420, 720, 470, 800, 380, 880, 470, 940, 420, 960, 660]); x.fillStyle = lin(x, 0, 380, 0, 660, '#e8a830', '#6a2a10'); x.fill(); poly(x, [700, 660, 710, 500, 800, 450, 890, 500, 900, 660]); x.fillStyle = '#5a0c1a'; x.fill();
      for (let k = 0; k < 3; k++) { x.fillStyle = mix('#4a2030', '#1a0a14', k / 3); x.fillRect(600 - k * 60, 620 + k * 16, 400 + k * 120, 18); } },
    near(x) { floor(x, 664, '#3a1626', '#0c040a'); persp(x, 664, '#ff9a40', 0.22, 14, 6); poly(x, [740, 664, 860, 664, 1100, H, 500, H]); x.fillStyle = lin(x, 0, 664, 0, H, 'rgba(200,30,40,0.8)', 'rgba(90,10,20,0.8)'); x.fill(); },
    fore(x) { frame(x, '#050106', 'side'); x.fillStyle = '#050106'; for (const d of [0, 1]) { x.save(); if (d) { x.translate(W, 0); x.scale(-1, 1); } for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(0, 80 + i * 90); x.quadraticCurveTo(160, 100 + i * 90, 230 - i * 40, 200 + i * 100); x.quadraticCurveTo(120, 150 + i * 90, 0, 150 + i * 90); x.fill(); } x.restore(); } },
    live(x, t) { glow(x, 800, 300, 300 + Math.sin(t * 1.5) * 30, '#ff7020', 0.25); },
  },
};

function fire(x, cx, cy, s, t) {
  glow(x, cx, cy - 20 * s, 130 * s, '#ff7a20', 0.55 + Math.sin(t * 9) * 0.08);
  for (let i = 0; i < 3; i++) { const h = (54 - i * 14) * s * (1 + Math.sin(t * 11 + i * 2) * 0.15), w = (26 - i * 7) * s, sway = Math.sin(t * 7 + i) * 6 * s; x.beginPath(); x.moveTo(cx - w, cy); x.quadraticCurveTo(cx - w, cy - h * 0.6, cx + sway, cy - h); x.quadraticCurveTo(cx + w, cy - h * 0.6, cx + w, cy); x.fillStyle = ['#ff5a1a', '#ffa02a', '#fff0a0'][i]; x.fill(); }
}

// Extra stages reuse a painter with its hues turned.
export const VARIANTS = { tower: { base: 'temple', hue: 170 }, raid: { base: 'abyss', hue: 260 } };

const built = new Map();
export function sceneDef(id) { return SCENES[VARIANTS[id]?.base ?? id] ?? SCENES.bazaar; }
export function getScene(id, q = 1) {
  const key = id + q; let s = built.get(key); if (s) return s;
  const def = sceneDef(id), v = VARIANTS[id];
  const layer = (fn, i) => { const c = mk(W * q, H * q), x = c.getContext('2d'); x.scale(q, q); R.set(1000 + i * 77 + id.length * 13 + (VARIANTS[id]?.base ?? id).charCodeAt(1)); fn(x); if (!v) return c; const o = mk(W * q, H * q), y = o.getContext('2d'); if ('filter' in y) { y.filter = `hue-rotate(${v.hue}deg)`; y.drawImage(c, 0, 0); return o; } y.drawImage(c, 0, 0); y.globalCompositeOperation = 'source-atop'; y.fillStyle = `hsla(${v.hue + 20},80%,50%,0.3)`; y.fillRect(0, 0, o.width, o.height); return o; };
  s = { def, far: layer(def.far, 1), mid: layer(def.mid, 2), near: layer(def.near, 3), fore: layer(def.fore, 4) };
  if (built.size > 5) built.delete(built.keys().next().value);
  built.set(key, s); return s;
}
export function clearScenes() { built.clear(); }
