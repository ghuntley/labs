// Procedural, tileable PBR textures. Everything is generated at load.
import * as THREE from 'three';
import { rng } from './tuning.js';

let SIZE = 512;
export function setTexSize(n) { SIZE = n; }
const cache = new Map();

// Tileable value noise on a lattice.
function lattice(n, seed) {
  const r = rng(seed), a = new Float32Array(n * n);
  for (let i = 0; i < a.length; i++) a[i] = r();
  return { n, a };
}
function vnoise(L, u, v) {
  const n = L.n, x = u * n, y = v * n;
  const xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const x0 = ((xi % n) + n) % n, y0 = ((yi % n) + n) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
  const a = L.a[y0 * n + x0], b = L.a[y0 * n + x1], c = L.a[y1 * n + x0], d = L.a[y1 * n + x1];
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}
export function fbmField(size, base, oct, seed, gain = 0.5) {
  const out = new Float32Array(size * size);
  const ls = [];
  for (let o = 0; o < oct; o++) ls.push(lattice(Math.min(size, base << o), seed + o * 101));
  let norm = 0, amp = 1;
  for (let o = 0; o < oct; o++) { norm += amp; amp *= gain; }
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let s = 0; amp = 1;
    for (let o = 0; o < oct; o++) { s += vnoise(ls[o], x / size, y / size) * amp; amp *= gain; }
    out[y * size + x] = s / norm;
  }
  return out;
}
// Tileable Worley: returns [f1, f2, id] per pixel.
function worley(size, n, seed, jitter = 0.9) {
  const r = rng(seed), pts = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([i + 0.5 + (r() - 0.5) * jitter, j + 0.5 + (r() - 0.5) * jitter, r()]);
  const f1 = new Float32Array(size * size), f2 = new Float32Array(size * size), id = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const u = (x / size) * n, v = (y / size) * n, ci = Math.floor(u), cj = Math.floor(v);
    let a = 9, b = 9, k = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const i = ci + di, j = cj + dj, p = pts[(((j % n) + n) % n) * n + (((i % n) + n) % n)];
      const dx = p[0] + (i - (((i % n) + n) % n)) - u, dy = p[1] + (j - (((j % n) + n) % n)) - v;
      const d = Math.sqrt(dx * dx + dy * dy);
      if (d < a) { b = a; a = d; k = p[2]; } else if (d < b) b = d;
    }
    const o = y * size + x; f1[o] = a; f2[o] = b; id[o] = k;
  }
  return { f1, f2, id };
}

const sstep = (a, b, v) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function dataTex(data, size, srgb) {
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 8;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true;
  return t;
}

// fn(i, u, v, out) fills out = [r,g,b (0..255 srgb), height 0..1, rough 0..1]
function build(size, fn, bump = 2) {
  const N = size * size, col = new Uint8Array(N * 4), orm = new Uint8Array(N * 4), nor = new Uint8Array(N * 4), h = new Float32Array(N);
  const o = [0, 0, 0, 0, 0.5, 0];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x; o[5] = 0;
    fn(i, x / size, y / size, o);
    col[i * 4] = o[0]; col[i * 4 + 1] = o[1]; col[i * 4 + 2] = o[2]; col[i * 4 + 3] = 255;
    h[i] = o[3];
    orm[i * 4] = 255 * (0.55 + 0.45 * Math.min(1, o[3] * 1.4)); orm[i * 4 + 1] = 255 * Math.min(1, Math.max(0.03, o[4])); orm[i * 4 + 2] = 255 * o[5]; orm[i * 4 + 3] = 255;
  }
  const k = bump * size / 256;
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x;
    const l = h[y * size + ((x - 1 + size) % size)], r = h[y * size + ((x + 1) % size)];
    const d = h[((y - 1 + size) % size) * size + x], u = h[((y + 1) % size) * size + x];
    let nx = (l - r) * k, ny = (d - u) * k, nz = 1; const m = 1 / Math.hypot(nx, ny, nz);
    nor[i * 4] = (nx * m * 0.5 + 0.5) * 255; nor[i * 4 + 1] = (ny * m * 0.5 + 0.5) * 255; nor[i * 4 + 2] = (nz * m * 0.5 + 0.5) * 255; nor[i * 4 + 3] = 255;
  }
  return { map: dataTex(col, size, true), normalMap: dataTex(nor, size), ormMap: dataTex(orm, size) };
}
const put = (o, c, s, h, r, m = 0) => { o[0] = Math.min(255, c[0] * s); o[1] = Math.min(255, c[1] * s); o[2] = Math.min(255, c[2] * s); o[3] = h; o[4] = r; o[5] = m; };
const mixc = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

