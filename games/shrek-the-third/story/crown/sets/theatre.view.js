import { babyBlob } from '../view/models3.js';
import { stage } from '../view/stage.js';
import * as A from '../view/arch.js';
import * as Pt from '../view/paint.js';
import { STAGE_Y as Y, TABLES, TOWER } from './theatre.js';
const PI = Math.PI;

// Hand-painted stormy forest for the scrolling backdrop. Tiles horizontally.
const forest = (x, w, h, r) => {
  const u = h / 1000;
  // draw f(dx) wherever it may touch the canvas
  const wrapX = (cx, rad, f) => { for (const o of [-w, 0, w]) if (cx + o + rad > 0 && cx + o - rad < w) f(cx + o); };
  const soft = (cx, cy, rx, ry, rgb, a) => wrapX(cx, rx, X => { x.save(); x.translate(X, cy); x.scale(1, ry / rx); const g = x.createRadialGradient(0, 0, 0, 0, 0, rx); g.addColorStop(0, `rgba(${rgb},${a})`); g.addColorStop(0.55, `rgba(${rgb},${a * 0.5})`); g.addColorStop(1, `rgba(${rgb},0)`); x.fillStyle = g; x.fillRect(-rx, -rx, rx * 2, rx * 2); x.restore(); });
  // a clump of brush dabs, lit from the upper left
  const clump = (cx, cy, rad, cols, n = 60, flat = 0.75) => {
    const dabs = cols.map(() => []);
    for (let i = 0; i < n; i++) {
      const a = r() * 6.283, d = Math.sqrt(r()), px = Math.cos(a) * d, py = Math.sin(a) * d;
      const lit = Math.max(0, Math.min(0.999, 0.5 - py * 0.45 - px * 0.2 + (r() - 0.5) * 0.45));
      dabs[Math.floor(lit * cols.length)].push([px * rad, py * rad * flat, rad * (0.1 + r() * 0.16), r() * 3]);
    }
    wrapX(cx, rad * 1.3, X => dabs.forEach((L, k) => { x.fillStyle = cols[k]; x.beginPath(); for (const [px, py, s, t] of L) { x.moveTo(X + px + s, cy + py); x.ellipse(X + px, cy + py, s * 1.3, s * 0.75, t, 0, 6.3); } x.fill(); }));
  };
  const trunk = (cx, top, base, tw, body, light, dark) => {
    const N = 10, ph = r() * 6, lean = (r() - 0.5) * 60 * u, L = [], R = [];
    for (let i = 0; i <= N; i++) {
      const v = i / N, y = top + (base - top) * v, c = lean * (1 - v) + Math.sin(v * 5 + ph) * tw * 0.35, hw = tw * (0.35 + v * 0.25 + Math.pow(v, 6) * 0.9) + (r() - 0.5) * tw * 0.08;
      L.push([c - hw, y]); R.push([c + hw, y]);
    }
    const strip = (X, a, b, col) => { x.fillStyle = col; x.beginPath(); for (let i = 0; i <= N; i++) x.lineTo(X + L[i][0] + (R[i][0] - L[i][0]) * a, L[i][1]); for (let i = N; i >= 0; i--) x.lineTo(X + L[i][0] + (R[i][0] - L[i][0]) * b, L[i][1]); x.fill(); };
    const bark = Array.from({ length: 14 }, () => [0.15 + r() * 0.7, r() * 0.9, 0.05 + r() * 0.12]);
    const limbs = [-1, 1, -1].map((s, i) => [s, 0.05 + i * 0.08 + r() * 0.06, tw * (1.2 + r() * 1.5)]);
    wrapX(cx, tw * 6 + 80 * u, X => {
      x.strokeStyle = body; x.lineCap = 'round';
      for (const [s, v, len] of limbs) { const i = Math.round(v * N), sx = X + (L[i][0] + R[i][0]) / 2, sy = L[i][1]; x.lineWidth = tw * 0.22; x.beginPath(); x.moveTo(sx, sy); x.quadraticCurveTo(sx + s * len * 0.6, sy - len * 0.1, sx + s * len, sy - len * 0.8); x.stroke(); }
      strip(X, 0, 1, body); strip(X, 0, 0.22, light); strip(X, 0.68, 1, dark);
      x.strokeStyle = dark; x.lineWidth = Math.max(1, tw * 0.06);
      for (const [k, v, len] of bark) { const i = Math.floor(v * N), sx = X + L[i][0] + (R[i][0] - L[i][0]) * k; x.beginPath(); x.moveTo(sx, L[i][1]); x.lineTo(sx + tw * 0.05, L[i][1] + (base - top) * len); x.stroke(); }
    });
  };
  // storm sky
  Pt.grad(x, w, h, ['#1c2436', '#34425a', '#4a5a66', '#3e5448', '#26361f', '#1a2414']);
  for (let i = 0; i < 70; i++) soft(r() * w, r() * h * 0.4, (80 + r() * 160) * u, (30 + r() * 50) * u, r() < 0.5 ? '120,140,170' : '14,18,30', 0.45);
  for (let i = 0; i < 26; i++) clump(r() * w, h * (0.05 + r() * 0.3), (60 + r() * 70) * u, ['rgba(30,36,54,0.5)', 'rgba(70,84,110,0.4)', 'rgba(130,146,170,0.3)'], 30, 0.4);
  // far hills and misty pines
  const hill = (y, amp, col, ph) => { x.fillStyle = col; x.beginPath(); x.moveTo(0, h); for (let i = 0; i <= 64; i++) { const t = i / 64 * 6.2832; x.lineTo(i / 64 * w, y + (Math.sin(t * 2 + ph) + Math.sin(t * 5 + ph * 2) * 0.4) * amp); } x.lineTo(w, h); x.fill(); };
  hill(h * 0.5, 40 * u, '#3c4c5c', 1); hill(h * 0.58, 30 * u, '#34483e', 3);
  for (let i = 0; i < 60; i++) { const cx = r() * w, b = h * (0.6 + r() * 0.06), th = (90 + r() * 120) * u, tw = th * 0.22; wrapX(cx, tw, X => Pt.poly(x, [[X, b - th], [X + tw, b], [X - tw, b]], '#2f4240')); }
  for (let i = 0; i < 12; i++) soft(i / 12 * w, h * 0.6, 260 * u, 70 * u, '120,150,150', 0.3);
  const far = ['#24382e', '#2e4636', '#3c5640'], mid = ['#16261a', '#223a22', '#33502a', '#4a6a34'], near = ['#0e1a10', '#182a16', '#27421e', '#3e5e28'];
  for (let i = 0; i < 16; i++) trunk((i + r()) / 16 * w, h * 0.3, h * 0.74, (14 + r() * 10) * u, '#2c3a36', '#3e5048', '#24302c');
  for (let i = 0; i < 40; i++) clump(r() * w, h * (0.28 + r() * 0.2), (70 + r() * 60) * u, far, 50);
  for (let i = 0; i < 10; i++) soft(i / 10 * w + 50, h * 0.68, 300 * u, 60 * u, '110,140,120', 0.28);
  hill(h * 0.74, 12 * u, '#2a3c22', 2);
  for (let i = 0; i < 9; i++) trunk((i + r() * 0.7) / 9 * w, h * 0.22, h * 0.84, (30 + r() * 16) * u, '#2e2a20', '#4a4a34', '#1c1a14');
  for (let i = 0; i < 34; i++) clump(r() * w, h * (0.2 + r() * 0.22), (80 + r() * 70) * u, mid, 70);
  for (let i = 0; i < 30; i++) clump(r() * w, h * (0.76 + r() * 0.08), (40 + r() * 50) * u, mid, 40, 0.6);
  hill(h * 0.88, 10 * u, '#1e2c18', 4);
  for (let i = 0; i < 5; i++) trunk((i + 0.2 + r() * 0.5) / 5 * w, h * 0.12, h * 0.96, (60 + r() * 25) * u, '#241e16', '#4a4030', '#14100c');
  for (let i = 0; i < 26; i++) clump(i / 26 * w + r() * 60 * u, h * (0.16 + r() * 0.16), (90 + r() * 70) * u, near, 80);
  for (let i = 0; i < 36; i++) clump(r() * w, h * (0.9 + r() * 0.1), (50 + r() * 60) * u, near, 50, 0.55);
  // grass strokes and a few toadstools
  x.lineWidth = 3 * u; x.strokeStyle = 'rgba(90,120,50,0.5)'; x.beginPath();
  for (let i = 0; i < 500; i++) { const gx = r() * w, gy = h * (0.8 + r() * 0.2); x.moveTo(gx, gy); x.lineTo(gx + (r() - 0.5) * 14 * u, gy - (8 + r() * 16) * u); } x.stroke();
  for (let i = 0; i < 9; i++) { const mx = (0.05 + r() * 0.9) * w, my = h * (0.86 + r() * 0.08), s = (8 + r() * 8) * u; x.fillStyle = '#a89a80'; x.fillRect(mx - s * 0.25, my - s, s * 0.5, s); Pt.ell(x, mx, my - s, s, s * 0.55, '#8a2a20'); Pt.circ(x, mx - s * 0.3, my - s * 1.15, s * 0.15, '#d8d0c0'); }
  // canvas weave, seams and grime
  x.fillStyle = 'rgba(0,0,0,0.05)'; for (let i = 0; i < h; i += 4) x.fillRect(0, i, w, 1.5);
  x.fillStyle = 'rgba(0,0,0,0.18)'; for (let i = 0; i < 4; i++) x.fillRect(i / 4 * w + w / 8, 0, 2 * u, h);
  Pt.grime(x, w, h, r, 40, 0.18);
};

