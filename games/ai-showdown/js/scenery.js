// Five venues, painted once per layout into an offscreen layer, plus a light
// animated pass each frame.
import { TAU, rr, circ, ell, poly, fs, line, lin, rad, glow, canvas, text } from './paint.js';
import { rng } from './rules.js';
import { TEAM } from './chars.js';

export const THEMES = [
  { sky: ['#120a33', '#2a1466', '#5a1f8f'], floor: ['#3a3480', '#2c2766'], edge: '#17123d', rim: '#8f7dff', tile: 'rgba(160,150,255,.10)', ink: '#0d0824' },
  { sky: ['#2f8fe8', '#7cc8f5', '#ffd9a0'], floor: ['#c98f62', '#b57a52'], edge: '#7a4630', rim: '#f2c48f', tile: 'rgba(110,50,20,.13)', ink: '#3a1c14' },
  { sky: ['#3b3f8f', '#c86b98', '#ffb37a'], floor: ['#6f7f9e', '#5d6b8c'], edge: '#39425e', rim: '#b9c6e0', tile: 'rgba(30,40,70,.16)', ink: '#1d2140' },
  { sky: ['#071a33', '#0f3a5c', '#2a7a8c'], floor: ['#a9c4dc', '#93b0cc'], edge: '#4f6f96', rim: '#f2f8ff', tile: 'rgba(60,100,150,.16)', ink: '#16304f' },
  { sky: ['#03030c', '#0b0b2a', '#1d1450'], floor: ['#4a5270', '#3a4160'], edge: '#1e2238', rim: '#aab4d8', tile: 'rgba(200,210,255,.09)', ink: '#05050f' },
];

function stars(c, W, H, r, n, a = 1) {
  for (let i = 0; i < n; i++) {
    c.fillStyle = `rgba(255,255,255,${(0.2 + r() * 0.7) * a})`;
    const s = r() < 0.1 ? 2.4 : 1.3;
    c.fillRect(r() * W, r() * H, s, s);
  }
}
function cloudPuff(c, x, y, s, col) {
  c.fillStyle = col; c.beginPath();
  for (const [dx, dy, rr_] of [[0, 0, 30], [34, -14, 38], [74, -4, 30], [100, 8, 20], [-26, 10, 18], [40, 10, 30]]) { c.moveTo(x + (dx + rr_) * s, y + dy * s); c.arc(x + dx * s, y + dy * s, rr_ * s, 0, TAU); }
  c.fill();
}
function pine(c, x, y, s) {
  c.fillStyle = '#3b2c3a'; c.fillRect(x - 5 * s, y - 16 * s, 10 * s, 18 * s);
  for (let i = 0; i < 3; i++) {
    const w = (34 - i * 8) * s, by = y - (12 + i * 24) * s;
    poly(c, [x - w, by, x, by - 44 * s, x + w, by]); fs(c, '#1f5a5e', 2.5 * s, '#0c2233');
    poly(c, [x - w * 0.5, by - 22 * s, x, by - 44 * s, x + w * 0.5, by - 22 * s, x + w * 0.15, by - 17 * s, x - w * 0.1, by - 23 * s]); fs(c, '#eaf6ff', 0);
  }
}
function cactus(c, x, y, s) {
  const g = '#3f9a6a';
  const arm = (d, h) => { c.beginPath(); c.moveTo(x, y - h * s); c.lineTo(x + d * 22 * s, y - h * s); c.lineTo(x + d * 22 * s, y - (h + 22) * s); fs(c, null, 17 * s, '#3a1c14'); fs(c, null, 11 * s, g); };
  arm(-1, 34); arm(1, 46);
  rr(c, x - 10 * s, y - 84 * s, 20 * s, 86 * s, 10 * s); fs(c, g, 3 * s, '#3a1c14');
  line(c, x - 3 * s, y - 74 * s, x - 3 * s, y - 8 * s, '#6cc48a', 3 * s);
}
function mesa(c, x, y, w, h, col, top) {
  poly(c, [x - w * 0.7, y, x - w * 0.5, y - h * 0.55, x - w * 0.42, y - h, x + w * 0.4, y - h, x + w * 0.5, y - h * 0.5, x + w * 0.72, y]);
  fs(c, col, 0);
  poly(c, [x + w * 0.1, y - h, x + w * 0.4, y - h, x + w * 0.5, y - h * 0.5, x + w * 0.72, y, x + w * 0.2, y]); fs(c, 'rgba(90,20,30,.18)', 0);
  c.fillStyle = top; c.fillRect(x - w * 0.42, y - h, w * 0.82, h * 0.08);
}
function bigRocket(c, x, y, s) {
  c.save(); c.translate(x, y); c.scale(s, s);
  c.strokeStyle = '#6a5a6a'; c.lineWidth = 5;
  c.strokeRect(26, -230, 26, 230);
  c.lineWidth = 2.5; c.beginPath();
  for (let i = 0; i < 9; i++) { c.moveTo(26, -i * 25); c.lineTo(52, -i * 25 - 25); c.moveTo(52, -i * 25); c.lineTo(26, -i * 25 - 25); }
  c.stroke();
  c.beginPath(); c.moveTo(-18, 0); c.lineTo(-18, -190); c.quadraticCurveTo(-16, -240, 0, -256); c.quadraticCurveTo(16, -240, 18, -190); c.lineTo(18, 0); c.closePath();
  c.fillStyle = lin(c, -18, 0, 18, 0, '#f4f6fa', '#c9ced8', '#8a90a0'); c.fill(); fs(c, null, 3, '#4a3a4a');
  poly(c, [-18, -200, -30, -186, -18, -176]); fs(c, '#555a6a', 2.5, '#4a3a4a');
  poly(c, [18, -200, 30, -186, 18, -176]); fs(c, '#555a6a', 2.5, '#4a3a4a');
  poly(c, [-18, -60, -32, -40, -18, -20]); fs(c, '#555a6a', 2.5, '#4a3a4a');
  c.fillStyle = 'rgba(60,60,80,.3)'; for (let i = 1; i < 7; i++) c.fillRect(-18, -i * 28, 36, 2);
  c.restore();
}

