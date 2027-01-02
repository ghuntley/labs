// Procedural downtown shared by the simulation (colliders) and the view (meshes).
import { rng } from '../../../core/util.js';

export const PITCH = 90, ROAD = 9, WALK = 6, N = 7;   // street spacing, half road width, sidewalk, blocks each way
export const HERO = 1;                                 // blocks within this ring are modelled in Blender

// Blocks are indexed (i, j); block (0, 0) spans x 15..75, z 15..75.
// Mostly dense mid-rise lots around a courtyard, with a scatter of broad towers near the centre.
export function cityPlan() {
  const r = rng(7760), out = [];
  const lot = (bx0, bz0, bx1, bz1, h, tall, far) => {
    const mat = tall ? r.pick(['fac2', 'fac3', 'fac1', 'fac3', 'fac2']) : r.pick(['fac1', 'fac3', 'fac4', 'fac1', 'fac4', 'fac1']);
    const tone = r.range(0.7, 1.05), w = bx1 - bx0, d = bz1 - bz0;
    out.push({ b: [bx0, 0, bz0, bx1, h, bz1], mat, tone, far });
    if (tall) {
      const k = Math.min(w, d) * r.range(0.1, 0.2), h2 = h + r.range(10, 30);
      out.push({ b: [bx0 + k, h, bz0 + k, bx1 - k, h2, bz1 - k], mat, tone, top: true, far });
      out.push({ b: [bx0 + k * 2, h2, bz0 + k * 2, bx1 - k * 2, h2 + r.range(4, 8), bz1 - k * 2], mat: 'plant', tone: 0.8, top: true, deco: true });
    } else if (!far) for (let n = r.int(2, 4); n > 0; n--) {
      const s = r.range(2.5, Math.min(7, w * 0.4)), t = r.range(2.5, Math.min(6, d * 0.4)), cx = r.range(bx0 + s, bx1 - s), cz = r.range(bz0 + t, bz1 - t);
      out.push({ b: [cx - s / 2, h, cz - t / 2, cx + s / 2, h + r.range(1.5, 4.5), cz + t / 2], mat: 'plant', tone: r.range(0.5, 1.3), top: true, deco: true });
    }
  };
  for (let i = -N; i < N; i++) for (let j = -N; j < N; j++) {
    if (i >= -HERO && i < HERO && j >= -HERO && j < HERO) continue;
    const x0 = i * PITCH + ROAD + WALK, z0 = j * PITCH + ROAD + WALK, S = PITCH - 2 * (ROAD + WALK);
    const d = Math.hypot(i + 0.5, j + 0.5), core = Math.max(0, 1 - d / 6.5), far = d > 5.5;
    const kind = r();
    const clear = i >= -4 && i <= 3 && j >= -4 && j <= 2;   // the rooftop leg of the course stays over mid-rise
    if (kind < 0.12 + core * 0.3 && !(clear && j < 1)) {
      // one tower on a podium
      const h = r.range(90, 130 + core * 90), m = r.range(6, 12);
      lot(x0, z0, x0 + S, z0 + S, r.range(14, 24), false, true);
      const mat = r.pick(['fac2', 'fac3', 'fac2', 'fac1']), tone = r.range(0.75, 1.05), k = r.range(4, 8), h2 = h + r.range(12, 36);
      out.push({ b: [x0 + m, 0, z0 + m, x0 + S - m, h, z0 + S - m], mat, tone, far });
      out.push({ b: [x0 + m + k, h, z0 + m + k, x0 + S - m - k, h2, z0 + S - m - k], mat, tone, top: true, far });
      out.push({ b: [x0 + S / 2 - 4, h2, z0 + S / 2 - 4, x0 + S / 2 + 4, h2 + 6, z0 + S / 2 + 4], mat: 'plant', tone: 0.8, top: true, deco: true });
      continue;
    }
    const H = () => (r() < 0.06 + core * 0.1 && !clear ? r.range(60, 95) : r.range(16, 34 + core * 30));
    // two rows of lots back to back, or a ring around a yard
    const flip = r() < 0.5, depth = kind < 0.7 ? S / 2 : r.range(18, 24);
    for (const side of [0, 1]) {
      let u = 0;
      while (u < S - 1) {
        let w = r.range(14, 30); if (S - u - w < 12) w = S - u;
        const h = H(), a0 = side ? S - depth : 0, a1 = a0 + depth - (depth === S / 2 ? 0.5 : 0);
        const [p0, q0, p1, q1] = flip ? [a0, u, a1, u + w] : [u, a0, u + w, a1];
        lot(x0 + p0 + 0.3, z0 + q0 + 0.3, x0 + p1 - 0.3, z0 + q1 - 0.3, h, h > 60 && w > 20 && depth > 20, far);
        u += w;
      }
      if (depth < S / 2) {
        const a0 = side ? S - depth : 0, [p0, q0, p1, q1] = flip ? [depth, a0, S - depth, a0 + depth] : [a0, depth, a0 + depth, S - depth];
        lot(x0 + p0 + 0.3, z0 + q0 + 0.3, x0 + p1 - 0.3, z0 + q1 - 0.3, H(), false, far);
      }
    }
  }
  return out;
}

// The four modelled towers around the origin, as [x0, y0, z0, x1, y1, z1].
export const HERO_BOXES = [[23, 0, 23, 81, 72, 81], [-81, 0, 15, -15, 62, 81], [15, 0, -81, 81, 112, -15], [-81, 0, -81, -15, 54, -15]];

// Highest roof within r of a point.
export function roofAt(boxes, x, z, r = 0) {
  let h = 0; for (const b of boxes) if (x > b[0] - r && x < b[3] + r && z > b[2] - r && z < b[5] + r && b[4] > h) h = b[4]; return h;
}
// Highest roof along a segment.
export function roofAlong(boxes, a, b, r = 10) {
  const n = Math.max(1, Math.ceil(Math.hypot(b[0] - a[0], b[2] - a[2]) / 6)); let h = 0;
  for (let i = 0; i <= n; i++) h = Math.max(h, roofAt(boxes, a[0] + (b[0] - a[0]) * i / n, a[2] + (b[2] - a[2]) * i / n, r));
  return h;
}
// A flight course: down the avenues between the towers, then out over the rooftops.
// Waypoints are [street i, street j, height]; a height of 0 means "clear of whatever is below".
export function course(plan) {
  const boxes = [...HERO_BOXES, ...plan.filter(p => !p.deco).map(p => p.b)];
  const way = [[0, 1, 40], [0, 2.5, 32], [0, 4, 45], [1.5, 4, 55], [3, 4, 70], [3, 2.5, 60], [3, 1, 80], [3, -1, 100], [2, -2.5, 0], [0, -3, 0], [-2, -2, 0], [-2.5, 0, 0], [-1.5, 1.5, 0]];
  const out = []; let prev = [0, 60, 0];
  for (const [i, j, h] of way) {
    const p = [i * PITCH, h, j * PITCH];
    if (!h) p[1] = Math.max(prev[1] + 15, roofAlong(boxes, prev, p, 25) + 30);
    out.push(p.map(Math.round)); prev = p;
  }
  return out;
}
