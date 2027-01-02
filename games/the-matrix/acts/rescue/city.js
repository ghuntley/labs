// Deterministic downtown layout around the government tower. Pure data, shared by
// collision (gov-air) and the city renderer used by every exterior view.
import { rng } from '../../core/util.js';
import { AIR } from './layout.js';

export const BLOCK = 64, STREET = 22, PITCH = BLOCK + STREET;
// Grid origin so the government tower sits inside one block.
export const GX = -32, GZ = -14;

// Centre line of the flight from the office to the landing roof.
export const ROUTE = [[0, 0, -18], [22, -6, -62], [40, -18, -130], [36, -32, -210], [30, -46, -280], [37, -56, -330], [37, -60, -370]];
// The approach sweeps in from the west and settles outside the bay.
export const APPROACH = [[-300, 70, -75], [-220, 58, -62], [-150, 44, -78], [-95, 32, -66], [-50, 20, -48], [-18, 10, -26], [0.35, -0.55, -17.5]];

export function routeX(z) {
  for (let i = 1; i < ROUTE.length; i++) {
    const a = ROUTE[i - 1], b = ROUTE[i];
    if (z <= a[2] && z >= b[2]) return a[0] + (b[0] - a[0]) * (z - a[2]) / (b[2] - a[2]);
  }
  return z > ROUTE[0][2] ? ROUTE[0][0] : ROUTE[ROUTE.length - 1][0];
}
export function routeY(z) {
  for (let i = 1; i < ROUTE.length; i++) {
    const a = ROUTE[i - 1], b = ROUTE[i];
    if (z <= a[2] && z >= b[2]) return a[1] + (b[1] - a[1]) * (z - a[2]) / (b[2] - a[2]);
  }
  return z > ROUTE[0][2] ? ROUTE[0][1] : ROUTE[ROUTE.length - 1][1];
}

// Hand-placed landmarks matching the view from the office.
const HERO = [
  // dark slab with pale fins, opposite the bay
  { id: 'fins', x: -14, z: -128, w: 36, d: 30, top: 52, style: 'fins' },
  // stone office block to the east
  { id: 'stone', x: 96, z: -140, w: 36, d: 34, top: 12, style: 'stone' },
  { id: 'mid', x: -110, z: -215, w: 40, d: 36, top: -30, style: 'dark', sign: 1 },
  { id: 'cyl', x: -190, z: -420, w: 34, d: 34, top: 30, style: 'round' },
  { id: 'spire', x: -90, z: -600, w: 36, d: 36, top: 60, style: 'spire' },
  { id: 'dome', x: 190, z: -560, w: 50, d: 50, top: 30, style: 'dome' },
  { id: 'sign', x: 150, z: -470, w: 40, d: 30, top: -5, style: 'dark', sign: 0 },
  { id: 'teal', x: 95, z: 60, w: 40, d: 40, top: 75, style: 'teal' },
  { id: 'teal2', x: -60, z: 120, w: 44, d: 36, top: 60, style: 'teal', sign: 3 },
  { id: 'canyon1', x: -22, z: -212, w: 32, d: 40, top: 30, style: 'bands' },
  { id: 'canyon2', x: 92, z: -225, w: 34, d: 40, top: 30, style: 'stone' },
  { id: 'canyon3', x: -26, z: -290, w: 30, d: 34, top: 10, style: 'grid' },
  { id: 'canyon4', x: 96, z: -310, w: 34, d: 40, top: 25, style: 'stone' },
  { id: 'old', x: -30, z: -375, w: 40, d: 40, top: -95, style: 'stone' },
  { id: 'east', x: 105, z: -400, w: 36, d: 40, top: -20, style: 'grid', sign: 2 },
  { id: 'gate1', x: -190, z: -128, w: 36, d: 34, top: 90, style: 'dark' },
  { id: 'gate2', x: -150, z: -8, w: 36, d: 36, top: 80, style: 'bronze' },
];

// Shoreline: land lies south of this line (greater z). A bay bites in to the north-west.
export const shore = x => -760 + 330 * Math.exp(-(((x + 330) / 170) ** 2)) + 40 * Math.sin(x / 130);

