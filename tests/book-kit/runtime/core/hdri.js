// Environment panoramas on the CPU: { width, height, rgb: Float32Array }, equirectangular, row 0 straight up,
// u = atan(z, x)/2PI + 0.5. Decoding, spherical harmonics, sun extraction and the built-in procedural skies.
import { clamp, smooth, lerp } from './util.js';
import { luminance } from './lighting.js';

// Accepts { width, height, rgb | data } with 3 or 4 channels.
export function asPano(p) {
  if (!p || p.rgb) return p;
  const d = p.data; if (!d) return null;
  const n = p.width * p.height; if (d.length === n * 3) return { width: p.width, height: p.height, rgb: d instanceof Float32Array ? d : Float32Array.from(d) };
  const o = makePano(p.width, p.height); for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) o.rgb[i * 3 + c] = d[i * 4 + c];
  return o;
}
export const makePano = (width, height = width >> 1) => ({ width, height, rgb: new Float32Array(width * height * 3) });
export function dirOf(u, v, out = [0, 0, 0]) { // v = 0 at the top
  const phi = (u - 0.5) * 2 * Math.PI, th = v * Math.PI, s = Math.sin(th);
  out[0] = Math.cos(phi) * s; out[1] = Math.cos(th); out[2] = Math.sin(phi) * s; return out;
}
export const uvOf = (x, y, z) => [Math.atan2(z, x) / (2 * Math.PI) + 0.5, Math.acos(clamp(y, -1, 1)) / Math.PI];

export function samplePano(p, x, y, z, out = [0, 0, 0]) {
  const [u, v] = uvOf(x, y, z), W = p.width, H = p.height;
  const fx = u * W - 0.5, fy = clamp(v * H - 0.5, 0, H - 1), x0 = Math.floor(fx), y0 = Math.floor(fy), tx = fx - x0, ty = fy - y0;
  const xa = ((x0 % W) + W) % W, xb = (xa + 1) % W, yb = Math.min(H - 1, y0 + 1), d = p.rgb;
  for (let c = 0; c < 3; c++) out[c] = lerp(lerp(d[(y0 * W + xa) * 3 + c], d[(y0 * W + xb) * 3 + c], tx), lerp(d[(yb * W + xa) * 3 + c], d[(yb * W + xb) * 3 + c], tx), ty);
  return out;
}

// Cosine-convolved L1 irradiance in the layout of core/lighting.js.
export function projectSH(p, gain = 1) {
  const sh = new Float64Array(12), d = [0, 0, 0]; let wsum = 0;
  const stride = Math.max(1, Math.floor(p.width / 128));
  for (let j = 0; j < p.height; j += stride) {
    const w = Math.sin(((j + 0.5) / p.height) * Math.PI);
    for (let i = 0; i < p.width; i += stride) {
      dirOf((i + 0.5) / p.width, (j + 0.5) / p.height, d); const o = (j * p.width + i) * 3; wsum += w;
      for (let c = 0; c < 3; c++) { const L = p.rgb[o + c] * w; sh[c] += L; sh[3 + c] += L * d[0]; sh[6 + c] += L * d[1]; sh[9 + c] += L * d[2]; }
    }
  }
  const k = (Math.PI / wsum) * gain;
  return Float32Array.from(sh, (v, i) => v * k * (i < 3 ? 1 : 2));
}
export function shFromFunction(f, n = 256) {
  const sh = new Float32Array(12), t = [0, 0, 0], ga = Math.PI * (3 - Math.sqrt(5)), w = Math.PI / n;
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, r = Math.sqrt(1 - y * y), x = Math.cos(i * ga) * r, z = Math.sin(i * ga) * r; f(x, y, z, t);
    for (let c = 0; c < 3; c++) { const L = t[c] * w; sh[c] += L; sh[3 + c] += 2 * L * x; sh[6 + c] += 2 * L * y; sh[9 + c] += 2 * L * z; }
  }
  return sh;
}
// Rotate L1 coefficients about +y (same sense as Object3D.rotation.y).
export function rotateSH(sh, a) {
  const o = Float32Array.from(sh), c = Math.cos(a), s = Math.sin(a);
  for (let i = 0; i < 3; i++) { const x = sh[3 + i], z = sh[9 + i]; o[3 + i] = c * x + s * z; o[9 + i] = -s * x + c * z; }
  return o;
}
export const rotateY = (d, a) => { const c = Math.cos(a), s = Math.sin(a); return [c * d[0] + s * d[2], d[1], -s * d[0] + c * d[2]]; };

