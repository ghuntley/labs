// Pictures of act 4, painted in code. bake.mjs renders them to WebP.
import { rng } from '../../../games/dark-city/js/core/util.js';
import { SIGNS } from '../../../games/dark-city/js/acts/act4/signs.js';

const TAU = Math.PI * 2;
const cv = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return [c, c.getContext('2d')]; };
const lin = (x, x0, y0, x1, y1, ...cs) => { const g = x.createLinearGradient(x0, y0, x1, y1); cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), c)); return g; };
const rad = (x, cx, cy, r0, r1, ...cs) => { const g = x.createRadialGradient(cx, cy, r0, cx, cy, r1); cs.forEach((c, i) => g.addColorStop(i / (cs.length - 1), c)); return g; };
const poly = (x, pts, fill) => { x.beginPath(); pts.forEach((p, i) => (i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]))); x.closePath(); if (fill) { x.fillStyle = fill; x.fill(); } };
const ell = (x, cx, cy, rx, ry, fill, rot = 0) => { x.beginPath(); x.ellipse(cx, cy, rx, ry, rot, 0, TAU); if (fill) { x.fillStyle = fill; x.fill(); } };
const svg = (x, d, fill, stroke, w) => { const p = new Path2D(d); if (fill) { x.fillStyle = fill; x.fill(p); } if (stroke) { x.strokeStyle = stroke; x.lineWidth = w || 2; x.stroke(p); } return p; };
const text = (x, t, px, py, size, font, fill, o = {}) => {
  x.save(); x.translate(px, py); x.rotate(o.rot || 0); if (o.skew) x.transform(1, 0, o.skew, 1, 0, 0);
  x.font = `${o.weight || ''} ${size}px ${font}`; x.textAlign = o.align || 'center'; x.textBaseline = 'middle'; x.lineJoin = 'round';
  if (o.spacing) x.letterSpacing = o.spacing + 'px';
  if (o.max) { const w = x.measureText(t).width; if (w > o.max) x.scale(o.max / w, 1); }
  if (o.shadow) { x.fillStyle = o.shadow; x.strokeStyle = o.shadow; x.lineWidth = (o.w || 0) * 2; for (let i = 1; i <= (o.depth || 6); i++) { if (o.w) x.strokeText(t, i, i); x.fillText(t, i, i); } }
  if (o.stroke) { x.strokeStyle = o.stroke; x.lineWidth = (o.w || 4) * 2; x.strokeText(t, 0, 0); }
  x.fillStyle = fill; x.fillText(t, 0, 0); x.restore();
};

// Value noise for weathering.
function noise(seed) {
  const r = rng(seed), N = 256, T = new Float32Array(N * N); for (let i = 0; i < T.length; i++) T[i] = r();
  const f = (a, b) => { const i = Math.floor(a), j = Math.floor(b), u = a - i, v = b - j, s = u * u * (3 - 2 * u), t = v * v * (3 - 2 * v); const g = (p, q) => T[((q & 255) << 8) | (p & 255)]; return (g(i, j) * (1 - s) + g(i + 1, j) * s) * (1 - t) + (g(i, j + 1) * (1 - s) + g(i + 1, j + 1) * s) * t; };
  f.fbm = (a, b, o = 4) => { let s = 0, k = 0.5, n = 0; for (let i = 0; i < o; i++) { s += f(a, b) * k; n += k; a = a * 2.1 + 31; b = b * 2.1 + 17; k *= 0.5; } return s / n; };
  return f;
}
// Ages a printed sheet: grain, mottling, fading, creases.
function age(c, x, o = {}) {
  const W = c.width, H = c.height, im = x.getImageData(0, 0, W, H), d = im.data, n = noise(o.seed || 3), r = rng(o.seed || 3);
  const sc = 1 / (o.scale || W / 6), k = o.k ?? 1, fade = o.fade ?? 0.08, tint = o.tint || [236, 222, 190];
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const p = (j * W + i) * 4, m = n.fbm(i * sc, j * sc, 4), g = (r() - 0.5) * 16 * k;
    let v = 1 + (m - 0.5) * 0.35 * k;
    if (o.edge) { const e = Math.min(i, W - i, j, H - j) / (W * 0.08); v *= 1 - (1 - Math.min(1, e)) * 0.35 * (0.5 + m); }
    if (o.seams) { const [a, b] = o.seams, u = (i + 3 * Math.sin(j / 80)) / W * a, w = (j + 3 * Math.sin(i / 90)) / H * b; const du = Math.abs(u - Math.round(u)) * W / a, dw = Math.abs(w - Math.round(w)) * H / b; if (Math.round(u) > 0 && Math.round(u) < a) v *= 1 - 0.22 * Math.exp(-du / 1.5); if (Math.round(w) > 0 && Math.round(w) < b) v *= 1 - 0.18 * Math.exp(-dw / 1.5); v *= 0.97 + 0.05 * (((Math.floor(u) * 7 + Math.floor(w) * 13) % 5) / 4); }
    if (o.brick) { const bh = o.brick, row = Math.floor(j / bh), bx = (i + (row & 1) * bh * 1.4) % (bh * 2.8); if (j % bh < 1.6 || bx < 1.6) v *= 0.965; }
    const f = fade * (0.5 + m);
    for (let q = 0; q < 3; q++) d[p + q] = (d[p + q] * (1 - f) + tint[q] * f) * v + g;
  }
  x.putImageData(im, 0, 0);
}
// Short brush dabs that give flat fills a painted surface.
function dabs(x, W, H, n, r, cols, o = {}) {
  x.save(); x.lineCap = 'round';
  for (let i = 0; i < n; i++) {
    const px = (o.x0 || 0) + r() * ((o.x1 ?? W) - (o.x0 || 0)), py = (o.y0 || 0) + r() * ((o.y1 ?? H) - (o.y0 || 0)), L = (o.len || 40) * (0.4 + r()), a = (o.ang || 0) + (r() - 0.5) * (o.jit ?? 0.4);
    x.strokeStyle = r.pick(cols); x.globalAlpha = (o.a || 0.12) * r(); x.lineWidth = (o.w || 10) * (0.5 + r());
    x.beginPath(); x.moveTo(px, py); x.lineTo(px + Math.cos(a) * L, py + Math.sin(a) * L); x.stroke();
  }
  x.restore();
}
function cloud(x, cx, cy, s, r, lit = '#fffaf0', shade = '#b9d3e6') {
  const puffs = []; for (let i = 0; i < 9; i++) { const t = i / 8 - 0.5; puffs.push([cx + t * s * 2.2 + (r() - 0.5) * s * 0.2, cy - (1 - Math.abs(t) * 2) * s * 0.35 - r() * s * 0.15, s * (0.22 + (0.5 - Math.abs(t)) * 0.5 + r() * 0.1)]); }
  x.save(); x.beginPath(); x.rect(cx - s * 2, cy - s * 2, s * 4, s * 2 + s * 0.12); x.clip();
  for (const [a, b, q] of puffs) ell(x, a, b, q, q * 0.85, shade);
  for (const [a, b, q] of puffs) ell(x, a - q * 0.15, b - q * 0.2, q * 0.85, q * 0.7, lit);
  x.restore();
}