const RECIPES = {
  cobble(S) {
    // Weathered setts in running bond.
    const n = fbmField(S, 6, 6, 3), f = fbmField(S, 64, 3, 4), m = fbmField(S, 3, 4, 9), w = worley(S, 40, 12), r = rng(17);
    const rows = 8, cols = 4, ids = Array.from({ length: rows * cols * 2 }, r);
    const offs = Array.from({ length: rows }, () => r());
    return build(S, (i, u, v, o) => {
      const wu = u + (n[i] - 0.5) * 0.03, wv = v + (f[i] - 0.5) * 0.008 + (n[i] - 0.5) * 0.03;
      const y = ((wv % 1) + 1) % 1 * rows, row = Math.floor(y) % rows;
      const x = (((wu + (row % 2) * 0.125 + offs[row] * 0.08) % 1) + 1) % 1 * cols, cx = Math.floor(x) % cols;
      const fx = x - Math.floor(x), fy = y - Math.floor(y), id = ids[row * cols + cx], id2 = ids[32 + row * cols + cx];
      const ex = Math.min(fx, 1 - fx) * 2, ey = Math.min(fy, 1 - fy);
      const R0 = 0.16 + id2 * 0.12, qx = Math.max(0, R0 - ex), qy = Math.max(0, R0 - ey);
      const e = R0 - Math.hypot(qx, qy) + (f[i] - 0.5) * 0.1 + (n[i] - 0.5) * 0.08 - id * 0.015;
      const stone = sstep(0.025, 0.06, e), dome = sstep(0.02, 0.16, e);
      const tint = mixc(mixc([132, 98, 80], [156, 128, 108], id), [112, 106, 100], id2 * id2);
      const pit = w.id[i] > 0.8 ? sstep(0.25, 0.05, w.f1[i]) : 0;
      const moss = sstep(0.5, 0.68, m[i] + (f[i] - 0.5) * 0.3) * (1 - dome * 0.95);
      let c = mixc([72, 62, 50], tint, stone);
      c = mixc(c, [78, 84, 48], moss * 0.75);
      put(o, c, (0.66 + n[i] * 0.55 + (f[i] - 0.5) * 0.5 - pit * 0.15) * (0.86 + id2 * 0.26), stone * (0.55 + dome * 0.2) + n[i] * 0.15 + f[i] * 0.14 - pit * 0.08, mix(0.95, 0.6 + f[i] * 0.35 - dome * 0.1, stone));
    }, 4);
  },
  soil(S) {
    const n = fbmField(S, 6, 6, 21), w = worley(S, 24, 5), f = fbmField(S, 96, 2, 8);
    return build(S, (i, u, v, o) => {
      const peb = w.id[i] > 0.8 ? sstep(0.35, 0.15, w.f1[i]) : 0;
      const c = mixc(mixc([62, 48, 36], [104, 84, 62], n[i]), [118, 108, 98], peb * 0.7);
      put(o, c, 0.7 + f[i] * 0.6, n[i] * 0.6 + f[i] * 0.25 + peb * 0.4, 0.92);
    }, 4);
  },
  brick(S) {
    const n = fbmField(S, 8, 5, 31), f = fbmField(S, 64, 3, 32), r = rng(7), ids = Array.from({ length: 64 }, r);
    return build(S, (i, u, v, o) => {
      const rows = 8, cols = 4, y = v * rows, row = Math.floor(y), x = u * cols + (row % 2) * 0.5, cx = Math.floor(x);
      const fx = x - cx, fy = y - row, id = ids[(row * 4 + (cx % 4)) % 64];
      const e = Math.min(Math.min(fx, 1 - fx) * 2.6, Math.min(fy, 1 - fy)) + (f[i] - 0.5) * 0.06;
      const b = sstep(0.05, 0.12, e);
      const c = mixc([150, 140, 126], mixc([128, 62, 46], [160, 92, 66], id), b);
      put(o, c, 0.7 + n[i] * 0.5 + (f[i] - 0.5) * 0.35, b * 0.7 + f[i] * 0.2 + n[i] * 0.1, 0.88);
    }, 4);
  },
  stone(S) {
    const n = fbmField(S, 4, 6, 41), f = fbmField(S, 48, 3, 42), w = worley(S, 5, 43);
    return build(S, (i, u, v, o) => {
      const crack = sstep(0.0, 0.03, w.f2[i] - w.f1[i] + (n[i] - 0.5) * 0.2);
      const strata = Math.sin((v + n[i] * 0.4) * 40) * 0.5 + 0.5;
      put(o, mixc([150, 140, 124], [196, 184, 160], n[i]), (0.75 + f[i] * 0.35 + strata * 0.06) * (0.7 + 0.3 * crack), n[i] * 0.7 + f[i] * 0.2 + crack * 0.15, 0.8 + f[i] * 0.15);
    }, 4);
  },
  rock(S) {
    const n = fbmField(S, 4, 6, 51), f = fbmField(S, 32, 3, 52), w = worley(S, 6, 53), p = worley(S, 20, 54);
    return build(S, (i, u, v, o) => {
      const ridge = 1 - Math.abs(n[i] * 2 - 1);
      const pit = sstep(0.35, 0.0, p.f1[i] + (f[i] - 0.5) * 0.4) * (p.id[i] > 0.75 ? 0.6 : 0);
      const cr = sstep(0, 0.1, w.f2[i] - w.f1[i] + (n[i] - 0.5) * 0.3 + 0.04);
      put(o, mixc([110, 104, 98], [170, 160, 148], ridge), 0.65 + f[i] * 0.5 - pit * 0.3, ridge * 0.6 + f[i] * 0.25 + cr * 0.2 - pit * 0.3, 0.85);
    }, 6);
  },
  bark(S) {
    const a = lattice(16, 61), b = lattice(48, 62), n = fbmField(S, 8, 4, 63);
    return build(S, (i, u, v, o) => {
      const s = vnoise(a, u, v), q = vnoise(b, u, v);
      const ridge = Math.abs(Math.sin((u * 14 + n[i] * 1.5 + s * 0.8) * Math.PI));
      const h = sstep(0.1, 0.8, ridge) * 0.7 + q * 0.3;
      put(o, mixc([52, 40, 32], [112, 94, 78], h), 0.7 + n[i] * 0.5, h, 0.95);
    }, 6);
  },
  wood(S) {
    const n = fbmField(S, 4, 5, 71), f = fbmField(S, 64, 2, 72);
    return build(S, (i, u, v, o) => {
      const plank = Math.floor(v * 4), pv = (v * 4) % 1;
      const grain = Math.sin((v * 60 + n[i] * 9 + plank * 3.1 + Math.sin(u * 6.283 + plank) * 0.8)) * 0.5 + 0.5;
      const gap = sstep(0, 0.04, Math.min(pv, 1 - pv));
      put(o, mixc([96, 70, 50], [140, 108, 78], grain * 0.6 + ((plank * 0.37) % 0.4)), (0.7 + n[i] * 0.45 + f[i] * 0.15) * (0.4 + 0.6 * gap), gap * 0.6 + grain * 0.15 + f[i] * 0.1, 0.75 + grain * 0.15);
    }, 3);
  },
  clay(S) {
    const n = fbmField(S, 6, 5, 81), f = fbmField(S, 80, 2, 82);
    return build(S, (i, u, v, o) => {
      const ring = Math.sin(v * 6.283 * 18 + n[i] * 3) * 0.5 + 0.5;
      const bloom = sstep(0.55, 0.75, n[i]);
      put(o, mixc([168, 88, 56], [196, 170, 150], bloom * 0.5), 0.8 + f[i] * 0.3, ring * 0.3 + f[i] * 0.3 + n[i] * 0.4, 0.85);
    }, 2);
  },
  asphalt(S) {
    const n = fbmField(S, 4, 5, 91), w = worley(S, 64, 92), f = fbmField(S, 128, 2, 93), c = worley(S, 4, 94);
    return build(S, (i, u, v, o) => {
      const agg = sstep(0.55, 0.1, w.f1[i]) * w.id[i];
      const crack = 1 - (1 - sstep(0.0, 0.01, Math.abs(c.f2[i] - c.f1[i]) + (f[i] - 0.5) * 0.02)) * sstep(0.52, 0.6, n[i]) * 0.7;
      const tar = sstep(0.56, 0.6, n[i]);
      put(o, [78, 77, 80], (0.8 + agg * 0.45 + (f[i] - 0.5) * 0.35 + (n[i] - 0.5) * 0.5) * (0.5 + 0.5 * crack), agg * 0.35 + f[i] * 0.3 + crack * 0.3, mix(0.85, 0.7, tar) - agg * 0.05);
    }, 1.6);
  },
  concrete(S) {
    const n = fbmField(S, 4, 6, 101), f = fbmField(S, 128, 2, 102), w = worley(S, 60, 103);
    return build(S, (i, u, v, o) => {
      const gx = (u * 2) % 1, gy = (v * 2) % 1, e = Math.min(gx, 1 - gx, gy, 1 - gy);
      const slab = sstep(0.004, 0.012, e), pore = w.id[i] > 0.95 ? sstep(0.2, 0.05, w.f1[i]) * 0.5 : 0;
      const id = (Math.floor(u * 2) * 2 + Math.floor(v * 2)) * 0.04;
      put(o, [150, 144, 136], (0.72 + n[i] * 0.4 + (f[i] - 0.5) * 0.25 + id - 0.06) * (0.5 + 0.5 * slab) - pore * 0.2, slab * 0.6 + f[i] * 0.12 + n[i] * 0.2 - pore * 0.2, 0.85);
    }, 2);
  },
  sand(S) {
    const n = fbmField(S, 4, 5, 111), f = fbmField(S, 128, 2, 112), w = worley(S, 40, 113);
    return build(S, (i, u, v, o) => {
      const rip = Math.sin((v * 10 + n[i] * 2.2 + Math.sin(u * 6.283 * 2) * 0.15) * 6.283) * 0.5 + 0.5;
      const shell = w.id[i] > 0.93 ? sstep(0.3, 0.1, w.f1[i]) : 0;
      put(o, mixc([196, 182, 150], [240, 230, 215], shell), 0.82 + rip * 0.12 + (f[i] - 0.5) * 0.25, rip * 0.6 + f[i] * 0.15 + n[i] * 0.2 + shell * 0.3, 0.9);
    }, 3);
  },
  coral(S) {
    const w = worley(S, 18, 121), n = fbmField(S, 6, 4, 122);
    return build(S, (i, u, v, o) => {
      const pore = sstep(0.1, 0.45, w.f1[i]);
      put(o, [235, 225, 215], 0.55 + pore * 0.45 + (n[i] - 0.5) * 0.3, pore * 0.8 + n[i] * 0.2, 0.7);
    }, 5);
  },
  brain(S) {
    const n = fbmField(S, 5, 3, 131);
    return build(S, (i, u, v, o) => {
      const m = Math.abs(((n[i] * 14) % 1) - 0.5) * 2, h = sstep(0.1, 0.7, m);
      put(o, [240, 230, 210], 0.45 + h * 0.55, h, 0.6);
    }, 5);
  },
  metal(S) {
    const a = lattice(128, 141), n = fbmField(S, 4, 4, 142);
    return build(S, (i, u, v, o) => {
      const br = vnoise(a, u * 0.03, v) * 0.6 + vnoise(a, (u * 0.05 + 0.5) % 1, (v * 2) % 1) * 0.4;
      put(o, [220, 220, 220], 0.85 + br * 0.15, br * 0.5 + n[i] * 0.5, 0.28 + br * 0.15 + n[i] * 0.15, 1);
    }, 0.6);
  },
  paint(S) {
    const n = fbmField(S, 6, 5, 151), f = fbmField(S, 64, 2, 152);
    return build(S, (i, u, v, o) => {
      const chip = sstep(0.66, 0.68, n[i] + (f[i] - 0.5) * 0.2);
      put(o, mixc([235, 235, 235], [90, 70, 60], chip), 0.85 + f[i] * 0.2, 1 - chip * 0.6 + f[i] * 0.1, mix(0.42, 0.8, chip));
    }, 1.5);
  },
  chitin(S) {
    const n = fbmField(S, 8, 4, 161), w = worley(S, 48, 162);
    return build(S, (i, u, v, o) => {
      const pit = sstep(0.25, 0.05, w.f1[i]);
      put(o, [255, 255, 255], 0.82 + n[i] * 0.25 - pit * 0.15, 0.6 + n[i] * 0.3 - pit * 0.4, 0.3 + n[i] * 0.2 + pit * 0.2);
    }, 1.2);
  },
  cardboard(S) {
    const n = fbmField(S, 6, 5, 171), f = fbmField(S, 100, 2, 172);
    return build(S, (i, u, v, o) => {
      const rib = Math.sin(u * 6.283 * 40) * 0.5 + 0.5;
      put(o, [168, 128, 86], 0.8 + n[i] * 0.3 + (f[i] - 0.5) * 0.2, rib * 0.3 + f[i] * 0.4, 0.9);
    }, 1.5);
  },
  skin(S) { // amphibian / organic bumps
    const w = worley(S, 16, 181), n = fbmField(S, 5, 4, 182), w2 = worley(S, 40, 183);
    return build(S, (i, u, v, o) => {
      const b = sstep(0.6, 0.0, w.f1[i]) * (w.id[i] > 0.4 ? 1 : 0.3), s = sstep(0.5, 0, w2.f1[i]);
      const spot = sstep(0.52, 0.6, n[i]);
      put(o, [255, 255, 255], (1 - spot * 0.45) * (0.85 + b * 0.2), b * 0.7 + s * 0.3, 0.45 - b * 0.15);
    }, 4);
  },
};

