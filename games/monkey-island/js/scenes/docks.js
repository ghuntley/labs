import * as A from '../paint.js';
import { galleon, rowboat, fogBank, lamp, flicker, shimmer, signboard, icon, motes } from '../props.js';
const { W, H, rng, css, mix, lit, dim, lin, rad, poly, blob, ell, rect, line, taper, glow, haze, shade, dabs, clipped } = A;

const HORIZON = 420, QUAY = 650;

function farTown(g, r, dawn) {
  // headland with the old fort and a scatter of lit windows
  A.ridge(g, r, [[380, 430], [470, 360], [560, 330], [640, 250], [700, 236], [760, 300], [860, 350], [980, 400], [1060, 430]], lin(g, 0, 230, 0, 430, dawn ? ['#7a6aa8', '#e8907a'] : ['#5a4a8a', '#8a5a90']), 6, 432);
  // Gibber peak: a brooding ape-brow silhouette
  A.ridge(g, r, [[820, 430], [930, 330], [990, 250], [1010, 190], [1060, 160], [1130, 165], [1170, 200], [1180, 250], [1230, 280], [1260, 340], [1330, 430]], lin(g, 0, 160, 0, 430, dawn ? ['#6a6aa8', '#f0a080'] : ['#6a4c8c', '#b06a8a']), 5, 432);
  poly(g, [[1000, 215], [1100, 200], [1175, 212], [1160, 228], [1010, 232]], css('#3a2a6a', 0.5));
  poly(g, [[1080, 250], [1130, 250], [1150, 300], [1070, 300]], css('#3a2a6a', 0.35));
  rect(g, 1040, 300, 150, 12, css('#3a2a6a', 0.3));
  haze(g, 900, 420, 600, '#ff9a7a', 0.4, 0.16);
  // hillside town
  A.ridge(g, r, [[300, 440], [420, 380], [560, 372], [700, 400], [820, 440]], '#4a3468', 4, 445);
  for (let i = 0; i < 46; i++) {
    const x = 400 + r() * 380, base = 440 - Math.max(0, 60 - Math.abs(x - 540) * 0.28) * r(), w = r.range(14, 26), h = r.range(12, 24);
    rect(g, x, base - h, w, h + 20, mix('#4a3468', '#7a4a80', r() * 0.6));
    poly(g, [[x - 3, base - h], [x + w / 2, base - h - 10], [x + w + 3, base - h]], '#3a2850');
    if (r() < 0.75) { rect(g, x + w * 0.3, base - h + 5, 5, 6, '#ffd27a'); glow(g, x + w * 0.4, base - h + 8, 14, '#ffb050', 0.4); }
  }
  // lighthouse on the far spit
  A.ridge(g, r, [[1180, 432], [1260, 405], [1340, 400], [1420, 432]], '#4a3468', 3, 436);
}

