// Five television studios. Painted in a 1600x900 frame with overscan, the
// floor line at y = 640. Static paint is cached; small motions draw live.
import { INK, CREAM, TAU, rr, circ, ell, poly, fs, line, star, text, glow, vgrad, mix, rnd, canvas, DISPLAY, heart } from './paint.js';

export const FLOOR = 660;
const X0 = -700, X1 = 2300, Y0 = -900, Y1 = 1700;

export const SETS = [
  { name: 'sunny', wall: '#ffcf8a', deep: '#7a2e3a', desk: '#e8505b', deskTop: '#fff1d6', accent: '#ff7a45', crowd: '#5a1f3c', ui: '#3a1838' },
  { name: 'study', wall: '#1f4a48', deep: '#0e2226', desk: '#7a4a2c', deskTop: '#c98d55', accent: '#ffcf5a', crowd: '#0a171b', ui: '#10262a' },
  { name: 'audit', wall: '#8fa6c4', deep: '#2a3550', desk: '#4a5d80', deskTop: '#d5deea', accent: '#ffcc1a', crowd: '#1c2338', ui: '#1c2438' },
  { name: 'pod', wall: '#2a1450', deep: '#12082a', desk: '#231a3d', deskTop: '#ff3df0', accent: '#2de2e6', crowd: '#0c0520', ui: '#170b30' },
  { name: 'gala', wall: '#141a4a', deep: '#070a24', desk: '#232a6e', deskTop: '#f5c542', accent: '#f5c542', crowd: '#05061a', ui: '#0d1033' },
];

function fillAll(c, style, y0 = Y0, y1 = Y1) { c.fillStyle = style; c.fillRect(X0, y0, X1 - X0, y1 - y0); }
function dots(c, x, y, w, h, gap, r, col) {
  c.fillStyle = col; c.beginPath();
  for (let j = 0, yy = y; yy < y + h; yy += gap, j++) for (let xx = x + (j % 2) * gap / 2; xx < x + w; xx += gap) { c.moveTo(xx + r, yy); c.arc(xx, yy, r, 0, TAU); }
  c.fill();
}
function floor(c, a, b, lineCol) {
  fillAll(c, vgrad(c, FLOOR - 60, FLOOR + 300, a, b), FLOOR - 60);
  c.strokeStyle = lineCol; c.lineWidth = 3; c.beginPath();
  for (let i = -24; i <= 24; i++) { c.moveTo(800 + i * 70, FLOOR - 60); c.lineTo(800 + i * 260, FLOOR + 700); }
  c.stroke();
  c.fillStyle = 'rgba(0,0,0,.25)'; c.fillRect(X0, FLOOR - 60, X1 - X0, 14);
}
function curtain(c, x, w, col, dark, flip) {
  c.save(); c.translate(x, 0); if (flip) c.scale(-1, 1);
  c.beginPath(); c.moveTo(-900, Y0); c.lineTo(w, Y0); c.lineTo(w, 80); c.quadraticCurveTo(w * 0.9, 380, w * 0.45, 470); c.quadraticCurveTo(w * 0.7, 600, w * 0.8, FLOOR + 40); c.lineTo(-900, FLOOR + 40); c.closePath();
  fs(c, col, 6);
  c.save(); c.clip();
  for (let i = -12; i < 8; i++) { const xx = i * w / 6; c.beginPath(); c.moveTo(xx, Y0); c.lineTo(xx, 100); c.quadraticCurveTo(xx, 380, xx * 0.5, 470); c.quadraticCurveTo(xx * 0.6, 600, xx * 0.8, FLOOR + 40); c.lineWidth = w / 14; c.strokeStyle = dark; c.stroke(); }
  c.restore();
  rr(c, w * 0.45 - 70, 455, 90, 30, 12); fs(c, '#f5c542', 5);
  c.restore();
}
function plant(c, x, y, s, pot = '#e07a4a', leaf = '#3fae6a') {
  c.save(); c.translate(x, y); c.scale(s, s);
  for (let i = 0; i < 7; i++) {
    const a = -Math.PI / 2 + (i - 3) * 0.42, L = 120 + rnd(i + x) * 70;
    c.save(); c.translate(0, -70); c.rotate(a);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(L * 0.5, -46, L, 0); c.quadraticCurveTo(L * 0.5, 46, 0, 0); fs(c, i % 2 ? leaf : mix(leaf, '#0b3d2e', 0.3), 5);
    line(c, [8, 0, L - 16, 0], 3, 'rgba(255,255,255,.3)'); c.restore();
  }
  poly(c, [-52, -80, 52, -80, 38, 0, -38, 0]); fs(c, pot, 6);
  rr(c, -60, -96, 120, 28, 8); fs(c, mix(pot, '#ffffff', 0.15), 6);
  c.restore();
}
function skyline(c, x, y, w, h, col, lit, seed) {
  let xx = x, i = 0;
  while (xx < x + w) {
    const bw = 40 + rnd(seed + i) * 60, bh = h * (0.3 + rnd(seed + i * 3.1) * 0.7);
    c.fillStyle = col; c.fillRect(xx, y - bh, bw - 4, bh + 2);
    if (lit) { c.fillStyle = lit; for (let wy = y - bh + 10; wy < y - 8; wy += 18) for (let wx = xx + 8; wx < xx + bw - 14; wx += 14) if (rnd(wx * 7 + wy) > 0.55) c.fillRect(wx, wy, 7, 9); }
    xx += bw; i++;
  }
}