export const build = stage(async S => {
  const G = S.G, grad = S.is('grad'), R = S.rand;
  const dark = 'w#3a2618', red = grad ? 'c#1e4a5a' : 'c#7a1418', gold = 'm#b88a38';

  // ---- auditorium
  G.floor('planks_worn|~old', -12, 0, 12, 19, 0);
  G.ceil('w#2a1c14', -13, -10, 13, 19, 9.5);
  A.walls(G, -12, 0, 12, 19, (s, w) => {
    if (s === 'n') return;
    A.wall(G, 'brick|#8a7a78|~old', w, 9.5);
    A.wainscot(G, 'w#4a2e1e', 'w#5a3a24', w, 1.3);
    const n = s === 's' ? 3 : 4;
    for (let i = 0; i < n; i++) {
      const x = -w / 2 + w * (i + 0.5) / n, aw = w / n - 1.2;
      A.panel(G, 'p#2a2230', x, 1.3, aw, 5.6, 0.05, { z: 0.03 });
      A.frame(G, 's#6a6070', x, 1.3, aw, 5.6, 0.35, 0.5);
      if (s !== 's') { G.drape(red, x - aw / 2 + 0.5, 1.4, 0.3, 1.1, 4.2, { gather: 0.5, side: -1 }); G.drape(red, x + aw / 2 - 0.5, 1.4, 0.3, 1.1, 4.2, { gather: 0.5, side: 1 }); }
      else { for (let k = 0; k < 3; k++) { G.box('w#4a2e1e', x, 1.8 + k * 0.8, 0.2, aw - 1, 0.06, 0.35); for (let b = 0; b < 12; b++) A.bottle(G, x - aw / 2 + 0.8 + b * (aw - 1.6) / 11, 1.86 + k * 0.8, 0.2, R.pick(['#2a5a2a', '#7a3a1a', '#8a6a20']), 1.3); } }
    }
    for (let i = 0; i <= n; i++) { const x = -w / 2 + w * i / n; A.column(G, 's#6a6070', Math.max(-w / 2 + 0.4, Math.min(w / 2 - 0.4, x)), 0.4, 0.32, 8); if (i > 0 && i < n) A.sconce(G, S, x, 3.2); }
    A.moulding(G, 's#6a6070', w, 8, 0.5, 0.4);
  });
  for (let z = 2; z < 19; z += 4) G.box(dark, 0, 8.8, z, 24, 0.6, 0.5);
  // bar
  G.box('w#4a2a1a', 0, 0, 18, 10, 1.05, 1); G.box('w#6a4028', 0, 1.05, 18, 10.3, 0.1, 1.3);
  for (let i = 0; i < 8; i++) G.box(gold, -4.4 + i * 1.25, 0.2, 17.48, 0.9, 0.7, 0.04);
  // tables
  const seats = [];
  TABLES.forEach(([x, z], i) => {
    if (grad) return;
    G.at(x, 0, z, i, () => { A.roundTable(G, 0.85, 0.78, 'w#4a2e1e', { cloth: 'c#d8ccb8', drop: 0.62 }); });
    G.lathe('e#ff8a30', x, 0.8, z, [[0.05, 0], [0.09, 0.08], [0.06, 0.18]], { seg: 8 }); S.glow([x, 0.95, z], 1.8, '#ff8030', 0.4);
    for (let k = 0; k < 3; k++) { const a = k * 2.1 + i; G.cyl('g#e8e0d0', x + Math.sin(a) * 0.5, 0.8, z + Math.cos(a) * 0.5, 0.16, 0.02, { seg: 10 }); A.mug(G, x + Math.sin(a + 0.6) * 0.55, 0.8, z + Math.cos(a + 0.6) * 0.55, 'g#8a2a2a'); }
    S.blob(x, z, 1.4);
    for (const a of [-1.9, -0.9, 0.9, 1.9, 0]) {
      const cx = x + Math.sin(a) * 1.25, cz = z + Math.cos(a) * 1.25;
      if (i === 1 || i === 2) { if (a !== 0 && Math.abs(a) > 1) continue; }
      G.at(cx, 0, cz, a + PI, () => A.chair(G, 'w#4a2e1e', 'c#6a1a1a'));
      if (i !== 1 && i !== 2) seats.push([cx, 0, cz, Math.atan2(-cx * 0.3, -cz)]);
    }
  });
  if (grad) {
    // Raked rows packed with laughing babies.
    const rows = [];
    for (let r = 0; r < 8; r++) {
      const z = 2.6 + r * 1.5, y = r * 0.35; G.box('w#3a2618', 0, 0, z, 22, y + 0.3, 1.5, { b: 0 });
      if (r % 2 === 0) rows.push(S.make(g => { for (let k = 0; k < 2; k++) for (let c = -11; c <= 11; c++) { const zz = z + k * 1.5, yy = y + k * 0.35 + 0.3, x = c * 0.9 + (k % 2) * 0.45; g.at(x, yy, zz, PI + x * 0.04, () => babyBlob(g, c + 12 + r + k), 1.7); } }));
    }
    rows.forEach(m => S.root.add(m)); S.tick((dt, t) => rows.forEach((m, i) => { m.position.y = Math.abs(Math.sin(t * 8 + i * 1.7)) * 0.12; }));
    G.at(0, 0, 17.4, PI, () => { G.box('w#3a2618', 0, 4.6, 0, 14, 2, 0.1); G.card(S.painted(1024, 140, (x, w, h, r) => { x.fillStyle = '#e8d8b0'; x.fillRect(0, 0, w, h); Pt.grime(x, w, h, r, 20, 0.2); Pt.fit(x, 'Well Done, Daddy', w / 2, h / 2, w * 0.9, h * 0.7, { color: '#7a1a1a' }); }, { glow: 0.3 }), 0, 4.7, 0.06, 13.6, 1.8); });
  } else { seats.sort(() => R() - 0.5); S.crowd(40, 'audience', seats, 'sit', { name: 'crowd' }); }

  // ---- proscenium and stage
  G.box('planks|~worn', 0, 0, -5, 26, Y, 10, { b: 0 });
  G.box('w#4a2a1a', 0, 0, 0.03, 16, Y - 0.1, 0.08);
  for (let i = 0; i < 10; i++) G.box(gold, -7.2 + i * 1.6, 0.25, 0.08, 1.2, 0.6, 0.04);
  G.box('w#6a4028', 0, Y - 0.12, 0.05, 16.2, 0.14, 0.3);
  G.stairs('w#5a3a24', 6.8, 0, 3, 2.2, Y, 3, 6);
  // footlights
  for (let i = -6; i <= 6; i++) { if (i > 4) continue; G.dome('m#6a5a40', i * 1.2, Y, -0.15, 0.16, 0.14, { a0: -PI / 2, a1: PI / 2 }); G.ball('E#ffc070', i * 1.2, Y + 0.08, -0.2, 0.07); }
  S.glow([0, Y + 0.2, -0.3], 6, '#ffb060', 0.15);
  G.at(0, 0, 0, 0, () => {
    A.wall(G, 'p#3a2c40', 26, 11, [{ x: 0, w: 16, h: 8.2, kind: 'round', rise: 2.2 }], 0.5);
    A.frame(G, gold, 0, 0, 16, 8.2, 0.45, 0.5, { rise: 2.2, z: 0.1 });
    A.frame(G, 'w#5a1a20', 0, 0, 17, 8.7, 0.5, 0.3, { rise: 2.6, z: 0.05 });
    G.extrude(gold, A.starPts(0.8, 0.45, 8), 0.2, 0, 8.9, 0.3, { b: 0.03 });
    for (const s of [-1, 1]) { A.column(G, 's#8a7a80', s * 9.6, 0.4, 0.4, 8.5, { cap: gold }); A.hangBanner(S, G, s * 11, 3, 1.3, 3.4, Pt.banner({ bg: '#5a1420' })); }
  });
  // curtains
  for (const s of [-1, 1]) G.drape(red, s * 7.2, Y, -0.7, 3.2, 7, { gather: 0.55, side: s, depth: 0.16, folds: 9 });
  for (let i = 0; i < 6; i++) G.surf(red, 10, 4, (u, v) => [-8 + i * 16 / 6 + u * 16 / 6, 8.6 - v * (1.2 + Math.sin(u * PI) * 0.9), -0.6 + Math.sin(v * 9) * 0.05 + Math.sin(u * PI) * 0.15], { flip: true, k: (u, v) => 0.7 + 0.3 * Math.sin(v * 9) });
  G.box(gold, 0, 8.4, -0.55, 16.4, 0.2, 0.2);
  // stage house
  A.walls(G, -13, -10, 13, -0.5, (s, w) => { if (s === 's') return; A.wall(G, 'brick|#8a7a78|~old', w, 11, s === 'n' ? [{ x: -11, w: 2.6, h: 4.4, kind: 'flat' }] : []); });
  G.ceil('w#1e1612', -13, -10, 13, 0, 11);
  for (let i = 0; i < 6; i++) { G.rod('m#2a2a2e', [-9, 9 + (i % 2) * 0.6, -2 - i * 1.3], [9, 9 + (i % 2) * 0.6, -2 - i * 1.3], 0.05); }
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) G.at(s * 8.6, Y, -2.5 - i * 2.4, s * 0.3, () => G.drape('c#1a1620', 0, 0, 0, 2.4, 8, { depth: 0.12 }));
  // backstage clutter
  for (let i = 0; i < 8; i++) G.cyl('c#a08860', 12.7, Y + 1.5, -1.5 - i * 0.5, 0.02, 9, { seg: 4 });
  G.box('w#5a3a24', 12.8, Y + 1.4, -3.3, 0.2, 0.15, 4.5);
  for (let i = 0; i < 4; i++) G.ball('c#a08868', 12.5, Y + 3 + i * 0.7, -2 - i, 0.18, 0.3, 0.18);
  A.crate(G, 12, Y, -7.5, 1, 0.2); A.crate(G, 12.1, Y + 1, -7.6, 0.7, 0.6); A.barrel(G, 10.6, Y, -9.2);
  for (let i = 0; i < 3; i++) G.rot(9 + i * 0.3, Y, -9.6 + i * 0.12, -0.12, 0, 0, () => G.box(['p#4a6a8a', 'p#8a6a4a', 'p#5a7a4a'][i], 0, 0, 0, 2.5, 3.5, 0.06));
  // bellows and crank
  G.at(9.9, Y, -5.5, -PI / 2, () => { G.box('w#5a3a24', 0, 0, 0, 0.8, 0.9, 0.8); G.box('c#6a4a30', 0, 0.9, 0, 0.7, 0.35, 1, { top: [0.8, 0.9] }); G.box('w#7a5030', 0, 1.25, 0, 0.75, 0.06, 1.1); G.rod('m#b08a40', [0, 1.05, 0.5], [0, 1.2, 1.3], 0.08, { r2: 0.04 }); });
  G.at(-10.3, Y, -7.5, PI / 2, () => { G.box('w#5a3a24', 0, 0, 0, 0.5, 1.2, 0.5); G.rot(0, 1.1, 0.3, PI / 2, 0, 0, () => { G.ring('w#7a5030', 0, 0, 0, 0.5, 0.05); for (let i = 0; i < 4; i++) G.box('w#7a5030', 0, -0.03, 0, 1, 0.06, 0.06, { ry: i * PI / 4 }); }); });
  // thunder sheet
  G.box('m#8a8c94', -12, Y + 1, -2, 0.03, 2.2, 1.2);

  // scrolling painted backdrop
  const bdTex = S.tex(grad ? 1024 : 2048, grad ? 512 : 1024, grad ? (x, w, h, r) => { Pt.grad(x, w, h, ['#16303a', '#2a4a50']); Pt.grime(x, w, h, r, 30, 0.2); } : forest, { repeat: true });
  const bd = S.make(g => g.card(S.texMat(bdTex, { rough: 0.95, glow: 0.14 }), 0, 0, 0, 15, 7.2, [0, 0, grad ? 1.2 : 1, 1]));
  S.prop('backdrop', bd);
  bd.userData.set = v => { bdTex.offset.x = v; };
  for (const s of [-1, 1]) G.cyl('w#5a3a24', s * 7.6, Y, -8.6, 0.25, 7.6, { seg: 10 });
  G.box('w#3a2618', 0, Y + 7.2, -8.6, 15.6, 0.3, 0.4);

  if (grad) {
    const m = S.painted(1024, 160, (x, w, h, r) => { x.fillStyle = '#e8d8b0'; x.fillRect(0, 0, w, h); Pt.grime(x, w, h, r, 20, 0.2); Pt.fit(x, 'Congratulations, Class of Whenever', w / 2, h / 2, w * 0.92, h * 0.6, { color: '#7a1a1a' }); });
    G.card(m, 0, Y + 4.6, -3, 10, 1.56);
    for (const s of [-1, 1]) G.cyl('c#c8b890', s * 5, Y + 6.1, -3, 0.02, 3, { seg: 4 });
    G.drape('c#1e4a5a', 0, Y, -6.5, 18, 9, { depth: 0.2, folds: 30, back: false });
    S.light([0, 7, 3], '#ffb060', 160, 30, { type: 'spot', target: [0, Y, -3], angle: 0.5 });
    S.light([0, 7, 8], '#ffb070', 120, 30); S.light([0, 5, -2], '#ffc080', 40, 14); S.light([-7, 6, 12], '#ff9a50', 60, 20); S.light([7, 6, 12], '#ff9a50', 60, 20);
    S.shaft([3, 8.5, 4], [0, Y, -3], 0.3, 2.2, '#ffc080', 0.15);
    return;
  }

  // tower flat
  const tower = await S.glb('stagetower', 0, 0, 0, 0, 1, { live: true });
  S.prop('tower', tower);

  // ---- backstage passage
  G.box('planks_worn', -11, 0, -16.5, 3.2, Y, 13, { b: 0 });
  for (const s of [-1, 1]) G.box('brick|#8a7a78|~old', -11 + s * 1.8, 0, -15.2, 0.4, 5.5, 10.4, { b: 0 });
  G.ceil('w#2a1c14', -13, -20.5, -9, -10, 5);
  for (let z = -12; z > -20; z -= 3) { G.at(-9.4, Y, z, -PI / 2, () => A.sconce(G, S, 0, 2.2)); G.at(-12.6, Y, z - 1, PI / 2, () => A.picture(S, G, 0, 1.2, 0.9, 1.3, Pt.parchment('Tonight!', 'The Dashing\nPrince\n\nHalf price\nsoup', { ts: 0.14 }), { frame: 'w#3a2618' })); }
  // star door
  G.at(-11, Y, -21.5, 0, () => { A.wall(G, 'brick|#8a7a78|~old', 3.4, 4, [{ x: 0, w: 2.4, h: 3, kind: 'flat' }], 0.3, 0, 0.15); });
  for (const s of [-1, 1]) G.box('brick|#8a7a78|~old', -11 + s * 1.8, 0, -21, 0.4, 6, 2.4, { b: 0 });
  G.ceil('w#2a1c14', -13, -22, -9, -20, 5.2);
  const starM = S.painted(256, 256, (x, w, h) => { x.clearRect(0, 0, w, h); Pt.star(x, w / 2, h / 2, w * 0.5, '#e8b830'); Pt.lines(x, 'Prince\nCharming', w / 2, h * 0.54, w * 0.42, h * 0.1, { color: '#5a2a10' }); }, { cut: 0.5 });
  const door = new S.THREE.Group(), inner = S.make(g => { g.box('w#6a2a2a', 1.2, 0, 0, 2.4, 3, 0.1); g.card(starM, 1.2, 1.5, 0.06, 1.1, 1.1); g.ball(gold, 2.1, 1.2, 0.1, 0.07); });
  door.add(inner); door.userData.set = v => { inner.rotation.y = v * 1.7; };
  S.prop('stardoor', door);

  // ---- alley
  G.stairs('s#5a5a64', -11, 0, -26, 3.2, Y, 3, 5, { ry: PI });
  G.floor('cobble|~wet', -16, -70, -7, -19, 0);
  G.span('brick|#8a7a78|~old', -17, 0, -56, -15.5, 13, -19, { b: 0 }); G.span('stone_rough|~old', -7.5, 0, -56, -6, 11, -19, { b: 0 });
  G.span('brick|#8a7a78|~old', -17, 0, -20.4, -12.8, 13, -19, { b: 0 }); G.span('brick|#8a7a78|~old', -9.2, 0, -20.4, -6, 13, -19, { b: 0 }); G.span('brick|#8a7a78|~old', -13, 5.2, -20.4, -9, 13, -19, { b: 0 });
  for (const [x, r] of [[-15.5, PI / 2], [-7.5, -PI / 2]]) G.at(x, 0, -37, r, () => {
    for (let i = -3; i <= 3; i++) for (let j = 0; j < 2; j++) { if (r > 0 && i === -1 && j === 0) continue; A.window_(G, i * 4.5, 4.5 + j * 4 - (j ? 0 : 0), 1.3, 2, { trim: 's#5a5660', z: 0.02, glass: R() < 0.3 ? 'o#c88a40' : 'g#141824' }); }
    G.cyl('m#3a3a40', 7, 0, 0.2, 0.1, 12, { seg: 8 });
    A.moulding(G, 's#55505a', 34, 3.8, 0.25, 0.25);
  });
  await S.glb('vanity', -15, 0, -31, PI / 2, 1.1);
  G.at(-15.15, 1.72, -30.6, PI / 2, () => { G.push(0, 0, 0, 0, 0, 0.12); S.pic(0, 0, 0, 0.36, 0.46, (x, w, h, r) => { x.fillStyle = '#f0e8d0'; x.fillRect(0, 0, w, h); x.save(); x.translate(w * 0.08, h * 0.06); Pt.portrait({ bg: ['#8ab0e0', '#c8a0d8'], hair: '#e8e8f4', updo: true, cloth: '#d070a0', glasses: true, crown: true })(x, w * 0.84, h * 0.66, r); x.restore(); Pt.lines(x, 'Never give up,\nmy little prince!', w / 2, h * 0.85, w * 0.9, h * 0.09, { color: '#a02a50', font: Pt.BODY }); }, { px: 256 }); G.pop(); });
  G.at(-13.9, 0, -31.9, 0, () => A.stool(G, 'w#5a3a28', 0.55, 0.25));
  // costume rack
  G.at(-15, 0, -27.5, PI / 2, () => { G.rod('m#4a4a50', [-1, 1.9, 0], [1, 1.9, 0], 0.03); for (const s of [-1, 1]) G.rod('m#4a4a50', [s, 0, 0], [s, 1.9, 0], 0.03); for (let i = 0; i < 6; i++) G.box('c' + ['#6a7aa0', '#a03a3a', '#c8b890', '#4a6a4a', '#7a5a8a', '#d8d8e0'][i], -0.75 + i * 0.3, 0.7 + (i % 2) * 0.2, 0, 0.14, 1.15 - (i % 2) * 0.2, 0.55, { b: 0.05 }); });
  // rubbish
  A.crate(G, -8.4, 0, -37.4, 1.2, 0.1); A.crate(G, -8.3, 0, -38.7, 1.1, -0.2); A.crate(G, -8.4, 1.2, -37.6, 0.8, 0.5);
  A.barrel(G, -8.2, 0, -28); A.barrel(G, -8.3, 0, -29, 0.9); A.barrel(G, -14.9, 0, -42); A.barrel(G, -14.8, 0, -43.1, 1.1);
  for (let i = 0; i < 5; i++) G.ball('c#6a6458', -14.8 + R() * 0.6, 0.3, -35 - i * 0.6, 0.4, 0.35, 0.35, { lump: 0.15, seed: i });
  for (let i = 0; i < 6; i++) S.decal('puddle', [-13.5 + R() * 4, 0.01, -28 - R() * 18], [0, 1, 0], 1.5 + R());
  // washing line
  for (const z of [-40, -46]) { G.tube('f#8a8070', [[-15.5, 7, z], [-11.5, 6.3, z + 1], [-7.5, 7, z + 2]], 0.02, { seg: 3 }); for (let i = 1; i < 6; i++) G.box('c' + R.pick(['#8a8490', '#6a5a6a', '#a09a90']), -15.5 + i * 1.33, 5.3 + Math.abs(i - 3) * 0.15, z + i * 0.33, 0.9, 1.1, 0.03, { ry: -0.24, b: 0 }); }
  // view out: rooftops and the castle on the hill
  for (let i = 0; i < 26; i++) { const x = -60 + i * 4 + R() * 3, z = -75 - R() * 40, h = 5 + R() * 8; G.box('p#2a3048', x, -2, z, 6, h, 6, { b: 0 }); G.hip('h#1e2438', x, h - 2, z, 6.5, 4, 6.5); if (R() < 0.6) G.box('e#e8a040', x + R.range(-2, 2), h * 0.5, z + 3.05, 0.8, 1.2, 0.1, { b: 0 }); }
  G.ball('r#1e2a3a', -14, -10, -190, 90, 40, 50, { seg: 16 });
  A.farCastle(G, -14, 24, -190, 0.75, { stone: 'p#5a6a98', roof: 'h#3a4470', lit: true });
  G.noShadow(g => { g.ball('E#c8d8ff', 10, 95, -260, 7); g.card(S.painted(256, 256, (x, w, h, r) => { Pt.grad(x, w, h, ['#070c24', '#1a2a5a', '#3a4a7a']); for (let i = 0; i < 120; i++) Pt.circ(x, r() * w, r() * h * 0.7, r() * 1.2, 'rgba(255,255,255,0.8)'); }, { glow: 1 }), -14, -20, -320, 700, 400); });
  S.glow([10, 95, -255], 60, '#8098ff', 0.5);

  // ---- lights
  S.light([5, 8.5, 8], '#ffd8a0', 260, 40, { type: 'spot', target: [0, Y, -3.5], angle: 0.42, name: 'spotA' });
  S.light([-5, 8.5, 8], '#ffc890', 200, 40, { type: 'spot', target: [-1, Y, -3.5], angle: 0.42, name: 'spotB' });
  S.light([-14, 2.4, -31], '#ffb060', 14, 9);
  S.light([0, 4, 9], '#ff9a50', 40, 22);
  S.light([-11, 9, -40], '#7090ff', 90, 30);
  S.light([0, 3, -1], '#ffb070', 20, 10);
  S.light([-11, 4, -15], '#ffa860', 25, 12);
  for (const s of [-1, 1]) { G.cyl('m#2a2a2e', s * 5, 8.3, 8, 0.3, 0.6, { seg: 10 }); G.ball('E#ffe0b0', s * 5, 8.4, 7.8, 0.22); S.glow([s * 5, 8.4, 7.8], 3, '#ffd090', 0.6); S.shaft([s * 5, 8.4, 7.8], [s * 1.5, Y, -3.5], 0.25, 2.4, '#ffd8a0', 0.05); }
  S.hooks.spots = on => { for (const k of ['spotA', 'spotB']) { const l = S.state[k]; if (l) { l.userData ||= {}; l.userData.base ??= l.intensity; l.intensity = on ? l.userData.base : l.userData.base * 0.15; } } };
  S.onReset(() => S.hooks.spots(true));
});