export function downsample(p, width) {
  if (p.width <= width) return p;
  const f = Math.max(1, Math.round(p.width / width)), o = makePano(Math.floor(p.width / f), Math.floor(p.height / f));
  for (let j = 0; j < o.height; j++) for (let i = 0; i < o.width; i++) for (let c = 0; c < 3; c++) {
    let s = 0; for (let y = 0; y < f; y++) for (let x = 0; x < f; x++) s += p.rgb[((j * f + y) * p.width + i * f + x) * 3 + c];
    o.rgb[(j * o.width + i) * 3 + c] = s / (f * f);
  }
  return o;
}
export function panoStats(p) {
  let sum = 0, wsum = 0, peak = 0, at = 0; const up = [0, 0, 0], hor = [0, 0, 0]; let nu = 0, nh = 0;
  for (let j = 0; j < p.height; j++) {
    const v = (j + 0.5) / p.height, w = Math.sin(v * Math.PI);
    for (let i = 0; i < p.width; i++) {
      const o = (j * p.width + i) * 3, l = luminance(p.rgb[o], p.rgb[o + 1], p.rgb[o + 2]);
      sum += l * w; wsum += w; if (l > peak) { peak = l; at = j * p.width + i; }
      if (v < 0.5) { for (let c = 0; c < 3; c++) up[c] += p.rgb[o + c] * w; nu += w; }
      if (v > 0.42 && v < 0.5) { for (let c = 0; c < 3; c++) hor[c] += p.rgb[o + c]; nh++; }
    }
  }
  return { mean: sum / wsum, peak, at, up: up.map(v => v / nu), horizon: hor.map(v => v / Math.max(nh, 1)) };
}

// Mean luminance with the brightest texels held down, so that a sun does not inflate it.
function robustMean(p) {
  const st = panoStats(p); let m = st.mean;
  for (let it = 0; it < 3; it++) {
    let sum = 0, ws = 0; const cap = m * 8, step = Math.max(1, p.width >> 8);
    for (let j = 0; j < p.height; j += step) { const w = Math.sin(((j + 0.5) / p.height) * Math.PI); for (let i = 0; i < p.width; i += step) { const o = (j * p.width + i) * 3; sum += Math.min(luminance(p.rgb[o], p.rgb[o + 1], p.rgb[o + 2]), cap) * w; ws += w; } }
    m = sum / ws;
  }
  return { ...st, robust: m };
}

// Removes a compact, very bright source and returns it as a directional light. Works on a copy.
// Energy above `ratio` x the sky mean inside the cone moves to the sun; the glow around it is rolled off.
export function extractSun(p, { ratio = 10, coneDeg = 8, glowDeg = 24, minShare = 0.15 } = {}) {
  const st = robustMean(p);
  if (st.peak < st.robust * ratio * 3) return { pano: p, sun: null };
  const W = p.width, H = p.height, c0 = dirOf(((st.at % W) + 0.5) / W, (Math.floor(st.at / W) + 0.5) / H);
  const out = { width: W, height: H, rgb: Float32Array.from(p.rgb) }, cap = st.robust * ratio, cosC = Math.cos((coneDeg * Math.PI) / 180), cosG = Math.cos((glowDeg * Math.PI) / 180);
  const E = [0, 0, 0], D = [0, 0, 0], d = [0, 0, 0];
  const rows = Math.ceil((glowDeg / 180) * H) + 1, j0 = Math.floor(st.at / W);
  for (let j = Math.max(0, j0 - rows); j < Math.min(H, j0 + rows + 1); j++) {
    const sa = ((2 * Math.PI) / W) * (Math.PI / H) * Math.sin(((j + 0.5) / H) * Math.PI);
    for (let i = 0; i < W; i++) {
      const o = (j * W + i) * 3, l = luminance(p.rgb[o], p.rgb[o + 1], p.rgb[o + 2]); if (l <= cap * 0.5) continue;
      dirOf((i + 0.5) / W, (j + 0.5) / H, d); const cs = d[0] * c0[0] + d[1] * c0[1] + d[2] * c0[2]; if (cs < cosG) continue;
      // soft knee toward the cap, relaxing outside the cone
      const lim = cap * lerp(3, 1, smooth(cosG, cosC, cs)), knee = lim * 0.5; if (l <= knee) continue;
      const ex = (l - knee) / knee, kept = knee + (knee * ex) / (1 + ex), k = kept / l;
      for (let c = 0; c < 3; c++) { E[c] += p.rgb[o + c] * (1 - k) * sa; out.rgb[o + c] = p.rgb[o + c] * k; if (cs >= cosC) D[c] += d[c] * l * sa; }
    }
  }
  const m = Math.max(...E), len = Math.hypot(...D);
  // A clipped or feeble source is not worth a shadow-casting light.
  if (m <= 1e-4 || len <= 0 || luminance(...E) < st.robust * Math.PI * minShare) return { pano: p, sun: null };
  return { pano: out, sun: { dir: D.map(v => v / len), color: E.map(v => v / m), intensity: m } };
}