// ---------------------------------------------------------------- the poster on the last wall
function mural(x, W, H) {
  const r = rng(41);
  x.fillStyle = lin(x, 0, 0, 0, H * 0.8, '#2f7fc4', '#4f9fd8', '#8cc6e6', '#d6ebe6'); x.fillRect(0, 0, W, H);
  // rays of a sun behind the lettering
  x.save(); x.translate(W * 0.2, H * 0.62);
  for (let i = 0; i < 18; i++) { x.rotate(TAU / 18); poly(x, [[0, 0], [W * 1.2, -W * 0.07], [W * 1.2, W * 0.07]], 'rgba(255,250,225,.10)'); }
  x.restore();
  dabs(x, W, H, 1400, r, ['#ffffff', '#2a6fb0', '#7fc0e8'], { y1: H * 0.78, len: 90, w: 18, a: 0.08 });
  x.fillStyle = rad(x, W * 0.2, H * 0.62, 0, H * 0.45, 'rgba(255,240,190,.9)', 'rgba(255,230,170,.3)', 'rgba(255,230,170,0)'); x.fillRect(0, 0, W, H);
  ell(x, W * 0.2, H * 0.62, H * 0.11, H * 0.11, '#ffe9a0'); ell(x, W * 0.2, H * 0.62, H * 0.095, H * 0.095, '#fff6d0');
  cloud(x, W * 0.1, H * 0.42, 120, r); cloud(x, W * 0.5, H * 0.52, 150, r); cloud(x, W * 0.36, H * 0.66, 80, r); cloud(x, W * 0.62, H * 0.14, 90, r); cloud(x, W * 0.95, H * 0.55, 110, r);
  // gulls
  x.strokeStyle = '#f8f8f0'; x.lineWidth = 5; x.lineCap = 'round';
  for (const [a, b, s] of [[0.3, 0.47, 26], [0.35, 0.5, 18], [0.27, 0.52, 14], [0.6, 0.42, 22]]) { x.beginPath(); x.moveTo(a * W - s, b * H); x.quadraticCurveTo(a * W - s / 2, b * H - s * 0.6, a * W, b * H); x.quadraticCurveTo(a * W + s / 2, b * H - s * 0.6, a * W + s, b * H); x.stroke(); }
  // headland and lighthouse
  const hz = H * 0.76;
  svg(x, `M0 ${hz} L0 ${hz - 150} C 120 ${hz - 170} 200 ${hz - 120} 300 ${hz - 110} C 380 ${hz - 100} 420 ${hz - 40} 520 ${hz} Z`, '#5f8f6a');
  svg(x, `M0 ${hz} L0 ${hz - 90} C 150 ${hz - 100} 260 ${hz - 60} 420 ${hz} Z`, '#477a58');
  svg(x, `M300 ${hz - 108} C 380 ${hz - 100} 420 ${hz - 40} 520 ${hz} L 400 ${hz} C 380 ${hz - 40} 340 ${hz - 70} 300 ${hz - 108}Z`, '#c8a878');
  const lx = 290, ly = hz - 105;
  poly(x, [[lx - 22, ly], [lx + 22, ly], [lx + 13, ly - 150], [lx - 13, ly - 150]], '#fbf6ea');
  poly(x, [[lx + 6, ly], [lx + 22, ly], [lx + 13, ly - 150], [lx + 4, ly - 150]], '#c9d3d6');
  for (const t of [0.25, 0.6]) { const w0 = 22 - 9 * t, w1 = 22 - 9 * (t + 0.16); poly(x, [[lx - w0, ly - 150 * t], [lx + w0, ly - 150 * t], [lx + w1, ly - 150 * (t + 0.16)], [lx - w1, ly - 150 * (t + 0.16)]], '#d23a2a'); }
  x.fillStyle = '#2c3a48'; x.fillRect(lx - 20, ly - 158, 40, 8); x.fillStyle = '#ffd860'; x.fillRect(lx - 11, ly - 182, 22, 24); poly(x, [[lx - 16, ly - 182], [lx + 16, ly - 182], [lx, ly - 204]], '#d23a2a');
  for (let i = 0; i < 6; i++) { const hx = 40 + i * 38, hy = hz - 150 + i * 8; x.fillStyle = ['#f4e6c8', '#f0c0a0', '#e8f0f0'][i % 3]; x.fillRect(hx, hy - 22, 28, 26); poly(x, [[hx - 4, hy - 22], [hx + 32, hy - 22], [hx + 14, hy - 38]], '#c0503a'); }
  // sea
  x.fillStyle = lin(x, 0, hz, 0, H, '#1d6a9c', '#2f93b4', '#6cc4c4'); x.fillRect(0, hz, W, H - hz);
  dabs(x, W, H, 700, r, ['#ffffff', '#bfe8f0', '#175a88'], { y0: hz + 4, len: 50, w: 4, jit: 0.05, a: 0.5 });
  for (let i = 0; i < 40; i++) { const y = hz + 6 + i * 4; x.fillStyle = 'rgba(255,240,180,.7)'; x.fillRect(W * 0.2 - 60 + r() * 60 - i, y, 30 + r() * 60, 3); }
  // sailboats
  for (const [a, s] of [[0.36, 1], [0.52, 0.7], [0.6, 0.5]]) { const bx = a * W, by = hz + 30 * s; poly(x, [[bx - 40 * s, by], [bx + 40 * s, by], [bx + 28 * s, by + 12 * s], [bx - 30 * s, by + 12 * s]], '#7a3a28'); poly(x, [[bx, by - 4], [bx, by - 110 * s], [bx + 44 * s, by - 6]], '#fffaf0'); poly(x, [[bx - 6, by - 6], [bx - 6, by - 90 * s], [bx - 36 * s, by - 6]], '#f0e0c0'); }
  // pier
  x.fillStyle = '#6a4a34';
  poly(x, [[W * 0.42, hz + 40], [W, hz + 70], [W, hz + 92], [W * 0.42, hz + 46]], '#8a6040');
  for (let i = 0; i <= 24; i++) { const t = (i / 24) ** 1.5, px = W * 0.42 + t * W * 0.58, py = hz + 44 + t * 40; x.fillStyle = '#5a3c2a'; x.fillRect(px, py, 3 + t * 12, 20 + t * 90); x.fillRect(px, py - 8 - t * 30, 2 + t * 5, 8 + t * 30); }
  // sand and surf
  svg(x, `M0 ${H * 0.9} C ${W * 0.25} ${H * 0.84} ${W * 0.5} ${H * 0.95} ${W} ${H * 0.88} L ${W} ${H} L 0 ${H} Z`, '#f6fbf6');
  svg(x, `M0 ${H * 0.915} C ${W * 0.25} ${H * 0.86} ${W * 0.5} ${H * 0.965} ${W} ${H * 0.9} L ${W} ${H} L 0 ${H} Z`, lin(x, 0, H * 0.88, 0, H, '#f2d9a0', '#d8b070'));
  dabs(x, W, H, 300, r, ['#c89a58', '#fff0c8'], { y0: H * 0.93, len: 30, w: 5, a: 0.4 });
  // parasols on the left
  for (const [a, b, s, c1] of [[0.08, 0.93, 1.1, '#d8402c'], [0.24, 0.9, 0.8, '#2f8a6a']]) {
    x.save(); x.translate(a * W, b * H); x.scale(s, s); x.rotate(-0.12);
    x.fillStyle = '#6a4a30'; x.fillRect(-3, -150, 6, 170);
    for (let i = 0; i < 6; i++) { const u0 = -1 + i / 3, u1 = u0 + 1 / 3; svg(x, `M0 -200 Q ${u0 * 90} -195 ${u0 * 120} -130 Q ${(u0 + u1) * 60} -118 ${u1 * 120} -130 Q ${u1 * 90} -195 0 -200Z`, i % 2 ? '#fbf2dc' : c1); }
    x.restore();
  }
  bather(x, W * 0.83, H * 1.02, 1.0);
  // lettering
  text(x, 'Greetings from', W * 0.27, H * 0.1, 74, 'Script', '#fff8e6', { rot: -0.1, shadow: '#1c4f86', depth: 4 });
  text(x, 'Shell Beach', W * 0.33, H * 0.27, 240, 'Script', '#d8322a', { rot: -0.1, stroke: '#fff4dc', w: 9, shadow: '#1a3f70', depth: 12, max: W * 0.56 });
  text(x, 'SUN  ·  SAND  ·  SURF', W * 0.37, H * 0.415, 44, 'Geo', '#1c4f86', { rot: -0.1, spacing: 10, weight: 600 });
  age(x.canvas, x, { seed: 7, k: 0.9, fade: 0.1, seams: [6, 3], brick: 22, edge: true });
}

