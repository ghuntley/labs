// Walking with weight: captured gaits blended by speed, and people who set off, turn and
// slow to a stop instead of sliding between points.
import { clamp, damp, dampAngle, approach, wrapAngle } from '../../../core/util.js';
import { T } from '../../../core/tuning.js';

export const GAITS = ['stroll', 'amble', 'stride', 'brisk'];

// The gaits open to one body, slowest first.
export function gaits(C, female) {
  const f = female ? 'F' : '', l = GAITS.map(g => C[g + f]).filter(Boolean).sort((a, b) => a.v - b.v);
  return l.filter((c, i) => !i || c.v > l[i - 1].v * 1.08);
}

// -> [a, b, k]: blend a toward b by k at speed v (in hip heights per second)
export function pickGait(list, jog, v) {
  const top = list[list.length - 1];
  if (v >= top.v) return [top, jog, clamp((v - top.v * 1.25) / (jog.v * 0.85 - top.v * 1.25), 0, 1)];
  if (v <= list[0].v) return [list[0], list[0], 0];
  let i = 0; while (list[i + 1].v < v) i++;
  return [list[i], list[i + 1], (v - list[i].v) / (list[i + 1].v - list[i].v)];
}

// The surface underfoot: the ground, or a kerb or platform laid a step above it.
export function footing(S, x, z) {
  const g = S.height(x, z); if (!S.floorAt || S.swim) return g;
  const f = S.floorAt(x, z); return f > g && f - g < 0.3 ? f : g;
}

// Advance `a` along a.goto. Returns true on arrival. `block` is someone to give way to.
export function stride(a, dt, top, ground, block) {
  let q = a.goto[0];
  if (!q) { a.goto = null; a.speed = a.pace = 0; return true; }
  let dx = q.x - a.x, dz = q.z - a.z, d = Math.hypot(dx, dz);
  const last = a.goto.length === 1;
  if (d < (last ? 0.08 : 0.45)) {
    a.goto.shift();
    if (!a.goto.length) { a.goto = null; a.speed = a.pace = 0; return true; }
    q = a.goto[0]; dx = q.x - a.x; dz = q.z - a.z; d = Math.hypot(dx, dz);
  }
  let left = d; for (let i = 1; i < a.goto.length; i++) left += Math.hypot(a.goto[i].x - a.goto[i - 1].x, a.goto[i].z - a.goto[i - 1].z);
  const want = Math.atan2(dx, dz), err = Math.abs(wrapAngle(want - a.yaw));
  // slow for sharp turns and for the last steps
  let v = Math.min(top, Math.sqrt(2 * T.walkBrakeMps2 * left) + 0.25) * clamp(1.3 - err, 0.15, 1);
  if (block) {
    const bx = block.x - a.x, bz = block.z - a.z, bd = Math.hypot(bx, bz);
    if (bd < 1.6 && (bx * dx + bz * dz) / (bd * d + 1e-6) > 0.6 && (a.yieldT = (a.yieldT || 0) + dt) < 3) v *= clamp((bd - 0.8) / 0.8, 0, 1);
    else if (bd > 2.5) a.yieldT = 0;
  }
  const p = a.pace || 0; a.pace = approach(p, v, (v > p ? T.walkAccelMps2 : T.walkBrakeMps2 * 1.5) * dt);
  const was = a.yaw; a.yaw = dampAngle(a.yaw, want, T.walkTurnPerS, dt);
  if (dt > 0) a.bank = damp(a.bank || 0, clamp(-wrapAngle(a.yaw - was) / dt * a.pace * 0.02, -0.08, 0.08), 6, dt);
  const k = Math.min(d, a.pace * dt);
  if (d > 1e-4) { a.x += dx / d * k; a.z += dz / d * k; }
  a.y = damp(a.y, ground(a.x, a.z), 14, dt); a.speed = a.pace; a.lookT = 0; a.lookPT = 0;
  return false;
}