const PAINT = {
  sunny(c) {
    fillAll(c, vgrad(c, -200, FLOOR, '#ff9e7a', '#ffd59a'));
    // sunburst wallpaper
    c.save(); c.translate(800, 560); c.fillStyle = 'rgba(255,255,255,.16)';
    for (let i = 0; i < 28; i++) { c.rotate(TAU / 28); poly(c, [0, 0, 2600, -140, 2600, 140]); c.fill(); }
    c.restore();
    // big arched window
    const win = () => { c.beginPath(); c.moveTo(330, 520); c.lineTo(330, 250); c.bezierCurveTo(330, -20, 1270, -20, 1270, 250); c.lineTo(1270, 520); c.closePath(); };
    c.save(); win(); fs(c, null, 44, INK); fs(c, null, 32, '#fff6e3'); c.clip();
    c.fillStyle = vgrad(c, 40, 520, '#4fb8f0', '#a8e4ff', '#ffe9c4'); c.fillRect(330, 0, 940, 520);
    glow(c, 1040, 330, 260, '#fff6b0', 0.9); circ(c, 1040, 330, 80); c.fillStyle = '#fff3a6'; c.fill();
    skyline(c, 320, 520, 960, 230, '#9cc3e8', null, 3);
    skyline(c, 300, 520, 980, 150, '#6f97cf', 'rgba(255,240,180,.8)', 11);
    for (const x of [565, 800, 1035]) line(c, [x, 0, x, 520], 12, '#fff6e3');
    line(c, [330, 300, 1270, 300], 12, '#fff6e3');
    c.restore();
    // side panels
    for (const s of [0, 1]) {
      const x = s ? 1340 : 60;
      rr(c, x, 120, 200, 400, 100); fs(c, '#ff7a6a', 6);
      rr(c, x + 26, 146, 148, 348, 74); fs(c, '#ffb36b', 5);
      for (let i = 0; i < 5; i++) { circ(c, x + 100, 200 + i * 60, 14); fs(c, '#fff6e3', 4); }
    }
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const x = s < 0 ? -180 - i * 240 : 1580 + i * 240; rr(c, x, 120, 200, 400, 100); fs(c, i % 2 ? '#ff7a6a' : '#4fc7c0', 6); }
    c.fillStyle = '#e8607a'; c.fillRect(X0, 540, X1 - X0, 60); line(c, [X0, 540, X1, 540], 6);
    dots(c, X0, 556, X1 - X0, 40, 22, 4, 'rgba(255,255,255,.3)');
    floor(c, '#c9607a', '#6e2448', 'rgba(255,220,200,.12)');
    ell(c, 800, FLOOR + 70, 620, 90); fs(c, '#ffcf5a', 6); ell(c, 800, FLOOR + 70, 540, 70); fs(c, '#ff9e5a', 0);
    ell(c, 800, FLOOR + 70, 560, 76); c.setLineDash([18, 16]); fs(c, null, 5, '#fff1d6'); c.setLineDash([]);
    plant(c, 250, FLOOR + 10, 1.25); plant(c, 1400, FLOOR + 10, 1.4, '#4fb0c0', '#58b85a');
  },
  study(c) {
    fillAll(c, vgrad(c, -200, FLOOR, '#12302f', '#24564f'));
    for (let x = X0; x < X1; x += 80) { c.fillStyle = 'rgba(255,255,255,.025)'; c.fillRect(x, Y0, 40, FLOOR - Y0); }
    // shelves
    const shelf = (x, w, seed) => {
      rr(c, x, -300, w, 900, 6); fs(c, '#4a2c1e', 6);
      for (let r = 0; r < 7; r++) {
        const y = -260 + r * 122;
        c.fillStyle = '#1c1210'; c.fillRect(x + 16, y, w - 32, 104);
        let bx = x + 20, i = 0;
        while (bx < x + w - 50) {
          const q = rnd(seed + r * 31 + i), bw = 14 + q * 18, bh = 62 + rnd(seed + i * 7 + r) * 36;
          const col = ['#a8433a', '#c98d3a', '#3f7f8f', '#6a8f4a', '#7a4a8a', '#b8a888', '#8a3a5a'][Math.floor(rnd(i + r * 13 + seed) * 7)];
          if (q > 0.93) { bx += 30; i++; continue; }
          c.fillStyle = mix(col, '#1c1210', 0.35); c.fillRect(bx, y + 104 - bh, bw - 2, bh);
          c.fillStyle = 'rgba(255,220,150,.35)'; c.fillRect(bx + 2, y + 104 - bh + 10, bw - 6, 4); c.fillRect(bx + 2, y + 90, bw - 6, 3);
          bx += bw; i++;
        }
        c.fillStyle = '#6a4029'; c.fillRect(x + 8, y + 104, w - 16, 14);
      }
    };
    shelf(-700, 420, 1); shelf(-270, 560, 5); shelf(1310, 560, 9); shelf(1880, 420, 13);
    // moonlit window
    const win = () => { c.beginPath(); c.moveTo(560, 470); c.lineTo(560, 200); c.arc(800, 200, 240, Math.PI, 0); c.lineTo(1040, 470); c.closePath(); };
    c.save(); c.translate(800, 250); c.scale(1.15, 1); c.translate(-800, -210);
    win(); fs(c, null, 40, INK); fs(c, null, 28, '#6a4029'); c.clip();
    c.fillStyle = vgrad(c, -40, 470, '#0b1030', '#27306a', '#5a4a8a'); c.fillRect(540, -60, 520, 540);
    for (let i = 0; i < 70; i++) { c.fillStyle = `rgba(255,255,255,${0.3 + rnd(i) * 0.7})`; circ(c, 560 + rnd(i * 3) * 480, -40 + rnd(i * 5) * 380, 1 + rnd(i * 9) * 2); c.fill(); }
    glow(c, 900, 110, 160, '#cfd8ff', 0.5); circ(c, 900, 110, 52); c.fillStyle = '#fff6d8'; c.fill(); circ(c, 922, 96, 46); c.fillStyle = '#161c48'; c.fill();
    skyline(c, 540, 470, 520, 170, '#141634', 'rgba(255,210,120,.7)', 21);
    c.restore();
    c.save(); c.translate(800, 250); c.scale(1.15, 1); c.translate(-800, -210);
    line(c, [800, -40, 800, 470], 12, '#6a4029'); line(c, [560, 200, 1040, 200], 12, '#6a4029'); line(c, [560, 340, 1040, 340], 10, '#6a4029');
    c.restore();
    curtain(c, 400, 190, '#7a2238', 'rgba(40,0,20,.35)'); curtain(c, 1200, 190, '#7a2238', 'rgba(40,0,20,.35)', true);
    c.fillStyle = '#3a2218'; c.fillRect(X0, 560, X1 - X0, 44); line(c, [X0, 560, X1, 560], 6);
    floor(c, '#5a3424', '#24120e', 'rgba(0,0,0,.25)');
    ell(c, 800, FLOOR + 70, 600, 86); fs(c, '#7a2238', 6); ell(c, 800, FLOOR + 70, 520, 66); fs(c, null, 6, '#d9a54a'); ell(c, 800, FLOOR + 70, 470, 54); fs(c, '#8f2c44', 0);
    // globe
    c.save(); c.translate(1400, FLOOR + 10);
    line(c, [0, 0, 0, -90], 12); line(c, [-40, 0, 40, 0], 12);
    circ(c, 0, -160, 66); fs(c, '#3f8fa0', 6);
    c.fillStyle = '#c9b46a'; ell(c, -20, -180, 26, 18, 0.5); c.fill(); ell(c, 22, -135, 18, 26, 0.2); c.fill();
    c.beginPath(); c.arc(0, -160, 80, -1.2, 1.9); fs(c, null, 7, '#d9a54a'); c.restore();
    // stacked books
    for (let i = 0; i < 6; i++) { rr(c, 150 + (i % 2) * 10, FLOOR - 20 - i * 30, 130 - i * 6, 30, 5); fs(c, ['#a8433a', '#3f7f8f', '#c98d3a'][i % 3], 5); }
  },
  audit(c) {
    fillAll(c, vgrad(c, -200, FLOOR, '#5d7196', '#a9bbd2'));
    for (let x = X0; x < X1; x += 200) { c.fillStyle = 'rgba(255,255,255,.08)'; c.fillRect(x + 8, Y0, 184, FLOOR - Y0); c.fillStyle = 'rgba(20,30,60,.18)'; c.fillRect(x, Y0, 6, FLOOR - Y0); }
    // hazard band
    const band = (y, h) => { c.save(); c.beginPath(); c.rect(X0, y, X1 - X0, h); c.clip(); c.fillStyle = '#ffcc1a'; c.fillRect(X0, y, X1 - X0, h); c.fillStyle = '#2a2f40'; for (let x = X0; x < X1; x += 70) { poly(c, [x, y + h, x + 35, y + h, x + 35 + h, y, x + h, y]); c.fill(); } c.restore(); line(c, [X0, y, X1, y], 5); line(c, [X0, y + h, X1, y + h], 5); };
    band(520, 44);
    // seal
    circ(c, 800, 270, 210); fs(c, '#3d4f75', 8); circ(c, 800, 270, 180); fs(c, '#c9d5e6', 6); circ(c, 800, 270, 150); fs(c, null, 4, '#3d4f75');
    c.save(); c.translate(800, 270);
    for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); star(c, 0, -165, 9); c.fillStyle = '#3d4f75'; c.fill(); }
    c.beginPath(); c.moveTo(0, -110); c.lineTo(90, -76); c.quadraticCurveTo(90, 60, 0, 116); c.quadraticCurveTo(-90, 60, -90, -76); c.closePath(); fs(c, '#4a6fa5', 6);
    line(c, [-40, 0, -10, 34, 46, -36], 22, '#e9f0fa'); c.restore();
    // filing cabinets and monitors
    for (const s of [-1, 1]) {
      for (let i = 0; i < 4; i++) {
        const x = 800 + s * (420 + i * 150) - 65;
        if (i === 0) {
          rr(c, x - 50, 130, 230, 160, 12); fs(c, '#2a3550', 6); rr(c, x - 36, 144, 202, 132, 6); fs(c, '#16324a', 0);
          c.fillStyle = '#5fe0a0'; for (let j = 0; j < 6; j++) c.fillRect(x - 22, 160 + j * 18, 40 + rnd(j + s * 9) * 130, 8);
          continue;
        }
        rr(c, x, 250, 130, 350, 8); fs(c, '#7d8fab', 6);
        for (let j = 0; j < 4; j++) { rr(c, x + 12, 264 + j * 84, 106, 72, 5); fs(c, '#93a5c0', 4); rr(c, x + 45, 290 + j * 84, 40, 12, 4); fs(c, '#3d4f75', 3); rr(c, x + 48, 272 + j * 84, 34, 12, 2); c.fillStyle = '#fff'; c.fill(); }
      }
    }
    floor(c, '#56627e', '#262d42', 'rgba(255,255,255,.08)');
    c.fillStyle = 'rgba(255,204,26,.5)'; c.fillRect(X0, FLOOR + 10, X1 - X0, 10);
    // guard rail
    for (const s of [-1, 1]) {
      const x = s < 0 ? 40 : 1240;
      for (let i = 0; i < 4; i++) { rr(c, x + i * 100, 470, 18, 170, 4); fs(c, '#d5deea', 5); }
      rr(c, x - 20, 480, 360, 40, 10); fs(c, '#ffcc1a', 6);
      c.save(); rr(c, x - 20, 480, 360, 40, 10); c.clip(); c.fillStyle = INK; for (let i = 0; i < 12; i++) { poly(c, [x - 40 + i * 50, 520, x - 15 + i * 50, 520, x + 15 + i * 50, 480, x - 10 + i * 50, 480]); c.fill(); } c.restore();
    }
    // cone
    for (const x of [420, 1190]) { poly(c, [x - 34, FLOOR + 30, x - 8, FLOOR - 70, x + 8, FLOOR - 70, x + 34, FLOOR + 30]); fs(c, '#ff7a1e', 5); poly(c, [x - 22, FLOOR - 14, x - 16, FLOOR - 38, x + 16, FLOOR - 38, x + 22, FLOOR - 14]); c.fillStyle = '#fff'; c.fill(); rr(c, x - 46, FLOOR + 24, 92, 16, 5); fs(c, '#ff7a1e', 5); }
  },
  pod(c) {
    fillAll(c, vgrad(c, -200, FLOOR, '#140a2e', '#3a1666'));
    // acoustic foam
    for (let x = X0; x < X1; x += 90) for (let y = -400; y < 600; y += 90) {
      const odd = ((x - X0) / 90 + (y + 400) / 90) % 2;
      c.fillStyle = odd ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.18)'; c.fillRect(x + 4, y + 4, 82, 82);
      c.fillStyle = 'rgba(0,0,0,.2)';
      for (let i = 0; i < 4; i++) odd ? c.fillRect(x + 10 + i * 20, y + 8, 8, 74) : c.fillRect(x + 8, y + 10 + i * 20, 74, 8);
    }
    glow(c, 300, 300, 520, '#ff3df0', 0.35); glow(c, 1300, 260, 520, '#2de2e6', 0.3); glow(c, 800, 500, 500, '#7b3cff', 0.5);
    // neon frames
    const neon = (fn, col) => { c.save(); c.shadowColor = col; c.shadowBlur = 30; fn(); fs(c, null, 10, col); c.shadowBlur = 0; fn(); fs(c, null, 4, '#fff'); c.restore(); };
    neon(() => rr(c, 470, 70, 660, 400, 40), '#ff3df0');
    neon(() => { poly(c, [150, 420, 250, 250, 350, 420]); }, '#2de2e6');
    neon(() => circ(c, 1340, 320, 95), '#ffe14d');
    neon(() => poly(c, [1250, 130, 1290, 90, 1330, 130, 1370, 90, 1410, 130], false), '#7dff6a');
    neon(() => star(c, 250, 150, 50), '#ff3df0');
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) neon(() => rr(c, 800 + s * (900 + i * 160) - 20, 60, 40, 440, 20), i % 2 ? '#2de2e6' : '#ff3df0');
    // shelves with tat
    for (const [x, y] of [[120, 500], [1220, 480]]) { rr(c, x, y, 260, 16, 4); fs(c, '#4a3480', 5); }
    rr(c, 150, 440, 50, 60, 10); fs(c, '#ff8a3d', 5); circ(c, 260, 470, 30); fs(c, '#7dff6a', 5); rr(c, 320, 420, 30, 80, 6); fs(c, '#2de2e6', 5);
    poly(c, [1260, 480, 1290, 400, 1320, 480]); fs(c, '#ffe14d', 5); rr(c, 1360, 430, 80, 50, 8); fs(c, '#ff3df0', 5);
    floor(c, '#2a1450', '#0c0520', 'rgba(45,226,230,.22)');
    c.save(); c.shadowColor = '#2de2e6'; c.shadowBlur = 24; line(c, [X0, FLOOR - 60, X1, FLOOR - 60], 6, '#2de2e6'); c.restore();
    // ring light
    for (const x of [420, 1180]) {
      line(c, [x, FLOOR + 20, x, 380], 9, '#0c0520'); line(c, [x, FLOOR - 20, x - 50, FLOOR + 30], 8, '#0c0520'); line(c, [x, FLOOR - 20, x + 50, FLOOR + 30], 8, '#0c0520');
    }
  },
  gala(c) {
    fillAll(c, vgrad(c, -300, FLOOR, '#05061a', '#1a1f5e', '#3a2a7e'));
    for (let i = 0; i < 420; i++) { const x = X0 + rnd(i) * (X1 - X0), y = -700 + rnd(i + 999) * 1300; c.fillStyle = `rgba(255,255,255,${0.2 + rnd(i + 5) * 0.8})`; circ(c, x, y, 0.8 + rnd(i + 77) * 2.2); c.fill(); }
    glow(c, 400, 200, 500, '#6a3cff', 0.35); glow(c, 1250, 150, 460, '#ff4d8d', 0.22);
    // a red planet, played straight as scenery
    c.save(); circ(c, 1330, 190, 120); c.clip();
    const g = c.createRadialGradient(1290, 150, 10, 1330, 190, 130); g.addColorStop(0, '#ffb27a'); g.addColorStop(0.6, '#d9583a'); g.addColorStop(1, '#6a1f2e');
    c.fillStyle = g; c.fillRect(1200, 60, 260, 260);
    c.fillStyle = 'rgba(120,30,30,.35)'; for (let i = 0; i < 7; i++) { ell(c, 1250 + rnd(i) * 160, 120 + rnd(i + 20) * 150, 14 + rnd(i + 4) * 26, 8 + rnd(i) * 10); c.fill(); }
    c.restore(); circ(c, 1330, 190, 120); fs(c, null, 5, 'rgba(255,180,140,.5)');
    // giant halo structure
    for (let i = 0; i < 4; i++) { c.beginPath(); c.arc(800, 600, 330 + i * 70, Math.PI, 0); fs(c, null, 16 - i * 3, i % 2 ? 'rgba(120,140,255,.35)' : 'rgba(245,197,66,.55)'); }
    // pillars of servers
    for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
      const x = 800 + s * (560 + i * 130) - 50, h = 380 + ((i * 97) % 3) * 90 + i * 20;
      rr(c, x, FLOOR - 60 - h, 100, h, 8); fs(c, '#161a44', 5, '#3a44a0');
      for (let y = FLOOR - 40 - h; y < FLOOR - 80; y += 26) { c.fillStyle = '#232a66'; c.fillRect(x + 10, y, 80, 16); c.fillStyle = rnd(x + y) > 0.5 ? '#5ff7ff' : '#f5c542'; c.fillRect(x + 16, y + 5, 8, 6); c.fillRect(x + 30, y + 5, 8 * rnd(y + x * 3) * 5, 6); }
    }
    floor(c, '#2a2f7a', '#070a24', 'rgba(245,197,66,.16)');
    line(c, [X0, FLOOR - 60, X1, FLOOR - 60], 6, '#f5c542');
    ell(c, 800, FLOOR + 80, 640, 100); fs(c, '#1b1f5c', 6, '#f5c542');
    ell(c, 800, FLOOR + 70, 560, 80); fs(c, '#2f3a8f', 5, '#f5c542');
    ell(c, 800, FLOOR + 70, 470, 60); fs(c, null, 3, 'rgba(255,255,255,.3)');
  },
};