// A holidaymaker in the flat manner of a lithographed travel poster, seen from behind, waving to the sea.
function bather(x, cx, cy, s) {
  x.save(); x.translate(cx, cy); x.scale(s, s); x.lineCap = x.lineJoin = 'round';
  const skin = '#eab48a', skinD = '#cf8f68', hair = '#e2ae44', hairD = '#b07a26', hairL = '#f6d67c';
  // parasol resting on the shoulder
  x.save(); x.translate(-70, -520); x.rotate(-0.5);
  x.fillStyle = '#7a5232'; x.fillRect(-6, -330, 12, 470);
  const R = 250, top = -470, rim = -320, N = 8, px = i => -R * Math.cos(i / N * Math.PI);
  ell(x, 0, rim, R, 34, '#a82c20');
  for (let i = 0; i < N; i++) {
    const a = px(i), b = px(i + 1), ya = rim + 34 * Math.sin(i / N * Math.PI), yb = rim + 34 * Math.sin((i + 1) / N * Math.PI);
    svg(x, `M0 ${top} C ${a * 0.75} ${top + 10} ${a} ${rim - 90} ${a} ${ya} Q ${(a + b) / 2} ${(ya + yb) / 2 - 22} ${b} ${yb} C ${b} ${rim - 90} ${b * 0.75} ${top + 10} 0 ${top}Z`, i % 2 ? '#fbf0d8' : '#e0482e');
    if (i > 4) svg(x, `M0 ${top} C ${a * 0.75} ${top + 10} ${a} ${rim - 90} ${a} ${ya} Q ${(a + b) / 2} ${(ya + yb) / 2 - 22} ${b} ${yb} C ${b} ${rim - 90} ${b * 0.75} ${top + 10} 0 ${top}Z`, `rgba(90,40,40,${(i - 4) * 0.08})`);
  }
  ell(x, 0, top - 6, 10, 14, '#7a5232');
  x.restore();
  // raised arm, waving
  svg(x, 'M80 -575 C 160 -610 215 -690 240 -790 L 276 -782 C 262 -660 210 -560 120 -495 Z', skin);
  svg(x, 'M120 -495 C 210 -560 262 -660 276 -782 L 266 -784 C 244 -670 195 -580 112 -525 Z', skinD);
  svg(x, 'M240 -785 C 228 -830 240 -868 258 -878 C 286 -882 296 -848 278 -778 Z', skin);
  for (let i = 0; i < 4; i++) svg(x, `M${246 + i * 11} -858 L ${236 + i * 17} ${-908 + Math.abs(i - 1.5) * 10}`, null, skin, 12);
  svg(x, 'M240 -810 L 214 -840', null, skin, 13);
  // other arm holding the parasol
  svg(x, 'M-100 -570 C -160 -530 -185 -450 -178 -395 C -140 -385 -80 -430 -30 -480 L -50 -505 C -90 -475 -120 -455 -140 -448 C -132 -485 -112 -515 -85 -535 Z', skinD);
  // neck and shoulders
  svg(x, 'M-30 -700 L 30 -700 C 32 -640 40 -608 108 -585 C 138 -562 138 -520 120 -480 L -120 -480 C -138 -520 -138 -562 -108 -585 C -40 -608 -32 -640 -30 -700Z', skin);
  svg(x, 'M10 -700 L 30 -700 C 32 -640 40 -608 108 -585 C 138 -562 138 -520 120 -480 L 60 -480 C 70 -560 20 -600 10 -700Z', skinD);
  // summer dress with polka dots
  const dress = 'M-120 -520 C -60 -500 60 -500 122 -520 C 130 -440 96 -360 88 -300 C 150 -200 210 -100 250 20 L -250 20 C -210 -100 -150 -200 -88 -300 C -96 -360 -130 -440 -120 -520Z';
  svg(x, 'M-84 -510 L -78 -598', null, '#fbf3e2', 22); svg(x, 'M86 -510 L 80 -598', null, '#fbf3e2', 22);
  const p = svg(x, dress, '#fbf3e2');
  x.save(); x.clip(p);
  for (let j = 0; j < 12; j++) for (let i = -6; i < 7; i++) ell(x, i * 62 + (j % 2) * 31, -500 + j * 50, 15, 15, '#d8322a');
  svg(x, 'M60 -540 C 90 -440 50 -360 50 -300 C 110 -200 150 -100 170 30 L 300 30 L 300 -540Z', 'rgba(120,70,60,.28)');
  for (const f of [-120, -40, 50, 130]) svg(x, `M${f * 0.4} -290 Q ${f * 0.8} -150 ${f * 1.3} 20`, null, 'rgba(120,70,60,.25)', 10);
  x.restore();
  svg(x, 'M-92 -318 C -40 -306 40 -306 92 -318 L 96 -284 C 40 -272 -40 -272 -96 -284Z', '#d8322a');
  svg(x, 'M0 -296 C -70 -350 -90 -270 0 -290 C 70 -350 90 -270 0 -290Z', '#b8241e'); svg(x, 'M0 -292 L -30 -200 M0 -292 L 34 -210', null, '#b8241e', 16);
  // cheek turned a little toward the sea
  svg(x, 'M-60 -800 C -84 -780 -86 -755 -94 -742 C -88 -736 -86 -732 -86 -726 C -84 -704 -66 -692 -40 -694 L 40 -700 L 40 -820Z', skin);
  svg(x, 'M-88 -716 Q -82 -713 -76 -716', null, '#c0403a', 5);
  // hair beneath a wide straw hat
  svg(x, 'M-70 -800 C -80 -760 -70 -720 -50 -700 C -20 -684 30 -684 60 -700 C 85 -720 90 -760 80 -800Z', hair);
  svg(x, 'M30 -800 C 50 -760 45 -720 20 -686 C 40 -690 55 -695 60 -700 C 85 -720 90 -760 80 -800Z', hairD);
  for (let i = 0; i < 5; i++) { const a = -46 + i * 26, b = -704 + Math.sin(i / 4 * Math.PI) * 12; ell(x, a, b, 20, 18, i > 2 ? hairD : hair); x.strokeStyle = i > 2 ? hair : hairL; x.lineWidth = 5; x.beginPath(); x.arc(a, b, 10, 3.2, 5.6); x.stroke(); }
  x.save(); x.translate(8, -810); x.rotate(0.12);
  ell(x, 0, 8, 190, 52, '#c8a060'); ell(x, 0, 0, 190, 50, '#ecd29a');
  x.strokeStyle = 'rgba(160,120,60,.45)'; x.lineWidth = 3; for (let i = 1; i < 5; i++) { ell(x, 0, 0, 190 - i * 22, 50 - i * 6); x.stroke(); }
  svg(x, 'M-85 0 C -90 -110 90 -110 85 0 C 50 22 -50 22 -85 0Z', '#f2dcaa');
  svg(x, 'M20 -80 C 60 -70 88 -50 85 0 C 70 10 55 14 40 16 C 55 -20 50 -60 20 -80Z', 'rgba(160,110,50,.35)');
  svg(x, 'M-86 -22 C -50 0 50 0 86 -22 L 86 2 C 50 24 -50 24 -86 2Z', '#d8322a');
  svg(x, 'M-40 10 C -80 60 -60 110 -100 150 L -78 156 C -40 110 -55 60 -25 14Z', '#d8322a');
  svg(x, 'M-30 12 C -40 70 -10 100 -40 140 L -20 142 C 8 100 -20 70 -15 14Z', '#b8241e');
  x.restore();
  x.restore();
}

