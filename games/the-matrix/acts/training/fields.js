// Layout of the fetus fields, shared by the flight in construct.js and the scenery in view/tr-fields.js. Pure JS.
import { rng } from './city.js';

export const Z0 = -100, LEN = 130;
// How far the pilot may stray from the centre line: [sideways, vertically].
export const SPAN = [2.6, 1.0];
export const ROW = 3.4, BED = 8, FOV = 60;
const sm = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

// The rows bend with the flight, so the lane between them stays open.
export const laneX = z => Math.sin((z - Z0) / LEN * 4.2) * 7;
// Low among the stalks, up over the open rows, then down beneath the last harvester.
export const laneY = u => 3.4 + 4.0 * sm(0.26, 0.5, u) - 1.6 * sm(0.74, 0.95, u);
export const fieldPath = u => { const z = Z0 + u * LEN; return [laneX(z), laneY(u), z]; };
export const uAt = z => (z - Z0) / LEN;
export const beside = (u, dx, y) => { const z = Z0 + u * LEN; return [laneX(z) + dx, y, z]; };

// The column whose sac opens the scene, and the middle of the child inside that sac.
export const HERO = beside(0.04, 4.4, 0);
export const HERO_SAC = [HERO[0] + 0.2, 3.3 - 0.72, HERO[2] - 1.5];
// Direction from that sac to the opening camera, and the turn that shows the child in profile.
export const HERO_VIEW = [-0.5, -0.866];
export const HERO_YAW = Math.atan2(HERO_VIEW[0], HERO_VIEW[1]) + 0.3;

// Harvesters: [u, sideways, height, yaw, scale]. The first two loom beside the lane; the last hangs over its end.
export const HARVESTERS = [[0.68, -14, 19, 2.3, 1.3], [0.92, 14, 18.5, -2.4, 1.35], [1.2, -2, 15.5, Math.PI + 0.3, 1.4]];
// Great feed arches stand off to the sides of the lane: [u, sideways].
export const ARCHES = [[0.5, 34], [0.85, -44], [1.4, 40]];
export const PUMPS = [[0.62, 24], [0.72, -28], [1.1, 30], [0.22, -26]];

// Look a little upward, so the machinery towers over the lane.
export const lookAhead = (p, u) => [p[0], p[1] + 1.3 - 1.9 * sm(0.28, 0.5, u) + 2.6 * sm(0.72, 1, u), p[2] + 6];

// Opening move: from arm's length at the sac, back and round onto the start of the lane.
export function opening(t) {
  const e = sm(0.12, 1, t), s = HERO_SAC, end = fieldPath(0), [vx, vz] = HERO_VIEW;
  const d0 = 1.45 + 0.3 * sm(0, 0.3, t);
  const a = [s[0] + vx * d0, s[1] + 0.08, s[2] + vz * d0], m = [s[0] + vx * 4.2, s[1] + 0.3, s[2] + vz * 4.2];
  const q = i => (1 - e) * (1 - e) * a[i] + 2 * e * (1 - e) * m[i] + e * e * end[i];
  const w = sm(0.5, 1, t), far = lookAhead(fieldPath(0.04), 0);
  return { pos: [q(0), q(1), q(2)], look: [0, 1, 2].map(i => s[i] + (far[i] - s[i]) * w), fov: 40 + (FOV - 40) * e };
}