function tavernFront(g, r) {
  g.save();
  // side wall receding toward the stairs
  poly(g, [[330, 668], [400, 630], [400, 250], [330, 190]], lin(g, 330, 0, 400, 0, ['#6a4a6a', '#4a3458']));
  clipped(g, () => poly(g, [[330, 668], [400, 630], [400, 250], [330, 190]]), () => dabs(g, r, 330, 190, 70, 480, '#5a4060', 60, { ang: 1.57, len: 30, wid: 8 }));
  // body, leaning out over the quay
  const body = [[-20, 680], [-20, 150], [345, 185], [335, 672]];
  poly(g, body, lin(g, 0, 150, 340, 680, ['#e8b48a', '#c88a70', '#8a5a68']));
  clipped(g, () => poly(g, body), () => {
    dabs(g, r, -20, 150, 370, 530, '#c88a70', 260, { len: 34, wid: 12, spread: 1.6, amt: 0.16, a: 0.35 });
    for (let i = 0; i < 9; i++) { const x = r() * 320, y = 200 + r() * 440; for (let j = 0; j < 5; j++) rect(g, x + (j % 3) * 22 + (j > 2 ? 10 : 0), y + (j > 2 ? 13 : 0), 19, 10, css('#8a4a50', 0.45)); }
    A.stones(g, r, -20, 610, 370, 80, '#8a7080', { size: 26 });
    rect(g, -20, 380, 380, 60, lin(g, 0, 395, 0, 440, [css('#2a1030', 0.55), css('#2a1030', 0)]));
  });
  const beam = '#4a2a34';
  for (const [x0, x1] of [[20, 14], [318, 326], [150, 150]]) if (x0 !== 150) line(g, [[x0, 680], [x1, 170]], beam, 16);
  line(g, [[-20, 398], [350, 408]], beam, 20); line(g, [[-20, 392], [350, 402]], '#7a4a44', 4);
  line(g, [[24, 380], [90, 300]], beam, 10); line(g, [[318, 390], [262, 310]], beam, 10);
  // upper windows and balcony blooms
  A.windowLit(g, 62, 240, 62, 84, { shutters: '#2a7a7a', frame: beam });
  A.windowLit(g, 212, 250, 62, 84, { shutters: '#2a7a7a', frame: beam });
  for (const x of [93, 243]) {
    rect(g, x - 44, 338 + (x > 100 ? 8 : 0), 88, 18, '#6a3a30');
    for (let i = 0; i < 16; i++) ell(g, x - 44 + r() * 88, 334 + (x > 100 ? 8 : 0) + r.jit(6), 8, 6, r.pick(['#3a8a5a', '#2a6a4a', '#ff5a7a', '#ff8aa0', '#ffd0e0']));
  }
  // roof
  const rf = [[-30, 60], [240, 84], [372, 214], [-30, 186]];
  poly(g, [[240, 84], [420, 262], [400, 262], [340, 200]], '#5a2a44');
  poly(g, rf, lin(g, 0, 60, 0, 210, ['#d0604a', '#a03a40', '#702a40']));
  clipped(g, () => poly(g, rf), () => {
    for (let j = 0; j < 9; j++) for (let i = -1; i < 22; i++) {
      const x = i * 22 + (j % 2) * 11 - 30, y = 70 + j * 17 + i * 1.6;
      g.beginPath(); g.ellipse(x, y, 11, 13, 0, 0, Math.PI); g.fillStyle = A.col(A.vary(r, '#b8484a', 0.2)); g.fill();
      g.strokeStyle = 'rgba(60,15,40,0.55)'; g.lineWidth = 2; g.stroke();
    }
    rect(g, -30, 50, 420, 180, lin(g, 0, 60, 300, 220, [css('#ffb070', 0.25), css('#2a1040', 0.4)]));
  });
  line(g, [[-30, 188], [374, 216]], '#3a1a2a', 10);
  // chimney
  poly(g, [[60, 80], [64, 10], [104, 12], [106, 84]], '#8a5a68'); rect(g, 56, 4, 56, 14, '#5a3a50');
  // door
  const dx = 150, dw = 104, dy = 470;
  g.beginPath(); g.moveTo(dx - 14, 676); g.lineTo(dx - 14, dy + 50); g.arc(dx + dw / 2, dy + 50, dw / 2 + 14, Math.PI, 0); g.lineTo(dx + dw + 14, 676); g.fillStyle = beam; g.fill();
  g.beginPath(); g.moveTo(dx, 676); g.lineTo(dx, dy + 52); g.arc(dx + dw / 2, dy + 52, dw / 2, Math.PI, 0); g.lineTo(dx + dw, 676);
  g.fillStyle = rad(g, dx + 52, 590, 5, 150, ['#fff2b0', '#ffb84a', '#d0602a']); g.fill();
  clipped(g, () => { g.beginPath(); g.rect(dx, dy, dw, 210); }, () => {
    // a glimpse of the crowd inside
    for (const [x, s] of [[172, 1], [232, 0.8]]) { ell(g, x, 600, 13 * s, 15 * s, 'rgba(150,60,30,0.55)'); ell(g, x, 650, 26 * s, 40 * s, 'rgba(150,60,30,0.55)'); }
    rect(g, dx, 630, dw, 10, 'rgba(150,60,30,0.5)');
    line(g, [[dx + 52, dy], [dx + 52, 520]], 'rgba(120,50,30,0.6)', 3); ell(g, dx + 52, 524, 8, 8, '#fffbe0');
  });
  // half-open door leaf
  poly(g, [[dx, 500], [dx + 30, 520], [dx + 30, 668], [dx, 676]], '#7a3a30');
  line(g, [[dx + 10, 512], [dx + 10, 672]], '#5a2a28', 2); line(g, [[dx + 20, 516], [dx + 20, 670]], '#5a2a28', 2);
  A.windowLit(g, 40, 480, 70, 80, { frame: beam });
  // light spilling on the boards
  g.save(); g.globalCompositeOperation = 'lighter';
  poly(g, [[150, 676], [254, 676], [330, 860], [90, 860]], lin(g, 0, 676, 0, 860, [css('#ffb050', 0.4), css('#ffb050', 0)]));
  g.restore();
  glow(g, 202, 590, 230, '#ff9a40', 0.35);
  signboard(g, 180, 432, 270, 50, 'The Tipsy Tamarin', { size: 31, rot: 0.03, c: '#2a5a6a' });
  g.restore();
}

