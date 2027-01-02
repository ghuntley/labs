// Deterministic pedestrian flow for the Agent training program. Pure simulation; the view draws it.
import { rng } from '../../core/util.js';
import { TUNE } from './tuning.js';

const clampX = x => Math.max(-6.5, Math.min(6.5, x));
export function makeCrowd(n = TUNE.crowdCount, seed = 7, z0 = -70, z1 = 70) {
  const r = rng(seed), list = [];
  // Loose lanes with gaps between clusters, so there is always a way through.
  // Each lane keeps its own pace and bunching; some walkers come in pairs.
  const rows = Math.ceil(n / 11), L = z1 - z0, lanes = Array.from({ length: 11 }, (_, l) => ({ v: TUNE.crowdSpeedMps * r.range(0.8, 1.25), off: r(), bunch: r() * 6.28, dir: l === 1 || l === 6 || l === 9 ? 1 : -1 }));
  for (let i = 0; i < n; i++) {
    const lane = i % 11, row = Math.floor(i / 11), ln = lanes[lane];
    let u = (row + ln.off + r.range(-0.35, 0.35)) / rows; u += Math.sin(u * 12.566 + ln.bunch) * 0.03;
    const prev = list[i - 11], pair = prev && r() < 0.12;
    const z = pair ? prev.z + r.range(-0.2, 0.2) : z0 + L * (((u % 1) + 1) % 1);
    const x = pair ? clampX(prev.x + (prev.x > 0 ? -0.7 : 0.7)) : clampX(-6 + lane * 1.2 + r.range(-0.5, 0.5));
    list.push({ x, z, v: pair ? prev.v : ln.v * r.range(0.97, 1.03), ph: r() * 6.28, k: r(), dir: ln.dir, hit: 0, yaw: 0, sway: r.range(0, 0.25), sw: r.range(0.3, 0.8) });
  }
  return { list, z0, z1, frozen: false, t: 0 };
}

// Advance the crowd. `avoid` are points pedestrians steer around; `wrapAt` recentres the flow on the player.
export function stepCrowd(C, dt, avoid = [], wrapAt = null, span = TUNE.crowdSpanM) {
  if (C.frozen) return;
  C.t += dt;
  for (const p of C.list) {
    p.z += p.dir * p.v * dt; p.ph += dt * p.v * 4; if (p.hit > 0) p.hit -= dt;
    let steer = 0;
    for (const a of avoid) {
      const dz = (p.z - a[2]) * -p.dir, dx = p.x - a[0], w = a[3] ?? 1.1;
      if (dz > -0.5 && dz < 3 && Math.abs(dx) < w) steer += (dx >= 0 ? 1 : -1) * 1.6;
    }
    const drift = steer ? 0 : Math.sin(C.t * (p.sw || 0) + p.k * 40) * (p.sway || 0);
    p.x += (steer + drift) * dt; p.yaw += ((steer ? Math.sign(steer) * 0.3 * p.dir : drift * 0.6 * p.dir) - p.yaw) * Math.min(1, dt * 6);
    p.x = clampX(p.x);
    if (wrapAt !== null) { const L = span * 2; if (p.z < wrapAt - span || p.z > wrapAt + span) p.z = wrapAt - span + ((((p.z - wrapAt + span) % L) + L) % L); }
    else if (p.z < C.z0) p.z = C.z1; else if (p.z > C.z1) p.z = C.z0;
  }
}

export function touching(C, pos, r = TUNE.crowdBumpM) {
  for (const p of C.list) if (p.hit <= 0 && Math.abs(p.z - pos[2]) < r && Math.hypot(p.x - pos[0], p.z - pos[2]) < r) return p;
  return null;
}

// Clear a disc, e.g. around the actors in the frozen tableau.
export function clearAround(C, x, z, r) {
  for (const p of C.list) { const d = Math.hypot(p.x - x, p.z - z); if (d < r) { const k = r / (d || 1); p.x = clampX(x + (p.x - x || 0.1) * k); p.z = z + (p.z - z) * k; } }
}

// Scenery walkers that thicken the crowd on screen. They take no part in play: each one flows
// around the people in `avoid` ([x, y, z, halfWidth]) and drifts back to its own lane afterwards.
export function makeThrong(n, seed, span) {
  const C = makeCrowd(n, seed, -span, span); C.span = span;
  for (const p of C.list) { p.home = p.x; p.side = 0; p.dir0 = p.dir; p.off = false; }
  return C;
}
export function stepThrong(C, dt, avoid, wrapAt, snap = false) {
  const L = C.span * 2, ease = snap ? 1 : Math.min(1, dt * 3);
  for (const p of C.list) {
    p.z += p.dir * p.v * dt; p.ph += dt * p.v * 4;
    let fresh = snap;
    if (p.z < wrapAt - C.span || p.z > wrapAt + C.span) { p.z = wrapAt - C.span + ((((p.z - wrapAt + C.span) % L) + L) % L); fresh = true; p.x = p.home; }
    let want = p.home, near = false;
    for (const a of avoid) {
      const dz = Math.abs(p.z - a[2]), w = a[3]; if (dz > 6) continue;
      const dx = want - a[0]; if (Math.abs(dx) >= w) continue;
      near = true; if (!p.side || fresh) p.side = Math.abs(a[0]) > 5 ? -Math.sign(a[0]) : dx >= 0 ? 1 : -1;
      // Open up early and close again behind, so the parting reads as a natural gap.
      const k = dz < 2 ? 1 : 1 - (dz - 2) / 4, edge = a[0] + p.side * (w + p.k * 0.5);
      want += (edge - want) * k * k * (3 - 2 * k);
    }
    if (!near) p.side = 0;
    const x0 = p.x; p.x = clampX(p.x + (want - p.x) * (fresh ? 1 : ease));
    if (dt > 0) p.yaw += (Math.max(-0.4, Math.min(0.4, (p.x - x0) / dt * 0.3 * p.dir)) - p.yaw) * Math.min(1, dt * 6);
  }
}

// A packed, frozen crowd around `z`, thinned toward the ends. `open` lists clearings [x0, z0, x1, z1, halfWidth].
export function packThrong(C, from, open, z = 20) {
  const r = rng(23), taken = from.map(p => [p.x, p.z]);
  for (const p of C.list) {
    p.off = true;
    for (let i = 0; i < 12; i++) {
      const x = r.range(-7.3, 7.3), u = r.range(-1, 1), zz = z + Math.sign(u) * Math.abs(u) ** 1.5 * C.span;
      if (open.some(o => inCorridor(o, x, zz, 0.4 * r())) || taken.some(t => Math.abs(t[1] - zz) < 0.75 && Math.abs(t[0] - x) < 0.75)) continue;
      p.x = x; p.z = zz; p.yaw = r.range(-0.25, 0.25); p.dir = r() < 0.8 ? -1 : 1; p.off = false; taken.push([x, zz]); break;
    }
  }
}
// Whether (x, z) lies inside a corridor [x0, z0, x1, z1, halfWidth].
export function inCorridor([x0, z0, x1, z1, w], x, z, pad = 0) {
  const dx = x1 - x0, dz = z1 - z0, t = Math.max(0, Math.min(1, ((x - x0) * dx + (z - z0) * dz) / (dx * dx + dz * dz || 1)));
  return Math.hypot(x - x0 - dx * t, z - z0 - dz * t) < w + pad;
}
