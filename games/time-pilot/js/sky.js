// Painted parallax skies, one per era. Layers wrap forever in both axes.
import { canvas, lin, rad, ell, circ, poly, rgba } from './paint.js';
import { rng, TAU } from './tuning.js';

export const LOOKS = [
  { // 1910 golden morning
    sky: ['#3f7fc4', '#79b4dc', '#f3d9b0', '#f6b98a'], sun: [0.74, 0.6, '#fff1c9', 1],
    cloud: ['#fffaf0', '#f4d6c4', '#a898b8'], haze: '#f7dcc0', ink: '#2a1c2e', accent: '#ffcf5a',
    trail: '255,250,240', decor: 'balloons', ui: '#ffd27a',
  },
  { // 1940 storm front
    sky: ['#1f2b3d', '#3d5068', '#6b7f92', '#8d9aa3'], sun: [0.25, 0.3, '#cfe0f0', 0.45],
    cloud: ['#b4c2d0', '#71829a', '#36425a'], haze: '#7d8c9a', ink: '#0e1420', accent: '#ffb84a',
    trail: '220,230,240', decor: 'storm', ui: '#a9d4ff',
  },
  { // 1970 monsoon
    sky: ['#1d4a52', '#4f7f72', '#c9a765', '#e8924a'], sun: [0.3, 0.58, '#ffd890', 0.9],
    cloud: ['#ffe6b0', '#c0a888', '#56706e'], haze: '#c8b48a', ink: '#14201c', accent: '#ffb347',
    trail: '255,240,210', decor: 'monsoon', ui: '#ffc46b',
  },
  { // 1982 stratosphere sunset
    sky: ['#120c3a', '#3d1f78', '#b23a7e', '#ff8a4c'], sun: [0.66, 0.7, '#ffb36b', 1],
    cloud: ['#ffc09a', '#c85a90', '#4a2470'], haze: '#e0607e', ink: '#12082a', accent: '#ff5fa8',
    trail: '255,200,230', decor: 'synth', ui: '#ff8ac8',
  },
  { // 2001 far orbit
    sky: ['#05040f', '#0d0b2a', '#1a1040', '#0a1830'], sun: [0.8, 0.25, '#7fe8ff', 0.6],
    cloud: ['#7a5cff', '#c04fd8', '#2a8fd8'], haze: '#1a1040', ink: '#05040f', accent: '#4de8ff',
    trail: '120,230,255', decor: 'space', ui: '#6ff0ff',
  },
];

