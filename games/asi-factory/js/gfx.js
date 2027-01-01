// Canvas helpers and generated textures.
import { ATLAS } from './atlas.js';
import { rng } from './map.js';

export const K = Math.sin((38 * Math.PI) / 180); // screen rise per unit of height, matches the Blender rig
export const mk = (w, h) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.ceil(w)); c.height = Math.max(1, Math.ceil(h)); return c; };
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const ease = t => 1 - (1 - clamp(t, 0, 1)) ** 3;
export const easeIO = t => { t = clamp(t, 0, 1); return t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2; };
export const backOut = t => { t = clamp(t, 0, 1); const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };

export function rgb(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export const rgba = (hex, a) => { const [r, g, b] = rgb(hex); return `rgba(${r},${g},${b},${a})`; };
export function mix(h1, h2, t) { const a = rgb(h1), b = rgb(h2); return '#' + a.map((v, i) => Math.round(lerp(v, b[i], t)).toString(16).padStart(2, '0')).join(''); }

export const atlas = { img: null, ready: false };
export function loadAtlas() {
  return new Promise(res => {
    const img = new Image();
    img.onload = () => { atlas.img = img; atlas.ready = true; res(true); };
    img.onerror = () => res(false);
    img.src = new URL('../assets/atlas.webp', import.meta.url).href;
  });
}
// Draw a baked sprite with its anchor at (x, y) in the current transform's units (tiles).
export function spr(c, name, x, y, s = 1, sy = s) {
  const f = ATLAS[name];
  if (!f || !atlas.img) return;
  const k = 1 / f[6];
  c.drawImage(atlas.img, f[0], f[1], f[2], f[3], x - f[4] * k * s, y - f[5] * k * sy, f[2] * k * s, f[3] * k * sy);
}
const thumbs = {};
export function thumb(name, size = 96) {
  const key = name + size;
  if (thumbs[key]) return thumbs[key];
  const f = ATLAS[name];
  if (!f || !atlas.img) return '';
  const cv = mk(size, size), c = cv.getContext('2d');
  // frame the body, trimming most of the cast shadow
  const w = Math.min(f[2], f[4] * 2 + f[6] * 0.1), h = Math.min(f[3], f[5] + f[4] * 1.05);
  const k = (size * 0.94) / Math.max(w, h);
  c.drawImage(atlas.img, f[0], f[1], w, h, (size - w * k) / 2, (size - h * k) / 2, w * k, h * k);
  return (thumbs[key] = cv.toDataURL());
}

const glows = {};
export function glowTex(color) {
  if (glows[color]) return glows[color];
  const cv = mk(64, 64), c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, rgba(color, 1)); g.addColorStop(0.18, rgba(color, 0.55)); g.addColorStop(0.45, rgba(color, 0.16)); g.addColorStop(1, rgba(color, 0));
  c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  return (glows[color] = cv);
}
export function glow(c, color, x, y, r, a = 1) {
  if (a <= 0.01 || r <= 0) return;
  c.globalAlpha = a > 1 ? 1 : a;
  c.drawImage(glowTex(color), x - r, y - r, r * 2, r * 2);
}
let smoke;
export function smokeTex() {
  if (smoke) return smoke;
  smoke = mk(64, 64); const c = smoke.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, 'rgba(190,190,215,.55)'); g.addColorStop(0.5, 'rgba(150,150,180,.25)'); g.addColorStop(1, 'rgba(120,120,150,0)');
  c.fillStyle = g; c.fillRect(0, 0, 64, 64); return smoke;
}

// Tileable value noise for textures.
export function fbm(seed, size, octaves = 5, base = 4) {
  const out = new Float32Array(size * size), r = rng(seed);
  let amp = 0.5, tot = 0;
  for (let o = 0; o < octaves; o++) {
    const n = base << o, g = Float32Array.from({ length: n * n }, r);
    for (let y = 0; y < size; y++) {
      const fy = (y / size) * n, y0 = fy | 0, ty = fy - y0, sy = ty * ty * (3 - 2 * ty), y1 = (y0 + 1) % n;
      for (let x = 0; x < size; x++) {
        const fx = (x / size) * n, x0 = fx | 0, tx = fx - x0, sx = tx * tx * (3 - 2 * tx), x1 = (x0 + 1) % n;
        const a = g[y0 * n + x0], b = g[y0 * n + x1], c = g[y1 * n + x0], d = g[y1 * n + x1];
        out[y * size + x] += amp * (a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy);
      }
    }
    tot += amp; amp *= 0.5;
  }
  for (let i = 0; i < out.length; i++) out[i] /= tot;
  return out;
}

// Deep-space backdrop: nebula clouds baked once.
export function nebula(seed, w, h, hues) {
  const S = 256, a = fbm(seed, S, 6, 3), b = fbm(seed + 7, S, 6, 4), d = fbm(seed + 13, S, 5, 2);
  // Domain warping hides the square lattice of value noise.
  const warp = (n, by, amt) => { const o = new Float32Array(S * S); for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = y * S + x, u = (x + Math.round((by[i] - 0.5) * amt) + S) & 255, v = (y + Math.round((by[((y + 97) & 255) * S + ((x + 61) & 255)] - 0.5) * amt) + S) & 255; o[i] = n[v * S + u]; } return o; };
  const wa = warp(a, d, 90), wb = warp(b, a, 70);
  const cv = mk(S, S), c = cv.getContext('2d'), im = c.createImageData(S, S);
  const cols = hues.map(rgb);
  for (let i = 0; i < S * S; i++) {
    const n1 = clamp((wa[i] - 0.4) * 2.8, 0, 1), n2 = clamp((wb[i] - 0.46) * 3, 0, 1), dust = clamp((d[i] - 0.35) * 2.2, 0, 1);
    const ridge = Math.pow(Math.max(0, 1 - Math.abs(wb[i] - 0.55) * 5), 3) * 0.7;
    for (let k = 0; k < 3; k++) {
      let v = cols[0][k] + cols[1][k] * n1 * n1 * 0.9 + cols[2][k] * n2 * n2 * 0.8 + cols[3][k] * Math.max(0, ridge) * n1 * 0.5;
      im.data[i * 4 + k] = v * (0.45 + 0.55 * dust);
    }
    im.data[i * 4 + 3] = 255;
  }
  c.putImageData(im, 0, 0);
  const big = mk(w, h), g = big.getContext('2d');
  g.imageSmoothingQuality = 'high';
  g.drawImage(cv, 0, 0, w, h);
  const r = rng(seed + 99);
  for (let i = 0; i < (w * h) / 900; i++) {
    const x = r() * w, y = r() * h, m = r() ** 6, s = 0.5 + m * 1.8;
    g.fillStyle = `rgba(${200 + r() * 55},${210 + r() * 45},255,${0.25 + r() * 0.5 + m * 0.3})`;
    g.fillRect(x, y, s, s);
    if (m > 0.6) { g.globalCompositeOperation = 'lighter'; glow(g, r() < 0.5 ? '#9fc0ff' : '#ffd0f0', x, y, 6 + m * 10, 0.7); g.globalAlpha = 1; g.globalCompositeOperation = 'source-over'; }
  }
  return big;
}
