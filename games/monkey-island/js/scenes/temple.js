import * as A from '../paint.js';
import { lamp, icon, motes, fogBank, star } from '../props.js';
const { W, H, TAU, rng, css, mix, lit, dim, lin, rad, poly, blob, ell, rect, line, taper, glow, haze, shade, dabs, clipped } = A;
const CX = 900;
const STONE = '#7a8a80', MOSS = '#4a8a4a';

function moss(g, r, x, y, w, n = 30) {
  for (let i = 0; i < n; i++) { const px = x + r.jit(w / 2), py = y + r.jit(8); ell(g, px, py, r.range(8, 20), r.range(5, 10), r.pick(['#4a8a4a', '#6aa84a', '#2e6a48', '#8ac05a'])); if (r() < 0.25) taper(g, px, py, px + 3, py + 20, px + r.jit(5), py + r.range(24, 60), 9, 2, '#3e7a48', 4); }
}
function carved(g, r, path, c, box, lightDir = 1) {
  const [x, y, w, h] = box;
  path(); g.fillStyle = lin(g, x + (lightDir > 0 ? w : 0), y, x + (lightDir > 0 ? 0 : w), y + h, [lit(c, 0.3, '#e8f0c0'), c, dim(c, 0.55, '#0e2a30')]); g.fill();
  clipped(g, path, () => {
    dabs(g, r, x, y, w, h, c, Math.round(w * h / 600), { len: 26, wid: 9, spread: 3, amt: 0.16, a: 0.4 });
    for (let i = 0; i < w * h / 9000; i++) { let px = x + r() * w, py = y + r() * h; const pts = [[px, py]]; for (let j = 0; j < 4; j++) { px += r.jit(22); py += r.range(8, 26); pts.push([px, py]); } line(g, pts, 'rgba(15,35,40,0.45)', 2.5); }
  });
  path(); g.strokeStyle = 'rgba(10,30,35,0.6)'; g.lineWidth = 4; g.stroke();
}
function vine(g, r, x, y, len, sway = 0) {
  const pts = []; for (let i = 0; i <= 8; i++) pts.push([x + Math.sin(i * 0.9 + x) * 10 + sway * (i / 8) ** 2, y + (len * i) / 8]);
  line(g, pts, '#1e4a3a', 5, true);
  for (let i = 1; i < 16; i++) { const u = i / 16, px = x + Math.sin(u * 7.2 + x) * 10 + sway * u * u, py = y + len * u, s = i % 2 ? 1 : -1; ell(g, px + s * 9, py, 11, 6, (i + Math.round(x)) % 3 ? '#3e8a50' : '#6ab05a', s * 0.6); }
}

