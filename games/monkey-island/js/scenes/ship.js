import * as A from '../paint.js';
import { lamp, flicker, icon, motes, fogBank, shimmer, star } from '../props.js';
const { W, H, TAU, rng, css, mix, lit, dim, lin, rad, poly, blob, ell, rect, line, taper, glow, haze, shade, dabs, clipped } = A;
const WOOD = '#2e5a66', EDGE = '#8affd8';

function tatteredSail(g, r, x, y, w, h) {
  const p = () => {
    g.beginPath(); g.moveTo(x, y); g.lineTo(x + w, y); g.quadraticCurveTo(x + w + 40, y + h / 2, x + w + 10, y + h);
    const n = 12; for (let i = 1; i <= n; i++) g.lineTo(x + w + 10 - (i / n) * (w + 10), y + h - (i % 2 ? r.range(20, 70) : r.range(-6, 14)) + Math.sin(i / n * Math.PI) * 20);
    g.quadraticCurveTo(x + 40, y + h / 2, x, y); g.closePath();
  };
  p(); g.fillStyle = lin(g, x, y, x + w, y + h, ['rgba(160,255,225,0.55)', 'rgba(70,170,170,0.4)', 'rgba(30,90,120,0.35)']); g.fill();
  g.strokeStyle = 'rgba(180,255,230,0.4)'; g.lineWidth = 2; g.stroke();
  const r2 = rng(x);
  for (let i = 1; i < 6; i++) line(g, [[x + (w / 6) * i, y], [x + (w / 6) * i + 22, y + h / 2], [x + (w / 6) * i + 6, y + h - 50]], 'rgba(20,70,90,0.3)', 2, true);
  for (let i = 0; i < 6; i++) { const hx = x + 60 + r2() * (w - 100), hy = y + 40 + r2() * (h - 130), s = r2.range(8, 18); poly(g, [[hx, hy - s * 1.6], [hx + s * 0.5, hy - s * 0.3], [hx + s * 0.3, hy + s * 0.2], [hx + s * 0.6, hy + s], [hx - s * 0.1, hy + s * 1.8], [hx - s * 0.5, hy + s * 0.2]], 'rgba(8,20,40,0.55)'); }
  rect(g, x - 40, y - 8, w + 80, 16, '#1a3a48'); rect(g, x - 40, y - 8, w + 80, 4, css(EDGE, 0.5));
}