// L: { w, h, u, floor:{x,y,w,h}, portrait }
export function paintBackdrop(vi, L, dpr) {
  const cv = canvas(L.w * dpr, L.h * dpr), c = cv.getContext('2d');
  c.scale(dpr, dpr);
  const th = THEMES[vi], { w: W, h: H, u, floor: F } = L, r = rng(vi * 977 + 13);
  const hz = F.y + 10 * u; // horizon sits just behind the far edge
  c.fillStyle = lin(c, 0, 0, 0, Math.max(hz, H * 0.4), ...th.sky); c.fillRect(0, 0, W, H);

  if (vi === 0) {
    // Arena bowl: truss, LED wall, crowd.
    c.fillStyle = rad(c, W / 2, hz, 10, W * 0.6, 'rgba(255,80,200,.45)', 'rgba(80,40,200,0)'); c.fillRect(0, 0, W, H);
    const cols = Math.ceil(W / (46 * u));
    for (let i = 0; i < cols; i++) for (let j = 0; j < 8; j++) {
      const k = r();
      c.fillStyle = `hsla(${200 + (i / cols) * -170 + 360},90%,65%,${0.05 + k * 0.13})`;
      c.fillRect(i * 46 * u + 2, hz - (j + 1) * 30 * u - 40 * u, 42 * u, 26 * u);
    }
    c.fillStyle = '#0e0a26'; c.fillRect(0, hz - 30 * u, W, H);
    for (let row = 0; row < 3; row++) {
      const y = hz - 34 * u + row * 16 * u;
      for (let x = -10; x < W + 20; x += (17 + r() * 8) * u) {
        const s = (0.8 + row * 0.15) * u, col = ['#3a2a78', '#2a1f5e', '#1c1546'][row];
        circ(c, x, y - 12 * s - r() * 5 * u, 8 * s); fs(c, col, 0);
        rr(c, x - 11 * s, y - 4 * s, 22 * s, 40 * s, 9 * s); fs(c, col, 0);
        if (r() < 0.12) { c.fillStyle = r() < 0.5 ? '#7fe3ff' : '#ffb38a'; c.fillRect(x + 6 * s, y - 26 * s, 4 * s, 6 * s); }
      }
    }
    c.fillStyle = lin(c, 0, hz, 0, H, '#1a1244', '#0b0820'); c.fillRect(0, hz + 6 * u, W, H);
  } else if (vi === 1) {
    circ(c, W * 0.7, hz - 120 * u, 60 * u); fs(c, 'rgba(255,250,220,.9)', 0);
    c.fillStyle = rad(c, W * 0.7, hz - 120 * u, 40 * u, 220 * u, 'rgba(255,240,200,.6)', 'rgba(255,240,200,0)'); c.fillRect(0, 0, W, hz);
    for (let i = 0; i < 6; i++) cloudPuff(c, r() * W, (0.25 + r() * 0.5) * hz, (0.6 + r() * 0.6) * u, 'rgba(255,255,255,.75)');
    for (let x = -50; x < W + 100; x += (160 + r() * 160) * u) mesa(c, x, hz, (120 + r() * 120) * u, (60 + r() * 90) * u, '#d99a86', '#e8b09a');
    bigRocket(c, W * (L.portrait ? 0.78 : 0.36), hz - 6 * u, 0.75 * u);
    for (let x = 40; x < W + 100; x += (260 + r() * 200) * u) mesa(c, x, hz + 4, (90 + r() * 90) * u, (30 + r() * 50) * u, '#c4715a', '#d98a6a');
    c.fillStyle = lin(c, 0, hz, 0, H, '#e7a868', '#c98248'); c.fillRect(0, hz, W, H - hz);
    for (let i = 0; i < 60; i++) { ell(c, r() * W, hz + r() * (H - hz), (10 + r() * 40) * u, (2 + r() * 4) * u); fs(c, 'rgba(150,80,40,.18)', 0); }
    // solar farm strips along the horizon
    for (let x = 0; x < W; x += 54 * u) { poly(c, [x, hz + 2, x + 10 * u, hz - 16 * u, x + 50 * u, hz - 16 * u, x + 44 * u, hz + 2]); fs(c, '#2f4f9a', 2, '#3a1c14'); line(c, x + 8 * u, hz - 7 * u, x + 46 * u, hz - 7 * u, '#7fa8ff', 1.5); }
  } else if (vi === 2) {
    circ(c, W * 0.3, hz - 70 * u, 54 * u); fs(c, 'rgba(255,230,170,.85)', 0);
    for (let i = 0; i < 7; i++) { ell(c, r() * W, hz * (0.3 + r() * 0.5), (80 + r() * 120) * u, (8 + r() * 10) * u); fs(c, 'rgba(255,200,210,.35)', 0); }
    // bridge
    const bx = W * 0.62, bc = '#c8453a';
    c.strokeStyle = bc; c.lineWidth = 3 * u;
    for (const tx of [bx - 130 * u, bx + 130 * u]) { c.fillStyle = bc; c.fillRect(tx - 7 * u, hz - 170 * u, 14 * u, 170 * u); c.fillRect(tx - 12 * u, hz - 130 * u, 24 * u, 7 * u); c.fillRect(tx - 12 * u, hz - 90 * u, 24 * u, 7 * u); }
    c.fillRect(bx - 400 * u, hz - 52 * u, 800 * u, 8 * u);
    c.beginPath(); c.moveTo(bx - 400 * u, hz - 52 * u); c.quadraticCurveTo(bx - 200 * u, hz - 80 * u, bx - 130 * u, hz - 168 * u);
    c.quadraticCurveTo(bx, hz - 20 * u, bx + 130 * u, hz - 168 * u); c.quadraticCurveTo(bx + 200 * u, hz - 80 * u, bx + 400 * u, hz - 52 * u); c.stroke();
    c.lineWidth = 1.2 * u; c.beginPath();
    for (let i = -12; i <= 12; i++) { const k = i / 13, x = bx + k * 130 * u, y = hz - 94 * u - 74 * u * k * k; c.moveTo(x, y); c.lineTo(x, hz - 52 * u); }
    c.stroke();
    for (let layer = 0; layer < 2; layer++) {
      for (let x = -20; x < W; ) {
        const bw = (40 + r() * 60) * u, bh = (40 + r() * (layer ? 90 : 150)) * u;
        if (Math.abs(x - bx) < 200 * u && r() < 0.8) { x += bw; continue; }
        c.fillStyle = layer ? '#4a3f7a' : '#8a6aa0'; c.fillRect(x, hz - bh, bw - 3, bh + 10);
        if (!layer && r() < 0.15) { poly(c, [x, hz - bh, x + bw / 2, hz - bh - 90 * u, x + bw - 3, hz - bh]); c.fill(); }
        if (layer) for (let wy = hz - bh + 8 * u; wy < hz - 8; wy += 13 * u) for (let wx = x + 6 * u; wx < x + bw - 12 * u; wx += 11 * u) if (r() < 0.4) { c.fillStyle = 'rgba(255,220,140,.7)'; c.fillRect(wx, wy, 5 * u, 7 * u); }
        x += bw;
      }
    }
    c.fillStyle = lin(c, 0, hz - 60 * u, 0, hz + 10, 'rgba(255,230,240,0)', 'rgba(255,230,240,.55)'); c.fillRect(0, hz - 60 * u, W, 70 * u);
    c.fillStyle = lin(c, 0, hz, 0, H, '#4a4470', '#2a2648'); c.fillRect(0, hz, W, H - hz);
  } else if (vi === 3) {
    stars(c, W, hz, r, 120);
    for (let b = 0; b < 3; b++) {
      for (let x = 0; x < W; x += 4) {
        const y = hz * (0.35 + b * 0.14) + Math.sin(x / (160 * u) + b * 2) * 30 * u + Math.sin(x / (53 * u) + b) * 8 * u;
        const g = c.createLinearGradient(0, y - 90 * u, 0, y + 10);
        const col = ['80,255,180', '90,200,255', '190,120,255'][b];
        g.addColorStop(0, `rgba(${col},0)`); g.addColorStop(0.8, `rgba(${col},.28)`); g.addColorStop(1, `rgba(${col},0)`);
        c.fillStyle = g; c.fillRect(x, y - 90 * u, 4, 100 * u);
      }
    }
    for (let layer = 0; layer < 2; layer++) for (let x = -60; x < W + 100; x += (110 + r() * 120) * u) {
      const h = ((layer ? 50 : 90) + r() * 80) * u, w = h * 1.3;
      poly(c, [x - w, hz + 2, x, hz - h, x + w, hz + 2]); fs(c, layer ? '#5f8fb8' : '#3a6a94', 0);
      poly(c, [x, hz - h, x + w, hz + 2, x + w * 0.2, hz + 2]); fs(c, 'rgba(10,30,70,.3)', 0);
      poly(c, [x - w * 0.35, hz - h * 0.65, x, hz - h, x + w * 0.35, hz - h * 0.65, x + w * 0.1, hz - h * 0.72, x - w * 0.08, hz - h * 0.6]); fs(c, layer ? '#e6f2ff' : '#a9c8e6', 0);
    }
    c.fillStyle = lin(c, 0, hz, 0, H, '#d6e8f8', '#9dbcdc'); c.fillRect(0, hz, W, H - hz);
    for (let x = 0; x < W; x += (30 + r() * 50) * u) pine(c, x, hz + 6 * u, (0.5 + r() * 0.4) * u);
  } else {
    stars(c, W, H, r, 320);
    c.fillStyle = rad(c, W * 0.25, hz * 0.5, 0, W * 0.4, 'rgba(160,60,255,.28)', 'rgba(160,60,255,0)'); c.fillRect(0, 0, W, H);
    c.fillStyle = rad(c, W * 0.8, H * 0.7, 0, W * 0.4, 'rgba(40,140,255,.22)', 'rgba(40,140,255,0)'); c.fillRect(0, 0, W, H);
    // Earth limb
    const er = W * 0.9, ex = W * 0.5, ey = hz - 50 * u + er;
    c.fillStyle = rad(c, ex, ey, er * 0.98, er + 60 * u, 'rgba(90,190,255,.8)', 'rgba(90,190,255,0)'); c.fillRect(0, 0, W, H);
    circ(c, ex, ey, er); c.fillStyle = lin(c, 0, ey - er, 0, ey - er + 300 * u, '#3f9bff', '#1a4fb0', '#0a1a50'); c.fill();
    c.save(); circ(c, ex, ey, er); c.clip();
    for (let i = 0; i < 26; i++) { ell(c, r() * W, ey - er + r() * 260 * u, (40 + r() * 120) * u, (8 + r() * 22) * u, (r() - 0.5) * 0.3); fs(c, i % 3 ? 'rgba(255,255,255,.5)' : 'rgba(80,190,120,.6)', 0); }
    c.fillStyle = lin(c, 0, hz, 0, H, 'rgba(5,5,20,0)', 'rgba(5,5,20,.85)'); c.fillRect(0, hz, W, H);
    c.restore();
    // Mars, because of course
    const mx = W * 0.8, my = Math.max(hz * 0.55, 60 * u), mr = 26 * u;
    circ(c, mx, my, mr); c.fillStyle = rad(c, mx - 8 * u, my - 8 * u, 2, mr * 1.2, '#ffb07a', '#d9542e', '#7a2418'); c.fill();
    // station truss
    c.strokeStyle = 'rgba(160,170,210,.5)'; c.lineWidth = 3 * u;
    c.beginPath(); c.moveTo(0, hz + 20 * u); c.lineTo(W, hz + 20 * u); c.stroke();
  }

  // Side dressing below the horizon.
  const side = (fn) => { for (let i = 0; i < 14; i++) { const left = i % 2 === 0; const gx = left ? r() * Math.max(10, F.x - 20 * u) : F.x + F.w + 20 * u + r() * Math.max(10, W - F.x - F.w - 20 * u); fn(gx, hz + 60 * u + r() * (H - hz - 60 * u), i); } };
  const below = (fn, n = 8) => { const y0 = F.y + F.h + 40 * u; if (H - y0 > 20) for (let i = 0; i < n; i++) fn(r() * W, y0 + r() * (H - y0), i); };
  const dress = [
    (x, y) => { circ(c, x, y, 3 * u); fs(c, r() < 0.5 ? 'rgba(120,220,255,.5)' : 'rgba(255,160,120,.5)', 0); },
    (x, y, i) => i % 3 === 0 ? cactus(c, x, y, 0.8 * u) : (ell(c, x, y, 16 * u, 9 * u), fs(c, '#a8653e', 2.5, '#3a1c14')),
    (x, y, i) => { rr(c, x - 30 * u, y - 20 * u, 60 * u, 200 * u, 4); fs(c, i % 2 ? '#3a3560' : '#433d6c', 0); c.fillStyle = 'rgba(255,220,140,.4)'; for (let k = 0; k < 6; k++) c.fillRect(x - 20 * u + (k % 2) * 24 * u, y - 8 * u + (k >> 1) * 26 * u, 12 * u, 14 * u); },
    (x, y, i) => i % 2 ? pine(c, x, y, 1.1 * u) : (ell(c, x, y, 40 * u, 12 * u), fs(c, 'rgba(255,255,255,.6)', 0)),
    (x, y) => { circ(c, x, y, 1.6 * u); fs(c, '#fff', 0); },
  ][vi];
  side(dress); below(dress);

  paintFloor(c, vi, L, r);
  return cv;
}