let cache = null;
export function city() {
  if (cache) return cache;
  const r = rng(1999), out = [], G = AIR.glass, L = AIR.land;
  const reserved = [
    [GX - 4, GZ - 4, GX + BLOCK + 4, GZ + BLOCK + 4],
    [L.x0 - 14, L.z0 - 8, AIR.plant.x1 + 10, L.z1 + 14],
    [G.x - G.w / 2 - 10, G.z - G.d - 10, G.x + G.w / 2 + 10, G.z + 50],
    ...HERO.map(h => [h.x - h.w / 2 - 8, h.z - h.d / 2 - 8, h.x + h.w / 2 + 8, h.z + h.d / 2 + 8]),
  ];
  for (const h of HERO) out.push({ ...h, seed: r(), hero: true });
  const styles = ['grid', 'grid', 'bands', 'stone', 'stone', 'dark', 'bronze', 'teal', 'fins', 'round'];
  const R = 9;
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
    const bx = GX + i * PITCH, bz = GZ + j * PITCH, cx = bx + BLOCK / 2, cz = bz + BLOCK / 2;
    const dist = Math.hypot(cx, cz + 150);
    if (cz - 20 < shore(cx) || dist > 950) continue;
    const split = r() < 0.45 ? 2 : 1;
    for (let k = 0; k < split; k++) {
      const cell = BLOCK / split, w = cell * r.range(0.62, 0.92), d = BLOCK * r.range(split === 2 ? 0.55 : 0.5, 0.85);
      const x = bx + cell * (k + 0.5), z = cz + r.range(-4, 4);
      const fall = Math.max(0, 1 - dist / 800);
      let top = AIR.street + 22 + (40 + r() * 150) * (0.2 + fall * fall * 1.3);
      // lower ground toward the harbour so the water shows from the office
      if (cx < -60 && cz < -150) top = Math.min(top, AIR.street + 20 + r() * 45 + Math.max(0, 200 + cx) * 0.3);
      const style = styles[Math.floor(r() * styles.length)], seed = r();
      if (reserved.some(q => x + w / 2 > q[0] && x - w / 2 < q[2] && z + d / 2 > q[1] && z - d / 2 < q[3])) continue;
      // keep the flight canyon open
      if (z < 0 && z > L.z0 - 60) {
        const rx = routeX(z), gap = Math.abs(x - rx) - w / 2;
        if (gap < 26) top = Math.min(top, routeY(z) - 45);
      }
      // and the approach from the west
      if (x < 0 && x > -360) for (let i = 0; i < APPROACH.length - 1; i++) for (let t = 0; t <= 1; t += 0.25) {
        const A = APPROACH[i], B = APPROACH[i + 1], px = A[0] + (B[0] - A[0]) * t, py = A[1] + (B[1] - A[1]) * t, pz = A[2] + (B[2] - A[2]) * t;
        if (Math.abs(x - px) - w / 2 < 26 && Math.abs(z - pz) - d / 2 < 26) top = Math.min(top, py - 40);
      }
      // keep the sightline from the office reasonably open
      if (z < -40 && z > -420 && Math.abs(x) < 160 && Math.abs(x) - w / 2 < 60) top = Math.min(top, -30 - r() * 40);
      out.push({ id: `b${i}_${j}_${k}`, x, z, w, d, top, style: style === 'round' && w < 26 ? 'grid' : style, seed });
    }
  }
  return (cache = out);
}

// Arc-length parameterised Catmull-Rom path.
export function path(pts) {
  const P = i => pts[Math.max(0, Math.min(pts.length - 1, i))], out = [];
  for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 16; k++) {
    const t = k / 16, a = P(i - 1), b = P(i), c = P(i + 1), d = P(i + 2);
    out.push([0, 1, 2].map(j => 0.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t)));
  }
  out.push([...pts[pts.length - 1]]);
  const acc = [0];
  for (let i = 1; i < out.length; i++) acc.push(acc[i - 1] + Math.hypot(out[i][0] - out[i - 1][0], out[i][1] - out[i - 1][1], out[i][2] - out[i - 1][2]));
  const len = acc[acc.length - 1];
  const at = s => {
    s = Math.max(0, Math.min(len, s)); let i = 1; while (i < acc.length - 1 && acc[i] < s) i++;
    const t = (s - acc[i - 1]) / (acc[i] - acc[i - 1] || 1), a = out[i - 1], b = out[i];
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  };
  const yaw = s => { const a = at(Math.min(s, len - 2)), b = at(Math.min(s, len - 2) + 2); return Math.atan2(b[0] - a[0], b[2] - a[2]); };
  return { len, at, yaw };
}
