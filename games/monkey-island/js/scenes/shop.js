import * as A from '../paint.js';
import { lamp, flicker, icon, motes, star } from '../props.js';
const { W, H, TAU, rng, css, mix, lit, dim, lin, rad, poly, blob, ell, rect, line, taper, glow, haze, shade, dabs, clipped } = A;
const FY = 690;

function shelfJar(g, r, x, y) {
  const c = r.pick(['#40e0a0', '#ff5a9a', '#50b0ff', '#c080ff', '#ffb040', '#a0f060']);
  const k = r();
  if (k < 0.6) { A.bottle(g, x, y, r.range(1, 1.5), c, Math.floor(r() * 3)); if (r() < 0.5) glow(g, x, y - 20, 40, c, 0.35); }
  else if (k < 0.8) { // books
    for (let i = 0; i < 4; i++) { const h = r.range(40, 62); rect(g, x - 14 + i * 11, y - h, 10, h, r.pick(['#8a2a3a', '#2a5a6a', '#6a4a2a', '#4a3a7a', '#a8782a'])); rect(g, x - 14 + i * 11, y - h + 8, 10, 3, '#e0b860'); }
  } else if (k < 0.9) { // skull-ish candle cluster
    for (let i = 0; i < 3; i++) { const h = 18 + i * 12 - (i === 2 ? 20 : 0); rect(g, x - 14 + i * 11, y - h, 9, h, '#f0e4c8'); ell(g, x - 9.5 + i * 11, y - h - 6, 3.5, 6, '#ffc850'); }
    glow(g, x, y - 40, 50, '#ffa040', 0.4);
  } else { ell(g, x, y - 20, 20, 20, rad(g, x - 6, y - 28, 2, 26, ['#ffffff', c, dim(c, 0.6)])); rect(g, x - 12, y - 6, 24, 7, '#c89838'); glow(g, x, y - 20, 46, c, 0.35); }
}
function shelves(g, r, x, y, w, rows) {
  rect(g, x - 10, y - 110, w + 20, rows * 120 + 10, '#1e1230');
  rect(g, x, y - 100, w, rows * 120 - 6, lin(g, 0, y - 100, 0, y + rows * 120, ['#2e1c48', '#4a2a58']));
  for (let i = 0; i < rows; i++) {
    const sy = y + i * 120;
    for (let sx = x + 26; sx < x + w - 20; sx += r.range(36, 54)) shelfJar(g, r, sx, sy);
    rect(g, x - 10, sy, w + 20, 14, '#9a6a48'); rect(g, x - 10, sy, w + 20, 4, '#d8a068'); rect(g, x, sy + 14, w, 12, 'rgba(10,5,20,0.5)');
  }
  for (const px of [x - 14, x + w]) rect(g, px, y - 116, 14, rows * 120 + 20, '#6a4438');
}

