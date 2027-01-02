// Small timing rules shared by the play controllers, kept pure so they can be tested.
import { T, FEEL } from './tuning.js';

/** One queued input that survives a short busy spell. The newest press wins. */
export class Buffer {
  constructor(windowS = T.bufferS) { this.w = windowS; this.item = null; this.age = 0; }
  push(item) { if (!FEEL.buffer) return; this.item = item; this.age = 0; }
  tick(dt) { if (this.item !== null && (this.age += dt) > this.w) this.item = null; }
  take() { const i = this.item; this.item = null; return i; }
  clear() { this.item = null; }
}

/** Refuses a second press that lands too soon after the first. */
export class Guard {
  constructor(s = T.lineGuardS) { this.s = s; this.t = s; }
  reset() { this.t = 0; }
  tick(dt) { this.t += dt; }
  get open() { return this.t >= this.s; }
}

/** Characters of a line revealed after t seconds. speed 0 means at once. */
export const revealed = (len, t, speed = 1) => (speed <= 0 ? len : Math.min(len, Math.floor(t * T.charsPerS * speed)));
export const autoDelay = len => T.autoAdvanceS + len / 40;

/** Promise-based waits driven by the game clock, so pausing and capture stay in step. */
export class Clock {
  constructor() { this.list = []; this.speed = 1; this.dead = false; }
  wait(s) { return this.dead ? Promise.resolve(false) : new Promise(res => this.list.push({ t: s, res })); }
  tick(dt) {
    if (!this.list.length) return;
    const due = [];
    this.list = this.list.filter(w => ((w.t -= dt * this.speed) <= 0 ? (due.push(w), false) : true));
    for (const w of due) w.res(true);
  }
  kill() { this.dead = true; const l = this.list; this.list = []; for (const w of l) w.res(false); }
}

/** How forgiving timing checks are. level 0 relaxed, 1 standard, 2 strict. Repeated misses widen the window in the story. */
export function leniency(level = 1, zone = 1, misses = 0, assist = true) {
  const base = [T.easyZoneMul, 1, T.hardZoneMul][level] ?? 1;
  return base * zone * (1 + (FEEL.assist && assist ? Math.min(T.assistMax, misses * T.assistPerMiss) : 0));
}

/** Idle seconds before the hint button calls for attention. */
export const hintDelay = (level = 1) => (level === 0 ? T.hintRelaxedS : T.hintAfterS);

/** Grade a press `err` seconds away from the moment: 2 perfect, 1 good, 0 miss. Late presses get a little grace. */
export function grade(err, k = 1) {
  const e = Math.abs(err), late = err > 0 && FEEL.grace ? T.beatGraceS : 0;
  return e <= T.beatPerfectS * k ? 2 : e <= T.beatGoodS * k + late ? 1 : 0;
}

/**
 * A timing check driven by the game clock.
 *  tap:  a marker sweeps back and forth; press as it crosses the middle.
 *  stop: a marker runs once to its mark; press as it arrives.
 *  hold: hold to fill, release inside the band.
 *  pat:  tap for short, hold for long.
 */
export class Timing {
  constructor(kind = 'tap', o = {}) {
    this.kind = kind; this.speed = o.speed || 1; this.k = o.k || 1; this.t = 0; this.held = -1; this.rest = o.lead ?? T.beatLeadS; this.done = false;
    this.at = o.at ?? 0.7; // where the band sits for hold
  }
  get period() { return T.beatPeriodS / this.speed; }
  get span() { return (this.kind === 'hold' ? T.holdS : T.stopS) / this.speed; }
  /** Marker position 0..1. */
  get pos() {
    if (this.kind === 'tap') return 0.5 + 0.5 * Math.sin((this.t / this.period) * Math.PI * 2 - Math.PI / 2);
    if (this.kind === 'stop') return Math.min(1.25, this.t / this.span);
    if (this.kind === 'hold') return this.held < 0 ? 0 : Math.min(1, this.held / this.span);
    return this.held < 0 ? 0 : Math.min(1, this.held / (T.longPressS * 2));
  }
  /** Half-width of the good band in marker units. */
  get band() {
    if (this.kind === 'tap') return Math.min(0.4, T.beatGoodS * this.k / this.period * Math.PI);
    if (this.kind === 'stop') return T.beatGoodS * this.k / this.span;
    return T.holdZone * this.k;
  }
  /** Advance. Returns a result when the check resolves by itself. */
  tick(dt) {
    if (this.done) return null;
    if (this.rest > 0) { this.rest -= dt; return null; }
    this.t += dt;
    if (this.held >= 0) this.held += dt;
    if (this.kind === 'stop' && this.t > this.span + T.beatGoodS * this.k + T.beatGraceS) return this.end(0);
    if (this.kind === 'hold' && this.held > this.span) return this.end(0);
    return null;
  }
  end(g, long = 0) { this.done = true; this.held = -1; return { g, long }; }
  press() {
    if (this.done || this.rest > 0) return null;
    if (this.kind === 'hold' || this.kind === 'pat') { this.held = 0; return null; }
    if (this.kind === 'stop') return this.end(grade(this.t - this.span, this.k));
    // crossings of the middle fall at a quarter and three quarters of each period
    const half = this.period / 2, ph = this.t - this.period / 4, err = ph - Math.round(ph / half) * half;
    return this.end(grade(err, this.k));
  }
  release() {
    if (this.done || this.held < 0) return null;
    if (this.kind === 'pat') return this.end(2, this.held >= T.longPressS ? 1 : 0);
    const e = Math.abs(this.pos - this.at), b = this.band;
    return this.end(e <= b * 0.45 ? 2 : e <= b ? 1 : 0);
  }
  /** Drop a held press without judging it (pause). */
  cancel() { this.held = -1; }
}
