// Texture set. Baked atlases load through app/assets.js; procedural stand-ins cover node and load failures.
import * as THREE from '../vendor/three.module.min.js';
import { rasterGlyphs } from './glyphs.js';
import { makeRng } from './util.js';
import { decodeImage, webpSize, gpuCaps } from './compat.js';

// Volume atlas layout (see tests/the-matrix/fx/art/pack_vol.py).
export const VOL = { cols: 8, rows: 16, smoke: [0, 32], wisp: [32, 16], blast: [48, 32], roll: [80, 24], flame: [104, 24] };
// Fire atlas layout (see tests/the-matrix/fx/art/pack_fire.py). Nested lists are interchangeable takes.
export const FIRE = { cols: 12, rows: 12, flow: 0.08, blast: [[0, 32], [32, 32]], blast1: [0, 32], blast2: [32, 32], roll: [[64, 24], [88, 24]], roll1: [64, 24], roll2: [88, 24], flame: [112, 32] };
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

// Decode without premultiplying. `o.scale` and `o.max` bound the decoded size.
async function loadRaw(assets, path, o = {}) {
  if (assets.buffer && (typeof createImageBitmap === 'function' || typeof Image !== 'undefined')) {
    const buf = await assets.buffer(path), dim = webpSize(buf); let size = null;
    if (dim) { const k = Math.min(o.scale || 1, (o.max || 8192) / Math.max(dim[0], dim[1])); if (k < 0.99) size = [Math.max(1, Math.round(dim[0] * k)), Math.max(1, Math.round(dim[1] * k))]; }
    const bmp = await decodeImage(buf, 'image/webp', size);
    const t = new THREE.Texture(bmp); t.flipY = false; t.premultiplyAlpha = false;
    if (o.release && assets.release) {
      // Once on the GPU the decoded copy is dead weight on phones. It is decoded again if the context is lost.
      t.onUpdate = () => {
        const im = t.image; if (!im || im.released) return;
        t.image = { width: im.width, height: im.height, released: true }; im.close?.(); if (im.getContext) im.width = im.height = 1;
        t.onUpdate = null;
      };
      t.userData.reload = async () => { t.image = await decodeImage(await assets.buffer(path), 'image/webp', size); t.needsUpdate = true; };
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

function fallback() {
  const n = 64, mk = f => { const d = new Uint8Array(n * n * 4); for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const v = f((x + 0.5) / n * 2 - 1, (y + 0.5) / n * 2 - 1); for (let i = 0; i < 4; i++) d[(y * n + x) * 4 + i] = Math.max(0, Math.min(255, v[i] * 255)); } return d; };
  const r = makeRng(7), nz = new Uint8Array(n * n * 4).map(() => r() * 255);
  const blob = (x, y) => Math.max(0, 1 - Math.hypot(x, y)) ** 1.5;
  return {
    fallback: true,
    volA: dataTex(mk((x, y) => [0.5 + x * 0.4, 0.5 - y * 0.4, 0.7, blob(x, y)]), n, n),
    volB: dataTex(mk((x, y) => [0.5 - x * 0.4, 0.5 + y * 0.4, 0.5, blob(x, y)]), n, n),
    fire: dataTex(mk((x, y) => { const b = blob(x, y); return [b * 0.5, b, b * 0.3, 1]; }), n, n),
    fireFlow: dataTex(new Uint8Array([128, 128, 128, 255]), 1, 1, { mip: false }),
    sprites: dataTex(mk((x, y) => { const b = blob(x, y); return [b, b, b, 1]; }), n, n),
    decals: dataTex(mk((x, y) => [0.1, 0.1, 0.1, blob(x, y)]), n, n),
    decalsN: dataTex(mk(() => [0.5, 0.5, 0.8, 1]), n, n),
    noise: dataTex(nz, n, n, { repeat: true }),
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
      const big = detail <= 1 ? 0.5 : detail === 2 ? 0.75 : 1;
      const [volA, volB, sprites, decals, decalsN, noise, fire, fireFlow] = await Promise.all([L('vol_a'), L('vol_b'), L('sprites'), L('decals', { srgb: true }), L('decals_n', { scale: detail <= 1 ? 0.5 : 1 }), L('noise', { repeat: true }),
        L('fire', { scale: big }), L('fire_flow', { mip: false })]);
      T = { fallback: false, volA, volB, sprites, decals, decalsN, noise, fire, fireFlow };
      if (release) R.renderer.domElement?.addEventListener?.('webglcontextrestored', () => { for (const k in T) if (T[k]?.image?.released) T[k].userData.reload().catch(() => {}); });
    } catch (e) { console.warn('fx: textures failed to load, using stand-ins', e); T = fallback(); }
  }
  T.glyphs = glyphs();
  T.volGrid = T.fallback ? [1, 1] : [VOL.cols, VOL.rows];
  T.fireGrid = T.fallback ? [1, 1] : [FIRE.cols, FIRE.rows];
  T.sprGrid = T.fallback ? [1, 1] : SPR_GRID;
  T.decGrid = T.fallback ? [1, 1] : [4, 4];
  return T;
}
