// The office behind the action. Static layers are cached per size and shift.
import { C, rr, box, circ, ell, poly, line, curve, fs, TAU } from './art.js';
import { rng } from './sim.js';

export const MOODS = [
  { sky: ['#5d7fc4', '#a9c4ea', '#f3d9e0'], far: '#8ea3cf', near: '#5f6f9e', wall: '#2f6b63', wallD: '#245650', snow: 1, lit: 0.25, ground: '#eef3ff' },
  { sky: ['#3f8fd8', '#8cc8f0', '#e4f4fb'], far: '#9dbbd6', near: '#6a84a8', wall: '#35607e', wallD: '#294c66', snow: 0.35, lit: 0.05, ground: '#e8eef5' },
  { sky: ['#e98a5a', '#f6b97a', '#fde3a8'], far: '#c98f86', near: '#8c5f73', wall: '#7a4a5e', wallD: '#633a4c', snow: 0, lit: 0.3, ground: '#9bbf7a' },
  { sky: ['#4aa3a8', '#9fd6c0', '#f1f0c8'], far: '#8fbfb0', near: '#5d8f8a', wall: '#4d5a8a', wallD: '#3d4872', snow: 0, lit: 0.1, ground: '#7fbf6a', bloom: 1 },
  { sky: ['#120f2e', '#2c1f5c', '#6a2f6e'], far: '#3a2c66', near: '#221a44', wall: '#3a2a55', wallD: '#2c1f44', snow: 0, lit: 0.8, ground: '#2a2350', night: 1 },
];