// Scenery placements by prototype: {kind: [{p, yaw, s}]}.
export function scatter(detail = 2) {
  const r = rng(404), R = (a, b) => a + r() * (b - a), out = { colA: [], colB: [], bed: [], creep: [], arch: [], rack: [], pump: [], tender: [], litter: [] };
  const reach = [24, 36, 50, 64, 72][detail] ?? 72;
  const bend = z => Math.atan((laneX(z + 4) - laneX(z - 4)) / 8);
  const racks = [];
  for (let i = 0; i < 8; i++) {
    const u = 0.42 + i * 0.09, side = i % 2 ? 1 : -1, dx = side * (i % 3 === 0 ? 11 : 19 + R(0, 7));
    const p = beside(u, dx, 0); racks.push(p); out.rack.push({ p, yaw: bend(p[2]), s: R(0.9, 1.2) });
  }
  const pumps = PUMPS.map(([u, dx]) => beside(u, dx, 0));
  for (const p of pumps) out.pump.push({ p, yaw: R(0, 6), s: 1 });
  for (const [u, dx] of ARCHES) out.arch.push({ p: beside(u, dx, 0), yaw: R(-0.5, 0.5), s: R(1, 1.3) });
  const blocked = (x, z) => pumps.some(p => Math.hypot(p[0] - x, p[2] - z) < 9) || racks.some(p => Math.abs(p[0] - x) < 3 && Math.abs(p[2] - z) < 8);
  const nearHero = (x, z) => Math.hypot(x - HERO[0], z - HERO[2]) < 3.6 || (z < HERO[2] + 1 && z > Z0 - 6 && x > laneX(z) - 1 && x < HERO[0] + 3);

  const n = Math.floor(reach / ROW);
  for (let z = Z0 - 24; z < Z0 + LEN + 130; z += BED) {
    const u = uAt(z), cx = laneX(z), yaw = bend(z), thick = 1 - sm(0.24, 0.42, u), y = laneY(Math.max(0, u));
    const under = y - SPAN[1] >= 4.6;
    if (!under && u < 0.6) out.creep.push({ p: [cx, 0, z], yaw: yaw + ((z / BED) & 1 ? Math.PI : 0), s: 1 });
    for (let i = -n; i <= n; i++) {
      const dx = i * ROW, x = cx + dx, roll = r(), j1 = r(), j2 = r(), j3 = r();
      if (Math.abs(dx) > 28 && detail < 2 && (i & 1)) continue;
      if (blocked(x, z) || nearHero(x, z)) continue;
      const lane = Math.abs(dx) < SPAN[0] + 2.6;
      // Tall columns crowd the first stretch and thin out over the open rows.
      const tall = !lane && roll < 0.07 + thick * (Math.abs(dx) < 20 ? 0.8 : 0.3);
      if (tall) {
        for (let k = 0; k < (thick > 0.5 && Math.abs(dx) < 20 ? 2 : 1); k++) {
          const px = x + (j1 - 0.5) * 1.2 + k * 0.8 * Math.sign(dx), pz = z + (k ? 2 : -2) + (j2 - 0.5) * 2;
          if (nearHero(px, pz) || Math.abs(px - laneX(pz)) < SPAN[0] + 2.6) continue;
          out[(j3 + k * 0.5) % 1 < 0.5 ? 'colA' : 'colB'].push({ p: [px, -0.2, pz], yaw: j1 * 6.28 + k * 2, s: 0.8 + j2 * 0.5 });
        }
        continue;
      }
      if (lane) {
        // Under the lane only where the flight has climbed clear of the stalks.
        if (under) out.bed.push({ p: [x, -0.3, z], yaw, s: [1, 0.85, 1] });
        continue;
      }
      out.bed.push({ p: [x, -0.1, z], yaw: yaw + (j3 < 0.5 ? Math.PI : 0), s: [1, 0.9 + j1 * 0.35, 1] });
    }
  }
  for (let i = 0; i < 8; i++) { const u = 0.08 + i * 0.045, side = i % 2 ? 1 : -1; out.tender.push({ p: beside(u, side * R(5.2, 7.5), R(2.5, 6.5)), yaw: -side * 1.57 + R(-0.6, 0.6), s: R(0.9, 1.3) }); }
  out.tender[0] = { p: [laneX(HERO[2] + 4) + 4.6, 5.2, HERO[2] + 4], yaw: 2.6, s: 1 };
  // Low litter between the rows beside the lane, on a stream of its own.
  const q = rng(977), count = [0, 40, 90, 140, 180][detail] ?? 180;
  for (let i = 0; i < count; i++) {
    const z = Z0 - 10 + q() * (LEN + 30), row = Math.floor(q() * 7) - 3, x = laneX(z) + (row + 0.5) * ROW + (q() - 0.5) * 0.8, yaw = q() * 6.28, s = 0.6 + q() * 0.6;
    if (!blocked(x, z) && Math.hypot(x - HERO[0], z - HERO[2]) > 2.5) out.litter.push({ p: [x, 0, z], yaw, s });
  }
  return out;
}
