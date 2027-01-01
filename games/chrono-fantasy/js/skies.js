// Parallax backdrops painted in code: banded skies, cloud seas, stars.
import { Pix, C, mix, alpha, fbm, noise, hash, bayer, rng, ramp } from './pix.js';

const SKIES = {
  dawn: { stops: ['#2a3a8a', '#5a6ac8', '#a88ad8', '#f0a8c0', '#ffd8b0'], cloud: ['#8a78c0', '#c0a0d8', '#f0c8d8', '#fff0e8'], sun: [0.7, 0.42, '#fff4d8'] },
  dusk: { stops: ['#1a1030', '#3a1a48', '#7a2a50', '#c8503a', '#f09a50'], cloud: ['#3a2040', '#6a3050', '#a84a50', '#e88a60'], sun: [0.3, 0.6, '#ffb070'] },
  void: { stops: ['#05040e', '#0c0a22', '#1a1440', '#2a1c58', '#3a2a6a'], stars: 1, nebula: '#6a4ac0' },
  doom: { stops: ['#0c0410', '#2a0a24', '#5a1030', '#a02a30', '#f0703a'], cloud: ['#1a0818', '#3a1028', '#6a1a30', '#c04a3a'], stars: 0.4, sun: [0.5, 0.5, '#ff6a4a'], eclipse: 1 },
  night: { stops: ['#060a20', '#0e1838', '#1a2a58', '#2e4478', '#4a6498'], stars: 1, moon: [0.76, 0.24] },
  title: { stops: ['#070818', '#141a44', '#3a2a6a', '#a04a6a', '#f4a060'], stars: 1, cloud: ['#2a2050', '#5a3a78', '#b05a78', '#f8a878'], sun: [0.5, 0.78, '#ffd890'] },
  ending: { stops: ['#3a6ac0', '#6a9ad8', '#a8c8e8', '#f8e0c0', '#fff0c8'], cloud: ['#a0b0d8', '#d0d8f0', '#f8f0f0', '#ffffff'], sun: [0.5, 0.6, '#ffffff'] },
};

export function skyGradient(kind, w, h) {
  const S = SKIES[kind], p = new Pix(w, h), n = S.stops.length - 1, bands = 28;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const t = Math.min(0.999, Math.floor((y / h) * bands + bayer(x, y)) / bands) * n, i = Math.floor(t);
    let c = mix(S.stops[i], S.stops[i + 1], t - i);
    if (S.nebula) { const v = fbm(x / 70 + y / 200, y / 40, 5, 4); if (v > 0.5) c = mix(c, (x / w > 0.5 ? S.nebula : '#2a8aa0'), Math.floor((v - 0.5) * 14) / 22); }
    if (S.sun) { const d = Math.hypot(x - S.sun[0] * w, y - S.sun[1] * h) / (h * 0.7); if (d < 1) c = mix(c, S.sun[2], (Math.floor((1 - d) ** 2 * 8 + bayer(x, y) * 0.8) / 8) * 0.55); }
    p.d[y * w + x] = c;
  }
  const r = rng(kind.length * 99);
  if (S.stars) for (let i = 0; i < (w * h) / 260 * S.stars; i++) {
    const x = (r() * w) | 0, y = (r() * h * (kind === 'void' ? 1 : 0.6)) | 0, b = r();
    const c = mix(p.get(x, y), b > 0.9 ? '#ffe0b0' : b > 0.8 ? '#b0d0ff' : '#ffffff', 0.3 + b * 0.7);
    p.px(x, y, c);
    if (b > 0.96) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) p.px(x + dx, y + dy, mix(p.get(x + dx, y + dy), c, 0.5));
  }
  if (S.sun) {
    const cx = S.sun[0] * w, cy = S.sun[1] * h, R = h * (S.eclipse ? 0.16 : 0.09);
    if (S.eclipse) { p.ell(cx, cy, R + 3, R + 3, '#ffb070'); p.ell(cx, cy, R + 1, R + 1, '#fff0c0'); p.ell(cx + 1, cy + 1, R, R, '#12060e'); for (let a = 0; a < 6.28; a += 0.26) { const L = R * (1.2 + hash(a * 10, 1) * 0.6); for (let k = R + 3; k < L; k++) p.px(cx + Math.cos(a) * k, cy + Math.sin(a) * k, alpha('#ff8050', 1 - (k - R) / (L - R))); } }
    else { p.ell(cx, cy, R, R, S.sun[2]); p.ell(cx - 1, cy - 1, R * 0.8, R * 0.8, '#ffffff'); }
  }
  if (S.moon) { const cx = S.moon[0] * w, cy = S.moon[1] * h, R = h * 0.08; for (let k = 4; k > 0; k--) p.ell(cx, cy, R + k * 5, R + k * 5, alpha('#a0c0ff', 0.05)); p.ell(cx, cy, R, R, '#e8f0ff'); p.ell(cx - R * 0.3, cy - R * 0.2, R * 0.25, R * 0.2, '#c8d4f0'); p.ell(cx + R * 0.35, cy + R * 0.3, R * 0.18, R * 0.18, '#c8d4f0'); }
  return p;
}

