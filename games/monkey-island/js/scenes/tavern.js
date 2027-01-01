import * as A from '../paint.js';
import { lamp, flicker, icon, motes, signboard } from '../props.js';
const { W, H, TAU, rng, css, mix, lit, dim, lin, rad, poly, blob, ell, rect, line, taper, glow, haze, shade, dabs, clipped } = A;
const FY = 660;

function mug(g, x, y, s = 1) {
  g.save(); g.translate(x, y); g.scale(s, s);
  g.beginPath(); g.arc(14, -16, 9, -1.4, 1.4); g.strokeStyle = '#3a2018'; g.lineWidth = 6; g.stroke();
  rect(g, -14, -32, 28, 32, lin(g, -14, 0, 14, 0, ['#e0a860', '#b07838', '#6a4020']));
  rect(g, -14, -26, 28, 4, '#4a3a40'); rect(g, -14, -10, 28, 4, '#4a3a40');
  for (let i = 0; i < 4; i++) ell(g, -11 + i * 7.5, -34 - (i % 2) * 3, 8, 7, '#fff6e0');
  ell(g, -12, -26, 4, 7, '#fff6e0');
  g.restore();
}

function portrait(g, x, y) {
  g.save(); g.translate(x, y); g.rotate(-0.04);
  shade(g, 8, 10, 110, 130, 0.6);
  rect(g, -82, -104, 164, 208, lin(g, -80, -100, 80, 100, ['#ffe08a', '#c88a28', '#7a4a18']));
  rect(g, -66, -88, 132, 176, rad(g, 0, -10, 5, 120, ['#4a6a6a', '#1e2e3a']));
  clipped(g, () => { g.beginPath(); g.rect(-66, -88, 132, 176); }, () => {
    blob(g, [[-70, 100], [-56, 40], [0, 26], [56, 40], [70, 100]], '#2a5a6a');
    // suspiciously puffy water wings
    for (const s of [-1, 1]) { ell(g, s * 50, 58, 20, 17, '#ff9a30'); ell(g, s * 50 - 5, 52, 7, 5, '#ffd080'); ell(g, s * 52, 62, 5, 4, '#ffe040'); }
    blob(g, [[-24, -30], [24, -30], [26, 10], [0, 34], [-26, 10]], '#e8c0a0');
    poly(g, [[-26, 4], [26, 4], [18, 50], [6, 36], [0, 62], [-8, 36], [-18, 50]], '#f0ece4');
    line(g, [[-16, -14], [-5, -9]], '#2a1a20', 4); line(g, [[16, -14], [5, -9]], '#2a1a20', 4);
    ell(g, -10, -4, 3, 3.5, '#2a1a20'); ell(g, 10, -4, 3, 3.5, '#2a1a20');
    line(g, [[-8, 16], [0, 12], [8, 16]], '#5a2a20', 3, true);
    poly(g, [[-58, -28], [0, -78], [58, -28], [0, -36]], '#1e2a40'); line(g, [[-58, -28], [0, -78], [58, -28]], '#e0b040', 3);
    ell(g, 0, -50, 7, 7, '#f0ece4');
  });
  // a moustache some patron inked on, and a dart
  line(g, [[30, 30], [62, 6]], '#e8d0a0', 3); poly(g, [[60, 8], [76, -8], [74, 10]], '#e83a4a'); poly(g, [[60, 8], [66, -12], [58, -4]], '#e83a4a');
  rect(g, -40, 96, 80, 20, '#c88a28'); A.text(g, 'M. GLOAM', 0, 107, 15, '#3a200c');
  g.restore();
}

