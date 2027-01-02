// Texture set. Baked atlases load through app/assets.js; procedural stand-ins cover node and load failures.
import * as THREE from '../vendor/three.module.min.js';
import { rasterGlyphs } from './glyphs.js';
import { makeRng } from './util.js';
import { decodeImage, webpSize, gpuCaps, canvas2d } from './compat.js';
import { FIRE_ATLAS } from './fireatlas.js';

// Volume atlas layout (see tests/the-matrix/fx/art/pack_vol.py).
export const VOL = { cols: 8, rows: 6, smoke: [0, 32], wisp: [32, 16] };
// Fire sequences (see tests/the-matrix/fx/art/pack_fire.py). Lists are interchangeable takes.
export const FIRE = { ...FIRE_ATLAS.seqs, blast: ['blast1', 'blast2', 'blast3'], roll: ['roll1', 'roll2'] };
export const FIRE_ENC = FIRE_ATLAS.enc;
export const SPR = {
  glow: 0, dot: 1, disc: 2, ring: 3, streak: 4, glint: 5, flame1: 6, flame2: 7, star1: 8, star2: 9, drop: 10, bubble: 11, burst1: 12, burst2: 13,
  crown: 14, grit: 15, chip: 16, shard: 17, feather: 18, leaf: 19, flare: 20, ray: 21, shock: 22, crackle: 23, mist: 24, pixel: 25, bar: 26, jet: 27,
  spikes: 28, bokeh: 29, ripple: 30, wisp: 31,
};
export const SPR_GRID = [8, 4];
export const DECAL = { hole_concrete: 0, hole_stone: 1, hole_plaster: 2, hole_wood: 3, hole_metal: 4, hole_glass: 5, hole_tile: 6, hole_soft: 7, hole_dirt: 8, blood: 9, blood_dir: 10, blood_pool: 11, scorch: 12, crack: 13, spall: 14, wet: 15 };

function dataTex(data, w, h, o = {}) {
  const t = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  t.magFilter = THREE.LinearFilter; t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = o.mip !== false;
  if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true; return t;
}

// The red channel of an opaque image, read back in strips to keep the scratch canvas small.
function redChannel(img) {
  const w = img.width, h = img.height, rows = Math.min(h, 256), g = canvas2d(w, rows, { willReadFrequently: true });
  if (!g) return null;
  try {
    const d = new Uint8Array(w * h); let any = 0;
    for (let y = 0; y < h; y += rows) {
      const n = Math.min(rows, h - y); g.clearRect(0, 0, w, rows); g.drawImage(img, 0, y, w, n, 0, 0, w, n);
      const px = g.getImageData(0, 0, w, n).data;
      for (let i = 0, o = y * w, m = w * n; i < m; i++) { const v = px[i * 4]; d[o + i] = v; any |= v; }
    }
    return any ? d : null; // a blank readback means the browser withholds canvas pixels
  } catch (e) { return null; } finally { g.canvas.width = g.canvas.height = 1; }
}
const freeImage = im => { im.close?.(); if (im.getContext) im.width = im.height = 1; };

