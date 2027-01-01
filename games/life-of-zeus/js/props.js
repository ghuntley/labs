// Set dressing and interactive props, drawn in world-draw space (y down = -height).
import { TAU, clamp, lerp, hash, easeOut } from './util.js';
import { INK, dark, light, mix, rgba, lin, rad, limb, blob, poly, circle, ellipse, line, glow, puff, star, keraunos, rrect, text, SERIF, lightning, meander } from './paint.js';
import { ink, icon, tube } from './beasts.js';
import { LOOKS, pose, drawFigure, holdOf } from './rig.js';

export function flame(c, x, y, s, t, col = '#ff8a2a', core = '#ffe9a0', seed = 0) {
  glow(c, x, y - 20 * s, 110 * s, col, 0.55 + Math.sin(t * 13 + seed) * 0.08);
  for (let i = 0; i < 3; i++) {
    const k = 1 - i * 0.3, w = Math.sin(t * 11 + i * 2 + seed) * 6 * s, h = (54 + Math.sin(t * 17 + seed + i) * 8) * s * k, r = 17 * s * k;
    c.beginPath(); c.moveTo(x - r, y); c.bezierCurveTo(x - r * 1.5, y - h * 0.5, x + w * 0.3 - r * 0.2, y - h * 0.6, x + w, y - h);
    c.bezierCurveTo(x + w * 0.3 + r * 0.4, y - h * 0.6, x + r * 1.5, y - h * 0.5, x + r, y); c.quadraticCurveTo(x, y + r * 0.6, x - r, y);
    c.fillStyle = [col, mix(col, core, 0.5), core][i]; c.fill();
  }
}

const PLAT = {
  rock: ['#6a5a58', '#3a2e36', '#7a9a50'], marble: ['#e8dcd0', '#8a7a98', '#e8b850'], bronze: ['#b07a48', '#5a3020', '#f0c060'],
  basalt: ['#4a3038', '#1e1018', '#ff8a4a'], glass: ['#5a4a9a', '#1e1840', '#f0c860'], cloud: ['#ffffff', '#b8c8ec', '#ffffff'], storm: ['#8a7484', '#4a3a50', '#c88a70'],
};
export function drawPlat(c, p, style, t, scene) {
  let [a, b, e] = PLAT[style] || PLAT.rock;
  if (scene === 'war') [a, b, e] = ['#8a5448', '#3a2028', '#e0a070'];
  if (scene === 'dusk') [a, b, e] = ['#a098b4', '#4e4668', '#c8b8d8'];
  if (scene === 'pantheon') [a, b, e] = ['#e8c8c0', '#7a5a88', '#f0c060'];
  const x = p.x - p.w / 2, y = -p.y, w = p.w;
  if (style === 'cloud' || style === 'storm') {
    const ol = style === 'storm' ? '#1e1020' : '#5a6a9a', sh2 = style === 'storm' ? b : '#9fb0dc';
    const n = Math.round(w / 40);
    for (let i = 0; i <= n; i++) circle(c, x + 14 + ((w - 28) * i) / n, y + 22 + Math.sin(i * 2 + t) * 2, 27, ol);
    for (let i = 0; i <= n; i++) circle(c, x + 14 + ((w - 28) * i) / n, y + 14, 23 + (i % 2) * 5, ol);
    for (let i = 0; i <= n; i++) circle(c, x + 14 + ((w - 28) * i) / n, y + 22 + Math.sin(i * 2 + t) * 2, 24, sh2);
    for (let i = 0; i <= n; i++) circle(c, x + 14 + ((w - 28) * i) / n, y + 14, 20 + (i % 2) * 5, a);
    rrect(c, x, y, w, 22, 11); c.fillStyle = a; c.fill();
    rrect(c, x + 10, y - 2, w - 20, 6, 3); c.fillStyle = style === 'storm' ? e : '#e8b850'; c.fill();
    return;
  }
  if (style === 'rock' || style === 'basalt') {
    const pts = [x, y, x + w, y]; for (let i = 0; i <= 8; i++) { const u = 1 - i / 8; pts.push(x + u * w, y + 14 + Math.sin(u * Math.PI) * 34 + hash(i + p.x) * 14); }
    ink(c, () => poly(c, pts), lin(c, 0, y, 0, y + 60, [a, b]), null, 4);
    rrect(c, x - 4, y - 3, w + 8, 11, 5); c.fillStyle = style === 'basalt' ? '#7a4a48' : e; c.fill();
    if (style === 'basalt') { c.fillStyle = e; c.fillRect(x + 6, y - 3, w - 12, 3); }
    return;
  }
  if (style === 'glass') { glow(c, p.x, y + 10, w * 0.7, '#8060ff', 0.35, 0.3); ink(c, () => poly(c, [x, y, x + w, y, x + w - 30, y + 22, p.x, y + 40, x + 30, y + 22]), lin(c, 0, y, 0, y + 40, [a, b]), null, 3); c.fillStyle = e; c.fillRect(x, y - 2, w, 5); return; }
  ink(c, () => poly(c, [x + 16, y + 18, x + w - 16, y + 18, x + w - 50, y + 44, x + 50, y + 44]), b, null, 4);
  ink(c, () => rrect(c, x, y, w, 22, 3), lin(c, 0, y, 0, y + 22, [a, mix(a, b, 0.6)]), null, 4);
  c.fillStyle = e; c.fillRect(x + 2, y + 13, w - 4, 4); c.fillStyle = 'rgba(255,255,255,0.5)'; c.fillRect(x + 2, y + 1, w - 4, 3);
}

