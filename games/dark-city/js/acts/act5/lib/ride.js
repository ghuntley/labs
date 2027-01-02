// Cameras and driving for scenes played in a car. Positions are in the car's frame:
// +x toward the driver's side, +z forward. Runs without a renderer.
import { clamp, lerp, smooth, approach, wrap } from '../../../core/util.js';
import { T } from './tuning.js';
import { compose, lens, carry } from './stage.js';
import { shared, speaks } from './grade.js';

const who = (g, id) => (id === 'me' ? g.me : g.actors.get(id));
export const toWorld = (c, p) => { const co = Math.cos(c.yaw), s = Math.sin(c.yaw); return [c.pos[0] + p[0] * co + p[2] * s, c.pos[1] + p[1], c.pos[2] - p[0] * s + p[2] * co]; };
export const toCar = (c, p) => { const co = Math.cos(c.yaw), s = Math.sin(c.yaw), dx = p[0] - c.pos[0], dz = p[2] - c.pos[2]; return [dx * co - dz * s, p[1] - c.pos[1], dx * s + dz * co]; };
const mix = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];

// A rider's head in the car's frame, measured by the view when there is one.
export function seatHead(g, id, c = g.things.car) {
  const a = who(g, id); if (!a) return [0, 1.3, 0];
  const m = c.heads?.[a.id]; if (m) return m;
  const h = toCar(c, a.head()); h[1] = a.p[1] - c.pos[1] + a.h * 0.69; return h;
}
const aimAt = (g, c, at, drop = 0) => {
  if (Array.isArray(at)) return at;
  const ids = at.split('+'), p = [0, 0, 0];
  for (const id of ids) { const h = seatHead(g, id, c); for (let i = 0; i < 3; i++) p[i] += h[i] / ids.length; }
  p[1] -= drop; return p;
};
// The room a camera has inside the cabin.
const cabinBox = p => [clamp(p[0], -0.62, 0.62), clamp(p[1], 1.1, 1.5), clamp(p[2], -1.25, 0.5)];

function frame(g, c, t, pos, at, o, u, who) {
  const k = (o.sway ?? 1) * T.rideSwayM * (c.motion ?? 1) * clamp((c.speed || 0) / 8, 0.15, 1.2);
  const j = [Math.sin(t * 1.3) * k + Math.sin(t * 7.1) * k * 0.15, Math.sin(t * 2.3) * k * 0.7 + Math.sin(t * 9.7) * k * 0.2, 0];
  const P = [pos[0] + j[0], pos[1] + j[1], pos[2]], A = [at[0] + j[0] * 0.5, at[1] + j[1] * 0.5, at[2]];
  const fov = o.lens || lerp(o.fov || 40, o.fov2 || o.fov || 40, u), D = Math.hypot(A[0] - P[0], A[1] - P[1], A[2] - P[2]);
  const aim = o.x || o.y ? compose(P, A, o.x || 0, o.y || 0, fov, g.aspect) : A;
  if (o.tag) { c.view = o.tag; c.viewAt = g.time; c.viewFrom = P; c.viewTo = aim; }
  if (o.cue && o.shared === undefined && speaks()) {
    // the bearing in the car, as an angle off the lens
    const { from, k, ...rest } = o.cue, az = from !== undefined ? wrap(from - Math.atan2(P[0] - A[0], P[2] - A[2])) : rest.az;
    o = { ...o, shared: shared({ ...rest, az, k: k === undefined ? undefined : clamp(k, 0.8, 1.3) }, { lock: 'camera' }) };
  }
  return carry({ pos: toWorld(c, P), at: toWorld(c, aim), fov, ap: o.ap ?? 0.4,
    roll: (lerp(o.roll || 0, o.roll2 ?? o.roll ?? 0, u)) * (0.3 + 0.7 * (c.motion ?? 1)) + Math.sin(t * 1.1) * k * 0.6, focus: o.focus ?? (o.x || o.y || o.lens ? D : undefined) }, o, who);
}
const ease = (t, o) => (o.linear ? clamp(t / (o.dur || T.pushSec), 0, 1) : smooth(t / (o.dur || T.pushSec)));

// A camera carried with the car. `at` is a point, a rider, or 'a+b'.
export const aboard = (pos, at, o = {}) => ({ ref: o.ref, dur: o.dur || T.pushSec, fn(g, t) {
  const c = g.things.car, u = ease(t, o), A = aimAt(g, c, at, o.drop ?? 0.06);
  return frame(g, c, t, o.to ? mix(pos, o.to, u) : pos, o.at2 ? mix(A, aimAt(g, c, o.at2, o.drop ?? 0.06), u) : A, o, u, typeof at === 'string' && !at.includes('+') ? who(g, at)?.id : undefined);
} });

// A camera inside the cabin, set off from a rider's head: [toward the middle of the car, up, forward].
export const close = (id, off, o = {}) => ({ ref: o.ref, dur: o.dur || T.pushSec, fn(g, t) {
  const c = g.things.car, a = who(g, id), u = ease(t, o), h = seatHead(g, id, c), inward = (a?.seat?.[0] ?? 1) > 0 ? -1 : 1;
  const k = 1 - (o.push ?? 0.08) * u, q = o.to ? mix(off, o.to, u) : off.map(v => v * k);
  const A = [h[0] + (o.shift || 0) * inward, h[1] - (o.drop ?? 0.05), h[2] + (o.lead || 0)];
  return frame(g, c, t, cabinBox([h[0] + q[0] * inward, h[1] + q[1], h[2] + q[2]]), A, { fov: 40, ap: 0.5, ...o }, u, a?.id);
} });