// ---------------------------------------------------------------- nebula
function nebula(x, W, H) {
  const n = noise(19), im = x.createImageData(W, H), d = im.data;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const u = i / W, v = j / H, a = (u - 0.5) * 1.8, b = v - 0.5;
    const along = a * 0.8 + b * 0.6, across = -a * 0.6 + b * 0.8;
    const w1 = n.fbm(u * 4, v * 2.4, 5), w2 = n.fbm(u * 7 + w1 * 2, v * 4 + w1 * 2, 5);
    const band = Math.exp(-((across + (w1 - 0.5) * 0.5) ** 2) / 0.03) * Math.exp(-(along ** 2) / 0.5);
    const dust = Math.max(0, n.fbm(u * 9 + 40, v * 5 + 9, 5) - 0.45) * 3;
    let k = band * Math.max(0, w2 - 0.25) * 2.4 * Math.max(0, 1 - dust);
    const edge = Math.min(1, Math.min(u, 1 - u, v, 1 - v) * 6); k *= edge;
    const hue = n.fbm(u * 3 + 70, v * 2 + 70, 3), p = (j * W + i) * 4;
    d[p] = 255 * Math.min(1, k * (0.25 + hue * 0.5) + k * k * 0.3); d[p + 1] = 255 * Math.min(1, k * (0.55 + (1 - hue) * 0.4) + k * k * 0.2); d[p + 2] = 255 * Math.min(1, k * 1.0 + k * k * 0.2); d[p + 3] = 255;
  }
  x.putImageData(im, 0, 0);
  const r = rng(5);
  for (let i = 0; i < 2500; i++) {
    const px = r() * W, py = r() * H, e = Math.min(1, Math.min(px / W, 1 - px / W, py / H, 1 - py / H) * 6), b = r() ** 5;
    x.fillStyle = `rgba(${200 + r() * 55},${210 + r() * 45},255,${(0.2 + b) * e})`; const s = 0.8 + b * 2.2; x.fillRect(px, py, s, s);
    if (b > 0.8) { x.fillStyle = rad(x, px, py, 0, 10, `rgba(200,220,255,${0.5 * e})`, 'rgba(200,220,255,0)'); x.fillRect(px - 10, py - 10, 20, 20); }
  }
}

