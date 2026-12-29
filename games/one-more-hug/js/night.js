import { chart } from './songs.js';
import { T, mix } from './tuning.js';

const epsilon = 1e-8;
export function letter(accuracy) {
  return accuracy >= 95 ? 'S' : accuracy >= 87 ? 'A' : accuracy >= 75 ? 'B' : accuracy >= T.clearPercent ? 'C' : 'D';
}

export class Night {
  constructor(emit = () => {}, score = chart()) {
    this.emit = emit;
    this.chart = score;
    this.t = this.next = this.streak = this.tucks = this.saved = 0;
    this.earned = [];
    this.score = this.maxCombo = this.credit = this.stepIndex = 0;
    this.counts = { perfect: 0, great: 0, good: 0, miss: 0 };
    this.pressAt = this.patAt = this.droppedAt = -Infinity;
    this.patSec = T.patSec;
    this.hug = this.quilt = 0;
    this.done = this.paused = this.noisy = this.spare = this.hugging = this.kiss = false;
  }
  get cue() { return this.chart.cues[this.next]; }
  get step() { return this.chart.steps[this.stepIndex]; }
  get delta() { return this.cue?.at - this.t; }
  get stars() { return this.earned.length; }
  get perfect() { return this.counts.perfect; }
  get multiplier() { return Math.min(T.maxMultiplier, 1 + Math.floor(this.streak / T.comboStepHits)); }
  get accuracy() { return this.next ? this.credit / this.next : 0; }
  get grade() { return letter(this.accuracy); }
  get cleared() { return this.done && this.accuracy >= T.clearPercent; }
  // At fast subdivisions the midpoint belongs to the nearer note. A late
  // miss must never swallow an accurately timed press for the next star.
  get windowSec() { return this.chart.level.goodSec + (this.next === 0 ? T.firstBonusSec : 0); }
  get early() {
    const prev = this.chart.cues[this.next - 1];
    return Math.min(this.windowSec + this.chart.level.bufferSec, prev ? (this.cue.at - prev.at) / 2 : Infinity);
  }
  get late() {
    const next = this.chart.cues[this.next + 1];
    return Math.min(this.windowSec + this.chart.level.bufferSec, next ? (next.at - this.cue.at) / 2 : Infinity);
  }
  get canReach() { return this.cue?.kind === 'release' && this.delta >= T.minHugSec; }
  get releaseReady() { return this.delta <= this.early + epsilon; }
  get prompt() {
    const pose = this.chart.poses;
    if (this.t >= pose.peekSec) return '…Dad?';
    if (this.t >= pose.stillSec) return 'Finally…';
    if (this.t >= pose.hushSec) return 'Shhh… don’t tap';
    if (!this.cue || this.cue.kind === 'quiet') return 'Hands off…';
    if (this.cue.kind === 'release') {
      if (!this.hugging) return this.canReach ? 'Hold now!' : 'Here we go…';
      return this.releaseReady ? 'Release' : 'Keep holding…';
    }
    return { pat: 'Tap to pat', hug: 'Hold for a hug', tuck: 'Tap to tuck' }[this.cue.kind];
  }
  resolve(grade) {
    const { kind, at } = this.cue;
    this.pending = null;
    this.next++;
    if (grade === 'miss' && this.spare && (kind === 'pat' || kind === 'tuck')) {
      this.spare = false;
      this.saved++;
      grade = 'shared';
    }
    const rating = grade === 'shared' ? 'good' : grade;
    this.counts[rating]++;
    if (grade === 'miss') this.streak = 0;
    else {
      this.earned.push(grade);
      this.streak++;
      this.maxCombo = Math.max(this.maxCombo, this.streak);
      this.credit += T.points[rating];
      this.score += T.points[rating] * this.multiplier;
      if (kind === 'tuck') this.tucks++;
      if (kind === 'pat' || kind === 'tuck') {
        this.patAt = this.t;
        this.patSec = Math.min(T.patSec, this.cue.at - at);
      }
      if (kind === 'release') this.kiss = true;
    }
    if (kind === 'release') this.hugging = false;
    this.emit(kind, grade);
  }
  hit(delta) {
    const { perfectSec, greatSec } = this.chart.level;
    if (this.cue.kind === 'hug') this.hugging = true;
    this.earlyHit = delta > 0;
    const error = Math.abs(delta);
    this.resolve(error <= perfectSec + epsilon ? 'perfect' : error <= greatSec + epsilon ? 'great' : 'good');
  }
  press() {
    if (this.paused || this.done || !this.cue || this.hugging) return;
    this.pressAt = this.t;
    const { kind } = this.cue;
    if (kind === 'quiet') {
      if (this.t >= this.chart.poses.hushSec) this.noisy = true;
      this.emit('shh');
    } else if (kind === 'release') {
      // A late reach or a fumbled finger needn't cost the whole embrace.
      if (this.canReach || this.t - this.droppedAt <= T.regripSec + epsilon) {
        this.hugging = true;
        this.emit('reach');
      } else this.emit('wait');
    } else if (this.delta > this.early + epsilon) this.emit('wait');
    else if (this.delta <= this.windowSec + epsilon) this.hit(this.delta);
    else {
      this.pending = { delta: this.delta };
      this.emit('press');
    }
  }
  lift() {
    if (this.paused || this.done) return;
    if (this.cue?.kind === 'hug') this.pending = null;
    if (!this.hugging) return;
    this.hugging = false;
    this.droppedAt = this.t;
    if (this.releaseReady) this.hit(this.delta);
    else this.emit('letgo');
  }
  cancel() {
    this.pending = null;
    if (this.hugging) this.droppedAt = this.t;
    this.hugging = false;
  }
  pause() {
    this.cancel();
    this.paused = true;
    this.spare = false;
  }
  // Sample the transport on input edges as well as frames. A delayed frame
  // consumes expired events once, never slows the score or shifts a deadline.
  advanceTo(seconds) {
    if (this.paused || this.done || seconds <= this.t) return;
    const dt = seconds - this.t;
    this.t = Math.min(seconds, this.chart.durationSec);
    while (this.chart.steps[this.stepIndex + 1]?.at <= this.t) this.stepIndex++;
    while (this.cue) {
      if (this.cue.kind === 'quiet') {
        if (this.delta <= epsilon) this.resolve(this.noisy ? 'miss' : 'perfect');
        break;
      }
      if (this.pending && this.delta <= this.windowSec + epsilon) this.hit(this.pending.delta);
      else if (this.delta < -this.late - epsilon) this.resolve('miss');
      else break;
    }
    const held = this.hugging || (this.cue?.kind === 'release' && this.t - this.droppedAt < T.regripSec);
    this.hug = mix(this.hug, Number(held), 1 - Math.exp(-T.hugPerSec * dt));
    this.quilt = mix(this.quilt, this.tucks / this.chart.tuckCount, 1 - Math.exp(-T.tuckPerSec * dt));
    if (this.t >= this.chart.durationSec) { this.cancel(); this.done = true; }
  }
}