// Live details on top of the cached paint.
export function animateSet(c, i, t, energy = 0) {
  const S = SETS[i];
  switch (S.name) {
    case 'sunny':
      c.save(); c.beginPath(); c.moveTo(345, 290); c.lineTo(345, 250); c.bezierCurveTo(345, 0, 1255, 0, 1255, 250); c.lineTo(1255, 290); c.closePath(); c.clip();
      for (let k = 0; k < 4; k++) { const x = 300 + ((t * (10 + k * 4) + k * 290) % 1150), y = 150 + (k % 2) * 70 + k * 8; c.fillStyle = 'rgba(255,255,255,.9)'; c.beginPath(); for (const [a, b, r] of [[0, 0, 26], [30, -12, 32], [64, 0, 24], [30, 8, 26]]) { c.moveTo(x + a + r, y + b); c.arc(x + a, y + b, r, 0, TAU); } c.fill(); }
      for (const x of [565, 800, 1035]) line(c, [x, 0, x, 300], 12, '#fff6e3');
      c.restore();
      for (let k = 0; k < 5; k++) for (const x of [160, 1440]) { const on = (Math.floor(t * 4) + k) % 5 === 0; if (on) glow(c, x, 200 + k * 60, 40, '#ffffff', 0.9); }
      break;
    case 'study':
      // drifting dust in the lamp light
      for (let k = 0; k < 18; k++) { const x = 300 + ((rnd(k) * 1000 + t * 8 * (0.5 + rnd(k + 3))) % 1000), y = 100 + ((rnd(k + 9) * 500 + Math.sin(t * 0.5 + k) * 30)); c.fillStyle = 'rgba(255,230,170,.35)'; circ(c, x, y, 2 + rnd(k) * 2); c.fill(); }
      glow(c, 800, 300, 420, '#ffcf7a', 0.10 + Math.sin(t * 1.3) * 0.02);
      break;
    case 'audit':
      for (const x of [560, 1040]) {
        rr(c, x - 30, 40, 60, 20, 4); fs(c, '#3d4f75', 5);
        c.beginPath(); c.arc(x, 40, 24, Math.PI, 0); c.closePath(); fs(c, Math.sin(t * 6) > 0 ? '#ff4d4d' : '#a82a3a', 5);
        if (Math.sin(t * 6 + x) > 0.3) glow(c, x, 28, 90, '#ff4d4d', 0.5);
      }
      break;
    case 'pod':
      for (const x of [420, 1180]) { glow(c, x, 330, 150, '#ffffff', 0.22); circ(c, x, 330, 62); fs(c, null, 24, INK); fs(c, null, 14, '#fff8ff'); }
      for (let k = 0; k < 7; k++) { // floating reactions
        const ph = (t * 0.25 + k / 7) % 1, x = (k % 2 ? 1500 : 100) + Math.sin(ph * 9 + k) * 30 + (rnd(k) - 0.5) * 120, y = 600 - ph * 560;
        c.globalAlpha = Math.sin(ph * Math.PI) * 0.8;
        if (k % 3) { heart(c, x, y, 16); c.fillStyle = k % 2 ? '#ff3df0' : '#ff5c8a'; c.fill(); } else { star(c, x, y, 16); c.fillStyle = '#ffe14d'; c.fill(); }
      }
      c.globalAlpha = 1;
      // equaliser
      for (let k = 0; k < 24; k++) { const h = 20 + (Math.sin(t * 7 + k * 0.9) * 0.5 + 0.5) * (50 + energy * 90) * (0.4 + rnd(k)); c.fillStyle = k % 2 ? 'rgba(45,226,230,.5)' : 'rgba(255,61,240,.5)'; c.fillRect(512 + k * 24.5, 450 - h, 16, h); }
      break;
    case 'gala':
      for (let k = 0; k < 14; k++) { const a = Math.sin(t * 2 + k * 1.7); if (a > 0.6) { star(c, rnd(k + 40) * 1600, rnd(k + 80) * 420, 9 * a, 4, 0.25); c.fillStyle = '#fff'; c.fill(); } }
      c.save(); c.globalCompositeOperation = 'lighter';
      for (let k = 0; k < 4; k++) {
        const x = k < 2 ? 150 + k * 250 : 1200 + (k - 2) * 250, a = Math.sin(t * 0.7 + k * 2) * 0.35 + (k < 2 ? 0.25 : -0.25);
        c.save(); c.translate(x, FLOOR); c.rotate(a);
        const g = c.createLinearGradient(0, 0, 0, -900); g.addColorStop(0, k % 2 ? 'rgba(120,160,255,.35)' : 'rgba(255,210,110,.32)'); g.addColorStop(1, 'rgba(0,0,0,0)');
        c.fillStyle = g; poly(c, [-14, 0, 14, 0, 130, -900, -130, -900]); c.fill(); c.restore();
      }
      c.restore();
      for (let k = 0; k < 16; k++) { const a = Math.PI + (k + 0.5) / 16 * Math.PI, on = (k + Math.floor(t * 8)) % 4 === 0; circ(c, 800 + Math.cos(a) * 330, 600 + Math.sin(a) * 330, on ? 9 : 6); c.fillStyle = on ? '#fff6c0' : '#c99a2a'; c.fill(); }
      break;
  }
}

