// Shared shape of every playable beat.
// A sim exposes: t, done, failed (string|null), misses, perfect, progress (0..1), events[], step(dt, input), act(cmd, arg).
import { T, DIFF } from './tuning.js';
import { rng } from './util.js';

export const emptyInput = () => ({ mx: 0, my: 0, act: false, actP: false, alt: false, altP: false, run: false, yaw: null });

export class Sim {
  constructor(beat, o = {}) {
    this.beat = beat; this.o = o; this.D = DIFF[o.diff] || DIFF.normal;
    this.R = rng(beat.id + (o.seed ?? ''));
    this.t = 0; this.done = false; this.failed = null; this.misses = 0; this.bonus = 0; this.events = []; this.progress = 0;
    this.quick = !!o.quick;
  }
  emit(type, e = {}) { this.events.push({ type, ...e }); }
  win() { if (this.done || this.failed) return; this.done = true; this.progress = 1; this.emit('done'); }
  lose(why) { if (this.done || this.failed) return; this.failed = why; this.emit('fail', { why }); }
  miss(why) { this.misses++; this.emit('miss', { why }); }
  step(dt) { if (!this.done && !this.failed) this.t += dt; }
  act() {}
  aid() {}
  get over() { return this.done || !!this.failed; }
}

export function score(sim, fails = 0) {
  if (sim.skipped) return 0;
  const clean = sim.misses === 0 && fails === 0;
  const pts = T.beatPoints - sim.misses * T.missCost - fails * T.failCost + (clean ? T.perfectBonus : 0) + Math.round(sim.bonus || 0);
  return Math.max(T.minPoints, Math.min(200, pts));
}
