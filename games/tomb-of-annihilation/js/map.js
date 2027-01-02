// An inked chart of the peninsula, drawn for this game.
import { rng, fbm, noise } from './util.js';

// The window of map space shown.
export const VIEW = { x0: 8, y0: 10, x1: 84, y1: 90 };
const COAST = [[41, 15], [47, 16], [50, 21], [53, 23], [56, 19], [57, 13], [62, 15], [66, 17], [73, 19], [71, 23], [72, 27], [69, 30], [70, 33], [68, 35], [73, 38], [74, 42], [72, 46], [70, 49], [74, 49.5], [80, 50], [90, 53], [90, 95], [74, 95], [72, 88], [70, 83], [66, 79], [61, 80], [60, 84], [64, 86], [62, 89], [55, 87], [50, 82], [49, 77], [44, 75], [40, 77], [34, 76], [27, 75], [24, 72], [25, 68], [22, 66], [19, 70], [14, 68], [12, 63], [15, 57], [19, 52], [18, 50], [14, 51], [11, 47], [12, 42], [17, 40], [18, 35], [24, 30], [31, 27], [38, 25], [42, 21]];
const RIVERS = [[[52, 24], [50, 29], [47, 33], [43, 37], [43, 42], [46, 46], [48, 49]], [[57, 34], [56, 40], [52, 45], [49, 48]], [[68, 35], [63, 38], [60, 44], [58, 49], [57, 55]], [[18, 50], [26, 48], [33, 47], [40, 45]], [[66, 79], [64, 72], [60, 66]]];
const RANGES = [[20, 36, 34, 28], [60, 44, 66, 48], [52, 56, 62, 58], [66, 60, 84, 62], [44, 64, 58, 70], [22, 56, 32, 64], [48, 62, 54, 72]];

function inside(x, y) {
  let c = false;
  for (let i = 0, j = COAST.length - 1; i < COAST.length; j = i++) { const [xi, yi] = COAST[i], [xj, yj] = COAST[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) c = !c; }
  return c;
}
const segD = (x, y, [ax, ay, bx, by]) => { const dx = bx - ax, dy = by - ay, t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy))); return Math.hypot(x - ax - dx * t, y - ay - dy * t); };