// Decode without premultiplying. `o.scale` and `o.max` bound the decoded size. `o.red` keeps one channel.
export async function loadRaw(assets, path, o = {}) {
  if (assets.buffer && (typeof createImageBitmap === 'function' || typeof Image !== 'undefined')) {
    const buf = await assets.buffer(path), dim = webpSize(buf); let size = null;
    if (dim) { const k = Math.min(o.scale || 1, (o.max || 8192) / Math.max(dim[0], dim[1])); if (k < 0.99) size = [Math.max(1, Math.round(dim[0] * k)), Math.max(1, Math.round(dim[1] * k))]; }
    const bmp = await decodeImage(buf, 'image/webp', size);
    const red = o.red ? redChannel(bmp) : null;
    let t;
    if (red) { t = new THREE.DataTexture(red, bmp.width, bmp.height, THREE.RedFormat, THREE.UnsignedByteType); t.unpackAlignment = 1; freeImage(bmp); }
    else { t = new THREE.Texture(bmp); t.flipY = false; t.premultiplyAlpha = false; }
    if (o.release && assets.release) {
      // Once on the GPU the decoded copy is dead weight on phones. It is decoded again if the context is lost.
      const drop = () => {
        t.onUpdate = () => {
          const im = t.image; if (!im || im.released) return;
          t.onUpdate = null;
          if (red) { im.data = null; im.released = true; } else { t.image = { width: im.width, height: im.height, released: true }; freeImage(im); }
        };
      };
      drop();
      t.userData.reload = async () => {
        const im = await decodeImage(await assets.buffer(path), 'image/webp', size); assets.release(path);
        if (red) { const d = redChannel(im); freeImage(im); if (!d) return; t.image.data = d; t.image.released = false; } else t.image = im;
        drop(); t.needsUpdate = true;
      };
      assets.release(path);
    }
    t.generateMipmaps = o.mip !== false; t.minFilter = o.mip === false ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    if (o.repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
    if (o.srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.needsUpdate = true; return t;
  }
  const t = await assets.texture(path, { srgb: !!o.srgb, repeat: !!o.repeat, flipY: false });
  t.flipY = false; t.needsUpdate = true; return t;
}

// Per-frame placement of the fire flipbooks, ready for the particle batch.
// For each frame: [cx, cy, hw, hh] in element units, [su, sv, ou, ov] mapping element units to atlas uv,
// and the uv bounds [u0, v0, u1, v1].
export function fireFrames(fallback) {
  const F = FIRE_ATLAS.frames, n = F.length, rect = new Float32Array(n * 4), map = new Float32Array(n * 4), box = new Float32Array(n * 4), time = new Float32Array(n);
  for (const k in FIRE_ATLAS.seqs) {
    const S = FIRE_ATLAS.seqs[k], [W, H] = S.kind === 1 ? FIRE_ATLAS.size.fire : FIRE_ATLAS.size.flame;
    for (let i = S.f0; i < S.f0 + S.n; i++) {
      const [x, y, w, h, cx, cy, hw, hh, t] = F[i], o = i * 4, g = 4; // stay inside the empty gutter
      let u0 = x / W, v0 = y / H, u1 = (x + w) / W, v1 = (y + h) / H, gu = g / W, gv = g / H;
      if (fallback) { u0 = v0 = 0; u1 = v1 = 1; gu = gv = 0; }
      rect.set([cx, cy, hw, hh], o);
      const su = (u1 - u0) / (2 * hw), sv = -(v1 - v0) / (2 * hh);
      map.set([su, sv, u0 - (cx - hw) * su, v0 - (cy + hh) * sv], o);
      box.set([u0 - gu, v0 - gv, u1 + gu, v1 + gv], o);
      time[i] = t;
    }
  }
  const h1 = FIRE_ATLAS.size.fire[1], h2 = FIRE_ATLAS.size.flame[1];
  return { rect, map, box, time, flow: fallback ? [1, 0, 1, 0] : [h1 / (h1 + h2), 0, h2 / (h1 + h2), h1 / (h1 + h2)] };
}

// Fractional frame index within a sequence at normalized time t.
export function fireFrameAt(S, time, t) {
  const a = S.f0, n = S.n;
  if (t <= 0) return 0; if (t >= 1) return n - 1;
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (time[a + m] <= t) lo = m; else hi = m; }
  const t0 = time[a + lo], t1 = time[a + hi];
  return lo + (t1 > t0 ? (t - t0) / (t1 - t0) : 0);
}

function fallback() {
  const n = 64, mk = f => { const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = f((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1); for (let i = 0; i < 4; i++) d[(y * n + x) * 4 + i] = Math.max(0, Math.min(255, v[i] * 255)); } return d; };
  const r = makeRng(7), nz = new Uint8Array(n * n * 4).map(() => r() * 255);
  const blob = (x, y) => Math.max(0, 1 - Math.hypot(x, y)) ** 1.5;
  return {
    fallback: true,
    volA: dataTex(mk((x, y) => [0.5 + x * 0.4, 0.5 - y * 0.4, blob(x, y), 1]), n, n),
    volB: dataTex(mk((x, y) => [0.5 - x * 0.4, 0.5 + y * 0.4, 0.5, 1]), n, n),
    fire: dataTex(mk((x, y) => { const b = blob(x, y); return [b * 0.5, b * 0.6, b * 0.3, 1]; }), n, n),
    flame: dataTex(mk((x, y) => { const b = blob(x, y) * 0.6; return [b, b, b, 1]; }), n, n),
    fireFlow: dataTex(new Uint8Array([128, 128, 128, 255]), 1, 1, { mip: false }),
    sprites: dataTex(mk((x, y) => { const b = blob(x, y); return [b, b, b, 1]; }), n, n),
    decals: dataTex(mk((x, y) => [0.1, 0.1, 0.1, blob(x, y)]), n, n),
    decalsN: dataTex(mk(() => [0.5, 0.5, 0.8, 1]), n, n),
    noise: dataTex(nz, n, n, { repeat: true }),
    dust: dataTex(mk((x, y) => [blob(x, y), 0.5, 0.5, 1]), n, n),
  };
}

let glyphTex = null;
export function glyphs() {
  if (!glyphTex) { const g = rasterGlyphs(typeof document === 'undefined' ? 8 : 48); glyphTex = dataTex(g.data, g.size, g.size); glyphTex.anisotropy = 4; }
  return glyphTex;
}

export async function loadTextures(R, caps = gpuCaps(R)) {
  const assets = R.assets;
  let T;
  if (!assets || !R.renderer) T = fallback();
  else {
    try {
      const detail = R.q?.detail ?? 3, release = detail < 3 && !R.capture;
      const L = (n, o) => loadRaw(assets, `assets/fx/${n}.webp`, { max: caps.maxTex, release, ...o });
      const big = detail <= 1 ? 0.6 : detail === 2 ? 0.8 : 1;
      const [volA, volB, sprites, decals, decalsN, noise, fire, flame, fireFlow, dust] = await Promise.all([L('vol_a'), L('vol_b'), L('sprites'), L('decals', { srgb: true }), L('decals_n', { scale: detail <= 1 ? 0.5 : 1 }), L('noise', { repeat: true }),
        L('fire', { scale: big }), L('flame', { scale: detail <= 1 ? 0.75 : 1, red: true }), L('fire_flow', { mip: false }), L('dust', { scale: detail < 3 ? 0.5 : 1 })]);
      T = { fallback: false, volA, volB, sprites, decals, decalsN, noise, fire, flame, fireFlow, dust };
      if (release) R.renderer.domElement?.addEventListener?.('webglcontextrestored', () => { for (const k in T) if (T[k]?.image?.released) T[k].userData.reload().catch(() => {}); });
    } catch (e) { console.warn('fx: textures failed to load, using stand-ins', e); T = fallback(); }
  }
  T.glyphs = glyphs();
  T.volGrid = T.fallback ? [1, 1] : [VOL.cols, VOL.rows];
  T.fireFrames = fireFrames(T.fallback);
  T.sprGrid = T.fallback ? [1, 1] : SPR_GRID;
  T.decGrid = T.fallback ? [1, 1] : [4, 4];
  return T;
}
