// Turning intentions into throws: quantised launch parameters, aiming at a board, and choosing a line for a leave.
import { LANE, SPOTS, SPEC } from './lane.js';
import { trace } from './physics.js';
import { cl } from './dmath.js';

// Wire and table form: [x mm, angle in 0.1 mrad, speed cm/s, rpm, axis rotation deg].
export const LIMITS = [[-480, 480], [-900, 900], [450, 1150], [0, 600], [-90, 90]];
const SCALE = [1000, 10000, 100, 1, 1];
export const pack = L => [L.x, L.a, L.v, L.rev, L.rot].map((v, i) => cl(Math.round((Number.isFinite(v) ? v : 0) * SCALE[i]), LIMITS[i][0], LIMITS[i][1]) + 0);
export const unpack = q => ({ x: q[0] / 1000, a: q[1] / 10000, v: q[2] / 100, rev: q[3], rot: q[4], tilt: 12 });
export const quant = L => unpack(pack(L));

// Finds the launch angle that brings the ball to `target` at distance `at`.
export function aimAt(target, L, at = LANE.length) {
  let T = solve(target, L, at);
  // too much shape for this line: take some off until it fits on the lane
  for (let i = 0; i < 6; i++) {
    const r = trace(T, { to: at });
    if (!r.gutter && Math.abs(r.x - target) < 0.01) break;
    if (!T.rot) break;
    T = solve(target, { ...T, rot: T.rot * 0.8 }, at);
  }
  return T;
}
function solve(target, L, at) {
  const T = { x: 0, a: 0, v: 8, rev: 300, rot: 45, tilt: 12, ...L };
  const miss = a => { const r = trace({ ...T, a }, { to: at }); return r.gutter ? r.gutter * (1 + (at - r.gut) * 0.05) + r.x - target : r.x - target; };
  // bracket, then close in by false position
  let lo = -0.09, hi = 0.09, a = cl((target - T.x) / at, lo, hi), e = miss(a), elo = NaN, ehi = NaN;
  for (let i = 0; i < 6 && Math.abs(e) > 0.0005; i++) {
    if (e > 0) { hi = a; ehi = e; } else { lo = a; elo = e; }
    const n = a - e / at; if (n <= lo || n >= hi) break; a = n; e = miss(a);
  }
  if (Math.abs(e) <= 0.0005) return { ...T, a };
  if (e > 0) { hi = a; ehi = e; } else { lo = a; elo = e; }
  if (Number.isNaN(elo)) elo = miss(lo); if (Number.isNaN(ehi)) ehi = miss(hi);
  if (elo > 0) return { ...T, a: lo }; if (ehi < 0) return { ...T, a: hi };
  for (let i = 0; i < 24; i++) {
    a = i % 3 === 2 ? (lo + hi) / 2 : cl(lo + (hi - lo) * (-elo) / (ehi - elo), lo + (hi - lo) * 0.05, hi - (hi - lo) * 0.05);
    e = miss(a); if (Math.abs(e) < 0.0005) break;
    if (e > 0) { hi = a; ehi = e; } else { lo = a; elo = e; }
  }
  return { ...T, a };
}

// Hook -1..1 (positive curves left, as a right-hander throws) to revs and axis rotation.
export function hookTo(h) {
  const m = Math.min(1, Math.abs(h));
  return { rev: Math.round(150 + 300 * m), rot: Math.round((h < 0 ? -1 : 1) * (m < 0.02 ? 0 : 10 + 55 * m)) };
}
export const speedOf = p => 6.2 + 3.6 * cl(p, 0, 1);   // power 0..1 to m/s
export const powerOf = v => cl((v - 6.2) / 3.6, 0, 1);

// Where a sensible bowler sends the ball for the pins standing: { x, at, from, hook }.
export function lineFor(pins, lefty = false) {
  const s = lefty ? -1 : 1;
  if (pins.length === 10 || (pins.includes(1) && pins.length >= 7)) return { x: SPEC.pocket * s, at: LANE.length, from: -0.04 * s, hook: 0.75 * s };
  const P = pins.map(n => ({ n, x: SPOTS[n - 1][0], z: SPOTS[n - 1][1] })).sort((a, b) => a.z - b.z || Math.abs(a.x) - Math.abs(b.x));
  const key = P[0], cx = P.reduce((t, p) => t + p.x, 0) / P.length;
  let x = key.x;
  if (P.length > 1) {
    const same = P.filter(p => Math.abs(p.z - key.z) < 0.01);
    if (same.length > 1) {
      const lo = Math.min(...same.map(p => p.x)), hi = Math.max(...same.map(p => p.x));
      x = hi - lo < 0.35 ? (lo + hi) / 2 : (Math.abs(lo) < Math.abs(hi) ? lo + 0.07 : hi - 0.07);
    } else {
      // hit the key pin on the side away from the others so that it carries into them
      const rest = P.slice(1), rx = rest.reduce((t, p) => t + p.x, 0) / rest.length, off = rx - key.x;
      x = key.x - cl(off * 0.28, -0.075, 0.075);
      if (Math.abs(off) < 0.02) x = key.x + 0.01 * s;
    }
  }
  x = cl(x, -0.47, 0.47);
  // cross the lane for corner pins
  const from = cl(-cx * 0.75 + 0.05 * s, -0.36, 0.36);
  return { x, at: key.z, from, hook: (Math.abs(cx) > 0.25 ? 0.15 : 0.35) * s };
}

// A complete throw along that line.
export function throwFor(pins, { v = 8.2, hook, from, dx = 0, lefty = false } = {}) {
  const l = lineFor(pins, lefty), h = hook ?? l.hook;
  return quant(aimAt(l.x + dx, { x: from ?? l.from, v, ...hookTo(h) }, l.at));
}