export default {
  paint(g) {
    const r = rng(303);
    rect(g, 0, 0, W, FY, lin(g, 0, 0, W, FY, ['#2a2050', '#3e2a66', '#241a44']));
    // wallpaper damask
    for (let y = 40; y < FY; y += 70) for (let x = (y / 70) % 2 ? 35 : 0; x < W; x += 70) { star(g, x, y, 12, 'rgba(255,210,140,0.07)'); ell(g, x, y + 35, 3, 3, 'rgba(255,210,140,0.08)'); }
    dabs(g, r, 0, 0, W, FY, '#3a2a66', 300, { len: 50, wid: 16, a: 0.3, spread: 3 });
    A.floor(g, r, FY, H, '#6a4a5a', { vx: 800, vy: 260, n: 40, x0: -1600, x1: 3200 });
    rect(g, 0, FY, W, 210, lin(g, 0, FY, 0, H, [css('#120a24', 0.7), css('#120a24', 0.2), css('#120a24', 0.6)]));
    rect(g, 0, FY - 16, W, 18, '#1a1030');
    // zodiac rug
    g.save(); g.translate(720, 800); g.scale(1, 0.19);
    ell(g, 0, 0, 420, 420, '#c8902a'); ell(g, 0, 0, 400, 400, '#1e6a70'); ell(g, 0, 0, 300, 300, '#c8902a'); ell(g, 0, 0, 288, 288, '#3a2a70');
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; star(g, Math.cos(a) * 345, Math.sin(a) * 345, 30, '#f0c860'); line(g, [[Math.cos(a) * 120, Math.sin(a) * 120], [Math.cos(a) * 285, Math.sin(a) * 285]], '#c8902a', 6); }
    ell(g, 0, 0, 120, 120, '#e8b040');
    g.restore();

    // arched ceiling ribs
    for (let i = 0; i < 5; i++) { g.beginPath(); g.ellipse(800, 330, 900 - i * 30, 330 - i * 8, 0, Math.PI, 0); g.strokeStyle = i ? 'rgba(20,10,40,0.25)' : '#1a1030'; g.lineWidth = i ? 6 : 60; g.stroke(); }
    rect(g, 0, 0, W, 60, lin(g, 0, 0, 0, 60, ['#120a24', css('#120a24', 0)]));

    // door out
    const arch = (x, w, top, bot) => { g.beginPath(); g.moveTo(x, bot); g.lineTo(x, top + w / 2); g.arc(x + w / 2, top + w / 2, w / 2, Math.PI, 0); g.lineTo(x + w, bot); g.closePath(); };
    arch(62, 156, 318, 700); g.fillStyle = '#c8902a'; g.fill();
    arch(76, 128, 332, 700); g.fillStyle = lin(g, 0, 330, 0, 700, ['#2a2a70', '#b85a8a', '#ffa868']); g.fill();
    clipped(g, () => arch(76, 128, 332, 700), () => { rect(g, 70, 560, 140, 150, '#3a3470'); for (let i = 0; i < 6; i++) line(g, [[90 + r() * 60, 580 + i * 18], [130 + r() * 60, 580 + i * 18]], 'rgba(255,200,160,0.5)', 3); ell(g, 160, 420, 18, 18, '#fff0c8'); });
    // bead curtain pushed aside
    for (let i = 0; i < 6; i++) for (let j = 0; j < 22; j++) ell(g, 84 + i * 7 + Math.sin(j * 0.2) * 3 - j * 0.2, 380 + j * 14 - (i * 4), 4, 5, ['#ff6a8a', '#ffc850', '#50d0c0'][(i + (j >> 2)) % 3]);

    shelves(g, r, 290, 290, 330, 3);
    // round moon window
    const wx = 830, wy = 300;
    ell(g, wx, wy, 150, 150, '#c8902a'); ell(g, wx, wy, 138, 138, '#6a4438');
    clipped(g, () => ell(g, wx, wy, 126, 126), () => {
      rect(g, wx - 130, wy - 130, 260, 260, lin(g, 0, wy - 130, 0, wy + 130, ['#141848', '#4a3a90', '#c86a90']));
      for (let i = 0; i < 40; i++) ell(g, wx + r.jit(126), wy + r.jit(126), 1.3, 1.3, '#fff');
      A.moon(g, r, wx + 30, wy - 20, 52);
      A.ridge(g, r, [[wx - 140, wy + 90], [wx - 60, wy + 60], [wx, wy + 84], [wx + 140, wy + 70]], '#1e1840', 4, wy + 140);
      for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI; line(g, [[wx + Math.cos(a) * 130, wy + Math.sin(a) * 130], [wx - Math.cos(a) * 130, wy - Math.sin(a) * 130]], '#4a2e30', 5); }
      g.beginPath(); g.arc(wx, wy, 60, 0, TAU); g.strokeStyle = '#4a2e30'; g.lineWidth = 5; g.stroke();
    });
    glow(g, wx, wy, 300, '#8080ff', 0.25);
    g.save(); g.globalCompositeOperation = 'lighter';
    poly(g, [[wx - 110, wy + 60], [wx + 110, wy + 60], [wx + 60, 880], [wx - 330, 880]], lin(g, 0, wy, 0, 880, [css('#9090ff', 0.16), css('#9090ff', 0.02)]));
    g.restore();

    // right wall: tall cabinet and the sword mount
    shelves(g, r, 1330, 270, 250, 3);
    // velvet sword plaque
    g.save(); g.translate(1150, 330);
    blob(g, [[-120, -70], [120, -70], [130, 0], [120, 70], [-120, 70], [-130, 0]], '#c8902a', true, 0.3);
    blob(g, [[-110, -60], [110, -60], [118, 0], [110, 60], [-110, 60], [-118, 0]], rad(g, 0, 0, 5, 130, ['#b02a4a', '#5a1430']), true, 0.3);
    for (const s of [-50, 50]) { rect(g, s - 4, 0, 8, 22, '#e0b050'); }
    g.restore();
    // hanging herbs and charms
    for (let i = 0; i < 16; i++) {
      const x = 250 + i * 85 + r.jit(20), len = r.range(50, 150);
      if (x > 680 && x < 980) continue;
      line(g, [[x, 0], [x, len]], '#c8a878', 2);
      const k = i % 3;
      if (k === 0) for (let j = 0; j < 9; j++) taper(g, x, len, x + (j - 4) * 6, len + 30, x + (j - 4) * 8, len + 60 + r.jit(10), 8, 2, r.pick(['#5a8a4a', '#7a9a4a', '#8a6aa8', '#b8863a']), 4);
      else if (k === 1) { star(g, x, len + 14, 18, '#f0c860'); glow(g, x, len + 14, 30, '#ffc860', 0.3); }
      else { g.beginPath(); g.arc(x, len + 14, 14, 0.6, 5.0); g.arc(x + 8, len + 9, 11, 4.4, 1.2, true); g.closePath(); g.fillStyle = '#f0c860'; g.fill(); }
    }
    // clutter on the floor: sacks, a globe, stacked books
    for (const [x, c] of [[300, '#a8885a'], [370, '#8a6a4a']]) { shade(g, x, 712, 60, 12); blob(g, [[x - 44, 712], [x - 48, 660], [x - 20, 630], [x - 26, 612], [x + 26, 612], [x + 20, 630], [x + 48, 660], [x + 44, 712]], lin(g, x - 40, 0, x + 40, 0, [lit(c, 0.2), c, dim(c, 0.5)]), true, 0.8); line(g, [[x - 20, 632], [x + 20, 632]], '#5a3a2a', 5); }
    // armillary globe
    g.save(); g.translate(560, 700);
    shade(g, 0, 6, 60, 12); line(g, [[0, 0], [0, -70]], '#6a4438', 10); line(g, [[-34, 4], [0, -20], [34, 4]], '#6a4438', 8);
    ell(g, 0, -120, 48, 48, rad(g, -16, -138, 4, 64, ['#a8e0d0', '#3a8a9a', '#1a3a6a']));
    blob(g, [[-30, -140], [-6, -150], [4, -124], [-14, -100], [-28, -116]], '#d8b868'); blob(g, [[14, -120], [36, -126], [30, -96], [16, -100]], '#d8b868');
    g.strokeStyle = '#e0b050'; g.lineWidth = 5; g.beginPath(); g.ellipse(0, -120, 62, 62, 0, 0, TAU); g.stroke(); g.beginPath(); g.ellipse(0, -120, 66, 18, -0.4, 0, TAU); g.stroke();
    g.restore();

    // counter on the right
    shade(g, 1330, 760, 300, 30, 0.7);
    rect(g, 1130, 590, 420, 170, lin(g, 0, 590, 0, 760, ['#6a3e48', '#3a2038']));
    for (let i = 0; i < 3; i++) { const x = 1150 + i * 134; rect(g, x, 616, 116, 124, '#4a2a48'); g.strokeStyle = '#c8902a'; g.lineWidth = 3; g.strokeRect(x + 6, 622, 104, 112); star(g, x + 58, 678, 26, '#c8902a'); }
    rect(g, 1112, 572, 456, 24, lin(g, 0, 572, 0, 596, ['#d8a068', '#7a4a38']));
    // cloth runner
    poly(g, [[1250, 572], [1400, 572], [1400, 700], [1325, 730], [1250, 700]], lin(g, 1250, 0, 1400, 0, ['#1e7a78', '#2aa098', '#17605e']));
    line(g, [[1258, 694], [1325, 720], [1392, 694]], '#f0c860', 4);
    // crystal ball
    poly(g, [[1300, 574], [1350, 574], [1340, 556], [1310, 556]], '#c8902a');
    // ledger and oddments
    poly(g, [[1150, 572], [1160, 552], [1205, 558], [1250, 552], [1258, 572]], '#f4e8c8'); line(g, [[1205, 558], [1205, 572]], '#8a6a4a', 2);
    for (let i = 0; i < 3; i++) rect(g, 1440 + i * 4, 556 - i * 16, 80 - i * 10, 16, ['#8a2a3a', '#2a5a6a', '#a8782a'][i]);
    A.vignette(g, 0.65);
    A.grain(g, W, H, 0.12);
  },
  back(g, t, has) {
    // cauldron bubbling beneath the window
    const cx = 800, cy = 700;
    lamp(g, cx, cy - 110, 220, '#60ff90', 0.3 * flicker(t));
    shade(g, cx, cy + 6, 110, 18, 0.7);
    for (let i = -1; i <= 1; i++) taper(g, cx + i * 30, cy, cx + i * 30, cy - 14, cx + i * 30 + Math.sin(t * 9 + i) * 6, cy - 40, 26, 2, i ? '#ff8a20' : '#ffc040', 5);
    for (const s of [-1, 1]) line(g, [[cx + s * 50, cy - 30], [cx + s * 62, cy + 4]], '#15101e', 12);
    ell(g, cx, cy - 72, 92, 70, rad(g, cx - 30, cy - 100, 5, 120, ['#5a5478', '#2a2440', '#120e1e']));
    ell(g, cx, cy - 124, 84, 20, '#3a3450'); ell(g, cx, cy - 124, 72, 14, '#7dff9a'); ell(g, cx - 10, cy - 126, 44, 7, '#c8ffd0');
    for (let i = 0; i < 7; i++) {
      const u = (t * 0.7 + i * 0.37) % 1, bx = cx - 55 + ((i * 47) % 110), s = 4 + (i % 3) * 3;
      if (u < 0.7) { ell(g, bx, cy - 126 - u * 8, s * (0.5 + u), s * (0.5 + u), '#b8ffc4'); }
      else { g.globalAlpha = (1 - u) * 2; ell(g, bx + Math.sin(u * 9 + i) * 8, cy - 130 - (u - 0.7) * 300, s * 0.7, s * 0.7, '#b8ffc4'); g.globalAlpha = 1; }
    }
    for (let i = 0; i < 5; i++) { const u = (t * 0.25 + i / 5) % 1; haze(g, cx + Math.sin(u * 5 + i * 2) * 30, cy - 140 - u * 170, 30 + u * 40, '#80ffa0', 0.22 * (1 - u)); }
    // crystal ball swirl
    const bx = 1325, by = 524;
    lamp(g, bx, by, 110, '#c080ff', 0.45 + Math.sin(t * 2) * 0.1);
    ell(g, bx, by, 36, 36, rad(g, bx - 10, by - 12, 2, 46, ['#fbe8ff', '#b070f0', '#4a2a90']));
    clipped(g, () => ell(g, bx, by, 35, 35), () => { for (let i = 0; i < 3; i++) { g.beginPath(); g.ellipse(bx, by, 26 - i * 6, 9, t * (0.8 + i * 0.3) + i, 0, 4); g.strokeStyle = 'rgba(255,255,255,0.45)'; g.lineWidth = 3; g.stroke(); } });
    ell(g, bx - 13, by - 15, 8, 5, 'rgba(255,255,255,0.8)', -0.6);
    if (!has('cutlass')) {
      g.save(); g.translate(1150, 330); g.scale(1.25, 1); icon(g, 'cutlass', 0, 0, 150, 0.7); g.restore();
      const u = (t % 4) / 0.6; if (u < 1) star(g, 1090 + u * 130, 330 - u * 20, 16 * Math.sin(u * Math.PI), '#fff');
      g.save(); g.translate(1218, 392); g.rotate(0.15 + Math.sin(t * 2) * 0.05); line(g, [[0, -40], [0, 0]], '#e8d8b0', 2); rect(g, -30, 0, 60, 28, '#f4e4b8'); A.text(g, 'TRADE', 0, 15, 16, '#8a1a2a'); g.restore();
    }
    motes(g, t, 16, [200, 150, 1200, 500], '#ffd890', { size: 7, drift: 30, rise: 6 });
  },
  front(g, t) {
    // hanging censer
    for (const [x, len, c, k] of [[700, 150, '#ffb050', 0], [990, 110, '#ff70b0', 1.7]]) {
      g.save(); g.translate(x, -10); g.rotate(Math.sin(t * 0.9 + k) * 0.04);
      line(g, [[0, 0], [0, len]], '#c8902a', 3);
      lamp(g, 0, len + 30, 120, c, 0.5 * flicker(t, k));
      poly(g, [[0, len - 6], [24, len + 18], [16, len + 52], [0, len + 66], [-16, len + 52], [-24, len + 18]], c);
      g.strokeStyle = '#6a3a18'; g.lineWidth = 4; g.stroke(); line(g, [[0, len - 6], [0, len + 66]], '#6a3a18', 3); line(g, [[-24, len + 18], [24, len + 18]], '#6a3a18', 3);
      g.restore();
    }
  },
};