function skyline(x, X, Y, W, H, m, seed) {
  const r = rng(seed);
  const g = x.createLinearGradient(0, Y, 0, Y + H);
  g.addColorStop(0, m.sky[0]); g.addColorStop(0.6, m.sky[1]); g.addColorStop(1, m.sky[2]);
  x.fillStyle = g; x.fillRect(X, Y, W, H);
  const u = H / 300;
  if (m.night) {
    for (let i = 0; i < 70; i++) circ(x, X + r() * W, Y + r() * H * 0.7, r() * 1.6 + 0.4, `rgba(255,255,255,${0.3 + r() * 0.6})`, 0);
    circ(x, X + W * 0.78, Y + H * 0.24, 26 * u, '#fff3c9', 0);
    circ(x, X + W * 0.78 + 11 * u, Y + H * 0.24 - 6 * u, 23 * u, m.sky[0], 0);
  } else {
    const sx = X + W * 0.7, sy = Y + H * (m.lit > 0.2 ? 0.55 : 0.28);
    const sg = x.createRadialGradient(sx, sy, 0, sx, sy, 120 * u);
    sg.addColorStop(0, 'rgba(255,250,220,.9)'); sg.addColorStop(1, 'rgba(255,250,220,0)');
    x.fillStyle = sg; x.fillRect(X, Y, W, H);
    circ(x, sx, sy, 24 * u, '#fff6d8', 0);
    for (let i = 0; i < 6; i++) {
      const cx = X + r() * W, cy = Y + H * (0.12 + r() * 0.35), cw = (40 + r() * 50) * u;
      x.fillStyle = 'rgba(255,255,255,.6)'; x.beginPath();
      for (let k = 0; k < 4; k++) { const ox = cx + k * cw * 0.38, rr2 = cw * [0.26, 0.4, 0.34, 0.24][k], oy = cy - rr2 * 0.5; x.moveTo(ox + rr2, oy); x.arc(ox, oy, rr2, 0, TAU); }
      x.fill();
    }
  }
  const base = Y + H;
  // far hills
  x.beginPath(); x.moveTo(X, base);
  for (let i = 0; i <= 12; i++) x.lineTo(X + W * i / 12, base - H * (0.3 + r() * 0.16));
  x.lineTo(X + W, base); x.fillStyle = m.far; x.globalAlpha = 0.6; x.fill(); x.globalAlpha = 1;
  const towers = (col, hMin, hMax, lit) => {
    let px = X - 10;
    while (px < X + W) {
      const bw = (26 + r() * 40) * u, bh = H * (hMin + r() * (hMax - hMin));
      x.fillStyle = col; x.fillRect(px, base - bh, bw, bh);
      if (m.snow) { x.fillStyle = '#f4f7ff'; x.fillRect(px, base - bh, bw, 4 * u); }
      if (lit) for (let wy = base - bh + 10 * u; wy < base - 10 * u; wy += 13 * u) for (let wx = px + 6 * u; wx < px + bw - 8 * u; wx += 10 * u)
        if (r() < m.lit) { x.fillStyle = r() < 0.8 ? '#ffd98a' : '#9fe8ff'; x.fillRect(wx, wy, 5 * u, 7 * u); }
      px += bw + r() * 6 * u;
    }
  };
  towers(m.far, 0.25, 0.5, false);
  // A needle tower and a parliament-ish spire: unmistakably up north.
  const tx = X + W * 0.3;
  x.fillStyle = m.near;
  poly(x, [tx - 9 * u, base, tx - 3 * u, base - H * 0.72, tx + 3 * u, base - H * 0.72, tx + 9 * u, base], m.near, 0);
  ell(x, tx, base - H * 0.62, 17 * u, 9 * u, m.near, 0);
  x.fillRect(tx - 12 * u, base - H * 0.62 - 12 * u, 24 * u, 8 * u);
  x.fillRect(tx - 1.5 * u, base - H * 0.95, 3 * u, H * 0.3);
  if (m.night) { x.fillStyle = '#ff6fa3'; x.fillRect(tx - 15 * u, base - H * 0.62 - 2 * u, 30 * u, 3 * u); }
  const px = X + W * 0.62;
  x.fillStyle = m.near;
  x.fillRect(px - 70 * u, base - H * 0.3, 140 * u, H * 0.3);
  x.fillRect(px - 11 * u, base - H * 0.62, 22 * u, H * 0.62);
  poly(x, [px - 13 * u, base - H * 0.62, px, base - H * 0.8, px + 13 * u, base - H * 0.62], m.night ? '#3f7f78' : '#5fa89a', 0);
  poly(x, [px - 74 * u, base - H * 0.3, px - 56 * u, base - H * 0.38, px + 56 * u, base - H * 0.38, px + 74 * u, base - H * 0.3], m.night ? '#3f7f78' : '#5fa89a', 0);
  circ(x, px, base - H * 0.54, 6 * u, m.night ? '#ffe9a8' : '#f4ecd8', 0);
  x.fillRect(px - 1, base - H * 0.88, 2, H * 0.09);
  x.fillStyle = C.red; x.fillRect(px, base - H * 0.88, 14 * u, 8 * u);
  towers(m.near, 0.1, 0.26, true);
  // trees
  for (let i = 0; i < W / (50 * u); i++) {
    const tx2 = X + r() * W, th = (30 + r() * 30) * u;
    if (m.snow || r() < 0.4) {
      for (let k = 0; k < 3; k++) poly(x, [tx2 - (14 - k * 3) * u, base - k * th * 0.28, tx2, base - th * 0.5 - k * th * 0.28, tx2 + (14 - k * 3) * u, base - k * th * 0.28], m.night ? '#1a1636' : '#3d6b66', 0);
      if (m.snow) poly(x, [tx2 - 6 * u, base - th * 0.56 - th * 0.25, tx2, base - th * 1.06, tx2 + 6 * u, base - th * 0.56 - th * 0.25], '#fff', 0);
    } else circ(x, tx2, base - th * 0.6, th * 0.45, m.bloom ? (r() < 0.5 ? '#f5b8cf' : '#6fae62') : m.night ? '#1a1636' : '#7a9a55', 0);
  }
  x.fillStyle = m.ground; x.fillRect(X, base - 6 * u, W, 8 * u);
}

export function windowRect(L) {
  return L.portrait ? { x: L.w * 0.06, y: L.sceneY + 8, w: L.w * 0.88, h: L.sceneH - 20 }
    : { x: L.w * 0.2, y: 70, w: L.w * 0.6, h: L.deskY - 150 };
}

