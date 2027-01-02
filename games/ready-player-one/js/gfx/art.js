// Painted surfaces: frescoes, oil paintings, posters, photographs and views through windows.

const TAU = Math.PI * 2;
const lin = (g, x0, y0, x1, y1, ...st) => { const gr = g.createLinearGradient(x0, y0, x1, y1); st.forEach((c, i) => gr.addColorStop(i / (st.length - 1), c)); return gr; };
const rad = (g, x, y, r, ...st) => { const gr = g.createRadialGradient(x, y, 0, x, y, r); st.forEach((c, i) => gr.addColorStop(i / (st.length - 1), c)); return gr; };
function poly(g, fill, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); } }
function oval(g, fill, x, y, rx, ry = rx, a = 0) { g.beginPath(); g.ellipse(x, y, Math.max(0.1, rx), Math.max(0.1, ry), a, 0, TAU); g.fillStyle = fill; g.fill(); }
function line(g, c, w, pts) { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.strokeStyle = c; g.lineWidth = w; g.lineCap = g.lineJoin = 'round'; g.stroke(); }
/** A closed curve through points. */
function blob(g, fill, pts) {
  const n = pts.length, mid = i => { const a = pts[i % n], b = pts[(i + 1) % n]; return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2]; };
  g.beginPath(); g.moveTo(...mid(0)); for (let i = 1; i <= n; i++) g.quadraticCurveTo(...pts[i % n], ...mid(i)); g.closePath(); if (fill) { g.fillStyle = fill; g.fill(); }
}
function glowAt(g, x, y, r, c) { g.fillStyle = rad(g, x, y, r, c, 'rgba(0,0,0,0)'); g.fillRect(x - r, y - r, r * 2, r * 2); }
function grain(g, W, H, R, n = 1500, a = 0.06) { for (let i = 0; i < n; i++) { g.fillStyle = R() < 0.5 ? `rgba(0,0,0,${a * R()})` : `rgba(255,255,255,${a * R()})`; g.fillRect(R() * W, R() * H, 1 + R() * 3, 1 + R() * 3); } }
function vignette(g, W, H, a = 0.6, c = '20,10,0') { const gr = g.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.25, W / 2, H / 2, Math.max(W, H) * 0.75); gr.addColorStop(0, `rgba(${c},0)`); gr.addColorStop(1, `rgba(${c},${a})`); g.fillStyle = gr; g.fillRect(0, 0, W, H); }
/** Loose brush dabs inside the current clip. */
function dabs(g, R, x, y, w, h, cols, n, len = 14, a = 0.25, ang = 0) {
  g.globalAlpha = a; g.lineCap = 'round';
  for (let i = 0; i < n; i++) { const px = x + R() * w, py = y + R() * h, t = ang + R.range(-0.4, 0.4), l = len * R.range(0.5, 1.3); g.strokeStyle = R.pick(cols); g.lineWidth = len * R.range(0.25, 0.5); g.beginPath(); g.moveTo(px, py); g.lineTo(px + Math.cos(t) * l, py + Math.sin(t) * l); g.stroke(); }
  g.globalAlpha = 1;
}
function frame(g, W, H, t = 26) {
  const bands = [[0, '#3a2a10'], [0.12, '#a07a2c'], [0.3, '#e0bc60'], [0.45, '#8a6420'], [0.65, '#c8a048'], [0.85, '#4a3410']];
  bands.forEach(([k, c], i) => { const o = k * t, w = ((bands[i + 1]?.[0] ?? 1) - k) * t + 0.5; g.strokeStyle = c; g.lineWidth = w; g.strokeRect(o + w / 2, o + w / 2, W - 2 * o - w, H - 2 * o - w); });
  g.fillStyle = 'rgba(60,40,10,.5)'; for (let x = t; x < W - t; x += 12) { g.fillRect(x, t * 0.5, 5, t * 0.12); g.fillRect(x, H - t * 0.62, 5, t * 0.12); } for (let y = t; y < H - t; y += 12) { g.fillRect(t * 0.5, y, t * 0.12, 5); g.fillRect(W - t * 0.62, y, t * 0.12, 5); }
  for (const [x, y] of [[t / 2, t / 2], [W - t / 2, t / 2], [t / 2, H - t / 2], [W - t / 2, H - t / 2]]) { oval(g, '#c8a048', x, y, t * 0.42); oval(g, '#6a4a18', x, y, t * 0.2); }
  g.strokeStyle = 'rgba(0,0,0,.45)'; g.lineWidth = 6; g.strokeRect(t + 3, t + 3, W - 2 * t - 6, H - 2 * t - 6);
}
function ridge(g, R, W, H, y, amp, fill, n = 8) {
  const pts = [[-20, H + 20], [-20, y]]; for (let i = 0; i <= n; i++) pts.push([i / n * W, y + R.range(-amp, amp)]); pts.push([W + 20, y], [W + 20, H + 20]); blob(g, fill, pts);
}
function clouds(g, R, W, y0, y1, c, n = 10) { for (let i = 0; i < n; i++) { const x = R() * W, y = R.range(y0, y1), r = R.range(30, 80); for (let k = 0; k < 6; k++) { g.save(); g.translate(x + R.range(-r, r), y + R.range(-r * 0.2, r * 0.2)); g.scale(1.8, 0.7); glowAt(g, 0, 0, r * 0.6, c); g.restore(); } } }
function tree(g, R, x, y, s, cols) {
  line(g, '#2a1c10', s * 0.08, [[x, y], [x + s * 0.03, y - s * 0.5], [x - s * 0.05, y - s * 0.8]]);
  for (let i = 0; i < 260; i++) { const a = R() * TAU, d = Math.sqrt(R()) * s * 0.4, px = x + Math.cos(a) * d, py = y - s * 0.85 + Math.sin(a) * d * 0.9; oval(g, cols[Math.min(cols.length - 1, Math.max(0, Math.floor((0.5 - (px - x) / s + (y - s * 0.85 - py) / s) * cols.length + R.range(-0.8, 0.8))))], px, py, s * 0.045, s * 0.03, R() * 3); }
}
function title(g, text, x, y, W, H, font, color, glow) {
  const lines = text.split('\n'); let size = H / lines.length * 0.8;
  g.font = `900 ${size}px ${font}`; const mw = Math.max(...lines.map(l => g.measureText(l).width)); if (mw > W) { size *= W / mw; g.font = `900 ${size}px ${font}`; }
  g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = color;
  if (glow) { g.shadowColor = glow; g.shadowBlur = size * 0.35; }
  lines.forEach((l, i) => g.fillText(l, x, y + (i - (lines.length - 1) / 2) * size * 1.1)); g.shadowBlur = 0;
}
const SANS = '"Arial Black", Impact, "Helvetica Neue", sans-serif', SERIF = 'Georgia, "Times New Roman", serif', MONO = '"Courier New", monospace';