function stairs(g, r) {
  // stone stair climbing away to Widow's Point
  const x0 = 400, x1 = 540;
  poly(g, [[395, 640], [400, 420], [470, 380], [560, 430], [580, 650]], lin(g, 0, 380, 0, 650, ['#6a5480', '#3e3058']));
  A.foliage(g, r, 480, 400, 110, 60, { base: '#3a6a6a', light: '#7a9a7a', dark: '#24385a', n: 120, leaf: 13 });
  for (let i = 0; i < 11; i++) {
    const t = i / 10, y = 650 - i * 19 - t * t * 20, inset = i * 5.5, w = (x1 - x0) - inset * 1.6;
    const x = x0 + 8 + inset + i * 1.5;
    rect(g, x, y - 20, w, 21, mix('#b09aa8', '#5a4a78', t));
    rect(g, x, y - 20, w, 6, mix('#e8c8b8', '#8a70a0', t));
    rect(g, x, y - 3, w, 3, 'rgba(30,20,50,0.5)');
  }
  // flanking wall
  poly(g, [[548, 660], [530, 560], [520, 470], [548, 450], [590, 560], [610, 655]], lin(g, 520, 450, 600, 650, ['#9a80a0', '#4a3a64']));
  clipped(g, () => poly(g, [[548, 660], [530, 560], [520, 470], [548, 450], [590, 560], [610, 655]]), () => dabs(g, r, 520, 450, 90, 210, '#7a6488', 50, { len: 16, wid: 7, a: 0.6 }));
  // arch over the stair foot
  for (const x of [404, 548]) rect(g, x - 9, 400, 18, 262, lin(g, x - 9, 0, x + 9, 0, ['#8a5a58', '#4a2e3a']));
  g.beginPath(); g.moveTo(396, 420); g.quadraticCurveTo(476, 350, 558, 420); g.strokeStyle = '#4a2e3a'; g.lineWidth = 16; g.stroke();
  signboard(g, 477, 392, 168, 40, "Widow's Point", { size: 23, rot: -0.02, c: '#8a5a40' });
}

