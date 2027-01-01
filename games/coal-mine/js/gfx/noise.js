// Seeded 3D value noise for carving rock.
const P = new Uint8Array(512), V = new Float32Array(256);
let s = 1337;
const rnd = () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
for (let i = 0; i < 256; i++) { P[i] = i; V[i] = rnd() * 2 - 1; }
for (let i = 255; i > 0; i--) { const j = (rnd() * (i + 1)) | 0; const t = P[i]; P[i] = P[j]; P[j] = t; }
for (let i = 0; i < 256; i++) P[i + 256] = P[i];

export function noise3(x, y, z) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  let fx = x - xi, fy = y - yi, fz = z - zi;
  fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz);
  const X = xi & 255, Y = yi & 255, Z = zi & 255;
  const a = P[X] + Y, b = P[X + 1] + Y;
  const aa = P[a & 511] + Z, ab = P[(a + 1) & 511] + Z, ba = P[b & 511] + Z, bb = P[(b + 1) & 511] + Z;
  const v0 = V[P[aa & 511]], v1 = V[P[ba & 511]], v2 = V[P[ab & 511]], v3 = V[P[bb & 511]];
  const v4 = V[P[(aa + 1) & 511]], v5 = V[P[(ba + 1) & 511]], v6 = V[P[(ab + 1) & 511]], v7 = V[P[(bb + 1) & 511]];
  const x0 = v0 + (v1 - v0) * fx, x1 = v2 + (v3 - v2) * fx, x2 = v4 + (v5 - v4) * fx, x3 = v6 + (v7 - v6) * fx;
  const y0 = x0 + (x1 - x0) * fy, y1 = x2 + (x3 - x2) * fy;
  return y0 + (y1 - y0) * fz;
}
export const noise2 = (x, z) => noise3(x, 17.31, z);
export function fbm3(x, y, z, oct = 3) {
  let a = 0.5, f = 1, t = 0;
  for (let i = 0; i < oct; i++) { t += a * noise3(x * f + i * 7.1, y * f, z * f - i * 3.3); a *= 0.5; f *= 2.03; }
  return t;
}
