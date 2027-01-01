// Signed distance helpers shared by mesh generation and grip solving.
export const len2 = (x, y) => Math.sqrt(x * x + y * y);
export const len3 = (x, y, z) => Math.sqrt(x * x + y * y + z * z);
export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const mix = (a, b, t) => a + (b - a) * t;
export function smin(a, b, k) { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; }
export function smax(a, b, k) { return -smin(-a, -b, k); }
export function sphere(px, py, pz, r) { return len3(px, py, pz) - r; }
export function box(px, py, pz, bx, by, bz, r = 0) {
  const qx = Math.abs(px) - bx + r, qy = Math.abs(py) - by + r, qz = Math.abs(pz) - bz + r;
  return len3(Math.max(qx, 0), Math.max(qy, 0), Math.max(qz, 0)) + Math.min(Math.max(qx, qy, qz), 0) - r;
}
export function box2(px, py, bx, by, r = 0) {
  const qx = Math.abs(px) - bx + r, qy = Math.abs(py) - by + r;
  return len2(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - r;
}
export function capsule(px, py, pz, ax, ay, az, bx, by, bz, r) {
  const pax = px - ax, pay = py - ay, paz = pz - az, bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
  return len3(pax - bax * h, pay - bay * h, paz - baz * h) - r;
}
/** Capsule with linearly varying radius (approximate). */
export function cone(px, py, pz, ax, ay, az, bx, by, bz, ra, rb) {
  const pax = px - ax, pay = py - ay, paz = pz - az, bax = bx - ax, bay = by - ay, baz = bz - az;
  const h = clamp((pax * bax + pay * bay + paz * baz) / (bax * bax + bay * bay + baz * baz), 0, 1);
  return len3(pax - bax * h, pay - bay * h, paz - baz * h) - (ra + (rb - ra) * h);
}
export function ellipsoid(px, py, pz, rx, ry, rz) {
  const k0 = len3(px / rx, py / ry, pz / rz), k1 = len3(px / (rx * rx), py / (ry * ry), pz / (rz * rz));
  return k1 === 0 ? -Math.min(rx, ry, rz) : (k0 * (k0 - 1)) / k1;
}
/** Vertical cylinder centred at origin. */
export function cyl(px, py, pz, r, h, round = 0) {
  const dx = len2(px, pz) - r + round, dy = Math.abs(py) - h + round;
  return Math.min(Math.max(dx, dy), 0) + len2(Math.max(dx, 0), Math.max(dy, 0)) - round;
}
export function extrude(d2, h, half, r = 0) {
  const wx = d2 + r, wy = Math.abs(h) - half + r;
  return Math.min(Math.max(wx, wy), 0) + len2(Math.max(wx, 0), Math.max(wy, 0)) - r;
}
export function torus(px, py, pz, R, r) { return len2(len2(px, pz) - R, py) - r; }

export function gradient(f, x, y, z, out, e = 0.0005) {
  const a = f(x + e, y - e, z - e), b = f(x - e, y - e, z + e), c = f(x - e, y + e, z - e), d = f(x + e, y + e, z + e);
  out[0] = a - b - c + d; out[1] = -a - b + c + d; out[2] = -a + b - c + d;
  const l = Math.hypot(out[0], out[1], out[2]) || 1;
  out[0] /= l; out[1] /= l; out[2] /= l;
  return out;
}

/**
 * Surface nets. Returns { position, normal, index } typed arrays.
 * `f(x,y,z)` is evaluated on a grid with spacing `h` inside [min,max].
 */
export function meshSDF(f, min, max, h, { project = 2 } = {}) {
  const nx = Math.ceil((max[0] - min[0]) / h) + 1, ny = Math.ceil((max[1] - min[1]) / h) + 1, nz = Math.ceil((max[2] - min[2]) / h) + 1;
  const g = new Float32Array(nx * ny * nz);
  const sx = 1, sy = nx, sz = nx * ny;
  // Coarse pass to skip empty space.
  const C = 4;
  for (let k0 = 0; k0 < nz; k0 += C) for (let j0 = 0; j0 < ny; j0 += C) for (let i0 = 0; i0 < nx; i0 += C) {
    const dc = f(min[0] + (i0 + 1.5) * h, min[1] + (j0 + 1.5) * h, min[2] + (k0 + 1.5) * h);
    const far = Math.abs(dc) > h * 5;
    for (let k = k0; k < Math.min(nz, k0 + C); k++) for (let j = j0; j < Math.min(ny, j0 + C); j++) for (let i = i0; i < Math.min(nx, i0 + C); i++)
      g[i + j * sy + k * sz] = far ? dc : f(min[0] + i * h, min[1] + j * h, min[2] + k * h);
  }
  const cell = new Int32Array(nx * ny * nz).fill(-1);
  const pos = [];
  const corner = [0, sx, sy, sx + sy, sz, sx + sz, sy + sz, sx + sy + sz];
  const edges = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]];
  const v = new Float32Array(8);
  for (let k = 0; k < nz - 1; k++) for (let j = 0; j < ny - 1; j++) for (let i = 0; i < nx - 1; i++) {
    const o = i + j * sy + k * sz;
    let mask = 0;
    for (let c = 0; c < 8; c++) { v[c] = g[o + corner[c]]; if (v[c] < 0) mask |= 1 << c; }
    if (mask === 0 || mask === 255) continue;
    let ax = 0, ay = 0, az = 0, n = 0;
    for (let e = 0; e < 12; e++) {
      const a = edges[e][0], b = edges[e][1];
      if ((v[a] < 0) === (v[b] < 0)) continue;
      const t = v[a] / (v[a] - v[b]);
      ax += (a & 1) + ((b & 1) - (a & 1)) * t; ay += ((a >> 1) & 1) + (((b >> 1) & 1) - ((a >> 1) & 1)) * t; az += ((a >> 2) & 1) + (((b >> 2) & 1) - ((a >> 2) & 1)) * t; n++;
    }
    cell[o] = pos.length / 3;
    pos.push(min[0] + (i + ax / n) * h, min[1] + (j + ay / n) * h, min[2] + (k + az / n) * h);
  }
  const idx = [];
  const quad = (a, b, c, d, flip) => { if (a < 0 || b < 0 || c < 0 || d < 0) return; if (flip) idx.push(a, c, b, a, d, c); else idx.push(a, b, c, a, c, d); };
  for (let k = 1; k < nz - 1; k++) for (let j = 1; j < ny - 1; j++) for (let i = 1; i < nx - 1; i++) {
    const o = i + j * sy + k * sz, s = g[o] < 0;
    if (s !== (g[o + sx] < 0)) quad(cell[o], cell[o - sy], cell[o - sy - sz], cell[o - sz], !s);
    if (s !== (g[o + sy] < 0)) quad(cell[o], cell[o - sz], cell[o - sz - sx], cell[o - sx], !s);
    if (s !== (g[o + sz] < 0)) quad(cell[o], cell[o - sx], cell[o - sx - sy], cell[o - sy], !s);
  }
  const P = new Float32Array(pos), N = new Float32Array(pos.length), n3 = [0, 0, 0];
  for (let i = 0; i < P.length; i += 3) {
    let x = P[i], y = P[i + 1], z = P[i + 2];
    for (let it = 0; it < project; it++) {
      const d = clamp(f(x, y, z), -h, h); gradient(f, x, y, z, n3, h * 0.3);
      x -= n3[0] * d; y -= n3[1] * d; z -= n3[2] * d;
    }
    gradient(f, x, y, z, n3, h * 0.4);
    P[i] = x; P[i + 1] = y; P[i + 2] = z; N[i] = n3[0]; N[i + 1] = n3[1]; N[i + 2] = n3[2];
  }
  return { position: P, normal: N, index: P.length / 3 > 65535 ? new Uint32Array(idx) : new Uint16Array(idx) };
}