function paintFloor(c, vi, L, r) {
  const th = THEMES[vi], { floor: F, u } = L, R = 26 * u, depth = 22 * u;
  // drop shadow and slab
  rr(c, F.x - 14 * u, F.y + 6 * u, F.w + 28 * u, F.h + depth + 22 * u, R + 8); fs(c, 'rgba(0,0,0,.35)', 0);
  rr(c, F.x - 12 * u, F.y - 10 * u + depth, F.w + 24 * u, F.h + 20 * u, R + 6); fs(c, th.edge, 4 * u);
  c.save(); rr(c, F.x - 12 * u, F.y - 10 * u + depth, F.w + 24 * u, F.h + 20 * u, R + 6); c.clip();
  for (let x = F.x; x < F.x + F.w; x += 40 * u) { c.fillStyle = x < F.x + F.w / 2 ? 'rgba(34,200,255,.55)' : 'rgba(255,122,69,.55)'; if (vi === 1 || vi === 3) c.fillStyle = 'rgba(0,0,0,.15)'; c.fillRect(x, F.y + F.h + 16 * u, 22 * u, 6 * u); }
  c.restore();
  rr(c, F.x - 12 * u, F.y - 10 * u, F.w + 24 * u, F.h + 20 * u, R + 6); fs(c, th.rim, 4 * u);
  rr(c, F.x, F.y, F.w, F.h, R); c.fillStyle = lin(c, 0, F.y, 0, F.y + F.h, th.floor[1], th.floor[0]); c.fill();

  c.save(); rr(c, F.x, F.y, F.w, F.h, R); c.clip();
  const P = L.map; // arena -> screen
  const quad = (x, y, w, h) => { const a = P(x, y), b = P(x + w, y + h); return [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.abs(b[0] - a[0]), Math.abs(b[1] - a[1])]; };
  // team tint bleeding in from each end
  for (const t of [0, 1]) {
    const [bx, by] = P(t ? 1200 : 0, 350);
    c.fillStyle = rad(c, bx, by, 0, 520 * L.s, t ? 'rgba(255,122,69,.30)' : 'rgba(34,200,255,.28)', 'rgba(0,0,0,0)');
    c.fillRect(F.x, F.y, F.w, F.h);
  }
  // tiles
  const step = vi === 2 ? 50 : 100;
  for (let x = 0; x < 1200; x += step) for (let y = 0; y < 700; y += vi === 2 ? 100 : step) {
    const q = quad(x, y, step, vi === 2 ? 100 : step);
    if (vi === 0 && ((x + y) / 100) % 2) { c.fillStyle = 'rgba(255,255,255,.035)'; c.fillRect(...q); }
    if (vi === 1 && r() < 0.5) { c.fillStyle = `rgba(255,230,190,${r() * 0.08})`; c.fillRect(...q); }
    if (vi === 2) { c.fillStyle = `rgba(255,255,255,${r() * 0.05})`; c.fillRect(...q); }
    if (vi === 4) { c.fillStyle = `rgba(255,255,255,${r() * 0.04})`; c.fillRect(q[0] + 3, q[1] + 3, q[2] - 6, q[3] - 6); c.fillStyle = 'rgba(0,0,0,.25)'; for (const [i, j] of [[8, 8], [q[2] - 10, 8], [8, q[3] - 10], [q[2] - 10, q[3] - 10]]) c.fillRect(q[0] + i * u, q[1] + j * u, 3, 3); }
    c.strokeStyle = th.tile; c.lineWidth = vi === 3 ? 1 : 2; c.strokeRect(...q);
  }
  if (vi === 1) for (let i = 0; i < 40; i++) { const [x, y] = P(r() * 1200, r() * 700); ell(c, x, y, (4 + r() * 10) * u, (2 + r() * 3) * u); fs(c, 'rgba(110,50,20,.12)', 0); }
  if (vi === 3) for (let i = 0; i < 50; i++) { const [x, y] = P(r() * 1200, r() * 700); ell(c, x, y, (20 + r() * 50) * u, (5 + r() * 10) * u); fs(c, 'rgba(255,255,255,.18)', 0); }
  if (vi === 0 || vi === 4) {
    // circuit traces
    c.strokeStyle = vi ? 'rgba(120,200,255,.12)' : 'rgba(200,140,255,.16)'; c.lineWidth = 2.5 * u;
    for (let i = 0; i < 18; i++) {
      let x = Math.round(r() * 24) * 50, y = Math.round(r() * 14) * 50;
      c.beginPath(); c.moveTo(...P(x, y));
      for (let k = 0; k < 3; k++) { if (k % 2) y += (r() < 0.5 ? -1 : 1) * 50 * (1 + (r() * 2 | 0)); else x += (r() < 0.5 ? -1 : 1) * 50 * (1 + (r() * 3 | 0)); c.lineTo(...P(x, y)); }
      c.stroke(); circ(c, ...P(x, y), 5 * u); fs(c, c.strokeStyle, 0);
    }
  }
  // centre line and court circle
  const mark = vi === 3 ? 'rgba(40,80,140,.28)' : vi === 1 ? 'rgba(255,245,225,.4)' : 'rgba(255,255,255,.2)';
  c.strokeStyle = mark; c.lineWidth = 5 * u; c.setLineDash([18 * u, 14 * u]);
  c.beginPath(); c.moveTo(...P(600, 20)); c.lineTo(...P(600, 680)); c.stroke(); c.setLineDash([]);
  const [cx, cy] = P(600, 350);
  ell(c, cx, cy, 120 * L.sx, 120 * L.sy); fs(c, 'rgba(255,255,255,.05)', 5 * u, mark);
  c.save(); c.translate(cx, cy); c.scale(1, L.sy / L.sx);
  text(c, 'VS', 0, 4 * u, 64 * L.s, { fill: mark });
  c.restore();
  // chevrons pointing home
  for (const t of [0, 1]) for (let i = 0; i < 3; i++) {
    const x = t ? 1200 - 250 - i * 34 : 250 + i * 34, d = t ? 1 : -1;
    c.globalAlpha = 0.35 - i * 0.09;
    poly(c, [...P(x - d * 12, 320), ...P(x + d * 12, 350), ...P(x - d * 12, 380)], false); fs(c, null, 8 * u, TEAM[t].main);
  }
  c.globalAlpha = 1;
  // inner edge shade
  rr(c, F.x, F.y, F.w, F.h, R); fs(c, null, 26 * u, 'rgba(10,5,30,.10)');
  if (vi === 0) { c.fillStyle = lin(c, F.x, F.y, F.x + F.w * 0.5, F.y + F.h, 'rgba(255,255,255,.10)', 'rgba(255,255,255,0)'); poly(c, [F.x, F.y, F.x + F.w * 0.45, F.y, F.x + F.w * 0.2, F.y + F.h, F.x, F.y + F.h]); c.fill(); }
  c.restore();
  rr(c, F.x, F.y, F.w, F.h, R); fs(c, null, 3 * u, 'rgba(20,10,40,.6)');
}