export function paintBack(x, L, mood) {
  const m = MOODS[mood];
  const { w, h, deskY } = L;
  const g = x.createLinearGradient(0, 0, 0, deskY);
  g.addColorStop(0, m.wallD); g.addColorStop(1, m.wall);
  x.fillStyle = g; x.fillRect(0, 0, w, h);
  // wallpaper stripes
  x.fillStyle = 'rgba(255,255,255,.035)';
  for (let i = 0; i < w; i += 48) x.fillRect(i, 0, 24, deskY);
  // wainscot
  const wy = deskY - (L.portrait ? 40 : 90);
  x.fillStyle = 'rgba(0,0,0,.16)'; x.fillRect(0, wy, w, deskY - wy);
  x.fillStyle = 'rgba(255,255,255,.1)'; x.fillRect(0, wy, w, 5);

  const R = windowRect(L);
  box(x, R.x - 12, R.y - 12, R.w + 24, R.h + 24, 18, '#f1e2c4', 4);
  x.save(); rr(x, R.x, R.y, R.w, R.h, 8); x.clip();
  skyline(x, R.x, R.y, R.w, R.h, m, 11 + mood);
  x.fillStyle = 'rgba(255,255,255,.08)';
  poly(x, [R.x + R.w * 0.1, R.y, R.x + R.w * 0.22, R.y, R.x + R.w * 0.05, R.y + R.h, R.x - R.w * 0.07, R.y + R.h], 'rgba(255,255,255,.08)', 0);
  x.restore();
  box(x, R.x, R.y, R.w, R.h, 8, null, 4);
  const panes = L.portrait ? 2 : 3;
  for (let i = 1; i < panes; i++) box(x, R.x + R.w * i / panes - 5, R.y, 10, R.h, 0, '#f1e2c4', 3);
  box(x, R.x - 22, R.y + R.h + 8, R.w + 44, 14, 5, '#e2cda6', 4);

  if (!L.portrait) {
    // bookshelf left, corkboard right
    const r = rng(5);
    const sx = 24, sw = Math.max(120, R.x - 80);
    for (let s = 0; s < 2; s++) {
      const sy = 150 + s * 120;
      let bx = sx + 6;
      while (bx < sx + sw - 24) {
        const bw = 12 + r() * 12, bh = 50 + r() * 34;
        const col = ['#c8553d', '#e0a43a', '#3f7cac', '#e8dcc0', '#6a994e', '#8e5ea2'][Math.floor(r() * 6)];
        if (r() < 0.12) { bx += 16; continue; }
        box(x, bx, sy - bh, bw, bh, 3, col, 3);
        x.fillStyle = 'rgba(255,255,255,.4)'; x.fillRect(bx + 3, sy - bh + 10, bw - 6, 4);
        bx += bw + 1;
      }
      box(x, sx - 6, sy, sw + 12, 12, 3, C.wood, 3.5);
    }
    const cx = R.x + R.w + 50, cw = Math.max(120, w - cx - 30);
    box(x, cx, 96, cw, 150, 8, '#c99a62', 4);
    box(x, cx + 8, 104, cw - 16, 134, 4, '#d9ad74', 0);
    for (let i = 0; i < 6; i++) {
      x.save(); x.translate(cx + 34 + (i % 3) * (cw - 68) / 2, 140 + Math.floor(i / 3) * 62); x.rotate((r() - 0.5) * 0.3);
      box(x, -20, -22, 40, 44, 2, ['#fff3a8', '#ffd0dc', '#c8f0d8', C.paper][i % 4], 2.5);
      for (let k = 0; k < 3; k++) line(x, [-12, -8 + k * 9, 12 - k * 4, -8 + k * 9], 2, 'rgba(0,0,0,.25)');
      circ(x, 0, -18, 4, C.red, 2);
      x.restore();
    }
    // darken side walls so characters pop
    const v = x.createLinearGradient(0, 0, w, 0);
    v.addColorStop(0, 'rgba(20,10,30,.35)'); v.addColorStop(0.2, 'rgba(20,10,30,0)'); v.addColorStop(0.8, 'rgba(20,10,30,0)'); v.addColorStop(1, 'rgba(20,10,30,.35)');
    x.fillStyle = v; x.fillRect(0, 0, w, deskY);
  }
  // warm lamp glow
  const lg = x.createRadialGradient(w * 0.8, deskY - 100, 10, w * 0.8, deskY - 100, w * 0.5);
  lg.addColorStop(0, m.night ? 'rgba(255,190,110,.35)' : 'rgba(255,210,140,.22)'); lg.addColorStop(1, 'rgba(255,210,140,0)');
  x.fillStyle = lg; x.fillRect(0, 0, w, deskY);
}