// ---- value-noise fbm for volumetric clouds and nebulae
function makeNoise(seed) {
  const r = rng(seed), N = 256, tab = new Float32Array(N * N);
  for (let i = 0; i < tab.length; i++) tab[i] = r();
  const at = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
    const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
    const x0 = xi & 255, x1 = (xi + 1) & 255, y0 = (yi & 255) << 8, y1 = ((yi + 1) & 255) << 8;
    const a = tab[y0 | x0], b = tab[y0 | x1], c = tab[y1 | x0], d = tab[y1 | x1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, y, oct = 5) => {
    let s = 0, amp = 0.5, f = 1, n = 0;
    for (let i = 0; i < oct; i++) { s += at(x * f + i * 17.3, y * f + i * 9.1) * amp; n += amp; amp *= 0.5; f *= 2.03; }
    return s / n;
  };
}
let NOISE;
const noise = () => (NOISE ||= makeNoise(1910));
const rgb = h => { const n = parseInt(h.slice(1), 16); return [n >> 16, (n >> 8) & 255, n & 255]; };
const mixc = (a, b, t) => '#' + rgb(a).map((v, i) => Math.round(v + (rgb(b)[i] - v) * t).toString(16).padStart(2, '0')).join('');
const sstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Volumetric cumulus: a lumpy envelope eroded by fbm, lit by marching toward the sun.
function cumulus(seed, [hi, mid, lo], w = 320, h = 170, o = {}) {
  const { stretch = 1, tall = 1, lx = -0.5, ly = -1, cover = 0 } = o;
  const fbm = noise(), r = rng(seed), c = canvas(w, h), g = c.getContext('2d');
  const blobs = [];
  const nb = 7;
  for (let i = 0; i < nb; i++) {
    const t = (i + 0.5) / nb, hump = Math.sin(t * Math.PI);
    const rad = (0.16 + 0.2 * hump) * r.range(0.8, 1.2);
    blobs.push([0.24 + t * 0.52 + r.range(-0.03, 0.03), 0.68 - rad * 0.5 * tall - hump * 0.1 * tall * r(), rad * r.range(0.85, 1.1)]);
  }
  const D = new Float32Array(w * h), ox = r() * 100, oy = r() * 100, asp = w / h;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w, v = y / h;
    let env = 0;
    for (const [bx, by, br] of blobs) {
      const dx = (u - bx) * asp / (br * 1.35 * Math.min(stretch, 1.3)), dy = (v - by) / (br * (v > by ? 0.75 : 1.1));
      const d = 1 - (dx * dx + dy * dy);
      if (d > env) env = d;
    }
    const edge = sstep(0.95, 0.7, v) * sstep(0, 0.14, u) * sstep(1, 0.86, u) * sstep(0, 0.14, v);
    if (env <= 0 || edge <= 0) continue;
    const n = fbm(ox + u * 5 * asp / 1.8 / stretch, oy + v * 5, 5);
    D[y * w + x] = sstep(0.0, 0.5, (env * 0.9 + (n - 0.5) * 1.5 - 0.12 + cover) * Math.min(1, env * 4)) * edge;
  }
  const img = g.createImageData(w, h), px = img.data, A = rgb(hi), B = rgb(mid), C = rgb(lo);
  const steps = [3, 7, 12, 19, 28];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const d = D[y * w + x];
    if (d <= 0.003) continue;
    let occ = 0;
    for (const s of steps) {
      const sx = (x + lx * s) | 0, sy = (y + ly * s) | 0;
      if (sx >= 0 && sy >= 0 && sx < w && sy < h) occ += D[sy * w + sx];
    }
    let L = Math.exp(-occ * 0.42) * 1.05 + (0.62 - y / h) * 0.55 * (ly < 0 ? 1 : -0.6);
    L = Math.min(1, Math.max(0, L));
    const i = (y * w + x) * 4;
    const [P, Q, k] = L > 0.5 ? [B, A, (L - 0.5) * 2] : [C, B, L * 2];
    px[i] = P[0] + (Q[0] - P[0]) * k; px[i + 1] = P[1] + (Q[1] - P[1]) * k; px[i + 2] = P[2] + (Q[2] - P[2]) * k;
    px[i + 3] = d * 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function soften(c, px) {
  const o = canvas(c.width, c.height), g = o.getContext('2d');
  if ('filter' in g) { g.filter = `blur(${px}px)`; g.drawImage(c, 0, 0); return o; }
  return c;
}

function wisp(seed, col, w = 256, h = 80) {
  const fbm = noise(), c = canvas(w, h), g = c.getContext('2d'), img = g.createImageData(w, h), [R, G, B] = rgb(col);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const u = x / w * 2 - 1, v = y / h * 2 - 1, env = Math.max(0, 1 - u * u - v * v);
    if (!env) continue;
    const n = fbm(seed * 13 + x / 70, seed * 7 + y / 16, 4);
    const i = (y * w + x) * 4;
    img.data[i] = R; img.data[i + 1] = G; img.data[i + 2] = B; img.data[i + 3] = 255 * env * sstep(0.35, 0.75, n) * 0.8;
  }
  g.putImageData(img, 0, 0);
  return c;
}

function nebula(seed, cols, size = 256) {
  const fbm = noise(), c = canvas(size, size), g = c.getContext('2d'), img = g.createImageData(size, size);
  const [A, B, C] = cols.map(rgb);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = x / size * 2 - 1, v = y / size * 2 - 1, env = Math.max(0, 1 - Math.hypot(u, v * 1.25));
    if (!env) continue;
    const qx = fbm(seed * 10 + x / 60, y / 60, 3), qy = fbm(x / 60, seed * 10 + y / 60 + 40, 3);
    const n = fbm(x / 50 + qx * 3 + seed, y / 50 + qy * 3, 5), m = fbm(x / 80 + 70 + seed, y / 80, 3);
    const d = sstep(0.38, 0.8, n) * sstep(0, 0.6, env);
    const k = sstep(0.35, 0.65, m), hot = sstep(0.6, 0.85, n);
    const i = (y * size + x) * 4;
    for (let j = 0; j < 3; j++) { const base = C[j] + ((A[j] + (B[j] - A[j]) * k) - C[j]) * sstep(0.1, 0.7, d); img.data[i + j] = base + (255 - base) * hot * 0.5; }
    img.data[i + 3] = 255 * Math.min(1, d * 0.9);
  }
  g.putImageData(img, 0, 0);
  return c;
}

