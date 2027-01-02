// Small vector and quaternion helpers on plain arrays. Bodies look down -Z with +Y up.
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const approach = (v, t, d) => (v < t ? Math.min(t, v + d) : Math.max(t, v - d));

export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = a => Math.sqrt(a[0] * a[0] + a[1] * a[1] + a[2] * a[2]);
export const dist = (a, b) => { const x = a[0] - b[0], y = a[1] - b[1], z = a[2] - b[2]; return Math.sqrt(x * x + y * y + z * z); };
export const norm = a => { const l = len(a); return l > 1e-9 ? [a[0] / l, a[1] / l, a[2] / l] : [0, 0, -1]; };
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const copy = (o, a) => { o[0] = a[0]; o[1] = a[1]; o[2] = a[2]; return o; };
export const acc = (o, a, s = 1) => { o[0] += a[0] * s; o[1] += a[1] * s; o[2] += a[2] * s; return o; };

export const qi = () => [0, 0, 0, 1];
export function qmul(a, b, o = [0, 0, 0, 1]) {
  const ax = a[0], ay = a[1], az = a[2], aw = a[3], bx = b[0], by = b[1], bz = b[2], bw = b[3];
  o[0] = aw * bx + ax * bw + ay * bz - az * by; o[1] = aw * by - ax * bz + ay * bw + az * bx; o[2] = aw * bz + ax * by - ay * bx + az * bw; o[3] = aw * bw - ax * bx - ay * by - az * bz; return o;
}
export function qaxis(x, y, z, a, o = [0, 0, 0, 1]) { const s = Math.sin(a / 2); o[0] = x * s; o[1] = y * s; o[2] = z * s; o[3] = Math.cos(a / 2); return o; }
export function qeuler(x, y, z) { return qmul(qmul(qaxis(0, 1, 0, y), qaxis(1, 0, 0, x)), qaxis(0, 0, 1, z)); }
export const qinv = (q, o = [0, 0, 0, 1]) => { o[0] = -q[0]; o[1] = -q[1]; o[2] = -q[2]; o[3] = q[3]; return o; };
export function qrot(q, v, o = [0, 0, 0]) {
  const x = v[0], y = v[1], z = v[2], qx = q[0], qy = q[1], qz = q[2], qw = q[3];
  const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x);
  o[0] = x + qw * tx + qy * tz - qz * ty; o[1] = y + qw * ty + qz * tx - qx * tz; o[2] = z + qw * tz + qx * ty - qy * tx; return o;
}
export function qnorm(q) { const l = Math.hypot(q[0], q[1], q[2], q[3]) || 1; q[0] /= l; q[1] /= l; q[2] /= l; q[3] /= l; return q; }
export function qslerp(a, b, t, o = [0, 0, 0, 1]) {
  let bx = b[0], by = b[1], bz = b[2], bw = b[3], c = a[0] * bx + a[1] * by + a[2] * bz + a[3] * bw;
  if (c < 0) { c = -c; bx = -bx; by = -by; bz = -bz; bw = -bw; }
  let k0 = 1 - t, k1 = t;
  if (c < 0.9995) { const th = Math.acos(c), s = Math.sin(th); k0 = Math.sin(k0 * th) / s; k1 = Math.sin(t * th) / s; }
  const x = a[0] * k0 + bx * k1, y = a[1] * k0 + by * k1, z = a[2] * k0 + bz * k1, w = a[3] * k0 + bw * k1; o[0] = x; o[1] = y; o[2] = z; o[3] = w; return qnorm(o);
}
export function qfromTo(a, b, o = [0, 0, 0, 1]) {
  const d = dot(a, b);
  if (d < -0.99999) { const ax = Math.abs(a[0]) < 0.9 ? [0, -a[2], a[1]] : [a[2], 0, -a[0]]; const l = len(ax); o[0] = ax[0] / l; o[1] = ax[1] / l; o[2] = ax[2] / l; o[3] = 0; return o; }
  o[0] = a[1] * b[2] - a[2] * b[1]; o[1] = a[2] * b[0] - a[0] * b[2]; o[2] = a[0] * b[1] - a[1] * b[0]; o[3] = 1 + d; return qnorm(o);
}
export function matToQ(m) {
  const [m00, m01, m02, m10, m11, m12, m20, m21, m22] = m, t = m00 + m11 + m22;
  if (t > 0) { const s = 0.5 / Math.sqrt(t + 1); return [(m21 - m12) * s, (m02 - m20) * s, (m10 - m01) * s, 0.25 / s]; }
  if (m00 > m11 && m00 > m22) { const s = 2 * Math.sqrt(1 + m00 - m11 - m22); return [0.25 * s, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]; }
  if (m11 > m22) { const s = 2 * Math.sqrt(1 + m11 - m00 - m22); return [(m01 + m10) / s, 0.25 * s, (m12 + m21) / s, (m02 - m20) / s]; }
  const s = 2 * Math.sqrt(1 + m22 - m00 - m11); return [(m02 + m20) / s, (m12 + m21) / s, 0.25 * s, (m10 - m01) / s];
}
/** Orientation whose -Z points along f and whose +Y leans toward up. */
export function qlook(f, up = [0, 1, 0]) {
  const z = scale(norm(f), -1);
  let x = cross(up, z);
  if (len(x) < 1e-4) x = cross(Math.abs(z[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0], z);
  x = norm(x); const y = cross(z, x);
  return qnorm(matToQ([x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]]));
}
export const fwd = (q, o) => qrot(q, [0, 0, -1], o);
export const upv = (q, o) => qrot(q, [0, 1, 0], o);
export const right = (q, o) => qrot(q, [1, 0, 0], o);
/** Turn q in its own frame. yaw > 0 turns left, pitch > 0 turns up, roll > 0 rolls left. */
export function qturn(q, yaw, pitch, roll) {
  const a = Math.hypot(pitch, yaw, roll); if (a < 1e-9) return q;
  return qnorm(qmul(q, qaxis(pitch / a, yaw / a, roll / a, a), q));
}
/** Rotate q toward target by at most maxAngle. */
export function qtoward(q, target, maxAngle) {
  const c = Math.min(1, Math.abs(q[0] * target[0] + q[1] * target[1] + q[2] * target[2] + q[3] * target[3]));
  const a = 2 * Math.acos(c);
  return a <= maxAngle ? qslerp(q, target, 1, q) : qslerp(q, target, maxAngle / a, q);
}