export default {
  castScale: { figaro: 1.25 },
  paint(g) {
    const r = rng(505);
    A.sky(g, [[0, '#0e3a48'], [0.5, '#2a7a70'], [1, '#a8c890']], 760);
    glow(g, 1250, 120, 600, '#c8ffd0', 0.35);
    // depth layers of trunks and canopy
    const layers = [['#5aa890', '#7ac0a0', 0.5], ['#3a8478', '#4a9a88', 0.7], ['#1f5a5c', '#2a6e68', 1]];
    layers.forEach(([c, c2, k], li) => {
      for (let i = 0; i < 9; i++) { const x = r() * W, w = r.range(20, 60) * k * 1.4; taper(g, x, 780, x + r.jit(40), 400, x + r.jit(60), -20, w * 1.3, w * 0.8, c, 8); }
      for (let i = 0; i < 16; i++) A.foliage(g, r, r() * W, r() * 200 + li * 20 - 40, 180, 110, { base: c, light: c2, dark: dim(c, 0.2, '#0e3a48'), n: 50, leaf: 26 });
      for (let i = 0; i < 12; i++) A.foliage(g, r, r() * W, 640 + r() * 80, 160, 90, { base: c, light: c2, dark: dim(c, 0.25, '#0e3a48'), n: 50, leaf: 22 });
      haze(g, 800, 560, 900, '#b8f0c8', 0.22 - li * 0.05, 0.3);
    });
    // waterfall glimpse on the right
    rect(g, 1330, 250, 90, 420, lin(g, 1330, 0, 1420, 0, ['#8ad0c8', '#e0fff4', '#8ad0c8']));
    A.ridge(g, r, [[1280, 700], [1290, 300], [1330, 240], [1340, 700]], '#2a5a5c', 6, 720);
    for (let i = 0; i < 20; i++) { const x = 1336 + r() * 80; line(g, [[x, 260 + r() * 100], [x, 500 + r() * 160]], 'rgba(255,255,255,0.5)', 3); }
    A.foliage(g, r, 1380, 230, 130, 60, { base: '#2a6a5a', light: '#7ab880', dark: '#143a44', n: 80, leaf: 18 });
    haze(g, 1380, 660, 160, '#e0fff4', 0.6, 0.5);

    // stepped pyramid behind the head
    for (let i = 0; i < 6; i++) {
      const w = 900 - i * 120, y = 700 - i * 92, x = CX - w / 2;
      carved(g, r, () => { g.beginPath(); g.rect(x, y - 92, w, 92); }, mix('#4e6e6a', '#6a8a80', i / 6), [x, y - 92, w, 92]);
      rect(g, x - 8, y - 96, w + 16, 14, '#8aa898'); rect(g, x, y - 82, w, 14, 'rgba(10,30,35,0.35)');
      for (let k = x + 20; k < x + w - 30; k += 46) { g.strokeStyle = 'rgba(15,40,40,0.4)'; g.lineWidth = 3; g.strokeRect(k, y - 56, 28, 28); rect(g, k + 10, y - 46, 8, 8, 'rgba(15,40,40,0.4)'); }
      moss(g, r, x + r() * w, y - 94, 120, 16);
    }
    // ground
    rect(g, 0, 700, W, 200, lin(g, 0, 700, 0, 900, ['#4a7a58', '#3a5a48', '#1a3034']));
    blob(g, [[-50, 760], [500, 716], [1300, 716], [1650, 770], [1650, 900], [-50, 900]], lin(g, 0, 716, 0, 900, ['#c8b088', '#8a8068', '#3a4040']), true, 0.6);
    clipped(g, () => blob(g, [[-50, 760], [500, 716], [1300, 716], [1650, 770], [1650, 900], [-50, 900]], null, true, 0.6), () => {
      let y = 722, h = 20;
      while (y < 900) { let x = -r() * 100; while (x < W) { const w = h * r.range(3, 5); g.strokeStyle = 'rgba(30,45,45,0.4)'; g.lineWidth = 2.5; g.strokeRect(x, y, w, h); if (r() < 0.3) rect(g, x, y, w, h, 'rgba(40,90,60,0.18)'); x += w; } y += h; h *= 1.25; }
      dabs(g, r, 0, 716, W, 190, '#8a8a70', 200, { len: 30, wid: 6, a: 0.35 });
    });
    for (let i = 0; i < 40; i++) moss(g, r, r() * W, 712 + r() * 20, 60, 5);

    // THE HEAD
    shade(g, CX, 712, 380, 40, 0.8, '#06181c');
    for (const s of [-1, 1]) { // ears
      carved(g, r, () => ell(g, CX + s * 262, 400, 78, 92), STONE, [CX + s * 262 - 80, 300, 160, 190]);
      ell(g, CX + s * 270, 404, 44, 56, '#3e5454'); g.beginPath(); g.arc(CX + s * 270, 404, 26, 0, 4.5); g.strokeStyle = '#6a7e78'; g.lineWidth = 9; g.stroke();
    }
    const skull = () => blob(g, [[CX - 250, 700], [CX - 280, 420], [CX - 220, 230], [CX - 90, 160], [CX, 150], [CX + 90, 160], [CX + 220, 230], [CX + 280, 420], [CX + 250, 700]], null, true, 0.9);
    carved(g, r, skull, STONE, [CX - 280, 150, 560, 560]);
    // crown band
    clipped(g, skull, () => {
      rect(g, CX - 300, 236, 600, 50, lin(g, 0, 236, 0, 286, ['#e8c060', '#a8782a']));
      for (let x = CX - 280; x < CX + 280; x += 40) poly(g, [[x, 261], [x + 20, 242], [x + 40, 261], [x + 20, 280]], '#7a5420');
      rect(g, CX - 300, 286, 600, 16, 'rgba(10,30,35,0.4)');
    });
    poly(g, [[CX, 222], [CX + 34, 261], [CX, 300], [CX - 34, 261]], '#2ac8a0'); g.strokeStyle = '#5a3a14'; g.lineWidth = 5; g.stroke(); poly(g, [[CX, 230], [CX + 14, 258], [CX, 262], [CX - 20, 258]], '#a8ffe0');
    // face mask
    const mask = () => blob(g, [[CX, 330], [CX + 90, 296], [CX + 190, 330], [CX + 200, 430], [CX + 170, 480], [CX + 215, 580], [CX + 190, 700], [CX - 190, 700], [CX - 215, 580], [CX - 170, 480], [CX - 200, 430], [CX - 190, 330], [CX - 90, 296]], null, true, 0.9);
    carved(g, r, mask, '#a3a88e', [CX - 215, 296, 430, 410]);
    // brow and closed, amused eyes
    for (const s of [-1, 1]) {
      ell(g, CX + s * 92, 400, 58, 46, '#4a5e5a');
      ell(g, CX + s * 92, 408, 50, 38, '#2a3e42');
      taper(g, CX + s * 20, 350, CX + s * 90, 300, CX + s * 180, 350, 34, 22, '#c0c0a0', 10);
      taper(g, CX + s * 24, 364, CX + s * 90, 322, CX + s * 176, 362, 10, 8, 'rgba(20,40,40,0.5)', 10);
    }
    blob(g, [[CX - 50, 480], [CX - 30, 440], [CX, 450], [CX + 30, 440], [CX + 50, 480], [CX, 496]], '#8a9078'); g.strokeStyle = 'rgba(10,30,35,0.6)'; g.lineWidth = 4; g.stroke();
    ell(g, CX - 20, 474, 10, 8, '#1e3034'); ell(g, CX + 20, 474, 10, 8, '#1e3034');
    moss(g, r, CX - 120, 176, 200, 40); moss(g, r, CX + 150, 200, 120, 22); moss(g, r, CX - 250, 330, 60, 14); moss(g, r, CX + 262, 318, 70, 12);
    // cheeks' laugh lines
    for (const s of [-1, 1]) line(g, [[CX + s * 70, 470], [CX + s * 150, 500], [CX + s * 186, 560]], 'rgba(30,50,50,0.5)', 6, true);

    // inscription stele on the right
    const sx = 1290;
    shade(g, sx, 730, 90, 16, 0.7, '#06181c');
    carved(g, r, () => blob(g, [[sx - 62, 730], [sx - 58, 560], [sx - 30, 520], [sx + 30, 520], [sx + 58, 560], [sx + 62, 730]], null, true, 0.5), '#8e9884', [sx - 62, 520, 124, 210]);
    g.beginPath(); g.arc(sx, 572, 24, 0.15 * Math.PI, 0.85 * Math.PI); g.strokeStyle = '#2e4444'; g.lineWidth = 6; g.stroke();
    for (const s of [-1, 1]) { g.beginPath(); g.arc(sx + s * 13, 566, 7, Math.PI * 1.1, Math.PI * 1.9); g.lineWidth = 4; g.stroke(); }
    for (let j = 0; j < 6; j++) for (let i = 0; i < 9; i++) if (r() < 0.85) rect(g, sx - 40 + i * 9.5, 614 + j * 15, r.range(3, 7), r.range(4, 8), 'rgba(30,50,50,0.65)');
    moss(g, r, sx - 10, 526, 60, 10);

    // Figaro's stump-throne
    const fx = 560;
    shade(g, fx, 760, 100, 18, 0.7, '#06181c');
    // left: path back, framed by roots
    taper(g, 120, -20, 60, 400, 150, 760, 150, 190, '#173a3c', 10);
    taper(g, 150, -20, 100, 400, 200, 740, 40, 60, '#2e5a50', 10);
    for (const [a, b] of [[300, 760], [360, 720], [40, 800]]) taper(g, 150, 600, 220, 700, a, b, 60, 10, '#173a3c', 8);
    // path glow at the left edge
    const gap = () => { g.beginPath(); g.moveTo(-30, 800); g.lineTo(-30, 560); g.quadraticCurveTo(60, 470, 118, 580); g.lineTo(124, 790); g.closePath(); };
    gap(); g.fillStyle = lin(g, 0, 510, 0, 780, ['#c8d8a0', '#f0d8a0', '#a89a70']); g.fill();
    clipped(g, gap, () => {
      rect(g, -30, 640, 170, 50, lin(g, 0, 640, 0, 690, ['#a8d0c0', '#6a9a98'])); rect(g, -30, 688, 170, 120, '#7a8a60');
      poly(g, [[-30, 810], [40, 688], [64, 688], [140, 810]], lin(g, 0, 688, 0, 800, ['#d8c090', '#a89870']));
      for (let i = 0; i < 8; i++) A.foliage(g, r, -20 + i * 22, 530 + Math.abs(i - 3) * 12 + r.jit(8), 34, 30, { base: '#3e7a50', light: '#a8c070', dark: '#1e4a40', n: 24, leaf: 10 });
      for (const [x, y] of [[-10, 700], [120, 700], [125, 640]]) A.foliage(g, r, x, y, 30, 40, { base: '#3e7a50', light: '#98b870', dark: '#1e4a40', n: 24, leaf: 10 });
    });
    taper(g, 130, 800, 150, 470, -40, 520, 44, 30, '#173a3c', 12);
    for (let i = 0; i < 7; i++) A.foliage(g, r, i * 22 - 10, 505 + (i > 3 ? (i - 3) * 22 : 0), 26, 20, { base: '#2e6a48', light: '#7aa860', dark: '#143a38', n: 18, leaf: 10 });
    g.save(); g.translate(190, 470); g.rotate(-0.08);
    poly(g, [[-70, 0], [-46, -22], [70, -22], [70, 22], [-46, 22]], '#b8884a'); g.strokeStyle = '#2a2018'; g.lineWidth = 4; g.stroke(); A.text(g, 'DOCKS', 10, 3, 25, '#2a1a10'); g.restore();

    // ferns and flowers
    const fern = (x, y, s, flip) => { for (let i = 0; i < 7; i++) A.frond(g, r, x, y, (flip ? Math.PI : 0) + (flip ? 1 : -1) * (0.15 + i * 0.22), s * r.range(0.7, 1.1), 0.35, { base: '#2e8a50', light: '#9ad060', dark: '#12403a', width: 0.22, n: 12 }); };
    fern(300, 730, 150, false); fern(1180, 725, 110, true); fern(1480, 740, 190, true); fern(640, 716, 80, false);
    for (let i = 0; i < 16; i++) { const x = r.pick([250, 330, 420, 1200, 1400, 1500]) + r.jit(50), y = 690 + r.jit(40), c = r.pick(['#ff5a6a', '#ffa83a', '#ff7ac0']); for (let k = 0; k < 5; k++) ell(g, x + Math.cos(k * 1.26) * 9, y + Math.sin(k * 1.26) * 9, 9, 6, c, k * 1.26); ell(g, x, y, 5, 5, '#fff0a0'); }
    // right trunk
    taper(g, 1560, -20, 1520, 400, 1580, 800, 130, 170, '#14343a', 10); taper(g, 1520, -20, 1480, 400, 1520, 780, 26, 40, '#2a5a50', 10);
    // god rays
    for (const [x, w, a] of [[1300, 120, 0.2], [1100, 70, 0.16], [1480, 160, 0.16], [760, 100, 0.12]]) A.shaft(g, x, -20, w, x - 430, 880, w * 2.6, '#e8ffc0', a);
    A.vignette(g, 0.6, '#04161c');
    A.grain(g, W, H, 0.12);
  },
  back(g, t, has, st) {
    const open = has('gate'), k = st?.gateT == null ? 1 : Math.min(1, st.gateT / 1.5), o = k * k * (3 - 2 * k);
    // waterfall shimmer
    g.fillStyle = 'rgba(255,255,255,0.55)';
    for (let i = 0; i < 12; i++) { const u = (t * 0.9 + i * 0.37) % 1; g.fillRect(1346 + ((i * 29) % 66), 270 + u * 250, 3, 40); }
    // eyes wake when the gate opens
    for (const s of [-1, 1]) {
      const ex = CX + s * 92;
      if (open) { lamp(g, ex, 408, 90, '#ffc840', 0.55); g.lineCap = 'round'; }
      g.beginPath(); g.arc(ex, 424, 32, Math.PI * 1.15, Math.PI * 1.85); g.strokeStyle = open ? '#ffe080' : '#8a9a88'; g.lineWidth = 11; g.lineCap = 'round'; g.stroke();
    }
    // mouth
    const mw = 170;
    if (!open) {
      g.beginPath(); g.moveTo(CX - mw, 560); g.quadraticCurveTo(CX, 660, CX + mw, 560); g.quadraticCurveTo(CX, 610, CX - mw, 560);
      g.fillStyle = '#1e3034'; g.fill(); g.strokeStyle = '#1e3034'; g.lineWidth = 12; g.lineJoin = 'round'; g.stroke();
      clipped(g, () => { g.beginPath(); g.moveTo(CX - mw, 560); g.quadraticCurveTo(CX, 660, CX + mw, 560); g.quadraticCurveTo(CX, 610, CX - mw, 560); }, () => {
        for (let i = -5; i <= 5; i++) { const x = CX + i * 30, y = 572 + 26 * (1 - (i / 5.7) ** 2); rect(g, x - 13, y - 8, 26, 22, '#d8d4b0'); }
      });
      for (const s of [-1, 1]) ell(g, CX + s * (mw + 8), 556, 13, 13, '#3e5454');
    } else {
      const Y = y => 590 + (y - 590) * (0.15 + 0.85 * o), jx = k < 1 ? Math.sin(t * 60) * 3 : 0;
      const m = () => { g.beginPath(); g.moveTo(CX - mw + jx, Y(540)); g.quadraticCurveTo(CX, Y(500), CX + mw + jx, Y(540)); g.quadraticCurveTo(CX + mw + 10, Y(700), CX, Y(706)); g.quadraticCurveTo(CX - mw - 10, Y(700), CX - mw + jx, Y(540)); };
      m(); g.fillStyle = rad(g, CX, 620, 10, 200, ['#6a4a20', '#2a1e1a', '#10181a']); g.fill(); g.strokeStyle = '#3e5454'; g.lineWidth = 12; g.stroke();
      clipped(g, m, () => {
        lamp(g, CX, 610, 170, '#ffb830', has('idol') ? 0.15 : 0.5 + Math.sin(t * 2) * 0.08);
        if (k < 1 && !has('idol')) icon(g, 'idol', CX, 596, 96);
        for (let i = -5; i <= 5; i++) { const x = CX + i * 31, y = Y(518 + Math.abs(i) * 4.5); blob(g, [[x - 14, y - 10], [x + 14, y - 10], [x + 12, y + 26 - Math.abs(i) * 2], [x - 12, y + 26 - Math.abs(i) * 2]], '#e0dcc0', true, 0.5); }
        ell(g, CX, 712, 150, 34, '#8a4a48');
      });
      // the balancing hand on its plinth
      if (k >= 1) {
      rect(g, CX - 34, 650, 68, 56, lin(g, CX - 34, 0, CX + 34, 0, ['#c8c0a0', '#7a7a68']));
      rect(g, CX - 44, 690, 88, 16, '#8a8a74');
      blob(g, [[CX - 56, 640], [CX + 56, 640], [CX + 40, 664], [CX - 40, 664]], '#d8b050', true, 0.6);
      for (let i = 0; i < 4; i++) ell(g, CX - 45 + i * 30, 640, 15, 9, '#f0d070');
      ell(g, CX - 62, 628, 10, 18, '#e0c060', -0.5);
      if (!has('idol')) { icon(g, 'idol', CX, 596, 96); const u = (t % 3) / 0.7; if (u < 1) star(g, CX + 26, 566, 18 * Math.sin(u * Math.PI), '#fff'); }
      else icon(g, 'cake', CX, 612, 76);
      }
    }
    // glowcaps
    if (!has('glowcap')) { lamp(g, 392, 700, 90, '#40c8ff', 0.4 + Math.sin(t * 2.5) * 0.12); icon(g, 'glowcap', 392, 700, 84); motes(g, t, 5, [350, 620, 90, 90], '#60d8ff', { rise: 16, size: 7 }); }
    // Figaro's cushioned drum
    const fx = 560;
    ell(g, fx, 772, 62, 14, '#3a2a20');
    poly(g, [[fx - 58, 742], [fx + 58, 742], [fx + 50, 772], [fx - 50, 772]], lin(g, fx - 58, 0, fx + 58, 0, ['#c8783a', '#8a4a2a', '#5a2e20']));
    g.beginPath(); for (let i = 0; i <= 8; i++) g.lineTo(fx - 54 + i * 13.5, i % 2 ? 768 : 748); g.strokeStyle = '#f0d8a0'; g.lineWidth = 3; g.stroke();
    ell(g, fx, 742, 64, 15, '#c8324a'); ell(g, fx, 738, 54, 10, '#e8506a');
    for (const s of [-1, 1]) ell(g, fx + s * 64, 746, 6, 8, '#f0c040');
  },
  front(g, t) {
    fogBank(g, t, 700, { c: '#c8ffe0', a: 0.16, h: 70, speed: 10 });
    motes(g, t, 26, [100, 200, 1400, 560], '#e8ff80', { size: 11, drift: 40, seed: 12 });
    for (const [x, len, k] of [[420, 250, 0], [470, 160, 1], [1180, 200, 2], [1240, 130, 3], [700, 90, 4]]) vine(g, null, x, -10, len, Math.sin(t * 0.9 + k) * 14);
    g.save(); g.translate(-20, -20); g.rotate(Math.sin(t * 0.7) * 0.02);
    A.bigLeaf(g, 0, 0, 0.5, 330, 62, '#0e3a34', '#2a6a4a', '#06201e', 0.12); A.bigLeaf(g, 0, 40, 1.0, 250, 50, '#0e3a34', '#2a6a4a', '#06201e', 0.1); A.bigLeaf(g, 60, -10, 0.2, 280, 50, '#0e3a34', '#2a6a4a', '#06201e', 0.14);
    g.restore();
    g.save(); g.translate(1620, -20); g.scale(-1, 1); g.rotate(Math.sin(t * 0.6 + 1) * 0.02);
    A.bigLeaf(g, 0, 0, 0.45, 320, 60, '#0e3a34', '#2a6a4a', '#06201e', 0.12); A.bigLeaf(g, 0, 30, 1.05, 240, 48, '#0e3a34', '#2a6a4a', '#06201e', 0.1);
    g.restore();
    g.save(); g.translate(1600, 920); A.bigLeaf(g, 0, 0, -2.6, 240, 46, '#0c2e2c', '#1e5a44', '#06201e', -0.1); A.bigLeaf(g, 0, 0, -2.1, 170, 36, '#0c2e2c', '#1e5a44', '#06201e', -0.1); g.restore();
  },
};
