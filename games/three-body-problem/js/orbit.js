// Gravity between a handful of bodies in a plane. Small, fixed steps keep it the same on every machine.
import { rng } from './util.js';

export const STEP = 1 / 240;

export function system(bodies, soft = 0.04) {
  const S = { b: bodies.map(b => ({ vx: 0, vy: 0, m: 1, trail: [], ...b })), soft, t: 0, n: 0 };
  // take out any drift of the whole
  let M = 0, px = 0, py = 0, cx = 0, cy = 0;
  for (const b of S.b) { M += b.m; px += b.m * b.vx; py += b.m * b.vy; cx += b.m * b.x; cy += b.m * b.y; }
  for (const b of S.b) { b.vx -= px / M; b.vy -= py / M; b.x -= cx / M; b.y -= cy / M; }
  accel(S); return S;
}
function accel(S) {
  const B = S.b, e = S.soft * S.soft;
  for (const b of B) { b.ax = 0; b.ay = 0; }
  for (let i = 0; i < B.length; i++) for (let j = i + 1; j < B.length; j++) {
    const a = B[i], b = B[j], dx = b.x - a.x, dy = b.y - a.y, r2 = dx * dx + dy * dy + e, k = 1 / (r2 * Math.sqrt(r2));
    a.ax += dx * k * b.m; a.ay += dy * k * b.m; b.ax -= dx * k * a.m; b.ay -= dy * k * a.m;
  }
}
// Velocity Verlet.
export function advance(S, dt, keep = 260) {
  S.acc = (S.acc || 0) + dt;
  while (S.acc >= STEP) {
    S.acc -= STEP; S.t += STEP; S.n++;
    for (const b of S.b) { b.vx += b.ax * STEP / 2; b.vy += b.ay * STEP / 2; b.x += b.vx * STEP; b.y += b.vy * STEP; }
    accel(S);
    for (const b of S.b) { b.vx += b.ax * STEP / 2; b.vy += b.ay * STEP / 2; }
    if (keep && S.n % 4 === 0) for (const b of S.b) { b.trail.push(b.x, b.y); if (b.trail.length > keep * 2) b.trail.splice(0, 2); }
  }
  return S;
}
export const clone = S => system(S.b.map(({ x, y, vx, vy, m, kind }) => ({ x, y, vx, vy, m, kind })), S.soft);
export const spread = S => Math.max(...S.b.filter(b => b.m > 0.01).map(b => Math.hypot(b.x, b.y)));

// Two suns circling one another.
export function pair(d = 0.45, m = 1) { const v = Math.sqrt(m / (4 * d)); return system([{ x: -d, y: 0, vy: -v, m }, { x: d, y: 0, vy: v, m }]); }
// The figure of eight, the one famous dance three equal suns can keep.
export function eight(k = 0.8) {
  const x = 0.97000436, y = -0.24308753, vx = 0.466203685, vy = 0.43236573, s = 1 / Math.sqrt(k);
  return system([{ x: x * k, y: y * k, vx: vx * s, vy: vy * s }, { x: -x * k, y: -y * k, vx: vx * s, vy: vy * s }, { x: 0, y: 0, vx: -2 * vx * s, vy: -2 * vy * s }], 0.001);
}
// Three suns set down at the given places, with a light planet among them.
export function trio(pts, seed = 1, planet = true) {
  const R = rng(seed), cx = pts.reduce((s, p) => s + p[0], 0) / pts.length, cy = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const B = pts.map(([x, y], i) => {
    const dx = x - cx, dy = y - cy, d = Math.max(0.25, Math.hypot(dx, dy)), v = Math.sqrt(1.2 / d) * R.range(0.55, 0.8);
    const ux = dx / (Math.hypot(dx, dy) || 1), uy = dy / (Math.hypot(dx, dy) || 1);
    return { x: cx + ux * d, y: cy + uy * d, vx: -uy * v, vy: ux * v, m: [1, 0.9, 0.8][i % 3] };
  });
  if (planet) { const h = B[0], r = 0.16, v = Math.sqrt(h.m / r) * 0.95; B.push({ x: h.x + r, y: h.y, vx: h.vx, vy: h.vy + v, m: 1e-4, kind: 'planet' }); }
  return system(B, 0.05);
}
export function randomTrio(seed, planet = false) {
  const R = rng(seed), a0 = R() * 6.28;
  return trio([0, 1, 2].map(i => { const a = a0 + i * 2.09 + R.range(-0.5, 0.5), r = R.range(0.35, 0.7); return [Math.cos(a) * r, Math.sin(a) * r]; }), seed, planet);
}
// How long before one sun is thrown clear.
export function lifetime(S, max = 12) {
  const C = clone(S); while (C.t < max) { advance(C, 0.25, 0); if (spread(C) > 2.2) return C.t; }
  return max;
}
