// Baked textures (tests/dark-city/fx/bake.py and art/) and cheap stand-ins for the lowest tier.
import * as THREE from '../vendor/three.js';
import * as coreAssets from '../core/assets.js';
import { makeRng } from './util.js';

function data(n, fn, repeat = true) {
  const d = new Uint8Array(n * n * 4), o = [0, 0, 0];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    fn((x + 0.5) / n, (y + 0.5) / n, o);
    const i = (y * n + x) * 4;
    d[i] = o[0] * 255; d[i + 1] = o[1] * 255; d[i + 2] = o[2] * 255; d[i + 3] = 255;
  }
  const t = new THREE.DataTexture(d, n, n, THREE.RGBAFormat);
  t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}

function valueNoise(seed) {
  const r = makeRng(seed), g = Float32Array.from({ length: 256 }, r);
  const at = (x, y, p) => g[(((x % p) + p) % p + (((y % p) + p) % p) * 7 + p * 3) & 255];
  const one = (u, v, p) => {
    const x = u * p, y = v * p, i = Math.floor(x), j = Math.floor(y); let fx = x - i, fy = y - j;
    fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
    return (at(i, j, p) * (1 - fx) + at(i + 1, j, p) * fx) * (1 - fy) + (at(i, j + 1, p) * (1 - fx) + at(i + 1, j + 1, p) * fx) * fy;
  };
  return (u, v) => Math.min(1, Math.max(0, (one(u, v, 4) * 0.55 + one(u, v, 8) * 0.3 + one(u, v, 16) * 0.15 - 0.5) * 1.8 + 0.5));
}

const FALLBACK = {
  noise() { const a = valueNoise(1), b = valueNoise(2), c = valueNoise(3); return data(64, (u, v, o) => { o[0] = a(u, v); o[1] = b(u, v); o[2] = c(u, v); }); },
  smoke() {
    return data(128, (u, v, o) => {
      const x = ((u * 8) % 1) * 2 - 1, y = ((v * 16) % 1) * 2 - 1, r = Math.hypot(x, y), a = Math.max(0, 1 - r) ** 1.2;
      if (v > 0.5) { o[0] = 0.6 + x * 0.4; o[1] = 0.6 + y * 0.4; o[2] = 0.7; } else { o[0] = 0.6 - x * 0.4; o[1] = 0.6 - y * 0.4; o[2] = Math.min(1, a * 1.6); }
    }, false);
  },
  fire() {
    return data(128, (u, v, o) => {
      const x = ((u * 8) % 1) * 2 - 1, y = (v * 4) % 1, w = 0.8 * (1 - y) + 0.01;
      const h = Math.max(0, 1 - Math.abs(x) / w) * Math.min(1, y * 8) * (1 - y * 0.6);
      o[0] = h; o[1] = Math.min(1, h * 3); o[2] = h;
    }, false);
  },
  water() {
    return data(64, (u, v, o) => {
      const T = 6.2832, a = (u * 3 + v * 2) * T, b = (u * -2 + v * 5) * T, c = (u * 7 - v * 4) * T;
      o[0] = 0.5 + 0.18 * Math.cos(a) - 0.1 * Math.cos(b) + 0.1 * Math.cos(c);
      o[1] = 0.5 + 0.12 * Math.cos(a) + 0.18 * Math.cos(b) - 0.06 * Math.cos(c);
      o[2] = 0.5 + 0.2 * Math.sin(a) + 0.2 * Math.sin(b);
    });
  },
  detail() {
    const a = valueNoise(5), b = valueNoise(6);
    return data(64, (u, v, o) => { const n = a(u, v); o[0] = Math.max(0, 1 - Math.abs(n - 0.5) * 8) * 0.8; o[1] = b(u, v); o[2] = Math.max(0, a(v, u) - 0.4); });
  },
  flow() {
    const a = valueNoise(7), T = 6.2832;
    return data(64, (u, v, o) => {
      const p = (u * 5 + v * 3) * T, q = (u * -3 + v * 6) * T, r = (u * 8 - v * 5) * T;
      o[0] = 0.5 + 0.2 * Math.cos(p) - 0.12 * Math.cos(q) + 0.1 * Math.cos(r); o[1] = 0.5 + 0.12 * Math.cos(p) + 0.2 * Math.cos(q) - 0.08 * Math.cos(r); o[2] = a(u, v);
    });
  },
  force() {
    const a = valueNoise(8), b = valueNoise(9);
    return data(64, (u, v, o) => { const n = a(u, v), m = b(u, v); o[0] = Math.max(0, 1 - Math.abs(n - 0.5) * 7) * 0.7; o[1] = Math.max(0, 1 - Math.abs(m - 0.5) * 4) * 0.8; o[2] = a(v, u); });
  },
  crack() {
    return data(128, (u, v, o) => {
      const x = ((u * 2) % 1) * 2 - 1, y = ((v * 2) % 1) * 2 - 1, r = Math.hypot(x, y), an = Math.atan2(y, x) + 0.15 * Math.sin(r * 14);
      const k = Math.abs(Math.sin(an * 3.5)) * r;
      o[0] = r < 0.9 ? Math.max(0, 1 - k / (0.06 * (1 - r) + 0.005)) : 0; o[1] = Math.min(0.97, r * 0.85); o[2] = Math.max(0, 0.5 - r * 0.5);
    }, false);
  },
};
// atlases keep more texels than single pictures
const ATLAS = { smoke: [0, 1024, 1536, 4096, 4096] };
const REPEAT = { noise: true, smoke: false, fire: false, water: true, detail: true, flow: true, force: true, crack: false };

export async function loadTextures(R) {
  const level = R.q?.level ?? 2, A = R.assets || coreAssets, out = { own: [] };
  await Promise.all(Object.keys(FALLBACK).map(async k => {
    let t = null;
    if (level > 0) {
      try { t = await A.tex(`fx/${k}.webp`, { srgb: false, repeat: REPEAT[k], max: ATLAS[k] ? ATLAS[k][level] : level === 1 ? 512 : 0 }); } catch (e) { console.warn('fx: texture', k, e.message); }
    }
    if (!t) { t = FALLBACK[k](); out.own.push(t); }
    out[k] = t;
  }));
  out.dispose = () => { for (const t of out.own) t.dispose(); A.drop?.('t:fx/'); };
  return out;
}
