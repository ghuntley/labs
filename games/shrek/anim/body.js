// Simulation side of the animator: methods and per-step behaviour added to actors and props
// for contact and paired moves. Pure code, no rendering imports. Keep existing behaviour working.
import { offset } from '../engine/math.js';

// ------------------------------------------------------------------ carrying one another
// How someone attached to a biped is borne. side: +1 on the carrier's left, -1 on the right.
//   'over'   slung over a shoulder, legs down the chest and face looking back
//   'aloft'  held up overhead in both hands
//   'under'  a creature tucked under one arm
//   'arms'   a creature cradled in front
// Anything else keeps the place the script gave it. attach(c, { hold: 'free' }) opts out.
export function holdOf(a, c, o = {}) {
  if (c.info?.rig !== 'biped' || o.hold === 'free' || a.data?.freeMount) return null;
  const h = c.h * (c.size || 1), at = o.at, high = at && at[1] > h * 0.85;
  if (a.info.rig === 'biped') {
    if (o.hold === 'over' || o.socket === 'shoulder') return { kind: 'over', side: o.side === 'L' ? 1 : -1 };
    if (o.hold === 'aloft' || o.pose === 'hoisted' || (high && !o.socket)) return { kind: 'aloft', side: 1 };
    return null;
  }
  if (a.info.build !== 'quad' || a.h * (a.size || 1) > h * 0.9) return null;
  if (o.hold === 'aloft' || high) return { kind: 'aloft', side: 1 };
  if (o.hold === 'arms') return { kind: 'arms', side: 1 };
  if (o.hold === 'under' || (at && Math.abs(at[0]) > 0.05) || o.socket === 'back') return { kind: 'under', side: at && at[0] < 0 ? 1 : -1 };
  return null;
}

// Where a borne body sits and where its eyes are, in the carrier's frame: [right, up, fwd].
function place(a, c, H) {
  const h = c.h * (c.size || 1), k = a.h * (a.size || 1) / 1.68, r = -H.side;
  switch (H.kind) {
    case 'over': return { at: [r * h * 0.19, h * 0.86, -h * 0.02], eye: [r * h * 0.09, h * 0.86 + 0.2 * k, -h * 0.02 - 0.46 * k], yaw: Math.PI };
    case 'aloft': return { at: [0, h * 1.08, h * 0.04], eye: [0, h * 1.12, h * 0.04], yaw: null };
    case 'under': { const q = a.h * (a.size || 1) / 1.45; return { at: [r * (c.r * 0.8 + 0.2 * q), h * 0.5 - 0.3 * q, -0.05], eye: [r * (c.r * 0.8 + 0.2 * q), h * 0.5 + 0.55 * q, 0.5 * q], yaw: 0 }; }
    default: { const q = a.h * (a.size || 1) / 1.45; return { at: [0, h * 0.5 - 0.3 * q, c.r + 0.15 * q], eye: [0.6 * q, h * 0.5 + 0.45 * q, c.r + 0.2 * q], yaw: null }; }
  }
}

export function extendActor(Actor) {
  const P = Actor.prototype, attach = P.attach, eye = Object.getOwnPropertyDescriptor(P, 'restEye').get;
  P.attach = function (carrier, o = {}) {
    const was = this.mount?.on;
    if (was?.borne) was.borne = was.borne.filter(b => b !== this);
    const from = [...this.pos];
    attach.call(this, carrier, o);
    const m = this.mount; if (!m) return this;
    const H = holdOf(this, m.on, o);
    if (H) {
      const L = place(this, m.on, H);
      m.hold = H.kind; m.side = H.side; m.at = L.at; m.eye = L.eye; m.from = from; m.t = 0;
      if (L.yaw !== null) m.yaw = L.yaw;
      (m.on.borne ||= []).push(this);
      this.ride();
    }
    return this;
  };
  Object.defineProperty(P, 'restEye', { configurable: true, get() { const m = this.mount; return m?.eye ? offset(m.on.pos, m.on.yaw, ...m.eye) : eye.call(this); } });
}
export function extendProp(Prop, Actor) {}
// Called for every actor at the start of each step. Return true to skip the engine's own movement.
export function stepActor(actor, dt) { if (actor.mount?.hold) actor.mount.t += dt; return false; }