// Cached backdrop covering a w x h pixel area. `view` maps frame -> pixels.
const cache = new Map();
export function backdrop(i, w, h, sc, ox, oy) {
  const key = `${i}|${w}|${h}|${sc.toFixed(4)}|${Math.round(ox)}|${Math.round(oy)}`;
  let cv = cache.get(key);
  if (cv) return cv;
  if (cache.size > 3) cache.delete(cache.keys().next().value);
  cv = canvas(w, h);
  const c = cv.getContext('2d');
  c.fillStyle = SETS[i].deep; c.fillRect(0, 0, w, h);
  c.setTransform(sc, 0, 0, sc, ox, oy);
  PAINT[SETS[i].name](c);
  // soften the very top and edges so the cast stands out
  c.setTransform(1, 0, 0, 1, 0, 0);
  const g = c.createRadialGradient(w / 2, h * 0.5, Math.min(w, h) * 0.35, w / 2, h * 0.5, Math.max(w, h) * 0.75);
  g.addColorStop(0, 'rgba(10,5,25,0)'); g.addColorStop(1, 'rgba(10,5,25,.5)');
  c.fillStyle = g; c.fillRect(0, 0, w, h);
  cache.set(key, cv);
  return cv;
}

// The interviewer's desk, origin at top centre.
export function drawDesk(c, i, x, y, w, s, label) {
  const S = SETS[i];
  c.save(); c.translate(x, y); c.scale(s, s);
  const hw = w / 2;
  c.beginPath(); c.moveTo(-hw, 0); c.lineTo(hw, 0); c.lineTo(hw - 18, 400); c.lineTo(-hw + 18, 400); c.closePath(); fs(c, S.desk, 6);
  c.fillStyle = 'rgba(0,0,0,.18)'; c.fillRect(-hw + 8, 14, w - 16, 22);
  if (label) { rr(c, -hw + 70, 30, w - 140, 50, 12); fs(c, 'rgba(0,0,0,.25)', 4, 'rgba(255,255,255,.25)'); text(c, label, 0, 57, 28, { face: DISPLAY, fill: CREAM, max: w - 160, stroke: INK, lw: 6 }); }
  rr(c, -hw - 16, -16, w + 32, 32, 12); fs(c, S.deskTop, 6);
  line(c, [-hw, -6, hw, -6], 4, 'rgba(255,255,255,.5)');
  c.restore();
}
export function deskProps(c, i, x, y, s, t) {
  c.save(); c.translate(x, y); c.scale(s, s);
  // papers and a mug
  for (let k = 0; k < 3; k++) { rr(c, -40 + k * 3, -24 - k * 7, 84, 9, 2); fs(c, '#fffaf0', 3.5); }
  c.save(); c.translate(78, -16);
  c.beginPath(); c.arc(20, -24, 11, -1.4, 1.4); fs(c, null, 7);
  rr(c, -20, -46, 40, 46, 7); fs(c, SETS[i].accent, 5);
  for (let k = 0; k < 2; k++) { const p = (t * 0.8 + k * 0.5) % 1; c.globalAlpha = 1 - p; c.beginPath(); c.moveTo(-6 + k * 12, -54 - p * 20); c.quadraticCurveTo(4 + k * 12, -64 - p * 20, -6 + k * 12, -74 - p * 20); fs(c, null, 4, '#fff'); }
  c.restore(); c.restore();
}

