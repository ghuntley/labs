import * as THREE from '../../skyspine/vendor/three.module.min.js';
import { rng } from './motion.js';

export function canvas(w, h, draw, { srgb = true, repeat = null, aniso = 4 } = {}) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d'); draw(g, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat[0], repeat[1]); }
  t.anisotropy = aniso;
  return t;
}

// tileable value noise
function noiseField(seed, period) {
  const r = rng(seed), N = 256, v = new Float32Array(N * N);
  for (let i = 0; i < v.length; i++) v[i] = r();
  return (x, y, px = period, py = period) => {
    const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
    const x0 = ((xi % px) + px) % px, y0 = ((yi % py) + py) % py, x1 = (x0 + 1) % px, y1 = (y0 + 1) % py;
    const a = v[(y0 & 255) * N + (x0 & 255)], b = v[(y0 & 255) * N + (x1 & 255)], c = v[(y1 & 255) * N + (x0 & 255)], d = v[(y1 & 255) * N + (x1 & 255)];
    const u = fx * fx * (3 - 2 * fx), w = fy * fy * (3 - 2 * fy);
    return a + (b - a) * u + (c - a) * w + (a - b - c + d) * u * w;
  };
}
export function fbm(seed) {
  const n = noiseField(seed, 8);
  return (x, y, px, py = px, oct = 4) => {
    let s = 0, a = 0.5, t = 0;
    for (let i = 0; i < oct; i++) { s += a * n(x * px + i * 7.1, y * py + i * 3.3, px, py); t += a; a *= 0.5; px *= 2; py *= 2; }
    return s / t;
  };
}

/** Fill a canvas per pixel. fn(u,v,out[4]) with out in 0..255. */
export function pixels(w, h, fn, opts) {
  return canvas(w, h, g => {
    const img = g.createImageData(w, h), d = img.data, o = [0, 0, 0, 255];
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i += 4) {
      o[3] = 255; fn(x / w, y / h, o); d[i] = o[0]; d[i + 1] = o[1]; d[i + 2] = o[2]; d[i + 3] = o[3];
    }
    g.putImageData(img, 0, 0);
  }, opts);
}

/** Normal map from a height function. */
export function normalFrom(w, h, hfn, strength = 2, opts = {}) {
  const H = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) H[y * w + x] = hfn(x / w, y / h);
  return pixels(w, h, (u, v, o) => {
    const x = Math.round(u * w), y = Math.round(v * h);
    const dx = H[y * w + ((x + 1) % w)] - H[y * w + ((x + w - 1) % w)], dy = H[((y + 1) % h) * w + x] - H[((y + h - 1) % h) * w + x];
    let nx = -dx * strength, ny = dy * strength, nz = 1; const l = Math.hypot(nx, ny, nz);
    o[0] = (nx / l * 0.5 + 0.5) * 255; o[1] = (ny / l * 0.5 + 0.5) * 255; o[2] = (nz / l * 0.5 + 0.5) * 255;
  }, { srgb: false, ...opts });
}

const cache = {};
const once = (k, f) => (cache[k] ??= f());
const files = {};
/** Preload the baked procedural textures. */
export async function preload(base) {
  const L = new THREE.TextureLoader();
  const list = { walnut: 1, walnut_n: 0, walnut_r: 0, floor: 1, floor_n: 0, oak: 1, plaster: 1, plaster_n: 0 };
  await Promise.all(Object.entries(list).map(async ([k, srgb]) => {
    const t = await L.loadAsync(`${base}${k}.jpg`);
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; files[k] = t;
  }));
}
export function tiled(k, rx = 1, ry = rx, rot = 0) {
  const t = files[k].clone(); t.repeat.set(rx, ry); t.rotation = rot; t.needsUpdate = true; return t;
}
export function wood(kind = 'walnut') {
  const k = kind === 'dark' ? 'walnut' : kind;
  return { map: files[k], rough: files[k + '_r'] || null, normal: files[k + '_n'] || null };
}

export function fabric() {
  return once('fabric', () => {
    const f = fbm(11);
    const h = (u, v) => { const n = 48; const a = Math.sin(u * n * Math.PI * 2), b = Math.sin(v * n * Math.PI * 2); return (a * b) * 0.5 + f(u, v, 16, 16, 2) * 0.8; };
    return {
      normal: normalFrom(256, 256, h, 1.5, { repeat: [4, 4] }),
      map: pixels(256, 256, (u, v, o) => { const k = 200 + h(u, v) * 30 + (f(u, v, 8, 8, 3) - 0.5) * 50; o[0] = o[1] = o[2] = k; }, { repeat: [4, 4] }),
    };
  });
}
export function knit() {
  return once('knit', () => {
    const f = fbm(3);
    // ribbed knit: columns of interlocking V stitches
    const h = (u, v) => {
      const cols = 16, rows = 20, cu = (u * cols) % 1, x = Math.abs(cu - 0.5) * 2;
      const rv = (v * rows + x * 0.9) % 1;
      const loop = Math.sin(rv * Math.PI) * Math.sin(Math.min(1, x * 1.1) * Math.PI);
      return loop * 0.8 + (Math.floor(u * cols) % 2) * 0.15 + f(u, v, 64, 64, 1) * 0.3;
    };
    return {
      normal: normalFrom(256, 256, h, 3, { repeat: [3, 3] }),
      map: pixels(256, 256, (u, v, o) => { o[0] = o[1] = o[2] = 185 + h(u, v) * 55; }, { repeat: [3, 3] }),
    };
  });
}
export function felt() {
  return once('felt', () => {
    const f = fbm(8);
    return pixels(256, 256, (u, v, o) => { o[0] = o[1] = o[2] = 190 + (f(u, v, 64, 64, 2) - 0.5) * 90 + (f(u, v, 4, 4, 2) - 0.5) * 30; }, { repeat: [3, 3] });
  });
}
export function speckle() {
  return once('speckle', () => canvas(512, 256, (g, w, h) => {
    g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
    const r = rng(4);
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(70,50,40,${0.15 + r() * 0.4})`; g.beginPath(); g.arc(r() * w, r() * h, 0.5 + r() * 1.3, 0, 7); g.fill(); }
  }));
}
export function glowDot() {
  return once('glow', () => canvas(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.25, 'rgba(255,255,255,.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }));
}
export function blob() {
  return once('blob', () => canvas(64, 64, (g) => {
    const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    r.addColorStop(0, 'rgba(0,0,0,.75)'); r.addColorStop(0.5, 'rgba(0,0,0,.4)'); r.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  }));
}
export function smoke() {
  return once('smoke', () => {
    const f = fbm(77);
    return pixels(128, 128, (u, v, o) => {
      const d = Math.hypot(u - 0.5, v - 0.5) * 2, a = Math.max(0, 1 - d) * (0.3 + f(u, v, 4, 4, 4));
      o[0] = o[1] = o[2] = 255; o[3] = Math.min(255, a * a * 400);
    });
  });
}
