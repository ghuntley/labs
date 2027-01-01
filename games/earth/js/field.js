// Terrain synthesis for one quadtree tile. Pure and deterministic: the same
// inputs give the same surface in every worker, so neighbouring tiles agree.
import { A, E2, R_MEAN, FACES, cubeDir, tileSpan, tileSizeM, mercX, mercY, clamp, smooth } from './geo.js';
import { simplex, noised, hash3, rand3 } from './noise.js';

export const G = 32; // geometry quads per tile edge
export const GV = G + 1;
export const VSTRIDE = 6; // position, then offset to the parent surface

// ---- Bundled global rasters -------------------------------------------
export async function inflate(buf) {
  const ds = new DecompressionStream('deflate');
  const stream = new Blob([buf]).stream().pipeThrough(ds);
  return new Uint8Array(await new Response(stream).arrayBuffer());
}
export function decodeHeights(bytes, w, h) {
  const n = w * h, q = new Int32Array(n), out = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const zz = bytes[i] | (bytes[n + i] << 8);
      const r = (zz >>> 1) ^ -(zz & 1);
      const pred = x === 0 ? (y === 0 ? 0 : q[i - w]) : y === 0 ? q[i - 1] : q[i - 1] + q[i - w] - q[i - w - 1];
      q[i] = pred + r;
      out[i] = q[i] >= 0 ? q[i] * 4 : q[i] * 40;
    }
  }
  return out;
}

export const GLOBAL_H_RES = (2 * Math.PI * R_MEAN) / 2048; // ~19.6 km
export const GLOBAL_C_RES = GLOBAL_H_RES / 2;

// world: { hw, hh, height:Float32Array, cw, ch, color:Uint8Array(RGBA), mw, mh, mask:Uint8Array(RGBA) }
export function prepareWorld(w) {
  if (w.rough) return w;
  const { hw, hh, height } = w;
  // Coarse relief energy drives synthetic mountains where no finer data exists.
  const rough = new Float32Array(hw * hh);
  const land = new Float32Array(hw * hh);
  for (let i = 0; i < hw * hh; i++) land[i] = Math.max(height[i], 0);
  const tmp = new Float32Array(hw * hh);
  for (let y = 1; y < hh - 1; y++) {
    const kx = 1 / Math.max(0.2, Math.cos(((0.5 - (y + 0.5) / hh) * Math.PI)));
    for (let x = 0; x < hw; x++) {
      const i = y * hw + x, l = y * hw + ((x + hw - 1) % hw), r = y * hw + ((x + 1) % hw);
      const gx = (land[r] - land[l]) * 0.5 * Math.min(kx, 3), gy = (land[i + hw] - land[i - hw]) * 0.5;
      const lap = Math.abs(4 * land[i] - land[l] - land[r] - land[i - hw] - land[i + hw]);
      tmp[i] = Math.hypot(gx, gy) + lap * 0.5;
    }
  }
  const t2 = new Float32Array(hw * hh);
  for (let y = 0; y < hh; y++) {
    const r = y * hw; let s = 0;
    for (let k = -2; k <= 2; k++) s += tmp[r + ((k + hw) % hw)];
    for (let x = 0; x < hw; x++) {
      t2[r + x] = s / 5;
      s += tmp[r + ((x + 3) % hw)] - tmp[r + ((x - 2 + hw) % hw)];
    }
  }
  for (let y = 2; y < hh - 2; y++) for (let x = 0; x < hw; x++) {
    const i = y * hw + x, s = (t2[i - 2 * hw] + t2[i - hw] + t2[i] + t2[i + hw] + t2[i + 2 * hw]) / 5;
    rough[i] = Math.min(1, Math.sqrt(Math.max(s, 0) / 700));
  }
  w.rough = rough;
  return w;
}

