// Textures built from baked data. Backend neutral.
import * as THREE from '../three.js';
import * as assets from '../core/assets.js';

// Tests and other hosts without a canvas may supply their own decoder: (path, w, h) -> { w, h, data }.
export const decoder = { pixels: null };

export async function pixels(path, w, h) {
  if (decoder.pixels) return decoder.pixels(path, w, h);
  const img = await assets.image(path, 8192);
  w ||= img.width; h ||= img.height;
  const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
  const x = c.getContext('2d', { willReadFrequently: true });
  x.imageSmoothingQuality = 'high'; x.drawImage(img, 0, 0, w, h); img.close?.();
  return { w, h, data: new Uint8Array(x.getImageData(0, 0, w, h).data.buffer) };
}
export function dataTex(p) {
  const t = new THREE.DataTexture(p.data, p.w, p.h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.flipY = false; t.colorSpace = THREE.NoColorSpace; t.needsUpdate = true;
  return t;
}

// -> render's bake descriptor { map, dirMap, encoding, scale, channel, hasSun, ao } plus `bytes`.
export async function loadLightmap(dir, e, { max = 2048, directional = true } = {}) {
  const k = Math.min(1, max / Math.max(e.w, e.h)), w = Math.max(4, Math.round(e.w * k)), h = Math.max(4, Math.round(e.h * k));
  const needDir = directional || e.hasSun;
  const dw = e.hasSun ? w : Math.max(4, w >> 1), dh = e.hasSun ? h : Math.max(4, h >> 1);
  const [E, D, V] = await Promise.all([pixels(dir + e.map, w, h), directional && e.dir ? pixels(dir + e.dir, dw, dh) : null, e.hasSun && e.vis ? pixels(dir + e.vis, dw, dh) : null]);
  const out = { map: dataTex(E), dirMap: null, encoding: e.encoding || 'log', scale: e.scale, channel: 1, vertex: false, hasSun: !!V, ao: 0.5, directional: !!D, bytes: w * h * 4 };
  if (needDir && (D || V)) {
    const P = D || { w: dw, h: dh, data: new Uint8Array(dw * dh * 4).fill(128) };
    for (let i = 0; i < dw * dh; i++) P.data[i * 4 + 3] = V ? V.data[i * 4] : 255;
    out.dirMap = dataTex(P); out.bytes += dw * dh * 4;
  }
  return out;
}

// Fast conversion of non-negative floats to half floats.
const F32 = new Float32Array(1), U32 = new Uint32Array(F32.buffer);
export function half(v) {
  F32[0] = v > 0 ? (v < 6e4 ? v : 6e4) : 0;
  const b = U32[0], e = (b >>> 23) - 112;
  return e <= 0 ? 0 : (e << 10) | ((b >>> 13) & 1023);
}

// Equirect half-float texture. Input row 0 is up; three expects row 0 down.
export function equirect(rgb, w, h) {
  const d = new Uint16Array(w * h * 4).fill(0x3c00), hf = half;
  if (rgb) for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const s = (y * w + x) * 3, o = ((h - 1 - y) * w + x) * 4;
    d[o] = hf(rgb[s]); d[o + 1] = hf(rgb[s + 1]); d[o + 2] = hf(rgb[s + 2]);
  }
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.mapping = THREE.EquirectangularReflectionMapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.colorSpace = THREE.LinearSRGBColorSpace;
  t.wrapS = THREE.RepeatWrapping; t.needsUpdate = true;
  return t;
}

// Five slabs stacked along z: c0+sky, cx+sun, cy+occ(+x), cz+occ(-x), occ(+y,-y,+z,-z).
export function volumeTexture(V, hasSun = true, direct = 1, into = null) {
  const [nx, ny, nz] = V.dims, n = nx * ny * nz, d = into ? into.image.data : new Uint16Array(n * 4 * 5), hf = THREE.DataUtils.toHalfFloat;
  const put = (s, i, a, b, c, e) => { const o = (s * n + i) * 4; d[o] = hf(a); d[o + 1] = hf(b); d[o + 2] = hf(c); d[o + 3] = hf(e); };
  const sh = V.sh, occ = i => V.occ ? V.occ[i] / 127 : 2;
  const at = direct === 1 || !V.ind ? j => sh[j] : j => V.ind[j] + V.dir[j] * direct;
  for (let i = 0; i < n; i++) {
    const j = i * 12, q = i * 6;
    put(0, i, at(j), at(j + 1), at(j + 2), V.sky ? V.sky[i] : 1);
    put(1, i, at(j + 3), at(j + 4), at(j + 5), hasSun && V.sun ? V.sun[i] : 1);
    put(2, i, at(j + 6), at(j + 7), at(j + 8), occ(q));
    put(3, i, at(j + 9), at(j + 10), at(j + 11), occ(q + 1));
    put(4, i, occ(q + 2), occ(q + 3), occ(q + 4), occ(q + 5));
  }
  if (into) { into.needsUpdate = true; return into; }
  const t = new THREE.Data3DTexture(d, nx, ny, nz * 5);
  t.format = THREE.RGBAFormat; t.type = THREE.HalfFloatType; t.minFilter = t.magFilter = THREE.LinearFilter;
  t.wrapS = t.wrapT = t.wrapR = THREE.ClampToEdgeWrapping; t.unpackAlignment = 1; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}

export async function loadLogImage(path, scale) {
  const p = await pixels(path), lut = Float32Array.from({ length: 256 }, (_, i) => (2 ** (i / 255 * 14) - 1) / 256 * scale), n = p.w * p.h, rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = lut[p.data[i * 4 + c]];
  return { width: p.w, height: p.h, rgb };
}

// sqrt-encoded backdrop -> { width, height, rgb }
export async function loadBackdrop(path, range, max = 2048) {
  const p = await pixels(path), lut = Float32Array.from({ length: 256 }, (_, i) => (i / 255) ** 2 * range);
  const src = p.w > max ? await pixels(path, max, max / 2) : p, n = src.w * src.h, rgb = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) for (let c = 0; c < 3; c++) rgb[i * 3 + c] = lut[src.data[i * 4 + c]];
  return { width: src.w, height: src.h, rgb };
}
