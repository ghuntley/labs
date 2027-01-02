// The great stairways: ladders near the hub, sliding down the rail, climbing back.
// Distances are compressed for play; the readouts show true radius and gravity.
import { Mode } from './base.js';
import { T } from '../tuning.js';
import { W, stairR, domeZ, gAt, toXYZ } from '../world.js';
import { clamp, damp, approach, noise1, smooth } from '../util.js';

export class Stairs extends Mode {
  constructor(g) {
    super(g);
    const o = g.o; this.from = o.from; this.to = o.to; this.dir = Math.sign(o.to - o.from); this.span = Math.abs(o.to - o.from);
    this.a = o.beta ? W.stairs[1] : 0;
    this.u = 0; this.v = 0; this.x = 0; this.xv = 0; this.stam = 1; this.winded = false; this.dist = 0; this.slip = 0; this.clean = true; this.gust = 0; this.gustT = 6; this.stepT = 0; this.terr = Math.floor(o.from);
    // seconds of play for the whole run at a steady pace
    this.len = clamp(this.span * (this.kind === 'slide' ? 11 : this.kind === 'ladder' ? 26 : 9), 22, 60);
    this.cast = (o.cast || []).map((id, i) => ({ id, off: 6 + i * 5, x: (i % 2 ? 1 : -1) * 1.2 }));
    this.place();
  }
  get s() { return this.from + (this.to - this.from) * this.u; }
  get r() { return stairR(this.s); }
  get ladder() { return this.s < 1; }
  get pad() { return this.kind === 'slide' ? { act: 'Brake', run: 'Lean in', move: true } : this.kind === 'ladder' ? { act: 'Pull', run: 'Hurry', move: true } : { act: 'Grip', run: 'Rush', move: true }; }
  get hint() {
    if (this.kind === 'slide') return 'Lean in to gain speed and brake before terraces. Steer against the sideways pull of the spin.';
    if (this.kind === 'ladder') return 'Pull yourself along the rungs. Steer against the Coriolis drift.';
    return this.o.wind || this.o.pull ? 'Pace yourself. When a gust or a lurch comes, grip the rail.' : 'Climb steadily. Rushing burns stamina.';
  }
  place() {
    const r = this.r, w = toXYZ(this.a, r, domeZ(r));
    this.p.x = w[0]; this.p.y = w[1]; this.p.z = w[2];
    this.meters = [{ id: 'g', label: 'Gravity', v: gAt(r) / 0.6, text: `${gAt(r).toFixed(2)} g` }, { id: 'h', label: 'Above the plain', v: 1 - r / W.R, text: `${((W.R - r) / 1000).toFixed(1)} km` }];
    if (this.kind === 'slide') this.meters.push({ id: 'v', label: 'Speed', v: this.v / T.stairSlideMax, text: `${Math.round(this.v)} m/s`, warn: this.v > this.safe });
    if (this.kind === 'climb') this.meters.push({ id: 'stam', label: 'Stamina', v: this.stam, warn: this.winded });
  }
  get safe() { return T.stairSafeMs * this.g.ease; }
  aid() { this.stam = 1; this.winded = false; }
  progress() { return this.u; }
  // Back on the last terrace reached.
  save() { const s = this.dir > 0 ? Math.floor(this.s) : Math.ceil(this.s); return { u: clamp((s - this.from) / (this.to - this.from), 0, 0.95) }; }
  restore(s) { if (Number.isFinite(s.u)) { this.u = clamp(s.u, 0, 0.95); this.terr = Math.floor(this.s); this.place(); } }
  idle(dt) { this.v = damp(this.v, 0, 3, dt); this.place(); }