// Tileable silhouette strip for the far horizon.
function ridge(seed, w, h, col, top, amp, rough, kind, haze) {
  const fbm = noise(), r = rng(seed), c = canvas(w, h), g = c.getContext('2d');
  const ph = [r() * 6, r() * 6, r() * 6, r() * 6];
  const f = x => { const a = x / w * TAU; return Math.sin(a * 2 + ph[0]) * 0.5 + Math.sin(a * 5 + ph[1]) * 0.28 + Math.sin(a * 11 + ph[2]) * 0.14 * rough + Math.sin(a * 29 + ph[3]) * 0.08 * rough + Math.sin(a * 61 + ph[0]) * 0.04 * rough; };
  g.fillStyle = col;
  if (kind === 'city') {
    let x = 0;
    const lights = [];
    while (x < w) {
      const bw = Math.min(w - x, r.range(14, 40)), bh = amp * (0.25 + Math.max(0, f(x) + 0.5) * r.range(0.5, 1.3));
      g.fillRect(x, top - bh + amp * 0.5, bw + 1, h);
      if (r() < 0.2) g.fillRect(x + bw / 2 - 1, top - bh + amp * 0.5 - 18, 2, 20);
      for (let i = 0; i < bh / 6; i++) lights.push([x + r.range(2, bw - 3), top - bh + amp * 0.5 + r.range(4, bh + 40)]);
      x += bw + r.range(0, 4);
    }
    for (const [lx, ly] of lights) { g.fillStyle = r() < 0.7 ? 'rgba(255,210,140,.7)' : 'rgba(120,230,255,.7)'; g.fillRect(lx, ly, 2, 2); }
  } else if (kind === 'karst') {
    g.fillRect(0, top + amp * 0.4, w, h);
    for (let i = 0; i < 16; i++) {
      const x = r() * w, bw = r.range(18, 46), bh = amp * r.range(0.5, 1.5);
      for (const o of [-w, 0, w]) {
        g.beginPath(); g.moveTo(x + o - bw * 1.5, h); g.lineTo(x + o - bw * 1.3, top + amp * 0.5);
        g.bezierCurveTo(x + o - bw, top, x + o - bw * 0.9, top + amp * 0.5 - bh, x + o, top + amp * 0.5 - bh);
        g.bezierCurveTo(x + o + bw * 0.9, top + amp * 0.5 - bh, x + o + bw, top, x + o + bw * 1.3, top + amp * 0.5); g.lineTo(x + o + bw * 1.5, h); g.fill();
      }
    }
  } else if (kind === 'deck') {
    // rolling cloud sea, built from overlapping cumulus so it tiles cleanly
    const puffs = [0, 1, 2].map(k => cumulus(seed * 5 + k, [col, mixc(col, haze, 0.5), haze], 256, 130, { cover: 0.1 }));
    g.fillStyle = lin(g, 0, top, 0, h, rgba(haze, 0), rgba(haze, 1)); g.fillRect(0, top, w, h - top);
    g.fillStyle = haze; g.fillRect(0, h - 30, w, 30);
    for (let row = 0; row < 3; row++) for (let i = 0; i < 9; i++) {
      const im = puffs[(i + row) % 3], pw = r.range(220, 340), ph = pw * 0.5, x = (i / 9) * w + r.range(-30, 30) + row * 50, y = top - 70 + row * 38 + r.range(-10, 10);
      for (const o of [-w, 0, w]) g.drawImage(im, x + o - pw / 2, y, pw, ph);
    }
    g.globalCompositeOperation = 'source-atop';
    g.fillStyle = lin(g, 0, top + 20, 0, h, rgba(haze, 0), rgba(haze, 0.9)); g.fillRect(0, 0, w, h);
    return c;
  } else {
    g.beginPath(); g.moveTo(0, h);
    for (let x = 0; x <= w; x += 4) { let v = f(x); if (kind === 'peak') v = v * 0.8 + (0.35 - Math.abs(Math.sin(x / w * TAU * 3 + ph[1]))) * 0.9; g.lineTo(x, top - v * amp); }
    g.lineTo(w, h); g.fill();
  }
  if (haze) { g.globalCompositeOperation = 'source-atop'; g.fillStyle = lin(g, 0, top - amp * 0.5, 0, h, rgba(haze, 0), rgba(haze, 0.85)); g.fillRect(0, 0, w, h); }
  return c;
}

function tint(c, col, a) {
  const o = canvas(c.width, c.height), g = o.getContext('2d');
  g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-atop'; g.globalAlpha = a; g.fillStyle = col; g.fillRect(0, 0, c.width, c.height);
  return o;
}

