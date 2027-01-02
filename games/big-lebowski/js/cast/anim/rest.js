// Limbs at rest on something: a palm laid on a surface, a forearm along a thigh or a table, an elbow propped.
// Everything here is in model space with absolute directions.
import { clamp } from './math.js';
import { norm, cross, add, sub, dot, perp } from './holding.js';
import { skinOf, TRUNK } from './skin.js';

export const REST = {
  pressM: 0.004,     // how far a resting palm sinks into what it lies on
  giveM: 0.008,      // the same for a forearm on flesh or cloth
  wristMaxRad: 1.0,  // furthest a resting wrist bends off the line of the forearm
};
export const len = v => Math.hypot(v[0], v[1], v[2]);
export const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
export const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
export const UP = [0, 1, 0];
const SIDE = ['L', 'R'];
export const thighOf = i => 'thigh' + SIDE[i], shinOf = i => 'shin' + SIDE[i];
export const shoulder = (P, i) => P.at(P.S.limbs[i].u);

/** A relaxed hand whose fingers lie along a surface. */
export const LIE = [0.22, 0.14, 0.2, 0.27, 0.34, 0.2, 0.25];
export const LIMP = [0.32, 0.3, 0.4, 0.5, 0.58, 0.15, 0.4];
export const DRAPE = [0.32, 0.36, 0.43, 0.5, 0.56, 0.18, 0.4];
export const LACED = [0.4, 0.55, 0.6, 0.62, 0.65, 0.35, 0.6];

/** The pole that brings the elbow of arm i nearest `at` when the wrist is at `w`. */
export function poleTo(P, i, w, at) {
  const s = shoulder(P, i), d = norm(sub(w, s)), e = sub(at, s);
  return add(e, d, -dot(e, d));
}

/** Where the elbow of arm i can rest on the level plane y, nearest the heading `dir` [x, z] from the shoulder. */
export function elbowOn(P, i, y, dir, out = 1) {
  const s = shoulder(P, i), la = P.S.limbs[i].la * out, dy = s[1] - y;
  const r = Math.sqrt(Math.max(0, la * la - dy * dy)), l = Math.hypot(dir[0], dir[1]) || 1;
  return [s[0] + dir[0] / l * r, dy > la ? s[1] - la : y, s[2] + dir[1] / l * r];
}

/** Where the elbow of arm i meets the segment a..b, searching from a. Returns { p, u, short }. */
export function elbowAlong(P, i, a, b, k = 1) {
  const s = shoulder(P, i), la = P.S.limbs[i].la * k, d = sub(b, a), f = sub(a, s);
  const A = dot(d, d), Bq = 2 * dot(f, d), C = dot(f, f) - la * la, disc = Bq * Bq - 4 * A * C;
  if (disc >= 0 && A > 1e-9) {
    const q = Math.sqrt(disc), u0 = (-Bq - q) / (2 * A), u1 = (-Bq + q) / (2 * A);
    const u = u0 >= 0 && u0 <= 1 ? u0 : u1 >= 0 && u1 <= 1 ? u1 : null;
    if (u !== null) return { p: add(a, d, u), u, short: 0 };
  }
  // out of reach: the nearest point of the segment
  const u = clamp(-dot(f, d) / (A || 1), 0, 1), p = add(a, d, u);
  return { p, u, short: dist(p, s) - la };
}

/** Bends `f` no further than `max` radians off `along`. */
export function within(f, along, max = REST.wristMaxRad) {
  const a = norm(along), b = norm(f), c = clamp(dot(a, b), -1, 1), ang = Math.acos(c);
  if (ang <= max) return b;
  const side = perp(b, a);
  return add(add([0, 0, 0], a, Math.cos(max)), side, Math.sin(max));
}

/**
 * Lays the palm of hand i on the surface at `p` with normal `n`. f: the way the fingers run. e: elbow direction,
 * or `at`: where the elbow should be. tilt turns the palm up off the surface toward its thumb side (radians).
 */
export function palm(P, i, p, n, f, o = {}) {
  const K = skinOf(P), N = norm(n);
  let F = perp(f, N), face = [-N[0], -N[1], -N[2]], lift = (o.gap ?? 0) - K.grip - REST.pressM;
  if (o.tilt) {
    // roll about the fingers so the thumb side rises
    const ax = cross(F, face), sg = i ? -1 : 1, c = Math.cos(o.tilt), s = Math.sin(o.tilt) * sg;
    face = norm(add(add([0, 0, 0], face, c), ax, s));
    lift += Math.abs(Math.sin(o.tilt)) * 0.03;
  }
  if (o.dip) F = norm(add(F, N, -o.dip));
  const to = add(p, N, lift);
  let e = o.e;
  if (o.at) e = poleTo(P, i, add(add(to, F, -P.m.palm[0]), face, P.m.palm[1]), o.at);
  return P.hand(i, to, { f: F, p: face, e, g: o.g || LIE, w: o.w, soft: o.soft ?? 0.01 });
}