export function drawExit(c, p, t) {
  const k = easeOut(p.t / 0.8), x = p.x;
  c.save(); c.globalAlpha = k;
  c.save(); c.globalCompositeOperation = 'lighter';
  c.fillStyle = lin(c, 0, -700, 0, 0, ['rgba(255,220,140,0)', 'rgba(255,220,140,0.35)']); c.fillRect(x - 60, -700, 120, 700); c.restore();
  glow(c, x, -110, 200, '#ffc860', 0.6);
  c.beginPath(); c.moveTo(x - 55, 0); c.lineTo(x - 55, -150); c.arc(x, -150, 55, Math.PI, 0); c.lineTo(x + 55, 0); c.closePath();
  c.fillStyle = rad(c, x, -100, 5, 130, ['#ffffff', '#ffe9a8', 'rgba(255,190,90,0.5)']); c.fill();
  c.strokeStyle = INK; c.lineWidth = 14; c.stroke(); c.strokeStyle = '#f0c050'; c.lineWidth = 8; c.stroke();
  for (let i = 0; i < 8; i++) { const u = (t * 0.5 + i / 8) % 1; star(c, x + Math.sin(i * 7) * 45, -u * 260, 7 * (1 - u), 4, 0.3, 0, '#fff6d0'); }
  c.restore();
}

export function figure(c, look, x, y, face, st = {}, o = {}) {
  const L = typeof look === 'string' ? LOOKS[look] : look, s = o.s || 1;
  c.save(); c.translate(x, y); c.scale(face * s, s);
  const prop = o.prop === undefined ? L.prop : o.prop;
  const r = drawFigure(c, L, pose({ hold: holdOf(L, prop), ...st }), { t: st.t || 0, ...o });
  c.restore(); return r;
}

export function shadow(c, x, y, w, a = 0.3) { ellipse(c, x, y, w, w * 0.18, `rgba(10,4,16,${a})`); }