function balloon(a, b) {
  const c = canvas(80, 110), g = c.getContext('2d');
  g.translate(40, 40);
  const p = () => { g.beginPath(); g.moveTo(-8, 36); g.bezierCurveTo(-50, 0, -30, -38, 0, -38); g.bezierCurveTo(30, -38, 50, 0, 8, 36); g.closePath(); };
  p(); g.fillStyle = b; g.fill(); g.save(); g.clip();
  g.fillStyle = a; for (const x of [-24, 0, 24]) { ell(g, x, 0, 7, 44); g.fill(); }
  g.fillStyle = lin(g, -30, -30, 30, 30, 'rgba(255,255,255,.4)', 'rgba(0,0,0,0)', 'rgba(40,10,40,.45)'); g.fillRect(-40, -40, 80, 80);
  g.restore();
  g.strokeStyle = '#5a4030'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(-8, 36); g.lineTo(-5, 48); g.moveTo(8, 36); g.lineTo(5, 48); g.stroke();
  g.fillStyle = '#7a5230'; g.fillRect(-6, 47, 12, 10);
  return c;
}

function planet(R, a, b, ring) {
  const S = R * 4.4, c = canvas(S, S), g = c.getContext('2d'), r = rng(R);
  g.translate(S / 2, S / 2);
  g.fillStyle = rad(g, 0, 0, R * 0.9, R * 1.5, rgba(a, 0.45), rgba(a, 0)); circ(g, 0, 0, R * 1.5); g.fill();
  const rings = front => {
    if (!ring) return;
    g.save(); g.rotate(-0.35); g.scale(1, 0.26);
    for (let i = 0; i < 9; i++) {
      g.beginPath(); g.arc(0, 0, R * (1.35 + i * 0.08), front ? 0 : Math.PI, front ? Math.PI : TAU);
      g.strokeStyle = rgba(i % 3 ? ring : '#ffffff', 0.18 + ((i * 7) % 5) * 0.07); g.lineWidth = R * 0.07; g.stroke();
    }
    g.restore();
  };
  rings(false);
  g.save(); circ(g, 0, 0, R); g.clip();
  g.fillStyle = lin(g, 0, -R, 0, R, a, b); g.fillRect(-R, -R, R * 2, R * 2);
  g.rotate(-0.35);
  for (let i = 0; i < 18; i++) { g.fillStyle = rgba(i % 2 ? '#ffffff' : b, r.range(0.05, 0.2)); g.fillRect(-R * 1.2, r.range(-R, R), R * 2.4, r.range(3, R * 0.14)); }
  g.rotate(0.35);
  g.fillStyle = rad(g, -R * 0.45, -R * 0.45, R * 0.1, R * 1.9, [0, 'rgba(255,255,255,.25)'], [0.4, 'rgba(10,5,30,0)'], [0.75, 'rgba(8,4,24,.85)'], [1, 'rgba(8,4,24,1)']);
  g.fillRect(-R, -R, R * 2, R * 2);
  g.restore();
  rings(true);
  return c;
}

export class Sky {
  constructor() { this.cache = []; this.flash = 0; this.boltT = 3; this.r = rng(99); }

  get(i) { return (this.cache[i] ||= this.build(i)); }

