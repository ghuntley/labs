// Backend-neutral side of the cloth and hair families: palette filling, shared textures, state.
import * as THREE from '../three.js';
import { FABRICS, WEAVES, WEAVE_IDS, CLASSES } from './fabrics.js';
import { colorOf, hexToLinear, fabricOf } from './recipe.js';

export const PAL_W = 10;

// Prints drawn by the shader, with the default size of one repeat in metres.
export const PATTERNS = { stripes: 0.03, hoops: 0.04, pinstripe: 0.012, gingham: 0.02, plaid: 0.09, check: 0.03, dots: 0.025, floral: 0.06,
  paisley: 0.08, bandanna: 0.07, camo: 0.3, chevron: 0.04, argyle: 0.08, houndstooth: 0.03 };
const PATTERN_IDS = ['none', ...Object.keys(PATTERNS)];
const PATTERN_ALIAS = { breton: 'hoops', tartan: 'plaid', flannel: 'plaid', checker: 'check', polka: 'dots', bandana: 'bandanna', camouflage: 'camo', stripe: 'stripes', flowers: 'floral' };
export const patternId = p => { const id = typeof p === 'string' ? p : p?.id || p?.type; return PATTERN_ALIAS[id] || id; };

function printOf(p, c) {
  const id = patternId(p), i = PATTERN_IDS.indexOf(id);
  if (i <= 0) return [0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  if (typeof p === 'string') p = {};
  const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
  // defaults stay in the family of the ground colour, as dyed yarn does
  const cream = [0.62, 0.57, 0.47], toward = (t, k) => c.map((v, i) => v + (t[i] - v) * k);
  const woven = ['plaid', 'check', 'houndstooth', 'argyle', 'camo'].includes(id);
  const a = colorOf(p.color ?? p.hex ?? p.colors?.[0]) || (id === 'camo' ? c.map(v => v * 0.45) : woven || l > 0.25 ? (l > 0.03 ? toward([0.02, 0.02, 0.025], 0.75) : toward(cream, 0.3)) : toward(cream, 0.7));
  const b = colorOf(p.color2 ?? p.hex2 ?? p.colors?.[1]) || (id === 'floral' ? [0.06, 0.12, 0.04] : id === 'camo' ? c.map((v, k) => v * [0.8, 0.6, 0.4][k] + 0.05) : woven ? toward(cream, 0.45) : c.map((v, i) => (v + a[i]) * 0.4));
  return [i, 1 / (PATTERNS[id] * (p.scale || 1)), (p.angle || 0) * Math.PI / 180, p.strength ?? 1, a[0], a[1], a[2], 0, b[0], b[1], b[2], 0];
}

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
    f.relief || 0, e.tone ?? f.tone ?? 1, e.spec ?? f.spec ?? 0, e.slub ?? f.slub ?? 0,
    ...printOf(e.pattern, c)], o);
  return c;
}

export function makePalette(entries) {
  const n = Math.max(1, entries.length), t = new THREE.DataTexture(new Float32Array(PAL_W * 4 * n), PAL_W, n, THREE.RGBAFormat, THREE.FloatType);
  entries.forEach((e, i) => writeSlot(t.image.data, i, e));
  t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  return t;
}

/** Splits the weave sheet (or gathers single tiles, when `path` is a function of the id) into a texture array. */
export async function weaveArray(engine, path, ids, size, order = WEAVE_IDS) {
  const tiles = typeof path === 'function' ? await Promise.all(ids.map(id => engine.assets.image(path(id), size))) : null;
  const img = tiles ? tiles[0] : await engine.assets.image(path, 8192);
  const cols = 6, cell = tiles ? img.width : img.width / cols, n = Math.min(size, cell);
  const cv = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(n, n) : Object.assign(document.createElement('canvas'), { width: n, height: n });
  const cx = cv.getContext('2d', { willReadFrequently: true });
  const data = new Uint8Array(n * n * 4 * ids.length), index = {};
  ids.forEach((id, k) => {
    const i = Math.max(0, order.indexOf(id)); index[id] = k;
    if (tiles) { cx.drawImage(tiles[k], 0, 0, n, n); tiles[k].close?.(); } else cx.drawImage(img, (i % cols) * cell, Math.floor(i / cols) * cell, cell, cell, 0, 0, n, n);
    data.set(cx.getImageData(0, 0, n, n).data, k * n * n * 4);
  });
  if (!tiles) img.close?.();
  const t = new THREE.DataArrayTexture(data, n, n, ids.length);
  t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = engine.q.aniso; t.needsUpdate = true;
  return { texture: t, index, bytes: n * n * 4 * ids.length * 1.33 };
}
export { FABRICS };
