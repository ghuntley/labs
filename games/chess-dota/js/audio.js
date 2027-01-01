import { audioSession } from '../../audio-session.js';
import { Synth, scoreBar, BAR } from './synth.js';
import { F } from './tuning.js';

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.level = 0; this.target = 0; this.bar = 0; this.next = 0;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (ctx, out) => {
      this.ctx = ctx; this.syn = new Synth(ctx, out, { maxVoices: F.maxVoices, jitter: F.pitchJitter });
      const duck = this.syn.duck.bind(this.syn); this.syn.duck = F.on.ducking ? t => duck(t, F.duckDepth, F.duckSec) : () => {};
      this.apply(); this.timer = setInterval(() => this.pump(), 150);
    } });
  }
  apply() {
    const p = this.prefs; this.session.mute(p.muted);
    if (!this.syn) return;
    this.syn.music.gain.value = p.music * 1.1; this.syn.sfx.gain.value = p.sfx;
  }
  play(n, o) {
    if (!this.syn || this.prefs.muted || this.prefs.sfx <= 0 || this.ctx.state !== 'running') return;
    try { this.syn.play(n, this.ctx.currentTime + 0.005, o); } catch (e) { console.warn(e); }
  }
  pump() {
    if (!this.syn || this.ctx.state !== 'running' || this.prefs.muted || this.prefs.music <= 0) return;
    const now = this.ctx.currentTime;
    if (this.next < now) this.next = now + 0.1;
    if (this.next - now < 0.5) {
      // intensity changes only on the bar line
      this.level += Math.max(-0.15, Math.min(0.4, this.target - this.level));
      scoreBar(this.syn, this.next, this.bar++, this.level);
      this.next += BAR;
    }
  }
}
