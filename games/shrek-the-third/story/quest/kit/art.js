// Larger painted pieces: stage scenery, show posters and portraits.
import { text, frame, vignette, clothBg, paperBg, starPath, crownPath, heartPath, BODY } from './paint.js';

const grad = (c, x0, y0, x1, y1, stops) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g; };
const circ = (c, x, y, r, f) => { c.fillStyle = f; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
const ell = (c, x, y, rx, ry, f, a = 0) => { c.fillStyle = f; c.beginPath(); c.ellipse(x, y, rx, ry, a, 0, 7); c.fill(); };
const poly = (c, pts, f) => { c.fillStyle = f; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fill(); };
// Brushy texture over a painted flat.
function brush(c, w, h, r, n = 500) { for (let i = 0; i < n; i++) { c.fillStyle = r() < 0.5 ? `rgba(255,255,255,${r() * 0.05})` : `rgba(0,0,0,${r() * 0.06})`; c.save(); c.translate(r() * w, r() * h); c.rotate(r() * 3); c.fillRect(0, 0, 20 + r() * 50, 4 + r() * 8); c.restore(); } }
function puff(c, x, y, s, r, lit = '#e8e0f0', dark = '#8a80a8') {
  const P = Array.from({ length: 9 }, (_, i) => { const t = i / 8 - 0.5; return [x + t * s * 2, y - (0.25 - t * t) * s * 1.6 * (0.6 + r() * 0.6), s * (0.32 - Math.abs(t) * 0.3) * (0.8 + r() * 0.4)]; });
  for (const [a, b, q] of P) circ(c, a, b + q * 0.2, q, dark);
  for (const [a, b, q] of P) { const g = c.createRadialGradient(a - q * 0.3, b - q * 0.4, q * 0.1, a, b, q); g.addColorStop(0, lit); g.addColorStop(1, dark); circ(c, a, b, q * 0.95, g); }
}
function hills(c, w, h, y, amp, f, ph, col) { c.fillStyle = col; c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 16) c.lineTo(x, y + Math.sin(x * f + ph) * amp + Math.sin(x * f * 2.3 + ph * 2) * amp * 0.4); c.lineTo(w, h); c.fill(); }

