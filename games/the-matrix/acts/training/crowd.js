// Deterministic pedestrian flow for the Agent training program. Pure simulation; the view draws it.
import { rng } from '../../core/util.js';
import { TUNE } from './tuning.js';

export function makeCrowd(n = TUNE.crowdCount, seed = 7, z0 = -70, z1 = 70) {
  const r = rng(seed), list = [];
  for (let i = 0; i < n; i++) {
    const lane = i % 9;
    list.push({ x: -6 + lane * 1.5 + r.range(-0.4, 0.4), z: z0 + (z1 - z0) * ((i * 0.618034) % 1), v: TUNE.crowdSpeedMps * r.range(0.8, 1.25), ph: r() * 6.28, k: r(), dir: r() < 0.85 ? -1 : 1, hit: 0 });
  }
  return { list, z0, z1, frozen: false, t: 0 };
}

// Advance the crowd. `avoid` are points pedestrians steer around; `wrapAt` recentres the flow on the player.
export function stepCrowd(C, dt, avoid = [], wrapAt = null, span = 45) {
  if (C.frozen) return;
  C.t += dt;
  for (const p of C.list) {
    p.z += p.dir * p.v * dt; p.ph += dt * p.v * 4; if (p.hit > 0) p.hit -= dt;
    for (const a of avoid) {
      const dz = (p.z - a[2]) * -p.dir, dx = p.x - a[0];
      if (dz > -0.5 && dz < 3 && Math.abs(dx) < 1.1) p.x += (dx >= 0 ? 1 : -1) * dt * 1.6;
    }
    p.x = Math.max(-6.8, Math.min(6.8, p.x));
    if (wrapAt !== null) { if (p.z < wrapAt - span) p.z += span * 2; else if (p.z > wrapAt + span) p.z -= span * 2; }
    else if (p.z < C.z0) p.z = C.z1; else if (p.z > C.z1) p.z = C.z0;
  }
}

export function touching(C, pos, r = TUNE.crowdBumpM) {
  for (const p of C.list) if (p.hit <= 0 && Math.abs(p.z - pos[2]) < r && Math.hypot(p.x - pos[0], p.z - pos[2]) < r) return p;
  return null;
}

// Clear a disc, e.g. around the actors in the frozen tableau.
export function clearAround(C, x, z, r) {
  for (const p of C.list) { const d = Math.hypot(p.x - x, p.z - z); if (d < r) { const k = r / (d || 1); p.x = Math.max(-6.8, Math.min(6.8, x + (p.x - x || 0.1) * k)); p.z = z + (p.z - z) * k; } }
}
