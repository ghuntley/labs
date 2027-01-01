// What lies beyond the arena: the cliff it stands on, mesas and the canyon floor. Colours in the corners.
import * as K from './kit.mjs';
const { Model, ease, clamp, mix, blend, hex, scale, noise, billows, dice, tau, fract, add, sub } = K;
const { abs, sin, cos, max, min, floor, PI } = Math;
const save = (m, o = {}) => m.save(process.cwd(), { far: 2, dark: 0.4, ...o });
const C1 = hex(0xa8683e), C2 = hex(0x7a4630), C3 = hex(0xc89468), C4 = hex(0x5e3a2c);
const strata = (x, y, z, s = 0) => {
  const w = billows(x * 0.05 + s, y * 0.05, z * 0.05, 3), b = noise(s, y * 0.35 + w * 3, 1), b2 = noise(s + 5, y * 1.3 + w * 4, 2);
  return scale(blend(blend(C1, C2, ease(0.35, 0.65, b)), b2 > 0.6 ? C3 : C4, abs(b2 - 0.5) * 0.9), 0.8 + 0.4 * w);
};
const ridge = (x, y, z) => 1 - abs(noise(x, y, z) * 2 - 1);

// the rock beneath the platform
{
  const m = new Model('models/cliff'), s = m.stuff('cliff_stone', { rough: 0.95 });
  const f = (u, v) => {
    const a = u * tau, y = mix(-0.55, -60, v ** 1.5), ca = cos(a), sa = sin(a);
    const n = billows(ca * 3 + 5, y * 0.08, sa * 3, 4), ledge = (fract(y / 7 + n * 2) ) * 0.8;
    const r = 15.6 + ease(0, 0.08, v) * (n - 0.4) * 5 + ledge * ease(0, 0.05, v) + v * v * 30 + ease(0.0, 0.02, v) * 0.3;
    return [ca * r, y, sa * r];
  };
  s.sheet(f, 96, 28, (p) => strata(p[0] * 2, p[1], p[2] * 2), (v) => [0, mix(-0.55, -60, v ** 1.5), 0]);
  // underside lip
  s.sheet((u, v) => { const a = u * tau, r = mix(14.4, 15.75, v); return [cos(a) * r, -0.03 - v * 0.05, sin(a) * r]; }, 64, 1, () => hex(0x6a4c38), [0, -5, 0]);
  save(m, { dark: 0.3 });
}
// Buttes and mesas built of angular, flat-faced blocks of rock on a shared talus slope.
const { unit, cross, dot, mul } = K;
function face(s, a, b, c, col, inside, cb = col, cc = col) {
  let n = unit(cross(sub(b, a), sub(c, a)));
  if (dot(n, sub(a, inside)) < 0) { [b, c] = [c, b]; [cb, cc] = [cc, cb]; n = mul(n, -1); }
  s.tri(a, b, c, col, cb, cc, n);
}
const BANDS = [0x9c5c3a, 0x8a4e34, 0xa86a44, 0x7c4630, 0xb47a50, 0x94563a].map(hex);
function block(s, r, { x, z, R, H, y0 = 0, sides = 7, sx = 1, lean = 0.08, seed = 0 }) {
  const a0 = r() * tau, rad = Array.from({ length: sides }, () => R * r.of(0.75, 1.2));
  const top = Array.from({ length: sides }, () => H * r.of(0.97, 1.0));
  // rings: [t, scale]
  const step = r.of(0.45, 0.75);
  const rings = [[0, 1.08], [0.25, 1.0], [step, 1 - lean * 0.6], [step + 0.03, 1 - lean * 0.6 - 0.1], [0.93, 1 - lean - 0.12], [1, 1 - lean - 0.2]];
  const P = (i, j) => { const k = i % sides, a = a0 + k / sides * tau, [t, sc] = rings[j]; const rr = rad[k] * sc * (1 + 0.04 * Math.sin(k * 7 + j * 3 + seed)); return [x + cos(a) * rr * sx, y0 + t * top[k], z + sin(a) * rr]; };
  for (let j = 0; j < rings.length - 1; j++) {
    const inside = [x, y0 + (rings[j][0] + rings[j + 1][0]) / 2 * H, z];
    for (let i = 0; i < sides; i++) {
      const base = BANDS[(j + (seed | 0)) % BANDS.length];
      const tone = r.of(0.86, 1.1);
      const lo = scale(base, tone * (0.7 + 0.3 * rings[j][0])), hi = scale(base, tone * (0.75 + 0.3 * rings[j + 1][0]));
      const A = P(i, j), B = P(i + 1, j), C = P(i + 1, j + 1), D = P(i, j + 1);
      face(s, A, B, C, lo, inside, lo, hi); face(s, A, C, D, lo, inside, hi, hi);
    }
  }
  const c = [x, y0 + H * 1.005, z], cap = hex(0xb88a60);
  for (let i = 0; i < sides; i++) face(s, P(i, 5), P(i + 1, 5), c, cap, [x, y0, z]);
}
function talus(s, { R, H, sx = 1, seed }) {
  const f = (u, v) => { const a = u * tau, ca = cos(a), sa = sin(a); const o = 0.85 + 0.3 * billows(ca * 1.5 + seed, seed, sa * 1.5, 3) + (noise(ca * 6 + seed, v * 2, sa * 6) - 0.5) * 0.12; const r = R * o * mix(1.9, 0.7, v); return [ca * r * sx, H * v ** 1.7 - 2, sa * r]; };
  s.sheet(f, 40, 8, (p, u, v) => scale(blend(hex(0x8a5a40), hex(0xa8704a), noise(p[0] * 0.1, p[1] * 0.2, p[2] * 0.1)), 0.8 + 0.25 * v), (v) => [0, H * v ** 1.7 - 20, 0]);
}
function formation(name, seed, { R, H, sx, n, spread }) {
  const m = new Model('models/' + name), s = m.stuff('mesa_far', { rough: 1 }), r = dice(seed);
  talus(s, { R: R * 1.1, H: H * 0.42, sx, seed });
  block(s, r, { x: 0, z: 0, R: R * 0.8, H, sx, sides: 9, seed });
  for (let i = 0; i < n; i++) {
    const a = i / n * tau + r.of(-0.3, 0.3), d = R * r.of(0.55, 0.95) * spread;
    block(s, r, { x: cos(a) * d * sx, z: sin(a) * d, R: R * r.of(0.25, 0.5), H: H * r.of(0.45, 0.95), sides: 6, seed: seed + i, lean: r.of(0.05, 0.2) });
  }
  save(m, { far: 10, dark: 0.55 });
}
formation('mesa1', 3, { R: 30, H: 52, sx: 1.6, n: 9, spread: 1 });
formation('mesa2', 8, { R: 12, H: 62, sx: 1, n: 5, spread: 1.1 });
formation('mesa3', 13, { R: 40, H: 40, sx: 1.9, n: 12, spread: 1 });

// canyon floor, rising to a far rim
{
  const m = new Model('models/canyon'), s = m.stuff('canyon_far', { rough: 1 });
  const hgt = (x, z) => {
    const r = Math.hypot(x, z);
    const dunes = (billows(x * 0.012, 3, z * 0.012, 4) - 0.5) * 22;
    const rimN = billows(x * 0.006, 9, z * 0.006, 3);
    const rim = ease(360, 470, r) * (10 + 55 * rimN * rimN * 2);
    return -52 + dunes + rim;
  };
  const g = (u, v) => { const a = u * tau, r = 20 + 560 * v ** 1.5, x = cos(a) * r, z = sin(a) * r; return [x, hgt(x, z), z]; };
  s.sheet(g, 128, 32, (p, u, v, n) => blend(blend(hex(0xa87650), hex(0x7a5238), billows(p[0] * 0.03, 1, p[2] * 0.03, 3)), C2, ease(0.8, 0.5, n[1])), (v, u) => { const p = g(u, v); return [p[0], -500, p[2]]; });
  save(m, { dark: 0 });
}
