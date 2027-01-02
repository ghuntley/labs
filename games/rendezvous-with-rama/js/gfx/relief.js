// Relief maps and silhouette parallax occlusion mapping.
import * as THREE from './three.js';
import { pixels, anisotropy } from './assets.js';

// Layers of assets/relief.webp, in the order tests/rendezvous-with-rama/art/relief.py writes them.
export const LAYER = { hull: 0, panel: 1, quilt: 2, cloth: 3, chitin: 4, alloy: 5, deck: 6, wood: 7, brushed: 8, foil: 9, stone: 10, fur: 11, leather: 12, marble: 13, tread: 14, works: 15 };

function setup(t, lean) {
  if (lean) t.onUpdate = () => { t.onUpdate = null; t.image.data = null; }; // keep only the copy on the GPU
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = anisotropy(); t.needsUpdate = true;
  return t;
}

// Cut a 4 x 4 sheet into the layers of an array texture, turning each upright.
export function slice(d, w, n = 4) {
  const s = w / n, out = new Uint8Array(w * w * 4);
  for (let l = 0; l < n * n; l++) {
    const ox = (l % n) * s, oy = Math.floor(l / n) * s;
    for (let y = 0; y < s; y++) {
      const src = ((oy + s - 1 - y) * w + ox) * 4;
      out.set(d.subarray(src, src + s * 4), (l * s + y) * s * 4);
    }
  }
  return out;
}
export async function loadLayers(size, lean = false) {
  const [a, b] = await Promise.all([pixels('relief.webp', size * 4), pixels('reliefm.webp', size * 4)]);
  return [a, b].map(({ d, w }) => setup(new THREE.DataArrayTexture(slice(d, w), size, size, 16), lean));
}

// From (height, roughness, mask) build (normal x, normal y, height, roughness), bottom row first.
// `depth` is the height range as a share of the tile width.
export function bakeNormals(d, n, depth) {
  const out = new Uint8Array(n * n * 4), k = depth * n / 255 / 2, m = n - 1;
  const H = (x, y) => d[((y & m) * n + (x & m)) * 4];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    // Sobel, which rides over the steps of eight-bit heights
    const a = H(x - 1, y - 1), b = H(x, y - 1), c = H(x + 1, y - 1), e = H(x - 1, y), f = H(x + 1, y), g = H(x - 1, y + 1), h = H(x, y + 1), i = H(x + 1, y + 1);
    const gx = (c + 2 * f + i - a - 2 * e - g) * 0.25 * k, gy = (g + 2 * h + i - a - 2 * b - c) * 0.25 * k;
    const l = 1 / Math.sqrt(gx * gx + gy * gy + 1), s = (y * n + x) * 4, o = ((m - y) * n + x) * 4;
    out[o] = 127.5 - gx * l * 127.5; out[o + 1] = 127.5 + gy * l * 127.5; out[o + 2] = d[s]; out[o + 3] = d[s + 1];
  }
  return out;
}
export async function loadGround(name, depth, scale = 1, lean = false) {
  let { d, w } = await pixels(name + '_h.webp');
  if (lean && w > 512) scale = Math.min(scale, 0.5);
  if (scale < 1) {
    const n = Math.max(128, Math.round(w * scale)), f = w / n, o = new Uint8ClampedArray(n * n * 4);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) for (let c = 0; c < 3; c++) {
      let s = 0; for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) s += d[((y * f + j) * w + x * f + i) * 4 + c];
      o[(y * n + x) * 4 + c] = s / (f * f);
    }
    d = o; w = n;
  }
  const t = setup(new THREE.DataTexture(bakeNormals(d, w, depth), w, w, THREE.RGBAFormat), lean);
  t.userData.size = w;
  return t;
}

// The marcher. `H(uv)` must give the height in 0..1 at a texture coordinate.
// Depths run from 0 at the top of the relief to 1 at its floor.
export const pom = (H, steps, shadow, name = '') => /* glsl */`
// Follow a ray down through the relief. dir: travel in uv over the full depth.
// bend: how far the surface curves away beneath the ray over that travel, in depths.
// Returns the depth reached, or -1 when the ray leaves through the top again.
float pomTrace${name}(vec2 uv, vec2 dir, float n, float bend, float jit){
  float dt = 1. / n, t = 0., prev = 0., gap = 1. - ${H}(uv);
  if (gap <= .002) return 0.;
  float pg = gap;
  for (int i = 0; i < ${steps}; i++){
    if (float(i) >= n) break;
    prev = t; t = float(i) + 1. >= n ? 1. : (float(i) + .6 + jit * .4) * dt;
    float z = t - bend * t * t;
    if (z < 0.) return -1.;
    gap = (1. - ${H}(uv + dir * t)) - z;
    if (gap <= 0.){
      // close in on the crossing
      float a = prev, b = t, ga = pg, gb = gap;
      for (int j = 0; j < ${steps > 12 ? 4 : 2}; j++){
        float c = (a + b) * .5, g = (1. - ${H}(uv + dir * c)) - (c - bend * c * c);
        if (g > 0.){ a = c; ga = g; } else { b = c; gb = g; }
      }
      return mix(a, b, sat(ga / max(ga - gb, 1e-5)));
    }
    pg = gap;
  }
  return bend > .25 ? -1. : 1.;
}
// Soft shadow cast by the relief itself. l: travel in uv per unit of depth climbed.
float pomShade${name}(vec2 uv, float t, vec2 l){
  ${shadow ? `float s = 0.;
  for (int i = 1; i <= ${shadow}; i++){
    float k = float(i) / ${shadow}.; k = k * k * .9 + .04;
    float up = t * k, z = t - up;
    float over = z - (1. - ${H}(uv + l * up));
    s = max(s, over * (1. - k * .6) * 9.);
  }
  return 1. - sat(s);` : 'return 1.;'}
}
`;
