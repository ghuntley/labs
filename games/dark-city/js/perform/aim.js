// Acts fitted to the moment: which take to play, and turning or reaching toward what an act is aimed at.
// Mixed into Figure.
import * as THREE from '../vendor/three.js';
import { clamp, smooth, wrap } from '../core/util.js';
import { TUNE as T } from './tuning.js';
import { handFrame } from './limbs.js';

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const a3 = V(), b3 = V(), c3 = V(), f3 = V(), n3 = V(), e3 = V(), q3 = Q(), qh = Q();

// Acts that turn the trunk toward their target, and those whose hand goes to it: [side, from, in, out, to, grip]
const TURNS = /^(reach|give|point|knock|openDoor|push|pull|punch|stab|slash|shove|throw|shoot|tuneThrow|tuneLift|tuneSlam|inject|tear|pry|smash|wave|pickUp|pound)$/;
const TOUCHES = {
  reach: ['R', 0.05, 0.3, 0.65, 0.95, 'reach'], give: ['R', 0.05, 0.3, 0.65, 0.95, 'give'], knock: ['R', 0.05, 0.22, 0.8, 0.97, 'knock'],
  openDoor: ['R', 0.05, 0.3, 0.75, 0.97, 'reach'], inject: ['R', 0.05, 0.3, 0.75, 0.97, 'reach'], pickUp: ['R', 0.1, 0.4, 0.55, 0.9, 'reach'],
  push: ['LR', 0.05, 0.3, 0.7, 0.95, 'push'], shove: ['LR', 0.1, 0.35, 0.55, 0.9, 'push'], pull: ['LR', 0.05, 0.28, 0.6, 0.95, 'reach'],
  pound: ['R', 0.25, 0.4, 0.7, 0.95, 'pound'], tear: ['LR', 0.05, 0.28, 0.5, 0.8, 'reach'], pry: ['LR', 0.05, 0.25, 0.8, 0.97, 'reach'],
  point: ['R', 0.05, 0.25, 0.72, 0.95, 'point'],
};
const env = (u, a, b, c, d) => smooth((u - a) / (b - a)) * (1 - smooth((u - c) / (d - c)));

export class Aim {
  // Another take of an act, when the moment calls for one.
  actFor(name, c, o) {
    const held = this.slots.handR?.id;
    if (name === 'smash' && !held) return this.clip('pound', 'act');
    const n = c.takes || this.anims.takes?.[name];
    if (n > 1) { const i = Math.floor(this.rand() * n); if (i) return this.clip(name + '_' + i, 'act') || null; }
    return null;
  }

  // Where the current act is aimed, in body space. Null when it is not aimed.
  aimPoint(a, out) {
    if (a.target?.bone && !a.target.dead) {
      const o = a.target, kind = TOUCHES[a.c.name]?.[5] || TOUCHES[a.name]?.[5];
      if (kind === 'give') o.bone('handR', out).lerp(o.bone('chest', b3), 0.5);
      else if (kind === 'point') o.bone('chest', out);
      else if (a.name === 'inject') o.bone('brow', out);
      else o.bone(kind === 'push' ? 'chest' : 'upperArmL', out);
      if (kind === 'reach' && a.name !== 'inject') { o.bone('upperArmR', b3); this.root.getWorldPosition(c3); if (b3.distanceToSquared(c3) < out.distanceToSquared(c3)) out.copy(b3); }
    } else if (a.aimAt) out.copy(a.aimAt);
    else if (a.at) { if (a.at.isVector3) out.copy(a.at); else if (a.at.length >= 3) out.set(a.at[0], a.at[1], a.at[2]); else return null; }
    else return null;
    if (!Number.isFinite(out.x + out.y + out.z)) return null;
    return this.root.worldToLocal(out).divideScalar(this.scale);
  }

  // Before the head is aimed: turn and lean into an aimed act.
  aimBody(dt, s) {
    const a = this.acting; if (!a) return;
    if (!a.aimed) { a.aimed = true; this.aimFind?.(a, s); }
    if (!(a.at || a.target || a.aimAt) || !TURNS.test(a.name)) return;
    const P = this.aimPoint(a, a.P ||= V()); a.hasP = !!P; if (!P) return;
    const ph = a.t / a.c.dur, w = env(ph, 0, 0.25, 0.7, 1) * a.w * (this.cur?.lie ? 0 : 1);
    if (w <= 0.001) return;
    const yaw = Math.atan2(P.x, P.z);
    if (Math.abs(yaw) > 2.4) { a.hasP = false; return; }
    this.bend(0, clamp(wrap(yaw), -1.2, 1.2) * 0.45 * w, 0);
    const T_ = TOUCHES[a.c.name] || TOUCHES[a.name];
    if (T_ && T_[5] !== 'point') {
      this.chain(this.B.upperChest, q3, a3);
      const d = a3.distanceTo(P) - this.armLen() * 0.95, low = clamp((a3.y - P.y) * 0.5, 0, 0.4);
      const lean = (clamp(d * 1.6, 0, T.reachLeanRad) + low * (this.cur ? 0.3 : 0.6)) * w;
      this.bend(lean, 0, 0); this.rot(this.B.neck, -lean * 0.4, 0, 0);
    }
  }

  // After the head is aimed: the hand goes to the target.
  aimHands(dt, s) {
    const a = this.acting; if (!a?.hasP) return;
    const T_ = TOUCHES[a.c.name] || TOUCHES[a.name]; if (!T_) return;
    const [sides, i0, i1, o0, o1, kind] = T_, ph = a.t / a.c.dur, w = env(ph, i0, i1, o0, o1) * Math.min(1, a.w * 1.5);
    if (w <= 0.001) return;
    const P = a.P, k = this.hip / 0.974;
    for (const sd of sides) {
      const sg = sd === 'L' ? 1 : -1;
      this.chain(this.B['upperArm' + sd], q3, a3);
      c3.copy(P); if (sides.length > 1) c3.x += sg * 0.14 * k;
      b3.subVectors(c3, a3); const d = b3.length(); b3.divideScalar(d || 1);
      const arm = this.armLen() * 1.05;
      e3.set(sg * 0.5, -1, -0.2);
      if (kind === 'point') { c3.copy(a3).addScaledVector(b3, arm * 0.9); f3.copy(b3); n3.set(-sg * 0.8, -0.6, 0).normalize(); }
      else {
        // out of reach, the hand still goes that way
        const far = clamp((d - arm * 1.3) / (arm * 0.8), 0, 1);
        if (d > arm) c3.copy(a3).addScaledVector(b3, arm - far * arm * 0.15);
        if (kind === 'give') { c3.addScaledVector(b3, -0.08 * k); f3.copy(b3); n3.set(-sg * 0.3, 1, 0).normalize(); }
        else if (kind === 'push') { f3.set(0, 1, 0.2).normalize(); n3.copy(b3); }
        else if (kind === 'knock') { c3.addScaledVector(b3, -0.06 * k * Math.max(0, Math.sin(ph * Math.PI * 10))); f3.set(0, 0.5, 1).normalize(); n3.set(-sg, 0, 0); }
        else if (kind === 'pound') { c3.y += 0.03 * k; f3.set(-sg * 0.2, -0.2, 1).normalize(); n3.set(-sg, -0.3, 0).normalize(); }
        else { f3.copy(b3); n3.set(-sg * 0.3, -1, 0.2).normalize(); }
      }
      this.armTo(sd, c3, w, handFrame(sd, f3, n3, qh), e3);
    }
  }
}