// Rolls off isolated highlights left in a panorama used for lighting.
export function tameHighlights(p, ratio = 12) {
  const st = robustMean(p), cap = st.robust * ratio; if (st.peak <= cap) return p;
  const o = { width: p.width, height: p.height, rgb: Float32Array.from(p.rgb) };
  for (let q = 0; q < o.rgb.length; q += 3) { const l = luminance(o.rgb[q], o.rgb[q + 1], o.rgb[q + 2]); if (l > cap) { const k = (cap + Math.sqrt((l - cap) * cap) * 0.5) / l; o.rgb[q] *= k; o.rgb[q + 1] *= k; o.rgb[q + 2] *= k; } }
  return o;
}

// Replaces what lies below the horizon with lit ground. `rad` is the ground radiance.
export function withGround(p, rad, amount = 1) {
  const o = { width: p.width, height: p.height, rgb: Float32Array.from(p.rgb) };
  for (let j = p.height >> 1; j < p.height; j++) {
    const y = -Math.cos(((j + 0.5) / p.height) * Math.PI), t = smooth(0, 0.12, y) * amount;
    for (let i = 0; i < p.width; i++) for (let c = 0; c < 3; c++) { const q = (j * p.width + i) * 3 + c; o.rgb[q] += (rad[c] - o.rgb[q]) * t; }
  }
  return o;
}

// ------------------------------------------------------------------ codecs
export function decodeRGBE(a, width, height, scale = 1) {
  const p = makePano(width, height);
  for (let i = 0; i < width * height; i++) { const e = a[i * 4 + 3]; if (!e) continue; const f = Math.pow(2, e - 136) * scale; for (let c = 0; c < 3; c++) p.rgb[i * 3 + c] = (a[i * 4 + c] + 0.5) * f; }
  return p;
}
export function encodeRGBE(p) {
  const n = p.width * p.height, a = new Uint8Array(n * 4);
  for (let i = 0; i < n; i++) {
    const m = Math.max(p.rgb[i * 3], p.rgb[i * 3 + 1], p.rgb[i * 3 + 2]); if (m < 1e-32) continue;
    const e = Math.floor(Math.log2(m)) + 1, f = 256 / Math.pow(2, e);
    for (let c = 0; c < 3; c++) a[i * 4 + c] = Math.min(255, Math.floor(p.rgb[i * 3 + c] * f)); a[i * 4 + 3] = e + 128;
  }
  return a;
}
// Radiance .hdr (RGBE, flat or run-length encoded).
export function parseHDR(buf) {
  const b = new Uint8Array(buf); let i = 0;
  const line = () => { let s = ''; while (i < b.length && b[i] !== 10) s += String.fromCharCode(b[i++]); i++; return s; };
  if (!line().startsWith('#?')) throw new Error('not a Radiance HDR file');
  while (line() !== '' && i < b.length);
  const m = /-Y (\d+) \+X (\d+)/.exec(line()); if (!m) throw new Error('unsupported HDR layout');
  const H = +m[1], W = +m[2], raw = new Uint8Array(W * H * 4), row = new Uint8Array(W * 4);
  for (let y = 0; y < H; y++) {
    if (W >= 8 && W < 32768 && b[i] === 2 && b[i + 1] === 2 && !(b[i + 2] & 128)) {
      i += 4;
      for (let c = 0; c < 4; c++) for (let x = 0; x < W;) { let n = b[i++]; if (n > 128) { n -= 128; const v = b[i++]; while (n--) row[x++ * 4 + c] = v; } else while (n--) row[x++ * 4 + c] = b[i++]; }
      raw.set(row, y * W * 4);
    } else { raw.set(b.subarray(i, i + W * 4), y * W * 4); i += W * 4; }
  }
  return decodeRGBE(raw, W, H);
}
// Kit pack written by tools/render/hdri.mjs.
export function readHdriPack(pk) {
  const m = pk.meta;
  return { pano: decodeRGBE(pk.arrays.rgbe, m.width, m.height, m.scale || 1), sun: m.sun || null, sh: m.sh ? Float32Array.from(m.sh) : null, meta: m };
}

// ------------------------------------------------------------------ procedural sky
const h2 = (x, y) => { let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
function vn(x, y) { const i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g); return lerp(lerp(h2(i, j), h2(i + 1, j), u), lerp(h2(i, j + 1), h2(i + 1, j + 1), u), v); }
const fbm = (x, y, n = 5) => { let s = 0, a = 0.5, t = 0; for (let i = 0; i < n; i++) { s += a * vn(x, y); t += a; x = x * 2.03 + 17.1; y = y * 2.03 + 9.7; a *= 0.5; } return s / t; };