function bilin(arr, w, h, u, v) {
  const x = u * w - 0.5, y = clamp(v * h - 0.5, 0, h - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const xa = ((x0 % w) + w) % w, xb = (xa + 1) % w, yb = Math.min(y0 + 1, h - 1);
  const a = arr[y0 * w + xa], b = arr[y0 * w + xb], c = arr[yb * w + xa], d = arr[yb * w + xb];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
function bilinC(arr, w, h, u, v, ch) {
  const x = u * w - 0.5, y = clamp(v * h - 0.5, 0, h - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const xa = ((x0 % w) + w) % w, xb = (xa + 1) % w, yb = Math.min(y0 + 1, h - 1);
  const a = arr[(y0 * w + xa) * 4 + ch], b = arr[(y0 * w + xb) * 4 + ch], c = arr[(yb * w + xa) * 4 + ch], d = arr[(yb * w + xb) * 4 + ch];
  return (a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy) / 255;
}
// Cubic B-spline: smooth, no overshoot, hides the coarse lattice.
function bspline(arr, w, h, u, v, wrap) {
  const x = u * w - 0.5, y = clamp(v * h - 0.5, 0, h - 1);
  const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  const wx = bw(fx, WX), wy = bw(fy, WY);
  let s = 0;
  for (let j = 0; j < 4; j++) {
    const yy = clamp(y0 - 1 + j, 0, h - 1) * w;
    let r = 0;
    for (let i = 0; i < 4; i++) {
      let xx = x0 - 1 + i;
      xx = wrap ? ((xx % w) + w) % w : clamp(xx, 0, w - 1);
      r += arr[yy + xx] * wx[i];
    }
    s += r * wy[j];
  }
  return s;
}
const WX = new Float64Array(4), WY = new Float64Array(4);
function bw(t, o) {
  const t2 = t * t, t3 = t2 * t, it = 1 - t;
  o[0] = (it * it * it) / 6; o[1] = (3 * t3 - 6 * t2 + 4) / 6; o[2] = (-3 * t3 + 3 * t2 + 3 * t + 1) / 6; o[3] = t3 / 6;
  return o;
}
function cr(t, o) {
  const t2 = t * t, t3 = t2 * t;
  o[0] = -0.5 * t3 + t2 - 0.5 * t; o[1] = 1.5 * t3 - 2.5 * t2 + 1; o[2] = -1.5 * t3 + 2 * t2 + 0.5 * t; o[3] = 0.5 * t3 - 0.5 * t2;
  return o;
}
export const globalHeight = (w, lat, lon) => bspline(w.height, w.hw, w.hh, lon / (2 * Math.PI) + 0.5, 0.5 - lat / Math.PI, true);
export const globalMask = (w, lat, lon, ch) => bilinC(w.mask, w.mw, w.mh, lon / (2 * Math.PI) + 0.5, 0.5 - lat / Math.PI, ch);

// ---- Tile frames --------------------------------------------------------
export function tileFrame(face, level, x, y) {
  const span = tileSpan(level), s0 = -1 + x * span, t0 = -1 + y * span;
  const n = cubeDir(face, s0 + span / 2, t0 + span / 2);
  const e = cubeDir(face, s0 + span, t0 + span / 2), wv = cubeDir(face, s0, t0 + span / 2);
  let tx = e[0] - wv[0], ty = e[1] - wv[1], tz = e[2] - wv[2];
  const d = tx * n[0] + ty * n[1] + tz * n[2];
  tx -= n[0] * d; ty -= n[1] * d; tz -= n[2] * d;
  const l = Math.hypot(tx, ty, tz);
  const T1 = [tx / l, ty / l, tz / l];
  const T2 = [n[1] * T1[2] - n[2] * T1[1], n[2] * T1[0] - n[0] * T1[2], n[0] * T1[1] - n[1] * T1[0]];
  return { face, level, x, y, span, s0, t0, n, T1, T2, size: tileSizeM(level) };
}

// Geographic bounds of a tile in normalised mercator space (x may exceed 0..1).
export function tileMercBounds(fr, margin = 0.05) {
  const lon0 = Math.atan2(-fr.n[2], fr.n[0]);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, maxLat = 0;
  const d = [0, 0, 0];
  const K = 6;
  for (let j = 0; j <= K; j++) for (let i = 0; i <= K; i++) {
    const u = -margin + ((1 + 2 * margin) * i) / K, v = -margin + ((1 + 2 * margin) * j) / K;
    cubeDir(fr.face, fr.s0 + u * fr.span, fr.t0 + v * fr.span, d);
    const lat = Math.asin(clamp(d[1], -1, 1));
    let lon = Math.atan2(-d[2], d[0]) - lon0;
    lon -= Math.round(lon / (2 * Math.PI)) * 2 * Math.PI;
    const mx = mercX(lon0 + lon), my = mercY(lat);
    if (mx < x0) x0 = mx; if (mx > x1) x1 = mx; if (my < y0) y0 = my; if (my > y1) y1 = my;
    maxLat = Math.max(maxLat, Math.abs(lat));
  }
  return { x0, x1, y0, y1, maxLat, lat: Math.asin(fr.n[1]), lon0 };
}

// ---- Layers in Web Mercator pixel space ---------------------------------
// layer = { scale (pixels per world width), px, py, w, h, res (m/px), feather (px),
//           dem?: Float32Array, water?: Uint8Array, lake?: Uint8Array, img?: Uint8ClampedArray }
// A layer with feather 0 must cover the whole tile.

function layerH(m, a, X, Y, cubic) {
  const w = m.w;
  let x = X - m.px - 0.5, y = Y - m.py - 0.5;
  x = x < 0 ? 0 : x > w - 1.001 ? w - 1.001 : x;
  y = y < 0 ? 0 : y > m.h - 1.001 ? m.h - 1.001 : y;
  const x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0;
  if (!cubic || x0 < 1 || y0 < 1 || x0 > w - 3 || y0 > m.h - 3) {
    const i = y0 * w + x0;
    const p = a[i], q = a[i + 1], r = a[i + w], s = a[i + w + 1];
    return p + (q - p) * fx + (r - p) * fy + (p - q - r + s) * fx * fy;
  }
  cr(fx, WX); cr(fy, WY);
  let s = 0;
  for (let j = 0; j < 4; j++) {
    const o = (y0 - 1 + j) * w + x0 - 1;
    s += (a[o] * WX[0] + a[o + 1] * WX[1] + a[o + 2] * WX[2] + a[o + 3] * WX[3]) * WY[j];
  }
  return s;
}
function layerW(m, X, Y) {
  if (!m.feather) return 1;
  const x = X - m.px, y = Y - m.py;
  const e = Math.min(x, y, m.w - x, m.h - y);
  if (e <= 2) return 0;
  const t = Math.min(1, (e - 2) / m.feather);
  return t * t * (3 - 2 * t);
}
// Bring a mercator x into the copy of the world nearest the layer.
const wrapTo = (m, mx) => {
  const c = (m.px + m.w / 2) / m.scale;
  return (mx + Math.round(c - mx)) * m.scale;
};
function sampleRGBA(a, w, h, x, y, wrap, out) {
  y = y < 0 ? 0 : y > h - 1 ? h - 1 : y;
  let x0 = Math.floor(x);
  const y0 = Math.floor(y), fx = x - x0, fy = y - y0;
  let x1 = x0 + 1;
  const y1 = y0 + 1 < h ? y0 + 1 : h - 1;
  if (wrap) { x0 = ((x0 % w) + w) % w; x1 = (x0 + 1) % w; }
  else { x0 = x0 < 0 ? 0 : x0 >= w ? w - 1 : x0; x1 = x1 < 0 ? 0 : x1 >= w ? w - 1 : x1; }
  const i00 = (y0 * w + x0) * 4, i10 = (y0 * w + x1) * 4, i01 = (y1 * w + x0) * 4, i11 = (y1 * w + x1) * 4;
  const w00 = (1 - fx) * (1 - fy), w10 = fx * (1 - fy), w01 = (1 - fx) * fy, w11 = fx * fy;
  out[0] = a[i00] * w00 + a[i10] * w10 + a[i01] * w01 + a[i11] * w11;
  out[1] = a[i00 + 1] * w00 + a[i10 + 1] * w10 + a[i01 + 1] * w01 + a[i11 + 1] * w11;
  out[2] = a[i00 + 2] * w00 + a[i10 + 2] * w10 + a[i01 + 2] * w01 + a[i11 + 2] * w11;
  return out;
}

// Classify water in a real elevation grid. Sea is exactly zero in the source;
// lakes are dead-flat plateaus, confirmed later against imagery.
export function classifyWater(dem, w, h) {
  const n = w * h, water = new Uint8Array(n), lake = new Uint8Array(n);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, v = dem[i];
    if (v === 0) { water[i] = 255; continue; }
    const l = x > 0 ? dem[i - 1] : v, r = x < w - 1 ? dem[i + 1] : v, u = y > 0 ? dem[i - w] : v, d = y < h - 1 ? dem[i + w] : v;
    if (l === v && r === v && u === v && d === v) lake[i] = 255;
  }
  // Opening: drop one-pixel flats on terraced ground, keep real lakes.
  const er = morph(morph(lake, w, h, 2, true), h, w, 2, true);
  const di = morph(morph(er, w, h, 3, false), h, w, 3, false);
  for (let i = 0; i < n; i++) lake[i] = di[i] && !water[i] ? 255 : 0;
  return { water, lake };
}
// One separable pass of erosion or dilation; output is transposed.
function morph(src, w, h, R, erode) {
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let cnt = 0;
    for (let x = 0; x <= Math.min(R, w - 1); x++) if (src[row + x]) cnt++;
    for (let x = 0; x < w; x++) {
      const lo = Math.max(0, x - R), hi = Math.min(w - 1, x + R);
      out[x * h + y] = erode ? (cnt === hi - lo + 1 ? 1 : 0) : cnt > 0 ? 1 : 0;
      if (x + R + 1 < w && src[row + x + R + 1]) cnt++;
      if (x - R >= 0 && src[row + x - R]) cnt--;
    }
  }
  return out;
}

// ---- Synthetic relief ---------------------------------------------------
// A fixed ladder of wavelengths (metres). Every level evaluates the same
// function; a level only drops octaves its grid cannot resolve.
const LADDER = [];
for (let l = 24000, k = 0; l > 1.5; l *= 0.5, k++) {
  // rotate each octave to hide lattice alignment
  const a = k * 2.399, b = k * 1.113;
  const ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b);
  LADDER.push({ l, f: 1 / l, m: [ca * cb, sa, -ca * sb, -sa * cb, ca, sa * sb, sb, 0, cb], o: k * 19.19 });
}
const ND = [0, 0, 0, 0];
export const RELIEF_OUT = [0, 0];

