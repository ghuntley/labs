import { tuning } from "./tuning.js";

const { timedStrikes, scoring, holdGrace, slideStrum, timingCalls, stage } = tuning;
const dispatchSec = () => timedStrikes.enabled ? timedStrikes.maxDispatchSec : 0;

// DOM event stamps and performance.now() share an origin on modern browsers.
// A missing stamp or a legacy epoch stamp can't tell us the dispatch delay.
export function eventSongSec(songSec, nowSec, stampSec, sinceSec) {
  if (!(stampSec > 0 && stampSec <= nowSec)) return songSec;
  if (stampSec < sinceSec) return null; // Queued before this song or during pause.
  return songSec - Math.min(nowSec - stampSec, dispatchSec());
}

export const laneAt = xLanes => Math.min(3, Math.max(0, Math.floor(xLanes)));

// The audio clock drives every scoring decision, including between paints. The
// renderer only observes the notes and responds to one-shot judgements.
export class Rhythm {
  constructor(chart, spb, judge = () => {}) {
    this.spb = spb;
    this.notes = chart.map(({ b, lane, hold }) => ({
      t: b * spb, lane, end: (b + hold) * spb, hold: hold > 0, state: 0, holding: false,
    }));
    this.judge = judge;
    this.next = 0;
    this.score = this.combo = this.maxCombo = 0;
    this.counts = { perfect: 0, good: 0, miss: 0 };
    this.crowd = scoring.initialCrowdRatio;
    this.holds = new Set();
    this.sources = new Map(); // Numeric pointer IDs and string key codes never alias.
    this.held = [0, 0, 0, 0];
    this.pressedSec = Array(4).fill(-Infinity);
    this.paused = this.done = false;
  }

  get active() { return !this.done && !this.paused && this.crowd > 0; }
  get multiplier() {
    return Math.min(scoring.maxMultiplierRatio, 1 + Math.floor(this.combo / scoring.multiplierStepNotes));
  }

  tick(songSec) {
    // Don't commit a miss or a tail ahead of a still-in-flight input. This
    // delays automatic decisions only, never a tap, and doesn't widen a hit.
    if (this.active) this.advance(songSec - dispatchSec());
  }

  advance(t) {
    for (const n of this.holds) {
      // Round the elapsed total, not a frame's worth of points. An early hit
      // can't farm the lead-in, and the last partial interval is never lost.
      const elapsedSec = Math.max(0, Math.min(t, n.end) - n.startSec);
      const earned = Math.round(elapsedSec * holdGrace.sustainPointsPerSec * n.multiplier);
      if (earned > n.paid) {
        this.score += earned - n.paid;
        n.paid = earned;
      }
      if (t >= n.end) this.endHold(n, true);
    }
    while (this.next < this.notes.length && this.crowd > 0) {
      const n = this.notes[this.next];
      if (!n.state && t <= n.t + timedStrikes.goodWindowSec) break;
      if (!n.state) this.miss(n);
      this.next++;
    }
  }

  miss(n) {
    n.state = 2;
    this.combo = 0;
    this.counts.miss++;
    this.crowd = Math.max(0, this.crowd - scoring.missCostRatio);
    this.judge("miss", n.lane);
  }

  strike(lane, t) {
    if (!this.active) return;
    this.advance(t);
    if (!this.active) return;
    let best;
    for (let i = this.next; i < this.notes.length; i++) {
      const n = this.notes[i];
      if (t < n.t - timedStrikes.goodWindowSec) break;
      if (n.state || n.lane !== lane) continue;
      // Bondi has overlapping windows. Prefer the closer beat (ties go to
      // the first); a subsequent tap must never play the pair backwards.
      if (best) {
        if (!timedStrikes.enabled || t <= (best.t + n.t) / 2) break;
        this.miss(best);
        if (!this.active) return;
      }
      best = n;
    }
    if (!best) {
      this.crowd = Math.max(0, this.crowd - scoring.strayCostRatio);
      this.judge("stray", lane, this.nearbyError(lane, t));
      return;
    }
    const perfect = t >= best.t - timedStrikes.perfectWindowSec && t <= best.t + timedStrikes.perfectWindowSec;
    const grade = perfect ? "perfect" : "good";
    best.state = 1;
    this.combo++;
    this.maxCombo = Math.max(this.maxCombo, this.combo);
    this.counts[grade]++;
    this.score += (perfect ? scoring.perfectPoints : scoring.goodPoints) * this.multiplier;
    this.crowd = Math.min(1, this.crowd + (perfect ? scoring.perfectGainRatio : scoring.goodGainRatio));
    if (best.hold) {
      best.holding = true;
      best.startSec = Math.max(t, best.t);
      best.multiplier = this.multiplier;
      best.paid = 0;
      this.holds.add(best);
    }
    this.judge(grade, lane, t - best.t);
  }

  nearbyError(lane, t) {
    let error;
    for (const n of this.notes) {
      if (n.t > t + timingCalls.hintWindowSec) break;
      if (n.lane !== lane || n.state === 1 || n.t < t - timingCalls.hintWindowSec) continue;
      if (error === undefined || Math.abs(t - n.t) < Math.abs(error)) error = t - n.t;
    }
    return error;
  }

  endHold(n, completed) {
    n.holding = false;
    n.completed = completed;
    this.holds.delete(n);
    if (completed) this.score += holdGrace.completionPoints * n.multiplier;
    this.judge(completed ? "held" : "drop", n.lane);
  }

  lift(lane, t, cancelled = false) {
    if (!this.active) return;
    this.advance(t);
    for (const n of this.holds) {
      if (n.lane !== lane) continue;
      // Grace earns the tail bonus, never points for unplayed sustain time.
      this.endHold(n, !cancelled && holdGrace.enabled && t >= n.end - holdGrace.releaseGraceSec);
    }
  }

  press(source, lane, t) {
    if (!this.active || this.sources.has(source)) return;
    this.sources.set(source, lane);
    this.held[lane]++;
    this.pressedSec[lane] = t;
    this.strike(lane, t);
  }

  slide(source, xLanes, t) {
    const from = this.sources.get(source);
    if (!this.active || !slideStrum.enabled || from === undefined) return;
    const margin = slideStrum.edgeMarginLanes;
    if (xLanes >= from - margin && xLanes < from + 1 + margin) return;
    const to = laneAt(xLanes);
    if (from === to) return;
    this.release(source, t);
    this.press(source, to, t); // One destination, never strum skipped lanes.
  }

  release(source, t, cancelled = false) {
    const lane = this.sources.get(source);
    if (lane === undefined) return;
    this.sources.delete(source);
    if (--this.held[lane] === 0) this.lift(lane, t, cancelled);
  }

  padStrength(lane, t) {
    const floor = this.held[lane] ? stage.heldPadRatio : 0;
    const elapsedSec = Math.max(0, t - this.pressedSec[lane]);
    return Math.max(floor, 1 - elapsedSec / stage.padFadeSec);
  }

  clearInputs() {
    this.sources.clear();
    this.held.fill(0);
    this.pressedSec.fill(-Infinity);
    for (const n of this.holds) n.holding = false;
    this.holds.clear();
  }

  pause(on, t) {
    if (this.done) return;
    if (on) {
      if (this.active) this.advance(t);
      this.clearInputs(); // A pause is never a graceful lift.
    }
    this.paused = on;
  }

  finish() {
    this.done = true;
    this.clearInputs();
  }
}