// Returns radiance(x,y,z,out) for a resolved sky descriptor. The sun disc is left to the visible dome.
export function skyFunction(sky, sun) {
  const Z = sky.zenith, Hz = sky.horizon, G = sky.ground, k = sky.intensity ?? 1, cover = sky.clouds || 0, glow = sky.glow ?? 1;
  const sd = sun?.dir || [0, 1, 0], si = sun ? sun.intensity : 0, sc = sun ? sun.color.map(v => v * si) : [0, 0, 0];
  const sl = Math.hypot(sd[0], sd[2]) || 1;
  if (sky.type === 'flat' || sky.type === 'none') return (x, y, z, o) => { o[0] = Z[0] * k; o[1] = Z[1] * k; o[2] = Z[2] * k; return o; };
  if (sky.studio) {
    const boxes = [[[0.6, 0.55, 0.58], 5, 0.93], [[-0.8, 0.3, 0.3], 1.6, 0.9], [[-0.2, 0.45, -0.87], 3, 0.95], [[0, 1, 0], 1.5, 0.9]].map(([d, p, c]) => { const l = Math.hypot(...d); return [d.map(v => v / l), p, c]; });
    return (x, y, z, o) => {
      const t = y > 0 ? Math.pow(y, 0.6) : Math.pow(-y, 0.5), A = y > 0 ? Z : G; let add = 0;
      for (const [d, p, c] of boxes) add += p * smooth(c, c + 0.03, x * d[0] + y * d[1] + z * d[2]);
      for (let c = 0; c < 3; c++) o[c] = (lerp(Hz[c], A[c], t) + add) * k; return o;
    };
  }
  const low = 1 - smooth(0.05, 0.6, sd[1]);
  return (x, y, z, o, detail = 4) => {
    const mu = x * sd[0] + y * sd[1] + z * sd[2];
    const toward = ((x * sd[0] + z * sd[2]) / (sl * (Math.hypot(x, z) || 1))) * 0.5 + 0.5;
    const h = Math.max(y, 0), t = 1 - Math.pow(1 - h, 4);
    // at low sun the warm horizon gathers around the sun's azimuth
    const warm = lerp(1, 0.6 + 0.7 * toward * toward, low * 0.8);
    const g = glow * (0.05 * Math.pow(Math.max(mu, 0), 6) + 0.25 * Math.pow(Math.max(mu, 0), 48)) * (1 + low);
    for (let c = 0; c < 3; c++) {
      const hz = lerp(lerp(Hz[c], (Hz[0] + Hz[1] + Hz[2]) / 3 * (0.9 + c * 0.12), low * (1 - toward) * 0.6), Hz[c], toward) * warm;
      o[c] = lerp(hz, Z[c], t) + sc[c] * g * 0.25;
    }
    if (cover > 0 && y > 0.01) {
      const px = (x / (y + 0.12)) * 1.3 + 3.1, pz = (z / (y + 0.12)) * 1.3 + 7.7;
      const n = fbm(px, pz, detail), th = lerp(0.72, 0.25, cover);
      const a = smooth(th, th + 0.22, n) * smooth(0.01, 0.18, y);
      if (a > 0) {
        const n2 = fbm(px + sd[0] * 0.12, pz + sd[2] * 0.12, Math.min(detail, 3)), lit = clamp(0.55 + (n - n2) * 5);
        const silver = Math.pow(Math.max(mu, 0), 8) * 0.6;
        for (let c = 0; c < 3; c++) {
          const amb = lerp(Hz[c], Z[c], 0.4) * 0.9 + (Hz[0] + Hz[1] + Hz[2]) * 0.08;
          const cl = cover > 0.85 ? lerp(Hz[c], Z[c], t) * (0.8 + 0.4 * n) : amb + sc[c] * (0.06 + 0.2 * lit + silver) * (1 - cover * 0.5);
          o[c] = lerp(o[c], cl, a * 0.9);
        }
      }
    }
    if (y < 0) { const b = smooth(0, 0.08, -y); for (let c = 0; c < 3; c++) o[c] = lerp(o[c], G[c], b); }
    o[0] *= k; o[1] *= k; o[2] *= k; return o;
  };
}
export function renderPano(f, width = 256, detail = 4) {
  const p = makePano(width), d = [0, 0, 0], o = [0, 0, 0];
  for (let j = 0; j < p.height; j++) for (let i = 0; i < width; i++) { dirOf((i + 0.5) / width, (j + 0.5) / p.height, d); f(d[0], d[1], d[2], o, detail); p.rgb.set(o, (j * width + i) * 3); }
  return p;
}