// ---------------------------------------------------------------- a child's drawings
function crayon(x, r) {
  const C = {
    line(pts, col, w = 6, passes = 3) {
      x.strokeStyle = col; x.lineCap = x.lineJoin = 'round';
      for (let k = 0; k < passes; k++) {
        x.globalAlpha = 0.7; x.lineWidth = w * (0.6 + r() * 0.6); x.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const [a, b] = pts[i];
          if (!i) { x.moveTo(a + (r() - 0.5) * 6, b + (r() - 0.5) * 6); continue; }
          const [c, d] = pts[i - 1], n = Math.max(1, Math.round(Math.hypot(a - c, b - d) / 30));
          for (let s = 1; s <= n; s++) x.lineTo(c + (a - c) * s / n + (r() - 0.5) * 7, d + (b - d) * s / n + (r() - 0.5) * 7);
        }
        x.stroke();
      }
      x.globalAlpha = 1;
    },
    fill(pts, col, gap = 9, ang = 0.8) {
      x.save(); poly(x, pts); x.clip();
      const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]), cx = (Math.min(...xs) + Math.max(...xs)) / 2, cy = (Math.min(...ys) + Math.max(...ys)) / 2, R = Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) / 2 + 10;
      x.translate(cx, cy); x.rotate(ang); x.strokeStyle = col; x.lineWidth = gap * 1.1; x.globalAlpha = 0.7; x.lineJoin = 'round';
      x.beginPath(); let s = 1; for (let t = -R; t < R; t += gap) { x.lineTo(s * R * (0.9 + r() * 0.2), t + (r() - 0.5) * 6); s = -s; } x.stroke();
      x.globalAlpha = 0.4; x.lineWidth = gap * 2; x.stroke();
      x.restore();
    },
    shape(pts, col, edge = col, gap) { C.fill(pts, col, gap); C.line([...pts, pts[0]], edge, 5); },
    rect(a, b, w, h, col, edge) { C.shape([[a, b], [a + w, b], [a + w, b + h], [a, b + h]], col, edge); },
    circ(cx, cy, R, col, edge, n = 20) { C.shape(Array.from({ length: n }, (_, i) => [cx + Math.cos(i / n * TAU) * R, cy + Math.sin(i / n * TAU) * R]), col, edge); },
    sun(cx, cy, R) { C.circ(cx, cy, R, '#f0b020', '#e08a10'); for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; C.line([[cx + Math.cos(a) * R * 1.25, cy + Math.sin(a) * R * 1.25], [cx + Math.cos(a) * R * 1.8, cy + Math.sin(a) * R * 1.8]], '#e8a010', 6, 2); } },
    kid(cx, cy, s, col, hair = '#5a3a20', o = {}) {
      C.line([[cx - s * 0.1, cy - s * 0.3], [cx - s * 0.14, cy]], '#333', 7); C.line([[cx + s * 0.1, cy - s * 0.3], [cx + s * 0.14, cy]], '#333', 7);
      if (o.dress) C.shape([[cx, cy - s * 0.75], [cx + s * 0.25, cy - s * 0.25], [cx - s * 0.25, cy - s * 0.25]], col); else C.rect(cx - s * 0.15, cy - s * 0.72, s * 0.3, s * 0.42, col);
      C.line([[cx - s * 0.12, cy - s * 0.65], [cx - s * 0.35, cy - s * (o.up ? 0.9 : 0.45)]], '#c88a60', 6); C.line([[cx + s * 0.12, cy - s * 0.65], [cx + s * 0.35, cy - s * (o.up || o.wave ? 0.9 : 0.45)]], '#c88a60', 6);
      if (o.hat) ell(x, cx, cy - s * 0.86, s * 0.14, s * 0.14, '#f4f0e8'); C.circ(cx, cy - s * 0.86, s * 0.14, o.hat ? '#e8e8e8' : '#eab890', '#a86a48');
      if (o.hat) { C.rect(cx - s * 0.2, cy - s * 0.98, s * 0.4, s * 0.04, '#222'); C.rect(cx - s * 0.11, cy - s * 1.1, s * 0.22, s * 0.12, '#222'); }
      else C.line([[cx - s * 0.14, cy - s * 0.9], [cx - s * 0.05, cy - s * 1.02], [cx + s * 0.08, cy - s * 1.0], [cx + s * 0.15, cy - s * 0.9]], hair, 10);
      ell(x, cx - s * 0.05, cy - s * 0.88, 4, 4, '#222'); ell(x, cx + s * 0.05, cy - s * 0.88, 4, 4, '#222');
      if (o.specs) { x.strokeStyle = '#222'; x.lineWidth = 3; ell(x, cx - s * 0.05, cy - s * 0.88, s * 0.045, s * 0.045); x.stroke(); ell(x, cx + s * 0.05, cy - s * 0.88, s * 0.045, s * 0.045); x.stroke(); }
      x.strokeStyle = '#a33'; x.lineWidth = 4; x.beginPath(); if (o.sad) x.arc(cx, cy - s * 0.76, s * 0.05, 3.6, 5.8); else x.arc(cx, cy - s * 0.85, s * 0.06, 0.4, 2.7); x.stroke();
    },
    house(a, b, w, h, col, roof) { C.rect(a, b - h, w, h, col, '#6a5040'); C.shape([[a - 20, b - h], [a + w / 2, b - h - w * 0.45], [a + w + 20, b - h]], roof, '#6a3020'); C.rect(a + w * 0.4, b - h * 0.55, w * 0.2, h * 0.55, '#7a4a2a'); for (const t of [0.1, 0.7]) { C.rect(a + w * t, b - h * 0.8, w * 0.2, h * 0.3, '#f0e080', '#555'); C.line([[a + w * (t + 0.1), b - h * 0.8], [a + w * (t + 0.1), b - h * 0.5]], '#555', 3, 1); } },
    waves(y0, y1, W, col = '#2a6ac0') { for (let y = y0; y < y1; y += 26) { const p = []; for (let i = 0; i <= 40; i++) p.push([40 + i * (W - 80) / 40, y + Math.sin(i * 1.3 + y) * 8]); C.line(p, col, 6, 2); } },
    spiral(cx, cy, R, col, turns = 4, w = 6) { const p = []; for (let i = 0; i <= 120; i++) { const t = i / 120, a = t * turns * TAU; p.push([cx + Math.cos(a) * R * t, cy + Math.sin(a) * R * t]); } C.line(p, col, w, 2); },
    word(t, px, py, s, col, rot = 0) { x.save(); x.translate(px, py); x.rotate(rot); x.font = `${s}px Hand`; x.textAlign = 'center'; x.textBaseline = 'middle'; let o = -x.measureText(t).width / 2; for (const ch of t) { const w = x.measureText(ch).width; x.fillStyle = col; x.globalAlpha = 0.8; x.fillText(ch, o + w / 2, (r() - 0.5) * s * 0.15); o += w * 1.05; } x.restore(); },
  };
  return C;
}
function page(x, W, H, r, draw) {
  x.fillStyle = '#e9e0c8'; x.fillRect(0, 0, W, H);
  const [c, y] = cv(W, H); draw(crayon(y, r), y);
  // tooth of the paper breaking up the wax
  const im = y.getImageData(0, 0, W, H), d = im.data, n = noise(8);
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = (j * W + i) * 4 + 3; if (d[p]) d[p] *= Math.min(1, Math.max(0.15, (n(i * 0.5, j * 0.35) * 0.7 + r() * 0.5) * 1.5 - 0.2)); }
  y.putImageData(im, 0, 0); x.drawImage(c, 0, 0);
  x.fillStyle = lin(x, 0, 0, 60, 0, 'rgba(80,60,30,.35)', 'rgba(80,60,30,0)'); x.fillRect(0, 0, 60, H);
  age(x.canvas, x, { seed: 11, k: 0.6, fade: 0.05, edge: true });
}
const guides = [
  (C, y, W, H) => {
    C.fill([[30, 30], [W - 30, 30], [W - 30, 420], [30, 420]], '#6aa8e0', 16, 0.3);
    C.sun(640, 270, 55); C.word('SHELL BEACH', 380, 100, 90, '#d03a2a', -0.04);
    C.fill([[30, 480], [W - 30, 480], [W - 30, 700], [30, 700]], '#4a8ad0', 14, 0.1); C.waves(490, 690, W);
    C.fill([[30, 700], [W - 30, 680], [W - 30, H - 30], [30, H - 30]], '#e0b860', 14, 0.2);
    C.house(90, 470, 240, 150, '#8ac0c8', '#c0483a');
    C.fill([[30, 470], [W - 30, 470], [W - 30, 490], [30, 490]], '#5aa050', 8);
    for (let i = 0; i < 7; i++) C.line([[420 + i * 50, 560], [420 + i * 50, 660]], '#6a4a2a', 9);
    C.rect(400, 545, 360, 20, '#8a5a30');
    C.kid(220, 960, 230, '#d04a3a', '#5a3a20', { up: true }); C.kid(420, 960, 300, '#4a6aa0', '#333', { wave: true }); C.kid(610, 960, 280, '#c05a90', '#c89030', { dress: true });
    C.word('MY HOUSE', 210, 180, 44, '#333', 0.04);
  },
  (C, y, W, H) => {
    C.fill([[30, 30], [W - 30, 30], [W - 30, 560], [30, 560]], '#7ab0e0', 16, 0.4); C.sun(150, 150, 55);
    C.fill([[30, 560], [W - 30, 560], [W - 30, 800], [30, 800]], '#3a7ac0', 14, 0.1); C.waves(580, 790, W);
    C.shape([[380, 600], [480, 470], [W - 30, 450], [W - 30, 640]], '#5a9a50', '#3a6a30');
    C.shape([[560, 470], [660, 470], [640, 200], [580, 200]], '#f4f0e8', '#555');
    for (const t of [260, 360]) C.shape([[575, t], [645, t], [650, t + 45], [570, t + 45]], '#d03a2a');
    C.rect(580, 160, 60, 40, '#f0d040', '#555'); C.shape([[570, 160], [610, 115], [650, 160]], '#d03a2a');
    C.line([[570, 180], [380, 130]], '#e8c020', 6); C.line([[570, 185], [380, 230]], '#e8c020', 6);
    C.shape([[120, 680], [340, 680], [300, 740], [160, 740]], '#8a5a30'); C.line([[230, 680], [230, 480]], '#555', 6); C.shape([[236, 490], [236, 660], [330, 660]], '#f4f0e8', '#777');
    C.fill([[30, 800], [W - 30, 800], [W - 30, H - 30], [30, H - 30]], '#e0b860', 14, 0.2);
    C.kid(560, 1010, 330, '#6a8a4a', '#888', { wave: true }); C.kid(330, 1010, 220, '#d04a3a', '#5a3a20', { up: true });
    C.circ(140, 930, 40, '#e04a3a', '#a02a20');
    C.word('UNCLE KARL', 560, 560, 52, '#fff', -0.06);
  },
  (C, y, W, H) => {
    C.fill([[30, 30], [W - 30, 30], [W - 30, 640], [30, 640]], '#2a2a48', 10, 0.5);
    C.house(200, 600, 340, 220, '#6a5a58', '#3a2a2a');
    for (let i = 0; i < 9; i++) { const fx = 190 + i * 45, fh = 120 + ((i * 37) % 5) * 40; C.shape([[fx - 30, 420 + (i % 2) * 60], [fx + (i % 3 - 1) * 20, 400 - fh], [fx + 30, 420 + (i % 2) * 60]], i % 2 ? '#f08a20' : '#e0401a'); }
    for (let i = 0; i < 6; i++) C.spiral(260 + i * 60, 150 - (i % 2) * 40, 40, '#888', 2, 6);
    C.fill([[30, 640], [W - 30, 640], [W - 30, H - 30], [30, H - 30]], '#4a6a40', 14, 0.2);
    C.kid(170, 990, 220, '#d04a3a', '#5a3a20', { sad: true }); C.kid(330, 990, 300, '#8a6a30', '#aaa', { specs: true });
    C.rect(285, 680, 90, 22, '#c02a20');
    C.spiral(600, 840, 130, '#111', 5, 9);
    C.kid(660, 630, 200, '#151515', '#000', { hat: true, sad: true });
  },
  (C, y, W, H) => {
    C.fill([[30, 30], [W - 30, 30], [W - 30, H - 30], [30, H - 30]], '#30304a', 12, 0.6);
    C.spiral(400, 430, 240, '#e8e0d0', 6, 8);
    for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; C.line([[400 + Math.cos(a) * 260, 430 + Math.sin(a) * 260], [400 + Math.cos(a) * 295, 430 + Math.sin(a) * 295]], '#e8e0d0', 8, 2); }
    for (let i = 0; i < 5; i++) C.kid(120 + i * 140, 1000, 230, '#101010', '#000', { hat: true, sad: true });
    C.word('NEVER TALK TO STRANGERS', 390, 70, 46, '#e8e0d0', 0.02);
  },
];

