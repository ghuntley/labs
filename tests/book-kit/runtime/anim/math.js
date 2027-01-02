// Allocation-free quaternion and vector maths on flat arrays. Quaternions are x,y,z,w.

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = t => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
export const wrap = a => { a = (a + Math.PI) % (Math.PI * 2); if (a < 0) a += Math.PI * 2; return a - Math.PI; };
export const DEG = Math.PI / 180;

export function qid(o, i = 0) { o[i] = 0; o[i + 1] = 0; o[i + 2] = 0; o[i + 3] = 1; return o; }
export function qcopy(o, i, a, j = 0) { o[i] = a[j]; o[i + 1] = a[j + 1]; o[i + 2] = a[j + 2]; o[i + 3] = a[j + 3]; return o; }
export function qmul(o, i, a, j, b, k) {
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by;
  o[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = aw * bz + ax * by - ay * bx + az * bw;
  o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
  return o;
}
// o = conj(a) * b
export function qinvmul(o, i, a, j, b, k) {
  const ax = -a[j], ay = -a[j + 1], az = -a[j + 2], aw = a[j + 3], bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by;
  o[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = aw * bz + ax * by - ay * bx + az * bw;
  o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
  return o;
}
// o = a * conj(b)
export function qmulinv(o, i, a, j, b, k) {
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3], bx = -b[k], by = -b[k + 1], bz = -b[k + 2], bw = b[k + 3];
  o[i] = aw * bx + ax * bw + ay * bz - az * by;
  o[i + 1] = aw * by - ax * bz + ay * bw + az * bx;
  o[i + 2] = aw * bz + ax * by - ay * bx + az * bw;
  o[i + 3] = aw * bw - ax * bx - ay * by - az * bz;
  return o;
}
export function qnorm(o, i = 0) {
  const x = o[i], y = o[i + 1], z = o[i + 2], w = o[i + 3]; let l = Math.sqrt(x * x + y * y + z * z + w * w);
  if (l < 1e-12) return qid(o, i); l = 1 / l;
  o[i] = x * l; o[i + 1] = y * l; o[i + 2] = z * l; o[i + 3] = w * l; return o;
}
export function qnlerp(o, i, a, j, b, k, t) {
  let bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3];
  if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
  o[i] = ax + (bx - ax) * t; o[i + 1] = ay + (by - ay) * t; o[i + 2] = az + (bz - az) * t; o[i + 3] = aw + (bw - aw) * t;
  return qnorm(o, i);
}
export function qslerp(o, i, a, j, b, k, t) {
  let bx = b[k], by = b[k + 1], bz = b[k + 2], bw = b[k + 3];
  const ax = a[j], ay = a[j + 1], az = a[j + 2], aw = a[j + 3];
  let c = ax * bx + ay * by + az * bz + aw * bw;
  if (c < 0) { c = -c; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let s0 = 1 - t, s1 = t;
  if (c < 0.9995) { const th = Math.acos(c), sn = 1 / Math.sin(th); s0 = Math.sin(s0 * th) * sn; s1 = Math.sin(t * th) * sn; }
  o[i] = ax * s0 + bx * s1; o[i + 1] = ay * s0 + by * s1; o[i + 2] = az * s0 + bz * s1; o[i + 3] = aw * s0 + bw * s1;
  return qnorm(o, i);
}
export function qaxis(o, i, x, y, z, ang) {
  const s = Math.sin(ang * 0.5); o[i] = x * s; o[i + 1] = y * s; o[i + 2] = z * s; o[i + 3] = Math.cos(ang * 0.5); return o;
}
// Rotation from a rotation vector (axis * angle).
export function qexp(o, i, x, y, z) {
  const a = Math.sqrt(x * x + y * y + z * z);
  if (a < 1e-9) return qid(o, i);
  const s = Math.sin(a * 0.5) / a; o[i] = x * s; o[i + 1] = y * s; o[i + 2] = z * s; o[i + 3] = Math.cos(a * 0.5); return o;
}
export function qlog(o, i, q, j) {
  let x = q[j], y = q[j + 1], z = q[j + 2], w = q[j + 3];
  if (w < 0) { x = -x; y = -y; z = -z; w = -w; }
  const s = Math.sqrt(x * x + y * y + z * z);
  if (s < 1e-9) { o[i] = 2 * x; o[i + 1] = 2 * y; o[i + 2] = 2 * z; return o; }
  const k = 2 * Math.atan2(s, w) / s; o[i] = x * k; o[i + 1] = y * k; o[i + 2] = z * k; return o;
}
// Euler YXZ (yaw, then pitch about X, then roll about Z), as three.js 'YXZ'.
export function qeuler(o, i, x, y, z) {
  const c1 = Math.cos(x / 2), c2 = Math.cos(y / 2), c3 = Math.cos(z / 2), s1 = Math.sin(x / 2), s2 = Math.sin(y / 2), s3 = Math.sin(z / 2);
  o[i] = s1 * c2 * c3 + c1 * s2 * s3; o[i + 1] = c1 * s2 * c3 - s1 * c2 * s3; o[i + 2] = c1 * c2 * s3 - s1 * s2 * c3; o[i + 3] = c1 * c2 * c3 + s1 * s2 * s3;
  return o;
}
// Rotate vector (x,y,z) by q into o[i..].
export function qrot(o, i, q, j, x, y, z) {
  const qx = q[j], qy = q[j + 1], qz = q[j + 2], qw = q[j + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[i] = x + qw * tx + qy * tz - qz * ty; o[i + 1] = y + qw * ty + qz * tx - qx * tz; o[i + 2] = z + qw * tz + qx * ty - qy * tx; return o;
}
export function qirot(o, i, q, j, x, y, z) {
  const qx = -q[j], qy = -q[j + 1], qz = -q[j + 2], qw = q[j + 3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[i] = x + qw * tx + qy * tz - qz * ty; o[i + 1] = y + qw * ty + qz * tx - qx * tz; o[i + 2] = z + qw * tz + qx * ty - qy * tx; return o;
}
// Shortest rotation taking unit vector a onto unit vector b.
export function qfromto(o, i, ax, ay, az, bx, by, bz) {
  let w = 1 + ax * bx + ay * by + az * bz, x, y, z;
  if (w < 1e-6) {
    if (Math.abs(ax) > Math.abs(az)) { x = -ay; y = ax; z = 0; } else { x = 0; y = -az; z = ay; }
    w = 0;
  } else { x = ay * bz - az * by; y = az * bx - ax * bz; z = ax * by - ay * bx; }
  o[i] = x; o[i + 1] = y; o[i + 2] = z; o[i + 3] = w; return qnorm(o, i);
}
// Quaternion from a rotation matrix given by its columns.
export function qbasis(o, i, xx, xy, xz, yx, yy, yz, zx, zy, zz) {
  const tr = xx + yy + zz;
  if (tr > 0) { const s = 0.5 / Math.sqrt(tr + 1); o[i + 3] = 0.25 / s; o[i] = (yz - zy) * s; o[i + 1] = (zx - xz) * s; o[i + 2] = (xy - yx) * s; }
  else if (xx > yy && xx > zz) { const s = 2 * Math.sqrt(1 + xx - yy - zz); o[i + 3] = (yz - zy) / s; o[i] = 0.25 * s; o[i + 1] = (yx + xy) / s; o[i + 2] = (zx + xz) / s; }
  else if (yy > zz) { const s = 2 * Math.sqrt(1 + yy - xx - zz); o[i + 3] = (zx - xz) / s; o[i] = (yx + xy) / s; o[i + 1] = 0.25 * s; o[i + 2] = (zy + yz) / s; }
  else { const s = 2 * Math.sqrt(1 + zz - xx - yy); o[i + 3] = (xy - yx) / s; o[i] = (zx + xz) / s; o[i + 1] = (zy + yz) / s; o[i + 2] = 0.25 * s; }
  return qnorm(o, i);
}
// Frame whose X axis is d and whose Y axis is r made perpendicular to d.
export function qframe(o, i, dx, dy, dz, rx, ry, rz) {
  let l = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1; dx /= l; dy /= l; dz /= l;
  const d = rx * dx + ry * dy + rz * dz; rx -= dx * d; ry -= dy * d; rz -= dz * d;
  l = Math.sqrt(rx * rx + ry * ry + rz * rz);
  if (l < 1e-6) { // degenerate reference
    if (Math.abs(dy) < 0.9) { rx = -dz; ry = 0; rz = dx; } else { rx = 0; ry = dz; rz = -dy; }
    l = Math.sqrt(rx * rx + ry * ry + rz * rz) || 1;
  }
  rx /= l; ry /= l; rz /= l;
  return qbasis(o, i, dx, dy, dz, rx, ry, rz, dy * rz - dz * ry, dz * rx - dx * rz, dx * ry - dy * rx);
}
const _f0 = new Float64Array(4), _f1 = new Float64Array(4);
// Rotation taking (d0, r0) onto (d1, r1).
export function qalign(o, i, d0x, d0y, d0z, r0x, r0y, r0z, d1x, d1y, d1z, r1x, r1y, r1z) {
  qframe(_f0, 0, d0x, d0y, d0z, r0x, r0y, r0z); qframe(_f1, 0, d1x, d1y, d1z, r1x, r1y, r1z);
  return qmulinv(o, i, _f1, 0, _f0, 0);
}
export function qangle(a, j, b, k) {
  const c = Math.abs(a[j] * b[k] + a[j + 1] * b[k + 1] + a[j + 2] * b[k + 2] + a[j + 3] * b[k + 3]);
  return 2 * Math.acos(c > 1 ? 1 : c);
}
// Scale a rotation's angle by t (t may exceed 1).
const _l = new Float64Array(3);
export function qscale(o, i, a, j, t) { qlog(_l, 0, a, j); return qexp(o, i, _l[0] * t, _l[1] * t, _l[2] * t); }

// Critically damped spring on a scalar held in s[i] (value) and s[i+1] (velocity).
export function spring(s, i, target, halflife, dt) {
  const y = 1.3862944 / (halflife + 1e-5), j0 = s[i] - target, j1 = s[i + 1] + j0 * y, e = Math.exp(-y * dt);
  s[i] = e * (j0 + j1 * dt) + target; s[i + 1] = e * (s[i + 1] - j1 * y * dt); return s[i];
}
// Under-damped spring: freq in rad/s, zeta damping ratio.
export function wobble(s, i, target, freq, zeta, dt) {
  if (s[i] === target && s[i + 1] === 0) return target;
  let n = Math.ceil(dt / 0.008); if (n > 32) n = 32; if (n < 1) return s[i];
  const h = dt / n;
  const kk = freq * freq, cc = 2 * zeta * freq; let x = s[i], v = s[i + 1];
  for (let k = 0; k < n; k++) { v += ((target - x) * kk - cc * v) * h; x += v * h; }
  if (Math.abs(x - target) < 1e-6 && Math.abs(v) < 1e-5) { x = target; v = 0; }
  s[i] = x; s[i + 1] = v;
  return s[i];
}
// Smooth 1D value noise in -1..1.
export function noise(x, seed = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(h1(i + seed * 131.7), h1(i + 1 + seed * 131.7), u);
}
function h1(n) { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; }
export const sstep = (a, b, x) => smooth((x - a) / (b - a));
// Twist component of q about unit axis (x,y,z), as an angle.
export function qtwist(q, j, x, y, z) {
  const p = q[j] * x + q[j + 1] * y + q[j + 2] * z;
  return wrap(2 * Math.atan2(p, q[j + 3]));
}
// Heading of a rotation, stable when forward points up or down.
const _yf = new Float64Array(3), _yu = new Float64Array(3);
export function qyaw(q, j = 0) {
  qrot(_yf, 0, q, j, 0, 0, 1); qrot(_yu, 0, q, j, 0, 1, 0);
  return Math.atan2(_yf[0] - _yu[0] * _yf[1], _yf[2] - _yu[2] * _yf[1]);
}