  build(i) {
    const L = LOOKS[i], r = rng(100 + i * 17);
    const S = { L, layers: [], i, horizon: [] };
    const layer = (depth, size, items, alpha = 1, front = false) => S.layers.push({ depth, size, items, alpha, front });
    const scatter = (n, size, make) => Array.from({ length: n }, (_, k) => ({ x: ((k * 0.618 + r() * 0.3) % 1) * size, y: (k + r()) / n * size, ...make(k) }));
    S.motes = Array.from({ length: 46 }, () => [r() * 1600, r() * 1600, r()]);
    if (L.decor === 'space') {
      const neb = [nebula(3, ['#8a5cff', '#ff4fc8', '#1a1060']), nebula(8, ['#2ab8ff', '#7a5cff', '#0c1450']), nebula(14, ['#ff6a9a', '#8a3cff', '#2a0c40'])];
      S.planet = planet(150, '#d8a0f0', '#3a2a8a', '#ffd0f0');
      S.moon = planet(46, '#9fe8ff', '#2a4a8a');
      S.stars = [0, 1, 2].map(k => Array.from({ length: 110 - k * 35 }, () => [r() * 1400, r() * 1400, r.range(0.7, 1.5) + k * 0.6, r() * TAU]));
      layer(0.08, 2000, scatter(5, 2000, k => ({ img: neb[k % 3], s: r.range(3.5, 5.5) })), 0.6);
      layer(0.3, 1800, scatter(3, 1800, k => ({ img: neb[(k + 1) % 3], s: r.range(2.5, 3.5) })), 0.3);
      const dust = wisp(7, '#8a7cff');
      layer(1.5, 1600, scatter(3, 1600, () => ({ img: dust, s: 3 })), 0.3, true);
      return S;
    }
    const shape = [{ lx: 0.6, ly: -0.8 }, { lx: -0.5, ly: -0.9, cover: 0.12 }, { lx: -0.7, ly: -0.7, stretch: 1.2 }, { lx: 0.3, ly: 0.9, stretch: 1.8, tall: 0.5 }][i];
    const cl = [0, 1, 2, 3].map(k => cumulus(i * 10 + k + 1, L.cloud, 320, i === 3 ? 120 : 180, shape));
    const far = cl.map(c => tint(c, L.haze, 0.5));
    const mid = cl.map(c => tint(c, L.haze, 0.22));
    const ws = wisp(i + 40, L.cloud[0]);
    const H = (img, depth, y, alpha = 1) => S.horizon.push({ img, depth, y, alpha });
    if (i === 0) {
      H(ridge(1, 1024, 200, '#a9a8c8', 90, 70, 1.2, 'peak', '#f6d2b0'), 0.02, 0.0, 0.8);
      H(ridge(2, 1024, 200, '#c99a8a', 120, 40, 0.6, 'hill', '#f8d8b8'), 0.04, 0.05, 0.9);
      H(ridge(3, 1024, 220, '#fff1dc', 110, 0, 1, 'deck', '#e0a898'), 0.07, 0.16);
    } else if (i === 1) {
      H(ridge(4, 1024, 200, '#56657a', 100, 60, 1.4, 'peak', '#8d9aa3'), 0.02, 0.02, 0.8);
      H(ridge(5, 1024, 220, '#9aa8b8', 110, 0, 1, 'deck', '#46546a'), 0.06, 0.16);
    } else if (i === 2) {
      H(ridge(6, 1024, 240, '#7f8f78', 150, 110, 1, 'karst', '#e0b878'), 0.02, -0.04, 0.75);
      H(ridge(7, 1024, 240, '#4f6f5c', 170, 90, 1, 'karst', '#d8a868'), 0.04, 0.03, 0.9);
      H(ridge(8, 1024, 220, '#f2d8a0', 110, 0, 1, 'deck', '#b88a60'), 0.07, 0.16);
    } else {
      H(ridge(9, 1024, 200, '#5a2470', 110, 60, 1.3, 'peak', '#ff7a6a'), 0.02, 0.02, 0.85);
      H(ridge(10, 1024, 200, '#2a1450', 120, 90, 1, 'city', '#c0407a'), 0.04, 0.02, 0.95);
      H(ridge(11, 1024, 220, '#ff9a8a', 110, 0, 1, 'deck', '#7a2a80'), 0.07, 0.16);
    }
    layer(0.12, 2400, scatter(10, 2400, k => ({ img: far[k % 4], s: r.range(1.4, 2.4) })), 0.8);
    if (L.decor === 'balloons') {
      const b = [balloon('#e0503a', '#ffe9c0'), balloon('#3a7ad0', '#ffe08a'), balloon('#e8a030', '#fff4e0')].map(c => tint(c, L.haze, 0.4));
      layer(0.25, 2200, scatter(4, 2200, k => ({ img: b[k % 3], s: r.range(0.5, 0.9), bob: r() * 6 })), 0.85);
    }
    if (L.decor === 'synth') S.stars = [Array.from({ length: 90 }, () => [r(), r() * 0.45, r.range(0.5, 1.6), r() * TAU])];
    layer(0.4, 2000, scatter(6, 2000, k => ({ img: mid[k % 4], s: r.range(1.5, 2.3) })), 0.85);
    layer(0.7, 1800, scatter(5, 1800, () => ({ img: ws, s: r.range(2.4, 3.6) })), 0.7);
    layer(1, 2400, scatter(4, 2400, k => ({ img: cl[(k + 2) % 4], s: r.range(1.5, 2.2) })), 0.6);
    const fw = wisp(i + 80, L.cloud[0]);
    layer(1.6, 1800, scatter(4, 1800, () => ({ img: fw, s: r.range(3, 4.5) })), 0.5, true);
    return S;
  }