/**
 * Sets the elbow of arm i at `el` and runs the forearm toward `to`. The hand follows the forearm unless told.
 * o.f fingers, o.p palm facing, o.droop lets the hand fall, o.reach share of the forearm's length used.
 */
export function prop(P, i, el, to, o = {}) {
  const L = P.S.limbs[i], s = shoulder(P, i);
  const E = add(s, norm(sub(el, s)), L.la), along = norm(sub(to, E));
  const w = add(E, along, L.lb * (o.reach ?? 0.995));
  let f = o.f ? within(o.f, along, o.max) : along;
  if (o.droop) f = within(add(f, [0, -1, 0], o.droop), along, o.max);
  let p = o.p || [0, -1, 0];
  p = perp(p, f);
  return P.hand(i, w, { f, p, e: poleTo(P, i, w, E), g: o.g || 'relaxed', wrist: true, w: o.w, soft: 0.002 });
}

/** The top of thigh i at share u, turned `turn` radians toward its outside (negative: inside). */
export function lap(P, i, u, turn = 0) {
  const K = skinOf(P), L = P.S.limbs[2 + i], ax = norm(sub(P.at(L.l), P.at(L.u)));
  let up = perp(UP, ax);
  if (turn) { const out = cross(up, ax); up = norm(add(add([0, 0, 0], up, Math.cos(turn)), out, Math.sin(turn) * L.s)); }
  return K.on(P, thighOf(i), u, up);
}

/** The line an elbow travels to lie along thigh i, from share a to b. */
export function lapLine(P, i, a, b, turn = 0, gap = 0) {
  const K = skinOf(P), A = lap(P, i, a, turn), Bq = lap(P, i, b, turn), r = K.elbow * 0.9 - REST.giveM + gap;
  return [add(A.p, A.n, r), add(Bq.p, Bq.n, r)];
}

/** Moves a point out of the body by r. Returns the offset applied. */
export function clearOf(P, q, r, parts) {
  const h = skinOf(P).near(P, q, parts);
  return h.d < r ? [h.n[0] * (r - h.d), h.n[1] * (r - h.d), h.n[2] * (r - h.d)] : null;
}

/**
 * Finds where the elbow goes so that the forearm of arm i passes over `at`, `share` of the way from elbow to wrist,
 * heading as nearly as it can along `dir`. Returns { el, run, w, share, short }.
 */
export function bearOn(P, i, at, dir, share = 0.5, most = 0.85) {
  const L = P.S.limbs[i], s = shoulder(P, i), v = sub(at, s), d = len(v), ax = norm(v);
  // the forearm must be long enough to bridge what the upper arm cannot
  const need = Math.max(0, d - L.la * 0.97) / L.lb;
  const u = clamp(Math.max(share, need + 0.12), 0, most), r = u * L.lb;
  const c = clamp((L.la * L.la - r * r - d * d) / (-2 * r * d || 1e-6), -1, 1), sn = Math.sqrt(1 - c * c);
  // back from `at` toward the elbow
  const back = perp([-dir[0], -dir[1], -dir[2]], ax);
  const el = add(add(at, ax, -c * r), back, sn * r), run = norm(sub(at, el));
  return { el, run, w: add(el, run, L.lb), share: u, short: Math.max(0, d - L.la - r) };
}

/** How thick forearm i is `u` of the way down it, under its own weight. */
export const foreAt = (K, u) => (u < 0.3 ? K.elbow + (K.fore - K.elbow) * u / 0.3 : K.fore + (K.wrist - K.fore) * (u - 0.3) / 0.7) * 0.92 - REST.giveM * 0.5;

/** Arms folded across the chest, each hand tucked at the far elbow. */
export function foldArm(P, i, low = 0.19) {
  const K = skinOf(P), D = (x, y, z) => P.dir(3, x, y, z);
  const fw = D(0, 0, 1), up = D(0, 1, 0), sd = D(1, 0, 0), r = K.fore;
  const sh = mix(shoulder(P, 0), shoulder(P, 1), 0.5);
  // just above the belly
  let c = add(sh, up, -low * P.reach);
  const h = K.near(P, add(c, fw, 0.5), TRUNK); c = h.p.slice();
  const half = P.sh[0] * 0.8;
  const at = (x, y, z) => add(add(add(c, sd, x), up, y), fw, z);
  // the lower arm (0) lies against the chest, the upper (1) over and before it
  const el = i ? at(-half, 0.0, -r * 0.6) : at(half, -0.05, -r * 1.2);
  const w = i ? at(half * 0.85, 0.04, r * 1.3) : at(-half * 0.75, -0.03, r * 0.5);
  const f = i ? norm(add(add([0, 0, 0], sd, 0.5), fw, -0.85)) : norm(add(add(add([0, 0, 0], sd, -0.6), fw, -0.5), up, 0.6));
  prop(P, i, el, w, { f, p: i ? norm(add(add([0, 0, 0], sd, -1), fw, -0.5)) : add([0, 0, 0], fw, -1), g: 'relaxed', max: 1.2 });
}
