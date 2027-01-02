// Rough envelope of the Nebuchadnezzar, for machines that crawl on it and cut into it. Pure JS.
// [z, half width, bottom, top]
export const PROFILE = [[-20, 1.0, -0.8, 1.0], [-18, 2.0, -1.8, 1.8], [-14, 2.6, -2.4, 3.0], [-11, 3.4, -3.4, 3.7], [-6, 3.9, -4.0, 4.1],
  [0, 3.9, -4.0, 4.1], [4, 3.5, -3.4, 4.0], [6.5, 2.6, -2.0, 3.2], [9, 2.6, -1.9, 3.0], [11, 3.4, -3.2, 3.5], [14, 3.4, -3.0, 3.2], [17, 2.0, -2.3, 1.3], [19, 1.2, -1.6, 0.3], [20, 0.5, -1.0, -0.4]];

export function section(z, out = [0, 0, 0]) {
  const P = PROFILE; let i = 0; while (i < P.length - 2 && P[i + 1][0] < z) i++;
  const a = P[i], b = P[i + 1], t = Math.min(1, Math.max(0, (z - a[0]) / (b[0] - a[0])));
  out[0] = a[1] + (b[1] - a[1]) * t; out[1] = a[2] + (b[2] - a[2]) * t; out[2] = a[3] + (b[3] - a[3]) * t; return out;
}
const s = [0, 0, 0];
/** Height of the hull's upper surface at local (x, z), or -Infinity beside it. */
export function hullTop(x, z) {
  if (z < -20 || z > 20) return -Infinity;
  section(z, s); const u = Math.abs(x) / s[0]; if (u >= 1) return -Infinity;
  const c = (s[1] + s[2]) / 2, h = (s[2] - s[1]) / 2;
  return c + h * Math.pow(1 - Math.pow(u, 2.7), 1 / 2.7);
}
