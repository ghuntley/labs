// Device support: what this GPU and browser can do, and fallbacks for what they cannot.
// Covers Safari on iOS and iPadOS, Android WebView and desktop browsers.
import * as THREE from '../vendor/three.module.min.js';

// Capabilities of the WebGL context behind a three.js renderer.
export function gpuCaps(R) {
  const r = R?.renderer, caps = { hdr: false, float32: false, floatLinear: false, maxTex: 4096, maxPoint: 64, fragUniforms: 224, vertUniforms: 256, varyings: 15 };
  if (!r) return caps;
  const has = n => { try { return !!r.extensions?.has?.(n); } catch (e) { return false; } };
  caps.float32 = has('EXT_color_buffer_float');
  caps.hdr = (caps.float32 || has('EXT_color_buffer_half_float')) && R.hdr !== false;
  caps.floatLinear = has('OES_texture_float_linear');
  try {
    const gl = r.getContext?.();
    if (gl) {
      caps.maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || caps.maxTex;
      caps.maxPoint = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE)?.[1] || caps.maxPoint;
      caps.fragUniforms = gl.getParameter(gl.MAX_FRAGMENT_UNIFORM_VECTORS) || caps.fragUniforms;
      caps.vertUniforms = gl.getParameter(gl.MAX_VERTEX_UNIFORM_VECTORS) || caps.vertUniforms;
      caps.varyings = gl.getParameter(gl.MAX_VARYING_VECTORS) || caps.varyings;
    }
  } catch (e) { /* keep the WebGL 2 minimums */ }
  return caps;
}

// True when the GPU can really draw into `target`. Some drivers advertise float targets and then refuse them.
export function targetWorks(r, target) {
  try {
    const gl = r.getContext?.(); if (!gl || !r.initRenderTarget) return true;
    const prev = r.getRenderTarget();
    r.setRenderTarget(target); const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE; r.setRenderTarget(prev);
    return ok;
  } catch (e) { return false; }
}

// A 2D drawing context. Safari before 16.4 has OffscreenCanvas without a 2D context, or none at all.
export function canvas2d(w, h, o) {
  if (typeof OffscreenCanvas === 'function') {
    try { const c = new OffscreenCanvas(w, h), g = c.getContext('2d', o); if (g) return g; } catch (e) { /* fall through */ }
  }
  if (typeof document !== 'undefined' && document.createElement) {
    try { const c = document.createElement('canvas'); c.width = w; c.height = h; return c.getContext('2d', o) || null; } catch (e) { return null; }
  }
  return null;
}

// Pixel size of a WebP file without decoding it.
export function webpSize(buf) {
  try {
    const d = new DataView(buf), tag = o => String.fromCharCode(d.getUint8(o), d.getUint8(o + 1), d.getUint8(o + 2), d.getUint8(o + 3));
    if (tag(0) !== 'RIFF' || tag(8) !== 'WEBP') return null;
    const k = tag(12), u24 = o => d.getUint8(o) | (d.getUint8(o + 1) << 8) | (d.getUint8(o + 2) << 16);
    if (k === 'VP8X') return [u24(24) + 1, u24(27) + 1];
    if (k === 'VP8 ') return [d.getUint16(26, true) & 0x3fff, d.getUint16(28, true) & 0x3fff];
    if (k === 'VP8L') { const b = d.getUint32(21, true); return [(b & 0x3fff) + 1, ((b >>> 14) & 0x3fff) + 1]; }
  } catch (e) { /* unknown */ }
  return null;
}

// Decode an image, optionally scaled. Tries the strict options first and relaxes them for older WebKit.
export async function decodeImage(buf, type, size) {
  const blob = new Blob([buf], { type });
  const fit = img => {
    if (!size || (img.width <= size[0] && img.height <= size[1])) return img;
    const g = canvas2d(size[0], size[1]); if (!g) return img;
    g.imageSmoothingEnabled = true; try { g.imageSmoothingQuality = 'high'; } catch (e) { /* optional */ }
    g.drawImage(img, 0, 0, size[0], size[1]); img.close?.(); return g.canvas;
  };
  if (typeof createImageBitmap === 'function') {
    const base = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
    const tries = size ? [{ ...base, resizeWidth: size[0], resizeHeight: size[1], resizeQuality: 'high' }, base, undefined] : [base, undefined];
    for (const o of tries) { try { return fit(await (o ? createImageBitmap(blob, o) : createImageBitmap(blob))); } catch (e) { /* next */ } }
  }
  if (typeof Image === 'undefined') throw new Error('no image decoder');
  const url = URL.createObjectURL(blob), img = new Image();
  try { await new Promise((ok, no) => { img.onload = ok; img.onerror = () => no(new Error('image failed to decode')); img.src = url; }); }
  finally { URL.revokeObjectURL(url); }
  return fit(img);
}

// Half-float RGBA data texture. Filtering it is core WebGL 2, unlike 32-bit float.
export function halfTexture(data, w, h) {
  const d = new Uint16Array(data.length); for (let i = 0; i < d.length; i++) d[i] = THREE.DataUtils.toHalfFloat(data[i]);
  const t = new THREE.DataTexture(d, w, h, THREE.RGBAFormat, THREE.HalfFloatType);
  t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t;
}

// Hashing without sin(), whose precision varies between mobile GPUs, and atlas addressing that
// survives the reciprocal approximation some GPUs use for division.
export const HASH_GLSL = /* glsl */`
float fxHash(float n) { n = fract(n * 0.1031); n *= n + 33.33; n *= n + n; return fract(n); }
float fxHash2(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec2 fxHash22(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
vec3 fxHash32(vec2 p) { vec3 q = fract(vec3(p.xyx) * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
vec2 fxCell(float f, vec2 g) {
  f = floor(f + 0.5); float n = g.x * g.y; f -= n * floor((f + 0.5) / n);
  float row = floor((f + 0.5) / g.x); return vec2(f - row * g.x, row);
}
`;
