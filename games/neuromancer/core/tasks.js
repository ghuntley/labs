// Short hands-on interactions. Each is driven by the same few inputs.
import { T } from './tuning.js';
import { clamp, sat, rng, hashStr } from './util.js';

// timing: press when the needle crosses the band. hold: keep holding. seq: repeat a pattern.
// steady: keep a drifting marker inside a band.
export const TASKS = {
  timing: { verb: 'Press in the band', n: 3 },
  lock: { base: 'timing', verb: 'Set each pin', n: 3 },
  force: { base: 'timing', verb: 'Strike on the beat', n: 3 },
  key: { base: 'seq', verb: 'Key in the sequence', n: 4 },
  dial: { base: 'seq', verb: 'Dial the number', n: 4 },
  hold: { verb: 'Hold steady', n: 1.6 },
  jack: { base: 'hold', verb: 'Hold to jack in', n: 1.0 },
  steady: { verb: 'Keep it in the band', n: 3 },
  still: { base: 'steady', verb: 'Hold perfectly still', n: 3 },
  tune: { base: 'steady', verb: 'Match the signal', n: 3 },
  aim: { base: 'timing', verb: 'Release at the centre', n: 1 },
  seq: { verb: 'Repeat the pattern', n: 4 },
};

export class Task {
  constructor(kind, { n, quick, assist, seed = 1 } = {}) {
    const d = TASKS[kind] || TASKS.timing; this.kind = kind; this.base = d.base || (TASKS[kind] ? kind : 'timing'); this.verb = d.verb;
    this.n = n || d.n; if (quick) this.n = this.base === 'hold' || this.base === 'steady' ? 0.3 : 1;
    this.r = rng(hashStr(kind) + seed); this.t = 0; this.got = 0; this.miss = 0; this.perfect = 0; this.done = false; this.events = []; this.assist = assist ? 1.5 : 1;
    this.pos = 0; this.dir = 1; this.place();
    if (this.base === 'seq') { this.pattern = Array.from({ length: this.n }, () => this.r.int(0, 3)); this.show = quick ? 0 : 0.6 + this.n * 0.45; }
    if (this.base === 'steady') { this.pos = 0.5; this.vel = 0; this.band = 0.5; }
  }
  get window() { return Math.min(0.6, (T.taskWindow + this.miss * T.taskEase) * this.assist); }
  place() { this.goal = this.kind === 'aim' ? 0.5 : this.r.range(0.25, 0.75); }
  // inp: {press, held, mx, my, pick (0-3 or -1)}
  step(dt, inp) {
    if (this.done) return; this.t += dt;
    switch (this.base) {
      case 'timing': {
        this.pos += this.dir * dt * T.taskSpeed * (1 + this.got * 0.12) / (this.assist > 1 ? 1.3 : 1);
        if (this.pos > 1) { this.pos = 1; this.dir = -1; } if (this.pos < 0) { this.pos = 0; this.dir = 1; }
        if (inp.press && this.t > 0.15) {
          const e = Math.abs(this.pos - this.goal);
          if (e <= this.window / 2) { this.got++; const p = e <= T.taskPerfect / 2 + 0.01; if (p) this.perfect++; this.events.push({ type: p ? 'perfect' : 'good' }); this.place(); }
          else { this.miss++; this.events.push({ type: 'bad' }); }
        }
        break;
      }
      case 'hold': this.got = inp.held || inp.press ? this.got + dt : Math.max(0, this.got - dt * 0.8); break;
      case 'steady': {
        this.band = 0.5 + Math.sin(this.t * 0.9) * 0.22;
        // steer with the stick, or hold to push right against a steady pull left
        const push = (inp.mx || 0) + (inp.my || 0) + (inp.held ? 0.6 : 0);
        if (inp.held) this.holdMode = true; if (inp.mx || inp.my) this.holdMode = false;
        const drift = Math.sin(this.t * 2.3) * 0.25 + Math.sin(this.t * 3.7 + 1) * 0.15 - (this.holdMode ? 0.45 : 0);
        this.vel += ((push * 1.6 + drift * 2) - this.vel) * Math.min(1, dt * 6);
        this.pos = clamp(this.pos + this.vel * dt, 0, 1);
        this.inside = Math.abs(this.pos - this.band) < this.window * 0.75 + 0.04;
        if (this.inside) this.got += dt; else this.miss += dt * 0.5;
        break;
      }
      case 'seq':
        if (this.show > 0) { this.show -= dt; if (inp.press && this.t > 0.3) this.show = 0; break; }
        if (inp.pick >= 0 && inp.pick !== undefined) {
          if (inp.pick === this.pattern[this.got]) { this.got++; this.events.push({ type: 'good', i: inp.pick }); }
          else { this.miss++; this.got = 0; this.show = 0.4 + this.n * 0.45; this.events.push({ type: 'bad', i: inp.pick }); }
        }
        break;
    }
    if (this.got >= this.n) { this.got = this.n; this.done = true; this.events.push({ type: 'done' }); }
  }
  get progress() { return sat(this.got / this.n); }
  get showing() { if (this.base !== 'seq' || this.show <= 0) return -1; const i = this.n - Math.ceil(this.show / 0.45); return i >= 0 && i < this.n && (this.show % 0.45) > 0.1 ? this.pattern[i] : -1; }
  get score() { return Math.max(50, 200 + this.perfect * 100 - Math.floor(this.miss) * 40); }
  pilot() {
    if (this.base === 'timing') return { press: Math.abs(this.pos - this.goal) < 0.03 };
    if (this.base === 'hold') return { held: true };
    if (this.base === 'steady') return { mx: clamp((this.band - this.pos) * 8 - this.vel, -1, 1) };
    return { pick: this.show <= 0 && (this.t * 10 | 0) % 3 === 0 ? this.pattern[this.got] : -1 };
  }
}
