// Bakes tileable eroded landforms for js/gfx/exteriors_land.js.
//   node tests/three-body-problem/art/exteriors_land.mjs
// Each field is fractal relief worn down by simulated rain. Stored per field: 16-bit height and 8-bit water flow.
import { deflateSync } from 'node:zlib';
import { writeFileSync, mkdirSync } from 'node:fs';
import { rng } from '../../../games/three-body-problem/js/util.js';

const N = 512, M = N - 1;

// Tileable gradient noise.
function perlin(seed) {
  const R = rng(seed), P = 256, G = new Float32Array(P * 2);
  for (let i = 0; i < P; i++) { const a = R() * 6.2832; G[i * 2] = Math.cos(a); G[i * 2 + 1] = Math.sin(a); }
  const T = Uint8Array.from({ length: 512 }, () => R() * 256);
  return (x, y, per) => {
    const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
    const g = (a, b, dx, dy) => { const h = T[(T[((a % per) + per) % per & 255] + (((b % per) + per) % per)) & 511] * 2; return G[h] * dx + G[h + 1] * dy; };
    const fu = u * u * u * (u * (u * 6 - 15) + 10), fv = v * v * v * (v * (v * 6 - 15) + 10);
    const a = g(i, j, u, v), b = g(i + 1, j, u - 1, v), c = g(i, j + 1, u, v - 1), d = g(i + 1, j + 1, u - 1, v - 1);
    return (a + (b - a) * fu) * (1 - fv) + (c + (d - c) * fu) * fv;
  };
}
const fbm = (n, x, y, per, oct, gain = 0.5) => { let s = 0, a = 1; for (let o = 0; o < oct; o++) { s += a * n(x * per, y * per, per); a *= gain; per *= 2; } return s; };
const ridged = (n, x, y, per, oct, gain = 0.5) => { let s = 0, a = 1, w = 1; for (let o = 0; o < oct; o++) { let r = 1 - Math.min(1, Math.abs(n(x * per + o * 0.37, y * per, per)) * 1.8); r *= r; s += r * a * w; w = Math.min(1, r * 1.6); a *= gain; per *= 2; } return s; };
const norm = h => { let lo = Infinity, hi = -Infinity; for (const v of h) { if (v < lo) lo = v; if (v > hi) hi = v; } for (let i = 0; i < h.length; i++) h[i] = (h[i] - lo) / (hi - lo); return h; };
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

function field(f) { const h = new Float32Array(N * N); for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) h[j * N + i] = f(i / N, j / N); return norm(h); }
function blur(h, r = 1) {
  const o = new Float32Array(h.length), t = new Float32Array(h.length);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let k = -r; k <= r; k++) s += h[j * N + ((i + k) & M)]; t[j * N + i] = s / (2 * r + 1); }
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { let s = 0; for (let k = -r; k <= r; k++) s += t[((j + k) & M) * N + i]; o[j * N + i] = s / (2 * r + 1); }
  return o;
}

// Droplet erosion. Heights are scaled to `relief` cells.
function erode(h, { drops = 300000, relief = 120, inertia = 0.08, cap = 6, erode = 0.35, deposit = 0.3, evap = 0.02, life = 48, radius = 3, seed = 1, minSlope = 0.01 }) {
  for (let i = 0; i < h.length; i++) h[i] *= relief;
  const R = rng(seed), flow = new Float32Array(N * N), B = [];
  let tw = 0; for (let y = -radius; y <= radius; y++) for (let x = -radius; x <= radius; x++) { const d = Math.hypot(x, y); if (d <= radius) { B.push([x, y, 1 - d / (radius + 0.5)]); tw += 1 - d / (radius + 0.5); } }
  for (const b of B) b[2] /= tw;
  const at = (i, j) => (j & M) * N + (i & M);
  for (let n = 0; n < drops; n++) {
    let x = R() * N, y = R() * N, dx = 0, dy = 0, sp = 1, w = 1, sed = 0;
    for (let s = 0; s < life; s++) {
      const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j;
      const a = at(i, j), b = at(i + 1, j), c = at(i, j + 1), d = at(i + 1, j + 1);
      const gx = (h[b] - h[a]) * (1 - v) + (h[d] - h[c]) * v, gy = (h[c] - h[a]) * (1 - u) + (h[d] - h[b]) * u;
      const h0 = h[a] * (1 - u) * (1 - v) + h[b] * u * (1 - v) + h[c] * (1 - u) * v + h[d] * u * v;
      dx = dx * inertia - gx * (1 - inertia); dy = dy * inertia - gy * (1 - inertia);
      const l = Math.hypot(dx, dy); if (l < 1e-6) break; dx /= l; dy /= l;
      x = (x + dx + N) % N; y = (y + dy + N) % N;
      const i2 = Math.floor(x), j2 = Math.floor(y), u2 = x - i2, v2 = y - j2;
      const h1 = h[at(i2, j2)] * (1 - u2) * (1 - v2) + h[at(i2 + 1, j2)] * u2 * (1 - v2) + h[at(i2, j2 + 1)] * (1 - u2) * v2 + h[at(i2 + 1, j2 + 1)] * u2 * v2;
      const dh = h1 - h0, C = Math.max(-dh, minSlope) * sp * w * cap;
      flow[a] += w;
      if (sed > C || dh > 0) {
        const q = dh > 0 ? Math.min(dh, sed) : (sed - C) * deposit; sed -= q;
        h[a] += q * (1 - u) * (1 - v); h[b] += q * u * (1 - v); h[c] += q * (1 - u) * v; h[d] += q * u * v;
      } else {
        const q = Math.min((C - sed) * erode, -dh);
        for (const [bx, by, bw] of B) { h[at(i + bx, j + by)] -= q * bw; }
        sed += q;
      }
      sp = Math.sqrt(Math.max(0, sp * sp - dh * 4)); w *= 1 - evap;
    }
  }
  const f = blur(flow, 1); for (let i = 0; i < f.length; i++) f[i] = Math.log1p(f[i]);
  return { h: norm(h), f: norm(f) };
}