export function tex(name) {
  if (!cache.has(name)) {
    const small = ['chitin', 'metal', 'paint', 'cardboard', 'clay', 'skin', 'coral', 'brain'].includes(name);
    cache.set(name, RECIPES[name](small ? Math.min(256, SIZE) : SIZE));
  }
  return cache.get(name);
}

// Standard material from a recipe. `rep` repeats are usually baked into UVs instead.
export function pbr(name, o = {}) {
  const t = tex(name);
  const { rough = 1, ns = 1, ...rest } = o;
  const m = new THREE.MeshStandardMaterial({ map: t.map, normalMap: t.normalMap, roughnessMap: t.ormMap, aoMap: t.ormMap, roughness: rough, ...rest });
  m.normalScale.set(ns, ns);
  if (name === 'metal') { m.metalnessMap = t.ormMap; m.metalness = rest.metalness ?? 1; }
  return m;
}

// ------------------------------------------------------------ canvas helpers
export function canvas(w, h = w) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  return [c, c.getContext('2d')];
}
export function ctex(c, srgb = true, repeat = false) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return t;
}
export function once(key, fn) { if (!cache.has(key)) cache.set(key, fn()); return cache.get(key); }

export const noiseTex = () => once('noiseTex', () => {
  const S = 256, a = fbmField(S, 4, 6, 7), b = fbmField(S, 8, 5, 8), c = fbmField(S, 16, 3, 9), w = worley(S, 8, 10);
  const d = new Uint8Array(S * S * 4);
  for (let i = 0; i < S * S; i++) { d[i * 4] = a[i] * 255; d[i * 4 + 1] = b[i] * 255; d[i * 4 + 2] = c[i] * 255; d[i * 4 + 3] = Math.min(255, (w.f2[i] - w.f1[i]) * 400); }
  return dataTex(d, S, false);
});

export const waterNormal = () => once('waterN', () => {
  const S = 256, n = fbmField(S, 6, 4, 77), m = fbmField(S, 12, 3, 78);
  return build(S, (i, u, v, o) => put(o, [0, 0, 0], 1, n[i] * 0.7 + m[i] * 0.3, 0.1), 6).normalMap;
});

export const softDot = () => once('dot', () => {
  const [c, g] = canvas(64);
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  return ctex(c, false);
});
