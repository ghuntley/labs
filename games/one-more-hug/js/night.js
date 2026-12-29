import { T, mix } from './tuning.js';

export const cues = [
  ...T.patsSec.map(at => ({ at, kind: 'pat' })),
  { at: T.hugSec, kind: 'hug' }, { at: T.releaseSec, kind: 'release' },
  ...T.tucksSec.map(at => ({ at, kind: 'tuck' })),
  { at: T.stillSec, kind: 'quiet' },
];
const epsilon = 1e-8;

export class Night {
  constructor(emit = () => {}) {
    this.emit = emit;
    this.t = this.ticks = this.next = this.stars = this.perfect = this.streak = this.tucks = this.saved = 0;
    this.pressAt = this.patAt = this.droppedAt = -Infinity;
    this.hug = this.quilt = 0;
    this.done = this.paused = this.noisy = this.spare = this.hugging = this.kiss = false;
  }
  get cue() { return cues[this.next]; }
  get delta() { return this.cue?.at - this.t; }
  get early() { return T.windowSec + (this.next === 0 ? T.firstBonusSec : 0); }
  get late() { return this.early + T.lateGraceSec; }
  get canReach() {
    return this.cue?.kind === 'release' && this.delta >= T.minHugSec;
  }
  get releaseReady() { return this.delta <= this.early + T.bufferSec + epsilon; }
  get prompt() {
    if (this.t >= T.peekSec) return '…Dad?';
    if (this.t >= T.stillSec) return 'Finally…';
    if (this.t >= T.hushSec) return 'Shhh… don’t tap';
    if (!this.cue || this.cue.kind === 'quiet') return 'Hands off…';
    if (this.cue.kind === 'release') {
      if (!this.hugging) return this.canReach ? 'Hold now!' : 'Here we go…';
      return this.releaseReady ? 'Release' : 'Keep holding…';
    }
    return { pat: 'Tap to pat', hug: 'Hold for a hug', tuck: 'Tap to tuck' }[this.cue.kind];
  }
  resolve(grade) {
    const { kind } = this.cue;
    this.pending = null;
    this.next++;
    if (grade === 'miss' && this.spare && (kind === 'pat' || kind === 'tuck')) {
      this.spare = false;
      this.saved++;
      grade = 'shared';
    }
    if (grade === 'miss') this.streak = 0;
    else {
      this.stars++;
      this.streak++;
      if (grade === 'perfect') this.perfect++;
      if (kind === 'tuck') this.tucks++;
      if (kind === 'pat' || kind === 'tuck') this.patAt = this.t;
      if (kind === 'release') this.kiss = true;
    }
    if (kind === 'release') this.hugging = false;
    this.emit(kind, grade);
  }
  hit(delta) {
    if (this.cue.kind === 'hug') this.hugging = true;
    this.resolve(Math.abs(delta) <= T.perfectSec + epsilon ? 'perfect' : delta > 0 ? 'early' : 'late');
  }
  press() {
    if (this.paused || this.done || !this.cue || this.hugging) return;
    this.pressAt = this.t;
    const { kind } = this.cue;
    if (kind === 'quiet') {
      if (this.t >= T.hushSec) this.noisy = true;
      this.emit('shh');
    } else if (kind === 'release') {
      // A late reach or a fumbled finger needn't cost the whole embrace.
      if (this.canReach || this.t - this.droppedAt <= T.regripSec + epsilon) {
        this.hugging = true;
        this.emit('reach');
      } else this.emit('wait');
    } else if (this.delta <= this.early + epsilon) this.hit(this.delta);
    else if (this.delta <= this.early + T.bufferSec + epsilon) {
      this.pending = { delta: this.delta };
      this.emit('press');
    } else this.emit('wait');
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
  step() {
    if (this.paused || this.done) return;
    this.t = ++this.ticks * T.stepSec;
    if (this.cue?.kind === 'quiet') {
      if (this.t >= T.stillSec) this.resolve(this.noisy ? 'miss' : 'perfect');
    } else if (this.cue) {
      if (this.pending && this.delta <= this.early + epsilon) this.hit(this.pending.delta);
      else if (this.delta < -this.late - epsilon) this.resolve('miss');
      else if (this.delta <= T.tellSec && this.warned !== this.next) {
        this.warned = this.next;
        this.emit('tick');
      }
    }
    const held = this.hugging || (this.cue?.kind === 'release' && this.t - this.droppedAt < T.regripSec);
    this.hug = mix(this.hug, Number(held), 1 - Math.exp(-T.hugPerSec * T.stepSec));
    this.quilt = mix(this.quilt, this.tucks / T.tucksSec.length, 1 - Math.exp(-T.tuckPerSec * T.stepSec));
    if (this.t + epsilon >= T.durationSec) { this.cancel(); this.done = true; }
  }
}
