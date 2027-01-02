// Procedural downtown shared by the simulation (colliders) and the view (meshes).
import { rng } from '../../../core/util.js';

export const PITCH = 90, ROAD = 9, WALK = 6, N = 7;   // street spacing, half road width, sidewalk, blocks each way
export const HERO = 1;                                 // blocks within this ring are modelled in Blender

// Blocks are indexed (i, j); block (0, 0) spans x 15..75, z 15..75.
export function cityPlan() {
  const r = rng(7760), out = [];
  for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
    if (i >= -HERO && i < HERO && j >= -HERO && j < HERO) continue;
    const x0 = i * PITCH + ROAD + WALK, z0 = j * PITCH + ROAD + WALK, S = PITCH - 2 * (ROAD + WALK);
    const d = Math.hypot(i + 0.5, j + 0.5), core = Math.max(0, 1 - d / 7);
    const split = r.int(0, 4), lots = split === 0 ? [[0, 0, 1, 1]] : split === 1 ? [[0, 0, .5, 1], [.5, 0, 1, 1]] : split === 2 ? [[0, 0, 1, .5], [0, .5, 1, 1]] : split === 3 ? [[0, 0, .5, .5], [.5, 0, 1, .5], [0, .5, .5, 1], [.5, .5, 1, 1]] : [[0, 0, .34, 1], [.34, 0, .67, 1], [.67, 0, 1, 1]];
    for (const [a, b, c, e] of lots) {
      const tall = r() < (split === 0 ? 0.6 : 0.08 + core * 0.16);
      const h = tall ? r.range(80, 120 + core * 120) : r.range(16, 36 + core * 40);
      const inset = tall ? r.range(3, 8) : r.range(0, 1.5);
      const bx0 = x0 + a * S + inset, bz0 = z0 + b * S + inset, bx1 = x0 + c * S - inset, bz1 = z0 + e * S - inset;
      const mat = tall ? r.pick(['fac2', 'fac3', 'fac1', 'fac3']) : r.pick(['fac1', 'fac3', 'fac4', 'fac1', 'fac4']);
      const tone = r.range(0.72, 1.0);
      out.push({ b: [bx0, 0, bz0, bx1, h, bz1], mat, tone });
      if (tall) { const k = Math.min(bx1 - bx0, bz1 - bz0) * r.range(0.12, 0.22), h2 = h + r.range(12, 40); out.push({ b: [bx0 + k, h, bz0 + k, bx1 - k, h2, bz1 - k], mat, tone, top: true }); }
      else for (let n = r.int(1, 2); n > 0; n--) { const w = r.range(4, 9), cx = r.range(bx0 + 6, Math.max(bx0 + 6, bx1 - 6)), cz = r.range(bz0 + 6, Math.max(bz0 + 6, bz1 - 6)); out.push({ b: [cx - w / 2, h, cz - w / 2, cx + w / 2, h + r.range(2.5, 5), cz + w / 2], mat: 'fac3', tone: 0.75, top: true }); }
    }
  }
  return out;
}