  backdrop(S, W, H) {
    const key = W + 'x' + H;
    if (S.key === key) return S.bg;
    const L = S.L, c = canvas(Math.ceil(W / 2), Math.ceil(H / 2)), g = c.getContext('2d'), w = c.width, h = c.height;
    g.fillStyle = lin(g, 0, 0, 0, h, [0, L.sky[0]], [0.4, L.sky[1]], [0.75, L.sky[2]], [1, L.sky[3]]);
    g.fillRect(0, 0, w, h);
    const [sx, sy, sc, sa] = L.sun, x = sx * w, y = sy * h, R = Math.max(w, h);
    g.fillStyle = rad(g, x, y, 0, R * 0.7, [0, rgba(sc, 0.85 * sa)], [0.2, rgba(sc, 0.35 * sa)], [1, rgba(sc, 0)]);
    g.fillRect(0, 0, w, h);
    if (i3(L)) {
      const r = rng(4), rc = canvas(w, h), q = rc.getContext('2d');
      for (let i = 0; i < 12; i++) {
        const a = L.decor === 'storm' ? r.range(0.9, 2.0) : r.range(-Math.PI, 0.3), s = r.range(0.02, 0.07);
        q.fillStyle = lin(q, x, y, x + Math.cos(a) * R * 0.7, y + Math.sin(a) * R * 0.7, rgba(sc, 0.16), rgba(sc, 0));
        poly(q, [x, y, x + Math.cos(a - s) * R, y + Math.sin(a - s) * R, x + Math.cos(a + s) * R, y + Math.sin(a + s) * R]); q.fill();
      }
      g.globalCompositeOperation = 'lighter'; g.drawImage(soften(rc, 6), 0, 0); g.globalCompositeOperation = 'source-over';
    }
    if (L.decor === 'synth') {
      const sr = Math.min(w, h) * 0.2;
      const sc2 = canvas(sr * 2, sr * 2), q = sc2.getContext('2d');
      q.fillStyle = lin(q, 0, 0, 0, sr * 2, '#fff3a0', '#ff9a4a', '#ff3a8a'); circ(q, sr, sr, sr); q.fill();
      q.globalCompositeOperation = 'destination-out';
      for (let i = 0; i < 7; i++) q.fillRect(0, sr * (1.05 + i * 0.14), sr * 2, sr * (0.02 + i * 0.014));
      g.globalAlpha = 0.85; g.drawImage(sc2, x - sr, y - sr); g.globalAlpha = 1;
    } else if (L.decor !== 'space' && L.decor !== 'storm') {
      const sr = Math.min(w, h) * 0.07;
      g.fillStyle = rad(g, x, y, sr * 0.8, sr * 1.3, 'rgba(255,252,240,1)', rgba(sc, 0)); circ(g, x, y, sr * 1.3); g.fill();
    }
    S.key = key; S.bg = c;
    return c;
  }

  // cam in world units; z = pixels per unit
  draw(g, i, W, H, cx, cy, z, t, dt, fx = 1) {
    const S = this.get(i), L = S.L;
    g.drawImage(this.backdrop(S, W, H), 0, 0, W, H);
    const wrap = (v, m) => ((v % m) + m) % m;
    if (L.decor === 'space') {
      const px = wrap(W * 0.72 - cx * 0.03 * z + 600, W + 1200) - 600, py = wrap(H * 0.4 - cy * 0.03 * z + 600, H + 1200) - 600;
      const ps = Math.min(W, H) / 760;
      g.globalAlpha = 0.7;
      g.drawImage(S.planet, px - S.planet.width * ps / 2, py - S.planet.height * ps / 2, S.planet.width * ps, S.planet.height * ps);
      const mx = wrap(W * 0.18 - cx * 0.05 * z + 200, W + 400) - 200, my = wrap(H * 0.7 - cy * 0.05 * z + 200, H + 400) - 200;
      g.drawImage(S.moon, mx - S.moon.width * ps / 2, my - S.moon.height * ps / 2, S.moon.width * ps, S.moon.height * ps);
      g.globalAlpha = 1;
      S.stars.forEach((st, k) => {
        const d = [0.05, 0.15, 0.35][k] * z, span = 1400 * Math.max(1, z);
        g.fillStyle = k === 2 ? '#cfefff' : '#ffffff';
        for (const [x, y, s, p] of st) {
          const X = wrap(x * Math.max(1, z) - cx * d, span), Y = wrap(y * Math.max(1, z) - cy * d, span);
          g.globalAlpha = 0.45 + 0.4 * Math.sin(t * 1.5 + p);
          for (let ox = X; ox < W; ox += span) for (let oy = Y; oy < H; oy += span) g.fillRect(ox, oy, s * Math.max(1, z * 0.8), s * Math.max(1, z * 0.8));
        }
      });
      g.globalAlpha = 1;
    } else if (S.stars) {
      g.fillStyle = '#fff';
      for (const [x, y, s, p] of S.stars[0]) { g.globalAlpha = (1 - y / 0.45) * (0.5 + 0.4 * Math.sin(t * 2 + p)); g.fillRect(wrap(x * W - cx * 0.02, W), y * H, s * 1.3, s * 1.3); }
      g.globalAlpha = 1;
    }
    if (L.decor === 'storm') this.storm(g, S, W, H, cx, z, t, dt, fx);
    let first = true;
    for (const ly of S.layers) {
      if (ly.front || (this.low && ly.depth === 0.7)) continue;
      this.layer(g, ly, W, H, cx, cy, z, t);
      if (first) { this.horizon(g, S, W, H, cx, cy, z); first = false; }
    }
    if (L.decor === 'balloons') this.birds(g, W, H, cx, cy, z, t);
  }

