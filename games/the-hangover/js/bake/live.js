// What the renderer's own solver would have given a place, so that baked light keeps the exposure
// its builder chose. Pure; runs in Node.
import { solve, sample } from '../render/bounce.js';

// X: { def, place, indoor, lamps: [{p,c,r,d,cos,cosIn}], extra, sun, sunVis, ground, budget }
// -> { at(p) -> [open, r, g, b] } with bounce already scaled as the renderer applies it.
export function liveLight(X) {
  const P = X.place, def = X.def || {};
  const n = X.lamps.length, over = n > X.budget;
  const lamps = X.lamps.map(l => ({ ...l, spill: over ? 0.25 * (1 - X.budget / n) + 0.1 : 0 }));
  let lo, hi;
  if (X.indoor) { lo = [P.x0, P.floor, P.z0]; hi = [P.x1, P.ceil, P.z1]; }
  else {
    const m = def.marks?.start || Object.values(def.marks || {})[0] || [(P.x0 + P.x1) / 2, 0, (P.z0 + P.z1) / 2], R2 = 45;
    const c = (v, a, b) => Math.min(b, Math.max(a, v));
    const cx = P.x1 - P.x0 > 90 ? c(m[0], P.x0 + R2, P.x1 - R2) : 0, cz = P.z1 - P.z0 > 90 ? c(m[2], P.z0 + R2, P.z1 - R2) : 0;
    lo = [P.x1 - P.x0 > 90 ? cx - R2 : P.x0, P.floor, P.z1 - P.z0 > 90 ? cz - R2 : P.z0];
    hi = [P.x1 - P.x0 > 90 ? cx + R2 : P.x1, P.floor + 10, P.z1 - P.z0 > 90 ? cz + R2 : P.z1];
  }
  const gain = 0.8 * (X.bounce ?? 1), fl = X.floor ?? 0.4;
  const none = (P.long && !X.indoor) || (!X.indoor && !(def.solids || []).some(s => !s.ghost) && !lamps.length && !X.extra.length);
  if (none) return { up: 1, at: () => [1, 0, 0, 0] };
  const v = solve({ lo, hi, solids: def.solids, floor: P.floor, ceil: P.ceil, indoor: X.indoor, lamps, extra: X.extra, sun: X.sun, sunVis: X.sunVis,
    albedo: P.albedo, floorAlbedo: P.floorAlbedo || (X.indoor ? P.albedo : X.ground), spacing: X.indoor ? 1.2 : 3, cap: 500, rays: 13, multi: X.multi });
  return { up: 0.45, at: p => { const s = sample(v, p[0], p[1], p[2]); return [fl + (1 - fl) * s[3], s[0] * gain, s[1] * gain, s[2] * gain]; } };
}