  step(dt, inp) {
    const g = this.g, r = this.r, gr = gAt(r), boost = g.boost > 0 ? 1.3 : 1;
    let rate = 0; // fraction of nominal pace
    this.slip = Math.max(0, this.slip - dt);
    if (this.kind === 'slide') {
      const slope = 1 - smooth((r - 800) / 7200) * 0.6;
      const push = (inp.my > 0.2 || inp.run ? 1.5 : inp.my < -0.2 ? 0 : 0.8);
      const brake = inp.act || inp.my < -0.2;
      if (this.slip > 0) this.v = damp(this.v, 4, 3, dt);
      else if (brake) this.v = approach(this.v, 3, T.stairBrake * dt);
      else this.v = approach(this.v, T.stairSlideMax * (push > 1 ? 1 : 0.6), T.stairSlideAccel * (0.5 + slope) * push * dt);
      this.braking = brake;
      // the spin drags the stair sideways in proportion to speed
      const drift = T.stairDrift * (this.v / T.stairSafeMs) ** 2 / g.ease + noise1(this.dist / 60, 3) * 0.5;
      this.xv = damp(this.xv, (inp.mx * T.stairSteer - drift * 1.6), 6, dt);
      this.x = clamp(this.x + this.xv * dt, -1.2, 1.2);
      if (Math.abs(this.x) >= 1.2 && this.slip <= 0) this.stumble('Thrown off the rail. Steer against the drift.');
      const terr = Math.floor(this.s);
      if (terr !== this.terr) { this.terr = terr; if (this.v > this.safe * 1.15) this.stumble('Too fast onto the terrace. Brake earlier.'); else { g.emit('terrace'); g.add(20, 'Clean landing'); } }
      this.warn = (Math.ceil(this.s) - this.s) * this.len / this.span < 2.5 && Math.ceil(this.s) < this.to ? 'Terrace ahead' : '';
      rate = this.v / 14;
    } else if (this.kind === 'ladder') {
      const go = inp.my > 0.2 || inp.act;
      this.v = damp(this.v, go ? T.ladderMs * (inp.run ? 1.5 : 1) : 0, 5, dt);
      const drift = T.stairDrift * (r / 800) * 1.4 / g.ease;
      this.x = clamp(this.x + (inp.mx * 1.6 + drift * (this.v / T.ladderMs)) * dt, -1.2, 1.2);
      if (Math.abs(this.x) >= 1.2 && this.slip <= 0) this.stumble('Drifted off the rungs.');
      rate = this.slip > 0 ? 0 : this.v / T.ladderMs;
    } else {
      const go = inp.my > 0.2;
      const rush = go && inp.run && !this.winded;
      if (rush) { this.stam -= T.stairStaminaDrain * (0.5 + gr * 1.5) / g.ease * dt; if (this.stam <= 0) { this.stam = 0; this.winded = true; g.emit('winded'); g.emit('warn', { text: 'Winded. Ease off and recover.' }); } }
      else this.stam = Math.min(1, this.stam + T.stairStaminaRegen * (go ? 0.5 : 1.2) * dt);
      if (this.winded && this.stam > 0.4) this.winded = false;
      let top = go ? (rush ? T.stairRushMs : T.stairClimbMs) * (this.winded ? 0.5 : 1) : 0;
      if (this.ladder && this.o.pull && go) top = T.stairRushMs; // the sling does the lifting
      this.grip = inp.act;
      if (this.o.wind || this.o.pull) {
        this.gustT -= dt;
        if (this.gustT < 1.2 && this.gustT + dt >= 1.2) g.emit('gustwarn');
        this.warn = this.gustT < 1.2 ? (this.o.pull ? 'The stair is lurching. Grip the rail!' : 'Gust coming. Grip the rail!') : '';
        if (this.gustT <= 0) { this.gustT = g.R.range(6, 9); this.gust = 1.6; g.emit('gust'); this.held = true; }
        if (this.gust > 0) {
          this.gust -= dt; this.warn = 'Hold on!';
          if (this.grip) top = 0;
          else { this.x = clamp(this.x - (this.o.pull ? T.stairPull * 3 : T.stairWindPush * 2) / g.ease * dt + inp.mx * 1.2 * dt, -1.2, 1.2); this.held = false; if (this.x <= -1.2 && this.slip <= 0) this.stumble('Swept sideways. Grip the rail next time.'); }
          if (this.gust <= 0 && this.held) g.add(20, 'Held fast');
        } else this.x = damp(this.x, inp.mx * 0.4, 2, dt);
      } else this.x = damp(this.x, inp.mx * 0.4, 2, dt);
      this.v = damp(this.v, this.slip > 0 ? 0 : top, 6, dt);
      rate = this.v / (T.stairClimbMs * 1.25);
    }
    this.dist += this.v * dt;
    if (this.kind !== 'slide') { this.stepT += this.v * dt; if (this.stepT > 1.8) { this.stepT = 0; g.emit('step', { surf: this.ladder ? 'rung' : 'hard', k: 0.6 }); } }
    if (rate > 0.1) g.idleT = 0;
    this.u = Math.min(1, this.u + rate * boost * g.pace * dt / this.len);
    g.tasks[0].k = this.u;
    this.place();
    if (this.u >= 1) { this.warn = ''; g.complete(g.tasks[0], { perfect: this.clean }); }
  }
  stumble(text) { this.slip = 1.5; this.clean = false; this.x *= 0.5; this.v *= 0.4; this.g.emit('stumble'); this.g.emit('warn', { text }); }
  bot() {
    if (this.kind === 'slide') {
      const near = (Math.ceil(this.s) - this.s) * this.len / this.span < 2.2 && Math.ceil(this.s) < this.to;
      return { mx: clamp(-this.x * 3 + 0.3, -1, 1), my: near || this.v > this.safe ? 0 : 1, act: this.v > this.safe * (near ? 0.9 : 1.3) };
    }
    if (this.kind === 'ladder') return { my: 1, mx: clamp(-this.x * 3, -1, 1) };
    if (this.gust > 0 || this.gustT < 0.3) return { act: true };
    return { my: 1, run: this.stam > 0.6 };
  }
}