// floor: finest real spacing at this point. spacing: grid spacing.
// Returns unit relief (multiply by gain) in out[0] and a cavity term in out[1].
function relief(px, py, pz, floor, spacing, ridge, out) {
  let sum = 0, dx = 0, dy = 0, dz = 0, cav = 0, wgt = 1;
  for (let k = 0; k < LADDER.length; k++) {
    const o = LADDER[k], l = o.l;
    if (l >= floor * 4) continue;
    if (l <= spacing * 2) break;
    const synth = l <= floor * 1.5 ? 1 : 1 - smooth(floor * 1.5, floor * 4, l);
    const band = l >= spacing * 4 ? 1 : smooth(spacing * 2, spacing * 4, l);
    const m = o.m, f = o.f;
    const x = (m[0] * px + m[1] * py + m[2] * pz) * f + o.o, y = (m[3] * px + m[4] * py + m[5] * pz) * f, z = (m[6] * px + m[7] * py + m[8] * pz) * f - o.o;
    noised(x, y, z, ND);
    const n = ND[0] * 1.4;
    // gradient back to world axes
    const gx = m[0] * ND[1] + m[3] * ND[2] + m[6] * ND[3], gy = m[1] * ND[1] + m[4] * ND[2] + m[7] * ND[3], gz = m[2] * ND[1] + m[5] * ND[2] + m[8] * ND[3];
    dx += gx * synth; dy += gy * synth; dz += gz * synth;
    const damp = 1 / (1 + 0.35 * (dx * dx + dy * dy + dz * dz));
    // ridged component
    const an = Math.sqrt(n * n + 0.02);
    let r = 1 - an * 1.6; r = r * r * (r > 0 ? 1 : 0);
    const rv = (r * wgt - 0.32) * 1.3;
    wgt = clamp(r * 1.8, 0.25, 1) * synth + wgt * (1 - synth);
    const v = (n * damp * (1 - ridge) + rv * (0.4 + 0.6 * damp) * ridge) * synth * band;
    // amplitude falls slightly faster than wavelength
    sum += v * l * Math.pow(l / 1000, 0.08);
    if (l < spacing * 64) cav += v;
  }
  out[0] = sum; out[1] = cav;
  return out;
}

// ---- Tile build ---------------------------------------------------------
export const PAD = 4;
const M = 5;
const DIRS8 = [1, 0, 1, 1, 0, 1, -1, 1, -1, 0, -1, -1, 0, -1, 1, -1];

function lakeLikeness(r, g, b, gw) {
  const lum = (r + g + b) / 3;
  const dark = 1 - smooth(50, 100, lum);
  const blue = smooth(-14, 6, b - Math.max(r, g * 0.85));
  const a = clamp(dark * blue * 1.6 + dark * 0.25, 0, 1);
  return Math.max(a, smooth(0.55, 0.95, gw) * (1 - smooth(110, 160, lum)));
}