const out = {};
{
  // folded ranges: sharp crests and branching valleys
  const n = perlin(11), w = perlin(12);
  const h = field((x, y) => { const wx = x + fbm(w, x, y, 3, 3) * 0.06, wy = y + fbm(w, x + 0.5, y, 3, 3) * 0.06; return ridged(n, wx, wy, 3, 6, 0.45) * (0.7 + fbm(w, x, y, 2, 2) * 0.6) + fbm(n, wx + 0.4, wy, 3, 4) * 0.6; });
  out.range = erode(h, { drops: 160000, relief: 130, erode: 0.2, cap: 4, deposit: 0.25, seed: 3 });
}
{
  // loess: a soft tableland cut into rounded spurs by dense gullies
  const n = perlin(21), w = perlin(22);
  const h = field((x, y) => { const wx = x + fbm(w, x, y, 4, 3) * 0.05, wy = y + fbm(w, x + 0.3, y + 0.7, 4, 3) * 0.05; const b = fbm(n, wx, wy, 4, 5, 0.45); return sm(-0.45, 0.25, b) * 0.8 + b * 0.3 + ridged(w, wx, wy, 8, 4) * 0.12; });
  out.loess = erode(h, { drops: 600000, relief: 110, erode: 0.5, cap: 8, radius: 2, deposit: 0.2, life: 60, seed: 5 });
}
{
  // old worn hills
  const n = perlin(31), w = perlin(32);
  const h = field((x, y) => fbm(n, x + fbm(w, x, y, 2, 2) * 0.08, y, 3, 6, 0.45) + ridged(w, x, y, 4, 4) * 0.25);
  const e = erode(h, { drops: 150000, relief: 80, erode: 0.2, cap: 4, radius: 3, seed: 7 });
  out.hills = { h: norm(blur(e.h, 1)), f: e.f };
}

// pack
const meta = { n: N, f: {} }, blobs = []; let off = 0;
const add = a => { const b = Buffer.from(a.buffer, a.byteOffset, a.byteLength), r = [off, a.length], pad = (4 - b.length % 4) % 4; blobs.push(b, Buffer.alloc(pad)); off += b.length + pad; return r; };
for (const [k, { h, f }] of Object.entries(out)) {
  const q = new Uint16Array(N * N); let prev = 0;
  for (let i = 0; i < q.length; i++) { const v = Math.round(h[i] * 2047); q[i] = (v - prev) & 0xffff; prev = v; }
  meta.f[k] = { h: add(q), f: add(Uint8Array.from(f, v => Math.round(v * 31) * 8)) };
  if (process.env.PREVIEW) {
    const img = Buffer.alloc(N * N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) { const gx = (h[j * N + ((i + 1) & M)] - h[j * N + ((i - 1) & M)]) * 60, gy = (h[((j + 1) & M) * N + i] - h[((j - 1) & M) * N + i]) * 60; const l = Math.hypot(gx, gy, 1); img[j * N + i] = Math.max(0, Math.min(255, ((gx * 0.6 + gy * 0.5 + 0.6) / l) * 255)); }
    writeFileSync(`/tmp/${k}.pgm`, Buffer.concat([Buffer.from(`P5 ${N} ${N} 255\n`), img]));
  }
}
let js = JSON.stringify(meta); js += ' '.repeat((4 - js.length % 4) % 4);
const head = Buffer.alloc(8); head.write('SNC1'); head.writeUInt32LE(js.length, 4);
const dir = new URL('../../../games/three-body-problem/assets/ext/', import.meta.url); mkdirSync(dir, { recursive: true });
const z = deflateSync(Buffer.concat([head, Buffer.from(js), ...blobs]), { level: 9 });
writeFileSync(new URL('land.bin', dir), z); console.log('land.bin', z.length >> 10, 'KB');
