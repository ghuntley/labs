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

/** A bounded stack of undo snapshots. */
export class Undo {
  constructor(limit = T.undoLimit) { this.left = limit; this.stack = []; }
  push(s) { if (FEEL.undo) this.stack.push(s); }
  get can() { return FEEL.undo && this.left > 0 && this.stack.length > 0; }
  pop() { if (!this.can) return null; this.left--; return this.stack.pop(); }
  clear() { this.stack = []; }
}

/** Camera half-height for a close view of a field whose whole-field fit is `full`. Returns `full` when hexes are big enough already. */
export function closeSize(full, hexM, screenH) {
  const px = hexM / (2 * full) * screenH;
  return px >= T.tacHexPx * 0.92 ? full : Math.max(full / T.tacCloseMax, full * px / T.tacHexPx);
}

/** Where to centre one axis of a close view: lean from `at` toward `to`, keep `at` well inside, and stay over the field. */
export function closeAxis(at, to, half, extent) {
  const slack = Math.max(0, extent - half), lean = half * T.tacLeanFrac;
  const f = at + Math.max(-lean, Math.min(lean, (to - at) * 0.5));
  return Math.max(-slack, Math.min(slack, f));
}
