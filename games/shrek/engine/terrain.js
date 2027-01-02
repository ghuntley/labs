// Height fields shared by the simulation and the terrain renderer, so feet meet the ground exactly.
//
// terrain: {
//   size: [w, d], center: [x, z], base: 0, surface: 'grass',
//   hills: { amp: 3, scale: 40, seed: 1, octaves: 4 },
//   rim: { height: 12, width: 20 },                       // rises toward the edges to close the view
//   shapes: [                                             // applied in order
//     { hill: [x, z, radius, height] },                   // smooth bump (negative height digs)
//     { flat: [x, z, radius, y], edge: 6 },               // level a disc
//     { flatBox: [x, z, w, d, y], edge: 6 },
//     { path: [[x, z], ...], width: 3, edge: 3, y?, sink: 0.1, surface: 'dirt' },
//     { ridge: [[x, z], ...], width: 8, height: 5 },
//   ],
//   grid: { n: [nx, nz], data: [heights row-major, z rows] },   // optional sampled heights added to base
//   fn: (x, z, h) => h,                                   // optional final shaping, must be pure
// }
import { clamp, mix, fbm, toSegment, EASE } from './math.js';

function polyDist(x, z, pts) {
  let best = { d: Infinity, i: 0, t: 0 };
  for (let i = 1; i < pts.length; i++) { const r = toSegment(x, z, pts[i - 1], pts[i]); if (r.d < best.d) best = { ...r, i }; }
  return best;
}

export function makeTerrain(def) {
  const [w, d] = def.size || [200, 200], [cx, cz] = def.center || [0, 0];
  const x0 = cx - w / 2, z0 = cz - d / 2, shapes = def.shapes || [];
  const raw = (x, z) => {
    let h = def.base || 0;
    const H = def.hills;
    if (H) h += H.amp * fbm(x / (H.scale || 40), z / (H.scale || 40), H.seed || 1, H.octaves || 4) * 1.6;
    if (def.grid) {
      const [nx, nz] = def.grid.n, g = def.grid.data;
      const fx = clamp((x - x0) / w) * (nx - 1), fz = clamp((z - z0) / d) * (nz - 1);
      const i = Math.min(nx - 2, Math.floor(fx)), j = Math.min(nz - 2, Math.floor(fz)), u = fx - i, v = fz - j;
      h += mix(mix(g[j * nx + i], g[j * nx + i + 1], u), mix(g[(j + 1) * nx + i], g[(j + 1) * nx + i + 1], u), v);
    }
    if (def.rim) { const e = Math.min(x - x0, x0 + w - x, z - z0, z0 + d - z); h += def.rim.height * EASE.smooth(clamp(1 - e / def.rim.width)); }
    for (const s of shapes) {
      if (s.hill) { const [hx, hz, r, a] = s.hill, q = Math.hypot(x - hx, z - hz) / r; if (q < 1) h += a * (0.5 + 0.5 * Math.cos(q * Math.PI)); }
      else if (s.flat) { const [hx, hz, r, y] = s.flat, e = s.edge ?? r * 0.5; h = mix(h, y, EASE.smooth(clamp(1 - (Math.hypot(x - hx, z - hz) - r) / e))); }
      else if (s.flatBox) { const [hx, hz, bw, bd, y] = s.flatBox, e = s.edge ?? 5; const q = Math.hypot(Math.max(0, Math.abs(x - hx) - bw / 2), Math.max(0, Math.abs(z - hz) - bd / 2)); h = mix(h, y, EASE.smooth(clamp(1 - q / e))); }
      else if (s.path) {
        const r = polyDist(x, z, s.path), hw = (s.width || 3) / 2, k = EASE.smooth(clamp(1 - (r.d - hw) / (s.edge ?? 3)));
        if (k > 0) { const a = s.path[r.i - 1], b = s.path[r.i]; const y = a.length === 3 ? mix(a[1], b[1], r.t) : s.y; h = y === undefined ? h - (s.sink ?? 0.08) * k : mix(h, y, k); }
      } else if (s.ridge) { const r = polyDist(x, z, s.ridge), q = r.d / (s.width || 8); if (q < 1) h += s.height * (0.5 + 0.5 * Math.cos(q * Math.PI)); }
    }
    return def.fn ? def.fn(x, z, h) : h;
  };
  // Cache on a lattice for speed; the renderer should sample the same lattice or `exact`.
  const cell = def.cell || Math.max(0.5, Math.max(w, d) / 256), nx = Math.ceil(w / cell) + 1, nz = Math.ceil(d / cell) + 1;
  let cache = null;
  const bake = () => { if (!cache) { cache = new Float32Array(nx * nz); for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) cache[j * nx + i] = raw(x0 + i * cell, z0 + j * cell); } return cache; };
  const height = (x, z) => {
    const c = bake(), fx = clamp((x - x0) / cell, 0, nx - 1.001), fz = clamp((z - z0) / cell, 0, nz - 1.001);
    const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, k = j * nx + i;
    return mix(mix(c[k], c[k + 1], u), mix(c[k + nx], c[k + nx + 1], u), v);
  };
  const paths = shapes.filter(s => s.path);
  return {
    def, x0, z0, w, d, cell, nx, nz, exact: raw, height, bake,
    normal(x, z) { const e = cell, dx = height(x - e, z) - height(x + e, z), dz = height(x, z - e) - height(x, z + e), l = Math.hypot(dx, 2 * e, dz); return [dx / l, 2 * e / l, dz / l]; },
    // 0..1 closeness to any path, for painting and for keeping plants off it.
    onPath(x, z) { let k = 0; for (const s of paths) { const r = polyDist(x, z, s.path); k = Math.max(k, clamp(1 - (r.d - (s.width || 3) / 2) / (s.edge ?? 1.5))); } return k; },
    surface(x, z) { for (const s of paths) if (polyDist(x, z, s.path).d < (s.width || 3) / 2) return s.surface || 'dirt'; return def.surfaceAt?.(x, z) || def.surface || 'grass'; },
  };
}
const memo = new WeakMap();
export const terrainOf = def => { if (!def) return null; if (!memo.has(def)) memo.set(def, makeTerrain(def)); return memo.get(def); };