// ------------------------------------------------------------ wall paintings
function plaster(g, W, H, R, base) {
  g.fillStyle = base; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) glowAt(g, R() * W, R() * H, R.range(30, 110), R() < 0.5 ? 'rgba(90,60,20,.18)' : 'rgba(255,240,200,.15)');
}
function age(g, W, H, R, k = 1) {
  for (let i = 0; i < 30 * k; i++) glowAt(g, R() * W, R() * H, R.range(20, 90), 'rgba(70,45,20,.16)');
  for (let i = 0; i < 4 * k; i++) { let x = R() * W, y = R() * H, a = R() * TAU; const p = [[x, y]]; for (let j = 0; j < 10; j++) { a += R.range(-0.6, 0.6); x += Math.cos(a) * 12; y += Math.sin(a) * 12; p.push([x, y]); } line(g, 'rgba(50,30,15,.3)', 1, p); }
  for (let i = 0; i < 10 * k; i++) { const x = R() * W, y = R() * H, r = R.range(6, 26); blob(g, 'rgba(140,120,95,.35)', Array.from({ length: 8 }, (_, j) => [x + Math.cos(j * 0.785) * r * R.range(0.5, 1.3), y + Math.sin(j * 0.785) * r * R.range(0.5, 1.3)])); }
  grain(g, W, H, R, 2500, 0.12); vignette(g, W, H, 0.55, '40,25,10');
}
function glyph(g, R, x, y, s, c) {
  g.strokeStyle = g.fillStyle = c; g.lineWidth = Math.max(1.5, s * 0.12); g.lineCap = 'round';
  switch (R.int(9)) {
    case 0: g.beginPath(); g.ellipse(x, y, s * 0.45, s * 0.2, 0, 0, TAU); g.stroke(); oval(g, c, x, y, s * 0.1); line(g, c, s * 0.1, [[x, y + s * 0.2], [x - s * 0.1, y + s * 0.45]]); break;
    case 1: g.beginPath(); g.ellipse(x, y - s * 0.22, s * 0.16, s * 0.22, 0, 0, TAU); g.stroke(); line(g, c, s * 0.12, [[x - s * 0.3, y], [x + s * 0.3, y]]); line(g, c, s * 0.12, [[x, y], [x, y + s * 0.45]]); break;
    case 2: for (const d of [-0.15, 0.15]) line(g, c, s * 0.1, Array.from({ length: 7 }, (_, i) => [x - s * 0.45 + i * s * 0.15, y + d * s + (i % 2 ? -0.08 : 0.08) * s])); break;
    case 3: oval(g, c, x, y, s * 0.22, s * 0.16); oval(g, c, x + s * 0.22, y - s * 0.2, s * 0.1); line(g, c, s * 0.08, [[x - s * 0.15, y], [x - s * 0.45, y + s * 0.2]]); line(g, c, s * 0.07, [[x, y + s * 0.1], [x, y + s * 0.42]]); break;
    case 4: g.beginPath(); g.arc(x, y, s * 0.3, 0, TAU); g.stroke(); oval(g, c, x, y, s * 0.08); break;
    case 5: blob(g, c, [[x, y - s * 0.45], [x + s * 0.15, y], [x, y + s * 0.45], [x - s * 0.08, y]]); break;
    case 6: g.strokeRect(x - s * 0.35, y - s * 0.2, s * 0.7, s * 0.4); line(g, c, s * 0.08, [[x - s * 0.35, y], [x + s * 0.1, y]]); break;
    case 7: line(g, c, s * 0.12, [[x - s * 0.45, y + s * 0.2], [x - s * 0.2, y], [x, y + s * 0.2], [x + s * 0.2, y], [x + s * 0.4, y - s * 0.2]]); break;
    default: g.beginPath(); g.arc(x, y + s * 0.2, s * 0.38, Math.PI, 0); g.fill();
  }
}
/** An Egyptian figure in profile, feet at (x, y), facing dir. */
function egyptian(g, R, x, y, h, dir, kind) {
  g.save(); g.translate(x, y); g.scale(dir * h / 100, h / 100);
  const skin = kind === 2 ? '#c89040' : kind === 1 ? '#3a6a48' : '#9a4a24', ink = '#2a160c', white = '#e6dcc0', blue = '#2c4c7a', gold = '#c89a30';
  const shape = (c, p) => { poly(g, c, p); g.strokeStyle = ink; g.lineWidth = 0.6; g.stroke(); };
  line(g, ink, 1.2, [[17, -2], [17, -78], [20, -82]]);
  shape(skin, [[-4, -50], [2, -50], [10, -3], [6, -3]]); shape(skin, [[-7, -50], [-1, -50], [-8, -3], [-12, -3]]);
  shape(skin, [[5, -4], [16, -1], [16, 0], [5, 0]]); shape(skin, [[-13, -4], [-2, -1], [-2, 0], [-13, 0]]);
  line(g, skin, 4, [[-9, -72], [-13, -58], [-12, -46]]);
  shape(skin, [[-11, -75], [10, -75], [5, -52], [-7, -52]]);
  if (kind === 2) shape(white, [[-8, -66], [7, -66], [9, -6], [-12, -6]]); else { shape(white, [[-8, -56], [6, -56], [12, -32], [-11, -34]]); shape(gold, [[-8, -57], [6, -57], [6, -54], [-8, -54]]); }
  g.beginPath(); g.arc(0, -76, 10, 0, Math.PI); g.fillStyle = blue; g.fill(); g.beginPath(); g.arc(0, -76, 6.5, 0, Math.PI); g.fillStyle = gold; g.fill();
  line(g, skin, 4, [[8, -72], [11, -60], [17, -62]]); line(g, gold, 4.4, [[9.5, -66], [10, -64]]);
  shape(skin, [[-3, -80], [3, -80], [3, -75], [-3, -75]]);
  if (kind === 1) { shape('#1c1a1c', [[-6, -86], [-4, -92], [3, -91], [13, -86], [12, -84], [4, -83], [2, -79], [-5, -79]]); shape('#1c1a1c', [[-4, -91], [-3, -104], [1, -91]]); oval(g, gold, 3, -88, 1.3, 0.8); }
  else { shape(skin, [[-6, -90], [5, -90], [6, -87], [8, -85], [6, -84], [5, -80], [-4, -80]]); oval(g, white, 3, -86.5, 2, 0.9); oval(g, ink, 3.3, -86.5, 0.8); }
  shape(kind === 2 ? '#1c1a1c' : blue, [[-8, -80], [-8, -90], [-2, -95], [5, -93], [6, -89], [-1, -89], [-1, -72], [-6, -70]]);
  if (kind === 0) shape(white, [[-5, -93], [-1, -112], [3, -93]]); else if (kind === 2) oval(g, '#a83a20', 0, -101, 6);
  g.restore();
}
function egypt(g, W, H, s, R) {
  plaster(g, W, H, R, '#c8a868');
  const cols = ['#2c4c7a', '#a83a20', '#3a6a48', '#e6dcc0'];
  for (let i = 0; i * 16 < W; i++) { g.fillStyle = cols[i % 4]; g.fillRect(i * 16, 8, 13, 14); g.fillStyle = cols[(i + 2) % 4]; g.fillRect(i * 16, H - 22, 13, 14); }
  g.fillStyle = '#2a160c'; g.fillRect(0, 26, W, 3); g.fillRect(0, H - 30, W, 3);
  const n = Math.max(2, Math.round(W / 170)), cw = W / n, fh = H * 0.66;
  for (let i = 0; i < n; i++) {
    const x0 = i * cw;
    for (let c = 0; c < 2; c++) { const gx = x0 + cw * 0.1 + c * 24; line(g, 'rgba(60,30,15,.6)', 1.5, [[gx - 12, 36], [gx - 12, H * 0.6]]); for (let y = 50; y < H * 0.58; y += 26) glyph(g, R, gx, y, 20, R.pick(['#2a160c', '#2c4c7a', '#8a3a1c', '#2f5a3c'])); }
    egyptian(g, R, x0 + cw * 0.62, H - 34, fh, i % 2 ? -1 : 1, R.int(3));
  }
  age(g, W, H, R, 0.8);
}
function fresco(g, W, H, s, R) {
  plaster(g, W, H, R, '#a88858');
  g.fillStyle = '#6a2a18'; g.fillRect(0, 0, W, H * 0.1); g.fillRect(0, H * 0.84, W, H * 0.16);
  g.strokeStyle = '#c8a060'; g.lineWidth = 3; for (let x = 0; x < W; x += 24) { g.beginPath(); g.moveTo(x, H * 0.08); g.lineTo(x, H * 0.02); g.lineTo(x + 16, H * 0.02); g.lineTo(x + 16, H * 0.06); g.lineTo(x + 8, H * 0.06); g.stroke(); }
  for (let x = 12; x < W; x += 32) poly(g, '#b08848', [[x, H * 0.87], [x + 12, H * 0.92], [x, H * 0.97], [x - 12, H * 0.92]]);
  g.fillStyle = lin(g, 0, H * 0.1, 0, H * 0.84, '#7a5a48', '#b08a58'); g.fillRect(0, H * 0.1, W, H * 0.74);
  oval(g, '#8a2a18', W * 0.5, H * 0.3, H * 0.1);
  g.save(); g.beginPath(); g.rect(0, H * 0.1, W, H * 0.74); g.clip(); ridge(g, R, W, H, H * 0.55, 25, '#6a5a48', 7); ridge(g, R, W, H, H * 0.72, 10, '#5a4a30', 9); g.restore();
  const n = 5;
  for (let i = 0; i < n; i++) {
    const x = (i + 0.5) * W / n, y = H * 0.82, h = H * R.range(0.42, 0.52), beast = i === 2, c = R.pick(['#7a3020', '#3a4a5a', '#4a5a30', '#8a6a30']);
    g.save(); g.translate(x, y); g.scale(h / 100 * (i > 2 ? -1 : 1), h / 100);
    if (beast) {
      blob(g, '#4a2018', [[-22, -70], [0, -84], [22, -70], [14, -40], [16, 0], [4, 0], [0, -30], [-4, 0], [-16, 0], [-14, -40]]);
      oval(g, '#4a2018', 0, -88, 11, 12); line(g, '#d8c8a0', 4, [[-8, -96], [-20, -104], [-18, -118]]); line(g, '#d8c8a0', 4, [[8, -96], [20, -104], [18, -118]]);
      oval(g, '#e0b040', -4, -89, 2.2); oval(g, '#e0b040', 4, -89, 2.2); line(g, '#4a2018', 8, [[-18, -68], [-34, -60], [-40, -80]]); line(g, '#4a2018', 8, [[18, -68], [34, -60], [40, -80]]);
      line(g, '#2a1a10', 2, [[40, -80], [40, 0]]);
    } else {
      line(g, '#8a5a38', 6, [[-4, -40], [-10, 0]]); line(g, '#8a5a38', 6, [[4, -40], [10, 0]]);
      blob(g, c, [[-12, -76], [12, -76], [10, -50], [15, -28], [-15, -28], [-10, -50]]); line(g, 'rgba(30,15,5,.4)', 2, [[-3, -70], [-5, -32]]); line(g, 'rgba(30,15,5,.4)', 2, [[4, -70], [7, -32]]);
      line(g, '#8a5a38', 5, [[8, -72], [18, -60], [26, -64]]); line(g, '#3a2a18', 3, [[-20, -74], [34, -70]]);
      oval(g, '#8a5a38', 3, -85, 8, 9); blob(g, '#2a1a10', [[-7, -84], [-4, -96], [8, -95], [10, -89], [0, -89]]);
      if (i % 2) { oval(g, '#6a5030', -14, -82, 14, 10); line(g, '#3a2a18', 2, [[-14, -72], [-14, -92]]); }
    }
    g.restore();
  }
  age(g, W, H, R, 1.6);
}

