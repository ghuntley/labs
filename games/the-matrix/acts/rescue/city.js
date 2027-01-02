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
export const APPROACH = [[-300, 70, -75], [-220, 58, -62], [-150, 44, -78], [-95, 32, -66], [-50, 20, -48], [-18, 10, -26], [0.35, -0.2, -17.5]];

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

// Hand-placed landmarks matching the view from the office and framing the flight.
const HERO = [
  // dark slab with pale fins, opposite the bay
  { id: 'fins', x: -16, z: -128, w: 34, d: 30, top: 52, style: 'fins', form: 'slab' },
  // stone office block to the east
  { id: 'stone', x: 96, z: -140, w: 36, d: 34, top: 12, style: 'stone', form: 'deco' },
  { id: 'mid', x: -110, z: -215, w: 40, d: 36, top: -30, style: 'dark', sign: 1, form: 'slab' },
  { id: 'cyl', x: -190, z: -420, w: 34, d: 34, top: 30, style: 'round' },
  { id: 'spire', x: -90, z: -600, w: 36, d: 36, top: 60, style: 'spire' },
  { id: 'dome', x: 190, z: -560, w: 50, d: 50, top: 30, style: 'dome' },
  { id: 'sign', x: 150, z: -470, w: 40, d: 30, top: -5, style: 'dark', sign: 0, form: 'slab' },
  { id: 'teal', x: 95, z: 60, w: 40, d: 40, top: 75, style: 'teal', form: 'wedge' },
  { id: 'teal2', x: -60, z: 120, w: 44, d: 36, top: 60, style: 'teal', sign: 3, form: 'slab' },
  // the canyon on the way down
  { id: 'canyon1', x: -20, z: -212, w: 32, d: 40, top: 30, style: 'bands', form: 'step' },
  { id: 'canyon2', x: 90, z: -225, w: 34, d: 40, top: 30, style: 'brick', form: 'deco' },
  { id: 'canyon3', x: -24, z: -290, w: 30, d: 34, top: 10, style: 'aqua', form: 'octagon' },
  { id: 'canyon4', x: 94, z: -310, w: 34, d: 40, top: 25, style: 'sand', form: 'core' },
  { id: 'canyon5', x: -78, z: -150, w: 30, d: 34, top: 70, style: 'dark', form: 'step' },
  { id: 'canyon6', x: 92, z: -60, w: 34, d: 36, top: 45, style: 'bronze', form: 'wedge' },
  // around the landing roof
  { id: 'old', x: -34, z: -372, w: 40, d: 40, top: -100, style: 'brick', form: 'deco' },
  { id: 'west1', x: -92, z: -350, w: 34, d: 36, top: -10, style: 'sand', form: 'deco' },
  { id: 'west2', x: -100, z: -430, w: 36, d: 34, top: 20, style: 'grid', form: 'core' },
  { id: 'west3', x: -44, z: -470, w: 36, d: 30, top: -50, style: 'brick', form: 'step' },
  { id: 'west4', x: -150, z: -300, w: 40, d: 40, top: 40, style: 'teal', form: 'octagon' },
  { id: 'east', x: 118, z: -396, w: 36, d: 40, top: -20, style: 'grid', sign: 2, form: 'slab' },
  { id: 'east2', x: 118, z: -486, w: 34, d: 34, top: -55, style: 'white', form: 'step' },
  { id: 'south', x: -20, z: -560, w: 36, d: 36, top: 0, style: 'white', form: 'core' },
  { id: 'gate1', x: -190, z: -128, w: 36, d: 34, top: 90, style: 'dark', form: 'wedge' },
  { id: 'gate2', x: -150, z: -8, w: 36, d: 36, top: 80, style: 'bronze', form: 'step' },
  { id: 'gate3', x: -270, z: -10, w: 40, d: 40, top: 110, style: 'aqua', form: 'octagon' },
  { id: 'gate4', x: -280, z: -140, w: 36, d: 36, top: 85, style: 'white', form: 'core' },
  { id: 'gate5', x: -80, z: -6, w: 34, d: 34, top: 40, style: 'bands', form: 'step' },
  { id: 'below', x: -70, z: -70, w: 30, d: 26, top: -60, style: 'white', form: 'slab' },
];

// Shoreline: land lies south of this line (greater z). A bay bites in to the north-west.
export const shore = x => -760 + 330 * Math.exp(-(((x + 330) / 170) ** 2)) + 40 * Math.sin(x / 130);

// Highest a roof may reach without crowding the flight paths.
export function ceiling(x, z, w, d) {
  let top = 1e9; const L = AIR.land;
  if (z < 0 && z > L.z0 - 60) {
    const rx = routeX(z), gap = Math.abs(x - rx) - w / 2;
    if (gap < 26) top = Math.min(top, Math.min(routeY(z - d / 2), routeY(z + d / 2)) - 42);
  }
  if (x < 0 && x > -380) for (let i = 0; i < APPROACH.length - 1; i++) for (let t = 0; t <= 1; t += 0.2) {
    const A = APPROACH[i], B = APPROACH[i + 1], px = A[0] + (B[0] - A[0]) * t, py = A[1] + (B[1] - A[1]) * t, pz = A[2] + (B[2] - A[2]) * t;
    if (Math.abs(x - px) - w / 2 < 26 && Math.abs(z - pz) - d / 2 < 26) top = Math.min(top, py - 40);
  }
  return top;
}