export function paintDesk(x, L, mood) {
  const { w, h, deskY } = L;
  const top = L.portrait ? 16 : 26;
  x.fillStyle = 'rgba(20,10,20,.25)'; x.fillRect(0, deskY - 8, w, 8);
  const g = x.createLinearGradient(0, deskY, 0, h);
  g.addColorStop(0, '#8a4f33'); g.addColorStop(1, '#5a3022');
  x.fillStyle = g; x.fillRect(0, deskY, w, h - deskY);
  const r = rng(3);
  x.strokeStyle = 'rgba(40,15,10,.18)'; x.lineWidth = 2;
  for (let i = 0; i < 26; i++) {
    const y = deskY + top + r() * (h - deskY), x0 = r() * w;
    x.beginPath(); x.moveTo(x0, y); x.bezierCurveTo(x0 + 80, y - 5, x0 + 160, y + 5, x0 + 200 + r() * 200, y); x.stroke();
  }
  x.fillStyle = C.woodL; x.fillRect(0, deskY, w, top);
  x.fillStyle = 'rgba(255,230,190,.35)'; x.fillRect(0, deskY + 3, w, 4);
  line(x, [-5, deskY, w + 5, deskY], 4); line(x, [-5, deskY + top, w + 5, deskY + top], 4);
  if (MOODS[mood].night) { x.fillStyle = 'rgba(30,15,60,.3)'; x.fillRect(0, deskY, w, h - deskY); }
}

// Drifting weather inside the window.
export function weather(x, L, mood, t) {
  const m = MOODS[mood], R = windowRect(L);
  x.save(); rr(x, R.x, R.y, R.w, R.h, 8); x.clip();
  if (m.snow) {
    const n = Math.floor(60 * m.snow) + 8;
    x.fillStyle = 'rgba(255,255,255,.85)';
    x.beginPath();
    for (let i = 0; i < n; i++) {
      const sp = 18 + (i % 5) * 9, d = (i * 97.13) % 1;
      const px = R.x + ((i * 137.5 + Math.sin(t * 0.8 + i) * 14 + t * 8) % R.w + R.w) % R.w;
      const py = R.y + ((i * 71.3 + t * sp + d) % (R.h + 10));
      const s = 1.4 + (i % 3);
      x.moveTo(px + s, py); x.arc(px, py, s, 0, TAU);
    }
    x.fill();
  } else if (m.night) {
    for (let i = 0; i < 8; i++) {
      const a = 0.5 + 0.5 * Math.sin(t * 2 + i * 2);
      circ(x, R.x + ((i * 211) % R.w), R.y + ((i * 53) % (R.h * 0.5)), 2, `rgba(255,255,255,${a})`, 0);
    }
  } else {
    // geese in a V, and petals in spring
    const gx = R.x + ((t * 22) % (R.w + 300)) - 100, gy = R.y + R.h * 0.3 + Math.sin(t * 0.5) * 8;
    for (let i = 0; i < 5; i++) {
      const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1), bx = gx - Math.abs(k) * 18, by = gy + k * 10, f = Math.sin(t * 9 + i) * 5;
      x.beginPath(); x.moveTo(bx - 8, by - f); x.quadraticCurveTo(bx - 3, by - 4, bx, by); x.quadraticCurveTo(bx + 3, by - 4, bx + 8, by - f); fs(x, null, 2.2, 'rgba(50,40,60,.7)');
    }
    if (m.bloom) for (let i = 0; i < 18; i++) {
      const px = R.x + ((i * 151 + t * 30) % R.w), py = R.y + ((i * 67 + t * 22) % R.h);
      ell(x, px + Math.sin(t * 2 + i) * 8, py, 4, 2.5, 'rgba(255,190,215,.9)', 0, t + i);
    }
  }
  x.restore();
}