function shopFront(g, r) {
  // jungle trail mouth between quay and shop
  rect(g, 1150, 380, 150, 290, lin(g, 0, 380, 0, 670, ['#1e3a4a', '#0e1a2a']));
  poly(g, [[1170, 668], [1205, 520], [1235, 520], [1265, 668]], lin(g, 0, 520, 0, 668, ['#2a3a40', '#a88a70']));
  for (let i = 0; i < 5; i++) A.foliage(g, r, 1150 + i * 34, 400 + (i % 2) * 40, 60, 50, { base: '#2a6a5a', light: '#6aa070', dark: '#14304a', n: 60, leaf: 13 });
  // Saffron's tower-shop
  g.save();
  const body = [[1290, 690], [1300, 300], [1280, 250], [1640, 230], [1640, 700]];
  poly(g, [[1290, 690], [1255, 650], [1262, 320], [1300, 300]], '#3e2c5a');
  poly(g, body, lin(g, 1290, 250, 1600, 690, ['#7a6ab0', '#5a4a90', '#3a2c64']));
  clipped(g, () => poly(g, body), () => {
    A.planks(g, r, 1280, 230, 370, 480, '#5e4c96', { vertical: true, size: 30, gap: '#2a1e48' });
    rect(g, 1280, 230, 370, 480, lin(g, 1280, 0, 1640, 0, [css('#ff9ac0', 0.18), css('#1a1030', 0.5)]));
    for (let i = 0; i < 14; i++) starAt(g, 1310 + r() * 300, 270 + r() * 120, r.range(4, 9));
  });
  // witch-hat roof
  const roof = () => { g.beginPath(); g.moveTo(1236, 318); g.quadraticCurveTo(1380, 250, 1440, 90); g.quadraticCurveTo(1470, 20, 1540, 40); g.quadraticCurveTo(1500, 60, 1520, 120); g.quadraticCurveTo(1560, 220, 1650, 250); g.lineTo(1650, 300); g.quadraticCurveTo(1450, 270, 1236, 318); };
  roof(); g.fillStyle = lin(g, 1300, 100, 1600, 300, ['#2aa0a0', '#1a6a80', '#173a60']); g.fill();
  clipped(g, roof, () => {
    for (let j = 0; j < 16; j++) for (let i = 0; i < 24; i++) {
      const x = 1230 + i * 20 + (j % 2) * 10, y = 40 + j * 18;
      g.beginPath(); g.arc(x, y, 11, 0.1, Math.PI - 0.1); g.strokeStyle = css(r() < 0.3 ? '#7ae0c0' : '#0e2a48', 0.4); g.lineWidth = 2.5; g.stroke();
    }
  });
  g.beginPath(); g.moveTo(1236, 318); g.quadraticCurveTo(1450, 270, 1650, 300); g.strokeStyle = '#f0b850'; g.lineWidth = 7; g.stroke();
  ell(g, 1545, 42, 12, 12, '#f0c850'); glow(g, 1545, 42, 50, '#ffd060', 0.5);
  // round window
  ell(g, 1470, 215, 34, 34, '#2a1a40'); ell(g, 1470, 215, 27, 27, rad(g, 1470, 220, 2, 30, ['#f0ffd0', '#90f080', '#30a080']));
  line(g, [[1443, 215], [1497, 215]], '#2a1a40', 4); line(g, [[1470, 188], [1470, 242]], '#2a1a40', 4);
  glow(g, 1470, 215, 90, '#80ff90', 0.35);
  // door
  const dx = 1340, dw = 100;
  const arch = p => { g.beginPath(); g.moveTo(dx - p, 690); g.lineTo(dx - p, 520); g.quadraticCurveTo(dx - p, 450 - p, dx + dw / 2, 440 - p); g.quadraticCurveTo(dx + dw + p, 450 - p, dx + dw + p, 520); g.lineTo(dx + dw + p, 690); g.closePath(); };
  arch(13); g.fillStyle = '#e0a848'; g.fill(); arch(13); g.strokeStyle = '#5a3a30'; g.lineWidth = 3; g.stroke();
  arch(0); g.fillStyle = lin(g, dx, 0, dx + dw, 0, ['#1e8a80', '#157068', '#0e4a58']); g.fill();
  clipped(g, () => arch(0), () => { for (let i = 1; i < 5; i++) line(g, [[dx + i * 20, 440], [dx + i * 20, 690]], 'rgba(5,30,40,0.5)', 2.5); });
  ell(g, dx + 50, 510, 22, 22, '#e0a848'); ell(g, dx + 50, 510, 16, 16, '#ffe9a0'); ell(g, dx + 58, 505, 14, 14, '#e0a848');
  ell(g, dx + 82, 600, 6, 6, '#f0c850');
  // bay window full of potions
  rect(g, 1470, 470, 150, 150, '#2a1a40');
  rect(g, 1480, 480, 140, 130, rad(g, 1540, 560, 5, 110, ['#ffeaa0', '#f0a050', '#a04a50']));
  for (const y of [540, 600]) { rect(g, 1480, y, 140, 6, '#4a2a40'); for (let i = 0; i < 6; i++) A.bottle(g, 1494 + i * 23, y, 0.7, r.pick(['#40e0a0', '#e04a90', '#50a0ff', '#c070ff', '#ff7040']), i % 3); }
  glow(g, 1540, 545, 170, '#ffa050', 0.3);
  // striped awning
  for (let i = 0; i < 8; i++) {
    const x = 1456 + i * 22;
    poly(g, [[x + 8, 430], [x + 30, 430], [x + 22, 474], [x, 474]], i % 2 ? '#f0d8a0' : '#d8507a');
    ell(g, x + 11, 474, 11, 9, i % 2 ? '#d8b888' : '#b83a68');
  }
  signboard(g, 1440, 372, 250, 74, "Quell's Charms\n& Curios", { size: 29, rot: -0.03, c: '#3a2450', ink: '#ffd870' });
  g.restore();
  // trail sign and framing fronds
  for (const [x, y, a, l] of [[1150, 660, -1.9, 120], [1160, 668, -1.2, 100], [1285, 668, -1.9, 90], [1160, 470, -0.4, 110], [1290, 440, 3.5, 110], [1230, 420, 1.7, 80]])
    A.bigLeaf(g, x, y, a, l, 24, '#2e8a5a', '#8ac870', '#123a48', 0.12);
}
function starAt(g, x, y, s) { poly(g, [[x, y - s], [x + s * 0.3, y - s * 0.3], [x + s, y], [x + s * 0.3, y + s * 0.3], [x, y + s], [x - s * 0.3, y + s * 0.3], [x - s, y], [x - s * 0.3, y - s * 0.3]], 'rgba(255,220,130,0.55)'); }