export function drawKrater(c, x, t, brew) {
  c.save(); c.translate(x, 0);
  ink(c, () => { c.beginPath(); c.moveTo(-40, -84); c.lineTo(40, -84); c.bezierCurveTo(40, -40, 14, -30, 8, -22); c.lineTo(10, -8); c.lineTo(24, 0); c.lineTo(-24, 0); c.lineTo(-10, -8); c.lineTo(-8, -22); c.bezierCurveTo(-14, -30, -40, -40, -40, -84); }, '#c8683a');
  c.fillStyle = '#2a1410'; c.fillRect(-37, -70, 74, 16); meander(c, -34, -69, 68, 13, '#e8905a', 2);
  for (const s of [-1, 1]) { c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.arc(s * 38, -52, 12, -1.5 + (s < 0 ? Math.PI : 0), 1.5 + (s < 0 ? Math.PI : 0)); c.stroke(); }
  ellipse(c, 0, -84, 40, 8, '#7ae08a'); glow(c, 0, -92, 70, '#7ae08a', 0.5);
  for (let i = 0; i < 4; i++) { const u = (t * 0.9 + i / 4) % 1; circle(c, Math.sin(i * 5) * 24, -88 - u * 40, 5 * (1 - u) + 1, 'rgba(160,255,170,0.8)'); }
  c.restore();
}
export function drawHerb(c, p, t) {
  const y = -p.y + Math.sin(t * 3 + p.x) * 7, col = { mustard: '#ffd83a', salt: '#e8f4ff', rue: '#7ae08a' }[p.herb];
  glow(c, p.x, y, 80, col, 0.55 + Math.sin(t * 5) * 0.15);
  c.strokeStyle = rgba(col, 0.7); c.lineWidth = 2.5; c.setLineDash([8, 8]); c.lineDashOffset = -t * 20; circle(c, p.x, y, 36); c.stroke(); c.setLineDash([]);
  c.save(); c.translate(p.x, y);
  if (p.herb === 'salt') { for (const [a, b, s] of [[-10, 6, 12], [10, 8, 10], [0, -8, 13]]) { ink(c, () => poly(c, [a, b - s, a + s * 0.8, b, a, b + s, a - s * 0.8, b]), '#f4f8ff', null, 3); poly(c, [a, b - s, a + s * 0.8, b, a, b + s], '#b8c8e8'); } }
  else { line(c, 0, 22, 0, -14, '#3a6a2a', 4); for (let i = 0; i < 5; i++) { const s = i % 2 ? 1 : -1; ink(c, () => ellipse(c, s * 10, 12 - i * 7, 11, 5, null, s * -0.5), '#5aa84a', null, 2.5); } if (p.herb === 'mustard') for (let i = 0; i < 6; i++) ink(c, () => circle(c, Math.cos(i) * 10, -16 + Math.sin(i * 2) * 7, 5.5), col, null, 2); else ink(c, () => star(c, 0, -20, 10, 5, 0.5), '#e8f060', null, 2); }
  c.restore();
}
export function drawTable(c, x, t) {
  c.save(); c.translate(x, 0);
  for (const s of [-1, 1]) ink(c, () => poly(c, [s * 70 - 8, -80, s * 70 + 8, -80, s * 76 + 6, 0, s * 76 - 6, 0]), '#6a3a20');
  ink(c, () => rrect(c, -110, -96, 220, 20, 4), '#a8683a'); c.fillStyle = '#8a1a2a'; c.fillRect(-50, -96, 100, 50); c.fillStyle = '#e0a040'; c.fillRect(-50, -54, 100, 6);
  // fruit
  ink(c, () => ellipse(c, -60, -100, 34, 8), '#e0b040'); for (let i = 0; i < 7; i++) ink(c, () => circle(c, -78 + (i % 4) * 12 + (i > 3 ? 6 : 0), -110 - (i > 3 ? 10 : 0), 8), i % 3 ? '#7a3a8a' : '#d8402e', null, 2.5);
  ink(c, () => ellipse(c, 62, -106, 26, 12), '#c88a48');
  c.restore();
}
export function drawAnchor(c, f, t, F) {
  const x = f.x, y = -(f.y + 50);
  glow(c, x, y, 90, '#ff8a3a', 0.4 + Math.sin(t * 5) * 0.15);
  c.save(); c.translate(x, y); if (f.flash > 0) c.translate(Math.sin(t * 90) * 4, 0);
  ink(c, () => { c.beginPath(); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; c.lineTo(Math.cos(a) * 44, Math.sin(a) * 44); } c.closePath(); }, '#5a5060', F, 5);
  if (!F) {
    c.strokeStyle = '#8a8090'; c.lineWidth = 4; circle(c, 0, 0, 32); c.stroke();
    const k = 1 - f.hp / f.maxHp;
    circle(c, 0, 0, 18, rad(c, 0, 0, 2, 18, ['#fff0b0', '#ff7a2a', '#a02a10']));
    c.strokeStyle = '#ffcf70'; c.lineWidth = 3; for (let i = 0; i < Math.floor(k * 7); i++) { const a = i * 2.4; c.beginPath(); c.moveTo(Math.cos(a) * 16, Math.sin(a) * 16); c.lineTo(Math.cos(a + 0.3) * 28, Math.sin(a + 0.3) * 28); c.lineTo(Math.cos(a + 0.1) * 42, Math.sin(a + 0.1) * 42); c.stroke(); }
    for (let i = 0; i < 4; i++) circle(c, Math.cos(i * 1.57 + 0.78) * 32, Math.sin(i * 1.57 + 0.78) * 32, 4, '#c8c0d0');
  }
  c.restore();
}
export function drawChain(c, x0, y0, x1, y1, sag = 30, s = 1) {
  const n = Math.max(2, Math.floor(Math.hypot(x1 - x0, y1 - y0) / (15 * s)));
  for (const [lw, col] of [[8 * s, INK], [4 * s, '#9a90a0']]) {
    c.strokeStyle = col; c.lineWidth = lw; c.beginPath();
    for (let i = 0; i <= n; i++) { const u = i / n, x = lerp(x0, x1, u), y = lerp(y0, y1, u) + Math.sin(u * Math.PI) * sag, a = Math.atan2(y1 - y0 + Math.cos(u * Math.PI) * sag * Math.PI, x1 - x0), ry = (i % 2 ? 2 : 5.5) * s; c.moveTo(x + Math.cos(a) * 9 * s, y + Math.sin(a) * 9 * s); c.ellipse(x, y, 9 * s, ry, a, 0, TAU); }
    c.stroke();
  }
}
export function drawAnvil(c, x, t, hot) {
  c.save(); c.translate(x, 0);
  glow(c, 0, -60, 220, '#ff7a2a', 0.35);
  ink(c, () => poly(c, [-40, 0, 40, 0, 26, -20, 18, -50, 50, -62, 60, -90, -60, -90, -100, -80, -50, -62, -18, -50, -26, -20]), '#4a4450', null, 5);
  c.fillStyle = '#8a8494'; c.fillRect(-58, -88, 116, 7); if (hot) { c.fillStyle = '#ffb050'; c.fillRect(-40, -92, 80, 5); }
  c.restore();
}
export function drawRelic(c, x, y, t, s = 1) {
  c.save(); c.translate(x, y + Math.sin(t * 2.5) * 10);
  glow(c, 0, 0, 260 * s, '#3a9aff', 0.7); glow(c, 0, 0, 120 * s, '#bfe8ff', 0.8);
  c.save(); c.globalCompositeOperation = 'lighter'; c.rotate(t * 0.4);
  for (let i = 0; i < 12; i++) { c.rotate(TAU / 12); poly(c, [0, -6, 240 * s, -22, 240 * s, 22, 0, 6], 'rgba(120,200,255,0.07)'); } c.restore();
  for (let i = 0; i < 3; i++) { const a = hash(Math.floor(t * 10) + i) * TAU; lightning(c, 0, 0, Math.cos(a) * 130 * s, Math.sin(a) * 130 * s, { seed: Math.floor(t * 10) * 3 + i, w: 2.5, branches: 1, a: 0.8 }); }
  c.rotate(-1.25 + Math.sin(t * 1.5) * 0.1); c.scale(s, s);
  keraunos(c, 170, 24); c.lineJoin = 'miter'; c.strokeStyle = '#1d4fa8'; c.lineWidth = 7; c.stroke(); c.fillStyle = '#dff4ff'; c.fill(); keraunos(c, 130, 11); c.fillStyle = '#fff'; c.fill();
  c.restore();
}
export function drawLot(c, p, t) {
  const y = -p.y + Math.sin(t * 2.4 + p.i * 2) * 8, R = { sky: ['#6cc8ff', 'cloud', 'SKY'], sea: ['#3fe0c8', 'wave', 'SEA'], under: ['#b48cff', 'skull', 'UNDERWORLD'] }[p.reveal];
  const col = R ? R[0] : '#ffd870';
  glow(c, p.x, y, R ? 120 : 80, col, 0.6);
  c.save(); c.translate(p.x, y);
  if (R) { ink(c, () => circle(c, 0, 0, 40), '#1e1830', null, 5); c.strokeStyle = col; c.lineWidth = 4; circle(c, 0, 0, 35); c.stroke(); icon(c, R[1], 0, 0, 40, col); text(c, R[2], 0, 72, { size: 22, font: SERIF, col, stroke: INK, sw: 5 }); }
  else { c.rotate(Math.sin(t * 2 + p.i) * 0.2); ink(c, () => blob(c, [-22, -26, 18, -30, 28, 4, 14, 28, -20, 24, -28, 0], null, 0.5), '#c8683a', null, 4); text(c, '?', 0, 13, { size: 36, font: SERIF, col: '#2a1410', weight: 900 }); }
  c.restore();
}

