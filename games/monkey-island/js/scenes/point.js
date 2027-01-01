import * as A from '../paint.js';
import { galleon, fogBank, lamp, shimmer, signboard, icon, star, motes } from '../props.js';
const { W, H, TAU, rng, css, mix, lit, dim, lin, rad, poly, blob, ell, rect, line, taper, glow, haze, shade, dabs, clipped } = A;
const HZ = 470;

function cannon(g, x, y) {
  g.save(); g.translate(x, y);
  shade(g, 0, 6, 130, 18, 0.6);
  g.save(); g.rotate(-0.16);
  blob(g, [[-110, -78], [120, -66], [124, -40], [-110, -26], [-124, -52]], lin(g, 0, -80, 0, -26, ['#8a8aa8', '#3e3e58', '#1e1c30']), true, 0.4);
  for (const k of [-70, 0, 80]) rect(g, k, -78 + (k + 110) * 0.05, 12, 52 - (k + 110) * 0.1, '#2a2840');
  ell(g, 124, -53, 9, 17, '#15132a'); ell(g, -128, -52, 12, 12, '#2e2c44');
  g.restore();
  poly(g, [[-90, -50], [50, -56], [70, -10], [-100, -10]], lin(g, 0, -56, 0, -10, ['#a8683e', '#5a3224']));
  for (const wx of [-64, 40]) { ell(g, wx, -18, 26, 26, '#4a2a22'); ell(g, wx, -18, 19, 19, '#8a5434'); ell(g, wx, -18, 6, 6, '#2a1820'); }
  g.restore();
}