export function rng(seed = 1) {
  let s = (seed >>> 0) || 0x9e3779b9;
  const r = () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  r.range = (a, b) => a + (b - a) * r();
  r.int = (a, b) => a + Math.floor(r() * (b - a + 1));
  r.pick = l => l[Math.floor(r() * l.length)];
  r.dir = () => { const z = r() * 2 - 1, a = r() * TAU, k = Math.sqrt(1 - z * z); return [k * Math.cos(a), z, k * Math.sin(a)]; };
  return r;
}
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }

/** Any unit vector perpendicular to d. */
export const perp = d => norm(cross(d, Math.abs(d[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));

/** Time for a shot of speed s from the origin to meet a target at rel moving at vel. */
export function intercept(rel, vel, s) {
  const a = dot(vel, vel) - s * s, b = 2 * dot(rel, vel), c = dot(rel, rel);
  if (Math.abs(a) < 1e-6) return b < 0 ? -c / b : 0;
  const d = b * b - 4 * a * c; if (d < 0) return Math.sqrt(c) / s;
  const q = Math.sqrt(d), t1 = (-b - q) / (2 * a), t2 = (-b + q) / (2 * a);
  const t = Math.min(t1, t2) > 0 ? Math.min(t1, t2) : Math.max(t1, t2);
  return t > 0 ? t : Math.sqrt(c) / s;
}
