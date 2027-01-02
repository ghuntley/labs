// Layers of surface detail for props without UVs: wood, metal, stone, cloth, leather, paint, rust, concrete.
// RGB holds normal X/Y and roughness variation, A holds albedo variation. Layers 8 to 15 hold height.
import * as THREE from './three.js';
import { loadBitmap, texOpts } from './assets.js';

const LAYERS = 8;
function array(data, n, depth) {
  const t = new THREE.DataArrayTexture(data, n, n, depth);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = Math.min(4, texOpts.aniso); t.needsUpdate = true; return t;
}
export const tDetail = { value: array(new Uint8Array([128, 128, 128, 128]), 1, 1) };

function pixels(img, w, h) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, w, h);
  return x.getImageData?.(0, 0, w, h)?.data;
}
export async function loadDetail() {
  const [n, a] = await Promise.all([loadBitmap('mat/detail_n.webp', 8192), loadBitmap('mat/detail_a.webp', 8192)]);
  const S = texOpts.detail ? n.width : n.width / 2, d = pixels(n, S, S * LAYERS), e = pixels(a, S, S * LAYERS);
  n.close?.(); a.close?.();
  if (!d || !e) return;
  const deep = texOpts.detail ? 2 : 1, out = new Uint8Array(d.length * deep); out.set(d);
  for (let i = 0; i < d.length; i += 4) { out[i + 3] = e[i]; if (deep > 1) { out[d.length + i] = e[i + 1]; out[d.length + i + 3] = 255; } }
  tDetail.value = array(out, S, LAYERS * deep); tDetail.deep = deep > 1;
}