export default {
  paint(g, has, bare = false) {
    const r = rng(404);
    A.sky(g, [[0, '#0c1640'], [0.35, '#2a3a88'], [0.62, '#7a5aa8'], [0.82, '#e8808a'], [1, '#ffc890']], HZ + 6);
    A.stars(g, r, 220, 300);
    // a brushed river of stars
    for (let i = 0; i < 26; i++) haze(g, 200 + i * 30 + r.jit(30), 40 + i * 9 + r.jit(20), 90, '#a0b0ff', 0.07, 0.6);
    A.moon(g, r, 1180, 190, 96, '#fff3d6', '#ffc8a0');
    A.cloud(g, r, 420, 330, 460, 80, { base: '#8a64a8', light: '#ffb0a0', dark: '#3e3a80', lx: 0.9 });
    A.cloud(g, r, 1420, 380, 380, 60, { base: '#c878a0', light: '#ffd0a0', dark: '#6a4a90', lx: -0.8 });
    A.cloud(g, r, 820, 400, 300, 40, { base: '#d8809a', light: '#ffd8a8', dark: '#8a5a98', lx: 0.8, a: 0.9 });
    for (let i = 0; i < 8; i++) A.streak(g, r, r() * W, 250 + r() * 200, 380, r.pick(['#ffb0a0', '#ff90a8', '#a890e0']), 0.3, 6);
    A.streak(g, r, 1160, 250, 300, '#8a70c0', 0.55, 8);
    // islands
    A.ridge(g, r, [[300, HZ + 2], [380, 440], [430, 446], [500, 410], [560, 450], [640, HZ + 2]], '#8a64a0', 3, HZ + 4);
    A.ridge(g, r, [[1300, HZ + 2], [1380, 448], [1440, 452], [1500, 430], [1600, 440]], '#9a6aa0', 3, HZ + 4);
    A.sea(g, r, HZ, 760, ['#f0a090', '#9a6aa8', '#4a4a98', '#26306e'], { gx: 1180, glint: '#fff0c8', spread: 170, n: 420 });
    haze(g, 800, HZ, 900, '#ffb0a0', 0.35, 0.06);

    // far headland on the left with jungle
    A.ridge(g, r, [[-20, 300], [120, 330], [240, 420], [330, 520], [420, 640], [460, 760]], lin(g, 0, 300, 0, 700, ['#3a4a80', '#232a58']), 10, 780);
    for (let i = 0; i < 16; i++) A.foliage(g, r, i * 26, 318 + i * i * 1.25 + r.jit(10), 70, 46, { base: '#34567a', light: '#6a78a8', dark: '#232a58', n: 50, leaf: 11, lx: 0.7 });
    for (let i = 0; i < 8; i++) A.foliage(g, r, 150 + r() * 200, 480 + r() * 160, 70, 50, { base: '#2e4a70', light: '#5a6a98', dark: '#1e2650', n: 40, leaf: 11, lx: 0.7 });

    // the clifftop
    const top = [[-20, 690], [200, 668], [520, 660], [900, 664], [1250, 672], [1420, 700], [1500, 740], [1540, 800], [1560, 920], [-20, 920]];
    // cliff face dropping right
    poly(g, [[1380, 700], [1500, 730], [1560, 790], [1600, 920], [1380, 920]], '#2a2248');
    blob(g, top, lin(g, 0, 660, 0, 900, ['#8a8a78', '#5a6a68', '#2e3a50']), true, 0.5);
    clipped(g, () => blob(g, top, null, true, 0.5), () => {
      dabs(g, r, 0, 660, 1600, 240, '#6a7a70', 500, { len: 22, wid: 5, spread: 0.2, amt: 0.2, a: 0.5 });
      // duelling ring worn into the turf
      g.save(); g.translate(780, 775); g.scale(1, 0.17);
      ell(g, 0, 0, 480, 480, rad(g, 0, 0, 300, 480, [[0, '#c8a898'], [0.8, css('#c0a098', 0.9)], [1, css('#a89898', 0)]]));
      g.strokeStyle = 'rgba(255,250,235,0.5)'; g.lineWidth = 12; g.beginPath(); g.arc(0, 0, 400, 0, TAU); g.stroke();
      g.restore();
      dabs(g, r, 360, 710, 840, 130, '#c8a888', 160, { len: 26, wid: 5, a: 0.4 });
      rect(g, 0, 650, W, 260, lin(g, 0, 660, 0, 900, [css('#ffb0a0', 0.25), css('#ffb0a0', 0), css('#141030', 0.55)]));
      for (let i = 0; i < 26; i++) { const x = r() * 1500, y = 700 + r() * 190; if (Math.abs(x - 780) < 480 && y < 850) continue; ell(g, x, y, r.range(8, 22), r.range(4, 8), '#8a8098'); }
    });
    // grass lip
    for (let i = 0; i < 260; i++) {
      const x = r() * 1480, y = 668 + (x > 1250 ? (x - 1250) * 0.22 : 0) + (x < 300 ? (300 - x) * 0.08 : 0) + r() * 16;
      taper(g, x, y + 8, x + 2, y - 4, x + r.jit(10), y - r.range(8, 22), 6, 1, r.pick(['#7a9a78', '#a8b088', '#4a6a68', '#c8b890']), 3);
    }
    // ruined watchtower stump on the left frames the way down
    A.stones(g, r, -10, 250, 190, 440, '#8a80a0', { size: 40, mortar: '#3a3050' });
    clipped(g, () => { g.beginPath(); g.rect(-10, 250, 190, 440); }, () => {
      rect(g, -10, 250, 190, 440, lin(g, 0, 0, 180, 0, [css('#1a1438', 0.6), css('#ffb0a0', 0.15)]));
    });
    for (let i = 0; i < 5; i++) if (i !== 3) rect(g, -10 + i * 40, 222 + (i % 2) * 12 + (i === 4 ? 30 : 0), 30, 40, i % 2 ? '#7a7090' : '#9a90ac');
    g.beginPath(); g.moveTo(40, 700); g.lineTo(40, 520); g.arc(95, 520, 55, Math.PI, 0); g.lineTo(150, 700); g.fillStyle = '#1a1430'; g.fill();
    g.lineWidth = 12; g.strokeStyle = '#b0a0b8'; g.stroke();
    for (let i = 0; i < 6; i++) rect(g, 52 + i * 3, 690 - i * 22, 86 - i * 6, 8, mix('#8a78a0', '#2a2048', i / 6));
    signboard(g, 96, 420, 130, 40, 'To Docks', { size: 23, rot: 0.04, c: '#7a4a3a' });
    for (let i = 0; i < 9; i++) A.foliage(g, r, i > 5 ? 180 + r() * 30 : 20 + r() * 170, i > 5 ? 680 : 250 + r() * 60, 40, 30, { base: '#3e7a68', light: '#a8c088', dark: '#1e3a50', n: 30, leaf: 10, lx: 0.8 });
    // ivy strands
    for (let i = 0; i < 5; i++) { const x = 10 + i * 38; for (let j = 0; j < 10 + i * 2; j++) ell(g, x + Math.sin(j + i) * 6, 270 + j * 13, 7, 5, j % 2 ? '#4a8a68' : '#2e6a60', j); }

    // windswept tree
    taper(g, 300, 690, 250, 480, 380, 330, 60, 22, '#3a2a44', 14);
    taper(g, 290, 690, 244, 480, 372, 334, 22, 8, '#7a5a70', 14);
    taper(g, 330, 420, 400, 380, 500, 380, 20, 6, '#3a2a44'); taper(g, 360, 350, 330, 280, 300, 250, 18, 6, '#3a2a44');
    const F = { base: '#3a7a78', light: '#c8c890', dark: '#1c3454', n: 150, leaf: 17, lx: 0.8, ly: -0.6 };
    A.foliage(g, r, 300, 250, 130, 70, F); A.foliage(g, r, 500, 350, 120, 56, F); A.foliage(g, r, 420, 280, 150, 80, F);
    for (let i = 0; i < 30; i++) ell(g, 250 + r() * 340, 220 + r() * 160, 5, 5, r.pick(['#ff8aa0', '#ffc0c8', '#ff6a8a']));

    if (!bare) {
    // training dummy with a pinned note
    g.save(); g.translate(470, 700);
    shade(g, 0, 0, 50, 10); rect(g, -6, -190, 12, 190, '#6a4434'); rect(g, -62, -150, 124, 11, '#7a5038');
    blob(g, [[-30, -160], [30, -160], [36, -100], [24, -60], [-24, -60], [-36, -100]], lin(g, -30, 0, 30, 0, ['#a88858', '#e0c088', '#c8a068']), true, 0.7);
    for (let i = 0; i < 12; i++) line(g, [[r.jit(26), -70], [r.jit(34), -44]], '#e8c878', 3);
    line(g, [[-30, -96], [32, -96]], '#7a5038', 5);
    ell(g, 0, -186, 27, 29, rad(g, 8, -194, 3, 36, ['#f0d8a0', '#b8986a']));
    line(g, [[-14, -194], [-6, -186]], '#3a2a2a', 3); line(g, [[-6, -194], [-14, -186]], '#3a2a2a', 3); line(g, [[6, -194], [14, -186]], '#3a2a2a', 3); line(g, [[14, -194], [6, -186]], '#3a2a2a', 3);
    line(g, [[-10, -172], [10, -174]], '#3a2a2a', 3);
    poly(g, [[-34, -204], [0, -240], [36, -204]], '#5a4a6a');
    g.strokeStyle = '#c8323a'; g.lineWidth = 4; for (const k of [16, 7]) { g.beginPath(); g.arc(0, -124, k, 0, TAU); g.stroke(); }
    g.restore();

    cannon(g, 1330, 716);

    // moon-glass mount: stone plinth and brass yoke
    const mx = 1130;
    shade(g, mx, 700, 90, 14, 0.6);
    poly(g, [[mx - 60, 700], [mx - 44, 640], [mx + 44, 640], [mx + 60, 700]], lin(g, mx - 60, 0, mx + 60, 0, ['#6a6088', '#b0a0b8', '#d8c0c0']));
    rect(g, mx - 54, 628, 108, 16, '#c8b8c8');
    rect(g, mx - 9, 560, 18, 70, lin(g, mx - 9, 0, mx + 9, 0, ['#8a5a20', '#f0c860', '#a8702a']));
    g.beginPath(); g.arc(mx, 500, 84, 0.15 * Math.PI, 0.85 * Math.PI); g.strokeStyle = '#8a5a20'; g.lineWidth = 13; g.stroke(); g.strokeStyle = '#e8b850'; g.lineWidth = 6; g.stroke();
    for (const s of [-1, 1]) { line(g, [[mx + s * 75, 538], [mx + s * 84, 500]], '#8a5a20', 13); line(g, [[mx + s * 75, 538], [mx + s * 84, 500]], '#e8b850', 6); }
    }
    // flowers in the grass
    for (let i = 0; i < 70; i++) { const x = r() * 1450, y = 690 + r() * 200; if (((x - 780) / 480) ** 2 + ((y - 775) / 84) ** 2 < 1) continue; ell(g, x, y, 4, 3, r.pick(['#fff0f0', '#ffd860', '#ff90b0', '#c0b0ff'])); }
    A.vignette(g, 0.5);
    A.grain(g, W, H, 0.1);
  },
  back(g, t, has) {
    shimmer(g, t, 1000, 1400, 480, 680, '#fff0c8', 50, 4, 1180);
    if (!has('won')) {
      galleon(g, 760, 560 + Math.sin(t) * 2, 0.3, { t });
      fogBank(g, t, 556, { x0: 520, x1: 1040, a: 0.5, h: 44 });
    }
    // pennant line
    const pts = u => [180 + u * 150, 300 + u * 90 + Math.sin(u * Math.PI) * 30];
    line(g, [0, 0.25, 0.5, 0.75, 1].map(pts), '#2a2040', 2, true);
    for (let i = 1; i < 7; i++) { const [x, y] = pts(i / 7.5), f = Math.sin(t * 8 + i) * 6; poly(g, [[x - 9, y - 4], [x + 9, y + 6], [x + 8 + f, y + 32]], ['#e8404a', '#f8e8c8', '#f0b830'][i % 3]); }
    if (!has('lesson2')) { g.save(); g.translate(492, 590); g.rotate(0.2 + Math.sin(t * 3) * 0.04); rect(g, -16, -4, 32, 40, '#fff6dc'); for (let i = 0; i < 4; i++) line(g, [[-10, 6 + i * 7], [10, 6 + i * 7]], '#6a5a6a', 2); ell(g, 0, 0, 4, 4, '#e8404a'); g.restore(); }
  },
  props(g, t, has) {
    const mx = 1130, my = 500, on = has('lensset');
    if (on) {
      g.save(); g.globalCompositeOperation = 'lighter';
      g.restore();
      A.shaft(g, 1180, 200, 150, mx, my + 60, 110, '#cfe0ff', 0.3);
      g.save(); g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) { const k = 1 - i / 6; poly(g, [[mx - 56 * k, my + 14], [mx + 50 * k, my - 10], [mx - 104 + 8 * k, 734], [mx - 104 - 8 * k, 734]], lin(g, mx, my, mx - 104, 734, [css('#d0e8ff', 0.07), css('#f0f8ff', 0.16)])); }
      g.restore();
      lamp(g, mx - 104, 734, 80, '#cfe8ff', 0.8);
      motes(g, t, 8, [mx - 130, 560, 120, 180], '#e0f0ff', { size: 8, rise: -20 });
    }
    // little brass cradle where a lantern would sit
    ell(g, mx - 104, 748, 30, 8, '#6a4a20'); rect(g, mx - 108, 730, 8, 18, '#c8902a'); ell(g, mx - 104, 730, 20, 6, '#f0c860');
    g.save(); g.translate(mx, my); g.rotate(on ? -0.12 : 0.1);
    const sq = on ? 0.8 : 0.3;
    ell(g, 0, 0, 80, 80 * sq, '#8a5a20');
    ell(g, 0, -5, 80, 80 * sq, lin(g, -80, 0, 80, 0, ['#a8702a', '#ffe08a', '#b8802a']));
    ell(g, 0, -6, 66, 66 * sq, on ? rad(g, 0, -6, 2, 70, ['#f4f8ff', '#a8c0f8', '#5a68c0']) : lin(g, -60, -30, 60, 30, ['#8a90c0', '#4a4a80', '#6a6aa0']));
    g.beginPath(); g.ellipse(0, -6, 46, 44 * sq, 0, 3.6, 4.6); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 5; g.lineCap = 'round'; g.stroke();
    g.restore();
    for (const s of [-1, 1]) ell(g, mx + s * 84, my, 10, 10, '#f0c860');
    // crank
    const cy = on ? -26 : 26; line(g, [[mx + 90, my], [mx + 112, my], [mx + 112, my + cy], [mx + 126, my + cy]], '#3a2a30', 6); ell(g, mx + 130, my + cy, 9, 7, '#c8323a');
    if (on) { lamp(g, mx, my, 150, '#bcd8ff', 0.3); star(g, mx + 20, my - 20, 14 + Math.sin(t * 4) * 5, '#fff'); }
  },
  front(g, t) {
    // drifting petals and near grass
    for (let i = 0; i < 9; i++) {
      const u = (t * 0.06 + i * 0.113) % 1, x = 300 + u * 1300, y = 280 + u * 380 + Math.sin(t * 2 + i * 3) * 30 + (i % 3) * 40;
      ell(g, x, y, 6, 3.5, 'rgba(255,170,190,0.85)', t * 3 + i);
    }
    for (let i = 0; i < 46; i++) {
      const left = i < 26, bx = left ? (i * 13) % 330 - 10 : 1380 + (i * 29) % 240, h = 40 + ((i * 37) % 60), sw = Math.sin(t * 1.8 + i) * 8 + 10;
      taper(g, bx, 910, bx + sw * 0.3, 910 - h * 0.6, bx + sw + 8, 910 - h, 12, 1, i % 2 ? '#1a2a40' : '#24404a', 4);
    }
  },
};