export const PRAYER = { rain: ['#58c0ff', 'drop'], hubris: ['#ff5a4a', 'crown'], blight: ['#a8e05a', 'leaf'] };
export function drawPrayer(c, f, t, F) {
  const [col, ic] = PRAYER[f.req], x = f.x, y = -(f.y + 45) + Math.sin(t * 3 + f.x) * 6, k = easeOut(f.age / 0.4), left = 1 - f.age / f.life;
  // thread down to the village
  c.save(); c.strokeStyle = rgba(col, 0.5); c.lineWidth = 3; c.setLineDash([4, 10]); c.lineDashOffset = t * 30; c.beginPath(); c.moveTo(x, y + 40); c.lineTo(x, 170); c.stroke(); c.restore();
  c.save(); c.translate(x, y); c.scale(k, k);
  glow(c, 0, 0, 100, col, 0.55);
  const shapeFn = () => { if (f.req === 'hubris') star(c, 0, 0, 54, 8, 0.78, t); else if (f.req === 'blight') { c.beginPath(); for (let i = 0; i < 6; i++) c.lineTo(Math.cos(i * 1.047) * 46, Math.sin(i * 1.047) * 46); c.closePath(); } else circle(c, 0, 0, 42); };
  ink(c, shapeFn, '#1c1830', F, 6);
  if (!F) { icon(c, ic, 0, 0, 44, col); c.strokeStyle = col; c.lineWidth = 5; c.lineCap = 'round'; c.beginPath(); c.arc(0, 0, 60, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(left, 0, 1)); c.stroke(); }
  c.restore();
}

