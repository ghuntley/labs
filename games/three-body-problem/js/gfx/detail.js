// Layers of surface detail for props without UVs: wood, metal, stone, cloth, leather, paint, rust, concrete,
// then timber, bark, straw, cast metal, creases, brocade, hull plating, sheet panels, wicker and end grain.
// RGB holds normal X/Y and roughness variation, A holds albedo variation. The second half of the layers holds height.
import * as THREE from './three.js';
import { loadBitmap, bitmapTexture, texOpts } from './assets.js';

export const LAYERS = 18;
function array(data, n, depth) {
  const t = new THREE.DataArrayTexture(data, n, n, depth);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min(8, texOpts.aniso); t.needsUpdate = true; return t;
}
export const tDetail = { value: array(new Uint8Array([128, 128, 128, 128]), 1, 1) };
// Painted tiles for props that carry UVs (tests/three-body-problem/art/atlas.py).
const flat = (r, g, b) => { const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1); t.needsUpdate = true; return t; };
export const tAtlas = { value: flat(128, 128, 128) }, tAtlasN = { value: flat(128, 128, 150) };

function pixels(img, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  return x.getImageData?.(0, 0, w, h)?.data;
}
async function loadAtlas() {
  const max = texOpts.detail ? 3072 : texOpts.max > 256 ? 1536 : 768;
  const [c, n] = await Promise.all([loadBitmap('props/atlas.webp', max), loadBitmap('props/atlas_n.webp', max > 768 ? max / 2 * (texOpts.aniso >= 8 ? 2 : 1) : 384)]);
  tAtlas.value = bitmapTexture(c, { repeat: false }); tAtlasN.value = bitmapTexture(n, { srgb: false, repeat: false });
}
export async function loadDetail() {
  const [n, a, n2, a2] = await Promise.all([loadBitmap('mat/detail_n.webp', 8192), loadBitmap('mat/detail_a.webp', 8192), loadBitmap('props/grain_n.webp', 8192), loadBitmap('props/grain_a.webp', 8192), loadAtlas()]);
  const S = texOpts.detail ? n.width : n.width / 2;
  const d = pixels(n, S, S * 8), e = pixels(a, S, S * 8), d2 = pixels(n2, S, S * (LAYERS - 8)), e2 = pixels(a2, S, S * (LAYERS - 8));
  for (const i of [n, a, n2, a2]) i.close?.();
  if (!d || !e || !d2 || !e2) return;
  const len = d.length + d2.length, deep = texOpts.detail ? 2 : 1, out = new Uint8Array(len * deep);
  for (const [D, E, o] of [[d, e, 0], [d2, e2, d.length]]) {
    out.set(D, o);
    for (let i = 0; i < D.length; i += 4) { out[o + i + 3] = E[i]; if (deep > 1) { out[len + o + i] = E[i + 1]; out[len + o + i + 3] = 255; } }
  }
  tDetail.value = array(out, S, LAYERS * deep); tDetail.deep = deep > 1;
}