/**
 * cfg: { S, C }  S relief quads per edge, C colour texture edge (with gutter)
 * layers: { dem: [layer...], img: [layer...] } coarse to fine. Each layer has
 *   `floor`, the finest spacing that source family can ever supply there.
 * parent: Float32Array(GV*GV) or null
 */
export function buildTile(world, tile, layers, parent, cfg) {
  const { face, level, x, y } = tile;
  const fr = tileFrame(face, level, x, y);
  const S = cfg.S, C = cfg.C, CI = C - 2 * PAD;
  const W = S + 1 + 2 * M, N = W * W;
  const spacing = fr.size / S, cspacing = fr.size / CI;
  const dems = layers?.dem || [], imgs = layers?.img || [];
  const { hw, hh, mw, mh, cw, ch } = world;

  const ext = Math.max(M / S, PAD / CI) + 0.005;
  const exact = level < 6;
  const K = 8, KN = K + 1;
  const L7 = new Float64Array(KN * KN * 7);
  const lon0 = Math.atan2(-fr.n[2], fr.n[0]);
  const d = [0, 0, 0];
  const P = new Float64Array(7);
  const evalAt = (u, v, out, o) => {
    cubeDir(face, fr.s0 + u * fr.span, fr.t0 + v * fr.span, d);
    const la = Math.asin(clamp(d[1], -1, 1));
    let lo = Math.atan2(-d[2], d[0]) - lon0;
    lo -= Math.round(lo / (2 * Math.PI)) * 2 * Math.PI;
    out[o] = d[0]; out[o + 1] = d[1]; out[o + 2] = d[2];
    out[o + 3] = la; out[o + 4] = lon0 + lo; out[o + 5] = mercX(lon0 + lo); out[o + 6] = mercY(la);
  };
  if (!exact) for (let j = 0; j < KN; j++) for (let i = 0; i < KN; i++)
    evalAt(-ext + ((1 + 2 * ext) * i) / K, -ext + ((1 + 2 * ext) * j) / K, L7, (j * KN + i) * 7);
  const at = (u, v) => {
    if (exact) return evalAt(u, v, P, 0);
    const fu = ((u + ext) / (1 + 2 * ext)) * K, fv = ((v + ext) / (1 + 2 * ext)) * K;
    const i = Math.min(K - 1, Math.max(0, fu | 0)), j = Math.min(K - 1, Math.max(0, fv | 0));
    const a = fu - i, b = fv - j, o = (j * KN + i) * 7, o2 = o + KN * 7;
    for (let c = 0; c < 7; c++) {
      const p = L7[o + c], q = L7[o + 7 + c], r = L7[o2 + c], s = L7[o2 + 7 + c];
      P[c] = p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b;
    }
  };
  // Polar fade for full-coverage streamed layers.
  const polar = (la) => 1 - smooth(1.36, 1.45, Math.abs(la));

  const col = [0, 0, 0], col2 = [0, 0, 0];
  let cFloor = GLOBAL_C_RES;
  const only = imgs.length === 1 && !imgs[0].feather && Math.abs(fr.n[1]) < 0.97 && level >= 6 ? imgs[0] : null;
  const onlyShift = only ? Math.round((only.px + only.w / 2) / only.scale - mercX(lon0)) : 0;
  const colorAt = (wu, wv) => {
    // wu,wv: warp in units of source pixels
    if (only) {
      const kk = only.floor / only.res;
      cFloor = only.floor;
      sampleRGBA(only.img, only.w, only.h, (P[5] + onlyShift) * only.scale - only.px - 0.5 + wu * kk, P[6] * only.scale - only.py - 0.5 + wv * kk, false, col);
      return;
    }
    cFloor = GLOBAL_C_RES;
    let have = false;
    const top = imgs[imgs.length - 1];
    if (top && !top.feather && polar(P[3]) >= 1) have = true;
    if (!have) sampleRGBA(world.color, cw, ch, (P[4] / (2 * Math.PI) + 0.5) * cw - 0.5 + wu, (0.5 - P[3] / Math.PI) * ch - 0.5 + wv, true, col);
    for (let k = have ? imgs.length - 1 : 0; k < imgs.length; k++) {
      const m = imgs[k];
      const X = wrapTo(m, P[5]), Y = P[6] * m.scale;
      const w = m.feather ? layerW(m, X, Y) : polar(P[3]);
      if (w <= 0) continue;
      const kk = m.floor / m.res;
      sampleRGBA(m.img, m.w, m.h, X - m.px - 0.5 + wu * kk, Y - m.py - 0.5 + wv * kk, false, w >= 1 ? col : col2);
      if (w < 1) { col[0] += (col2[0] - col[0]) * w; col[1] += (col2[1] - col[1]) * w; col[2] += (col2[2] - col[2]) * w; }
      cFloor = w >= 1 ? m.floor : Math.exp(Math.log(cFloor) + (Math.log(m.floor) - Math.log(cFloor)) * w);
    }
  };

  const base = new Float32Array(N), wat = new Float32Array(N), flo = new Float32Array(N);
  const rgh = new Float32Array(N), veg = new Float32Array(N), real = new Float32Array(N);
  const dirs = new Float64Array(N * 3);
  const gcol = new Uint8Array(N * 3);
  const logG = Math.log(GLOBAL_H_RES);

  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const o = j * W + i;
    at((i - M) / S, (j - M) / S);
    dirs[o * 3] = P[0]; dirs[o * 3 + 1] = P[1]; dirs[o * 3 + 2] = P[2];
    const gu = P[4] / (2 * Math.PI) + 0.5, gv = 0.5 - P[3] / Math.PI;
    const gw = bilinC(world.mask, mw, mh, gu, gv, 0);
    veg[o] = bilinC(world.mask, mw, mh, gu, gv, 1);
    rgh[o] = bilin(world.rough, hw, hh, gu, gv);
    colorAt(0, 0);
    gcol[o * 3] = col[0]; gcol[o * 3 + 1] = col[1]; gcol[o * 3 + 2] = col[2];
    let h = 0, w = gw, lf = logG, rw = 0;
    const top = dems[dems.length - 1];
    const full = top && !top.feather && polar(P[3]) >= 1;
    if (!full) {
      h = level < 4 ? bilin(world.height, hw, hh, gu, gv) : bspline(world.height, hw, hh, gu, gv, true);
    }
    for (let k = full ? dems.length - 1 : 0; k < dems.length; k++) {
      const m = dems[k];
      const X = wrapTo(m, P[5]), Y = P[6] * m.scale;
      const lw = m.feather ? layerW(m, X, Y) : polar(P[3]);
      if (lw <= 0) continue;
      let lh = layerH(m, m.dem, X, Y, spacing < m.res * 0.8);
      let lwat = layerH(m, m.water, X, Y, false) / 255;
      if (m.lake && lwat < 1) {
        const lk = layerH(m, m.lake, X, Y, false) / 255;
        if (lk > 0) lwat = Math.max(lwat, lk * lakeLikeness(col[0], col[1], col[2], gw));
      }
      if (lw >= 1) { h = lh; w = lwat; lf = Math.log(m.floor); rw = 1; }
      else {
        const hb = rw > 0 ? h : Math.max(h, 0);
        h = hb + (lh - hb) * lw; w += (lwat - w) * lw; lf += (Math.log(m.floor) - lf) * lw; rw = Math.max(rw, lw);
      }
    }
    base[o] = h; wat[o] = w; flo[o] = Math.exp(lf); real[o] = rw;
  }

  // Synthetic relief.
  const surf = new Float32Array(N), cav = new Float32Array(N);
  const R2 = RELIEF_OUT;
  const gBase = cfg.detail ?? 1;
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const o = j * W + i;
    let h = base[o], w = wat[o];
    const floor = flo[o], rw = real[o];
    const px = dirs[o * 3] * R_MEAN, py = dirs[o * 3 + 1] * R_MEAN, pz = dirs[o * 3 + 2] * R_MEAN;
    const coarse = 1 - rw; // share coming from the 20 km global grid
    if (coarse > 0) {
      // Global grid: shape a plausible coast and keep land above the sea.
      let gh = h;
      if (rw === 0) {
        const lakeG = h > 20 && w > 0.5;
        if (spacing < 12000 && w > 0.01 && w < 0.99) {
          let n = 0, amp = 0.32, l = 16000;
          for (let k = 0; k < 9 && l > spacing * 2; k++, l *= 0.5, amp *= 0.62) {
            const f = 1 / l;
            n += simplex(px * f + 40.5 + k * 7, py * f, pz * f) * amp * smooth(spacing * 2, spacing * 4, l);
          }
          const ww = w + n * Math.min(1, 4 * w * (1 - w) + 0.15);
          const sh = clamp(spacing / 16000, 0.015, 0.5);
          w = smooth(0.5 - sh, 0.5 + sh, ww);
          if (!lakeG) gh = w >= 0.5 ? 0 : Math.max(Math.min(h, 400) , 0) * smooth(0.5, 0.1, ww) + Math.max(h - 400, 0) + (0.5 - ww) * 40;
        } else if (!lakeG) gh = Math.max(h, 0);
        if (lakeG) gh = h;
        h = gh;
      }
    }
    if (floor * 4 > spacing * 2 && w < 0.999 && gBase > 0) {
      const r = rgh[o];
      // gain for unresolved coarse relief, and for fine relief on real data
      let gainC = 0.012 + 0.16 * r * r + 0.03 * r;
      let gainF = 0;
      if (rw > 0) {
        const i0 = Math.max(i - 2, 0), i1 = Math.min(i + 2, W - 1), j0 = Math.max(j - 2, 0), j1 = Math.min(j + 2, W - 1);
        const sl = Math.hypot((base[j * W + i1] - base[j * W + i0]) / ((i1 - i0) * spacing), (base[j1 * W + i] - base[j0 * W + i]) / ((j1 - j0) * spacing));
        gainF = 0.025 + 0.22 * Math.min(1.2, sl);
      }
      const t = smooth(Math.log(3000), Math.log(150), Math.log(floor));
      const gain = (gainC + (gainF - gainC) * (rw > 0 ? Math.max(t, 0.5 * rw) : 0)) * gBase;
      relief(px, py, pz, floor, spacing, 0.25 + 0.6 * r, R2);
      let dsp = R2[0] * gain;
      if (coarse > 0 && rw < 1) {
        // keep synthetic relief proportionate to the real elevation nearby
        const lim = 60 + Math.max(h, 0) * 0.9 + 500 * r;
        const soft = lim * Math.tanh(dsp / lim);
        dsp = soft + (dsp - soft) * rw;
        dsp *= 1 - coarse * (1 - smooth(0, 0.6, 1 - w)) ;
      }
      h += dsp * (1 - w);
      if (rw < 0.5 && w < 0.5 && base[o] > -100) h = Math.max(h, Math.min(Math.max(base[o], 0.5), 2));
      cav[o] = R2[1];
    }
    wat[o] = w;
    surf[o] = h;
  }

  // Relief texture.
  const RS = S + 1;
  const rel = new Uint8Array(RS * RS * 4);
  const { T1, T2, n: up } = fr;
  const c0 = (M + (S >> 1)) * W + M + (S >> 1);
  const dv3 = (a, b) => [0, 1, 2].map((c) => (dirs[b * 3 + c] - dirs[a * 3 + c]) * R_MEAN * 0.5);
  const du = dv3(c0 - 1, c0 + 1), dv = dv3(c0 - W, c0 + W);
  const dt3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const a11 = dt3(du, T1), a12 = dt3(du, T2), a21 = dt3(dv, T1), a22 = dt3(dv, T2);
  const det = a11 * a22 - a12 * a21, step = Math.sqrt(Math.abs(det));
  const slopeA = new Float32Array(N);
  for (let j = 1; j < W - 1; j++) for (let i = 1; i < W - 1; i++) {
    const o = j * W + i;
    const gu = (surf[o + 1] - surf[o - 1]) * 0.5, gv = (surf[o + W] - surf[o - W]) * 0.5;
    let gx = (a22 * gu - a12 * gv) / det, gy = (a11 * gv - a21 * gu) / det;
    const wk = 1 - wat[o];
    gx *= wk; gy *= wk;
    slopeA[o] = Math.sqrt(gx * gx + gy * gy);
    if (i < M || j < M || i > M + S || j > M + S) continue;
    let occ = 0;
    const h0 = surf[o];
    if (level >= 5) for (let k = 0; k < 8; k++) {
      const sx = DIRS8[k * 2] + DIRS8[k * 2 + 1] * W, dl = ((k & 1) ? 1.4142 : 1) * step;
      let mx = 0;
      for (let r = 1; r <= M; r++) { const t = (surf[o + sx * r] - h0) / (r * dl); if (t > mx) mx = t; }
      occ += mx / Math.sqrt(1 + mx * mx);
    }
    const il = 1 / Math.sqrt(gx * gx + gy * gy + 1);
    const q = ((j - M) * RS + (i - M)) * 4;
    rel[q] = (-gx * il * 0.5 + 0.5) * 255 + 0.5;
    rel[q + 1] = (-gy * il * 0.5 + 0.5) * 255 + 0.5;
    rel[q + 2] = clamp(1 - (occ / 8) * 1.3, 0, 1) * 255;
    rel[q + 3] = clamp(veg[o], 0, 1) * 255;
  }

  // Colour texture.
  const ctex = new Uint8Array(C * C * 4);
  const gridAt = (arr, u, v) => {
    let fx = u * S + M, fy = v * S + M;
    fx = fx < 1 ? 1 : fx > W - 2.001 ? W - 2.001 : fx; fy = fy < 1 ? 1 : fy > W - 2.001 ? W - 2.001 : fy;
    const i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, o = j * W + i;
    const p = arr[o], q = arr[o + 1], r = arr[o + W], s = arr[o + W + 1];
    return p + (q - p) * a + (r - p) * b + (p - q - r + s) * a * b;
  };
  // Which colour floor applies is only known after sampling; probe the centre.
  at(0.5, 0.5); colorAt(0, 0);
  let maxFloor = imgs.length && !imgs[imgs.length - 1].feather ? cFloor : GLOBAL_C_RES;
  const anyMag = maxFloor / cspacing > 1 && maxFloor > 60;
  for (let j = 0; j < C; j++) for (let i = 0; i < C; i++) {
    const u = (i - PAD + 0.5) / CI, v = (j - PAD + 0.5) / CI;
    at(u, v);
    const px = P[0] * R_MEAN, py = P[1] * R_MEAN, pz = P[2] * R_MEAN;
    let wu = 0, wv = 0;
    if (anyMag) {
      const fl = gridAt(flo, u, v);
      const cf = Math.min(maxFloor, Math.max(fl * 0.5, 8));
      const mg = smooth(1, 3, cf / cspacing);
      if (mg > 0) {
        const f = 1 / (cf * 1.5);
        wu = simplex(px * f, py * f + 9.1, pz * f) * 0.5 * mg;
        wv = simplex(px * f + 5.3, py * f, pz * f + 1.7) * 0.5 * mg;
      }
    }
    colorAt(wu, wv);
    let r = col[0] / 255, g = col[1] / 255, b = col[2] / 255;
    const w = gridAt(wat, u, v);
    const mag = cFloor > 60 ? smooth(1, 4, cFloor / cspacing) * smooth(60, 200, cFloor) : 0;
    if (mag > 0 && w < 0.99) {
      const sl = gridAt(slopeA, u, v), cv = gridAt(cav, u, v);
      let n = 0;
      for (let k = 0; k < LADDER.length; k++) {
        const o = LADDER[k], l = o.l;
        if (l > cFloor * 2) continue;
        if (l < cspacing * 2.5) break;
        if (l > cspacing * 96) continue;
        const wgt = smooth(cspacing * 2.5, cspacing * 5, l) * (1 - smooth(cspacing * 48, cspacing * 96, l));
        n += simplex(px * o.f + o.o, py * o.f + 71.7, pz * o.f) * wgt;
      }
      n *= 0.6;
      const coarseC = smooth(200, 4000, cFloor);
      const lum = 0.3 * r + 0.59 * g + 0.11 * b;
      const snow = smooth(0.6, 0.78, lum) * (1 - smooth(0.06, 0.16, r - b));
      const amt = mag * (0.45 + 0.55 * coarseC);
      const m = 1 + (n * 0.22 + clamp(cv, -1, 1) * 0.35) * amt * (1 - snow * 0.75);
      r *= m * (1 + n * 0.06 * amt); g *= m; b *= m * (1 - n * 0.08 * amt);
      const rock = smooth(0.6 - 0.2 * coarseC, 1.2 - 0.3 * coarseC, sl + n * 0.25) * amt * 0.8;
      if (rock > 0.001) {
        const rl = clamp(0.16 + lum * 0.5, 0.2, 0.5) * (1 + n * 0.3);
        const tr = rl * 0.75 + r * 0.3 + 0.02, tg = rl * 0.72 + g * 0.3 + 0.01, tb = rl * 0.7 + b * 0.3;
        r += (tr - r) * rock; g += (tg - g) * rock; b += (tb - b) * rock;
      }
    }
    const q = (j * C + i) * 4;
    ctex[q] = r >= 1 ? 255 : r <= 0 ? 0 : r * 255 + 0.5;
    ctex[q + 1] = g >= 1 ? 255 : g <= 0 ? 0 : g * 255 + 0.5;
    ctex[q + 2] = b >= 1 ? 255 : b <= 0 ? 0 : b * 255 + 0.5;
    ctex[q + 3] = clamp(w, 0, 1) * 255 + 0.5;
  }

  const mesh = buildMesh(fr, surf, W, S, parent, tile.from);
  let trees = null;
  if (cfg.trees && level >= TIERS[0].minLevel) {
    trees = scatterTrees(fr, (u, v, o) => {
      o[0] = gridAt(surf, u, v); o[1] = gridAt(wat, u, v); o[2] = gridAt(veg, u, v); o[3] = gridAt(slopeA, u, v);
      const q = ((Math.min(C - 1, (v * CI + PAD) | 0)) * C + Math.min(C - 1, (u * CI + PAD) | 0)) * 4;
      o[4] = ctex[q]; o[5] = ctex[q + 1]; o[6] = ctex[q + 2];
    }, mesh.center, cfg.trees);
  }
  return { ...mesh, rel, RS, ctex, C, trees };
}

