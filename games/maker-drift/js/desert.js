// Metres. North is -Z, bearings increase clockwise. Shared by the mesh, AI,
// contact solver, radar and the live pose decoder.
export const TAU = Math.PI * 2;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, f) => a + (b - a) * f;
export const angle = a => Math.atan2(Math.sin(a), Math.cos(a));
export const dist2 = (x, z, p) => (p.x - x) ** 2 + (p.z - z) ** 2;
export function random(seed) {
  return () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
}

// Wind stretches the noise along the ridge. A softened cusp at each crest
// and a skew harmonic put a steep slip face on the lee side only.
function ridge(t) {
  return 0.96 - Math.sqrt(1.035 - Math.cos(t)) + 0.22 * Math.sin(t);
}
export function height(x, z) {
  const u = x * 0.031 + z * 0.048 + 1.35 * Math.sin(x * 0.026 - z * 0.013);
  const v = z * 0.081 - x * 0.056 + 1.66 * Math.sin(u * 0.84 + z * 0.017);
  const w = x * 0.158 + z * 0.102 + 2.2 * Math.sin(v * 0.63);
  return 10.8 * ridge(u) + 3.2 * ridge(v) + 0.88 * ridge(w) + 2.7 * Math.sin(0.019 * x - 0.015 * z);
}
export function slope(x, z, dx, dz, span = 1.8) {
  return (height(x + dx * span, z + dz * span) - height(x - dx * span, z - dz * span)) / (2 * span);
}

export const WALL = 214;
export const rocks = [
  { x: -87, z: -63, r: 14, h: 38 }, { x: 96, z: -34, r: 11, h: 28 },
  { x: 66, z: 113, r: 15, h: 49 }, { x: -117, z: 71, r: 12, h: 26 },
  { x: 12, z: -157, r: 13, h: 35 },
];
export function clearance(x, z) {
  let d = WALL - Math.sqrt(x * x + z * z);
  for (let i = 0; i < rocks.length; i++) d = Math.min(d, Math.sqrt(dist2(x, z, rocks[i])) - rocks[i].r);
  return d;
}

// Permanent thumper sites. In each group, prefer the lowest basin. Each
// rider can harvest one blow there per recharge (no network race to claim it).
export function spiceField() {
  const rand = random(10191);
  const sites = [{ x: 0, z: 75 }, { x: 1, z: 51 }, { x: -5, z: 26 }];
  for (let i = 0; i < 78; i++) {
    let best = 100, point;
    for (let j = 0; j < 6; j++) {
      const a = rand() * TAU, r = 194 * Math.sqrt(rand()), x = Math.sin(a) * r, z = Math.cos(a) * r;
      const h = height(x, z);
      if (h < best && clearance(x, z) > 12 && !sites.some(s => dist2(x, z, s) < 19 ** 2)) {
        best = h;
        point = { x, z };
      }
    }
    if (point) sites.push(point);
  }
  return sites.map(p => ({ ...p, y: height(p.x, p.z), ready: 0 }));
}
