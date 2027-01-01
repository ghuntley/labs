import { audioSession } from '../../audio-session.js';
import { Synth, scoreBar, BAR } from './synth.js';

export class Audio {
  constructor(prefs) {
    this.prefs = prefs; this.level = 0; this.target = 0; this.bar = 0; this.nextT = 0;
    this.session = audioSession({ muted: prefs.muted, connect: (ctx, out) => {
      this.ctx = ctx; this.syn = new Synth(ctx, out); this.apply(); this.syn.startAmbience();
      clearInterval(this.timer); this.nextT = 0; this.timer = setInterval(() => this.pump(), 120);
    } });
  }
  apply() {
    const p = this.prefs; this.session.mute(p.muted);
    if (!this.syn) return;
    this.syn.music.gain.value = p.music * 1.5; this.syn.sfx.gain.value = p.sfx;
  }
  play(n, o) { if (this.syn && !this.prefs.muted && this.prefs.sfx > 0 && this.ctx.state === 'running') { try { this.syn.play(n, this.ctx.currentTime + 0.005, o); } catch (e) { console.warn(e); } } }
  pump() {
    if (!this.syn || this.ctx.state !== 'running' || this.prefs.muted || this.prefs.music <= 0) return;
    const now = this.ctx.currentTime;
    if (this.nextT < now) this.nextT = now + 0.08;
    if (this.nextT - now < 0.4) {
      // intensity only shifts on bar lines
      this.level += Math.max(-0.2, Math.min(0.45, this.target - this.level));
      scoreBar(this.syn, this.nextT, this.bar++, this.level);
      this.nextT += BAR;
    }
  }
}