function buildMesh(fr, surf, W, S, parent, from) {
  const { face, level, x, y, n: up } = fr;
  const heights = new Float32Array(GV * GV), st = S / G;
  let hmin = Infinity, hmax = -Infinity;
  for (let j = 0; j < GV; j++) for (let i = 0; i < GV; i++) {
    const h = surf[(j * st + M) * W + i * st + M];
    heights[j * GV + i] = h;
    if (h < hmin) hmin = h;
    if (h > hmax) hmax = h;
  }
  const hc = (hmin + hmax) / 2;
  const Nc = A / Math.sqrt(1 - E2 * up[1] * up[1]);
  const center = [(Nc + hc) * up[0], (Nc * (1 - E2) + hc) * up[1], (Nc + hc) * up[2]];
  const nv = GV * GV + 4 * GV;
  const verts = new Float32Array(nv * VSTRIDE);
  const fineP = new Float64Array(GV * GV * 3), cp = new Float64Array(GV * GV * 3), nd = new Float64Array(GV * GV * 3);
  const d = [0, 0, 0];
  const put = (o, h, out) => {
    const nx = nd[o * 3], ny = nd[o * 3 + 1], nz = nd[o * 3 + 2];
    const Nn = A / Math.sqrt(1 - E2 * ny * ny);
    out[o * 3] = (Nn + h) * nx - center[0];
    out[o * 3 + 1] = (Nn * (1 - E2) + h) * ny - center[1];
    out[o * 3 + 2] = (Nn + h) * nz - center[2];
  };
  for (let j = 0; j < GV; j++) for (let i = 0; i < GV; i++) {
    const o = j * GV + i;
    // Integer lattice coordinates keep shared edges bit-identical across tiles.
    const tot = G * 2 ** level;
    cubeDir(face, -1 + (2 * (x * G + i)) / tot, -1 + (2 * (y * G + j)) / tot, d);
    nd[o * 3] = d[0]; nd[o * 3 + 1] = d[1]; nd[o * 3 + 2] = d[2];
    put(o, heights[o], fineP);
  }
  let maxDelta = 0;
  if (parent) {
    const ox = (x & 1) * (G / 2), oy = (y & 1) * (G / 2);
    for (let j = 0; j < GV; j += 2) for (let i = 0; i < GV; i += 2) {
      const o = j * GV + i, h = parent[(oy + j / 2) * GV + ox + i / 2];
      put(o, h, cp);
      maxDelta = Math.max(maxDelta, Math.abs(h - heights[o]));
      if (h < hmin) hmin = h;
      if (h > hmax) hmax = h;
    }
    const mid = (o, a, b) => { for (let c = 0; c < 3; c++) cp[o * 3 + c] = (cp[a * 3 + c] + cp[b * 3 + c]) / 2; };
    for (let j = 0; j < GV; j++) for (let i = 0; i < GV; i++) {
      const o = j * GV + i;
      if (i & 1) { if (j & 1) mid(o, o - GV - 1, o + GV + 1); else mid(o, o - 1, o + 1); }
      else if (j & 1) mid(o, o - GV, o + GV);
    }
  } else cp.set(fineP);
  let radius = 0;
  for (let o = 0; o < GV * GV; o++) {
    for (let c = 0; c < 3; c++) { verts[o * 6 + c] = fineP[o * 3 + c]; verts[o * 6 + 3 + c] = cp[o * 3 + c] - fineP[o * 3 + c]; }
    const r = Math.hypot(fineP[o * 3], fineP[o * 3 + 1], fineP[o * 3 + 2]);
    if (r > radius) radius = r;
  }
  const drop = Math.max(fr.size * (level < 8 ? 0.03 : 0.015), maxDelta * 1.2, 1.5);
  for (let e = 0; e < 4; e++) for (let k = 0; k < GV; k++) {
    const ij = edgeIJ(e, k), o = ij[1] * GV + ij[0], q = (GV * GV + e * GV + k) * 6;
    for (let c = 0; c < 3; c++) { verts[q + c] = fineP[o * 3 + c] - nd[o * 3 + c] * drop; verts[q + 3 + c] = verts[o * 6 + 3 + c]; }
  }
  // Oriented bounds in the tile frame.
  const box = [Infinity, -Infinity, Infinity, -Infinity, Infinity, -Infinity];
  const ax = [fr.T1, fr.T2, up];
  for (let o = 0; o < GV * GV; o++) {
    if (level > 6 && (o % GV) % 4 && ((o / GV) | 0) % 4) continue;
    for (let a = 0; a < 3; a++) {
      const A3 = ax[a];
      const v = fineP[o * 3] * A3[0] + fineP[o * 3 + 1] * A3[1] + fineP[o * 3 + 2] * A3[2];
      const w = cp[o * 3] * A3[0] + cp[o * 3 + 1] * A3[1] + cp[o * 3 + 2] * A3[2];
      box[a * 2] = Math.min(box[a * 2], v, w); box[a * 2 + 1] = Math.max(box[a * 2 + 1], v, w);
    }
  }
  if (level > 6) { box[4] = Math.min(box[4], hmin - hc - fr.size * 0.01); box[5] = Math.max(box[5], hmax - hc); }
  let settle = null;
  if (from) {
    // Offsets back to an earlier version of this same tile, for crossfading.
    settle = new Float32Array(nv * 3);
    const tmp = new Float64Array(3);
    const putFrom = (o) => { const nx = nd[o * 3], ny = nd[o * 3 + 1], nz = nd[o * 3 + 2], h = from[o], Nn = A / Math.sqrt(1 - E2 * ny * ny);
      tmp[0] = (Nn + h) * nx - center[0]; tmp[1] = (Nn * (1 - E2) + h) * ny - center[1]; tmp[2] = (Nn + h) * nz - center[2]; };
    for (let v = 0; v < nv; v++) {
      let o = v;
      if (v >= GV * GV) { const k = v - GV * GV, ij = edgeIJ((k / GV) | 0, k % GV); o = ij[1] * GV + ij[0]; }
      putFrom(o);
      for (let c = 0; c < 3; c++) settle[v * 3 + c] = tmp[c] - fineP[o * 3 + c];
      if (v < GV * GV) radius = Math.max(radius, Math.hypot(tmp[0], tmp[1], tmp[2]));
    }
  }
  return { verts, heights, center, radius, hmin, hmax, n: up, T1: fr.T1, T2: fr.T2, box, settle };
}

