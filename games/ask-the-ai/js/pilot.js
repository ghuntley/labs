// An autopilot interviewer, used for balance checks, demos and capture.
import { rng } from './rules.js';

export class Pilot {
  constructor(skill = 0.8, seed = 7) {
    this.skill = skill; this.r = rng(seed);
    this.id = 0; this.plan = null; this.wait = 0;
  }
  wrongKind(d, k) { const o = d.kinds.filter(x => x !== k); return o[Math.floor(this.r() * o.length)] ?? k; }
  step(d, dt) {
    const s = this.skill;
    if (d.phase === 'pin') {
      const tol = 0.05 + (1 - s) * 0.3;
      if (d.pin.t > 0.3 && Math.abs(d.pin.x) < tol) d.strike();
      return;
    }
    if (d.phase !== 'play' || d.hold) return;
    if (d.canGrill && this.autoGrill !== false) { d.grill(); return; }
    for (const c of d.clutter) {
      c.pilotAt ??= this.r() < 0.35 + s * 0.65 ? 0.6 + this.r() * (1.6 - s) : 99;
      if (c.t >= c.pilotAt) { d.grab(c.id); return; }
    }
    const ex = d.ex;
    if (!ex || ex.done) return;
    if (this.id !== ex.id) {
      this.id = ex.id;
      const right = this.r() < 0.45 + s * 0.56;
      const sharp = this.r() < s * 0.85;
      const p = this.plan = { right, at: 0 };
      if (ex.type === 'bait') { p.at = right || this.r() < 0.5 ? 99 : 0.9; p.k = d.kinds[0]; return; }
      if (ex.type === 'decoy') { p.at = 1.0 + this.r() * 1.2 + (1 - s); p.k = right ? ex.real : (ex.real + 1) % 3; return; }
      if (ex.type === 'chain') { p.at = 0.7 + (1 - s) * 0.8; return; }
      if (ex.type === 'poker') p.at = sharp ? 0.8 + this.r() * 0.5 : ex.reveal + 0.5 + this.r() * 0.6;
      else if (sharp) p.at = ex.grill ? 0.45 + this.r() * 0.5 : (ex.g0 + ex.g1) / 2 + (this.r() - 0.5) * 0.2;
      else p.at = Math.min(ex.fuse - 0.2, (ex.turn ?? 0) + (ex.grill ? 0.6 : 1.0) + this.r() * (ex.grill ? 0.8 : 2.2));
      if (!ex.grill && ex.g1 > 0 && !sharp && ex.type !== 'poker' && p.at > ex.g0 - 0.1 && p.at < ex.g1 + 0.1) p.at = Math.min(ex.fuse - 0.1, ex.g1 + 0.3);
      p.k = right ? ex.kind : this.wrongKind(d, ex.kind);
    }
    const p = this.plan;
    if (ex.lesson && ex.waited > 0.6) { d.press(ex.kind); return; }
    if (ex.t < p.at) return;
    if (ex.type === 'chain') {
      const ok = this.r() < 0.7 + s * 0.3;
      d.press(ok ? ex.kind : this.wrongKind(d, ex.kind));
      p.at = ex.t + 0.45 + (1 - s) * 0.9 + this.r() * 0.3;
      return;
    }
    p.at = 99;
    d.press(p.k);
  }
}