export default {
  castScale: { custard: 1.35 },
  paint(g) {
    const r = rng(606);
    A.sky(g, [[0, '#050c20'], [0.5, '#0e2e48'], [1, '#2a7a78']], 600);
    A.stars(g, r, 200, 380, '#d0fff0');
    A.moon(g, r, 420, 190, 110, '#e8ffe8', '#60e0c0');
    for (let i = 0; i < 9; i++) A.streak(g, r, r() * W, 120 + r() * 330, 420, r.pick(['#1a5a68', '#3aa898', '#0e2a48']), 0.5, 14);
    A.cloud(g, r, 1050, 330, 500, 90, { base: '#1e5a68', light: '#6ae0c0', dark: '#0a1e34', lx: -0.9, a: 0.9 });
    A.cloud(g, r, 250, 400, 420, 60, { base: '#1e5a68', light: '#6ae0c0', dark: '#0a1e34', lx: 0.6, a: 0.9 });
    // Gibber Isle far away, its windows warm
    A.ridge(g, r, [[560, 540], [680, 470], [760, 400], [800, 350], [860, 340], [900, 380], [960, 450], [1100, 540]], '#12304a', 5, 545);
    for (let i = 0; i < 26; i++) { const x = 660 + r() * 300, y = 530 - r() * 50; rect(g, x, y, 4, 4, '#ffc870'); glow(g, x, y, 10, '#ffa040', 0.5); }
    A.sea(g, r, 540, 700, ['#3aa898', '#14506a', '#0a2438'], { gx: 420, glint: '#c0ffe8', spread: 160, n: 200, dark: '#04101e' });

    // rigging web
    g.strokeStyle = 'rgba(120,220,200,0.35)'; g.lineWidth = 2;
    for (let i = 0; i < 9; i++) { g.beginPath(); g.moveTo(760 + i * 6, -10); g.lineTo(180 + i * 46, 600); g.stroke(); }
    for (let j = 1; j < 14; j++) { const u = j / 14; g.beginPath(); g.moveTo(760 + (180 - 760) * u, 600 * u); g.lineTo(808 + (548 - 808) * u, 600 * u); g.stroke(); }
    tatteredSail(g, r, 560, 40, 460, 300);
    // mainmast
    rect(g, 770, 0, 64, 700, lin(g, 770, 0, 834, 0, ['#4a8a8a', '#24485a', '#0e2234']));
    for (let y = 60; y < 700; y += 110) { rect(g, 766, y, 72, 14, '#0e2234'); rect(g, 766, y, 72, 3, css(EDGE, 0.5)); }
    dabs(g, r, 775, 0, 50, 700, WOOD, 60, { ang: 1.57, len: 50, wid: 3, spread: 0.05 });

    // quarterdeck and stern castle on the right
    const castle = [[1180, 700], [1180, 330], [1640, 250], [1640, 700]];
    poly(g, castle, '#16303e');
    clipped(g, () => poly(g, castle), () => {
      A.planks(g, r, 1180, 250, 460, 460, '#2a5060', { size: 30, gap: '#0a1a28' });
      rect(g, 1180, 250, 460, 460, lin(g, 1180, 0, 1600, 0, [css('#40c0a0', 0.15), css('#040c1a', 0.6)]));
    });
    poly(g, [[1160, 340], [1640, 256], [1640, 280], [1160, 362]], '#3a6a78'); line(g, [[1160, 340], [1640, 256]], EDGE, 3);
    for (let i = 0; i < 12; i++) { const x = 1180 + i * 40, y = 336 - i * 7; rect(g, x, y - 60, 10, 62, '#2a5060'); ell(g, x + 5, y - 30, 9, 12, '#3a6a78'); }
    line(g, [[1170, 276], [1640, 194]], '#4a8a90', 12); line(g, [[1170, 271], [1640, 189]], css(EDGE, 0.7), 3);
    // stern gallery windows
    for (let i = 0; i < 3; i++) A.windowLit(g, 1290 + i * 100, 420 - i * 16, 62, 100, { c: '#70ffb0', frame: '#0e2234', arch: true });
    // gilded scrollwork
    for (let i = 0; i < 6; i++) { g.beginPath(); g.arc(1230 + i * 70, 580, 22, 0, 4.2); g.strokeStyle = '#6ac8a0'; g.lineWidth = 5; g.stroke(); }
    // stairs up to the quarterdeck
    poly(g, [[1000, 700], [1190, 350], [1200, 700]], '#0e2234');
    for (let i = 0; i < 9; i++) { const x = 1010 + i * 20, y = 690 - i * 38; poly(g, [[x, y], [x + 70, y], [x + 70, y + 12], [x, y + 12]], '#4a8090'); rect(g, x, y, 70, 3, css(EDGE, 0.7)); }
    line(g, [[1000, 712], [1186, 366]], '#2a5060', 18); line(g, [[1060, 716], [1200, 450]], '#1a3a4a', 14);
    line(g, [[1000, 600], [1180, 262]], '#4a8a90', 10); for (let i = 0; i < 6; i++) line(g, [[1010 + i * 32, 690 - i * 60], [1010 + i * 32, 590 - i * 60]], '#3a6a78', 7);
    // ship's wheel peeking above
    g.save(); g.translate(1400, 250); g.strokeStyle = '#4a8a90'; g.lineWidth = 9; g.beginPath(); g.arc(0, 0, 56, 0, TAU); g.stroke();
    for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; line(g, [[0, 0], [Math.cos(a) * 80, Math.sin(a) * 80]], '#4a8a90', 8); } ell(g, 0, 0, 14, 14, '#8adcc0'); g.restore();

    // bulwark
    rect(g, 0, 590, 1010, 110, '#1a3a4a');
    clipped(g, () => { g.beginPath(); g.rect(0, 590, 1010, 110); }, () => { A.planks(g, r, 0, 590, 1010, 110, '#24485a', { size: 27, gap: '#0a1a28' }); for (let x = 30; x < 1000; x += 120) { rect(g, x, 590, 22, 110, '#16303e'); rect(g, x, 590, 4, 110, css(EDGE, 0.25)); } });
    rect(g, 0, 576, 1020, 20, '#3e7080'); rect(g, 0, 576, 1020, 4, EDGE);

    // deck
    A.floor(g, r, 696, H, '#3a6470', { vx: 760, vy: 300, n: 46, x0: -1800, x1: 3400 });
    rect(g, 0, 696, W, 204, lin(g, 0, 696, 0, H, [css('#04101e', 0.65), css('#04101e', 0.15), css('#04101e', 0.6)]));
    g.save(); g.globalCompositeOperation = 'lighter'; haze(g, 500, 780, 420, '#40c0a0', 0.22, 0.2); haze(g, 1150, 790, 300, '#40ffb0', 0.2, 0.25); g.restore();
    // barnacles and weed
    for (let i = 0; i < 60; i++) { const x = r() * W, y = r() < 0.5 ? 600 + r() * 96 : 700 + r() * 20; ell(g, x, y, r.range(2, 6), r.range(2, 5), 'rgba(180,230,210,0.5)'); }
    for (let i = 0; i < 26; i++) { const x = r() * 1000; taper(g, x, 594, x + 6, 620, x + r.jit(8), 620 + r.range(10, 60), 8, 1, r.pick(['#2a8a6a', '#1e6a5a', '#3aa87a']), 4); }

    // gangway gap at the left where the rowboat waits
    rect(g, 60, 570, 130, 130, '#0a2438'); rect(g, 60, 570, 130, 130, lin(g, 0, 570, 0, 700, ['#14506a', '#0a2438']));
    for (const x of [52, 186]) { rect(g, x, 556, 18, 150, '#3e7080'); ell(g, x + 9, 552, 14, 14, '#6ac8b0'); }
    for (let i = 0; i < 5; i++) line(g, [[90, 600 + i * 22], [160, 600 + i * 22]], '#c8b888', 5);
    line(g, [[92, 580], [90, 700]], '#a89868', 4); line(g, [[158, 580], [160, 700]], '#a89868', 4);

    // capstan / perch for Custard: a broken spar
    line(g, [[560, 700], [566, 480]], '#16303e', 20); line(g, [[560, 700], [566, 480]], '#3a6a78', 13);
    line(g, [[500, 478], [680, 470]], '#16303e', 18); line(g, [[500, 476], [680, 468]], '#4a8a90', 10);
    A.coil(g, 566, 610, 0.5, '#7aa8a0');

    // chart table with the logbook
    const tx = 400;
    shade(g, tx, 730, 120, 16, 0.7, '#020a14');
    for (const s of [-80, 70]) rect(g, tx + s, 640, 16, 90, '#1e3e4e');
    poly(g, [[tx - 110, 640], [tx - 80, 606], [tx + 100, 606], [tx + 116, 640]], '#4a8090'); rect(g, tx - 110, 640, 226, 16, '#24485a');
    poly(g, [[tx - 84, 634], [tx - 64, 610], [tx + 10, 610], [tx, 634]], '#c8d8b0');
    line(g, [[tx - 60, 626], [tx - 40, 616], [tx - 20, 626]], '#c05a5a', 2);
    // the log
    poly(g, [[tx + 6, 632], [tx + 14, 600], [tx + 52, 606], [tx + 92, 600], [tx + 100, 632], [tx + 52, 638]], '#7a2a4a');
    poly(g, [[tx + 12, 628], [tx + 18, 603], [tx + 52, 610], [tx + 52, 633]], '#f0f4d8'); poly(g, [[tx + 52, 633], [tx + 52, 610], [tx + 88, 603], [tx + 94, 628]], '#d8e4c0');
    for (let i = 0; i < 5; i++) { line(g, [[tx + 22, 610 + i * 4], [tx + 46, 614 + i * 4]], '#6a7a7a', 1); line(g, [[tx + 58, 614 + i * 4], [tx + 84, 610 + i * 4]], '#6a7a7a', 1); }
    // candle
    rect(g, tx - 96, 590, 10, 30, '#d8f0e0');

    // biscuit barrel
    A.barrel(g, 700, 730, 1.0, '#4a7a80', '#16303e');
    g.save(); g.translate(700, 668); rect(g, -38, -14, 76, 28, '#d8d0a8'); A.text(g, 'GRUB', 0, 2, 20, '#3a2a2a'); g.restore();

    // pedestal for the idol beside Gloam
    const px = 1370;
    shade(g, px, 760, 80, 14, 0.7, '#020a14');
    poly(g, [[px - 50, 760], [px - 34, 730], [px - 26, 640], [px + 26, 640], [px + 34, 730], [px + 50, 760]], lin(g, px - 50, 0, px + 50, 0, ['#6ac8b0', '#2a5a68', '#10283a']));
    rect(g, px - 46, 626, 92, 18, '#8ae0c0'); ell(g, px, 626, 46, 9, '#b8ffe0');
    A.vignette(g, 0.65, '#020810');
    A.grain(g, W, H, 0.12);
  },
  back(g, t, has) {
    shimmer(g, t, 300, 560, 545, 575, '#c0ffe8', 14, 3, 420);
    fogBank(g, t, 540, { a: 0.4, h: 70, x0: -200, x1: 1200 });
    // ghost-lights in hanging cages
    A.rope(g, 120, 250, 780, 330, 60, '#3a6a78', 3); A.rope(g, 830, 330, 1200, 300, 30, '#3a6a78', 3);
    for (const [x, y, k, top] of [[300, 420, 0, 318], [960, 420, 2, 343], [700, 440, 4, 345]]) {
      const sw = Math.sin(t * 1.2 + k) * 6;
      line(g, [[x, top], [x + sw, y - 30]], 'rgba(140,220,200,0.5)', 2);
      lamp(g, x + sw, y, 110, '#50ffb0', 0.5 * flicker(t, k));
      A.lantern(g, x + sw, y, 1, '#60ffa0');
    }
    lamp(g, 309, 584, 60, '#60ffb0', 0.6 * flicker(t, 7)); ell(g, 309, 582, 4, 8, '#c0ffe0');
    if (!has('biscuit')) { icon(g, 'biscuit', 690, 606, 44, 0.3); icon(g, 'biscuit', 716, 610, 38, -0.4); }
    // sea chest
    const cx = 900, cy = 742, open = has('chest');
    shade(g, cx, cy, 100, 16, 0.7, '#020a14');
    if (open) {
      poly(g, [[cx - 70, cy - 70], [cx - 60, cy - 140], [cx + 60, cy - 140], [cx + 70, cy - 70]], '#5a2a3a'); g.strokeStyle = '#c8a050'; g.lineWidth = 5; g.stroke();
      // a heap of spare beards
      for (let i = 0; i < 5; i++) { const bx = cx - 48 + i * 24; blob(g, [[bx - 18, cy - 70], [bx, cy - 96 - (i % 2) * 10], [bx + 18, cy - 70], [bx + 6, cy - 56], [bx, cy - 40], [bx - 8, cy - 58]], i % 2 ? '#f4f4ff' : '#c8d0e0'); }
    }
    rect(g, cx - 72, cy - 70, 144, 70, lin(g, 0, cy - 70, 0, cy, ['#8a4a4a', '#4a2230']));
    if (!open) { g.beginPath(); g.moveTo(cx - 72, cy - 70); g.quadraticCurveTo(cx, cy - 130, cx + 72, cy - 70); g.closePath(); g.fillStyle = lin(g, 0, cy - 100, 0, cy - 70, ['#b06a5a', '#6a3040']); g.fill(); }
    for (const s of [-50, 0, 50]) rect(g, cx + s - 6, cy - 70, 12, 70, '#d8b060');
    rect(g, cx - 72, cy - 74, 144, 8, '#d8b060');
    rect(g, cx - 13, cy - 66, 26, 28, '#f0d070'); ell(g, cx, cy - 54, 5, 5, '#2a1a20');
    if (!open) {
      lamp(g, cx, cy - 60, 130, '#60e8ff', 0.4 + Math.sin(t * 2.4) * 0.1);
      g.beginPath(); g.moveTo(cx - 76, cy); g.lineTo(cx - 76, cy - 70); g.quadraticCurveTo(cx, cy - 136, cx + 76, cy - 70); g.lineTo(cx + 76, cy); g.closePath(); g.fillStyle = lin(g, cx - 70, cy - 110, cx + 70, cy, ['rgba(220,255,255,0.6)', 'rgba(120,220,255,0.25)', 'rgba(200,250,255,0.5)']); g.fill(); g.strokeStyle = 'rgba(230,255,255,0.8)'; g.lineWidth = 3; g.stroke();
      for (let i = 0; i < 9; i++) poly(g, [[cx - 72 + i * 17, cy - 70], [cx - 64 + i * 17, cy - 44 - (i % 3) * 8 + 10], [cx - 56 + i * 17, cy - 70]], 'rgba(230,255,255,0.9)');
      const u = (t % 2.5) / 0.6; if (u < 1) star(g, cx - 40 + u * 60, cy - 90, 14 * Math.sin(u * Math.PI), '#fff');
    }
    // idol on its pedestal
    const px = 1370;
    if (has('boarded') && !has('reclaimed')) {
      if (has('beaten')) icon(g, 'idol', px - 90, 742, 70, 1.2);
      else {
        icon(g, 'idol', px, 580 - Math.sin(t * 2) * 5, 84);
        g.strokeStyle = 'rgba(120,255,200,0.75)'; g.lineWidth = 4;
        for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(px + i * 24, 626); g.quadraticCurveTo(px + i * 34, 540, px, 510); g.stroke(); }
        lamp(g, px, 570, 90, '#50ffb0', 0.35);
      }
    }
  },
  front(g, t) {
    fogBank(g, t, 860, { a: 0.22, h: 90, speed: 18, seed: 21 });
    motes(g, t, 22, [0, 300, 1600, 560], '#60ffc0', { size: 10, rise: 22, drift: 30, seed: 5 });
  },
};