// A composed close shot of a rider from a point `from` in the car's frame (or [toward the middle, up, forward] from
// their head with o.rel). `h` is the height in metres the frame holds at their eyes. The camera may stand outside.
export const single = (id, from, h = 0.45, o = {}) => ({ ref: o.ref, dur: o.dur || T.pushSec, fn(g, t) {
  const c = g.things.car, a = who(g, id), u = ease(t, o), e = seatHead(g, id, c), inward = (a?.seat?.[0] ?? 1) > 0 ? -1 : 1;
  const q = o.to ? mix(from, o.to, u) : from, P = o.rel ? [e[0] + q[0] * inward, e[1] + q[1], e[2] + q[2]] : q;
  const D = Math.hypot(P[0] - e[0], P[1] - e[1], P[2] - e[2]);
  return frame(g, c, t, P, e, { ap: 0.8, y: 0.15, sway: 0.5, ...o, lens: clamp(lens(h * (1 - (o.push ?? 0.06) * u), D), 8, 70) }, u, a?.id);
} });

// A camera left standing beside the road `ahead` metres on from where the car was when the shot began.
export function roadside(off, o = {}) {
  let m = null;
  return { ref: o.ref, dur: o.dur || T.pushSec, fn(g, t) {
    const c = g.things.car, u = ease(t, o);
    if (!m || m.g !== g || t < m.t || Math.abs(c.pos[2] - m.z) > 150) m = { g, p: toWorld(c, off), q: o.to ? toWorld(c, o.to) : null, z: c.pos[2], a: o.fixed ? toWorld(c, o.fixed) : null };
    m.t = t; m.z = c.pos[2];
    const A = m.a || toWorld(c, aimAt(g, c, o.at || [0, 1, 0]));
    return carry({ pos: m.q ? mix(m.p, m.q, u) : m.p, at: A, fov: lerp(o.fov || 40, o.fov2 || o.fov || 40, u), ap: o.ap ?? 0.2, roll: (o.roll || 0) * (0.3 + 0.7 * (c.motion ?? 1)) }, o);
  } };
}

// ---------------------------------------------------------------- driving
// Keeps the car rolling down its lane, easing between speeds. Wraps round where the avenue allows.
export const motor = (g, o = {}) => {
  const c = g.things.car, end = o.end ?? 330, lap = o.lap ?? 280;
  c.pace = c.cruise || 0;
  c.tick = (t, dt) => {
    t.pace = approach(t.pace || 0, t.cruise || 0, (t.cruise > (t.pace || 0) ? T.rideAccel : T.rideBrake) * dt);
    t.speed = t.pace; t.pos[2] += t.pace * dt;
    if (t.pos[2] > end) { t.pos[2] -= lap; g.cam.n++; for (const a of g.actors.values()) a.warped++; }
  };
};
export const roll = v => g => { const c = g.things.car; c.cruise = v; if (g.fast) c.pace = c.speed = v; };
export const rolling = v => g => { const c = g.things.car; c.cruise = c.pace = c.speed = v; };
// Sets the car down somewhere else on the road.
export const park = (x, z, yaw = 0) => g => { const c = g.things.car; c.pos[0] = x; c.pos[2] = z; c.yaw = yaw; for (const a of g.actors.values()) if (a.ride) a.warped++; };

// Brings the car to rest at (x, z), drawing in toward the kerb.
export const pullUp = (x, z, dur = T.pullUpSec) => g => {
  const c = g.things.car, x0 = c.pos[0], z0 = Math.min(c.pos[2], z - 6), y0 = wrap(c.yaw), d = z - z0;
  let px = x0, pz = z0;
  const f = g.tween(dur, u => {
    const e = 1 - (1 - u) ** 2, s = smooth(u * 1.15), nx = lerp(x0, x, s), nz = lerp(z0, z, e);
    c.pos[0] = nx; c.pos[2] = nz;
    const step = Math.hypot(nx - px, nz - pz);
    c.yaw = u >= 1 ? 0 : lerp(y0, step > 1e-4 ? Math.atan2(nx - px, nz - pz) : 0, smooth(u * 3)) * (1 - smooth((u - 0.7) / 0.3));
    c.speed = u >= 1 ? 0 : (2 * (1 - u) * d) / dur; px = nx; pz = nz;
  }, 'linear');
  return f;
};
// Turns a rider's shoulders in their seat, to the left for positive yaw. Hands stay on the wheel.
export const swivel = (id, yaw, lean = 0) => g => {
  const a = g.actor(id); if (!a.ride) return null;
  a.bend = yaw || lean ? [lean, yaw, 0] : null; return null;
};
// Directs a rider's eyes to a point carried with the car.
export const glance = (id, p) => g => {
  const a = g.actor(id), c = g.things.car;
  if (!p) { a.lookAt = null; a.gaze = null; return; }
  const q = a.gaze = toWorld(c, p); a.lookAt = q;
  g.tweens.push(() => { if (a.gaze !== q || a.lookAt !== q) return true; const w = toWorld(c, p); q[0] = w[0]; q[1] = w[1]; q[2] = w[2]; return false; });
};
