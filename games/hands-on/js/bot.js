// Autopilot that drives an Actor with the same commands a player uses.
// Runs the practice companions, ?demo and the trailer.
import { T } from './tuning.js';

const clamp = (v, a = -1, b = 1) => (v < a ? a : v > b ? b : v);

export class Bot {
  /** plan: [{ obj, sec, count, gap }] cycled forever, or `follow` a Session. */
  constructor(actor, { plan = null, rand = Math.random, delay = 0.5, pace = 1, follow = null, gap = [1, 3.5] } = {}) {
    this.a = actor; this.rand = rand; this.pace = pace; this.follow = follow; this.gap = gap;
    this.plan = plan || Bot.defaultPlan(rand);
    this.i = 0; this.t = -delay; this.stage = 'idle'; this.n = 0; this.cool = 0; this.flyT = 0; this.flipT = 2.5;
    this.pressed = false; this.aim = 0; this.step = null; this.target = null; this.enabled = true;
  }
  static defaultPlan(rand) {
    const steps = [{ obj: 'pad', sec: 12 }, { obj: 'mug', count: 2 }, { obj: 'ball', count: 4 }, { obj: 'drawer', count: 2 }, { obj: 'lamp', count: 1 }, { obj: 'wave', count: 1 }];
    for (let i = steps.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [steps[i], steps[j]] = [steps[j], steps[i]]; }
    return steps;
  }
  onEvent(e) {
    switch (e.type) {
      case 'catch': this.n++; this.cool = (0.25 + this.rand() * 0.3) / this.pace; break;
      case 'toss': this.pressed = false; this.aim = (this.rand() - 0.3) * 0.08; break;
      case 'sip': this.n++; this.cool = 0.4 / this.pace; break;
      case 'drawerDone': case 'switch': case 'wave': case 'cheer': this.n++; this.cool = 1.0 / this.pace; break;
      case 'miss': this.n = 99; break;
    }
  }
  release() { const i = this.a.input; i.lx = i.ly = i.rx = i.ry = i.lt = i.rt = 0; }
  stop() { this.enabled = false; this.release(); }

  update(dt) {
    if (!this.enabled) return;
    this.t += dt; this.cool -= dt;
    if (this.follow) return this.chase(dt);
    const a = this.a;
    if (this.stage === 'idle') {
      if (this.t < 0 || a.task) return;
      const step = (this.step = this.plan[this.i % this.plan.length]);
      if (step.obj === 'mug' && a.coffee < 1) return this.advance();
      if (step.obj === 'rest') { this.i++; this.t = -(step.sec || 2); return; }
      a.use(step.obj); this.stage = 'act'; this.t = 0; this.n = 0; this.cool = 0.25; this.flyT = 0;
      return;
    }
    const step = this.step, count = step.count || 1;
    if (this.stage === 'end') { if (!a.task) this.advance(); return; }
    if (step.obj === 'drawer' || step.obj === 'lamp' || step.obj === 'wave' || step.obj === 'cheer') {
      if (a.task || this.cool > 0) return;
      if (this.n >= count) return this.advance();
      a.use(step.obj); this.cool = 0.5; return;
    }
    if (a.holding !== step.obj) { if (!a.task && this.t > 0.5) this.advance(); return; }
    if (step.obj === 'pad') {
      if (!a.ready) return;
      this.flyT += dt; this.fly(dt, step);
      if (this.flyT > (step.sec || 10)) this.finish();
      return;
    }
    if (this.juggle()) return;
    if (!a.ready || this.cool > 0) return;
    if (this.n >= count || (step.obj === 'mug' && a.coffee <= 0)) return this.finish();
    a.primary(); this.cool = 0.3;
  }
  finish() { this.release(); this.a.putDown(); this.stage = 'end'; }
  advance() {
    this.i++; this.stage = 'idle';
    const next = this.plan[this.i % this.plan.length];
    this.t = -(next.gap ?? this.gap[0] + this.rand() * (this.gap[1] - this.gap[0]));
  }
  juggle() {
    const a = this.a;
    if (a.holding !== 'ball' || a.ballState !== 'air') return false;
    if (!this.pressed && a.tossHit - a.tossT <= this.aim) { this.pressed = true; a.primary(); }
    return true;
  }

  /** Play toward the current goal of a Session. */
  chase(dt) {
    const a = this.a, g = this.follow.goal;
    if (this.juggle()) return;
    if (!g) { this.release(); if (a.holding && a.ready) a.putDown(); return; }
    if (this.t < 0 || this.cool > 0) return;
    if (a.holding === g.obj) {
      if (!a.ready) return;
      if (g.obj === 'pad') { this.flyT += dt; this.fly(dt, { focus: g.kind }); return; }
      if (g.obj === 'mug' && a.coffee <= 0) { a.putDown(); this.cool = 2; return; }
      a.primary(); this.cool = 0.2; return;
    }
    this.release();
    if (a.task && !(a.holding && a.ready)) return;
    a.use(g.obj); this.cool = 0.3;
  }

  /** Steer toward the ring and sweep nearby sparks with the beam. */
  fly(dt, step = {}) {
    const a = this.a, d = a.drone, i = a.input, p = d.pos;
    let best = null, bd = 9;
    for (const s of d.sparks) { if (!s.alive || s.pulled) continue; const dd = s.pos.distanceTo(p); if (dd < bd) { bd = dd; best = s; } }
    let goal = this.target || d.ring.pos;
    if (!this.target && step.focus === 'spark' && best) goal = best.pos;
    const dx = goal.x - p.x, dy = goal.y - p.y, dz = goal.z - p.z, k = 6;
    const sp = Math.min(1, this.pace);
    i.lx = clamp(dx * k - d.vel.x * 0.8) * sp;
    i.ly = clamp(-dz * k + d.vel.z * 0.8) * sp;
    const up = clamp(dy * 7 - d.vel.y * 1.2);
    i.rt = up > 0.08 ? up : 0; i.lt = up < -0.08 ? -up : 0;
    if (best && bd < T.beamRangeM * 1.1) {
      let sx = best.pos.x - p.x, sy = best.pos.y - p.y; const l = Math.hypot(sx, sy);
      if (l < 0.02) { sx = 1; sy = 0; } else { sx /= l; sy /= l; }
      i.rx = sx; i.ry = sy;
    } else { i.rx = 0; i.ry = 0; }
    this.flipT -= dt;
    if (step.focus === 'flip' && this.flipT > 0.8) this.flipT = 0.8;
    if (this.flipT <= 0) {
      a.press(step.btn ?? [2, 2, 0, 3, 1][Math.floor(this.rand() * 5)]);
      this.flipT = step.flipEvery || 3 + this.rand() * 4;
    }
  }
}
