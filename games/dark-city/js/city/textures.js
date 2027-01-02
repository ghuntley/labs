// Shared textures of the city, loaded once per renderer and counted so the last user frees them.
import * as THREE from '../vendor/three.js';
import * as assets from '../core/assets.js';
import { SHEET, SURF } from './surfdata.js';

// Surface ids. The first SURF.length are scanned layers; the rest reuse a layer with other finish.
export const S = {};
export const SURFACES = SURF.map(([name, tile, rough, depth, metal, mean], i) => { S[name] = i; return { name, layer: i, tile, rough, depth, metal, bump: 1, mean, detail: 1 }; });
function virt(name, base, o) {
  const b = SURFACES[S[base]];
  S[name] = SURFACES.length;
  SURFACES.push({ ...b, name, ...o });
}
virt('paint', 'plaster', { rough: 0.5, depth: 0, bump: 0.35, detail: 0.35, tile: 2 });
virt('iron', 'metal', { rough: 0.55, metal: 0.7, depth: 0, bump: 0.5, detail: 0.6, tile: 1.5 });
virt('brass', 'metal', { rough: 0.32, metal: 1, depth: 0, bump: 0.2, detail: 0.3 });
virt('copper', 'metal', { rough: 0.6, metal: 0.3, depth: 0, bump: 0.6, detail: 0.9, tile: 3 });
virt('trim', 'concrete', { rough: 0.75, depth: 0, bump: 0.5, detail: 0.6, tile: 2.5 });
virt('cloth', 'plaster', { rough: 0.95, depth: 0, bump: 0.4, detail: 0.5, tile: 1 });
virt('tar', 'roof', { rough: 0.7, depth: 0.01, bump: 0.8, detail: 0.8 });
virt('steel', 'metal', { rough: 0.38, metal: 0.9, depth: 0, bump: 0.3, detail: 0.4 });
virt('enamel', 'plaster', { rough: 0.25, depth: 0, bump: 0.1, detail: 0.15 });
virt('terracotta', 'concrete', { rough: 0.45, depth: 0, bump: 0.4, detail: 0.5, tile: 2 });
virt('stucco', 'concrete', { rough: 0.9, depth: 0.008, bump: 1, detail: 0.9 });
virt('soot', 'brickDark', { rough: 0.9 });

export const MAXSURF = 32;

function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; }

async function pixels(path, w, h) {
  const t = await assets.texture(path, { srgb: false, flip: false, mips: false, max: 1e5 });
  const img = t.image, c = canvas(w || img.width, h || img.height), x = c.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0, c.width, c.height);
  assets.release(t);
  return x.getImageData(0, 0, c.width, c.height).data;
}

function toArray(px, size, n, srgb, aniso) {
  const cols = SHEET.cols, sw = cols * size, out = new Uint8Array(size * size * 4 * n);
  for (let i = 0; i < n; i++) {
    const ox = (i % cols) * size, oy = Math.floor(i / cols) * size;
    for (let y = 0; y < size; y++) {
      const s = ((oy + (size - 1 - y)) * sw + ox) * 4; // flip so that v runs up
      out.set(px.subarray(s, s + size * 4), (i * size + y) * size * 4);
    }
  }
  const t = new THREE.DataArrayTexture(out, size, size, n);
  t.format = THREE.RGBAFormat; t.type = THREE.UnsignedByteType;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

function flat(r, g, b, a = 255) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1); t.needsUpdate = true; return t;
}
function flatArray(r, g, b) {
  const t = new THREE.DataArrayTexture(new Uint8Array([r, g, b, 255]), 1, 1, 1); t.needsUpdate = true; return t;
}

const stores = new WeakMap();

async function load(R) {
  const lvl = R.q?.level ?? 2;
  const surfU = [], surfM = [];
  for (let i = 0; i < MAXSURF; i++) {
    const s = SURFACES[i] || SURFACES[0];
    surfU.push(new THREE.Vector4(1 / s.tile, s.rough, s.depth, s.metal));
    surfM.push(new THREE.Vector4(s.layer, s.bump, s.detail, 0));
  }
  const T = { uniforms: { uSurf: { value: surfU }, uSurfM: { value: surfM } }, list: [], textured: lvl > 0 };
  const add = (k, t) => { T[k] = t; T.list.push(t); return t; };
  if (lvl > 0) {
    const size = lvl >= 3 ? 512 : lvl === 2 ? 512 : 256, nsize = lvl >= 3 ? 512 : 256;
    const rows = Math.ceil(SURF.length / SHEET.cols), aniso = Math.min(lvl >= 3 ? 8 : 2, R.renderer?.capabilities?.getMaxAnisotropy?.() || 1);
    const max = lvl >= 3 ? 2048 : lvl === 2 ? 1024 : 512;
    try {
      const [a, n, noise, rooms, front, glyphs] = await Promise.all([
        pixels('city/surf_a.webp', size * SHEET.cols, size * rows),
        pixels('city/surf_n.webp', nsize * SHEET.cols, nsize * rows),
        assets.texture('city/noise.webp', { srgb: false, repeat: true }),
        assets.texture('city/rooms.webp', { max: Math.max(512, max) }),
        assets.texture('city/front.webp', { max: 512 }),
        assets.bytes('city/glyphs.bin').then(assets.unpack),
      ]);
      add('albedo', toArray(a, size, SURF.length, true, aniso));
      add('normal', toArray(n, nsize, SURF.length, false, aniso));
      add('noise', noise); add('rooms', rooms); add('front', front);
      T.glyphs = glyphs;
    } catch (e) { console.warn('city: textures unavailable', e); T.textured = false; }
  }
  if (!T.textured) {
    add('albedo', flatArray(137, 137, 137)); add('normal', flatArray(128, 128, 128));
    add('noise', flat(128, 128, 128)); add('rooms', flat(150, 120, 90)); add('front', flat(0, 0, 0));
    T.glyphs = null;
  }
  Object.assign(T.uniforms, { tAlb: { value: T.albedo }, tNor: { value: T.normal }, tNoise: { value: T.noise }, tRooms: { value: T.rooms }, tFront: { value: T.front } });
  return T;
}

// Returns the shared texture set; call releaseTextures when done with it.
export async function useTextures(R) {
  let s = stores.get(R);
  if (!s) { s = { n: 0, p: load(R) }; stores.set(R, s); }
  s.n++;
  return s.p;
}
export function releaseTextures(R) {
  const s = stores.get(R); if (!s) return;
  if (--s.n > 0) return;
  stores.delete(R);
  s.p.then(T => { for (const t of T.list) assets.release(t); T.onRelease?.forEach(f => f()); });
}