// ------------------------------------------------------------ oil paintings
function landscape(g, W, H, R) {
  g.fillStyle = lin(g, 0, 0, 0, H * 0.6, '#4a6a8a', '#a8b4b0', '#e8d0a0'); g.fillRect(0, 0, W, H);
  glowAt(g, W * 0.65, H * 0.42, W * 0.5, 'rgba(255,230,170,.7)'); clouds(g, R, W, H * 0.1, H * 0.35, 'rgba(255,245,225,.45)', 9);
  ridge(g, R, W, H, H * 0.45, 40, '#7a8aa0', 6); ridge(g, R, W, H, H * 0.53, 25, '#6a7a68', 7); ridge(g, R, W, H, H * 0.62, 18, '#5a6a38', 8);
  blob(g, '#9aa8a8', [[W * 0.55, H * 0.6], [W * 0.6, H * 0.6], [W * 0.5, H * 0.72], [W * 0.75, H], [W * 0.35, H], [W * 0.42, H * 0.75]]);
  dabs(g, R, W * 0.4, H * 0.7, W * 0.25, H * 0.25, ['#d8d0b8', '#6a7a88'], 40, 16, 0.4);
  blob(g, '#3a4a22', [[-30, H * 0.7], [W * 0.35, H * 0.75], [W * 0.45, H + 30], [-30, H + 30]]); blob(g, '#44502a', [[W + 30, H * 0.68], [W * 0.65, H * 0.78], [W * 0.7, H + 30], [W + 30, H + 30]]);
  dabs(g, R, 0, H * 0.78, W * 0.35, H * 0.2, ['#6a7a30', '#2a3418', '#8a7a40'], 120, 10, 0.5, -1.2); dabs(g, R, W * 0.72, H * 0.8, W * 0.28, H * 0.2, ['#6a7a30', '#2a3418'], 80, 10, 0.5, -1.2);
  g.fillStyle = '#8a7a60'; g.fillRect(W * 0.68, H * 0.5, 26, 50); g.fillRect(W * 0.68 + 30, H * 0.54, 40, 30); poly(g, '#7a3a28', [[W * 0.68 - 4, H * 0.5], [W * 0.68 + 13, H * 0.45], [W * 0.68 + 30, H * 0.5]]);
  tree(g, R, W * 0.2, H * 0.85, H * 0.5, ['#1a2410', '#2c3a18', '#4a5a24', '#7a8038']); tree(g, R, W * 0.85, H * 0.82, H * 0.3, ['#1a2410', '#2c3a18', '#4a5a24', '#7a8038']);
}
function seascape(g, W, H, R) {
  g.fillStyle = lin(g, 0, 0, 0, H * 0.6, '#2a3440', '#6a6a68', '#c8a878'); g.fillRect(0, 0, W, H);
  clouds(g, R, W, H * 0.05, H * 0.4, 'rgba(30,34,40,.5)', 12); glowAt(g, W * 0.3, H * 0.5, W * 0.4, 'rgba(255,210,140,.6)');
  g.fillStyle = lin(g, 0, H * 0.58, 0, H, '#6a7470', '#2a3a3a', '#141c1c'); g.fillRect(0, H * 0.58, W, H);
  dabs(g, R, 0, H * 0.6, W, H * 0.4, ['#8a9488', '#1a2424', '#c8b088'], 220, 24, 0.35);
  g.save(); g.translate(W * 0.58, H * 0.7); g.rotate(-0.1); const k = H / 500; g.scale(k, k);
  for (const [x, h] of [[-50, 150], [10, 190], [60, 130]]) { line(g, '#1a120c', 4, [[x, 0], [x, -h]]); for (let j = 0; j < 3; j++) { const y = -40 - j * h * 0.27, w = 38 - j * 8; g.beginPath(); g.moveTo(x - w, y - 42); g.lineTo(x + w, y - 42); g.quadraticCurveTo(x + w + 12, y - 20, x + w + 4, y); g.quadraticCurveTo(x, y + 8, x - w + 2, y); g.quadraticCurveTo(x - w + 12, y - 20, x - w, y - 42); g.fillStyle = lin(g, x - w, 0, x + w, 0, '#e8d8b0', '#8a7a60'); g.fill(); } }
  blob(g, '#1e140c', [[-100, -20], [100, -24], [80, 14], [-80, 14]]); line(g, '#b08a40', 3, [[-90, -8], [90, -10]]);
  for (let i = 0; i < 6; i++) line(g, 'rgba(20,14,10,.6)', 1, [[10, -180], [-90 + i * 36, -15]]);
  g.restore(); dabs(g, R, W * 0.3, H * 0.7, W * 0.55, 20, ['#d8d8c8'], 50, 18, 0.5);
}
function sitter(g, x, y, s, o = {}) {
  g.save(); g.translate(x, y); g.scale(s, s);
  const skin = o.skin || ['#e0b890', '#a87850', '#5a3a24'], cloth = o.cloth || ['#5a1c1c', '#1c0808'], hair = o.hair || '#2a1a10';
  blob(g, lin(g, -100, 0, 100, 0, ...cloth), [[-30, 40], [30, 40], [95, 80], [120, 260], [-120, 260], [-95, 80]]);
  if (o.long) blob(g, hair, [[-48, -40], [0, -75], [48, -40], [58, 90], [-58, 90]]);
  poly(g, lin(g, -15, 0, 15, 0, skin[1], skin[2]), [[-14, 20], [14, 20], [18, 60], [-18, 60]]);
  if (o.ruff) { oval(g, '#d8d0c0', 0, 52, 48, 16); for (let i = -4; i <= 4; i++) line(g, '#8a8478', 2, [[i * 5, 44], [i * 10, 64]]); }
  else blob(g, skin[1], [[-34, 52], [34, 52], [20, 80], [-20, 80]]);
  blob(g, rad(g, -14, -12, 70, ...skin), [[0, -58], [34, -40], [36, 5], [20, 38], [0, 46], [-20, 38], [-36, 5], [-34, -40]]);
  blob(g, hair, [[-42, 10], [-42, -45], [0, -72], [42, -45], [42, 10], [30, -30], [0, -44], [-30, -30]]);
  for (const e of [-1, 1]) { glowAt(g, e * 14, -6, 13, 'rgba(60,32,20,.5)'); oval(g, 'rgba(190,160,135,.8)', e * 14, -5, 5.5, 2.2); oval(g, '#24160e', e * 14, -5, 2.4); line(g, 'rgba(40,22,14,.8)', 1.6, [[e * 8, -5], [e * 14, -8], [e * 20, -5]]); line(g, hair, 2.2, [[e * 7, -13], [e * 14, -15], [e * 22, -12]]); glowAt(g, e * 20, 12, 12, 'rgba(170,70,50,.18)'); }
  poly(g, 'rgba(80,48,30,.35)', [[2, -6], [8, 13], [2, 15]]); line(g, 'rgba(70,40,26,.6)', 2, [[-5, 14], [0, 15.5], [5, 14]]);
  blob(g, 'rgba(120,55,45,.85)', [[-10, 25], [0, 22.5], [10, 25], [0, 29]]); line(g, 'rgba(50,20,15,.8)', 1.4, [[-10, 25], [0, 25.8], [10, 25]]); glowAt(g, 0, 36, 10, 'rgba(70,40,26,.3)');
  if (o.beard) blob(g, hair, [[-30, 10], [-12, 30], [12, 30], [30, 10], [20, 45], [0, 62], [-20, 45]]);
  if (o.chain) { g.strokeStyle = '#c8a040'; g.lineWidth = 4; g.beginPath(); g.arc(0, 60, 45, 0.3, Math.PI - 0.3); g.stroke(); oval(g, '#c8a040', 0, 110, 9); }
  g.restore();
}
function portrait(g, W, H, R) {
  g.fillStyle = rad(g, W * 0.4, H * 0.35, W * 0.8, '#5a5040', '#2a241a', '#0e0c08'); g.fillRect(0, 0, W, H);
  const v = R.int(3);
  if (v === 0) { g.fillStyle = lin(g, 0, H * 0.2, 0, H * 0.6, '#8a9a80', '#c8b888', '#4a4a30'); g.fillRect(0, 0, W, H); ridge(g, R, W, H, H * 0.38, 30, '#6a7a78', 9); ridge(g, R, W, H, H * 0.5, 15, '#5a5030', 7); }
  if (v === 1) { blob(g, lin(g, 0, 0, W * 0.4, 0, '#6a1414', '#2a0808'), [[-20, -20], [W * 0.5, -20], [W * 0.25, H * 0.4], [W * 0.2, H], [-20, H]]); for (let i = 0; i < 5; i++) line(g, 'rgba(0,0,0,.3)', 8, [[i * 40, 0], [i * 18, H]]); }
  sitter(g, W / 2, H * 0.38, W / 260, [{ long: 1, cloth: ['#3a3020', '#120e08'] }, { ruff: 1, beard: 1, chain: 1, cloth: ['#2a2a30', '#08080a'] }, { long: 1, chain: 1, hair: '#6a4a20', cloth: ['#2a4a6a', '#0c1420'] }][v]);
}
function stillLife(g, W, H, R) {
  g.fillStyle = rad(g, W * 0.4, H * 0.4, W * 0.8, '#4a3c28', '#1a140c', '#080604'); g.fillRect(0, 0, W, H);
  g.fillStyle = lin(g, 0, H * 0.7, 0, H, '#5a4028', '#1a1008'); g.fillRect(0, H * 0.7, W, H);
  blob(g, lin(g, W * 0.2, 0, W * 0.6, 0, '#d8d0c0', '#6a6458'), [[W * 0.15, H * 0.7], [W * 0.6, H * 0.7], [W * 0.55, H * 0.95], [W * 0.25, H * 0.92]]);
  const x = W * 0.62, y = H * 0.72, k = H / 500;
  blob(g, lin(g, x - 50 * k, 0, x + 50 * k, 0, '#c8d0d8', '#4a5468', '#1a2030'), [[x - 30 * k, y], [x - 60 * k, y - 70 * k], [x - 20 * k, y - 130 * k], [x + 20 * k, y - 130 * k], [x + 60 * k, y - 70 * k], [x + 30 * k, y]]);
  for (let i = 0; i < 14; i++) { const fx = x + R.range(-90, 90) * k, fy = y - R.range(170, 290) * k; line(g, '#3a4a20', 3, [[x, y - 125 * k], [fx, fy]]); const c = R.pick(['#c83a30', '#e8d8c0', '#d88a30', '#b85a80']); for (let j = 0; j < 7; j++) oval(g, c, fx + Math.cos(j) * 11 * k, fy + Math.sin(j) * 11 * k, 11 * k, 8 * k, j); oval(g, '#e0b030', fx, fy, 6 * k); }
  oval(g, '#8a8a88', W * 0.36, H * 0.72, 90 * k, 18 * k);
  for (let i = 0; i < 6; i++) { const fx = W * 0.36 + (i - 2.5) * 26 * k, fy = H * 0.7 - (i % 2) * 22 * k, c = R.pick([['#f0d060', '#8a6a10'], ['#e86040', '#6a1008'], ['#a8c050', '#3a5010']]); oval(g, rad(g, fx - 7 * k, fy - 8 * k, 28 * k, ...c), fx, fy, 20 * k); }
}
function painting(g, W, H, s, R) {
  const kinds = { land: landscape, sea: seascape, face: portrait, still: stillLife };
  (kinds[s.text] || R.pick(Object.values(kinds)))(g, W, H, R);
  g.fillStyle = 'rgba(120,80,20,.14)'; g.fillRect(0, 0, W, H); grain(g, W, H, R, 3000, 0.08); vignette(g, W, H, 0.6); frame(g, W, H, Math.round(Math.min(W, H) * 0.06));
}
function dragon(g, W, H, s, R) {
  g.fillStyle = lin(g, 0, 0, 0, H, '#140a14', '#4a1420', '#b8401c', '#e88838'); g.fillRect(0, 0, W, H);
  glowAt(g, W * 0.45, H * 0.5, W * 0.4, 'rgba(255,190,110,.75)'); clouds(g, R, W, H * 0.1, H * 0.5, 'rgba(30,8,8,.55)', 12);
  ridge(g, R, W, H, H * 0.72, 30, '#4a1a14', 10);
  for (let i = 0; i < 5; i++) { const x = W * (0.68 + i * 0.05), h = R.range(40, 110); g.fillStyle = '#2a100e'; g.fillRect(x, H * 0.78 - h, 18, h + 40); poly(g, '#2a100e', [[x - 4, H * 0.78 - h], [x + 9, H * 0.78 - h - 30], [x + 22, H * 0.78 - h]]); }
  ridge(g, R, W, H, H * 0.85, 20, '#140a08', 8);
  g.save(); g.translate(W * 0.45, H * 0.52); const k = H / 480; g.scale(k, k);
  const wing = (sx, c, c2) => {
    g.save(); g.scale(sx, 1); const E = [90, -120], tips = [[230, -150], [250, -60], [210, 10], [140, 40]];
    g.beginPath(); g.moveTo(10, -20); g.lineTo(...E); g.lineTo(...tips[0]);
    for (let i = 1; i < tips.length; i++) { const a = tips[i - 1], b = tips[i]; g.quadraticCurveTo((a[0] + b[0]) / 2 * 0.75 + E[0] * 0.25, (a[1] + b[1]) / 2 * 0.75 + E[1] * 0.25, ...b); }
    g.quadraticCurveTo(80, 10, 10, 30); g.closePath(); g.fillStyle = rad(g, E[0], E[1], 200, c, c2); g.fill();
    line(g, '#0a0606', 9, [[10, -20], E, tips[0]]); for (const t of tips.slice(1)) line(g, '#0a0606', 5, [E, t]); poly(g, '#0a0606', [[E[0] - 6, E[1]], [E[0] + 4, E[1] - 26], [E[0] + 8, E[1]]]);
    g.restore();
  };
  wing(-1, '#1a0a0a', '#5a1a10'); wing(1, '#1a0a0a', '#5a1a10');
  g.strokeStyle = '#0c0808'; g.lineCap = 'round';
  const curve = (pts, w0, w1) => { for (let i = 0; i < pts.length - 1; i++) line(g, '#0c0808', w0 + (w1 - w0) * i / (pts.length - 1), [pts[i], pts[i + 1]]); };
  curve(Array.from({ length: 20 }, (_, i) => [-i * 9 - Math.sin(i * 0.3) * 20, 50 + i * 5 + Math.sin(i * 0.35) * 25]), 30, 3);
  blob(g, '#0c0808', [[-30, -30], [20, -45], [40, 0], [20, 60], [-20, 70], [-40, 20]]);
  curve([[10, -30], [25, -60], [30, -90], [45, -110], [65, -115]], 30, 18);
  poly(g, '#0c0808', [[55, -128], [80, -128], [118, -112], [116, -104], [84, -104], [108, -90], [80, -94], [58, -104]]);
  poly(g, '#0c0808', [[62, -124], [30, -150], [72, -126]]); poly(g, '#0c0808', [[70, -126], [52, -156], [80, -126]]);
  for (const e of [-1, 1]) { curve([[e * 15, 40], [e * 40, 70], [e * 30, 105]], 18, 8); for (let c = -1; c <= 1; c++) line(g, '#0c0808', 3, [[e * 30, 105], [e * 30 + c * 8, 118]]); }
  for (let i = 0; i < 8; i++) line(g, 'rgba(200,80,30,.35)', 2, [[-10 + (i % 2) * 4, -20 + i * 10], [18, -18 + i * 10]]);
  glowAt(g, 82, -116, 14, 'rgba(255,220,80,.9)'); oval(g, '#fff0a0', 82, -116, 4, 2.5);
  for (let i = 0; i < 70; i++) { const t = 1 - i / 70; glowAt(g, 112 + t * 170 + R.range(-10, 10) * t, -99 + t * 130 + R.range(-25, 25) * t, 8 + t * 34, t < 0.4 ? 'rgba(255,240,170,.5)' : 'rgba(255,150,40,.35)'); }
  g.restore();
  for (let i = 0; i < 60; i++) oval(g, 'rgba(255,170,60,.8)', R() * W, R() * H, 1.5);
  grain(g, W, H, R, 2500, 0.08); vignette(g, W, H, 0.6, '10,0,0'); frame(g, W, H, 28);
}