  // The far horizon drifts with altitude but never leaves the frame entirely.
  horizon(g, S, W, H, cx, cy, z) {
    const lift = Math.tanh(cy / 6000) * 0.12;
    const sc = Math.max(H / 720, W / 1500) * 1.25;
    for (const hz of S.horizon) {
      const k = sc * 1.25;
      const w = hz.img.width * k, h = hz.img.height * k;
      const y = H * (1.06 + hz.y - lift * (1 + hz.depth * 10)) - h;
      g.globalAlpha = hz.alpha;
      for (let x = -((((cx * hz.depth * z) % w) + w) % w); x < W; x += w) g.drawImage(hz.img, Math.floor(x), y, Math.ceil(w) + 1, h);
      if (y + h < H) g.drawImage(hz.img, 0, hz.img.height - 2, hz.img.width, 1, 0, y + h - 1, W, H - y - h + 2);
    }
    g.globalAlpha = 1;
  }

  layer(g, ly, W, H, cx, cy, z, t) {
    const size = ly.size, ox = cx * ly.depth - t * 6 * ly.depth, oy = cy * ly.depth;
    const hw = W / 2 / z, hh = H / 2 / z;
    g.globalAlpha = ly.alpha;
    for (const it of ly.items) {
      const w = it.img.width * it.s, h = it.img.height * it.s;
      let x = wrapNear(it.x - ox, size), y = wrapNear(it.y - oy, size);
      if (it.bob !== undefined) y += Math.sin(t * 0.8 + it.bob) * 8;
      for (let X = x - size * Math.ceil((hw + w) / size); X < hw + w; X += size) {
        if (X + w / 2 < -hw || X - w / 2 > hw) continue;
        for (let Y = y - size * Math.ceil((hh + h) / size); Y < hh + h; Y += size) {
          if (Y + h / 2 < -hh || Y - h / 2 > hh) continue;
          g.drawImage(it.img, W / 2 + (X - w / 2) * z, H / 2 + (Y - h / 2) * z, w * z, h * z);
        }
      }
    }
    g.globalAlpha = 1;
  }

  front(g, i, W, H, cx, cy, z, t, vx, vy) {
    const S = this.get(i), L = S.L;
    if (!this.low) for (const ly of S.layers) if (ly.front) this.layer(g, ly, W, H, cx, cy, z, t);
    // speed motes sell the sense of flight in empty sky
    const span = 1600, rain = L.decor === 'monsoon' || L.decor === 'storm';
    const motes = S.motes;
    g.strokeStyle = `rgba(${L.trail},${rain ? 0.28 : 0.3})`; g.lineWidth = Math.max(1, 1.6 * z); g.lineCap = 'round';
    g.beginPath();
    const fall = rain ? 700 : 0, drift = rain ? -120 : 0;
    for (const [mx, my, k] of motes) {
      const d = 0.8 + k * 0.8;
      const x = wrapNear(mx - cx * d + t * drift, span), y = wrapNear(my - cy * d + t * fall, span);
      const X = W / 2 + x * z, Y = H / 2 + y * z;
      if (X < -50 || Y < -50 || X > W + 50 || Y > H + 50) continue;
      const len = 0.05 * d;
      g.moveTo(X, Y); g.lineTo(X + (vx * d - drift) * len * z + 0.1, Y + (vy * d - fall) * len * z);
    }
    g.stroke();
  }