// Cheap ambient motion behind the action.
export function ambient(c, vi, L, t, hype = 0) {
  const { w: W, h: H, u, floor: F } = L;
  if (vi === 0) {
    c.save(); c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 4; i++) {
      const x = W * (0.15 + i * 0.233), a = Math.sin(t * (0.7 + i * 0.13) + i * 2) * 0.5;
      const len = H * 0.9, sp = 0.09;
      c.fillStyle = i < 2 ? `rgba(60,180,255,${0.07 + hype * 0.06})` : `rgba(255,120,80,${0.07 + hype * 0.06})`;
      poly(c, [x, -10, x + Math.sin(a - sp) * len, Math.cos(a - sp) * len, x + Math.sin(a + sp) * len, Math.cos(a + sp) * len]); c.fill();
    }
    c.restore();
    for (let i = 0; i < 10; i++) {
      const k = (t * 0.7 + i * 0.37) % 1;
      if (k < 0.08) { const x = ((i * 7919 + Math.floor(t * 0.7 + i * 0.37) * 104729) % 1000) / 1000 * W; glow(c, x, F.y - 30 * u - (i % 3) * 14 * u, 16 * u, '#ffffff', 0.9); }
    }
  } else if (vi === 2) {
    for (let i = 0; i < 5; i++) {
      const x = ((t * (12 + i * 4) * u + i * W / 4) % (W + 500 * u)) - 250 * u;
      ell(c, x, F.y - (10 + (i % 3) * 22) * u, 220 * u, 20 * u); fs(c, 'rgba(255,235,245,.16)', 0);
    }
  } else if (vi === 4) {
    for (let i = 0; i < 12; i++) {
      const x = (i * 0.618 % 1) * W, y = (i * 0.377 % 1) * H, a = (Math.sin(t * 2 + i * 3) + 1) / 2;
      glow(c, x, y, (4 + a * 6) * u, '#bcd8ff', a * 0.8);
    }
  }
}
// Foreground weather.
export function weather(c, vi, L, t) {
  const { w: W, h: H, u } = L;
  if (vi === 3) {
    c.fillStyle = 'rgba(255,255,255,.75)'; c.beginPath();
    for (let i = 0; i < 60; i++) {
      const sp = 30 + (i % 7) * 9, x = ((i * 0.6180339 % 1) * W + Math.sin(t + i) * 20 * u + t * 14 * u) % W, y = ((i * 0.7548776 % 1) * H + t * sp * u) % H, s = (1.5 + (i % 3)) * u;
      c.moveTo(x + s, y); c.arc(x, y, s, 0, TAU);
    }
    c.fill();
  } else if (vi === 1) {
    c.fillStyle = 'rgba(255,230,190,.35)';
    for (let i = 0; i < 16; i++) { const x = ((i * 0.618 % 1) * W + t * (60 + i * 6) * u) % W, y = (i * 0.7548 % 1) * H + Math.sin(t * 2 + i) * 8; c.fillRect(x, y, 10 * u, 2 * u); }
  }
}
