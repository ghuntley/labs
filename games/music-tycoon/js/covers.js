// Procedural sleeve art. Genre picks the layout language, theme the emblem, era the palette.
import { TAU, rect, circ, poly, line, lg, rg, star, text, mix, dark, light, alpha, canvas } from './art.js';
import { drawIcon } from './icons.js';
import { GENRES, THEMES, songTitle } from './data.js';
import { rng, hash } from './rng.js';

const PAL = [
  ['#f4e3c1', '#d9532b', '#2f5d62', '#e8a33d'], ['#2b1055', '#ff4f9a', '#ffb627', '#7ef9ff'], ['#120458', '#ff2e88', '#00e5ff', '#f9f871'],
  ['#e9e4d4', '#1f1f1f', '#d7263d', '#f4c20d'], ['#f7f7f2', '#1b998b', '#ff6b6b', '#2d3047'], ['#1a1033', '#c77dff', '#ff8fab', '#80ffdb'],
];
const LAYOUT = { rock: 'burst', pop: 'dots', folk: 'arch', soul: 'rings', jazz: 'blocks', country: 'arch', funk: 'waves', reggae: 'stripes', metal: 'spike', disco: 'burst', punk: 'ransom', synth: 'grid', hiphop: 'blocks', house: 'rings' };

export function paintCover(c, S, d, { label = true, artist = '' } = {}) {
  const g = GENRES[d.g], th = THEMES[d.t], era = d.era ?? 0, r = rng(hash(d.seed, d.g, d.t, 'art'));
  const P = PAL[era] ?? PAL[0];
  const swap = r.int(0, 2);
  const bg = swap === 0 ? P[0] : swap === 1 ? dark(g.color, 0.55) : mix(P[1], g.color, 0.5);
  let a = swap === 2 ? P[0] : g.color, b = P[1 + ((swap + r.int(1, 2)) % 3)], k = P[3] === b ? P[2] : P[3];
  if (a === bg) a = P[2];
  const u = S / 100;
  c.save(); c.beginPath(); c.rect(0, 0, S, S); c.clip(); c.scale(u, u);
  rect(c, 0, 0, 100, 100, bg);
  const cx = 50 + r.range(-6, 6), cy = label ? 45 : 50;
  let ink = light(a, 0.75);
  switch (LAYOUT[g.id]) {
    case 'burst': for (let i = 0; i < 16; i++) { const an = i / 16 * TAU + r() * 0.05; poly(c, [cx, cy, cx + Math.cos(an) * 120, cy + Math.sin(an) * 120, cx + Math.cos(an + 0.2) * 120, cy + Math.sin(an + 0.2) * 120], alpha(i % 2 ? a : b, 0.55)); } circ(c, cx, cy, 25, dark(bg, 0.5)); break;
    case 'dots': rect(c, 0, 0, 100, 100, lg(c, 0, 0, 100, 100, a, b)); for (let i = 0; i < 14; i++) circ(c, r() * 100, r() * 100, 3 + r() * 12, alpha(i % 2 ? '#ffffff' : k, 0.35)); circ(c, cx + 3, cy + 3, 24, alpha('#000000', 0.2)); circ(c, cx, cy, 24, '#fff8ee'); ink = dark(g.color, 0.15); break;
    case 'arch': rect(c, 0, 0, 100, 100, '#f1e4c8'); c.beginPath(); c.moveTo(20, 78); c.lineTo(20, 40); c.arc(50, 40, 30, Math.PI, 0); c.lineTo(80, 78); c.fillStyle = lg(c, 0, 10, 0, 78, b, a); c.fill(); c.save(); c.clip(); circ(c, 50, 62, 34, alpha(dark(a, 0.4), 0.5)); circ(c, 20, 84, 30, dark(a, 0.5)); circ(c, 84, 86, 30, dark(a, 0.4)); c.restore(); break;
    case 'rings': for (let i = 9; i > 0; i--) circ(c, cx, cy, i * 9, [a, b, bg, k][i % 4]); circ(c, cx, cy, 22, dark(bg, 0.6)); break;
    case 'blocks': rect(c, 0, 0, 100, 100, era % 2 && era !== 3 ? '#16131f' : '#f1e9d8'); rect(c, 8, 8, 50, 84, dark(g.color, 0.25)); rect(c, 62, 8, 30, 40, P[1] === g.color ? P[2] : mix(P[1], '#e8453c', 0.3)); circ(c, 77, 70, 15, dark(k, 0.2)); rect(c, 8, 60, 50, 6, alpha('#000000', 0.3)); break;
    case 'waves': for (let j = 0; j < 9; j++) { c.beginPath(); for (let x = 0; x <= 100; x += 4) c.lineTo(x, j * 13 + Math.sin(x / 9 + j) * 5); c.lineTo(100, 120); c.lineTo(0, 120); c.fillStyle = [a, b, k, bg][j % 4]; c.fill(); } circ(c, cx, cy, 24, '#1c1030'); break;
    case 'stripes': ['#d8312b', '#f6c21c', '#1f9a4b'].forEach((col, i) => rect(c, 0, i * 34, 100, 34, col)); circ(c, cx, cy, 25, '#1c1a14'); ink = '#f6c21c'; break;
    case 'spike': rect(c, 0, 0, 100, 100, rg(c, cx, cy, 2, 70, dark(b, 0.3), '#0b0a0f')); star(c, cx, cy, 46, 11, 0.5, r() * 3, '#2a2733'); star(c, cx, cy, 34, 7, 0.55, r() * 3, '#8a1020'); ink = '#e8e8f0'; break;
    case 'ransom': rect(c, 0, 0, 100, 100, r.pick(['#ffe600', '#ff5fa2', '#f2f2f2'])); for (let i = 0; i < 7; i++) { c.save(); c.translate(r() * 100, r() * 100); c.rotate(r() - 0.5); rect(c, -20, -8, 40, 16, r.pick(['#111111', '#e8202a', '#ffffff'])); c.restore(); } c.save(); c.translate(cx, cy); c.rotate(-0.12); rect(c, -24, -24, 48, 48, '#111111'); c.restore(); ink = '#ffe600'; break;
    case 'grid': rect(c, 0, 0, 100, 100, lg(c, 0, 0, 0, 100, '#0d0221', '#541388', '#ff3864')); circ(c, 50, 52, 28, lg(c, 0, 24, 0, 80, '#f9c80e', '#ff3864')); rect(c, 0, 62, 100, 40, '#0d0221'); for (let i = -8; i <= 8; i++) line(c, [50 + i * 4, 62, 50 + i * 22, 100], '#2de2e6', 0.6); for (let i = 0; i < 6; i++) line(c, [0, 63 + i * i * 1.4, 100, 63 + i * i * 1.4], '#2de2e6', 0.6); ink = '#ffffff'; break;
  }
  const L = LAYOUT[g.id];
  const ex = L === 'arch' || L === 'grid' ? 50 : L === 'blocks' ? 33 : cx, ey = L === 'arch' ? 46 : L === 'grid' ? 46 : L === 'blocks' ? 36 : cy;
  if (L === 'blocks') ink = '#ffffff';
  drawIcon(c, th.icon, ex + 1.5, ey + 2, 32, 'rgba(0,0,0,0.3)');
  drawIcon(c, th.icon, ex, ey, 32, ink);
  if (d.g2 >= 0 && d.g2 !== undefined) { circ(c, 86, 14, 9, GENRES[d.g2].color); circ(c, 86, 14, 4, '#fff'); }
  if (label) {
    rect(c, 0, 76, 100, 24, 'rgba(15,10,25,0.78)');
    text(c, songTitle(d.t, d.n ?? 0), 50, artist ? 85 : 88, 10, '#fff8ee', { font: 'Shrikhand', weight: 400, max: 90 });
    if (artist) text(c, artist.toUpperCase(), 50, 94.5, 5.5, light(g.color, 0.5), { weight: 700, max: 90 });
  }
  // print wear for older sleeves
  if (era <= 1) { c.strokeStyle = 'rgba(255,255,255,0.10)'; c.lineWidth = 2.5; c.beginPath(); c.arc(50, 50, 44, 0, TAU); c.stroke(); }
  rect(c, 0, 0, 100, 100, lg(c, 0, 0, 100, 100, 'rgba(255,255,255,0.14)', 'rgba(255,255,255,0)', 'rgba(0,0,0,0.15)'));
  c.restore();
}

const urls = new Map();
export function coverURL(d, size = 160, opts) {
  const key = [d.g, d.g2, d.t, d.seed, d.era, d.n, size, opts?.label, opts?.artist].join();
  let u = urls.get(key);
  if (!u) {
    const k = canvas(size, size); paintCover(k.getContext('2d'), size, d, opts);
    u = k.toDataURL('image/png');
    if (urls.size > 200) urls.delete(urls.keys().next().value);
    urls.set(key, u);
  }
  return u;
}
