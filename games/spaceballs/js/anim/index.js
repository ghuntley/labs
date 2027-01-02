// Moves bodies: locomotion, acting, stunts, faces and lips.
import { loadClips } from './figure.js';
import { NAMES, PAR, NB } from './rig.js';
import { Animator } from './animator.js';
import { Secondary } from './secondary.js';
import { A, ON } from './tune.js';

export const load = () => loadClips();
export { A as tuning, ON as switches };

// ctx, refreshed by the view each frame: { mouth (0..1 or undefined), tone [round, wide, hiss], look (yaw offset), lookPitch, far, dist, cam, g }
export function animator(body, actor, V) { return new Driver(body, actor, V); }

class Driver {
  constructor(body, actor, V) {
    body.rig(NAMES, PAR);
    this.body = body; this.f = new Animator(body, actor);
    this.sec = new Secondary(body.extra || {}, body.def.meta);
    this.f.p.propK = body.propK || 1;
    this.acc = 0; this.n = Math.floor(Math.random() * 3); this.hipY = null; this.crowd = !!actor.o?.extra;
  }
  update(dt, a, ctx) {
    // distant extras are posed less often
    if (this.crowd && ctx.dist > A.crowdFarM && !ctx.snap && dt > 0) { this.acc += dt; if (++this.n % (A.crowdSkip + 1)) return; dt = this.acc; }
    this.acc = 0;
    const b = this.body, f = this.f, P = f.update(dt, a, ctx), q = P.q, h = P.h, L = f.k.leg, bones = b.bones;
    for (let i = 0; i < NB; i++) bones[i].quaternion.set(q[i * 4], q[i * 4 + 1], q[i * 4 + 2], q[i * 4 + 3]).normalize();
    bones[0].position.set(h[0] * L, h[1] * L, h[2] * L + f.k.J[2]);
    const X = b.extra;
    if (X) for (const s of ['L', 'R']) {
      const i1 = X['idx' + s]; if (!i1) continue;
      const o = (s === 'L' ? 10 : 16), g = s === 'L' ? 1 : -1, d = f.idx[s];
      i1.quaternion.copy(bones[o].quaternion); X['idx2' + s].quaternion.copy(bones[o + 1].quaternion);
      if (Math.abs(d) > 0.01) { i1.rotateZ(-g * d * 1.35); X['idx2' + s].rotateZ(-g * d * 1.5); }
    }
    if (dt > 0 && ON.springs && !(a.fx?.frozen > 0.5)) {
      const y = h[1] * L * f.scale, hv = this.hipY === null || ctx.snap ? 0 : (y - this.hipY) / dt; this.hipY = y;
      if (!ctx.far) this.sec.update(Math.min(dt, 0.1), f, b.drive || {}, Math.max(-4, Math.min(4, hv)));
      if (b.def.sways) { const D = this.sec.drift; b.u.uSway.value.set(D[0], D[1], D[2], f.t); }
    }
  }
  dispose() {}
}