// Studio audience silhouettes along the bottom edge.
export function crowd(c, w, y, s, t, hype, col) {
  c.fillStyle = col;
  const n = Math.ceil(w / (70 * s)) + 2;
  c.beginPath();
  for (let i = 0; i < n; i++) {
    const x = i * 70 * s + (rnd(i) - 0.5) * 20 * s, r = (20 + rnd(i + 7) * 7) * s;
    const jump = Math.max(0, Math.sin(t * (8 + rnd(i) * 5) + i * 1.3)) * hype * 22 * s;
    const yy = y + rnd(i + 3) * 16 * s - jump + Math.sin(t * 1.5 + i) * 1.5 * s;
    c.moveTo(x + r, yy); c.arc(x, yy, r, 0, TAU);
    c.moveTo(x + r * 1.9, yy + r * 2.6); c.ellipse(x, yy + r * 2.6, r * 1.9, r * 1.7, 0, Math.PI, 0); c.rect(x - r * 1.9, yy + r * 2.6 - 1, r * 3.8, 400);
    if (hype > 0.3 && rnd(i + 11) > 0.5) { c.rect(x - r * 1.7, yy - r * 1.2 - jump * 0.5, r * 0.55, r * 3); c.rect(x + r * 1.15, yy - r * 1.2 - jump * 0.5, r * 0.55, r * 3); }
  }
  c.fill();
}
