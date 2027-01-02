// Where the pedestrians around the downtown crossing walk. Shared by the view and its tests.
import { ROAD } from './city-plan.js';
import { rng } from '../../../core/util.js';

export const KERB = 0.15, BOOTH = [17.5, 17.5], SPOT = [14.2, 14.2];
export const ground = (x, z) => (Math.abs(x) < ROAD || Math.abs(z) < ROAD ? 0.01 : KERB);

// Sideways step that carries a walker around a round patch. (dx, dz) is the walker relative to the
// patch centre and (ux, uz) the lane direction. Walkers keep their order across the lane.
export function detour(dx, dz, ux, uz, r) {
  const reach = r * 2.6, band = r * 2.2, along = Math.abs(dx * ux + dz * uz);
  if (along >= reach) return 0;
  const side = -dx * uz + dz * ux, a = Math.abs(side);
  if (a >= band) return 0;
  const want = r + a * (1 - r / band), t = Math.min(1, Math.max(0, (along - r * 0.5) / (reach - r * 0.5))), e = 1 - t * t * (3 - 2 * t);
  return (side < 0 ? -1 : 1) * (want - a) * e;
}

// Carry a walker around several patches [[x, z, r], ...]. Returns the offset [ox, oz].
export function around(x, z, ux, uz, list, out = [0, 0]) {
  out[0] = out[1] = 0;
  for (let pass = 0; pass < 2; pass++) for (const B of list) {
    const s = detour(x + out[0] - B[0], z + out[1] - B[1], ux, uz, B[2]); out[0] -= uz * s; out[1] += ux * s;
  }
  return out;
}
// Is (x, z) inside the wedge between a camera and its subject? W: [cx, cz, tx, tz, half width at the subject].
export function inWedge(W, x, z, pad = 0) {
  const dx = W[2] - W[0], dz = W[3] - W[1], l = Math.hypot(dx, dz) || 1, rx = x - W[0], rz = z - W[1];
  const t = (rx * dx + rz * dz) / l, s = Math.abs(rx * dz - rz * dx) / l;
  return t > -1.5 && t < l + pad && s < 0.8 + (W[4] - 0.8) * Math.max(0, t / l);
}

// Patches people always walk around: the booth and the trees on the plaza.
export const BLOCKS = [[BOOTH[0], BOOTH[1], 1.3], [19, 30, 1.3], [30, 19, 1.3], [19, 42, 1.3], [42, 19, 1.3], [36, 12.5, 1.9]];

export function lanes() {
  const L = [], add = (x0, z0, x1, z1, w, n, o = {}) => L.push({ a: [x0, KERB, z0], b: [x1, KERB, z1], w, n, ...o });
  const thru = { wrap: true, even: true }, near = { even: true, keep: 0.6 };
  // streams that run the length of both avenues and over the crossings
  for (const [c, n] of [[11.2, 36], [13.2, 36], [-11.8, 28], [-13.4, 22]]) { add(c, -78, c, 78, 1.6, n, thru); add(-78, c, 78, c, 1.6, n, thru); }
  // the busy corner around the booth
  add(11.5, 10, 12.5, 46, 2.6, 22, near); add(10, 11.8, 46, 11.2, 1.8, 20, near);
  add(15.2, 11, 16.2, 48, 2.2, 20, near); add(11, 15.6, 48, 16.2, 2.2, 20, near);
  add(10.5, 24, 24, 10.5, 3, 14, near); add(11, 32, 21, 14, 2.4, 10, near); add(32, 11, 14, 21, 2.4, 10, near);
  add(21, 24, 21, 70, 1.2, 14); add(24, 21, 70, 21, 1.2, 14);
  add(16.5, 44, 16.5, 76, 3, 12); add(44, 16.5, 76, 16.5, 3, 12);
  // crossings at the corner
  add(-10, 12.2, 10, 12.2, 3.2, 16, near); add(12.2, -10, 12.2, 10, 3.2, 16, near);
  add(-10, -12.4, 10, -12.4, 3, 10); add(-12.4, -10, -12.4, 10, 3, 10);
  // the far pavements nearest the crossing
  add(-12.6, 14, -12.6, 50, 2, 16); add(-14, 12.6, -50, 12.6, 2, 12); add(12.6, -14, 12.6, -50, 2, 12); add(14, -12.6, 50, -12.6, 2, 16);
  add(-12.6, -14, -12.6, -50, 2, 10); add(-14, -12.6, -50, -12.6, 2, 10);
  // people waiting at the kerb and chatting by the shops
  add(9.6, 14.5, 9.6, 18, 0.4, 4, { still: true, yaw: -Math.PI / 2 }); add(14.5, 9.6, 19, 9.6, 0.4, 5, { still: true, yaw: Math.PI });
  add(-9.6, 10.5, -9.6, 14, 0.6, 6, { still: true, yaw: Math.PI / 2 }); add(10.5, -9.6, 14, -9.6, 0.6, 6, { still: true, yaw: 0 });
  add(34.8, 11, 37.2, 11, 0.3, 3, { still: true, yaw: 0 });
  add(21.6, 27, 21.6, 27.8, 0.1, 1, { still: true, yaw: 0, clip: 'talk', keep: 1 }); add(21.7, 28.2, 21.7, 28.4, 0.1, 1, { still: true, yaw: Math.PI, keep: 1 });
  add(27, 21.6, 27.2, 21.6, 0.1, 1, { still: true, yaw: Math.PI / 2, clip: 'talk', keep: 1 }); add(28.2, 21.7, 28.4, 21.7, 0.1, 1, { still: true, yaw: -Math.PI / 2, keep: 1 });

  // Extra walkers behind Neo for the shots that look past him toward the podium.
  const back = (group, yaw, rows, n, half = 14) => {
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    for (const d of rows) {
      const cx = SPOT[0] + fx * d, cz = SPOT[1] + fz * d;
      // each row stops short of the podium, whose corner is at (23, 23)
      const end = s => { let t = 0; while (t < half) { const x = cx + fz * s * (t + 0.5), z = cz - fx * s * (t + 0.5); if (x > 21.5 && z > 21.5) break; t += 0.5; } return t; };
      const t0 = end(-1), t1 = end(1), len = t0 + t1; if (len < 6) continue;
      add(cx - fz * t0, cz + fx * t0, cx + fz * t1, cz - fx * t1, 1.1, Math.round(n * len / (2 * half)), { only: group, even: true, wrap: len > 2 * half - 1, keep: 0.6, pace: 0.85 });
    }
  };
  back('face', FACE, [3.2, 4.2, 5.2, 6.3, 7.4, 8.4], 18);
  // Onlookers gathered loosely around the spot Neo takes off from, open toward the camera.
  const r = rng(77), put = [];
  for (let i = 0; i < 400 && put.length < 70; i++) {
    const a = RISE + r.range(-2.1, 2.1), d = 4.4 + 8 * r() ** 1.3, x = SPOT[0] + Math.sin(a) * d, z = SPOT[1] + Math.cos(a) * d;
    if ((x > 21.8 && z > 21.8) || Math.hypot(x - BOOTH[0], z - BOOTH[1]) < 1.5 || put.some(p => Math.hypot(p[0] - x, p[1] - z) < 0.85)) continue;
    put.push([x, z]); add(x, z, x + 0.01, z, 0, 1, { only: 'rise', still: true, yaw: a + Math.PI, keep: 1, free: true, rank: put.length / 70 });
  }
  return L;
}
// Directions the close-up and the take-off shot look in, measured from Neo.
export const FACE = 0.5, RISE = 0.6;
