// Backend-neutral side of the cloth and hair families: palette filling, shared textures, state.
import * as THREE from '../three.js';
import { FABRICS, WEAVES, WEAVE_IDS, CLASSES } from './fabrics.js';
import { colorOf, hexToLinear, fabricOf } from './recipe.js';

export const PAL_W = 8;

function fadeOf(f, c) {
  if (f.fade) return hexToLinear(f.fade);
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  if (f.cls === 'paint') return [0.42, 0.42, 0.43];
  if (f.cls === 'leather') return c.map(v => Math.min(1, v * 1.9 + 0.03));
  return c.map(v => Math.min(0.9, (v * 0.6 + l * 0.4) * 1.45 + 0.025));
}

/** Writes one palette entry. e: { fabric, color, color2, rough, wear, dirt, damage, fray, scale, detail, glow, locked } */
export function writeSlot(data, i, e) {
  const f = fabricOf(e.fabric), c = colorOf(e.color ?? e.hex ?? f.hex);
  const c2 = colorOf(e.color2) || (f.cls === 'metal' || f.cls === 'paint' ? c.map(v => v * 0.5) : c.map(v => Math.min(1, v * 1.25 + 0.01)));
  const fade = colorOf(e.fade) || fadeOf(f, c);
  const layer = e.layer ?? Math.max(0, WEAVE_IDS.indexOf(f.weave));
  const size = (WEAVES[f.weave] || 0.1) * (f.scale || 1) * (e.scale || 1);
  const o = i * PAL_W * 4;
  data.set([c[0], c[1], c[2], e.rough ?? f.rough,
    c2[0], c2[1], c2[2], e.metal ?? f.metal,
    e.sheen ?? f.sheen, f.sheenRough, Math.max(0, CLASSES.indexOf(f.cls)), f.aniso,
    layer, 1 / size, (e.detail ?? 1) * f.detail, e.wear ?? f.wear,
    fade[0], fade[1], fade[2], e.dirt ?? 0,
    e.damage ?? 0, e.fray ?? 0, e.glow ?? f.glow ?? 0, e.locked ? 1 : 0,
    f.relief || 0, e.tone ?? f.tone ?? 1, 0, 0,
    0, 0, 0, 0], o);
  return c;
}

export function makePalette(entries) {
  const n = Math.max(1, entries.length), t = new THREE.DataTexture(new Float32Array(PAL_W * 4 * n), PAL_W, n, THREE.RGBAFormat, THREE.FloatType);
  entries.forEach((e, i) => writeSlot(t.image.data, i, e));
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

/** Splits the weave sheet into a texture array holding only the layers asked for. */
export async function weaveArray(engine, path, ids, size) {
  const img = await engine.assets.image(path, 8192);
  const cols = 6, cell = img.width / cols, n = Math.min(size, cell);
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(n * n * 4 * ids.length), index = {};
  ids.forEach((id, k) => {
    const i = Math.max(0, WEAVE_IDS.indexOf(id)); index[id] = k;
    cx.drawImage(img, (i % cols) * cell, Math.floor(i / cols) * cell, cell, cell, 0, 0, n, n);
    data.set(cx.getImageData(0, 0, n, n).data, k * n * n * 4);
  });
  img.close?.();
  const t = new THREE.DataArrayTexture(data, n, n, ids.length);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = engine.q.aniso; t.needsUpdate = true;
  return { texture: t, index, bytes: n * n * 4 * ids.length * 1.33 };
}
export { FABRICS };
