// Seeded noise shared by terrain generation and scenery.
export function rng(seed = 1) {
  let s = (seed * 2654435761) >>> 0 || 1;
  const f = () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  for (let i = 0; i < 4; i++) f();
  f.range = (a, b) => a + (b - a) * f();
  f.pick = a => a[Math.floor(f() * a.length)];
  return f;
}
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const damp = (k, dt) => 1 - Math.exp(-k * dt);

export function makeNoise(seed = 1) {
  const r = rng(seed), p = new Uint8Array(512), g = new Float32Array(512);
  const perm = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  for (let i = 0; i < 256; i++) { const a = r() * Math.PI * 2; g[i * 2] = Math.cos(a); g[i * 2 + 1] = Math.sin(a); }
  const n2 = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, X = xi & 255, Y = yi & 255;
    const u = xf * xf * xf * (xf * (xf * 6 - 15) + 10), v = yf * yf * yf * (yf * (yf * 6 - 15) + 10);
    const d = (h, dx, dy) => g[h * 2] * dx + g[h * 2 + 1] * dy;
    const a = d(p[p[X] + Y], xf, yf), b = d(p[p[X + 1] + Y], xf - 1, yf), c = d(p[p[X] + Y + 1], xf, yf - 1), e = d(p[p[X + 1] + Y + 1], xf - 1, yf - 1);
    return (a + (b - a) * u + (c - a + (a - b - c + e) * u) * v) * 1.4;
  };
  n2.fbm = (x, y, o = 5) => { let s = 0, a = 0.5, f = 1; for (let i = 0; i < o; i++) { s += a * n2(x * f + i * 17.3, y * f - i * 9.1); f *= 2.03; a *= 0.5; } return s; };
  n2.ridge = (x, y, o = 5) => {
    let s = 0, a = 0.5, f = 1, w = 1;
    for (let i = 0; i < o; i++) { let n = 1 - Math.abs(n2(x * f + i * 31.7, y * f + i * 11.3)); n *= n; n *= w; w = clamp(n * 1.8, 0, 1); s += n * a; f *= 2.07; a *= 0.5; }
    return s;
  };
  // Eroded fbm: each octave is damped where earlier octaves are steep, which carves gullies.
  n2.erode = (x, y, o = 6) => {
    let s = 0, a = 1, f = 1, dx = 0, dy = 0, tot = 0; const e = 0.05;
    for (let i = 0; i < o; i++) {
      const px = x * f + i * 13.1, py = y * f - i * 7.7, v = n2(px, py);
      dx += (n2(px + e, py) - v) / e * 0.5; dy += (n2(px, py + e) - v) / e * 0.5;
      s += a * v / (1 + (dx * dx + dy * dy) * 0.6); tot += a;
      a *= 0.5; const nx = x * 1.6 - y * 1.2, ny = x * 1.2 + y * 1.6; x = nx; y = ny;
    }
    return s / tot * 2;
  };
  return n2;
}