// The mortal world far below Olympus.
export function drawBelow(c, w, t, gloom, sites) {
  const top = 70, W = w.W;
  const g = (a, b) => mix(a, b, gloom);
  // sea and coastline
  c.fillStyle = lin(c, 0, 20, 0, top + 120, ['rgba(160,200,235,0)', g('#6aa4d4', '#4a2028')]); c.fillRect(-1500, 20, W + 3000, top + 101);
  c.fillStyle = lin(c, 0, top + 120, 0, top + 600, [g('#6aa4d4', '#4a2028'), g('#2a5a8a', '#140810')]); c.fillRect(-1500, top + 120, W + 3000, 1600);
  c.fillStyle = 'rgba(255,255,255,0.35)'; for (let i = 0; i < 30; i++) c.fillRect(((hash(i) * 2400 + t * 12) % 2400) - 400, top + 20 + hash(i + 4) * 300, 26, 3);
  c.fillStyle = g('#e8d8a8', '#5a3a38'); blob(c, [-200, top + 900, -100, top + 90, 200, top + 50, 800, top + 60, 1400, top + 50, W + 100, top + 90, W + 200, top + 900], null, 0.5); c.fill();
  c.fillStyle = lin(c, 0, top + 40, 0, top + 500, [g('#8ab860', '#4a3030'), g('#4a7a48', '#201418')]);
  blob(c, [-160, top + 900, -60, top + 110, 220, top + 66, 800, top + 74, 1380, top + 66, W + 60, top + 110, W + 160, top + 900], null, 0.5); c.fill();
  for (let i = 0; i < 40; i++) { const x = hash(i) * (W + 400) - 200, y = top + 150 + hash(i + 50) * 300; circle(c, x, y, 10 + hash(i + 9) * 12, g(i % 2 ? '#3e7a44' : '#5a9a50', '#2a1a1e')); }
  c.strokeStyle = g('#e0cc98', '#5a4040'); c.lineWidth = 8; c.beginPath(); c.moveTo(100, top + 120); c.bezierCurveTo(500, top + 170, 1100, top + 90, 1500, top + 130); c.stroke();
  for (let i = 0; i < 16; i++) { const x = hash(i + 90) * W; if (SITES_NEAR(x)) continue; const y = top + 200 + hash(i + 70) * 60; poly(c, [x - 7, y, x, y - 40, x + 7, y], g('#2e6a44', '#1a1014')); }
  for (const s of sites || []) drawSite(c, s, top + 150, t, gloom);
}
const SITES_NEAR = x => [200, 500, 800, 1100, 1400].some(s => Math.abs(s - x) < 150);
function drawSite(c, s, y, t, gloom) {
  const st = s.state, x = s.x, k = s.st;
  c.save(); c.translate(x, y); c.scale(1.3, 1.3);
  const dry = st === 'rain', sick = st === 'blight';
  if (s.kindOf === 'field') {
    const col = dry ? '#b89a68' : sick ? '#7a7a48' : gloom > 0.5 ? '#5a4a38' : st === 'bloom' || st === 'cured' ? '#e8c040' : '#c8b050';
    poly(c, [-110, 20, -80, -40, 90, -40, 110, 20], col);
    c.strokeStyle = dry ? '#8a6a48' : 'rgba(90,60,20,0.4)'; c.lineWidth = 3;
    for (let i = 0; i < 9; i++) { const u = i / 8; c.beginPath(); c.moveTo(lerp(-76, 86, u), -38); c.lineTo(lerp(-104, 104, u), 18); c.stroke(); }
    if (!dry) for (let i = 0; i < 26; i++) { const px = -90 + hash(i + x) * 180, py = -34 + hash(i + x + 7) * 50, sw = Math.sin(t * 3 + i) * 3; line(c, px, py, px + sw, py - 14, st === 'bloom' ? '#fff0a0' : dark(col, 0.2), 3); }
    else { c.strokeStyle = '#6a4a30'; c.lineWidth = 2; for (let i = 0; i < 6; i++) { const px = -70 + i * 28; c.beginPath(); c.moveTo(px, -20); c.lineTo(px + 8, -8); c.lineTo(px, 4); c.stroke(); } }
  } else if (s.kindOf === 'temple') {
    c.fillStyle = '#d8d0c8'; c.fillRect(-60, -6, 120, 12); c.fillStyle = '#8a8090'; c.fillRect(-50, -56, 100, 50);
    for (let i = 0; i < 5; i++) { c.fillStyle = '#fffaf0'; c.fillRect(-52 + i * 24, -58, 9, 52); }
    c.fillStyle = '#fffaf0'; c.fillRect(-60, -66, 120, 10); poly(c, [-64, -66, 0, -96, 64, -66], '#e8b850');
  } else {
    for (const [hx, hy, sc] of [[-70, 0, 1], [-20, -22, 0.9], [40, -4, 1.1], [84, -24, 0.8], [0, 14, 1]]) {
      c.save(); c.translate(hx, hy); c.scale(sc, sc);
      c.fillStyle = 'rgba(0,0,0,0.2)'; c.fillRect(-18, -2, 44, 8);
      c.fillStyle = gloom > 0.5 ? '#8a7070' : '#fbf4e6'; c.fillRect(-20, -30, 40, 30); c.fillStyle = 'rgba(80,60,90,0.25)'; c.fillRect(6, -30, 14, 30);
      poly(c, [-25, -28, 0, -48, 25, -28], gloom > 0.5 ? '#6a3030' : '#d0603a'); c.fillStyle = '#4a3a4a'; c.fillRect(-6, -16, 10, 16); c.restore();
    }
  }
  // tiny mortals
  const mood = st === 'cheer' || st === 'bloom' || st === 'cured' || st === 'smitten' ? 'cheer' : st === 'rain' || sick || st === 'fear' ? 'pray' : 'idle';
  for (let i = 0; i < 4; i++) {
    const mx = -60 + i * 40 + (s.kindOf === 'field' ? 0 : 10), jump = mood === 'cheer' ? Math.abs(Math.sin(t * 8 + i)) * 8 : 0, run = st === 'fear' ? Math.sin(t * 3 + i * 2) * 20 : 0;
    const px = mx + run, py = 34 - jump + (i % 2) * 6;
    c.fillStyle = ['#c84a4a', '#4a6ac8', '#e8e0d0', '#8a4aa8'][i]; c.fillRect(px - 4, py - 14, 8, 14); circle(c, px, py - 18, 4.5, '#e0a880');
    if (mood !== 'idle') { line(c, px - 3, py - 12, px - 9, py - 24, '#e0a880', 2.5); line(c, px + 3, py - 12, px + 9, py - 24, '#e0a880', 2.5); }
  }
  if (st === 'hubris') { // a strutting king on a plinth, waving a counterfeit bolt
    c.fillStyle = '#6a6070'; c.fillRect(-22, -50, 44, 60); c.fillStyle = '#8a8090'; c.fillRect(-28, -56, 56, 10);
    figure(c, 'tyrant', 0, -56, Math.sin(t * 2) > 0 ? 1 : -1, { t, act: 'raise', k: 0.6 + Math.sin(t * 6) * 0.4 }, { s: 0.55 });
  }
  if (st === 'smitten') { ellipse(c, 0, 6, 70, 18, 'rgba(20,10,10,0.6)'); for (let i = 0; i < 5; i++) { const u = (k * 0.6 + i / 5) % 1; puff(c, Math.sin(i * 3) * 20 + u * 20, -u * 120, 20 + u * 30, '#403840', 0.6 * (1 - u) * clamp(4 - k, 0, 1)); } if (k < 2.5) flame(c, 0, 6, 0.6 * (1 - k / 2.5), t); }
  if (sick) for (let i = 0; i < 18; i++) { const a = t * 4 + i * 1.7; circle(c, Math.cos(a) * (40 + (i % 5) * 14), -30 + Math.sin(a * 1.3) * 26, 3.5, '#3a3a10'); }
  if (sick) puff(c, 0, -20, 110, '#8aa030', 0.35, 0.5);
  if (st === 'bloom' && k < 3) {
    const a = clamp(3 - k, 0, 1);
    c.globalAlpha = a; for (let i = 0; i < 5; i++) circle(c, -70 + i * 35, -125 + (i % 2) * 8, 24, '#7a84a0');
    c.strokeStyle = 'rgba(160,210,255,0.9)'; c.lineWidth = 2.5; c.beginPath();
    for (let i = 0; i < 30; i++) { const u = (t * 2.2 + hash(i)) % 1, rx = -90 + hash(i + 3) * 180, ry = -115 + u * 120; c.moveTo(rx, ry); c.lineTo(rx - 3, ry + 14); } c.stroke(); c.globalAlpha = 1;
  }
  if (st === 'bloom' && k > 1.5) { c.globalAlpha = clamp(Math.min(k - 1.5, 4 - k), 0, 0.7); ['#ff5a5a', '#ffd04a', '#5ad07a', '#5aa0ff'].forEach((col, i) => { c.strokeStyle = col; c.lineWidth = 6; c.beginPath(); c.arc(0, 10, 110 - i * 6, Math.PI, 0); c.stroke(); }); c.globalAlpha = 1; }
  if (st === 'cured') glow(c, 0, -20, 130, '#c8ff90', clamp(1 - k / 2.5, 0, 0.8), 0.6);
  if (st === 'fear' && s.i % 2 === 0) flame(c, 30, -20, 0.7, t, '#ff6a2a', '#ffe9a0', s.i);
  c.restore();
}