  storm(g, S, W, H, cx, z, t, dt, fx) {
    // searchlights
    g.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 3; i++) {
      const x = ((i * 0.37 + 0.15) * W - cx * 0.05 * z) % (W * 1.4), X = ((x % (W * 1.4)) + W * 1.4) % (W * 1.4) - W * 0.2;
      const a = -Math.PI / 2 + Math.sin(t * 0.4 + i * 2) * 0.5, len = H * 1.3;
      g.fillStyle = lin(g, X, H, X + Math.cos(a) * len, H + Math.sin(a) * len, 'rgba(200,225,255,.09)', 'rgba(200,225,255,0)');
      poly(g, [X - 6, H + 10, X + 6, H + 10, X + Math.cos(a + 0.05) * len, H + Math.sin(a + 0.05) * len, X + Math.cos(a - 0.05) * len, H + Math.sin(a - 0.05) * len]); g.fill();
    }
    g.globalCompositeOperation = 'source-over';
    this.boltT -= dt;
    if (this.boltT <= 0) {
      this.boltT = 4 + this.r() * 6; this.flash = 1;
      let x = this.r() * W, y = 0; this.bolt = [x, y];
      while (y < H * 0.6) { x += this.r.range(-40, 40) * z; y += this.r.range(20, 50) * z; this.bolt.push(x, y); }
    }
    if (this.flash > 0) {
      this.flash = Math.max(0, this.flash - dt * 2.5);
      const a = this.flash * fx;
      if (a > 0) {
        g.fillStyle = `rgba(210,225,255,${a * 0.22})`; g.fillRect(0, 0, W, H);
        g.strokeStyle = `rgba(235,245,255,${a})`; g.lineWidth = 2.5 * z; poly(g, this.bolt, false); g.stroke();
      }
    }
  }

  birds(g, W, H, cx, cy, z, t) {
    g.strokeStyle = 'rgba(70,50,70,.45)'; g.lineWidth = 1.6 * z; g.beginPath();
    for (let f = 0; f < 2; f++) {
      const bx = wrapNear(f * 900 + t * 30 - cx * 0.5, 1800), by = wrapNear(f * 700 - cy * 0.5, 1800);
      for (let i = 0; i < 6; i++) {
        const X = W / 2 + (bx - Math.abs(i - 2.5) * 22) * z, Y = H / 2 + (by + (i - 2.5) * 14) * z, fl = Math.sin(t * 9 + i) * 4 * z, s = 7 * z;
        g.moveTo(X - s, Y - fl); g.quadraticCurveTo(X - s / 2, Y - s / 2, X, Y); g.quadraticCurveTo(X + s / 2, Y - s / 2, X + s, Y - fl);
      }
    }
    g.stroke();
  }
}

const i3 = L => L.decor === 'balloons' || L.decor === 'monsoon' || L.decor === 'storm';
function wrapNear(v, m) { return ((((v + m / 2) % m) + m) % m) - m / 2; }

// Noise-driven fireball flipbook shared with the effects atlas.
export function blastFrames(seed, ramp, N = 14, S = 80) {
  const fbm = noise(), cols = ramp.map(rgb), out = [];
  const base = new Float32Array(S * S), det = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { base[y * S + x] = fbm(seed * 31 + x / 14, y / 14, 4); det[y * S + x] = fbm(seed * 17 + 90 + x / 7, y / 7, 3); }
  for (let f = 0; f < N; f++) {
    const k = f / (N - 1), c = canvas(S, S), g = c.getContext('2d'), img = g.createImageData(S, S);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const u = x / S * 2 - 1, v = y / S * 2 - 1, d = Math.hypot(u, v);
      if (d >= 1) continue;
      const n = base[y * S + x], m = det[y * S + x];
      const shape = (1 - d) * 1.5 + (n - 0.5) * 1.3 - 0.25 - k * 0.55;
      const a = sstep(0, 0.18, shape) * (1 - sstep(0.75, 1, k));
      if (a <= 0) continue;
      const heat = Math.min(0.999, Math.max(0, 1.15 - shape * 0.9 - 0.55 + k * 1.25 + (m - 0.5) * 0.5 + d * 0.3));
      const q = heat * (cols.length - 1), i0 = Math.floor(q), fr = q - i0, A = cols[i0], B = cols[Math.min(cols.length - 1, i0 + 1)];
      const i = (y * S + x) * 4;
      for (let j = 0; j < 3; j++) img.data[i + j] = A[j] + (B[j] - A[j]) * fr;
      img.data[i + 3] = a * 255;
    }
    g.putImageData(img, 0, 0); out.push(c);
  }
  return out;
}