// ---------------------------------------------------------------- film posters
function silhouette(x, cx, cy, s, col, woman) {
  x.save(); x.translate(cx, cy); x.scale(s / 500, s / 500);
  if (woman) {
    svg(x, 'M-30 -440 C -50 -400 -45 -360 -50 -340 C -80 -330 -85 -300 -70 -250 L -40 -190 C -70 -120 -90 -60 -100 0 L 100 0 C 90 -60 70 -120 40 -190 L 70 -250 C 85 -300 80 -330 50 -340 C 45 -360 50 -400 30 -440 C 15 -470 -15 -470 -30 -440Z', col);
  } else {
    svg(x, 'M-75 -430 L 75 -430 L 70 -440 L 40 -445 L 34 -500 C 10 -508 -10 -508 -34 -500 L -40 -445 L -70 -440Z', col);
    svg(x, 'M-30 -432 C -32 -400 -25 -390 -20 -380 C -60 -372 -100 -360 -108 -330 L -120 -180 L -95 -175 L -100 -60 L -50 -60 L -45 0 L -10 0 L 0 -60 L 10 0 L 45 0 L 50 -60 L 100 -60 L 95 -175 L 120 -180 L 108 -330 C 100 -360 60 -372 20 -380 C 25 -390 32 -400 30 -432Z', col);
  }
  x.restore();
}
function spiral(x, cx, cy, R, turns, col, w) { x.strokeStyle = col; x.lineWidth = w; x.lineCap = 'round'; x.beginPath(); for (let i = 0; i <= 300; i++) { const t = i / 300, a = t * turns * TAU; x.lineTo(cx + Math.cos(a) * R * t, cy + Math.sin(a) * R * t); } x.stroke(); }
function poster1(x, W, H) {
  const r = rng(3);
  x.fillStyle = lin(x, 0, 0, 0, H, '#0c1420', '#1c3040', '#3a4a40'); x.fillRect(0, 0, W, H);
  ell(x, W * 0.62, H * 0.42, 190, 190, '#e8d8a0'); x.fillStyle = rad(x, W * 0.62, H * 0.42, 150, 420, 'rgba(232,216,160,.5)', 'rgba(232,216,160,0)'); x.fillRect(0, 0, W, H);
  for (let i = 0; i < 12; i++) { const bx = i * 70 - 20, bh = 150 + r() * 300, sk = (r() - 0.5) * 60; poly(x, [[bx, H * 0.85], [bx + sk, H * 0.85 - bh], [bx + 80 + sk, H * 0.85 - bh - 30], [bx + 80, H * 0.85]], '#0a0e14'); for (let k = 0; k < 8; k++) { x.fillStyle = '#e0b050'; x.fillRect(bx + 15 + r() * 50 + sk * 0.5, H * 0.85 - r() * bh * 0.9, 8, 12); } }
  x.fillStyle = '#0a0e14'; x.fillRect(0, H * 0.84, W, H);
  poly(x, [[W * 0.3, H * 0.86], [W * 0.4, H * 0.86], [W * 1.1, H * 1.0], [W * 0.7, H]], '#000');
  silhouette(x, W * 0.36, H * 0.87, 560, '#05070a'); silhouette(x, W * 0.62, H * 0.87, 470, '#8a1a18', true);
  text(x, 'THE LONG', W / 2, 110, 150, 'Tall', '#e8c060', { shadow: '#000', depth: 6, spacing: 8 });
  text(x, 'NIGHT', W / 2, 250, 210, 'Tall', '#d8402a', { shadow: '#000', depth: 8, spacing: 16 });
  text(x, 'NOBODY LEAVES BEFORE MORNING', W / 2, H - 110, 40, 'Tall', '#e8d8a0', { spacing: 4 });
  text(x, 'A MERIDIAN PICTURE', W / 2, H - 60, 26, 'Geo', '#a89870', { spacing: 6, weight: 600 });
  age(x.canvas, x, { seed: 2, k: 0.8, fade: 0.08, seams: [2, 3], edge: true });
}
function poster2(x, W, H) {
  x.fillStyle = lin(x, 0, 0, W, H, '#6a1418', '#3a0c14', '#14080c'); x.fillRect(0, 0, W, H);
  x.save(); x.translate(W / 2, H * 0.5); for (let i = 0; i < 24; i++) { x.rotate(TAU / 24); poly(x, [[0, 0], [1200, -60], [1200, 60]], 'rgba(240,190,110,.08)'); } x.restore();
  spiral(x, W / 2, H * 0.46, 300, 6, 'rgba(240,200,120,.75)', 14);
  // open book
  const by = H * 0.7;
  svg(x, `M${W / 2} ${by} C ${W / 2 - 100} ${by - 60} ${W / 2 - 220} ${by - 50} ${W / 2 - 280} ${by - 20} L ${W / 2 - 300} ${by + 90} C ${W / 2 - 200} ${by + 60} ${W / 2 - 80} ${by + 70} ${W / 2} ${by + 120}Z`, '#efe2c0');
  svg(x, `M${W / 2} ${by} C ${W / 2 + 100} ${by - 60} ${W / 2 + 220} ${by - 50} ${W / 2 + 280} ${by - 20} L ${W / 2 + 300} ${by + 90} C ${W / 2 + 200} ${by + 60} ${W / 2 + 80} ${by + 70} ${W / 2} ${by + 120}Z`, '#d8c8a0');
  x.strokeStyle = 'rgba(80,60,40,.5)'; x.lineWidth = 3; for (let i = 0; i < 7; i++) for (const s of [-1, 1]) { x.beginPath(); x.moveTo(W / 2 + s * 30, by + 15 + i * 12); x.quadraticCurveTo(W / 2 + s * 140, by - 30 + i * 12, W / 2 + s * 260, by - 5 + i * 12); x.stroke(); }
  silhouette(x, W / 2, by + 10, 380, '#0c0608', true);
  text(x, 'BOOK OF', W / 2, 100, 90, 'Deco', '#f0d090', { shadow: '#000', depth: 5, spacing: 10 });
  text(x, 'DREAMS', W / 2, 215, 150, 'Deco', '#f0d090', { shadow: '#000', depth: 7, max: W * 0.9 });
  text(x, 'EVERY PAGE A LIFE YOU NEVER LIVED', W / 2, H - 110, 38, 'Tall', '#f0d090', { spacing: 3 });
  text(x, 'HALCYON FILMS', W / 2, H - 60, 26, 'Geo', '#c0a070', { spacing: 8, weight: 600 });
  age(x.canvas, x, { seed: 4, k: 0.8, fade: 0.08, seams: [2, 3], edge: true });
}

