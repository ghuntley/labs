// Orbital and surface imagery for the search scenes, painted on a 2D canvas.
import { image } from './gfx/assets.js';
import { rng } from '../core/util.js';
import { MORSE } from '../core/puzzle.js';

const W = 1024, H = 768; let grey;

function ground(g, imgs, R, o = {}) {
  const { sand, gravel, macro } = imgs;
  g.fillStyle = '#7a4a30'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) g.drawImage(sand, i * 512, j * 512, 512, 512);
  g.globalAlpha = 0.45; g.drawImage(gravel, 0, 0, W, W); g.globalAlpha = 1;
  if (!grey) { const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d'); x.drawImage(macro, 0, 0, 256, 256); const d = x.getImageData(0, 0, 256, 256); for (let i = 0; i < d.data.length; i += 4) { const v = d.data[i] * 0.5 + d.data[i + 1] * 0.5; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; } x.putImageData(d, 0, 0); grey = c; }
  g.globalCompositeOperation = 'soft-light'; g.globalAlpha = 0.9; g.drawImage(grey, R() * 80, R() * 80, 170, 128, 0, 0, W, H); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over';
  // dunes
  g.lineWidth = 3;
  for (let i = 0; i < (o.dunes ?? 40); i++) {
    const x = R() * W, y = R() * H, l = 60 + R() * 160;
    for (const [c, d] of [['rgba(255,220,180,.10)', 0], ['rgba(30,10,0,.14)', 5]]) { g.strokeStyle = c; g.beginPath(); g.moveTo(x, y + d); g.quadraticCurveTo(x + l / 2, y - 18 + d, x + l, y + 10 + d); g.stroke(); }
  }
  for (let i = 0; i < (o.craters ?? 7); i++) {
    const x = R() * W, y = R() * H, r = 10 + R() * 45;
    const gr = g.createRadialGradient(x + r * 0.3, y + r * 0.3, r * 0.1, x, y, r);
    gr.addColorStop(0, 'rgba(255,220,190,.10)'); gr.addColorStop(0.7, 'rgba(20,8,0,.22)'); gr.addColorStop(0.92, 'rgba(255,220,190,.18)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill();
  }
  for (let i = 0; i < 500; i++) { const x = R() * W, y = R() * H, r = R() * 2.5 + 0.5; g.fillStyle = 'rgba(20,8,2,.5)'; g.fillRect(x + r, y + r, r * 1.6, r); g.fillStyle = 'rgba(230,190,160,.5)'; g.fillRect(x, y, r, r); }
}
const at = (b, i) => [b.items[i].x * W, b.items[i].y * H];
function shadowed(g, x, y, a, len, draw) {
  g.save(); g.translate(x + len, y + len * 0.8); g.rotate(a); g.fillStyle = 'rgba(15,6,2,.6)'; g.filter = 'blur(2px)'; draw(true); g.restore();
  g.save(); g.translate(x, y); g.rotate(a); draw(false); g.restore();
}
const rect = (w, h, c, extra) => (s, g) => { if (!s) g.fillStyle = c; g.fillRect(-w / 2, -h / 2, w, h); if (!s && extra) extra(g); };
function obj(g, x, y, a, len, f) { shadowed(g, x, y, a, len, (s) => f(s, g)); }
const rover = (g, x, y, a, o = {}) => obj(g, x, y, a, o.side ? 10 : 7, (s, g) => {
  g.beginPath(); g.rect(-11, -20, 22, 40); if (!s) g.fillStyle = '#e8e2d8'; g.fill();
  if (s) return;
  g.fillStyle = '#222'; for (const i of [-1, 1]) for (const j of [-1, 1]) g.fillRect(i * 12 - 3, j * 12 - 5, 6, 10);
  if (o.side) { g.fillStyle = '#555'; g.fillRect(-11, -20, 12, 40); g.fillStyle = '#111'; for (const j of [-1, 1]) { g.beginPath(); g.arc(-5, j * 12, 5, 0, 7); g.fill(); } return; }
  g.fillStyle = '#1c2433'; g.fillRect(-8, -18, 16, 7);
  if (o.panels) { g.fillStyle = '#24365e'; g.fillRect(-8, -6, 16, 20); }
  if (o.balloon) { const gr = g.createRadialGradient(-3, 2, 1, 0, 5, 13); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#a89c90'); g.fillStyle = gr; g.beginPath(); g.ellipse(0, 5, 11, 12, 0, 0, 7); g.fill(); }
  if (o.flipped) { g.fillStyle = '#3a3a3a'; g.fillRect(-9, -18, 18, 36); g.fillStyle = '#777'; g.fillRect(-2, -16, 4, 32); }
});
const dome = (g, x, y, r, locks = true) => obj(g, x, y, 0, r * 0.35, (s, g) => {
  if (locks) for (let i = 0; i < 3; i++) { g.save(); g.rotate(i * 2.094 + 0.4); if (!s) g.fillStyle = '#cfc8bd'; g.fillRect(r * 0.8, -7, r * 0.5, 14); g.restore(); }
  g.beginPath(); g.arc(0, 0, r, 0, 7);
  if (!s) { const gr = g.createRadialGradient(-r * 0.4, -r * 0.4, 1, 0, 0, r); gr.addColorStop(0, '#fffaf0'); gr.addColorStop(1, '#8d8074'); g.fillStyle = gr; }
  g.fill();
  if (!s) { g.strokeStyle = 'rgba(90,70,60,.35)'; g.lineWidth = 1; for (let i = 0; i < 12; i++) { g.beginPath(); g.moveTo(0, 0); g.lineTo(Math.cos(i * 0.52) * r, Math.sin(i * 0.52) * r); g.stroke(); } }
});
function array(g, x, y, cols, rows, a = 0.2) {
  g.save(); g.translate(x, y); g.rotate(a);
  for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) { const px = (i - cols / 2) * 16, py = (j - rows / 2) * 13; g.fillStyle = 'rgba(0,0,0,.5)'; g.fillRect(px + 3, py + 3, 14, 9); g.fillStyle = '#16223f'; g.fillRect(px, py, 14, 9); g.fillStyle = 'rgba(140,170,255,.35)'; g.fillRect(px, py, 14, 2); }
  g.restore();
}
function tracks(g, pts, a = 0.28) {
  for (const o of [-6, 6]) { g.strokeStyle = `rgba(40,18,8,${a})`; g.lineWidth = 4; g.beginPath(); g.moveTo(pts[0] + o, pts[1]); g.bezierCurveTo(pts[2] + o, pts[3], pts[4] + o, pts[5], pts[6] + o, pts[7]); g.stroke(); }
}
function morse(g, x, y, text, R) {
  text.split(' ').forEach((w, row) => {
    let px = x; for (const ch of w) { for (const s of MORSE[ch]) { const n = s === '-' ? 3 : 1; for (let i = 0; i < n; i++) { g.fillStyle = '#1e0f08'; g.beginPath(); g.arc(px + i * 5 + R(), y + row * 22 + R() * 2, 3, 0, 7); g.fill(); } px += n * 5 + 5; } px += 9; }
  });
}
function finish(g, R, label) {
  // sensor look: desaturate, grain, vignette, graticule
  g.globalCompositeOperation = 'saturation'; g.fillStyle = 'rgba(128,128,128,.45)'; g.fillRect(0, 0, W, H); g.globalCompositeOperation = 'source-over';
  const d = g.getImageData(0, 0, W, H); for (let i = 0; i < d.data.length; i += 4) { const n = (R() - 0.5) * 22; d.data[i] += n; d.data[i + 1] += n; d.data[i + 2] += n; } g.putImageData(d, 0, 0);
  const v = g.createRadialGradient(W / 2, H / 2, H * 0.4, W / 2, H / 2, W * 0.7); v.addColorStop(0, 'rgba(0,0,0,0)'); v.addColorStop(1, 'rgba(0,0,0,.55)'); g.fillStyle = v; g.fillRect(0, 0, W, H);
  g.strokeStyle = 'rgba(160,220,255,.25)'; g.lineWidth = 1;
  for (let x = 128; x < W; x += 128) for (let y = 128; y < H; y += 128) { g.beginPath(); g.moveTo(x - 6, y); g.lineTo(x + 6, y); g.moveTo(x, y - 6); g.lineTo(x, y + 6); g.stroke(); }
  g.fillStyle = 'rgba(180,230,255,.85)'; g.font = '15px Mono, monospace'; g.fillText(label, 16, 26); g.fillText('N ↑', W - 50, 26);
}

const PAINT = {
  site1(g, b, I, R) {
    ground(g, I, R);
    const [hx, hy] = at(b, 0), [tx, ty] = at(b, 1), [sx, sy] = at(b, 2), [rx, ry] = at(b, 3);
    tracks(g, [rx, ry, rx + 100, ry + 100, 900, 700, 1100, 600]); tracks(g, [rx, ry, 700, 400, 800, 500, 1100, 420], 0.18);
    g.strokeStyle = 'rgba(30,12,5,.5)'; g.lineWidth = 2; g.beginPath(); g.moveTo(hx, hy); g.lineTo(sx, sy); g.moveTo(hx, hy); g.lineTo(tx, ty); g.stroke();
    array(g, sx, sy, 8, 6); dome(g, tx - 16, ty, 13, false); dome(g, tx + 16, ty + 6, 13, false); dome(g, hx, hy, 40);
    rover(g, rx - 16, ry, 0.3); rover(g, rx + 18, ry + 8, 0.5);
    obj(g, 250, 180, 0.7, 8, rect(50, 26, '#b9b0a4')); obj(g, 820, 560, 0, 10, (s, g) => { if (!s) g.fillStyle = '#c9a24a'; g.beginPath(); for (let i = 0; i < 8; i++) g.lineTo(Math.cos(i * 0.785) * 18, Math.sin(i * 0.785) * 18); g.fill(); });
    finish(g, R, 'SUPERSURVEYOR 3 · 31.2°N 28.5°W · FRAME 07/17');
  },
  site2(g, b, I, R) {
    ground(g, I, R);
    const [fx, fy] = at(b, 0), [tx, ty] = at(b, 1), [cx, cy] = at(b, 2), [ax, ay] = at(b, 3);
    const hx = ax - 48, hy = ay + 22;
    tracks(g, [tx, ty, 900, 600, 900, 300, 1100, 250]); tracks(g, [fx, fy, 500, 700, 200, 700, -50, 500], 0.2);
    array(g, 760, 220, 6, 4); dome(g, hx, hy, 52);
    g.strokeStyle = 'rgba(25,10,4,.7)'; g.lineWidth = 3; g.setLineDash([5, 4]); g.strokeRect(ax - 12, ay - 10, 24, 20); g.setLineDash([]);
    for (let i = 0; i < 4; i++) obj(g, ax + 20 + i * 9, ay + 18 + (i % 2) * 8, i, 3, rect(8, 6, '#cfcfcf'));
    const a = Math.atan2(ty - fy, tx - fx) + Math.PI / 2;
    rover(g, fx + 14, fy - 4, a, { panels: true }); rover(g, tx, ty, a, { balloon: true });
    obj(g, cx, cy, a, 6, rect(34, 28, '#e6dccb', (g) => { g.strokeStyle = '#c86a30'; g.lineWidth = 2; g.strokeRect(-12, -9, 24, 18); }));
    obj(g, fx - 12, fy + 10, 0, 9, (s, g) => { if (!s) g.fillStyle = '#fff'; g.beginPath(); g.arc(0, 0, 5, 0, 7); g.fill(); if (!s) { g.fillStyle = '#f80'; g.fillRect(-5, -1, 10, 2); } });
    for (let i = 0; i < 5; i++) obj(g, fx - 30 + R() * 20, fy - 30 + R() * 20, R() * 3, 3, rect(9, 7, '#ddd'));
    finish(g, R, 'ARES 3 SITE · 09:00 LOCAL · ENHANCED');
  },
  camp(g, b, I, R) {
    ground(g, I, R, { craters: 14 });
    const [x, y] = at(b, 0), [mx, my] = at(b, 1);
    tracks(g, [x, y, x - 100, y + 150, 200, 600, -50, 800], 0.35);
    rover(g, x, y, 0.9, { panels: true }); rover(g, x - 40, y + 32, 0.9, { balloon: true }); dome(g, x + 30, y + 40, 16, false); array(g, x + 90, y - 10, 5, 3, 0.4);
    morse(g, mx - 110, my - 40, 'DUST STORM', R); morse(g, mx - 110, my + 16, 'MAKING PLAN', R);
    const hz = g.createLinearGradient(W * 0.5, 0, W, 0); hz.addColorStop(0, 'rgba(190,120,80,0)'); hz.addColorStop(1, 'rgba(190,120,80,.75)'); g.fillStyle = hz; g.fillRect(0, 0, W, H);
    finish(g, R, 'ARABIA TERRA · WATNEY CAMP · PASS 2');
  },
  crash(g, b, I, R) {
    ground(g, I, R, { dunes: 90 });
    const [ax, ay] = at(b, 0), [bx, by] = at(b, 1), [tx, ty] = at(b, 2), [rx, ry] = at(b, 3), [px, py] = at(b, 4);
    tracks(g, [ax, -10, ax, ay, bx, by - 80, bx, by], 0.4);
    g.lineCap = 'round';
    for (const [w, c] of [[34, 'rgba(40,16,6,.35)'], [18, 'rgba(25,10,4,.5)']]) { g.strokeStyle = c; g.lineWidth = w; g.beginPath(); g.moveTo(bx, by); g.quadraticCurveTo(bx + 30, (by + ry) / 2, rx, ry); g.moveTo(bx, by); g.lineTo(tx, ty); g.stroke(); }
    for (let i = 0; i < 60; i++) { g.fillStyle = `rgba(${R() < 0.5 ? '30,12,5' : '230,180,140'},.25)`; g.beginPath(); g.arc(bx + (R() - 0.5) * 90, by + (R() - 0.5) * 70, 3 + R() * 10, 0, 7); g.fill(); }
    rover(g, tx, ty, 0.6, { flipped: true }); rover(g, rx, ry, -0.5, { side: true });
    for (let i = 0; i < 12; i++) obj(g, px + (R() - 0.5) * 110, py + (R() - 0.5) * 100, R() * 3, 3, rect(18, 11, '#1b2a4c', (g) => { g.fillStyle = 'rgba(150,180,255,.4)'; g.fillRect(-9, -5, 18, 2); }));
    finish(g, R, 'SCHIAPARELLI ENTRANCE RAMP · SOL 498');
  },
  pano(g, b, I, R) {
    const sky = g.createLinearGradient(0, 0, 0, 400); sky.addColorStop(0, '#6b4a38'); sky.addColorStop(1, '#d0a07a'); g.fillStyle = sky; g.fillRect(0, 0, W, 420);
    g.fillStyle = '#9a6a4c'; g.beginPath(); g.moveTo(0, 400); for (let x = 0; x <= W; x += 16) g.lineTo(x, 385 - Math.sin(x / 90) * 10 - Math.sin(x / 23) * 3 - (x > 600 && x < 760 ? Math.sin(((x - 600) / 160) * 3.14) * 30 : 0)); g.lineTo(W, 420); g.lineTo(0, 420); g.fill();
    g.drawImage(I.gravel, 0, 400, W, 400); g.globalAlpha = 0.5; g.drawImage(I.sand, 0, 400, W, 400); g.globalAlpha = 1;
    const hz = g.createLinearGradient(0, 395, 0, 560); hz.addColorStop(0, 'rgba(190,135,100,1)'); hz.addColorStop(1, 'rgba(190,135,100,0)'); g.fillStyle = hz; g.fillRect(0, 395, W, 170);
    for (let i = 0; i < 120; i++) { const y = 420 + R() ** 1.5 * 350, s = (y - 400) / 30, x = R() * W; g.fillStyle = 'rgba(30,12,5,.5)'; g.beginPath(); g.ellipse(x + s, y + s * 0.3, s * 1.6, s * 0.5, 0, 0, 7); g.fill(); g.fillStyle = '#6a4030'; g.beginPath(); g.ellipse(x, y, s * 1.3, s * 0.8, 0, 3.14, 0); g.fill(); }
    const [hx, hy] = at(b, 0);
    g.save(); g.beginPath(); g.ellipse(hx - 230, 520, 260, 300, 0, 0, 7); g.clip();
    const dg = g.createLinearGradient(hx - 200, 250, hx + 30, 500); dg.addColorStop(0, '#f4ece0'); dg.addColorStop(1, '#8a7464'); g.fillStyle = dg; g.fillRect(0, 200, 400, 400);
    g.strokeStyle = 'rgba(80,60,50,.4)'; g.lineWidth = 3; for (let i = 0; i < 6; i++) { g.beginPath(); g.ellipse(hx - 230, 520, 40 + i * 45, 300, 0, 0, 7); g.stroke(); }
    g.fillStyle = '#d8702c'; g.fillRect(0, 380, 400, 8); g.restore(); void hy;
    g.fillStyle = '#5a3a2a'; g.fillRect(0, 515, hx + 40, 12);
    // rover far off
    g.fillStyle = '#d8d0c4'; g.fillRect(880, 385, 70, 26); g.fillStyle = '#222'; g.fillRect(888, 408, 14, 10); g.fillRect(928, 408, 14, 10);
    [['QUESTIONS HERE.', 'ARE YOU', 'RECEIVING?'], ['POINT HERE', 'FOR', 'YES']].forEach((L, i) => {
      const [x, y] = at(b, i + 1);
      g.fillStyle = 'rgba(30,12,5,.4)'; g.beginPath(); g.moveTo(x, y + 150); g.lineTo(x + 120, y + 175); g.lineTo(x + 120, y + 168); g.fill();
      g.fillStyle = '#999'; g.fillRect(x - 3, y, 6, 155);
      g.save(); g.translate(x, y); g.rotate(i ? 0.04 : -0.05); g.fillStyle = '#f2ede2'; g.fillRect(-75, -52, 150, 104); g.fillStyle = '#1a1a1a'; g.textAlign = 'center';
      L.forEach((l, k) => { g.font = `700 ${l.length > 11 ? 17 : i && k === 2 ? 34 : 21}px "Comic Sans MS", "Segoe Print", cursive, sans-serif`; g.fillText(l, 0, -20 + k * 28 + (i && k === 2 ? 8 : 0)); }); g.restore();
    });
    g.fillStyle = 'rgba(0,0,0,.12)'; for (let y = 0; y < H; y += 4) g.fillRect(0, y, W, 1);
    finish(g, R, 'IMP · PATHFINDER PANORAMA · SOL 97');
  },
  region(g, b, I) {
    g.drawImage(I.map, 0, 0.08 * I.map.height, 0.4 * I.map.width, 0.4 * I.map.height, 0, 0, W, H);
    grid(g, -40, 25.6, 38 - 0.08 * 48, 19.2, 5);
    const [x, y] = at(b, 2); g.fillStyle = '#ffd400'; g.strokeStyle = '#000'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 8, 0, 7); g.fill(); g.stroke();
    tag(g, x + 14, y + 5, 'Carl Sagan Memorial Station'); tag(g, 560, 120, 'ACIDALIA PLANITIA', 26); tag(g, 180, 700, 'ARES VALLIS', 20);
    const [ax, ay] = at(b, 0), [bx, by] = at(b, 1); g.strokeStyle = 'rgba(255,255,255,.7)'; g.lineWidth = 3; g.setLineDash([6, 5]); g.beginPath(); g.moveTo(ax, ay); g.lineTo(bx, by); g.stroke(); g.setLineDash([]);
    for (const [px, py] of [[ax, ay], [bx, by]]) { g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.arc(px, py, 12, 0, 7); g.stroke(); }
  },
  route(g, b, I) {
    g.drawImage(I.map, 0, 0, W, H); grid(g, -40, 64, 38, 48, 10);
    b.items.forEach((it, i) => { const [x, y] = at(b, i); g.strokeStyle = 'rgba(255,255,255,.75)'; g.lineWidth = 2; g.beginPath(); g.arc(x, y, 16, 0, 7); g.stroke(); tag(g, x + (x > 700 ? -20 : 22), y - 14, it.label.toUpperCase(), 18, x > 700 ? 'right' : 'left'); });
    tag(g, 0.539 * W, 0.831 * H, '· Opportunity', 13);
  },
};
function tag(g, x, y, t, s = 17, al = 'left') { g.font = `600 ${s}px Sans, sans-serif`; g.textAlign = al; g.lineWidth = 4; g.strokeStyle = 'rgba(0,0,0,.7)'; g.strokeText(t, x, y); g.fillStyle = '#fff'; g.fillText(t, x, y); g.textAlign = 'left'; }
function grid(g, lon0, dl, lat0, dt, step) {
  g.strokeStyle = 'rgba(255,255,255,.18)'; g.lineWidth = 1; g.fillStyle = 'rgba(255,255,255,.7)'; g.font = '13px Mono, monospace';
  for (let l = Math.ceil(lon0 / step) * step; l < lon0 + dl; l += step) { const x = ((l - lon0) / dl) * W; g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke(); g.fillText(`${Math.abs(l)}°${l < 0 ? 'W' : 'E'}`, x + 4, H - 8); }
  for (let l = Math.ceil((lat0 - dt) / step) * step; l < lat0; l += step) { const y = ((lat0 - l) / dt) * H; g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke(); g.fillText(`${Math.abs(l)}°${l < 0 ? 'S' : 'N'}`, 6, y - 4); }
}

export async function paintScan(canvas, b) {
  canvas.width = W; canvas.height = H;
  const map = b.img === 'region' || b.img === 'route';
  const I = map ? { map: await image('map.webp') } : Object.fromEntries(await Promise.all(['sand', 'gravel', 'macro'].map(async (k) => [k, await image(`t/${k}.webp`)])));
  PAINT[b.img](canvas.getContext('2d', { willReadFrequently: true }), b, I, rng(b.id));
}