let cache = null;
export function city() {
  if (cache) return cache;
  const r = rng(1999), out = [], G = AIR.glass, L = AIR.land;
  const reserved = [
    [GX - 4, GZ - 4, GX + BLOCK + 4, GZ + BLOCK + 4],
    [L.x0 - 14, L.z0 - 8, AIR.plant.x1 + 10, L.z1 + 14],
    [-10, G.z - 90, G.x, G.z + 50],      // open avenue past the glass tower
    [G.x - G.w / 2 - 10, G.z - G.d - 10, G.x + G.w / 2 + 10, G.z + 50],
    ...HERO.map(h => [h.x - h.w / 2 - 6, h.z - h.d / 2 - 6, h.x + h.w / 2 + 6, h.z + h.d / 2 + 6]),
  ];
  const hit = (x, z, w, d) => reserved.some(q => x + w / 2 > q[0] && x - w / 2 < q[2] && z + d / 2 > q[1] && z - d / 2 < q[3]);
  for (const h of HERO) out.push({ ...h, seed: r(), hero: true });
  const tall = ['grid', 'bands', 'stone', 'dark', 'dark', 'bronze', 'teal', 'aqua', 'fins', 'round', 'white', 'grid', 'sand', 'spire'];
  const mid = ['stone', 'brick', 'brick', 'grid', 'sand', 'bands', 'white', 'low', 'bronze'];
  const R = 11;
  for (let i = -R; i <= R; i++) for (let j = -R; j <= R; j++) {
    const bx = GX + i * PITCH, bz = GZ + j * PITCH, cx = bx + BLOCK / 2, cz = bz + BLOCK / 2;
    if (cz - 20 < shore(cx) || Math.hypot(cx, cz + 150) > 1050) continue;
    // two business districts with lower quarters between
    const d1 = Math.hypot(cx + 40, cz + 60), d2 = Math.hypot(cx - 260, cz + 520), d3 = Math.hypot(cx + 420, cz - 200);
    const fall = Math.max(Math.max(0, 1 - d1 / 620), 0.8 * Math.max(0, 1 - d2 / 320), 0.7 * Math.max(0, 1 - d3 / 300));
    const split = r() < 0.3 + (1 - fall) * 0.5 ? 2 : 1, rows = split === 2 && r() < 0.6 ? 2 : 1;
    for (let k = 0; k < split; k++) for (let m = 0; m < rows; m++) {
      const cell = BLOCK / split, row = BLOCK / rows;
      const w = cell * r.range(split === 2 ? 0.78 : 0.6, split === 2 ? 0.94 : 0.85), d = row * r.range(rows === 2 ? 0.8 : 0.6, 0.92);
      const x = bx + cell * (k + 0.5), z = bz + row * (m + 0.5) + (rows === 2 ? 0 : r.range(-2, 2));
      let h = 24 + (50 + r() * 170) * (0.18 + fall * fall * 1.35) * (rows === 2 ? 0.6 : 1);
      if (r() < 0.08) h += 60 * fall + 20;
      let top = AIR.street + h;
      // lower ground toward the harbour so the water shows from the office
      if (cx < -120 && cz < -170) top = Math.min(top, AIR.street + 25 + r() * 60 + Math.max(0, 260 + cx) * 0.3);
      const seed = r(), pick = r(), jit = r();
      // keep the sightline from the office reasonably open
      if (z < -40 && z > -420 && Math.abs(x) < 160 && Math.abs(x) - w / 2 < 60) top = Math.min(top, -40 - jit * 40);
      top = Math.min(top, ceiling(x, z, w, d) - jit * 12);
      const list = top - AIR.street > 110 ? tall : mid;
      let style = list[Math.floor(pick * list.length)];
      if ((style === 'round' || style === 'spire') && w < 30) style = 'grid';
      if (hit(x, z, w, d)) continue;
      out.push({ id: `b${i}_${j}_${k}${m}`, x, z, w, d, top, style, seed });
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

// Distance in plan from a building's footprint to a polyline of [x, y, z] points.
export function gapTo(b, pts) {
  let best = 1e9;
  const at = (x, z) => Math.hypot(Math.max(0, Math.abs(x - b.x) - b.w / 2), Math.max(0, Math.abs(z - b.z) - b.d / 2));
  if (pts.length === 1) return at(pts[0][0], pts[0][2]);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1], c = pts[i], n = Math.max(1, Math.ceil(Math.hypot(c[0] - a[0], c[2] - a[2]) / 20));
    for (let k = 0; k <= n; k++) best = Math.min(best, at(a[0] + (c[0] - a[0]) * k / n, a[2] + (c[2] - a[2]) * k / n));
  }
  return best;
}
// Where the cameras of gov-air travel: the approach, the descent and the views from the landing roof.
export const AIR_PATHS = [APPROACH, [...ROUTE, [AIR.glass.x, 0, AIR.glass.z]]];
// How far from those paths towers get physically based facades, per quality tier.
export const NEAR_FACADE_M = [100, 110, 130, 160, 200];
export const nearFacade = (b, paths, detail) => paths.some(p => gapTo(b, p) < (NEAR_FACADE_M[detail] ?? 160));
