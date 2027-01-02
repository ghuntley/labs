// Turns a player's stick and look into flight: aim help, levelling and third-person aiming.
import { T, W } from './tuning.js';
import { sub, norm, dot, madd, fwd, upv, qturn, qlook, qtoward, len, dist, clamp } from './math.js';

const RAD = Math.PI / 180;

/** The hostile nearest the crosshair, within `deg`. */
export function targetOf(sim, me, deg = T.assistConeDeg) {
  const f = fwd(me.q); let best = null, bs = 1e9;
  for (const o of sim.bodies) {
    if (!o.alive || o === me || o.hidden || o.crowd || !(sim.hostile(me, o) || o.shootable)) continue;
    const d = sub(o.p, me.p), l = len(d); if (l > 320 + o.r || l < 0.5) continue;
    const a = Math.acos(clamp(dot(d, f) / l, -1, 1)) - Math.atan(o.r / l);
    if (a < deg * RAD && a < bs) { bs = a; best = o; }
  }
  return best;
}

/** Apply look at once, so that the view never waits for the next step. */
export function turn(me, yaw, pitch, roll) {
  if (!yaw && !pitch && !roll) return;
  qturn(me.q, yaw, pitch, roll); me.pq = [...me.q];
  me.lookT = 1.5;
}
export function level(me, dt, up = [0, 1, 0], rate = T.levelRate) {
  const f = fwd(me.q); if (Math.abs(dot(f, up)) > 0.98) return;
  qtoward(me.q, qlook(f, up), rate * dt); me.pq = [...me.q];
}

/** Where a shot should go. `eye` is the camera when it sits away from the body. */
export function aimFor(sim, me, target, assist, eye) {
  const w = W[me.kit[me.wi]]; if (!w) return null;
  const f = fwd(me.q);
  let dir = null;
  if (eye) {
    let far = 250; const h = sim.w.ray(eye, f, far); if (h) far = h.t;
    if (target) far = Math.min(far, dist(eye, target.p));
    dir = norm(sub(madd(eye, f, Math.max(far, 12)), me.p));
  }
  if (assist && target && T.on.assist) {
    const want = norm(sub(sim.lead(me.p, me.fixed ? [0, 0, 0] : me.v, target, w.speed), me.p));
    const cur = dir || f, a = Math.acos(clamp(dot(cur, want), -1, 1));
    if (a < assist * RAD + Math.atan(target.r / Math.max(1, dist(me.p, target.p)))) return want;
  }
  return dir;
}

/** Gentle pull toward a target for sticks and thumbs. */
export function pull(sim, me, target, dt, k = 1) {
  const w = W[me.kit[me.wi]]; if (!w || !target) return;
  const want = norm(sub(sim.lead(me.p, me.fixed ? [0, 0, 0] : me.v, target, w.speed), me.p));
  const f = fwd(me.q), a = Math.acos(clamp(dot(f, want), -1, 1)); if (a < 1e-4) return;
  const step = Math.min(a, (0.25 + a * 2.5) * k * dt);
  const nd = norm(madd(f, sub(want, f), step / a));
  me.q = qlook(nd, upv(me.q)); me.pq = [...me.q];
}