export default {
  behind: ['mags'],
  castScale: { mags: 1.12 },
  paint(g) {
    const r = rng(202);
    // back wall
    A.planks(g, r, 0, 0, W, FY, '#7a4a34', { vertical: true, size: 54, gap: '#2a1418' });
    rect(g, 0, 0, W, FY, lin(g, 0, 0, 0, FY, [css('#1a0a14', 0.75), css('#1a0a14', 0.15), css('#1a0a14', 0.35)]));
    // wainscot
    rect(g, 0, 540, W, 120, '#4a2a24'); for (let x = 10; x < W; x += 110) { rect(g, x, 556, 96, 90, '#5a3428'); rect(g, x, 556, 96, 5, '#7a4a34'); }
    rect(g, 0, 532, W, 12, '#8a5a3a');
    // floor
    A.floor(g, r, FY, H, '#8a5a3a', { vx: 800, vy: 200, n: 40, x0: -1600, x1: 3200 });
    rect(g, 0, FY, W, H - FY, lin(g, 0, FY, 0, H, [css('#1a0a14', 0.6), css('#1a0a14', 0.1), css('#1a0a14', 0.55)]));
    // rug
    g.save(); g.translate(760, 790); g.scale(1, 0.2);
    ell(g, 0, 0, 330, 330, '#6a1e2a'); ell(g, 0, 0, 300, 300, '#c8862a'); ell(g, 0, 0, 280, 280, '#8a2a30'); ell(g, 0, 0, 180, 180, '#c8862a'); ell(g, 0, 0, 165, 165, '#2a5a5a'); ell(g, 0, 0, 80, 80, '#c8862a');
    for (let i = 0; i < 24; i++) ell(g, Math.cos(i / 24 * TAU) * 232, Math.sin(i / 24 * TAU) * 232, 16, 16, '#e0a040');
    ell(g, 0, 0, 335, 335, 'rgba(60,25,20,0.5)');
    g.restore();

    // ceiling beams
    rect(g, 0, 0, W, 70, '#24121a');
    for (let i = -4; i < 14; i++) { const x = i * 150; poly(g, [[800 + (x - 800) * 0.8, 120], [800 + (x - 800) * 0.8 + 40, 120], [x + 60 - (800 - x) * 0.3, 0], [x - (800 - x) * 0.3, 0]], '#3e2224'); }
    rect(g, 0, 112, W, 34, lin(g, 0, 112, 0, 146, ['#6a3e2c', '#3a2020']));
    for (const x of [560, 960]) { rect(g, x - 16, 140, 32, 525, lin(g, x - 16, 0, x + 16, 0, ['#7a4a32', '#4a2a22', '#2a161a'])); line(g, [[x, 230], [x - 80, 146]], '#4a2a22', 18); line(g, [[x, 230], [x + 80, 146]], '#4a2a22', 18); }

    // exit door, far left, ajar on the violet evening
    poly(g, [[20, 690], [20, 330], [150, 350], [150, 668]], '#2a161a');
    poly(g, [[36, 684], [36, 350], [136, 364], [136, 668]], lin(g, 0, 350, 0, 680, ['#3a2a78', '#c8607a', '#ffb070', '#4a3a70']));
    ell(g, 100, 420, 16, 16, '#fff0c8');
    poly(g, [[36, 560], [136, 556], [136, 668], [36, 684]], '#3a3060');
    for (let i = 0; i < 5; i++) line(g, [[50 + (i % 2) * 20, 580 + i * 16], [90 + (i % 2) * 20, 580 + i * 16]], 'rgba(255,210,160,0.5)', 3);
    g.save(); g.globalCompositeOperation = 'lighter'; poly(g, [[36, 684], [136, 668], [300, 860], [60, 880]], lin(g, 80, 680, 200, 870, [css('#a080ff', 0.3), css('#a080ff', 0)])); g.restore();

    // hearth
    const hx = 350;
    A.stones(g, r, hx - 150, 150, 300, 520, '#8a7068', { size: 38, mortar: '#2e2024' });
    rect(g, hx - 150, 150, 300, 520, lin(g, hx - 150, 0, hx + 150, 0, [css('#1a0a14', 0.1), css('#1a0a14', 0), css('#1a0a14', 0.5)]));
    const mouth = () => { g.beginPath(); g.moveTo(hx - 100, 668); g.lineTo(hx - 100, 520); g.quadraticCurveTo(hx, 420, hx + 100, 520); g.lineTo(hx + 100, 668); g.closePath(); };
    g.save(); g.translate(hx, 668); g.scale(1.14, 1.1); g.translate(-hx, -668); mouth(); g.fillStyle = '#3a2a2c'; g.fill(); g.restore();
    mouth(); g.fillStyle = rad(g, hx, 650, 10, 190, ['#ff9a30', '#a83a1a', '#2a0e10']); g.fill();
    // mantel
    rect(g, hx - 180, 400, 360, 30, lin(g, 0, 400, 0, 430, ['#a8703e', '#5a3220']));
    rect(g, hx - 170, 430, 340, 14, 'rgba(20,8,10,0.5)');
    for (let i = 0; i < 4; i++) A.bottle(g, hx - 140 + i * 34, 400, 0.9 + (i % 2) * 0.2, ['#3a8a5a', '#c8782a', '#8a2a3a', '#3a6a9a'][i], i % 2);
    // ship in a bottle on the mantel
    g.save(); g.translate(hx + 80, 378);
    rect(g, -40, 14, 80, 8, '#3a2020');
    blob(g, [[-56, -18], [30, -20], [44, -8], [66, -7], [66, 7], [44, 8], [30, 18], [-56, 18]], 'rgba(180,230,220,0.35)', true, 0.5); g.strokeStyle = 'rgba(220,255,250,0.8)'; g.lineWidth = 2.5; g.stroke();
    poly(g, [[-36, 4], [20, 4], [12, 12], [-30, 12]], '#6a3a20'); for (const m of [-22, -6, 8]) poly(g, [[m, -14], [m, 2], [m + 12, 2]], '#fff6e0');
    rect(g, 64, -6, 10, 12, '#b88050'); g.restore();
    // crossed oars and a life ring above
    for (const s of [-1, 1]) { line(g, [[hx - 90 * s, 350], [hx + 80 * s, 190]], '#c89858', 9); ell(g, hx + 84 * s, 186, 30, 13, '#c89858', s > 0 ? -0.76 : 0.76 + Math.PI); }
    g.beginPath(); g.arc(hx, 270, 46, 0, TAU); g.strokeStyle = '#f4e8d8'; g.lineWidth = 24; g.stroke();
    g.setLineDash([36, 36.2]); g.strokeStyle = '#d8402e'; g.stroke(); g.setLineDash([]);
    // kettle crane
    line(g, [[hx - 96, 520], [hx + 10, 520], [hx + 10, 548]], '#1a1014', 6);
    // hook for the mitt
    rect(g, 496, 470, 70, 12, '#8a5a3a'); rect(g, 496, 470, 70, 3, '#c8885a');

    // chalkboard
    g.save(); g.translate(668, 330); g.rotate(0.02);
    line(g, [[-50, -90], [0, -130], [50, -90]], '#d8c0a0', 3);
    rect(g, -88, -96, 176, 196, '#a8703e'); rect(g, -76, -84, 152, 172, '#26343a');
    dabs(g, r, -70, -80, 130, 160, '#5a6a70', 20, { len: 30, wid: 12, a: 0.25 });
    A.text(g, 'INSULT', 0, -56, 28, '#fff4d8'); A.text(g, 'of the Week', 0, -26, 22, '#ffd870');
    for (let i = 0; i < 4; i++) line(g, [[-58, 6 + i * 18], [-20, 3 + i * 18], [10, 8 + i * 18], [56 - (i === 3 ? 40 : 0), 5 + i * 18]], 'rgba(255,255,255,0.6)', 3, true);
    g.restore();
    portrait(g, 858, 318);

    // back bar shelves
    rect(g, 1010, 190, 560, 380, '#2e181a');
    rect(g, 1024, 204, 532, 360, lin(g, 0, 204, 0, 560, ['#5a3024', '#8a4a2a']));
    glow(g, 1290, 400, 330, '#ff9a40', 0.3);
    const cols = ['#3a9a5a', '#d8862a', '#b8323e', '#3a78b8', '#8a4ab8', '#c8c040', '#e86a3a'];
    for (let s = 0; s < 3; s++) {
      const y = 300 + s * 100;
      for (let x = 1046; x < 1540; x += r.range(30, 44)) { if (s === 0 && x > 1220 && x < 1370) continue; A.bottle(g, x, y, r.range(0.95, 1.4), r.pick(cols), Math.floor(r() * 3)); }
      rect(g, 1016, y, 548, 14, '#a8683a'); rect(g, 1016, y + 14, 548, 10, 'rgba(20,8,10,0.45)');
    }
    // the tamarin idol-mug mascot on the top shelf: a stuffed tamarin
    g.save(); g.translate(1295, 300);
    ell(g, 0, -30, 24, 30, '#d8782a'); ell(g, 0, -66, 22, 20, '#e8882a');
    for (const s of [-1, 1]) blob(g, [[s * 14, -80], [s * 44, -84], [s * 40, -56], [s * 16, -56]], '#fff0d8');
    ell(g, 0, -62, 14, 14, '#5a3a3a'); ell(g, -6, -66, 3, 3, '#fff'); ell(g, 6, -66, 3, 3, '#fff');
    line(g, [[-8, -56], [0, -52], [8, -56]], '#fff', 2, true); taper(g, 18, -10, 60, -10, 50, -60, 12, 8, '#b85a1a');
    g.restore();
    signboard(g, 1290, 172, 250, 44, 'Grog · Grub · Gossip', { size: 24, c: '#2a5a5a' });

    // bunting
    for (const [x0, x1, y] of [[150, 560, 150], [560, 960, 150], [960, 1600, 146]]) {
      if (x0 > 900) continue;
      A.rope(g, x0, y, x1, y, 22, '#c8a878', 2);
      for (let i = 1; i < 10; i++) { const u = i / 10, x = x0 + (x1 - x0) * u, yy = y + 4 * 22 * u * (1 - u) * 1.0 + 0; poly(g, [[x - 13, yy], [x + 13, yy], [x, yy + 30]], ['#d8402e', '#e8b83a', '#2a8a8a', '#f0e0c0'][i % 4]); }
    }
    // side table with a candle behind Lorenzo's spot is omitted; barrels in the corner
    A.barrel(g, 620, 690, 0.9, '#8a5434'); A.barrel(g, 900, 684, 0.8, '#7a4a30');
    mug(g, 610, 580, 1); mug(g, 905, 588, 0.9);
    // warm pool of firelight
    g.save(); g.globalCompositeOperation = 'lighter'; haze(g, 380, 760, 420, '#ff7a20', 0.4, 0.3); haze(g, 1200, 780, 400, '#ff9a40', 0.18, 0.25); g.restore();
    glow(g, 350, 580, 420, '#ff7a20', 0.3);
    A.vignette(g, 0.6, '#12060c');
    A.grain(g, W, H, 0.12);
  },
  back(g, t, has) {
    // fire
    const hx = 350;
    g.save(); g.beginPath(); g.rect(hx - 100, 470, 200, 200); g.clip();
    for (let layer = 0; layer < 3; layer++) {
      const c = ['#ff5a1a', '#ffa020', '#fff0a0'][layer], k = 1 - layer * 0.28;
      for (let i = -2; i <= 2; i++) {
        const h = (120 - Math.abs(i) * 26) * k * (0.8 + 0.25 * Math.sin(t * (8 + i) + i * 2 + layer)), x = hx + i * 30 * k, w = Math.sin(t * 6 + i + layer) * 12;
        taper(g, x, 650, x - w, 650 - h * 0.5, x + w, 650 - h, 54 * k, 2, c, 8);
      }
    }
    g.restore();
    for (const s of [-1, 1]) { g.save(); g.translate(hx, 652); g.rotate(s * 0.12); rect(g, -70, -10, 140, 20, '#3a1e18'); rect(g, -70, -10, 140, 5, '#ff8a30'); g.restore(); }
    ell(g, hx + 10, 572, 34, 28, '#1e1418'); rect(g, hx - 26, 548, 72, 10, '#2e2228'); ell(g, hx, 566, 8, 10, 'rgba(255,160,80,0.35)');
    motes(g, t, 10, [hx - 80, 470, 160, 170], '#ffa040', { rise: 60, size: 7, drift: 10 });
    lamp(g, hx, 610, 330, '#ff7a20', 0.3 * flicker(t));
    if (!has('mitt')) icon(g, 'mitt', 530, 520, 76, Math.PI + Math.sin(t * 1.5) * 0.03);
  },
  // the bar stands in front of Mags
  mid(g, t, has) {
    if (!this.bar) {
      const c = (this.bar = A.canvas(W, H)), q = c.getContext('2d'), r = rng(9);
      shade(q, 1280, 730, 420, 40, 0.7);
      A.planks(q, r, 990, 580, 640, 150, '#6a3a26', { vertical: true, size: 46, gap: '#24121a' });
      for (let x = 1010; x < 1600; x += 130) { q.strokeStyle = '#a8683a'; q.lineWidth = 5; q.strokeRect(x, 604, 104, 96); q.fillStyle = 'rgba(255,170,90,0.08)'; q.fillRect(x, 604, 104, 96); }
      rect(q, 990, 580, 640, 150, lin(q, 0, 580, 0, 730, [css('#1a0a14', 0.5), css('#1a0a14', 0), css('#1a0a14', 0.5)]));
      poly(q, [[990, 580], [960, 560], [960, 700], [990, 730]], '#3a1e1a');
      poly(q, [[950, 556], [1640, 556], [1640, 572], [975, 572]], '#d8985a');
      rect(q, 972, 570, 660, 20, lin(q, 0, 570, 0, 590, ['#a8683a', '#5a2e1e']));
      rect(q, 990, 706, 640, 7, '#e0b050');
      mug(q, 1400, 562, 1.2); mug(q, 1450, 560, 1.1); mug(q, 1540, 562, 1.2);
      // cake stand
      ell(q, 1062, 560, 50, 8, '#e8e0e8'); ell(q, 1062, 556, 54, 8, '#ffffff');
    }
    g.drawImage(this.bar, 850, 520, 750, 260, 850, 520, 750, 260);
    if (!has('cake')) {
      icon(g, 'cake', 1062, 524, 92);
      // flies with ambitions
      const a = t * 3; ell(g, 1062 + Math.cos(a) * 50, 480 + Math.sin(a * 1.7) * 12, 3, 3, '#111'); ell(g, 1062 + Math.cos(a * 0.8 + 2) * 40, 474 + Math.sin(a * 2.3) * 10, 3, 3, '#111');
    }
  },
  front(g, t) {
    // swinging ship-wheel chandelier
    for (const [x, y, k] of [[760, 150, 0], [180, 190, 2]]) {
      if (k) continue;
      const sw = Math.sin(t * 1.1 + k) * 0.03;
      g.save(); g.translate(x, 0); g.rotate(sw);
      line(g, [[0, 0], [0, y - 10]], '#1a1014', 4); line(g, [[0, y - 60], [-90, y]], '#1a1014', 3); line(g, [[0, y - 60], [90, y]], '#1a1014', 3);
      g.beginPath(); g.ellipse(0, y, 100, 20, 0, 0, TAU); g.strokeStyle = '#4a2a1e'; g.lineWidth = 10; g.stroke();
      for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + 0.3, cx = Math.cos(a) * 100, cy = y + Math.sin(a) * 20; rect(g, cx - 5, cy - 28, 10, 26, '#f4e8c8'); ell(g, cx, cy - 35, 5, 9, '#ffd860'); lamp(g, cx, cy - 36, 70, '#ffa840', 0.5 * flicker(t, i)); }
      g.restore();
    }
    lamp(g, 760, 200, 500, '#ff9a40', 0.1);
  },
};
