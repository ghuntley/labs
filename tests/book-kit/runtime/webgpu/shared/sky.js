// Procedural skies, equirect helpers, L1 SH projection and RGBE decoding. Stands in for core/hdri.js.
import { luminance } from '../../core/lighting.js';

// Equirect: u = atan2(z, x)/2pi + 0.5, row 0 straight up.
export function dirOf(u, v, o = [0, 0, 0]) { const phi = (u - 0.5) * 2 * Math.PI, th = v * Math.PI, s = Math.sin(th); o[0] = Math.cos(phi) * s; o[1] = Math.cos(th); o[2] = Math.sin(phi) * s; return o; }

const h2 = (x, y) => { const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return s - Math.floor(s); };
function vn(x, y) { const i = Math.floor(x), j = Math.floor(y); let f = x - i, g = y - j; f = f * f * (3 - 2 * f); g = g * g * (3 - 2 * g); const a = h2(i, j), b = h2(i + 1, j), c = h2(i, j + 1), d = h2(i + 1, j + 1); return a + (b - a) * f + (c - a) * g + (a - b - c + d) * f * g; }
const fbm = (x, y) => { let s = 0, a = 0.5; for (let i = 0; i < 5; i++) { s += a * vn(x, y); x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; a *= 0.5; } return s; };
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// Radiance of a procedural sky in direction d, without the sun disc.
export function skyRadiance(sky, sun, d, o = [0, 0, 0], clouds = true) {
  const y = d[1], k = sky.intensity ?? 1;
  const up = Math.pow(1 - Math.max(0, y), 4), dn = ss(0.0, -0.12, y);
  const cs = sun && sun.intensity > 0 ? Math.max(0, d[0] * sun.dir[0] + d[1] * sun.dir[1] + d[2] * sun.dir[2]) : 0;
  const glow = (sky.glow || 0) * (0.12 * Math.pow(cs, 6) + 0.35 * Math.pow(cs, 48)) * Math.min(1.5, (sun?.intensity || 0) / 3) * (1 - dn);
  let cl = 0, shade = 1;
  if (clouds && sky.clouds > 0 && y > 0.01) {
    const s = 1.6 / (y + 0.12), n = fbm(d[0] * s + 3.1, d[2] * s + 1.7), c = sky.clouds;
    cl = ss(0.62 - c * 0.45, 0.85 - c * 0.4, n) * ss(0.01, 0.2, y) * (c > 0.9 ? 0.5 : 0.85);
    shade = 0.75 + 0.5 * fbm(d[0] * s + 3.3, d[2] * s + 1.8);
  }
  const L = luminance(...sky.horizon);
  for (let i = 0; i < 3; i++) {
    let c = sky.zenith[i] + (sky.horizon[i] - sky.zenith[i]) * up;
    const sc = sun ? sun.color[i] : 0;
    c += sc * glow;
    if (cl > 0) { const lit = (L * 0.9 + sc * Math.min(4, sun?.intensity || 0) * 0.12 * (0.6 + cs)) * shade; c += (lit - c) * cl; }
    c += (sky.ground[i] - c) * dn;
    o[i] = c * k;
  }
  return o;
}

export function makeSky(sky, sun, w = 256, h = 128) {
  const data = new Float32Array(w * h * 3), d = [0, 0, 0], o = [0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { dirOf((x + 0.5) / w, (y + 0.5) / h, d); skyRadiance(sky, sun, d, o); data.set(o, (x + y * w) * 3); }
  return { width: w, height: h, rgb: data };
}

// L1 irradiance SH in core/lighting.js layout from an equirect radiance image.
export function projectSH(img, rot = 0, scale = 1) {
  const { width: w, height: h, rgb } = img, sh = new Float32Array(12), d = [0, 0, 0];
  const sx = Math.max(1, Math.floor(w / 64)), sy = Math.max(1, Math.floor(h / 32)); let tot = 0;
  const c = Math.cos(rot), s = Math.sin(rot);
  for (let y = 0; y < h; y += sy) for (let x = 0; x < w; x += sx) {
    dirOf((x + 0.5) / w, (y + 0.5) / h, d); const wt = Math.sin((y + 0.5) / h * Math.PI), i = (x + y * w) * 3; tot += wt;
    const dx = d[0] * c + d[2] * s, dz = -d[0] * s + d[2] * c;
    for (let k = 0; k < 3; k++) { const L = rgb[i + k] * wt; sh[k] += L; sh[3 + k] += L * dx; sh[6 + k] += L * d[1]; sh[9 + k] += L * dz; }
  }
  // E(n) = PI * L0 + (2PI/3) * 3 * <L d> . n
  for (let i = 0; i < 12; i++) sh[i] *= Math.PI / tot * scale * (i < 3 ? 1 : 2);
  return sh;
}

export function decodeRGBE(a, scale = 1) {
  const n = a.length / 4, o = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { const f = a[i * 4 + 3] ? Math.pow(2, a[i * 4 + 3] - 136) * scale : 0; o[i * 3] = a[i * 4] * f; o[i * 3 + 1] = a[i * 4 + 1] * f; o[i * 3 + 2] = a[i * 4 + 2] * f; }
  return o;
}

// Removes a compact bright sun from an equirect and returns it as a directional light.
export function extractSun(img) {
  const { width: w, height: h, rgb } = img; let best = 0, bi = -1, sum = 0;
  for (let i = 0; i < w * h; i++) { const l = luminance(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]); sum += l; if (l > best) { best = l; bi = i; } }
  const avg = sum / (w * h); if (bi < 0 || best < avg * 40) return null;
  const c = dirOf((bi % w + 0.5) / w, (Math.floor(bi / w) + 0.5) / h), lim = Math.max(avg * 12, 1e-3), e = [0, 0, 0], d = [0, 0, 0];
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    dirOf((x + 0.5) / w, (y + 0.5) / h, d); if (d[0] * c[0] + d[1] * c[1] + d[2] * c[2] < 0.97) continue;
    const i = (x + y * w) * 3, l = luminance(rgb[i], rgb[i + 1], rgb[i + 2]); if (l <= lim) continue;
    const sa = (2 * Math.PI / w) * (Math.PI / h) * Math.sin((y + 0.5) / h * Math.PI), k = lim / l;
    for (let j = 0; j < 3; j++) { e[j] += rgb[i + j] * (1 - k) * sa; rgb[i + j] *= k; }
  }
  const m = Math.max(...e); return m > 0 ? { dir: c, color: e.map(x => x / m), intensity: m } : null;
}