// ---------------------------------------------------------------- the map that stops short of the sea
function citymap(x, W, H) {
  const r = rng(77);
  x.fillStyle = '#ddd2b4'; x.fillRect(0, 0, W, H);
  const cx = W * 0.47, cy = H * 0.52, R = H * 0.43;
  x.save(); x.beginPath(); for (let i = 0; i <= 60; i++) { const a = i / 60 * TAU, q = R * (1 + 0.08 * Math.sin(a * 3) + 0.05 * Math.sin(a * 7)); x.lineTo(cx + Math.cos(a) * q * 1.25, cy + Math.sin(a) * q); } x.closePath(); x.fillStyle = '#e8dcc0'; x.fill(); x.clip();
  for (let d = 0; d < 14; d++) {
    x.save(); x.translate(cx + (r() - 0.5) * R * 2.4, cy + (r() - 0.5) * R * 1.8); x.rotate(r() * 1.5);
    for (let i = -8; i < 8; i++) for (let j = -6; j < 6; j++) { if (Math.hypot(i, j * 1.3) > 8) continue; x.fillStyle = r() < 0.06 ? '#a8b888' : r.pick(['#d8c4a0', '#dccaa8', '#d0bc98', '#e0c8a0']); x.fillRect(i * 34 + 3, j * 24 + 3, 28, 18); }
    x.restore();
  }
  x.lineCap = 'round';
  for (let i = 0; i < 9; i++) { const a = i / 9 * TAU + r() * 0.3; x.beginPath(); x.moveTo(cx, cy); x.quadraticCurveTo(cx + Math.cos(a + 0.3) * R * 0.6, cy + Math.sin(a + 0.3) * R * 0.5, cx + Math.cos(a) * R * 1.4, cy + Math.sin(a) * R * 1.1); x.strokeStyle = '#8a5a40'; x.lineWidth = 11; x.stroke(); x.strokeStyle = '#e8b860'; x.lineWidth = 7; x.stroke(); }
  for (const q of [0.35, 0.7]) { x.beginPath(); x.ellipse(cx, cy, R * q * 1.25, R * q, 0.1, 0, TAU); x.strokeStyle = '#8a5a40'; x.lineWidth = 9; x.stroke(); x.strokeStyle = '#f0d890'; x.lineWidth = 5; x.stroke(); }
  x.beginPath(); x.moveTo(cx - R * 1.4, cy - 100); x.bezierCurveTo(cx - 200, cy + 200, cx + 100, cy - 250, cx + R * 1.4, cy + 120); x.strokeStyle = '#7a9aa8'; x.lineWidth = 22; x.stroke();
  x.setLineDash([12, 8]); x.strokeStyle = '#333'; x.lineWidth = 4; spiral(x, cx, cy, R * 0.9, 3, '#444', 3); x.setLineDash([]);
  ['OLD TOWN', 'CANAL WARD', 'MARKET', 'NORTH GATE', 'THE HEIGHTS', 'FOUNDRY', 'EAST END', 'CENTRAL'].forEach((t, i) => { const a = i / 7 * TAU; text(x, t, i === 7 ? cx : cx + Math.cos(a) * R * 0.75, i === 7 ? cy + 30 : cy + Math.sin(a) * R * 0.6, 20, 'Geo', '#4a3a2a', { weight: 600, spacing: 2 }); });
  x.restore();
  // a pencilled route that runs off the edge
  x.strokeStyle = 'rgba(170,30,20,.8)'; x.lineWidth = 5; x.setLineDash([16, 10]); x.beginPath(); x.moveTo(cx, cy); x.bezierCurveTo(cx + 200, cy - 50, cx + 300, cy - 250, W - 60, 120); x.stroke(); x.setLineDash([]);
  text(x, '?', W - 70, 190, 90, 'Hand', 'rgba(170,30,20,.85)');
  x.fillStyle = '#e8dcc0'; x.fillRect(40, H - 170, 330, 130); x.strokeStyle = '#4a3a2a'; x.lineWidth = 4; x.strokeRect(48, H - 162, 314, 114);
  text(x, 'CITY PLAN', 205, H - 125, 44, 'Deco', '#4a3a2a'); text(x, 'MUNICIPAL SURVEY OFFICE', 205, H - 80, 17, 'Geo', '#4a3a2a', { weight: 600, spacing: 2 });
  x.strokeStyle = '#4a3a2a'; x.lineWidth = 6; x.strokeRect(16, 16, W - 32, H - 32);
  age(x.canvas, x, { seed: 9, k: 0.8, fade: 0.05, seams: [4, 3], edge: true });
}

// ---------------------------------------------------------------- blackboard
function chalk(x, W, H) {
  const r = rng(21);
  x.fillStyle = '#1f2a25'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 40; i++) { x.strokeStyle = 'rgba(220,220,210,.035)'; x.lineWidth = 60; x.beginPath(); x.arc(r() * W, r() * H, 100 + r() * 200, r() * 3, r() * 3 + 2); x.stroke(); }
  const [c, y] = cv(W, H), wh = 'rgba(235,235,225,.85)';
  spiral(y, 300, 300, 210, 5, wh, 6);
  y.strokeStyle = wh; y.lineWidth = 5; ell(y, 300, 300, 240, 240); y.stroke();
  for (let i = 0; i < 12; i++) { const a = i / 12 * TAU; y.beginPath(); y.moveTo(300 + Math.cos(a) * 215, 300 + Math.sin(a) * 215); y.lineTo(300 + Math.cos(a) * 240, 300 + Math.sin(a) * 240); y.stroke(); }
  // a machine drawn in section
  y.strokeStyle = wh; y.lineWidth = 4;
  for (let i = 0; i < 5; i++) { ell(y, 820, 420 - i * 55, 150 - i * 25, 30 - i * 4); y.stroke(); }
  y.beginPath(); y.moveTo(820, 470); y.lineTo(820, 120); y.stroke();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; ell(y, 820 + Math.cos(a) * 200, 470 + Math.sin(a) * 40, 12, 12); y.stroke(); }
  text(y, 'will × many = the city', 820, 70, 46, 'Chalk', wh);
  text(y, 'Know thyself', 1300, 130, 76, 'Chalk', wh);
  y.beginPath(); y.moveTo(1110, 180); y.lineTo(1490, 175); y.stroke();
  text(y, '1. Never talk to strangers', 1080, 260, 46, 'Chalk', wh, { align: 'left' });
  text(y, '2. They fear the light', 1080, 330, 46, 'Chalk', wh, { align: 'left' });
  text(y, '3. They cannot abide water', 1080, 400, 46, 'Chalk', wh, { align: 'left' });
  text(y, '4. Concentrate', 1080, 470, 46, 'Chalk', 'rgba(240,220,140,.9)', { align: 'left' });
  const im = y.getImageData(0, 0, W, H), d = im.data; for (let i = 3; i < d.length; i += 4) if (d[i]) d[i] *= 0.4 + r() * 0.6; y.putImageData(im, 0, 0);
  x.drawImage(c, 0, 0);
}

