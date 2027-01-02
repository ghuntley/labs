// Coverage for conversations: which shot to take and how to frame it.
import * as THREE from '../../gfx/three.js';
import { clamp, lerp, wrap, rng, noise1 } from '../../util.js';
import { familyOf } from './acting.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
const dir = a => V(Math.sin(a), 0, Math.cos(a));
const yawOf = (a, b) => Math.atan2(b.x - a.x, b.z - a.z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const tanH = fov => Math.tan(fov * Math.PI / 360);

// Framing: `h` metres of the subject fill the frame height, `eye` is how far above centre the eyes sit (share of h),
// `fov` the vertical lens angle in landscape.
export const SIZES = {
  tight: { h: 0.42, eye: 0.13, fov: 20, dof: 1 },
  close: { h: 0.62, eye: 0.16, fov: 22, dof: 0.9 },
  mcu: { h: 0.9, eye: 0.2, fov: 26, dof: 0.75 },
  medium: { h: 1.2, eye: 0.24, fov: 30, dof: 0.6 },
  full: { h: 2.3, eye: 0.33, fov: 36, dof: 0.35 },
};
export const CAM = { holdS: 7, minS: 2.2, reactAfterS: 6.5, reactS: 2.2, pushMax: 0.07, driftM: 0.012, turnPerS: 3.2, turnAfterRad: 0.6 };

const INTIMATE = new Set(['sad', 'hush', 'fear', 'weary', 'grave', 'cold']);
const HEATED = new Set(['angry', 'urgent', 'start', 'stern']);
const LIGHT = new Set(['merry', 'eager', 'wry', 'awe']);

// Choose the kind of coverage for the next line.
export function choose(D, c) {
  const fam = familyOf(c.mood), r = D.r, n = D.count;
  let kind;
  if (c.choice) kind = c.other ? 'ots' : 'single';
  else if (n === 0 && c.other && !c.tight) kind = r() < 0.5 && !INTIMATE.has(fam) ? 'two' : 'ots';
  else if (INTIMATE.has(fam)) kind = r() < 0.75 || !c.other ? 'single' : 'ots';
  else if (HEATED.has(fam)) kind = c.other && r() < 0.5 ? 'ots' : 'single';
  else if (!c.other) kind = 'single';
  else if (D.sinceWide > 5 && r() < 0.6) kind = c.group > 2 ? 'wide' : 'two';
  else { const x = r(); kind = x < 0.45 ? 'ots' : x < 0.88 ? 'single' : 'two'; }
  if (c.dur < 1.6 && kind === 'two' && n > 0) kind = 'ots';
  let size;
  if (INTIMATE.has(fam)) size = D.heat > 1 || (fam === 'sad' || fam === 'hush') && r() < 0.5 ? 'tight' : 'close';
  else if (HEATED.has(fam)) size = r() < 0.6 ? 'close' : 'mcu';
  else if (LIGHT.has(fam)) size = fam === 'awe' ? (r() < 0.5 ? 'close' : 'medium') : r() < 0.5 ? 'medium' : 'mcu';
  else size = n < 2 ? (r() < 0.4 ? 'medium' : 'mcu') : r() < 0.3 + D.heat * 0.1 ? 'close' : r() < 0.8 ? 'mcu' : 'medium';
  if (kind === 'ots' && size === 'tight') size = 'close';
  if (c.choice) size = 'mcu';
  if (c.abreast && kind === 'ots') kind = n % 3 ? 'single' : 'two';
  return { kind, size, fam };
}

export class Director {
  constructor(seed = 1) { this.r = rng(seed); this.count = 0; this.sinceWide = 0; this.heat = 0; this.axis = null; this.last = {}; this.reacted = -9; }
  // Which side of the line between two people the camera keeps to. Returns +1 or -1 relative to a -> b.
  sideFor(a, b, pick) {
    const A = this.axis;
    if (A && ((A.a === a && A.b === b) || (A.a === b && A.b === a))) return A.a === a ? A.s : -A.s;
    let s;
    if (A) { // keep the camera on the same side of the room
      const m = V((a.x + b.x) / 2, 0, (a.z + b.z) / 2), d = dir(yawOf(a, b) + Math.PI / 2);
      s = (A.p.x - m.x) * d.x + (A.p.z - m.z) * d.z >= 0 ? 1 : -1;
    } else s = pick();
    this.axis = { a, b, s, p: V((a.x + b.x) / 2, 0, (a.z + b.z) / 2).addScaledVector(dir(yawOf(a, b) + s * Math.PI / 2), 3) };
    return s;
  }
  note(kind, fam, subj, size) {
    this.count++; this.sinceWide = kind === 'wide' || kind === 'two' ? 0 : this.sinceWide + 1;
    this.heat = INTIMATE.has(fam) || HEATED.has(fam) ? Math.min(4, this.heat + 1) : Math.max(0, this.heat - 0.5);
    if (subj) this.last[subj.id] = { kind, size };
  }
}

// Aim so that `eye` lands at (sx, sy) in the frame, each in -0.5..0.5 of the frame.
export function compose(pos, eye, fov, aspect, sx, sy) {
  const d = eye.clone().sub(pos), L = d.length(); d.normalize();
  const right = V().crossVectors(d, UP).normalize(), up = V().crossVectors(right, d);
  const H = 2 * L * tanH(fov);
  return eye.clone().addScaledVector(right, -sx * H * aspect).addScaledVector(up, -sy * H);
}

// Fit a wanted frame height into the room available. Returns { pos, fov, d, cut }.
function fit(env, eye, a, h, fov, lift, aspect) {
  const tall = aspect < 1;
  if (tall) { h *= 1.75; fov *= 1.45; }
  let d = h / 2 / tanH(fov);
  const want = eye.clone().addScaledVector(dir(a), d); want.y += lift;
  const free = env.free(eye, want);
  let cut = 0;
  if (free < d) { cut = 1 - free / d; d = Math.max(0.5, free - 0.2); fov = Math.min(tall ? 75 : 55, 2 * Math.atan(h / 2 / d) * 180 / Math.PI); }
  const pos = eye.clone().addScaledVector(dir(a), d); pos.y += lift * (d / Math.max(0.01, flat(want, eye)));
  env.settle(pos);
  return { pos, fov, d, cut };
}

// env: { aspect, free(a, b), settle(p), people: [{ a, eye, r }], light }
function blocked(env, eye, pos, skip, w = 10) {
  let s = 0; const vx = pos.x - eye.x, vz = pos.z - eye.z, l2 = vx * vx + vz * vz || 1;
  for (const o of env.people) {
    if (skip.includes(o.a)) continue;
    const near = Math.hypot(o.eye.x - pos.x, o.eye.z - pos.z); if (near < 0.9 && pos.y < o.eye.y + 0.8) s += (0.9 - near) * w;
    const u = ((o.eye.x - eye.x) * vx + (o.eye.z - eye.z) * vz) / l2; if (u < 0 || u > 1.25) continue;
    const k = Math.min(1, u), gap = Math.hypot(eye.x + vx * k - o.eye.x, eye.z + vz * k - o.eye.z) - 0.28;
    const y = eye.y + (pos.y - eye.y) * k; if (y > o.eye.y + 0.6) continue;
    if (gap < 0.3) s += (0.3 - gap) * w * (u > 0.5 ? 1.5 : 1);
  }
  return s;
}
// How much of the lower and side frame is taken by things close to the lens.
function clutter(env, eye, pos, h) {
  if (!env.free) return 0;
  const d = eye.clone().sub(pos), L = d.length(), right = V().crossVectors(d, UP).normalize(); let n = 0;
  for (const [x, y, w] of [[0, -0.4, 1.5], [-0.45, -0.1, 1], [0.45, -0.1, 1], [0, 0.15, 1]]) {
    const t = eye.clone().addScaledVector(right, x * h); t.y += y * h;
    const full = t.distanceTo(pos), f = env.free(t, pos); if (f < full - 0.25) n += w * (1 - f / full + 0.3);
  }
  return L > 0 ? n : 0;
}
const lit = (env, a) => (env.light ? Math.cos(wrap(a - env.light.a)) * env.light.k : 0);

// One person, clean.
export function single(env, S, o) {
  const Z = SIZES[o.size] || SIZES.mcu, k = clamp(S.h / 1.75, 0.72, 1.1), tall = env.aspect < 1;
  const offs = o.offs || [0.42, 0.6, 0.3, 0.8, 1.05];
  let best = null;
  for (const sg of [o.side, -o.side]) for (const [i, off] of offs.entries()) {
    const a = o.face + off * sg, H = Z.h * k * (o.grow || 1), F = fit(env, S.eye, a, H, S.lie ? Z.fov * 1.3 : Z.fov, (o.lift ?? -0.03) + (S.lie ? 1.0 : 0), env.aspect);
    let sc = -i * 0.35 - (sg !== o.side ? 3 : 0) - F.cut * 8 - blocked(env, S.eye, F.pos, [S.a]) + lit(env, a) * 0.5 - (env.crowd?.(F.pos) || 0) * 4;
    if (!best || sc > best.sc) sc -= clutter(env, S.eye, F.pos, H) * (S.lie ? 0.3 : 1.2);
    if (o.avoid !== undefined && Math.abs(wrap(a - o.avoid)) < 0.25) sc -= 0.6;
    if (!best || sc > best.sc) best = { ...F, sc, a, sg };
  }
  // lead room on the side the face looks toward
  const sx = tall ? 0 : best.sg * (o.size === 'tight' ? 0.08 : 0.13);
  const look = compose(best.pos, S.eye, best.fov, env.aspect, S.lie ? sx * 0.5 : sx, S.lie ? 0.05 : Z.eye * (tall ? 0.8 : 1));
  return { pos: best.pos, look, fov: best.fov, focus: best.d, dof: Z.dof, kind: 'single', size: o.size, a: best.a, sc: best.sc };
}

// Over the listener's shoulder, with their head filling one edge of the frame.
export function over(env, S, O, o) {
  const gap = flat(S.eye, O.eye); if (gap < 1.1 || gap > 4) return null;
  const Z = SIZES[o.size === 'medium' ? 'medium' : o.size === 'close' || o.size === 'tight' ? 'close' : 'mcu'], tall = env.aspect < 1;
  const h = Math.max(Z.h, 0.72) * clamp(S.h / 1.75, 0.75, 1.1) * (tall ? 1.5 : 1), base = yawOf(S.eye, O.eye);
  const sx = tall ? 0.1 : 0.15, edge = tall ? 0.62 : Z === SIZES.close ? 0.47 : 0.43;
  let best = null;
  for (const sg of [o.side, -o.side]) for (const [i, [back, e]] of [[1.1, 0], [1.5, 0.03], [0.8, 0.04], [1.9, 0.05], [1.1, 0.1]].entries()) {
    const d = gap + back, fov = clamp(2 * Math.atan(h / 2 / d) * 180 / Math.PI, 16, tall ? 70 : 50);
    // angle between the two heads as the lens sees them
    const sep = Math.atan((sx + edge + e) * 2 * tanH(fov) * env.aspect);
    const a = base + sg * Math.asin(clamp(back / gap * Math.sin(sep), 0, 0.9)), want = S.eye.clone().addScaledVector(dir(a), d);
    want.y = lerp(S.eye.y, O.eye.y, 0.75) + 0.03;
    if (env.free(S.eye, want) < S.eye.distanceTo(want) - 0.05) continue;
    env.settle(want);
    const sc = -i * 0.3 - (sg !== o.side ? 3 : 0) - blocked(env, S.eye, want, [S.a, O.a]) - (env.crowd?.(want) || 0) * 4 - Math.abs(S.eye.y - O.eye.y) * 2;
    if (!best || sc > best.sc) best = { pos: want, fov, sc, a, sg, d };
  }
  if (!best) return null;
  const look = compose(best.pos, S.eye, best.fov, env.aspect, best.sg * sx, Z.eye * 0.9);
  return { pos: best.pos, look, fov: best.fov, focus: best.d, dof: 0.7, kind: 'ots', size: o.size, a: best.a, sc: best.sc };
}

// Both together.
export function two(env, S, O, o) {
  const gap = flat(S.eye, O.eye); if (gap > 6) return null;
  const tall = env.aspect < 1, mid = S.eye.clone().lerp(O.eye, 0.5), base = yawOf(O.eye, S.eye);
  // the camera's side: `o.side` is relative to S -> O
  const perp = yawOf(S.eye, O.eye) + o.side * Math.PI / 2;
  let best = null;
  // side by side, looking the same way: film them from the front
  const abreast = o.front !== undefined;
  const tries = abreast ? [0.25, -0.25, 0.5, -0.5, 0] : tall ? [1.0, 1.15, 0.85, 1.25] : [0.35, 0.6, 0.15, 0.9, -0.3];
  for (const [i, t] of tries.entries()) for (const flip of abreast ? [1] : [1, -1]) {
    // swing from square-on toward behind the listener, favouring the speaker's face
    const p0 = flip > 0 ? perp : perp + Math.PI, toward = wrap(base + Math.PI - p0);
    const a = abreast ? o.front + t : p0 + Math.sign(toward) * t;
    const across = Math.abs(Math.cos(t)) * gap + 1.5, fov0 = tall ? 55 : 34;
    const h = Math.max(tall ? 2.4 : 1.5, across / env.aspect * 1.15, Math.abs(S.eye.y - O.eye.y) + 1.2);
    const d0 = h / 2 / tanH(fov0), want = mid.clone().addScaledVector(dir(a), d0); want.y += 0.05 + (o.lift || 0);
    const free = env.free(mid, want), d = Math.min(d0, Math.max(1, free - 0.2)), pos = mid.clone().addScaledVector(dir(a), d); pos.y = want.y; env.settle(pos);
    const fov = Math.min(tall ? 80 : 60, 2 * Math.atan(h / 2 / d) * 180 / Math.PI);
    let sc = -i * 0.3 - (flip < 0 ? 3 : 0) - (1 - d / d0) * 8 - blocked(env, S.eye, pos, [S.a, O.a]) - blocked(env, O.eye, pos, [S.a, O.a]) * 0.5 + lit(env, a) * 0.4;
    for (const E of [S.eye, O.eye]) if (env.free(E, pos) < E.distanceTo(pos) - 0.3) sc -= 5;
    // both must fit in the frame
    const seen = 2 * d * tanH(fov) * env.aspect; if (seen < across) sc -= (across - seen) * 6;
    if (!best || sc > best.sc) sc -= clutter(env, mid, pos, h * 0.8) * 0.8;
    if (!best || sc > best.sc) best = { pos, fov, sc, a, d };
  }
  const look = compose(best.pos, mid, best.fov, env.aspect, 0, 0.22);
  return { pos: best.pos, look, fov: best.fov, focus: best.pos.distanceTo(S.eye), dof: 0.4, kind: 'two', size: 'full', a: best.a, sc: best.sc };
}

// The move within a shot.
export function moveFor(D, kind, fam, dur) {
  const r = D.r;
  if (kind === 'wide') return { push: 0.5, slide: (r() < 0.5 ? -1 : 1) * 0.5, rise: 0, hand: 0.3 };
  if (INTIMATE.has(fam)) return { push: 1.4, slide: 0, rise: 0, hand: 0.4 };
  if (HEATED.has(fam)) return { push: 1.2, slide: 0, rise: 0, hand: 1.6 };
  if (fam === 'awe') return { push: -0.8, slide: 0.3, rise: 0.3, hand: 0.3 };
  return { push: dur > 4 ? 0.8 : 0.4, slide: (r() - 0.5) * 0.8, rise: 0, hand: 0.6 };
}
export function moved(s, t, k, out, look) {
  out.copy(s.pos); look.copy(s.look);
  if (!k || !s.move) return;
  const m = s.move, d = s.look.clone().sub(s.pos), L = d.length(), span = s.focus || L;
  const e = 1 - Math.exp(-t / 9);
  out.addScaledVector(d, (CAM.pushMax * 1.6 * m.push * e * k * span) / L);
  const right = V().crossVectors(d, UP).normalize();
  out.addScaledVector(right, m.slide * span * 0.05 * e * k); out.y += m.rise * span * 0.04 * e * k;
  const h = CAM.driftM * m.hand * k * Math.min(3, span) * 0.5, n = t * 0.45 + (s.seed || 0);
  look.addScaledVector(right, noise1(n, 11) * h * 2); look.y += noise1(n, 12) * h * 1.5;
}