// ───────── Villains of the shared feed. ~120 units.
export function villain(x, kind, X, Y, s, t, p = {}) {
  x.save(); x.translate(X, Y); x.scale(s * (1 + (p.squash ?? 0)), s * (1 - (p.squash ?? 0)));
  const mad = p.mad, lw = 5;
  const eyes = (dx, y, r = 11) => {
    for (const d of [-1, 1]) {
      circ(x, d * dx, y, r, '#fff', 4); circ(x, d * dx + Math.sin(t * 2) * 2, y + 2, r * 0.45, C.ink, 0);
      line(x, [d * (dx + r + 2), y - r - 8, d * (dx - r), y - r + (mad ? 6 : 0)], 6);
    }
  };
  const mouth = (y, w = 20) => {
    x.beginPath(); x.moveTo(-w, y); x.quadraticCurveTo(0, y + (mad ? 30 : 18), w, y); x.closePath(); fs(x, '#4a1030', 4);
    poly(x, [-w * 0.6, y + 1, -w * 0.3, y + 2, -w * 0.45, y + 10], '#fff', 0); poly(x, [w * 0.6, y + 1, w * 0.3, y + 2, w * 0.45, y + 10], '#fff', 0);
  };
  if (kind === 0) { // rumour mill: a gossiping windmill cloud
    x.save(); x.translate(0, -6); x.rotate(t * (mad ? 5 : 1.5));
    for (let i = 0; i < 4; i++) { x.rotate(TAU / 4); box(x, 10, -10, 62, 22, 4, '#f6e7c8', lw); line(x, [30, -10, 30, 12], 3); line(x, [50, -10, 50, 12], 3); }
    x.restore();
    circ(x, 0, 0, 44, '#ff9f43', lw); eyes(16, -8); mouth(14);
  } else if (kind === 1) { // hype train
    for (let i = 0; i < 3; i++) { const o = (t * 1.5 + i / 3) % 1; circ(x, 24 + o * 20, -50 - o * 30, 8 + o * 10, `rgba(255,255,255,${0.8 - o * 0.8})`, 0); }
    box(x, 14, -54, 22, 30, 3, '#444', lw);
    box(x, -50, -30, 100, 66, 16, '#e84393', lw);
    box(x, -56, -38, 60, 16, 6, '#a8236a', lw);
    for (const d of [-28, 0, 28]) { circ(x, d, 40, 13, '#555', lw); line(x, [d, 40, d + Math.cos(t * 10) * 10, 40 + Math.sin(t * 10) * 10], 3, '#ccc'); }
    eyes(18, -6, 10); mouth(14, 18);
  } else if (kind === 2) { // doomscroll hydra
    for (const d of [-1, 1, 0]) {
      const hx = d * 40 + Math.sin(t * 3 + d * 2) * 6, hy = d ? -14 : -34;
      curve(x, d * 14, 50, d * 50, 30, hx, hy, 24); curve(x, d * 14, 50, d * 50, 30, hx, hy, 15, '#20bf6b');
      x.save(); x.translate(hx, hy); circ(x, 0, 0, 22, '#26de81', lw);
      for (const e of [-1, 1]) { circ(x, e * 8, -4, 6, '#fff36b', 3); line(x, [e * 8, -7, e * 8, -1], 3); }
      line(x, [-9, 10, 9, 10], 4); x.restore();
    }
  } else { // clickbait kraken
    for (let i = 0; i < 5; i++) {
      const a = -40 + i * 20, wv = Math.sin(t * 4 + i) * 10;
      curve(x, a * 0.7, 10, a + wv, 40, a * 1.3 - wv, 58, 20); curve(x, a * 0.7, 10, a + wv, 40, a * 1.3 - wv, 11, '#a55eea');
    }
    x.beginPath(); x.moveTo(-46, 24); x.bezierCurveTo(-60, -80, 60, -80, 46, 24); x.closePath(); fs(x, '#a55eea', lw);
    circ(x, -22, -30, 6, '#c99bff', 0); circ(x, 18, -38, 4, '#c99bff', 0);
    eyes(17, -6); mouth(10, 14);
  }
  x.restore();
}
