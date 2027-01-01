import { audioSession } from '../../audio-session.js';
import { kit, sfx, playStep, songStep } from './synth.js';
import { FX } from './tuning.js';

export class Sound {
  constructor(prefs) {
    this.prefs = prefs;
    this.song = 'menu'; this.want = 'menu'; this.level = 0; this.wantLevel = 0;
    this.i = 0; this.next = 0; this.last = {};
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4;
    comp.connect(out);
    this.musicBus = ctx.createGain(); this.duckBus = ctx.createGain(); this.sfxBus = ctx.createGain();
    this.musicBus.connect(this.duckBus); this.duckBus.connect(comp); this.sfxBus.connect(comp);
    this.I = kit(ctx, comp);
    this.apply();
    this.timer = setInterval(() => this.pump(), 30);
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(this.prefs.music * 0.6, this.ctx.currentTime, 0.05);
    this.sfxBus.gain.setTargetAtTime(this.prefs.sfx, this.ctx.currentTime, 0.02);
  }
  music(song, level = 0) { this.want = song; this.wantLevel = level; }
  pump() {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    if (this.next < ctx.currentTime - 0.2) this.next = ctx.currentTime + 0.05;
    while (this.next < ctx.currentTime + 0.15) {
      if (this.want !== this.song && (this.i % 4 === 0 || !this.song)) { this.song = this.want; this.i = 0; }
      if (this.i % 16 === 0 || this.wantLevel > this.level && this.i % 4 === 0) this.level = this.wantLevel;
      if (this.song && this.prefs.music > 0 && !this.prefs.muted) playStep(this.I, this.song, this.i, this.next, this.level, this.musicBus);
      this.next += this.song ? songStep(this.song) : 0.1;
      this.i++;
    }
  }
  play(name, n = 0, duck = false) {
    const ctx = this.ctx;
    if (!ctx || this.prefs.muted || !this.prefs.sfx || ctx.state === 'closed') return;
    const t = ctx.currentTime;
    if (t - (this.last[name] ?? -1) < 0.04) return;
    this.last[name] = t;
    sfx(this.I, name, t + 0.005, n, Math.random, this.sfxBus);
    if (duck) {
      const g = this.duckBus.gain;
      g.cancelScheduledValues(t);
      g.setTargetAtTime(10 ** (-FX.duckDb / 20), t, 0.02);
      g.setTargetAtTime(1, t + FX.duckSec, 0.25);
    }
  }
}
