// Composing a shot around a face. Pure maths shared by the simulation (lib/stage.js) and the view
// (view/operator.js), which recomposes the same shot around the head as it is really drawn.
import { lerp, add, sub, norm, madd, cross, local, mix3 } from '../../../core/util.js';
import { viewFov } from '../../../core/layout.js';

const RAD = Math.PI / 180;
// Shot sizes: metres of height inside the letterbox, where the eyes sit (-1 bottom .. 1 top), vertical lens angle.
export const SIZES = {
  ecu: [0.19, 0.16, 15],   // brow to chin
  bcu: [0.25, 0.26, 16],   // crown cropped, chin in
  cu: [0.31, 0.3, 18],     // head and neck
  mcu: [0.48, 0.36, 21],   // head and shoulders
  ms: [0.8, 0.42, 25],     // waist up
  mws: [1.25, 0.52, 30],   // knees up
  ws: [2.3, 0.6, 36],      // full figure
};
// Share of the frame's height left between the letterbox bars.
export const open = aspect => (aspect < 1 ? 0.86 : 0.79);

// Rough eye positions per posture, in the actor's frame [right, up, forward] for a 1.8 m body.
const EYES = {
  fight_idle: [0.07, 1.55, 0.15], fight_idle_agent: [0.03, 1.63, 0.14], stance_wide: [0.05, 1.5, 0.1], guard_one: [0, 1.65, 0.1],
  down: [0, 0.33, -0.69], dead_back: [-0.05, 0.25, -0.75], dead_front: [-0.08, 0.14, 0.75],
  kneel: [0, 1.28, 0.16], kneel_both: [0, 1.15, 0.2], sit_floor: [0, 0.83, 0.13],
  choked_rear: [-0.08, 1.62, -0.1], choke_rear: [-0.15, 1.6, 0.03], stunned: [0.14, 1.55, 0.04], limp: [-0.08, 1.66, 0.2],
  operate: [0, 1.62, 0.23], pistol_aim: [0, 1.65, 0.18], phone_talk: [0, 1.66, 0.14], lean_wall: [0, 1.62, -0.08],
  fly: [0, 1.29, 0.71], fly_hover: [0, 1.76, 0.1],
};
export function eyeOf(a, part) {
  const k = a.height / 1.8, b = a.base, seat = a.data.seat;
  if (part === 'chest') return add(eyeOf(a), [0, -0.36 * k, 0]);
  if (part === 'body') return add(eyeOf(a), [0, -0.7 * k, 0]);
  if (part === 'neck') return add(eyeOf(a), [0, -0.16 * k, 0]);
  if (part === 'footR' || part === 'footL') return local(a.pos, a.yaw, part === 'footR' ? 0.12 : -0.12, 0.1, 0);
  if (part === 'kneeR' || part === 'kneeL') return local(a.pos, a.yaw, part === 'kneeR' ? 0.12 : -0.12, 0.5 * k, 0);
  if (part === 'handR' || part === 'handL') return local(eyeOf(a), a.yaw, part === 'handR' ? 0.14 : -0.14, -0.2 * k, 0.45 * k);
  if (b === 'lie_chair') return local(a.pos, a.yaw, 0, (seat ?? 0.6) + 0.49 * k, -0.68 * k);
  if (b === 'lie' || b === 'lie_front') return local(a.pos, a.yaw, 0, (seat ?? 0.5) + 0.15, -0.75 * k);
  const e = EYES[b];
  if (e) return local(a.pos, a.yaw, e[0] * k, e[1] * k, e[2] * k);
  if (b.startsWith('sit')) return local(a.pos, a.yaw, 0, (seat ?? 0.45) + 0.82 * k, 0.1 * k);
  if (/^(dead|down)/.test(b) || b === 'cower' || b.startsWith('crouch') || a.crouch) return a.eye;
  return local(a.pos, a.yaw, 0, 1.7 * k, 0.06 * k);
}

// Basis of a camera looking along f, rolled about it the way the view rolls it.
export function basis(f, roll = 0) {
  let r = cross(f, [0, 1, 0]); r = Math.hypot(...r) < 1e-4 ? [1, 0, 0] : norm(r);
  let u = cross(r, f);
  if (roll) { const c = Math.cos(roll), s = Math.sin(roll); [r, u] = [add(r.map(v => v * c), u.map(v => v * s)), add(u.map(v => v * c), r.map(v => -v * s))]; }
  return { r, u };
}

// Turn the options of a composed shot into numbers. `yaw` is the world direction from the subject to the camera.
export function spec(size, o, aspect, yaw) {
  const S = typeof size === 'number' ? [size, size < 0.3 ? 0.2 : size < 0.6 ? 0.33 : 0.45, size < 0.4 ? 18 : size < 1 ? 24 : 32] : SIZES[size] || SIZES.cu;
  let span = o.span ?? S[0], x = o.x ?? 0, y = o.y ?? S[1];
  const fov = o.fov ?? S[2], tall = aspect < 1.2;
  // On a narrow screen the subject moves toward the middle and the frame grows until the head fits across.
  if (tall) { x *= 0.25; y = Math.min(y, 0.45); span = Math.max(span, (o.wide ?? (o.with ? 0.75 : 0.3)) / (aspect / open(aspect))); }
  const vis = open(aspect), k = viewFov(10, aspect) / 10, half = Math.tan(Math.min(100, fov * k) * RAD / 2) * vis;
  const d = o.d ?? span / (2 * half);
  const end = o.end || {};
  return {
    aspect, k, span, fov, d, yaw, up: (o.up ?? 0) * RAD, x, y, roll: o.roll ?? 0,
    d1: d * (1 - (o.push ?? (o.dur ? 0.06 : 0))), yaw1: yaw - (o.arc ?? 0) * RAD, up1: (o.up1 ?? o.up ?? 0) * RAD,
    x1: (end.x ?? o.x ?? 0) * (tall ? 0.25 : 1), y1: tall ? Math.min(end.y ?? o.y ?? S[1], 0.45) : end.y ?? y, roll1: o.roll1 ?? o.roll ?? 0,
    fov1: end.fov ?? fov, slide: o.slide || 0, crane: o.crane || 0, fit: 1,
  };
}

