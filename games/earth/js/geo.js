// WGS84 geodesy and the cube-sphere quadtree. One unit is one metre.
// Frame: +Y through the north pole, +X through (0°N, 0°E), -Z through 90°E.

export const A = 6378137;
export const F = 1 / 298.257223563;
export const B = A * (1 - F);
export const E2 = F * (2 - F);
export const R_MEAN = 6371008.8;
export const DEG = Math.PI / 180;
export const FACE_M = (Math.PI / 2) * R_MEAN; // nominal edge of one cube face

export const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
export const wrapAngle = (a) => {
  a = (a + Math.PI) % (2 * Math.PI);
  if (a < 0) a += 2 * Math.PI;
  return a - Math.PI;
};

// Small float64 vector helpers on plain arrays.
export const v3 = (x = 0, y = 0, z = 0) => [x, y, z];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const madd = (a, b, s) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a) => Math.hypot(a[0], a[1], a[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const norm = (a) => {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const mix3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export function slerp(a, b, t) {
  const d = clamp(dot(a, b), -1, 1);
  if (d > 0.9999995) return norm(mix3(a, b, t));
  if (d < -0.9999995) {
    const axis = norm(cross(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0]));
    return rotate(a, axis, Math.PI * t);
  }
  const th = Math.acos(d), s = Math.sin(th);
  const ka = Math.sin((1 - t) * th) / s, kb = Math.sin(t * th) / s;
  return norm([a[0] * ka + b[0] * kb, a[1] * ka + b[1] * kb, a[2] * ka + b[2] * kb]);
}
export function rotate(v, axis, ang) {
  const c = Math.cos(ang), s = Math.sin(ang), d = dot(axis, v) * (1 - c), x = cross(axis, v);
  return [v[0] * c + x[0] * s + axis[0] * d, v[1] * c + x[1] * s + axis[1] * d, v[2] * c + x[2] * s + axis[2] * d];
}
export const angleBetween = (a, b) => Math.atan2(len(cross(a, b)), dot(a, b));
export const tangent = (v, n) => norm(madd(v, n, -dot(v, n)));

// Geodetic normal for latitude/longitude in radians.
export function dirFromLatLon(lat, lon) {
  const c = Math.cos(lat);
  return [c * Math.cos(lon), Math.sin(lat), -c * Math.sin(lon)];
}
export const dirDeg = (lat, lon) => dirFromLatLon(lat * DEG, lon * DEG);
export const latOf = (n) => Math.asin(clamp(n[1], -1, 1));
export const lonOf = (n) => Math.atan2(-n[2], n[0]);
export const latLonDeg = (n) => [latOf(n) / DEG, lonOf(n) / DEG];

// Point on the ellipsoid (plus height along the normal) for geodetic normal n.
export function surface(n, h = 0, out = [0, 0, 0]) {
  const N = A / Math.sqrt(1 - E2 * n[1] * n[1]);
  out[0] = (N + h) * n[0];
  out[1] = (N * (1 - E2) + h) * n[1];
  out[2] = (N + h) * n[2];
  return out;
}

// Inverse: geodetic normal and ellipsoidal height of a point.
export function geodetic(p) {
  const x = p[0], y = p[1], z = p[2];
  const r = Math.hypot(x, z);
  let lat = Math.atan2(y, r * (1 - E2));
  let N = A, h = 0;
  for (let i = 0; i < 4; i++) {
    const s = Math.sin(lat);
    N = A / Math.sqrt(1 - E2 * s * s);
    const c = Math.cos(lat);
    h = Math.abs(c) > 1e-6 ? r / c - N : Math.abs(y) - N * (1 - E2);
    lat = Math.atan2(y, r * (1 - (E2 * N) / (N + h)));
  }
  const s = Math.sin(lat), c = Math.cos(lat);
  N = A / Math.sqrt(1 - E2 * s * s);
  h = r * c + y * s - (A * A) / N;
  const ir = r > 1e-9 ? 1 / r : 0;
  return { n: r > 1e-9 ? [c * x * ir, s, c * z * ir] : [0, Math.sign(y) || 1, 0], h };
}

export function east(n) {
  const l = Math.hypot(n[0], n[2]);
  return l < 1e-9 ? [0, 0, -1] : [n[2] / l, 0, -n[0] / l];
}
export const north = (n) => cross(n, east(n));
// Heading measured clockwise from north.
export function headingDir(n, heading) {
  const e = east(n), no = cross(n, e), c = Math.cos(heading), s = Math.sin(heading);
  return [no[0] * c + e[0] * s, no[1] * c + e[1] * s, no[2] * c + e[2] * s];
}
export const headingOf = (n, f) => Math.atan2(dot(f, east(n)), dot(f, north(n)));
// Move along the surface by `metres` in tangent direction f.
export function travel(n, f, metres) {
  const a = metres / R_MEAN;
  return norm(add(scale(n, Math.cos(a)), scale(f, Math.sin(a))));
}
export const groundDist = (a, b) => angleBetween(a, b) * R_MEAN;

// Ray / ellipsoid intersection, ellipsoid inflated by h. Returns distance or -1.
export function rayEllipsoid(o, d, h = 0) {
  const ia = 1 / (A + h), ib = 1 / (B + h);
  const ox = o[0] * ia, oy = o[1] * ib, oz = o[2] * ia;
  const dx = d[0] * ia, dy = d[1] * ib, dz = d[2] * ia;
  const a = dx * dx + dy * dy + dz * dz, b = ox * dx + oy * dy + oz * dz;
  // Closest approach form keeps precision for grazing rays.
  const t = -b / a;
  const cx = ox + dx * t, cy = oy + dy * t, cz = oz + dz * t;
  const q = 1 - (cx * cx + cy * cy + cz * cz);
  if (q < 0) return -1;
  const s = Math.sqrt(q / a);
  if (t - s >= 0) return t - s;
  return t + s >= 0 ? 0 : -1;
}

// ---- Cube sphere -------------------------------------------------------
// Each face: normal N, right U, up V, with U x V = N (counter-clockwise).
export const FACES = [
  [[1, 0, 0], [0, 0, -1], [0, 1, 0]],
  [[-1, 0, 0], [0, 0, 1], [0, 1, 0]],
  [[0, 1, 0], [1, 0, 0], [0, 0, -1]],
  [[0, -1, 0], [1, 0, 0], [0, 0, 1]],
  [[0, 0, 1], [1, 0, 0], [0, 1, 0]],
  [[0, 0, -1], [-1, 0, 0], [0, 1, 0]],
];
const Q = Math.PI / 4;
export const warp = (s) => Math.tan(s * Q);
export const unwarp = (s) => Math.atan(s) / Q;

export function cubeDir(face, s, t, out = [0, 0, 0]) {
  const [N, U, V] = FACES[face];
  const u = Math.tan(s * Q), v = Math.tan(t * Q);
  const x = N[0] + U[0] * u + V[0] * v, y = N[1] + U[1] * u + V[1] * v, z = N[2] + U[2] * u + V[2] * v;
  const l = 1 / Math.sqrt(x * x + y * y + z * z);
  out[0] = x * l; out[1] = y * l; out[2] = z * l;
  return out;
}
export function dirCube(n) {
  const ax = Math.abs(n[0]), ay = Math.abs(n[1]), az = Math.abs(n[2]);
  let face;
  if (ax >= ay && ax >= az) face = n[0] > 0 ? 0 : 1;
  else if (ay >= az) face = n[1] > 0 ? 2 : 3;
  else face = n[2] > 0 ? 4 : 5;
  const [N, U, V] = FACES[face];
  const w = dot(n, N);
  return { face, s: unwarp(dot(n, U) / w), t: unwarp(dot(n, V) / w) };
}
export const tileSpan = (level) => 2 / 2 ** level;
export const tileSizeM = (level) => FACE_M / 2 ** level;
export function tileAt(n, level) {
  const { face, s, t } = dirCube(n);
  const k = 2 ** level;
  return {
    face, level,
    x: clamp(Math.floor(((s + 1) / 2) * k), 0, k - 1),
    y: clamp(Math.floor(((t + 1) / 2) * k), 0, k - 1),
  };
}

// Web Mercator helpers, normalised to [0,1].
export const MERC_MAX = 85.0511287798 * DEG;
export const mercX = (lon) => lon / (2 * Math.PI) + 0.5;
export const mercY = (lat) => 0.5 - Math.asinh(Math.tan(clamp(lat, -MERC_MAX, MERC_MAX))) / (2 * Math.PI);
export const mercLat = (y) => Math.atan(Math.sinh((0.5 - y) * 2 * Math.PI));