// Tileable horizontal cloud band.
export function cloudBand(kind, w, h, seed = 1, cover = 0.5) {
  const S = SKIES[kind], p = new Pix(w, h);
  if (!S.cloud) return p;
  const r = rng(seed), cols = S.cloud.map(C);
  const puffs = [];
  const n = Math.floor(w / 14 * cover * 1.6);
  for (let i = 0; i < n; i++) { const cx = r() * w, base = h * (0.62 + r() * 0.4), sz = h * (0.16 + r() * 0.24); for (let k = 0; k < 5; k++) { const R = sz * (0.6 + r() * 0.5) * (k === 2 ? 1.3 : 1); puffs.push([cx + (k - 2) * sz * 0.7 + r() * 4, Math.max(R * 0.8 + 2, base - Math.sin((k / 4) * Math.PI) * sz * 0.5), R]); } }
  puffs.sort((a, b) => a[1] - b[1]);
  for (const [cx, cy, R] of puffs) for (const off of [-w, 0, w]) {
    const X = cx + off; if (X + R < 0 || X - R > w) continue;
    for (let y = Math.max(0, Math.floor(cy - R)); y < Math.min(h, cy + R); y++) for (let x = Math.max(0, Math.floor(X - R)); x < Math.min(w, X + R); x++) {
      const u = (x - X) / R, v = (y - cy) / (R * 0.8), q = u * u + v * v; if (q > 1) continue;
      const l = 0.62 - v * 0.55 - u * 0.2 + (bayer(x, y) - 0.5) * 0.18;
      p.d[y * w + x] = cols[Math.max(0, Math.min(3, Math.floor(l * 4)))];
    }
  }
  return p;
}

export function mountains(w, h, seed, cols, rough = 1, snow = null) {
  const p = new Pix(w, h), c4 = cols.map(C);
  const hgt = x => { const t = (x / w) * Math.PI * 2; let v = 0; for (let k = 1; k <= 5; k++) v += Math.sin(t * k * 2 + seed * k + hash(k, seed) * 6) / k; const ridged = 1 - Math.abs(Math.sin(t * 3 + seed + noise(Math.cos(t) * 2 + 5, Math.sin(t) * 2, seed) * 3)); return h * (0.25 + 0.3 * ridged * rough + v * 0.12); };
  for (let x = 0; x < w; x++) {
    const top = Math.floor(h - hgt(x) - noise(x / 6, seed, 2) * 4), slope = hgt(x + 3) - hgt(x - 3);
    for (let y = Math.max(0, top); y < h; y++) {
      const d = y - top, facet = noise((x + d * 0.8) / 10, d / 16, seed);
      let k = (slope > 0 ? 2 : 1) + (facet > 0.62 ? 1 : facet < 0.3 ? -1 : 0);
      if (d < 1) k = 3;
      let c = c4[Math.max(0, Math.min(3, k))];
      if (snow && d < (h - top - h * 0.45) * 0.9 + facet * 8) c = C(snow[slope > 0 ? 1 : 0]);
      const fog = d / h; if (fog > 0.3) c = mix(c, c4[3], Math.min(0.5, Math.floor((fog - 0.3) * 8) / 12));
      p.d[y * w + x] = c;
    }
  }
  return p;
}

export function floatIsle(seed, s, col, top) {
  const w = Math.round(60 * s), h = Math.round(50 * s), p = new Pix(w, h), r = ramp(col), t = ramp(top);
  for (let x = 0; x < w; x++) {
    const u = (x / w) * 2 - 1, d = (1 - u * u) * h * 0.6 * (0.6 + noise(x / 4, seed, 1) * 0.6), y0 = h * 0.3;
    if (Math.abs(u) > 0.97) continue;
    for (let y = 0; y < d; y++) p.px(x, y0 + y, y < 2 * s + 1 ? t[y < 1 ? 3 : 2] : r[Math.max(0, Math.min(4, Math.floor(2.6 - u * 1.5 - y / h * 2 + (noise(x / 3, y / 6, seed) - 0.5) * 1.5)))]);
  }
  const rr = rng(seed);
  for (let i = 0; i < 3; i++) { const x = w * (0.25 + rr() * 0.5), th = h * (0.1 + rr() * 0.22); if (rr() < 0.5) { p.rect(x, h * 0.3 - th, Math.max(2, 4 * s), th, r[3]); p.poly([x - 1, h * 0.3 - th, x + 2 * s, h * 0.3 - th - 6 * s, x + 4 * s + 1, h * 0.3 - th], t[1]); } else p.ell(x, h * 0.3 - 3 * s, 5 * s, 5 * s, t[1]); }
  return p;
}