// ---------------------------------------------------------------- lettering for the Fremont and the bus
function signs(x, W, H) {
  x.fillStyle = '#000'; x.fillRect(0, 0, W, H);
  const cell = (n, fn) => { const [a, b, w, h] = SIGNS[n]; x.save(); x.beginPath(); x.rect(a, b, w, h); x.clip(); x.translate(a, b); fn(w, h); x.restore(); };
  cell('blade', (w, h) => {
    x.fillStyle = '#0a0c18'; x.fillRect(0, 0, w, h);
    [...'FREMONT'].forEach((ch, i) => { const y = 80 + i * 144; x.save(); x.shadowColor = '#ffb050'; x.shadowBlur = 18; text(x, ch, w / 2, y, 118, 'Deco', '#ffe0a0', { max: w - 30 }); x.restore(); text(x, ch, w / 2, y, 118, 'Deco', '#fff4dc', { max: w - 30 }); });
  });
  const board = (n, t) => cell(n, (w, h) => {
    x.fillStyle = lin(x, 0, 0, 0, h, '#d8ccb0', '#fff6e0', '#d8ccb0'); x.fillRect(0, 0, w, h);
    x.fillStyle = 'rgba(0,0,0,.12)'; for (let i = 0; i < w; i += 144) x.fillRect(i, 0, 3, h);
    x.fillStyle = 'rgba(0,0,0,.25)'; x.fillRect(0, 22, w, 2); x.fillRect(0, h - 24, w, 2);
    text(x, t, w / 2 + 5, h / 2 + 6, 64, 'Geo', '#141210', { weight: 600, spacing: 10, max: w - 80 });
  });
  board('soon', 'COMING  SOON'); board('dreams', 'BOOK OF DREAMS'); board('night', 'THE LONG NIGHT');
  cell('route', (w, h) => { x.fillStyle = '#0c0a08'; x.fillRect(0, 0, w, h); text(x, 'SHELL BEACH', w / 2, h / 2 + 4, 96, 'Tall', '#fff0c8', { spacing: 12, max: w - 60 }); });
  cell('stop', (w, h) => { x.fillStyle = '#d8b040'; x.fillRect(0, 0, w, h); x.strokeStyle = '#1a1810'; x.lineWidth = 8; x.strokeRect(14, 14, w - 28, h - 28); text(x, 'BUS', w / 2, 88, 96, 'Tall', '#1a1810', { spacing: 6 }); text(x, 'STOP', w / 2, 160, 64, 'Tall', '#1a1810', { spacing: 8 }); });
  cell('tickets', (w, h) => { x.fillStyle = '#1c1410'; x.fillRect(0, 0, w, h); x.strokeStyle = '#b89048'; x.lineWidth = 4; x.strokeRect(8, 8, w - 16, h - 16); text(x, 'TICKETS', w / 2, h / 2 + 4, 62, 'Deco', '#e0b860', { spacing: 22 }); });
  cell('name', (w, h) => { x.fillStyle = '#c8c4b8'; x.fillRect(0, 0, w, h); x.strokeStyle = '#8a867c'; x.lineWidth = 6; x.strokeRect(8, 8, w - 16, h - 16); text(x, 'Anna', w / 2, h / 2, 78, 'Script', '#3a3834'); });
  cell('closed', (w, h) => { x.fillStyle = '#e8e0c8'; x.fillRect(0, 0, w, h); text(x, 'CLOSED', w / 2, h / 2 + 6, 96, 'Tall', '#8a1c14', { spacing: 10 }); });
  cell('fare', (w, h) => { x.fillStyle = '#e4dcc4'; x.fillRect(0, 0, w, h); x.fillStyle = '#23483a'; x.fillRect(0, 0, w, 70); text(x, 'CITY TRANSIT', w / 2, 38, 40, 'Geo', '#f0e8d0', { weight: 600, spacing: 4 }); text(x, 'FARE 25¢', w / 2, 140, 100, 'Tall', '#1c1a16', { spacing: 4 }); text(x, 'EXACT CHANGE PLEASE', w / 2, 230, 26, 'Geo', '#1c1a16', { weight: 600, spacing: 2, max: w - 40 }); });
  cell('prices', (w, h) => { x.fillStyle = '#e8e0c8'; x.fillRect(0, 0, w, h); text(x, 'ADMISSION', w / 2, 40, 44, 'Tall', '#1c1a16', { spacing: 4 }); [['ADULTS', '50¢'], ['CHILDREN', '20¢'], ['BALCONY', '35¢']].forEach(([a, b], i) => { text(x, a, 20, 110 + i * 60, 34, 'Tall', '#1c1a16', { align: 'left' }); text(x, b, w - 20, 110 + i * 60, 34, 'Tall', '#8a1c14', { align: 'right' }); }); });
  cell('ads', (w, h) => { [['#b83a2a', 'COLA', 'ICE COLD'], ['#2a5a8a', 'SOAP', 'PURE AS DAY'], ['#c89a30', 'TEA', 'FIVE O\'CLOCK']].forEach(([c, a, b], i) => { const y = i * h / 3; x.fillStyle = c; x.fillRect(0, y, w, h / 3); x.fillStyle = '#f4ecd8'; ell(x, 50, y + 70, 34, 34, '#f4ecd8'); ell(x, 50, y + 70, 20, 20, c); text(x, a, 150, y + 58, 60, 'Tall', '#f8f0dc', { max: 120 }); text(x, b, 150, y + 104, 18, 'Geo', '#f8f0dc', { weight: 600, max: 120 }); }); });
}

// ---------------------------------------------------------------- schoolroom chart: the machine in section, and the alphabet
function chart(x, W, H) {
  // left half: a hanging chart of the engine; right half: a frieze and small notices
  x.fillStyle = '#e6dcc0'; x.fillRect(0, 0, W, H);
  const ink = '#2a3040', red = '#a83a2a';
  text(x, 'THE ENGINE', 256, 70, 64, 'Geo', ink, { weight: 600, spacing: 8 });
  x.strokeStyle = ink; x.lineWidth = 4; x.strokeRect(24, 24, 464, 976);
  x.beginPath(); x.moveTo(256, 140); x.lineTo(256, 900); x.stroke();
  for (let i = 0; i < 7; i++) { const y = 220 + i * 95, r = 50 + i * 22; ell(x, 256, y, r, r * 0.28, i % 2 ? 'rgba(60,100,160,.35)' : 'rgba(190,140,60,.4)'); x.strokeStyle = ink; x.lineWidth = 4; x.stroke(); ell(x, 256, y, r * 0.6, r * 0.16); x.lineWidth = 2; x.stroke();
    x.beginPath(); x.moveTo(256 + r * 0.8, y); x.lineTo(440, y - 30); x.stroke(); text(x, String(i + 1), 455, y - 34, 28, 'Geo', red, { weight: 600 }); }
  spiral(x, 256, 500, 90, 4, red, 5);
  poly(x, [[150, 940], [362, 940], [320, 860], [192, 860]], 'rgba(42,48,64,.5)');
  // frieze
  const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  for (let i = 0; i < 26; i++) { const cx = 512 + 64 + (i % 4) * 128, cy = 50 + Math.floor(i / 4) * 90; x.fillStyle = ['#b84a3a', '#3a6a9a', '#c89a30', '#4a8a5a'][i % 4]; x.fillRect(cx - 58, cy - 40, 116, 80); text(x, abc[i] + abc[i].toLowerCase(), cx, cy + 4, 56, 'Deco', '#f8f0dc'); }
  // planets
  x.fillStyle = '#1c2a48'; x.fillRect(530, 650, 476, 356);
  ell(x, 560, 830, 70, 70, '#f0b040');
  for (let i = 0; i < 6; i++) { const r = 110 + i * 58; x.strokeStyle = 'rgba(255,255,255,.25)'; x.lineWidth = 2; x.beginPath(); x.arc(560, 830, r, -1, 1); x.stroke(); const a = (i % 2 ? 0.3 : -0.25) * (1 - i * 0.1); ell(x, 560 + Math.cos(a) * r, 830 + Math.sin(a) * r, 8 + (i * 7) % 16, 8 + (i * 7) % 16, ['#c8a080', '#e0c080', '#4a90d0', '#d06040', '#d8b088', '#e0d0a0'][i]); }
  age(x.canvas, x, { seed: 5, k: 0.6, fade: 0.06 });
}

export const ART = {
  chart: [1024, 1024, chart],
  signs: [1024, 1024, signs],
  mural: [2048, 1152, mural],
  nebula: [1536, 864, nebula],
  ...Object.fromEntries(guides.map((g, i) => ['guide' + (i + 1), [800, 1060, (x, W, H) => page(x, W, H, rng(30 + i), (C, y) => g(C, y, W, H))]])),
  poster1: [800, 1200, poster1], poster2: [800, 1200, poster2],
  citymap: [1536, 1024, citymap],
  chalk: [1680, 600, chalk],
};