// ------------------------------------------------------------ posters and photographs
function skyline(g, R, W, H, y, c, lit) { for (let x = 0; x < W;) { const w = R.range(20, 55), h = R.range(40, 200); g.fillStyle = c; g.fillRect(x, y - h, w + 1, H); if (lit) for (let i = 0; i < 14; i++) { g.fillStyle = R.pick(lit); g.fillRect(x + 4 + R() * (w - 10), y - h + 6 + R() * h, 4, 3); } x += w; } }
function stars(g, R, W, H, n = 120) { for (let i = 0; i < n; i++) oval(g, `rgba(255,255,255,${R.range(0.3, 1)})`, R() * W, R() * H, R.range(0.5, 1.8)); }
function poster(g, W, H, s, R) {
  const t = s.text, has = re => re.test(t);
  g.fillStyle = '#08080c'; g.fillRect(0, 0, W, H);
  let ink = '#f4f0e8', font = SANS, halo = s.c;
  if (has(/TRON/)) {
    g.fillStyle = lin(g, 0, 0, 0, H, '#000', '#041030', '#000'); g.fillRect(0, 0, W, H);
    for (let i = -10; i <= 10; i++) line(g, '#20a0ff', 1.5, [[W / 2 + i * 6, H * 0.5], [W / 2 + i * 70, H]]); for (let i = 1; i < 12; i++) line(g, '#20a0ff', 1.5, [[0, H * 0.5 + i * i * 2.4], [W, H * 0.5 + i * i * 2.4]]);
    glowAt(g, W / 2, H * 0.3, 130, 'rgba(40,160,255,.7)'); g.strokeStyle = '#a0e8ff'; g.lineWidth = 8; g.beginPath(); g.arc(W / 2, H * 0.3, 60, 0, TAU); g.stroke(); g.lineWidth = 3; g.beginPath(); g.arc(W / 2, H * 0.3, 42, 0, TAU); g.stroke();
    line(g, '#ff9020', 5, [[0, H * 0.68], [W * 0.3, H * 0.68], [W * 0.42, H * 0.56]]); ink = '#c0f0ff'; halo = '#20a0ff';
  } else if (has(/WARGAMES/)) {
    g.strokeStyle = '#1a50c0'; g.lineWidth = 1.5; for (let i = 0; i < W; i += 24) line(g, '#123070', 1, [[i, 0], [i, H]]); for (let i = 0; i < H; i += 24) line(g, '#123070', 1, [[0, i], [W, i]]);
    blob(g, null, [[40, 150], [120, 110], [200, 130], [230, 180], [180, 230], [170, 300], [130, 260], [90, 220]]); g.strokeStyle = '#40a0ff'; g.lineWidth = 3; g.stroke();
    blob(g, null, [[250, 120], [330, 110], [340, 220], [290, 250], [260, 200]]); g.stroke();
    for (let i = 0; i < 9; i++) { g.strokeStyle = i % 2 ? '#ff3030' : '#40ff80'; g.lineWidth = 2; g.beginPath(); const a = [R.range(80, 180), R.range(150, 230)], b = [R.range(260, 330), R.range(130, 220)]; g.moveTo(...a); g.quadraticCurveTo((a[0] + b[0]) / 2, 20 + i * 10, ...b); g.stroke(); glowAt(g, ...b, 12, 'rgba(255,80,40,.9)'); }
    ink = '#60ff90'; halo = '#20c060'; font = MONO;
  } else if (has(/RUSH/)) {
    g.fillStyle = rad(g, W / 2, H * 0.4, W * 0.8, '#f0f0f0', '#b0b0b0', '#505050'); g.fillRect(0, 0, W, H);
    const P = Array.from({ length: 5 }, (_, i) => { const a = -Math.PI / 2 + i * TAU * 2 / 5; return [W / 2 + Math.cos(a) * 120, H * 0.4 + Math.sin(a) * 120]; });
    g.strokeStyle = '#c01818'; g.lineWidth = 14; g.beginPath(); g.arc(W / 2, H * 0.4, 128, 0, TAU); g.stroke(); line(g, '#c01818', 12, [...P, P[0], P[1]]); ink = '#c01818'; halo = null;
  } else if (has(/FLOYD/)) {
    line(g, '#fff', 4, [[0, H * 0.48], [W * 0.42, H * 0.4]]);
    ['#f33', '#f83', '#fd3', '#3c5', '#38f', '#a4f'].forEach((c, i) => poly(g, c, [[W * 0.56, H * 0.4], [W, H * 0.4 + i * 12], [W, H * 0.4 + i * 12 + 12], [W * 0.56, H * 0.41]]));
    poly(g, '#000', [[W / 2, H * 0.24], [W * 0.75, H * 0.56], [W * 0.25, H * 0.56]]); line(g, '#ddd', 3, [[W / 2, H * 0.24], [W * 0.75, H * 0.56], [W * 0.25, H * 0.56], [W / 2, H * 0.24]]); halo = null;
  } else if (has(/RUNNER|GENIUS/)) {
    g.fillStyle = lin(g, 0, 0, 0, H, '#100808', '#803010', '#e08030', '#100808'); g.fillRect(0, 0, W, H);
    glowAt(g, W / 2, H * 0.45, 160, 'rgba(255,160,60,.6)'); poly(g, '#1a0c08', [[W * 0.1, H * 0.75], [W * 0.42, H * 0.3], [W * 0.58, H * 0.3], [W * 0.9, H * 0.75]]);
    for (let i = 0; i < 12; i++) { const y = H * (0.33 + i * 0.035), w = W * (0.08 + i * 0.026); line(g, 'rgba(255,180,80,.6)', 2, [[W / 2 - w, y], [W / 2 + w, y]]); }
    skyline(g, R, W, H, H * 0.85, '#0c0606', ['#ffb040', '#40c0ff']); for (let i = 0; i < 80; i++) { const x = R() * W, y = R() * H; line(g, 'rgba(200,220,255,.2)', 1, [[x, y], [x - 4, y + 18]]); } ink = '#ff5030';
  } else if (has(/JEDI|STAR|WARS/)) {
    g.fillStyle = lin(g, 0, 0, 0, H, '#000008', '#101840', '#000'); g.fillRect(0, 0, W, H); stars(g, R, W, H * 0.8);
    oval(g, rad(g, W * 0.6, H * 0.3, 110, '#c8c8c0', '#606068', '#101018'), W * 0.68, H * 0.36, 90); line(g, '#202028', 4, [[W * 0.68 - 90, H * 0.36], [W * 0.68 + 90, H * 0.36]]); oval(g, '#404048', W * 0.62, H * 0.31, 20);
    for (const [x, c, d] of [[0.3, '#ff3020', 1], [0.7, '#40ff60', -1]]) { g.shadowColor = c; g.shadowBlur = 25; line(g, c, 12, [[W * x, H * 0.7], [W * (x + d * 0.32), H * 0.22]]); g.shadowBlur = 0; line(g, '#fff', 4, [[W * x, H * 0.7], [W * (x + d * 0.32), H * 0.22]]); }
    ink = '#ffd040'; halo = null;
  } else if (has(/DEVO/)) {
    g.fillStyle = '#e8c020'; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 3; i++) { const x = W * (0.2 + i * 0.3), y = H * (0.45 + (i % 2) * 0.08); g.fillStyle = '#111'; g.fillRect(x - 40, y + 40, 80, H * 0.74 - y - 40); oval(g, '#e0b090', x, y + 10, 30, 38); g.fillStyle = '#111'; g.fillRect(x - 26, y, 52, 12); for (let k = 0; k < 4; k++) poly(g, '#d01818', [[x - 38 + k * 7, y - 12 - k * 14], [x + 38 - k * 7, y - 12 - k * 14], [x + 32 - k * 7, y - 26 - k * 14], [x - 32 + k * 7, y - 26 - k * 14]]); }
    ink = '#111'; halo = null;
  } else {
    g.fillStyle = lin(g, 0, 0, 0, H, '#0c0c24', s.c, '#f0c080', '#1a1010'); g.fillRect(0, 0, W, H); stars(g, R, W, H * 0.3, 60);
    glowAt(g, W / 2, H * 0.5, 170, 'rgba(255,230,180,.8)'); oval(g, '#fff0d0', W / 2, H * 0.5, 70);
    ridge(g, R, W, H, H * 0.6, 40, '#3a2438', 6); ridge(g, R, W, H, H * 0.72, 20, '#120c14', 6);
    if (has(/LADYHAWKE/)) { blob(g, '#120c14', [[W / 2, H * 0.42], [W * 0.3, H * 0.3], [W * 0.08, H * 0.3], [W * 0.3, H * 0.42], [W / 2, H * 0.52], [W * 0.7, H * 0.42], [W * 0.92, H * 0.3], [W * 0.7, H * 0.3]]); }
    else if (has(/KRULL/)) { for (let i = 0; i < 5; i++) { g.save(); g.translate(W / 2, H * 0.36); g.rotate(i * TAU / 5); poly(g, '#e8e8f0', [[0, -10], [20, -40], [10, -90], [-8, -40]]); g.restore(); } oval(g, '#c8a040', W / 2, H * 0.36, 18); }
    else { g.shadowColor = '#80c0ff'; g.shadowBlur = 20; for (let i = 0; i < 3; i++) line(g, '#e0f0ff', 3, Array.from({ length: 8 }, (_, j) => [W * (0.3 + i * 0.2) + R.range(-20, 20), j * 30])); g.shadowBlur = 0; poly(g, '#e8e8f0', [[W / 2 - 6, H * 0.7], [W / 2 - 6, H * 0.3], [W / 2, H * 0.25], [W / 2 + 6, H * 0.3], [W / 2 + 6, H * 0.7]]); g.fillStyle = '#c8a040'; g.fillRect(W / 2 - 34, H * 0.62, 68, 10); }
    font = SERIF;
  }
  const words = t.split(' '), cut = Math.ceil(words.length / 2), txt = t.length > 9 && words.length > 1 ? words.slice(0, cut).join(' ') + '\n' + words.slice(cut).join(' ') : t;
  title(g, txt, W / 2, H * 0.82, W * 0.86, H * 0.15, font, ink, halo);
  for (let i = 0; i < 3; i++) { g.fillStyle = ink === '#111' ? 'rgba(0,0,0,.4)' : 'rgba(255,255,255,.3)'; const w = W * R.range(0.4, 0.7); g.fillRect(W / 2 - w / 2, H * 0.92 + i * 8, w, 3); }
  grain(g, W, H, R, 800, 0.08); g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 6; g.strokeRect(3, 3, W - 6, H - 6);
}
function photo(g, W, H, s, R) {
  g.fillStyle = '#2a1a10'; g.fillRect(0, 0, W, H); g.fillStyle = '#d8d0bc'; g.fillRect(18, 18, W - 36, H - 36);
  g.save(); g.beginPath(); g.rect(44, 44, W - 88, H - 88); g.clip();
  g.fillStyle = rad(g, W / 2, H * 0.4, W * 0.6, '#7a8a9a', '#4a566a', '#2a303c'); g.fillRect(0, 0, W, H);
  for (let i = 0; i < 30; i++) glowAt(g, R() * W, R() * H, 50, 'rgba(200,210,230,.12)');
  const k = H / 420;
  sitter(g, W * 0.33, H * 0.36, k * 0.95, { ruff: 0, hair: '#3a2a1a', cloth: ['#5a4a3a', '#2a2018'] });
  sitter(g, W * 0.67, H * 0.4, k * 0.9, { long: 1, hair: '#6a4a28', cloth: ['#7a3a4a', '#3a1a24'] });
  sitter(g, W * 0.5, H * 0.62, k * 0.8, { hair: '#5a4028', cloth: ['#3a5a7a', '#1a2a3a'] });
  g.strokeStyle = '#1a1410'; g.lineWidth = 3; for (const e of [-1, 1]) g.strokeRect(W * 0.5 + (e * 14 - 9) * k * 0.8, H * 0.62 - 11 * k * 0.8, 18 * k * 0.8, 12 * k * 0.8);
  g.fillStyle = 'rgba(200,140,60,.18)'; g.fillRect(0, 0, W, H); vignette(g, W, H, 0.5); grain(g, W, H, R, 1500, 0.1);
  title(g, s.text, W - 100, H - 64, 90, 24, MONO, '#ffa040'); g.restore();
}