let cache = null;
export function chart() {
  if (cache) return cache;
  const W = 760, H = 800, c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d'), sx = W / (VIEW.x1 - VIEW.x0), sy = H / (VIEW.y1 - VIEW.y0);
  const X = x => (x - VIEW.x0) * sx, Y = y => (y - VIEW.y0) * sy;
  // land mask
  const N = 200, M = 210, mask = new Float32Array(N * M);
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const x = VIEW.x0 + i / N * (VIEW.x1 - VIEW.x0), y = VIEW.y0 + j / M * (VIEW.y1 - VIEW.y0);
    const wx = x + (fbm(x * 0.25, y * 0.25, 3, 3) - 0.5) * 5, wy = y + (fbm(x * 0.25, y * 0.25, 9, 3) - 0.5) * 5;
    mask[j * N + i] = inside(wx, wy) ? 1 : 0;
  }
  const blur = (src, r) => { const o = new Float32Array(src.length), t = new Float32Array(src.length);
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { let s = 0; for (let k = -r; k <= r; k++) s += src[j * N + Math.min(N - 1, Math.max(0, i + k))]; t[j * N + i] = s / (2 * r + 1); }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { let s = 0; for (let k = -r; k <= r; k++) s += t[Math.min(M - 1, Math.max(0, j + k)) * N + i]; o[j * N + i] = s / (2 * r + 1); }
    return o; };
  const soft = blur(blur(mask, 1), 1), wide = blur(blur(mask, 5), 5);
  const lo = document.createElement('canvas'); lo.width = N; lo.height = M; const lg = lo.getContext('2d'), im = lg.createImageData(N, M);
  for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) {
    const k = j * N + i, x = VIEW.x0 + i / N * (VIEW.x1 - VIEW.x0), y = VIEW.y0 + j / M * (VIEW.y1 - VIEW.y0), n = fbm(x * 0.15, y * 0.15, 5, 4), f = noise(x * 2, y * 2, 1);
    let r, gg, b;
    if (soft[k] > 0.5) {
      const mtn = Math.min(...RANGES.map(s => segD(x, y, s))), fire = Math.hypot(x - 30, y - 64) < 9 || Math.hypot(x - 56, y - 58) < 5;
      r = 150 + n * 50; gg = 150 + n * 40; b = 96 + n * 30;
      if (mtn < 4 + n * 3) { const m = 1 - mtn / (4 + n * 3); r += (fire ? 40 : 20) * m; gg -= (fire ? 30 : 5) * m; b += (fire ? -10 : 15) * m; }
      if (Math.hypot(x - 46, y - 45) < 6) { r -= 15; gg += 5; b += 10; }
      const edge = Math.max(0, 1 - (wide[k] - 0.5) * 5); r += edge * 50; gg += edge * 40; b += edge * 30;
    } else {
      const sh = wide[k] * 2; r = 70 + sh * 70 + n * 15; gg = 112 + sh * 60 + n * 15; b = 112 + sh * 40 + n * 10;
      if (Math.abs(((wide[k] * 14) % 1) - 0.5) < 0.06 && wide[k] > 0.05) { r -= 18; gg -= 18; b -= 14; }
    }
    const ink = Math.abs(soft[k] - 0.5) < 0.16 ? 0.55 : 1, v = (0.94 + f * 0.1) * ink;
    im.data[k * 4] = r * v; im.data[k * 4 + 1] = gg * v; im.data[k * 4 + 2] = b * v; im.data[k * 4 + 3] = 255;
  }
  lg.putImageData(im, 0, 0); g.imageSmoothingQuality = 'high'; g.drawImage(lo, 0, 0, W, H);
  const land = (x, y) => { const i = Math.floor((x - VIEW.x0) / (VIEW.x1 - VIEW.x0) * N), j = Math.floor((y - VIEW.y0) / (VIEW.y1 - VIEW.y0) * M); return wide[j * N + i] > 0.8; };
  // rivers
  g.lineCap = g.lineJoin = 'round';
  for (const rv of RIVERS) {
    g.strokeStyle = 'rgba(60,105,115,.85)'; g.lineWidth = 2.6; g.beginPath();
    for (let i = 0; i < rv.length - 1; i++) for (let s = 0; s <= 8; s++) { const t = s / 8, x = rv[i][0] + (rv[i + 1][0] - rv[i][0]) * t, y = rv[i][1] + (rv[i + 1][1] - rv[i][1]) * t, w = Math.sin(t * Math.PI) * (noise(x, y, i) - 0.5) * 3; g.lineTo(X(x + w), Y(y + w * 0.5)); }
    g.stroke();
  }
  g.fillStyle = 'rgba(70,120,125,.9)'; g.beginPath(); g.ellipse(X(58), Y(56), 22, 11, 0.4, 0, 7); g.fill();
  // trees and peaks, back to front
  const r = rng(11), marks = [];
  for (let i = 0; i < 1500; i++) { const x = r.range(VIEW.x0, VIEW.x1), y = r.range(VIEW.y0, VIEW.y1); if (!land(x, y)) continue; const m = Math.min(...RANGES.map(s => segD(x, y, s))); if (m < 2.5 ? r() < 0.6 : r() < 0.55) marks.push([x, y, m < 2.5]); }
  marks.sort((a, b) => a[1] - b[1]);
  for (const [x, y, peak] of marks) {
    const px = X(x), py = Y(y);
    if (peak) { const s = r.range(7, 13), fire = Math.hypot(x - 30, y - 64) < 9; g.fillStyle = fire ? '#7a5a48' : '#a89478'; g.strokeStyle = 'rgba(60,40,25,.8)'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(px - s, py); g.lineTo(px, py - s * 1.3); g.lineTo(px + s, py); g.closePath(); g.fill(); g.stroke(); g.fillStyle = 'rgba(60,40,25,.35)'; g.beginPath(); g.moveTo(px, py - s * 1.3); g.lineTo(px + s, py); g.lineTo(px + s * 0.1, py); g.fill(); if (fire && r() < 0.3) { g.fillStyle = '#e0602a'; g.beginPath(); g.arc(px, py - s * 1.2, 2.5, 0, 7); g.fill(); } }
    else { const s = r.range(3, 5.5); g.fillStyle = `rgba(${70 + r() * 30},${100 + r() * 30},${55 + r() * 20},.75)`; g.strokeStyle = 'rgba(40,55,25,.5)'; g.lineWidth = 1; g.beginPath(); g.arc(px, py, s, 0, 7); g.fill(); g.stroke(); }
  }
  // waves and a compass rose
  g.strokeStyle = 'rgba(230,240,230,.35)'; g.lineWidth = 1.2;
  for (let i = 0; i < 70; i++) { const x = r.range(VIEW.x0, VIEW.x1), y = r.range(VIEW.y0, VIEW.y1); if (inside(x, y) || inside(x + 3, y) || inside(x - 3, y) || inside(x, y + 3) || inside(x, y - 3)) continue; g.beginPath(); g.arc(X(x), Y(y), 5, 3.6, 5.8); g.arc(X(x) + 9, Y(y), 5, 3.6, 5.8); g.stroke(); }
  const cx = X(18), cy = Y(80);
  for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4, l = i % 2 ? 22 : 40; g.fillStyle = i % 2 ? '#5a4630' : '#3a2a1a'; g.beginPath(); g.moveTo(cx + Math.sin(a) * l, cy - Math.cos(a) * l); g.lineTo(cx + Math.sin(a + 0.8) * 8, cy - Math.cos(a + 0.8) * 8); g.lineTo(cx + Math.sin(a - 0.8) * 8, cy - Math.cos(a - 0.8) * 8); g.fill(); }
  g.strokeStyle = '#3a2a1a'; g.beginPath(); g.arc(cx, cy, 28, 0, 7); g.stroke();
  g.fillStyle = 'rgba(50,35,20,.75)'; g.textAlign = 'center';
  g.font = 'italic 600 30px Display, Georgia, serif'; g.fillText('Chult', X(28), Y(20));
  g.font = 'italic 17px Display, Georgia, serif'; g.fillStyle = 'rgba(240,240,225,.7)';
  g.fillText('Shining Sea', X(77), Y(30)); g.fillText('Great Sea', X(36), Y(86)); g.fillText('N', cx, cy - 46);
  // aged paper
  const vg = g.createRadialGradient(W / 2, H / 2, H * 0.3, W / 2, H / 2, H * 0.75); vg.addColorStop(0, 'rgba(60,35,10,0)'); vg.addColorStop(1, 'rgba(60,35,10,.55)'); g.fillStyle = vg; g.fillRect(0, 0, W, H);
  g.strokeStyle = '#3a2a1a'; g.lineWidth = 4; g.strokeRect(6, 6, W - 12, H - 12); g.lineWidth = 1; g.strokeRect(12, 12, W - 24, H - 24);
  return (cache = c);
}
export const onChart = p => [(p.x - VIEW.x0) / (VIEW.x1 - VIEW.x0) * 100, (p.y - VIEW.y0) / (VIEW.y1 - VIEW.y0) * 100];