export function drawHearth(c, x, t, k, hit) {
  c.save(); c.translate(x + (hit > 0 ? Math.sin(t * 80) * 5 * hit : 0), 0);
  const col = k > 0.5 ? '#ff9a30' : k > 0.25 ? '#ff6a2a' : '#ff3a3a';
  glow(c, 0, -120, 380 * (0.5 + k * 0.5), col, 0.45);
  ink(c, () => poly(c, [-90, 0, 90, 0, 76, -22, -76, -22]), '#c8b0b8', null, 5);
  ink(c, () => poly(c, [-34, -22, 34, -22, 24, -80, -24, -80]), '#e8d8d0', null, 5);
  c.fillStyle = '#e8b850'; c.fillRect(-28, -56, 56, 8);
  flame(c, -22, -100, 1.1 * (0.5 + k * 0.6), t, col, '#fff0b0', 1); flame(c, 22, -100, 1.1 * (0.5 + k * 0.6), t, col, '#fff0b0', 4); flame(c, 0, -100, 1.9 * (0.45 + k * 0.65), t, col, '#fff0b0', 2);
  ink(c, () => { c.beginPath(); c.moveTo(-80, -108); c.lineTo(80, -108); c.quadraticCurveTo(60, -70, 0, -72); c.quadraticCurveTo(-60, -70, -80, -108); }, hit > 0.3 ? '#ffffff' : '#e0a840', null, 5);
  c.fillStyle = '#a8702a'; c.fillRect(-60, -98, 120, 5);
  c.restore();
}