// Camera for a spec around point P at progress u (0..1). `zoom` below 1 pulls the camera in and widens the lens to match.
export function compose(s, P, u = 0) {
  const yaw = lerp(s.yaw, s.yaw1, u), up = lerp(s.up, s.up1, u), roll = lerp(s.roll, s.roll1, u);
  const d0 = lerp(s.d, s.d1, u), d = d0 * s.fit;
  const tan = Math.min(1.2, Math.tan(Math.min(100, lerp(s.fov, s.fov1, u) * s.k) * RAD / 2) / s.fit);
  const c = Math.cos(up), dir = [Math.sin(yaw) * c, Math.sin(up), Math.cos(yaw) * c];
  let pos = madd(P, dir, d);
  if (s.slide || s.crane) { const b = basis(dir.map(v => -v)); pos = madd(pos, b.r, s.slide * (u - 0.5)); pos[1] += s.crane * (u - 0.5); }
  const c2 = aim(pos, P, tan, s.aspect, lerp(s.x, s.x1, u), lerp(s.y, s.y1, u), roll);
  c2.fov /= s.k; return c2;
}

// Look from `pos` so that P lands at (x, y) of the visible frame.
export function aim(pos, P, tan, aspect, x, y, roll = 0) {
  const v = sub(P, pos), d = Math.hypot(...v) || 1, to = v.map(q => q / d);
  const ox = x * tan * aspect, oy = y * tan * open(aspect);
  let f = to;
  for (let i = 0; i < 3; i++) {
    const { r, u } = basis(f, roll);
    // the ray through (ox, oy) must point at P
    const ray = norm(madd(madd(f, r, ox), u, oy));
    f = norm(add(f, sub(to, ray)));
  }
  return { pos, look: madd(pos, f, d), fov: 2 * Math.atan(tan) / RAD, roll, focus: d };
}

// The point a spec is built around. `get(actor, part)` supplies eye positions.
export function anchorOf(L, get) {
  let P = get(L.a, L.part);
  if (L.b) P = mix3(P, get(L.b, L.partB), L.mix);
  return L.off ? add(P, L.off) : P;
}

// Yaw from the subject toward a camera standing `deg` degrees round toward the subject's right.
export const around = (yaw, deg) => yaw - deg * RAD;

// Direction from a face toward a camera `az` degrees round to the subject's right and `el` degrees toward the crown.
// F and U are the face's forward and up.
export function faceDir(F, U, az, el) {
  const r = norm(cross(F, U)), a = az * RAD, e = el * RAD;
  const d = norm([0, 1, 2].map(i => (F[i] * Math.cos(a) + r[i] * Math.sin(a)) * Math.cos(e) + U[i] * Math.sin(e)));
  return { yaw: Math.atan2(d[0], d[2]), up: Math.asin(Math.max(-0.98, Math.min(0.98, d[1]))) };
}
// Roll that lays the head's up axis `deg` degrees clockwise from the top of the frame.
export function rollFor(d, U, deg) {
  const c = Math.cos(d.up), f = [-Math.sin(d.yaw) * c, -Math.sin(d.up), -Math.cos(d.yaw) * c], { r, u } = basis(f);
  const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
  const now = Math.atan2(dot(U, r), dot(U, u));
  let roll = deg * RAD - now; roll = Math.atan2(Math.sin(roll), Math.cos(roll));
  return roll;
}
// Rough facing of a lying or standing head, for the simulation.
export function facing(a) {
  const f = [Math.sin(a.yaw), 0, Math.cos(a.yaw)];
  if (a.base === 'lie_chair') return { F: norm([f[0] * 0.6, 0.8, f[2] * 0.6]), U: norm([-f[0] * 0.8, 0.6, -f[2] * 0.8]) };
  if (/^(dead|down|lie)/.test(a.base)) return { F: [0, 1, 0], U: [-f[0], 0, -f[2]] };
  return { F: f, U: [0, 1, 0] };
}
// Shot lighting for the renderer's rig. Older terms of this act's own rig are translated.
export function shotLight(l) {
  if (l === false || l === true || l == null) return l;
  if (typeof l === 'string') return { preset: l };
  if (typeof l === 'number') return { gain: l };
  const { on, up, k, sat, through, sceneRim, s, ...o } = l;
  if (on) o.subject = on;
  if (up !== undefined && o.elevation === undefined) o.elevation = Math.round(Math.atan(up) * 180 / Math.PI);
  if (k !== undefined && o.strength === undefined) o.strength = k;
  return o;
}
