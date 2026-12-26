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

// Keep in sync with the separately packaged realtime registry (decimetres).
export const WALL = 512, CONTACT = 1.7;
// Leave the opening thumper run clear. The outer passes are wider, with
// taller clusters that read as landmarks even from across the basin.
export const rocks = [
  { x: -87, z: -63, r: 14, h: 38 }, { x: 96, z: -34, r: 11, h: 28 },
  { x: 66, z: 113, r: 15, h: 49 }, { x: -117, z: 71, r: 12, h: 26 },
  { x: 12, z: -157, r: 13, h: 35 },
  { x: -204, z: -146, r: 17, h: 48 }, { x: -70, z: -260, r: 12, h: 36 },
  { x: 138, z: -214, r: 20, h: 66 }, { x: 278, z: -67, r: 15, h: 43 },
  { x: 224, z: 96, r: 12, h: 33 }, { x: 156, z: 245, r: 19, h: 54 },
  { x: -52, z: 226, r: 16, h: 44 }, { x: -232, z: 164, r: 21, h: 65 },
  { x: -266, z: 15, r: 13, h: 39 },
  { x: -402, z: -71, r: 19, h: 61 }, { x: -347, z: -254, r: 14, h: 46 },
  { x: -226, z: -323, r: 17, h: 55 }, { x: -43, z: -429, r: 21, h: 68 },
  { x: 98, z: -382, r: 12, h: 35 }, { x: 296, z: -314, r: 18, h: 58 },
  { x: 411, z: -138, r: 14, h: 45 }, { x: 395, z: 61, r: 22, h: 69 },
  { x: 343, z: 233, r: 13, h: 39 }, { x: 198, z: 383, r: 15, h: 40 },
  { x: -9, z: 405, r: 19, h: 56 }, { x: -189, z: 357, r: 13, h: 42 },
  { x: -365, z: 230, r: 16, h: 47 },
];
export function clearance(x, z) {
  let d = WALL - Math.sqrt(x * x + z * z);
  for (let i = 0; i < rocks.length; i++) d = Math.min(d, Math.sqrt(dist2(x, z, rocks[i])) - rocks[i].r);
  return d;
}

// One seeded survey per 44 m square keeps even the outer dunes stocked.
// Pick a low basin, leaving room to turn between blows and around stone.
export function spiceField() {
  const rand = random(10191);
  const sites = [{ x: 0, z: 75 }, { x: 1, z: 51 }, { x: -5, z: 26 }];
  const cell = 44;
  for (let v = -WALL; v < WALL; v += cell) for (let u = -WALL; u < WALL; u += cell) {
    let best = Infinity, point;
    for (let j = 0; j < 8; j++) {
      const x = u + rand() * cell, z = v + rand() * cell, h = height(x, z);
      if (h < best && clearance(x, z) > 15 && !sites.some(s => dist2(x, z, s) < 24 ** 2)) {
        best = h;
        point = { x, z };
      }
    }
    if (point) sites.push(point);
  }
  return sites.map(p => ({ ...p, y: height(p.x, p.z), ready: 0 }));
}