// Night sky with a monogrammed moon.
export const backdrop = (c, w, h, r) => {
  c.fillStyle = grad(c, 0, 0, 0, h, ['#141a48', '#2c3a80', '#6a5a9a', '#c88a8a']); c.fillRect(0, 0, w, h);
  for (let i = 0; i < 260; i++) circ(c, r() * w, r() * h * 0.6, 1 + r() * 2.5, `rgba(255,245,220,${0.4 + r() * 0.6})`);
  for (let i = 0; i < 14; i++) { starPath(c, r() * w, r() * h * 0.45, 10 + r() * 10, 4); c.fillStyle = '#f0d070'; c.fill(); }
  const mx = w / 2, my = h * 0.36, mr = h * 0.2, g = c.createRadialGradient(mx, my, mr * 0.8, mx, my, mr * 2.2); g.addColorStop(0, 'rgba(220,220,255,.5)'); g.addColorStop(1, 'rgba(220,220,255,0)'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  const mg = c.createRadialGradient(mx - mr * 0.3, my - mr * 0.3, 10, mx, my, mr); mg.addColorStop(0, '#fffbe8'); mg.addColorStop(1, '#c8c0d8'); circ(c, mx, my, mr, mg);
  for (let i = 0; i < 12; i++) { const a = r() * 7, d = r() * mr * 0.75; circ(c, mx + Math.cos(a) * d, my + Math.sin(a) * d, 8 + r() * 22, 'rgba(120,110,150,.25)'); }
  text(c, 'C', mx, my + 8, mr * 1.6, mr * 1.5, { fill: 'rgba(200,150,60,.75)' });
  for (let i = 0; i < 16; i++) { const side = i % 2 ? 1 : -1; puff(c, w / 2 + side * w * (0.18 + r() * 0.35), h * (0.2 + r() * 0.45), 120 + r() * 120, r, '#d8d0ec', '#6a6098'); }
  hills(c, w, h, h * 0.72, 40, 0.006, 1, '#4a5a8a'); hills(c, w, h, h * 0.8, 30, 0.009, 3, '#3e6a6a'); hills(c, w, h, h * 0.88, 20, 0.012, 5, '#4e7a4a');
  // waterfall and castle in the distance
  c.fillStyle = grad(c, 0, h * 0.6, 0, h * 0.9, ['#d0e8ff', '#80a8d8']); c.fillRect(w * 0.7, h * 0.66, 50, h * 0.24);
  for (let i = 0; i < 5; i++) { const x = w * 0.3 + i * 26, t = h * (0.6 + (i % 2) * 0.04); c.fillStyle = '#8a88b0'; c.fillRect(x, t, 18, 120); poly(c, [[x - 4, t], [x + 22, t], [x + 9, t - 34]], '#5a4a8a'); }
  brush(c, w, h, r, 900); vignette(c, w, h, 0.35, '10,10,30');
};
// Cut-out scenery flats.
export const flatArt = kind => (c, w, h, r) => {
  c.save();
  if (kind === 'waves') {
    for (let k = 0; k < 3; k++) {
      c.fillStyle = ['#2a5a9a', '#3a7ab8', '#5aa0d0'][k]; c.beginPath(); c.moveTo(0, h);
      const n = 6, y0 = h * (0.35 + k * 0.2);
      for (let i = 0; i < n; i++) { const x = (i + (k % 2) * 0.5) * w / n - (k % 2) * w / n / 2, s = w / n; c.lineTo(x, y0 + 40); c.quadraticCurveTo(x + s * 0.5, y0 + 30, x + s * 0.6, y0 - 30); c.quadraticCurveTo(x + s, y0 - 40, x + s * 0.9, y0); c.quadraticCurveTo(x + s * 0.8, y0 - 10, x + s, y0 + 40); }
      c.lineTo(w, y0 + 40); c.lineTo(w, h); c.fill(); c.strokeStyle = '#f0d070'; c.lineWidth = 6; c.stroke();
    }
  } else if (kind === 'tree') {
    poly(c, [[w * 0.42, h], [w * 0.58, h], [w * 0.54, h * 0.4], [w * 0.46, h * 0.4]], '#6a4a30');
    for (let i = 0; i < 14; i++) { const a = i * 2.4, d = w * 0.25 * Math.sqrt(i / 14); circ(c, w / 2 + Math.cos(a) * d, h * 0.33 + Math.sin(a) * d * 1.1, w * 0.18, ['#2e5a34', '#3e6e3a', '#4e8040'][i % 3]); }
    for (let i = 0; i < 8; i++) circ(c, w / 2 + (r() - 0.5) * w * 0.5, h * 0.33 + (r() - 0.5) * w * 0.5, w * 0.08, 'rgba(160,200,100,.4)');
  } else if (kind === 'dunes') {
    c.fillStyle = grad(c, 0, 0, 0, h, ['#f0c870', '#c88840']); c.beginPath(); c.moveTo(0, h); for (let x = 0; x <= w; x += 10) c.lineTo(x, h * 0.45 + Math.sin(x / w * 9) * h * 0.15); c.lineTo(w, h); c.fill();
    for (const x of [0.2, 0.65]) { c.fillStyle = '#4a8a4a'; const X = w * x; c.fillRect(X, h * 0.1, 34, h * 0.5); c.fillRect(X - 40, h * 0.3, 40, 22); c.fillRect(X - 40, h * 0.18, 22, h * 0.14); c.fillRect(X + 34, h * 0.36, 36, 22); c.fillRect(X + 50, h * 0.24, 22, h * 0.14); }
  } else if (kind === 'deer') {
    const b = '#a8683a'; ell(c, w * 0.45, h * 0.55, w * 0.28, h * 0.13, b);
    for (const x of [0.25, 0.33, 0.58, 0.66]) { c.fillStyle = b; c.fillRect(w * x, h * 0.6, w * 0.05, h * 0.4); }
    poly(c, [[w * 0.6, h * 0.55], [w * 0.72, h * 0.55], [w * 0.8, h * 0.25], [w * 0.7, h * 0.25]], b); ell(c, w * 0.8, h * 0.26, w * 0.12, h * 0.07, b, 0.2);
    for (let i = 0; i < 10; i++) circ(c, w * (0.3 + r() * 0.3), h * (0.48 + r() * 0.08), 6, '#f8ecd8');
    circ(c, w * 0.8, h * 0.24, 7, '#201008'); c.strokeStyle = '#e8d8b0'; c.lineWidth = 8; c.beginPath(); c.moveTo(w * 0.75, h * 0.2); c.lineTo(w * 0.68, h * 0.04); c.moveTo(w * 0.71, h * 0.12); c.lineTo(w * 0.62, h * 0.1); c.moveTo(w * 0.78, h * 0.2); c.lineTo(w * 0.82, h * 0.04); c.stroke();
  } else if (kind === 'hills') {
    hills(c, w, h, h * 0.4, h * 0.2, 0.012, 2, '#5a8a5a'); hills(c, w, h, h * 0.65, h * 0.12, 0.02, 4, '#6e9a4a');
    for (let i = 0; i < 40; i++) circ(c, r() * w, h * (0.75 + r() * 0.22), 5, ['#f0e080', '#f0a0b0', '#ffffff'][i % 3]);
  } else if (kind === 'griffin') { // faces right
    const gold = '#c8903a', dark = '#8a5a24';
    c.strokeStyle = dark; c.lineWidth = 14; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.3, h * 0.6); c.quadraticCurveTo(w * 0.05, h * 0.7, w * 0.1, h * 0.4); c.stroke(); circ(c, w * 0.1, h * 0.38, 18, '#5a3a1a');
    for (const [x, a] of [[0.36, 0.4], [0.62, -0.4]]) ell(c, w * x, h * 0.78, 16, 44, dark, a);
    ell(c, w * 0.48, h * 0.6, w * 0.24, h * 0.14, gold);
    for (let i = 0; i < 6; i++) ell(c, w * (0.3 + i * 0.05), h * (0.36 - i * 0.02), 20, 80 - i * 6, i % 2 ? '#7a4a8a' : '#9a6aaa', -0.9 + i * 0.18);
    ell(c, w * 0.72, h * 0.42, w * 0.1, h * 0.16, '#f0e8d8', 0.3); circ(c, w * 0.78, h * 0.3, w * 0.11, '#f8f0e0');
    poly(c, [[w * 0.86, h * 0.26], [w * 0.99, h * 0.33], [w * 0.86, h * 0.37]], '#f0b020'); circ(c, w * 0.8, h * 0.28, 9, '#201008');
    c.strokeStyle = '#201008'; c.lineWidth = 7; c.beginPath(); c.moveTo(w * 0.74, h * 0.22); c.lineTo(w * 0.85, h * 0.26); c.stroke();
  } else if (kind === 'cactus') {
    c.strokeStyle = '#3e7a44'; c.lineCap = 'round'; c.lineJoin = 'round';
    const arm = (pts, lw) => { c.lineWidth = lw; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(w * x, h * y) : c.moveTo(w * x, h * y))); c.stroke(); };
    arm([[0.5, 1.1], [0.5, 0.14]], w * 0.24); arm([[0.5, 0.62], [0.2, 0.62], [0.2, 0.36]], w * 0.16); arm([[0.5, 0.5], [0.8, 0.5], [0.8, 0.28]], w * 0.16);
    c.strokeStyle = 'rgba(200,240,160,.4)'; arm([[0.45, 1], [0.45, 0.15]], 6); arm([[0.55, 1], [0.55, 0.15]], 6);
    for (let i = 0; i < 6; i++) circ(c, w * 0.5 + Math.cos(i) * 14, h * 0.07 + Math.sin(i) * 10, 12, '#f06a90');
  } else if (kind === 'sun') {
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283, R = w * (i % 2 ? 0.4 : 0.49); poly(c, [[w / 2 + Math.cos(a - 0.15) * w * 0.26, h / 2 + Math.sin(a - 0.15) * w * 0.26], [w / 2 + Math.cos(a) * R, h / 2 + Math.sin(a) * R], [w / 2 + Math.cos(a + 0.15) * w * 0.26, h / 2 + Math.sin(a + 0.15) * w * 0.26]], i % 2 ? '#f08a20' : '#f0b030'); }
    circ(c, w / 2, h / 2, w * 0.29, '#f8d050'); for (const s of [-1, 1]) { ell(c, w / 2 + s * w * 0.1, h * 0.45, 10, 16, '#7a3a10'); circ(c, w / 2 + s * w * 0.17, h * 0.56, 16, 'rgba(240,110,60,.5)'); }
    c.strokeStyle = '#7a3a10'; c.lineWidth = 9; c.beginPath(); c.arc(w / 2, h * 0.52, w * 0.13, 0.3, 2.84); c.stroke();
  } else if (kind === 'wave') {
    c.fillStyle = grad(c, 0, 0, 0, h, ['#6ab0e0', '#1e4a8a']); c.beginPath(); c.moveTo(0, h); c.bezierCurveTo(w * 0.3, h * 0.9, w * 0.3, h * 0.05, w * 0.7, h * 0.1); c.bezierCurveTo(w * 0.95, h * 0.12, w, h * 0.4, w * 0.85, h * 0.45); c.bezierCurveTo(w * 0.85, h * 0.3, w * 0.65, h * 0.35, w * 0.7, h * 0.6); c.bezierCurveTo(w * 0.75, h * 0.85, w * 0.9, h * 0.9, w, h); c.fill();
    c.strokeStyle = '#f0f8ff'; c.lineWidth = 16; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.4, h * 0.35); c.bezierCurveTo(w * 0.5, h * 0.1, w * 0.85, h * 0.05, w * 0.9, h * 0.38); c.stroke();
    for (let i = 0; i < 12; i++) circ(c, w * (0.45 + r() * 0.45), h * (0.08 + r() * 0.15), 8 + r() * 8, '#f0f8ff');
  } else if (kind === 'rocks') {
    poly(c, [[0, h], [w * 0.1, h * 0.5], [w * 0.3, h * 0.15], [w * 0.45, h * 0.35], [w * 0.6, h * 0.05], [w * 0.85, h * 0.45], [w, h]], '#6a6070');
    poly(c, [[w * 0.3, h * 0.15], [w * 0.45, h * 0.35], [w * 0.35, h]], '#4a4458'); poly(c, [[w * 0.6, h * 0.05], [w * 0.85, h * 0.45], [w, h], [w * 0.65, h]], '#4a4458');
    c.fillStyle = grad(c, 0, 0, 0, h, ['#e0f0ff', '#80b0e0']); c.fillRect(w * 0.42, h * 0.35, w * 0.12, h * 0.65);
    for (let i = 0; i < 12; i++) { c.fillStyle = 'rgba(255,255,255,.6)'; c.fillRect(w * (0.42 + r() * 0.11), h * (0.35 + r() * 0.5), 4, 60); }
  }
  c.globalCompositeOperation = 'source-atop'; brush(c, w, h, r, 200); c.restore();
};

