// Deterministic hashing and gradient noise. Shared by workers and tests.

export function hash3(x, y, z) {
  let h = Math.imul(x | 0, 0x8da6b343) ^ Math.imul(y | 0, 0xd8163841) ^ Math.imul(z | 0, 0xcb1ab31f);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return (h ^ (h >>> 15)) >>> 0;
}
export const rand3 = (x, y, z) => hash3(x, y, z) / 4294967296;

export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 3D simplex noise, output roughly in [-1, 1].
const perm = new Uint8Array(512);
const permMod = new Uint8Array(512);
{
  const r = rng(20270101);
  const p = Array.from({ length: 256 }, (_, i) => i);
  for (let i = 255; i > 0; i--) {
    const j = Math.floor(r() * (i + 1));
    [p[i], p[j]] = [p[j], p[i]];
  }
  for (let i = 0; i < 512; i++) {
    perm[i] = p[i & 255];
    permMod[i] = perm[i] % 12;
  }
}
const G = new Float32Array([1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1, 0, 1, 0, 1, -1, 0, 1, 1, 0, -1, -1, 0, -1, 0, 1, 1, 0, -1, 1, 0, 1, -1, 0, -1, -1]);
const F3 = 1 / 3, G3 = 1 / 6;

export function simplex(x, y, z) {
  const s = (x + y + z) * F3;
  const i = Math.floor(x + s), j = Math.floor(y + s), k = Math.floor(z + s);
  const t = (i + j + k) * G3;
  const x0 = x - i + t, y0 = y - j + t, z0 = z - k + t;
  let i1, j1, k1, i2, j2, k2;
  if (x0 >= y0) {
    if (y0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
    else if (x0 >= z0) { i1 = 1; j1 = 0; k1 = 0; i2 = 1; j2 = 0; k2 = 1; }
    else { i1 = 0; j1 = 0; k1 = 1; i2 = 1; j2 = 0; k2 = 1; }
  } else if (y0 < z0) { i1 = 0; j1 = 0; k1 = 1; i2 = 0; j2 = 1; k2 = 1; }
  else if (x0 < z0) { i1 = 0; j1 = 1; k1 = 0; i2 = 0; j2 = 1; k2 = 1; }
  else { i1 = 0; j1 = 1; k1 = 0; i2 = 1; j2 = 1; k2 = 0; }
  const x1 = x0 - i1 + G3, y1 = y0 - j1 + G3, z1 = z0 - k1 + G3;
  const x2 = x0 - i2 + 2 * G3, y2 = y0 - j2 + 2 * G3, z2 = z0 - k2 + 2 * G3;
  const x3 = x0 - 0.5, y3 = y0 - 0.5, z3 = z0 - 0.5;
  const ii = i & 255, jj = j & 255, kk = k & 255;
  let n = 0, a, g;
  a = 0.6 - x0 * x0 - y0 * y0 - z0 * z0;
  if (a > 0) { g = permMod[ii + perm[jj + perm[kk]]] * 3; a *= a; n += a * a * (G[g] * x0 + G[g + 1] * y0 + G[g + 2] * z0); }
  a = 0.6 - x1 * x1 - y1 * y1 - z1 * z1;
  if (a > 0) { g = permMod[ii + i1 + perm[jj + j1 + perm[kk + k1]]] * 3; a *= a; n += a * a * (G[g] * x1 + G[g + 1] * y1 + G[g + 2] * z1); }
  a = 0.6 - x2 * x2 - y2 * y2 - z2 * z2;
  if (a > 0) { g = permMod[ii + i2 + perm[jj + j2 + perm[kk + k2]]] * 3; a *= a; n += a * a * (G[g] * x2 + G[g + 1] * y2 + G[g + 2] * z2); }
  a = 0.6 - x3 * x3 - y3 * y3 - z3 * z3;
  if (a > 0) { g = permMod[ii + 1 + perm[jj + 1 + perm[kk + 1]]] * 3; a *= a; n += a * a * (G[g] * x3 + G[g + 1] * y3 + G[g + 2] * z3); }
  return 32 * n;
}

// 3D gradient noise with analytic derivatives. out = [v, dx, dy, dz].
const GR = new Float32Array(16 * 3);
for (let i = 0; i < 16; i++) for (let k = 0; k < 3; k++) GR[i * 3 + k] = G[(i % 12) * 3 + k];
export function noised(x, y, z, out) {
  const ix = Math.floor(x), iy = Math.floor(y), iz = Math.floor(z);
  const fx = x - ix, fy = y - iy, fz = z - iz;
  const ux = fx * fx * fx * (fx * (fx * 6 - 15) + 10), uy = fy * fy * fy * (fy * (fy * 6 - 15) + 10), uz = fz * fz * fz * (fz * (fz * 6 - 15) + 10);
  const dux = 30 * fx * fx * (fx * (fx - 2) + 1), duy = 30 * fy * fy * (fy * (fy - 2) + 1), duz = 30 * fz * fz * (fz * (fz - 2) + 1);
  const X = ix & 255, Y = iy & 255, Z = iz & 255;
  const a = perm[X] + Y, b = perm[X + 1] + Y;
  const aa = perm[a] + Z, ab = perm[a + 1] + Z, ba = perm[b] + Z, bb = perm[b + 1] + Z;
  const g0 = (perm[aa] & 15) * 3, g1 = (perm[ba] & 15) * 3, g2 = (perm[ab] & 15) * 3, g3 = (perm[bb] & 15) * 3;
  const g4 = (perm[aa + 1] & 15) * 3, g5 = (perm[ba + 1] & 15) * 3, g6 = (perm[ab + 1] & 15) * 3, g7 = (perm[bb + 1] & 15) * 3;
  const va = GR[g0] * fx + GR[g0 + 1] * fy + GR[g0 + 2] * fz;
  const vb = GR[g1] * (fx - 1) + GR[g1 + 1] * fy + GR[g1 + 2] * fz;
  const vc = GR[g2] * fx + GR[g2 + 1] * (fy - 1) + GR[g2 + 2] * fz;
  const vd = GR[g3] * (fx - 1) + GR[g3 + 1] * (fy - 1) + GR[g3 + 2] * fz;
  const ve = GR[g4] * fx + GR[g4 + 1] * fy + GR[g4 + 2] * (fz - 1);
  const vf = GR[g5] * (fx - 1) + GR[g5 + 1] * fy + GR[g5 + 2] * (fz - 1);
  const vg = GR[g6] * fx + GR[g6 + 1] * (fy - 1) + GR[g6 + 2] * (fz - 1);
  const vh = GR[g7] * (fx - 1) + GR[g7 + 1] * (fy - 1) + GR[g7 + 2] * (fz - 1);
  const k0 = va, k1 = vb - va, k2 = vc - va, k3 = ve - va, k4 = va - vb - vc + vd, k5 = va - vc - ve + vg, k6 = va - vb - ve + vf;
  const k7 = -va + vb + vc - vd + ve - vf - vg + vh;
  out[0] = k0 + k1 * ux + k2 * uy + k3 * uz + k4 * ux * uy + k5 * uy * uz + k6 * uz * ux + k7 * ux * uy * uz;
  for (let c = 0; c < 3; c++) {
    const A0 = GR[g0 + c], B0 = GR[g1 + c], C0 = GR[g2 + c], D0 = GR[g3 + c], E0 = GR[g4 + c], F0 = GR[g5 + c], G0 = GR[g6 + c], H0 = GR[g7 + c];
    out[c + 1] = A0 + (B0 - A0) * ux + (C0 - A0) * uy + (E0 - A0) * uz + (A0 - B0 - C0 + D0) * ux * uy +
      (A0 - C0 - E0 + G0) * uy * uz + (A0 - B0 - E0 + F0) * uz * ux + (-A0 + B0 + C0 - D0 + E0 - F0 - G0 + H0) * ux * uy * uz;
  }
  out[1] += dux * (k1 + k4 * uy + k6 * uz + k7 * uy * uz);
  out[2] += duy * (k2 + k5 * uz + k4 * ux + k7 * uz * ux);
  out[3] += duz * (k3 + k6 * ux + k5 * uy + k7 * ux * uy);
  return out;
}