function piling(g, x, top, bottom, w = 34) {
  rect(g, x - w / 2, top, w, bottom - top, lin(g, x - w / 2, 0, x + w / 2, 0, ['#8a6070', '#6a4650', '#2e1e34']));
  ell(g, x, top, w / 2, 7, '#b08a88'); ell(g, x, top, w / 4, 3.5, '#8a6470');
  for (let i = 0; i < 3; i++) line(g, [[x - 8 + i * 8, top + 14], [x - 8 + i * 8, bottom]], 'rgba(30,15,35,0.35)', 2);
  for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(x, top + 34 + i * 8, w / 2 + 2, 7, 0, 0, Math.PI); g.strokeStyle = i % 2 ? '#c8a078' : '#a88068'; g.lineWidth = 7; g.stroke(); }
}

export default {
  castScale: { duchess: 1.05 },
  paint(g, has, dawn = false) {
    const r = rng(101);
    if (dawn) {
      A.sky(g, [[0, '#2e5aa8'], [0.35, '#7a8ad0'], [0.6, '#f0a0a0'], [0.82, '#ffc878'], [1, '#fff0b0']], HORIZON + 10);
      glow(g, 900, 400, 900, '#ffb060', 0.45);
      for (let i = 0; i < 11; i++) { const a = Math.PI + 0.15 + i * 0.28; g.save(); g.globalCompositeOperation = 'lighter'; poly(g, [[900, 410], [900 + Math.cos(a) * 1200, 410 + Math.sin(a) * 1200], [900 + Math.cos(a + 0.1) * 1200, 410 + Math.sin(a + 0.1) * 1200]], lin(g, 900, 410, 900 + Math.cos(a) * 800, 410 + Math.sin(a) * 800, [css('#ffe0a0', 0.12), css('#ffe0a0', 0)])); g.restore(); }
      A.cloud(g, r, 560, 190, 360, 70, { base: '#e890a8', light: '#ffe0a0', dark: '#7a70b8', lx: 0.8, a: 0.95 });
      A.cloud(g, r, 1120, 130, 300, 56, { base: '#c88ab8', light: '#ffd0a0', dark: '#6a68b0', lx: -0.8, a: 0.9 });
      A.cloud(g, r, 760, 300, 260, 40, { base: '#ffa890', light: '#fff0b0', dark: '#c87898', lx: 0.8, a: 0.9 });
      for (let i = 0; i < 7; i++) A.streak(g, r, 500 + r() * 800, 260 + r() * 130, 300, r.pick(['#ffe8a0', '#ffb0a0']), 0.4, 7);
      ell(g, 900, 408, 92, 92, rad(g, 900, 400, 10, 95, ['#ffffff', '#fff6c0', '#ffd070']));
      glow(g, 900, 400, 320, '#ffd080', 0.6);
      farTown(g, r, true);
      A.sea(g, r, HORIZON, QUAY + 20, ['#ffd890', '#f0a080', '#7a90c0', '#3a5a98'], { gx: 900, glint: '#fff6c8', spread: 200, n: 320 });
      glow(g, 900, 420, 300, '#ffc070', 0.4, 0.3);
    } else {
    A.sky(g, [[0, '#141440'], [0.3, '#3a2a78'], [0.55, '#8a4a90'], [0.78, '#e8707a'], [0.93, '#ffa868'], [1, '#ffd890']], HORIZON + 10);
    A.stars(g, r, 170, 260);
    A.moon(g, r, 760, 150, 74);
    A.cloud(g, r, 1010, 300, 380, 90, { base: '#b0608e', light: '#ffb48a', dark: '#5a3a80', lx: -0.8, a: 0.95 });
    A.cloud(g, r, 560, 250, 300, 60, { base: '#7a4a90', light: '#f09aa0', dark: '#3e2c70', lx: 0.8, a: 0.9 });
    A.cloud(g, r, 1180, 170, 240, 44, { base: '#5a3e88', light: '#c88ab0', dark: '#2e2460', lx: -0.8, a: 0.8 });
    for (let i = 0; i < 7; i++) A.streak(g, r, 500 + r() * 800, 300 + r() * 100, 300, r.pick(['#ffc890', '#ff8a90', '#c070a0']), 0.35, 7);
    A.streak(g, r, 760, 190, 260, '#6a4a98', 0.6, 9);
    farTown(g, r);
    A.sea(g, r, HORIZON, QUAY + 20, ['#e88a80', '#8a5a98', '#3e3a80', '#232a60'], { gx: 760, glint: '#ffe0b0', spread: 120, n: 320 });
    }
    rect(g, 0, HORIZON, W, 16, lin(g, 0, HORIZON, 0, HORIZON + 16, [css('#ffd8a0', 0.5), css('#ffd8a0', 0)]));
    // far pier
    rect(g, 600, 470, 190, 7, '#3a2a58'); for (let i = 0; i < 9; i++) rect(g, 604 + i * 22, 474, 4, 18, '#3a2a58');
    // moored sloop silhouettes
    for (const [x, y, s] of [[640, 462, 0.8], [1120, 452, 0.6]]) {
      g.save(); g.translate(x, y); g.scale(s, s);
      poly(g, [[-50, -12], [50, -12], [36, 4], [-40, 4]], '#2e2450'); line(g, [[0, -12], [0, -120]], '#2e2450', 4);
      poly(g, [[4, -112], [4, -22], [50, -22]], '#c88aa0'); poly(g, [[-4, -100], [-4, -24], [-40, -24]], '#9a6a98');
      g.restore();
    }
    if (!dawn) glow(g, 960, 470, 260, '#30e0b0', 0.3, 0.25);

    // At dawn the foreground is painted apart and relit, so the sunrise stays clean.
    const base = g;
    if (dawn) { g = A.canvas(base.canvas.width, base.canvas.height).getContext('2d'); g.setTransform(base.getTransform()); }
    // boardwalk
    A.floor(g, r, QUAY, H, '#94665e', { vx: 820, vy: 250, n: 44, x0: -1800, x1: 3400 });
    rect(g, 0, QUAY, W, H - QUAY, lin(g, 0, QUAY, 0, H, [css('#ff9a80', 0.22), css('#3a2050', 0.25), css('#1a1030', 0.6)]));
    g.save(); g.globalCompositeOperation = 'lighter'; haze(g, 780, 700, 420, '#c080c0', 0.25, 0.18); g.restore();
    rect(g, 0, QUAY - 8, W, 14, '#5a3a4a'); rect(g, 0, QUAY - 8, W, 4, '#d09a90');

    A.palm(g, r, 560, 600, 400, 20, { base: '#2a6a5a', light: '#98b870', dark: '#14304a', trunk: '#6a4860', reach: 0.36 });
    stairs(g, r);
    // palms behind the trail
    A.palm(g, r, 1236, 560, 370, 20, { base: '#2a7a5a', light: '#a8c870', dark: '#143a4a', trunk: '#7a5060', reach: 0.4 });
    tavernFront(g, r);
    shopFront(g, r);
    signboard(g, 1218, 452, 118, 40, 'Jungle', { size: 25, rot: 0.06, c: '#4a7a48', ink: '#f4f0c0' });
    A.rope(g, 1010, 612, 1130, 600, 14, '#c8a078', 5);
    piling(g, 1010, 596, 664, 30); piling(g, 1130, 580, 672, 42);
    // lamp post
    line(g, [[612, 664], [612, 400], [622, 380], [662, 378], [672, 396]], '#2a1e34', 9);
    line(g, [[612, 440], [640, 384]], '#2a1e34', 5);
    rect(g, 602, 640, 20, 28, '#2a1e34');
    A.lantern(g, 672, 432, 1.15);
    glow(g, 672, 432, 200, '#ffa850', 0.4);
    g.save(); g.globalCompositeOperation = 'lighter'; haze(g, 690, 730, 220, '#ff9a40', 0.22, 0.3); g.restore();
    for (const [x, y, w] of [[700, 800, 120], [1180, 830, 90], [330, 850, 80]]) {
      blob(g, [[x - w, y], [x - w * 0.4, y - 12], [x + w * 0.5, y - 10], [x + w, y + 2], [x + w * 0.2, y + 13], [x - w * 0.6, y + 10]], css('#e8a0b0', 0.2));
      line(g, [[x - w * 0.5, y - 2], [x + w * 0.2, y - 3]], css('#ffe0c0', 0.35), 3);
    }
    A.barrel(g, 304, 690, 0.9, '#8a5448'); A.barrel(g, 52, 704, 1.05, '#8a5448');
    A.coil(g, 1060, 700, 0.75, '#c09a80');
    A.crate(g, r, 560, 716, 100, 76, '#a87050');
    if (dawn) {
      g.save(); g.globalCompositeOperation = 'source-atop';
      g.fillStyle = lin(g, 0, 0, 0, H, [css('#ffb070', 0.22), css('#ff9a60', 0.16), css('#6a3a50', 0.1)]); g.fillRect(0, 0, W, H);
      g.fillStyle = rad(g, 900, 480, 50, 800, [css('#ffd890', 0.4), css('#ffd890', 0)]); g.fillRect(0, 0, W, H);
      g.restore();
      base.save(); base.setTransform(1, 0, 0, 1, 0, 0);
      base.drawImage(g.canvas, 0, 0); base.globalCompositeOperation = 'screen'; base.globalAlpha = 0.45; base.drawImage(g.canvas, 0, 0); base.restore();
      g = base; glow(g, 900, 430, 700, '#ffb060', 0.22, 0.6);
      A.vignette(g, 0.35, '#3a1838');
    } else A.vignette(g, 0.6);
    A.grain(g, W, H, 0.12);
  },
  back(g, t, has) {
    shimmer(g, t, 600, 1160, 440, 630, '#ffd8b0', 46, 5, has('won') ? 900 : 770);
    if (!has('won')) {
      galleon(g, 960, 492 + Math.sin(t * 0.9) * 4, 0.6, { t });
      shimmer(g, t, 900, 1080, 506, 580, '#60ffc8', 22, 9, 985);
      fogBank(g, t, 492, { x0: 640, x1: 1280, a: 0.6, h: 70 });
      fogBank(g, t, 540, { x0: 640, x1: 1260, a: 0.3, h: 60, seed: 8, speed: -8 });
    }
    // chimney smoke
    for (let i = 0; i < 6; i++) { const u = (t * 0.12 + i / 6) % 1; haze(g, 84 + u * 90 + Math.sin(u * 6 + i) * 8, 10 - u * 40 + 0, 20 + u * 40, '#c8a0c0', 0.3 * (1 - u)); }
    const by = 640 + Math.sin(t * 1.4) * 3;
    g.save(); g.beginPath(); g.rect(640, 480, 400, QUAY - 486); g.clip();
    rowboat(g, 830, by + 8, 0.9, '#c8583a');
    g.restore();
    A.rope(g, 1010, 628, 958, by - 44, 10, '#c8a078', 4);
    lamp(g, 672, 434, 150, '#ffb050', 0.35 * flicker(t));
    lamp(g, 202, 600, 170, '#ff9a40', 0.22 * flicker(t, 2));
    // gulls far off
    g.strokeStyle = 'rgba(40,20,60,0.7)'; g.lineWidth = 2.5;
    for (let i = 0; i < 3; i++) {
      const x = ((t * 22 + i * 300) % 900) + 450, y = 250 + i * 34 + Math.sin(t + i) * 8, f = Math.sin(t * 7 + i * 2) * 6;
      g.beginPath(); g.moveTo(x - 12, y - f); g.quadraticCurveTo(x - 5, y - 8, x, y); g.quadraticCurveTo(x + 5, y - 8, x + 12, y - f); g.stroke();
    }
  },
  props(g, t, has) {
    const bx = 770, by = 712;
    shade(g, bx, by, 44, 10, 0.5);
    if (!has('sardine')) for (let i = 0; i < 3; i++) { g.save(); g.translate(bx - 14 + i * 14, by - 54); g.rotate(-1.95 + i * 0.4 + Math.sin(t * 3 + i) * 0.05); g.scale(-1, 1); icon(g, 'sardine', -10, 0, 46); g.restore(); }
    poly(g, [[bx - 30, by - 52], [bx + 30, by - 52], [bx + 22, by], [bx - 22, by]], lin(g, bx - 30, 0, bx + 30, 0, ['#d8a870', '#a87450', '#5a3a38']));
    g.strokeStyle = '#2a1a28'; g.lineWidth = 3; g.stroke();
    for (const k of [10, 44]) line(g, [[bx - 29 + k * 0.14, by - 52 + k], [bx + 29 - k * 0.14, by - 52 + k]], '#3a3448', 5);
    A.text(g, 'BAIT', bx, by - 26, 17, '#2a1a28');
    if (has('intro') && !has('gauntlet')) {
      lamp(g, 616, 620, 90 + Math.sin(t * 3) * 10, '#50ffd8', 0.6);
      for (let i = 0; i < 7; i++) poly(g, [[566 + i * 14, 642], [573 + i * 14, 622 - (i % 3) * 9], [580 + i * 14, 642]], 'rgba(200,255,250,0.85)');
      icon(g, 'gauntlet', 616, 606, 70, 0.25);
      motes(g, t, 6, [566, 550, 100, 90], '#80ffe8', { rise: 20, size: 8 });
    }
  },
  front(g, t) {
    // out-of-focus foreground leaves and post
    g.save(); g.translate(1610, 910); g.rotate(Math.sin(t * 0.8) * 0.015);
    A.bigLeaf(g, 0, 0, -2.5, 260, 50, '#12303a', '#2a5a5a', '#0a1424', -0.1);
    A.bigLeaf(g, 0, 20, -2.9, 220, 40, '#12303a', '#2a5a5a', '#0a1424', -0.1);
    A.bigLeaf(g, 10, -10, -2.0, 200, 40, '#10283a', '#245050', '#0a1424', 0.1);
    g.restore();
  },
};