// A monstrous ogre silhouette for shadow play.
export const ogreShadow = (c, w, h) => {
  const k = '#000';
  ell(c, w / 2, h * 0.72, w * 0.3, h * 0.3, k); ell(c, w / 2, h * 0.3, w * 0.15, h * 0.15, k);
  for (const s of [-1, 1]) {
    c.strokeStyle = k; c.lineCap = 'round'; c.lineWidth = w * 0.04; c.beginPath(); c.moveTo(w / 2 + s * w * 0.12, h * 0.26); c.lineTo(w / 2 + s * w * 0.22, h * 0.17); c.stroke(); ell(c, w / 2 + s * w * 0.23, h * 0.16, w * 0.04, h * 0.03, k, s);
    c.lineWidth = w * 0.12; c.beginPath(); c.moveTo(w / 2 + s * w * 0.22, h * 0.58); c.lineTo(w / 2 + s * w * 0.38, h * 0.5); c.lineTo(w / 2 + s * w * 0.4, h * 0.3); c.stroke();
    for (let i = -1; i <= 1; i++) { c.lineWidth = w * 0.03; c.beginPath(); c.moveTo(w / 2 + s * w * 0.4, h * 0.3); c.lineTo(w / 2 + s * w * 0.4 + i * w * 0.06, h * 0.18); c.stroke(); }
  }
};
// A stylised bust of the self-styled star. o: {hair, coat, bg, crown, mood}
export function bust(c, x, y, s, o = {}) {
  const skin = o.skin || '#f0c8a0', hair = o.hair || '#e8c060', coat = o.coat || '#2a4a9a';
  c.save(); c.translate(x, y); c.scale(s / 100, s / 100);
  c.fillStyle = coat; c.beginPath(); c.moveTo(-95, 130); c.quadraticCurveTo(-90, 60, -25, 55); c.lineTo(25, 55); c.quadraticCurveTo(90, 60, 95, 130); c.fill();
  poly(c, [[-22, 55], [22, 55], [0, 110]], '#f4ecd8'); c.strokeStyle = '#e0b040'; c.lineWidth = 6; c.beginPath(); c.moveTo(-26, 58); c.lineTo(0, 115); c.lineTo(26, 58); c.stroke();
  for (const d of [-1, 1]) ell(c, d * 68, 72, 26, 12, '#e0b040', d * 0.3);
  c.fillStyle = skin; c.fillRect(-16, 30, 32, 35);
  if (o.long) ell(c, 0, 10, 58, 80, hair); else ell(c, 0, -8, 50, 52, hair);
  c.fillStyle = skin; c.beginPath(); c.moveTo(-36, -20); c.quadraticCurveTo(-38, 30, -14, 48); c.lineTo(14, 48); c.quadraticCurveTo(38, 30, 36, -20); c.quadraticCurveTo(0, -60, -36, -20); c.fill();
  c.fillStyle = hair; c.beginPath(); c.moveTo(-48, 0); c.quadraticCurveTo(-55, -70, 10, -62); c.quadraticCurveTo(60, -60, 48, 0); c.quadraticCurveTo(40, -30, 15, -36); c.quadraticCurveTo(-10, -15, -40, -25); c.fill();
  c.strokeStyle = 'rgba(120,80,20,.5)'; c.lineWidth = 3; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(-30 + i * 14, -30); c.quadraticCurveTo(-10 + i * 14, -60, 20 + i * 6, -50); c.stroke(); }
  for (const d of [-1, 1]) { ell(c, d * 15, -4, 8, 5, '#fff'); circ(c, d * 15, -4, 4, '#3a6aa0'); c.strokeStyle = '#8a6020'; c.lineWidth = 4; c.beginPath(); c.moveTo(d * 6, -14 - (d > 0 ? 4 : 0)); c.lineTo(d * 25, -15 - (d > 0 ? 8 : 0)); c.stroke(); }
  c.strokeStyle = 'rgba(150,90,60,.6)'; c.lineWidth = 3; c.beginPath(); c.moveTo(0, -2); c.lineTo(5, 14); c.lineTo(-2, 16); c.stroke();
  c.fillStyle = '#fff'; c.beginPath(); c.moveTo(-18, 24); c.quadraticCurveTo(0, 44, 20, 21); c.quadraticCurveTo(0, 30, -18, 24); c.fill(); c.strokeStyle = '#8a4a3a'; c.lineWidth = 2.5; c.stroke();
  starPath(c, 16, 26, 10, 2.5, 4); c.fillStyle = '#fff'; c.fill();
  if (o.crown) { crownPath(c, 0, -66, 34); c.fillStyle = '#f0c040'; c.fill(); c.strokeStyle = '#a07010'; c.lineWidth = 3; c.stroke(); circ(c, 0, -60, 6, '#c01030'); }
  if (o.hat) { ell(c, 0, -48, 70, 14, o.hat); ell(c, 0, -62, 40, 24, o.hat); ell(c, 40, -90, 10, 40, '#f8f0e0', 0.7); }
  c.restore();
}
export const portrait = (o = {}) => (c, w, h, r) => {
  const g = c.createRadialGradient(w / 2, h * 0.4, 10, w / 2, h / 2, h * 0.7); g.addColorStop(0, o.bg || '#6a4a3a'); g.addColorStop(1, '#1a100c'); c.fillStyle = g; c.fillRect(0, 0, w, h);
  if (o.rays) for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283; poly(c, [[w / 2, h * 0.45], [w / 2 + Math.cos(a) * h, h * 0.45 + Math.sin(a) * h], [w / 2 + Math.cos(a + 0.2) * h, h * 0.45 + Math.sin(a + 0.2) * h]], 'rgba(255,230,160,.12)'); }
  bust(c, w / 2, h * 0.52, w * 0.48, o); brush(c, w, h, r, 150); vignette(c, w, h, 0.5, '0,0,0');
  if (o.caption) { c.fillStyle = 'rgba(20,10,5,.7)'; c.fillRect(0, h * 0.86, w, h * 0.14); text(c, o.caption, w / 2, h * 0.93, w * 0.9, h * 0.08, { fill: '#f0d080' }); }
};
export const playbill = (c, w, h, r) => {
  paperBg(c, w, h, r, '#f0dcae'); frame(c, w, h, w * 0.04, '#8a1e24', w * 0.025); frame(c, w, h, w * 0.08, '#c89a30', w * 0.01);
  text(c, 'TONIGHT ONLY', w / 2, h * 0.1, w * 0.7, h * 0.05, { fill: '#8a1e24' });
  text(c, 'The Ballad of\nPrince Me', w / 2, h * 0.22, w * 0.78, h * 0.1, { fill: '#8a1e24', shadow: 'rgba(200,150,40,.6)' });
  c.save(); c.beginPath(); c.ellipse(w / 2, h * 0.55, w * 0.3, h * 0.21, 0, 0, 7); c.clip(); c.fillStyle = '#3a4a8a'; c.fillRect(0, 0, w, h); bust(c, w / 2, h * 0.56, w * 0.3, { crown: true, coat: '#a01e28' }); c.restore();
  c.strokeStyle = '#c89a30'; c.lineWidth = w * 0.02; c.beginPath(); c.ellipse(w / 2, h * 0.55, w * 0.3, h * 0.21, 0, 0, 7); c.stroke();
  text(c, 'Starring, written & directed by\nPRINCE CHARMING', w / 2, h * 0.83, w * 0.78, h * 0.045, { fill: '#3a2616', face: BODY, weight: 700, lh: 1.3 });
  text(c, 'Attendance is mandatory', w / 2, h * 0.91, w * 0.7, h * 0.035, { fill: '#8a1e24', face: BODY, weight: 700, italic: true });
};
export const motto = (t, sub, bg = '#6a1a2a') => (c, w, h, r) => {
  clothBg(c, w, h, r, bg); frame(c, w, h, w * 0.05, '#e0b040', w * 0.02);
  bust(c, w / 2, h * 0.42, w * 0.36, { crown: true, coat: '#3a2a6a' });
  c.fillStyle = bg; c.fillRect(w * 0.08, h * 0.7, w * 0.84, h * 0.25);
  text(c, t, w / 2, h * 0.78, w * 0.8, h * 0.1, { fill: '#f0d080' }); text(c, sub, w / 2, h * 0.89, w * 0.8, h * 0.045, { fill: '#f4e4c8', face: BODY, weight: 700 });
};
// Painted stage floor: swirling paths and a compass star.
export const stageFloor = (c, w, h, r) => {
  c.strokeStyle = 'rgba(220,190,120,.55)'; c.lineWidth = w * 0.05; c.lineCap = 'round'; c.beginPath(); c.moveTo(w * 0.05, h * 0.8); c.bezierCurveTo(w * 0.3, h * 0.2, w * 0.6, h * 1.1, w * 0.95, h * 0.3); c.stroke();
  for (let i = 0; i < 30; i++) { c.strokeStyle = 'rgba(60,90,30,.35)'; c.lineWidth = 5; const x = r() * w, y = r() * h; c.beginPath(); c.arc(x, y, 20 + r() * 30, 0, 4); c.stroke(); }
  starPath(c, w / 2, h / 2, h * 0.22, h * 0.09, 8); c.fillStyle = 'rgba(230,190,90,.5)'; c.fill();
};
export const tally = (c, w, h, r) => { c.strokeStyle = 'rgba(230,225,210,.6)'; c.lineWidth = 5; c.lineCap = 'round'; for (let k = 0; k < 6; k++) { const x = 20 + (k % 3) * 80, y = 20 + Math.floor(k / 3) * 110; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(x + i * 14, y + r() * 6); c.lineTo(x + i * 14 + r() * 4, y + 80); c.stroke(); } c.beginPath(); c.moveTo(x - 8, y + 65); c.lineTo(x + 55, y + 15); c.stroke(); } };
export const heartTag = (t, col = '#c02a3a') => (c, w, h) => { heartPath(c, w / 2, h / 2, w * 0.45); c.fillStyle = col; c.fill(); text(c, t, w / 2, h * 0.48, w * 0.6, h * 0.2, { fill: '#fff' }); };