// ------------------------------------------------------------ screens and windows
function tv(g, W, H, s, R) {
  g.fillStyle = rad(g, W / 2, H * 0.4, W * 0.7, s.c, s.bg, '#000'); g.fillRect(0, 0, W, H); g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 12; i++) { g.save(); g.translate(W / 2, H * 0.45); g.rotate(i * TAU / 12); poly(g, 'rgba(255,255,255,.06)', [[0, 0], [W, -40], [W, 40]]); g.restore(); }
  // a towering robot and its opponent
  const x = W * 0.25, y = H * 0.78, c = 'rgba(10,10,20,.85)';
  g.fillStyle = c; g.fillRect(x - 30, y - 110, 60, 60); g.fillRect(x - 26, y - 50, 20, 50); g.fillRect(x + 6, y - 50, 20, 50); g.fillRect(x - 50, y - 108, 18, 60); g.fillRect(x + 32, y - 108, 18, 60); g.fillRect(x - 14, y - 134, 28, 24);
  poly(g, c, [[x - 20, y - 150], [x, y - 132], [x + 20, y - 150], [x, y - 138]]); g.fillStyle = s.c; g.fillRect(x - 9, y - 126, 18, 5);
  blob(g, c, [[W * 0.62, y], [W * 0.68, y - 90], [W * 0.7, y - 140], [W * 0.78, y - 135], [W * 0.85, y - 60], [W * 0.98, y]]); for (let i = 0; i < 5; i++) poly(g, c, [[W * 0.76 + i * 9, y - 130 + i * 20], [W * 0.8 + i * 9, y - 150 + i * 20], [W * 0.8 + i * 9, y - 115 + i * 20]]);
  glowAt(g, W / 2, y - 90, 60, 'rgba(255,255,255,.7)');
  title(g, s.text, W / 2, H * 0.2, W * 0.8, H * 0.16, SANS, '#fff', s.c);
  g.fillStyle = s.c; g.fillRect(0, H * 0.84, W, H * 0.16); title(g, 'TONIGHT  ·  ALL NIGHT MARATHON  ·  SUBSCRIBE', W / 2, H * 0.92, W * 0.9, H * 0.08, SANS, '#000');
  g.fillStyle = '#d01010'; g.fillRect(14, 12, 64, 24); title(g, 'LIVE', 46, 25, 56, 18, SANS, '#fff');
  for (let yy = 0; yy < H; yy += 4) { g.fillStyle = 'rgba(0,0,0,.18)'; g.fillRect(0, yy, W, 2); }
}
function thermal(g, W, H, s, R) {
  g.fillStyle = '#0c0420'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++) { const y = H * 0.92 - i * H * 0.06, x = W * 0.3 + R.range(-20, 20), w = W * R.range(0.3, 0.42); g.fillStyle = '#3a0c60'; g.fillRect(x, y - H * 0.055, w, H * 0.05); g.globalCompositeOperation = 'lighter'; for (let k = 0; k < 3; k++) glowAt(g, x + R() * w, y - H * 0.03, 16, 'rgba(255,120,20,.9)'); g.globalCompositeOperation = 'source-over'; }
  g.strokeStyle = '#ff4030'; g.lineWidth = 3; g.strokeRect(W * 0.25, H * 0.4, W * 0.52, H * 0.1);
  g.fillStyle = 'rgba(0,0,0,.7)'; g.fillRect(0, 0, W, H * 0.3); title(g, s.text, W / 2, H * 0.15, W * 0.9, H * 0.24, MONO, s.c);
  g.strokeStyle = s.c; g.lineWidth = 4; g.strokeRect(4, 4, W - 8, H - 8);
}
function sunset(g, W, H, s, R) {
  g.fillStyle = lin(g, 0, 0, 0, H, '#5a2a18', '#c86a28', '#ffc070', '#ffe0a0'); g.fillRect(0, 0, W, H);
  glowAt(g, W * 0.62, H * 0.55, H * 0.7, 'rgba(255,240,200,1)'); oval(g, '#fff8e0', W * 0.62, H * 0.55, H * 0.09);
  clouds(g, R, W, H * 0.1, H * 0.45, 'rgba(90,40,20,.35)', 14);
  for (const [c, base, n] of [['rgba(150,80,40,.6)', 0.75, 40], ['rgba(90,45,25,.85)', 0.9, 30], ['#3a1c10', 1.05, 22]]) for (let i = 0; i < n; i++) { const w = R.range(15, 60), h = R.range(0.1, 0.45) * H; g.fillStyle = c; g.fillRect(R() * W, base * H - h, w, H); }
  poly(g, 'rgba(80,40,22,.8)', [[W * 0.05, H], [W * 0.2, H * 0.45], [W * 0.26, H * 0.45], [W * 0.41, H]]);
}
function wreck(g, W, H, s, R) {
  g.fillStyle = lin(g, 0, 0, 0, H, '#3a3a40', '#14120e'); g.fillRect(0, 0, W, H);
  for (let i = 0; i < 9; i++) { g.save(); g.translate(R() * W, R() * H * 0.5); g.rotate(R.range(-0.6, 0.6)); g.fillStyle = R.pick(['#4a3024', '#3a3c40', '#5a2a20', '#2a3440']); g.fillRect(-90, -30, 180, 60); g.fillStyle = '#0c0c0e'; g.fillRect(-50, -22, 90, 20); g.restore(); }
  blob(g, lin(g, 0, H * 0.3, 0, H, '#4a6a48', '#2a402c', '#141c14'), [[-40, H + 40], [-20, H * 0.55], [W * 0.3, H * 0.38], [W * 0.75, H * 0.4], [W + 30, H * 0.6], [W + 40, H + 40]]);
  for (let i = 0; i < 25; i++) glowAt(g, R() * W, R.range(0.45, 1) * H, R.range(10, 40), 'rgba(110,60,30,.45)');
  line(g, 'rgba(200,220,200,.25)', 5, [[W * 0.25, H * 0.48], [W * 0.7, H * 0.47]]);
  for (let i = 0; i < 3; i++) { let x = R() * W, y = R() * H; for (let k = 0; k < 6; k++) { const p = [[x, y]]; let a = k; for (let j = 0; j < 6; j++) { a += R.range(-0.4, 0.4); p.push([p[j][0] + Math.cos(a) * 22, p[j][1] + Math.sin(a) * 22]); } line(g, 'rgba(220,220,210,.3)', 1.2, p); } }
  for (let i = 0; i < 30; i++) glowAt(g, R() * W, R() * H, R.range(30, 80), 'rgba(60,45,30,.25)'); vignette(g, W, H, 0.8, '0,0,0');
}
function blackout(g, W, H, s, R) {
  g.fillStyle = '#0b0b0d'; g.fillRect(0, 0, W, H);
  dabs(g, R, 0, 0, W, H, ['#1c1c20', '#050506', '#26262a'], 500, 60, 0.5, 0.3);
  for (let i = 0; i < 14; i++) { const x = R() * W, y = R() * H; line(g, 'rgba(150,170,210,.35)', R.range(0.6, 1.8), [[x, y], [x + R.range(10, 50), y + R.range(-6, 6)]]); }
  g.strokeStyle = '#2a2c30'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14); g.fillStyle = '#2a2c30'; for (let i = 1; i < 3; i++) g.fillRect(i * W / 3 - 6, 0, 12, H); g.fillRect(0, H / 2 - 6, W, 12);
}
function ink(g, W, H, s, R) {
  g.fillStyle = '#3a3428'; g.fillRect(0, 0, W, H); g.fillStyle = '#d8ccb0'; g.fillRect(W * 0.1, H * 0.1, W * 0.8, H * 0.78);
  g.save(); g.beginPath(); g.rect(W * 0.1, H * 0.1, W * 0.8, H * 0.78); g.clip();
  oval(g, 'rgba(170,50,30,.7)', W * 0.62, H * 0.28, W * 0.1);
  for (let k = 0; k < 3; k++) { const px = W * (0.35 + k * 0.17), py = H * (0.35 + k * 0.12); poly(g, lin(g, 0, py, 0, py + H * 0.25, `rgba(30,30,30,${0.35 + k * 0.2})`, 'rgba(30,30,30,0)'), [[px - W * 0.5, py + H * 0.3], [px - W * 0.1, py + 30], [px, py], [px + W * 0.12, py + 40], [px + W * 0.5, py + H * 0.3]]); }
  line(g, '#1a1a1a', 6, [[W * 0.1, H * 0.75], [W * 0.3, H * 0.7], [W * 0.45, H * 0.72], [W * 0.6, H * 0.66]]);
  for (let i = 0; i < 60; i++) { const x = W * R.range(0.25, 0.62), y = H * R.range(0.63, 0.7); line(g, 'rgba(20,30,20,.6)', 2, [[x, y], [x + R.range(-10, 10), y - 12]]); }
  g.restore(); g.fillStyle = '#1a100a'; g.fillRect(0, H - 14, W, 14); g.fillRect(0, 0, W, 8);
}
function mask(g, W, H, s, R) {
  // the masking unit over a row of bowling lanes
  g.fillStyle = lin(g, 0, 0, W, 0, '#2a1060', '#a02060', '#e06020', '#a02060', '#2a1060'); g.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { const x = R() * W, y = R() * H, r = R.range(6, 22); poly(g, `hsla(${R.range(160, 320)},90%,70%,.5)`, Array.from({ length: 8 }, (_, j) => [x + Math.cos(j * 0.785) * (j % 2 ? r * 0.3 : r), y + Math.sin(j * 0.785) * (j % 2 ? r * 0.3 : r)])); }
  const n = +s.text || 8; for (let i = 0; i < n; i++) { const x = (i + 0.5) * W / n; oval(g, '#f4ecd8', x, H / 2, H * 0.3); title(g, String(i + 1), x, H / 2 + 2, H * 0.4, H * 0.4, SANS, '#2a1060'); }
  g.strokeStyle = '#e8c060'; g.lineWidth = 5; g.strokeRect(2, 2, W, H - 4);
}
function menu(g, W, H, s, R) {
  g.fillStyle = '#f0e6cc'; g.fillRect(0, 0, W, H); g.fillStyle = '#a82018'; g.fillRect(0, 0, W, H * 0.24);
  const [head, ...rows] = s.text.split('\n'); title(g, head, W / 2, H * 0.12, W * 0.9, H * 0.16, SANS, '#fff4d8');
  rows.forEach((r, i) => { const [a, b] = r.split('|'), y = H * (0.34 + i * 0.62 / rows.length); g.font = `bold ${H * 0.5 / rows.length}px ${SANS}`; g.fillStyle = '#2a1a10'; g.textBaseline = 'middle'; g.textAlign = 'left'; g.fillText(a, W * 0.07, y); g.textAlign = 'right'; g.fillStyle = '#a82018'; g.fillText(b || '', W * 0.93, y); });
  g.strokeStyle = '#2a1a10'; g.lineWidth = 8; g.strokeRect(4, 4, W - 8, H - 8);
}
function chalk(g, W, H, s, R) {
  g.fillStyle = '#1e3a2c'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 25; i++) glowAt(g, R() * W, R() * H, R.range(30, 90), 'rgba(220,230,220,.07)');
  title(g, s.text, W / 2, H * 0.45, W * 0.86, H * 0.6, SERIF, 'rgba(240,244,236,.92)');
  line(g, 'rgba(240,244,236,.6)', 2, [[W * 0.2, H * 0.84], [W * 0.8, H * 0.83]]);
  g.strokeStyle = '#6a4424'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14);
}
function notice(g, W, H, s, R) {
  g.fillStyle = '#9a7448'; g.fillRect(0, 0, W, H); grain(g, W, H, R, 3000, 0.25);
  for (let i = 0; i < 12; i++) { g.save(); g.translate(W * (0.14 + (i % 4) * 0.24) + R.range(-10, 10), H * (0.2 + Math.floor(i / 4) * 0.3) + R.range(-8, 8)); g.rotate(R.range(-0.12, 0.12)); g.fillStyle = R.pick(['#f0ece0', '#f0e080', '#a8d0f0', '#f0b0c0', '#c0e8b0']); g.fillRect(-40, -45, 80, 90); g.fillStyle = 'rgba(40,40,60,.6)'; g.fillRect(-30, -35, 60, 10); for (let k = 0; k < 6; k++) g.fillRect(-30, -15 + k * 9, R.range(30, 60), 3); oval(g, '#c02020', 0, -40, 5); g.restore(); }
  g.strokeStyle = '#5a3a20'; g.lineWidth = 14; g.strokeRect(7, 7, W - 14, H - 14);
}
function stained(g, W, H, s, R) {
  const cols = ['#a01818', '#183a90', '#c89020', '#1c6a40', '#5a2080'];
  g.fillStyle = '#111'; g.fillRect(0, 0, W, H); g.save(); g.beginPath(); g.moveTo(0, H); g.lineTo(0, W / 2); g.arc(W / 2, W / 2, W / 2, Math.PI, 0); g.lineTo(W, H); g.clip();
  const n = 6, c = W / n; for (let i = 0; i < n; i++) for (let j = 0; j * c < H; j++) { g.fillStyle = (i === 0 || i === n - 1) ? cols[1] : R.pick(cols); g.fillRect(i * c + 3, j * c + 3, c - 6, c - 6); }
  oval(g, '#111', W / 2, W * 0.6, W * 0.3); for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(W / 2, W * 0.6); g.arc(W / 2, W * 0.6, W * 0.27, i * TAU / 8 + 0.06, (i + 1) * TAU / 8 - 0.06); g.fillStyle = cols[i % 3]; g.fill(); }
  g.fillStyle = rad(g, W / 2, H * 0.45, H * 0.6, 'rgba(255,240,200,.35)', 'rgba(0,0,0,.4)'); g.fillRect(0, 0, W, H); g.restore();
}
function corp(g, W, H, s, R) {
  g.fillStyle = lin(g, 0, 0, W, H, '#0c2a70', '#1a50b0'); g.fillRect(0, 0, W, H);
  for (let i = 0; i < 6; i++) poly(g, 'rgba(255,255,255,.06)', [[W * (0.4 + i * 0.12), H], [W * (0.7 + i * 0.12), 0], [W * (0.76 + i * 0.12), 0], [W * (0.46 + i * 0.12), H]]);
  const [a, b = ''] = s.text.split('\n'); title(g, a, W / 2, H * 0.42, W * 0.86, H * 0.3, SANS, '#fff'); title(g, b, W / 2, H * 0.7, W * 0.8, H * 0.14, SANS, '#a8c8ff');
  g.fillStyle = '#fff'; g.fillRect(W * 0.4, H * 0.58, W * 0.2, 3);
}

export const PAINTINGS = { egypt, fresco, painting, dragon, poster, photo, tv, thermal, sunset, wreck, blackout, ink, mask, menu, chalk, notice, stained, corp };