export function edgeIJ(e, k) {
  return e === 0 ? [k, 0] : e === 1 ? [G, k] : e === 2 ? [G - k, G] : [0, G - k];
}
export function gridIndices() {
  const idx = [];
  for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
    const a = j * GV + i, b = a + 1, c = a + GV, d = c + 1;
    idx.push(a, b, d, a, d, c);
  }
  for (let e = 0; e < 4; e++) for (let k = 0; k < G; k++) {
    const [i0, j0] = edgeIJ(e, k), [i1, j1] = edgeIJ(e, k + 1);
    const a = j0 * GV + i0, b = j1 * GV + i1, c = GV * GV + e * GV + k, dd = c + 1;
    idx.push(a, c, dd, a, dd, b);
  }
  return new Uint16Array(idx);
}

// ---- Scattered trees ----------------------------------------------------
// Trees sit on fixed lattices in cube space, so every level that carries a
// tier places the same trees. Instance: x, y, z, height, r, g, b, appearDist.
export const TREE_STRIDE = 8;
const TIERS = [{ cells: 2 ** 18, minLevel: 12, appear: 6000 }, { cells: 2 ** 19, minLevel: 14, appear: 2600 }, { cells: 2 ** 20, minLevel: 15, appear: 1100 }];
export function scatterTrees(fr, sample, center, density = 1) {
  const out = [];
  const { face, level, x, y } = fr;
  const d = [0, 0, 0], smp = [0, 0, 0, 0, 0, 0, 0];
  for (let ti = 0; ti < TIERS.length; ti++) {
    const T = TIERS[ti];
    if (level < T.minLevel) continue;
    const per = T.cells / 2 ** level; // cells per tile edge
    for (let j = 0; j < per; j++) for (let i = 0; i < per; i++) {
      const ci = x * per + i, cj = y * per + j;
      const hsh = hash3(ci, cj, face * 7 + ti);
      const r0 = (hsh & 1023) / 1023, r1 = ((hsh >>> 10) & 1023) / 1023, r2 = ((hsh >>> 20) & 1023) / 1023;
      if (r0 > density) continue;
      const u = (i + 0.1 + 0.8 * r1) / per, v = (j + 0.1 + 0.8 * r2) / per;
      sample(u, v, smp); // h, water, veg, slope, r, g, b
      const [h, w, veg, sl, cr, cg, cb] = smp;
      if (w > 0.2 || sl > 0.9) continue;
      const lum = (cr + cg + cb) / 765;
      // greenness of the imagery confirms forest
      const green = clamp((cg - cr) / 18 + 0.3, 0, 1) * clamp((cg - cb) / 20 + 0.6, 0, 1);
      const p = 0.8 * veg * (0.25 + 0.95 * green) * (1 - smooth(0.32, 0.5, lum)) * (1 - smooth(0.6, 0.9, sl));
      const r3 = rand3(ci, cj, 91 + ti);
      if (r3 > p) continue;
      cubeDir(face, fr.s0 + u * fr.span, fr.t0 + v * fr.span, d);
      const N = A / Math.sqrt(1 - E2 * d[1] * d[1]), hh = h - 0.5;
      const r4 = rand3(ci, cj, 17 + ti);
      const size = (10 + 10 * r4 * r4 + 3 * veg) * (ti === 0 ? 1.35 : ti === 1 ? 1.15 : 1);
      out.push((N + hh) * d[0] - center[0], (N * (1 - E2) + hh) * d[1] - center[1], (N + hh) * d[2] - center[2], size,
        cr / 255, cg / 255, cb / 255, T.appear * (0.55 + 0.45 * rand3(ci, cj, 5 + ti)));
    }
  }
  return out.length ? new Float32Array(out) : null;
}