const MARBLE = { ...LOOKS.zeus, skin: '#e4e0dc', hair: '#f4f2ee', cloth: '#d8d4d0', cape: '#c4c0c0', trim: '#b0aca8', metal: '#cfcac4', eye: '#8a8680', glowEye: false, prop: null };
export function drawStatue(c, x, t) {
  ink(c, () => rrect(c, x - 90, -110, 180, 110, 4), '#d8d0c4', null, 5); c.fillStyle = '#b8b0a4'; c.fillRect(x + 30, -108, 58, 106);
  c.fillStyle = '#c8a050'; c.fillRect(x - 50, -70, 100, 30); text(c, 'ZEUS', x, -48, { size: 20, font: SERIF, col: '#3a2a10', weight: 900 });
  figure(c, MARBLE, x, -110, -1, { t: 0.5, act: 'raise', k: 1 }, { s: 1.7 });
  // velvet rope
  for (const s of [-1, 1]) { ink(c, () => rrect(c, x + s * 150 - 5, -70, 10, 70, 3), '#d8b050', null, 3); circle(c, x + s * 150, -72, 9, '#f0c860'); }
  c.strokeStyle = '#a01830'; c.lineWidth = 7; c.beginPath(); c.moveTo(x - 150, -64); c.quadraticCurveTo(x, -20, x + 150, -64); c.stroke();
}
