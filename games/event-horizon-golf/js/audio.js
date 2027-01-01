import { audioSession } from '../../audio-session.js';
import { makeBus, CUES, Score } from './synth.js';

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bus = null; this.theme = 'amber'; this.intensity = 0.25; this.last = {};
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    try {
      this.ctx = ctx; this.bus = makeBus(ctx, out);
      this.score = new Score(this.bus, this.theme);
      // continuous layers: flight wind and the black hole's drone
      const src = ctx.createBufferSource(); src.buffer = this.bus.noise; src.loop = true;
      this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.Q.value = 1.2; this.windF.frequency.value = 400;
      this.windG = ctx.createGain(); this.windG.gain.value = 0;
      src.connect(this.windF); this.windF.connect(this.windG); this.windG.connect(this.bus.sfx); src.start();
      this.droneG = ctx.createGain(); this.droneG.gain.value = 0;
      const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 180; lp.Q.value = 4;
      this.droneF = lp;
      for (const [f, type] of [[41.2, 'sawtooth'], [41.5, 'sawtooth'], [61.7, 'triangle']]) { const o = ctx.createOscillator(); o.type = type; o.frequency.value = f; o.connect(lp); o.start(); }
      const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 60; lfo.connect(lg); lg.connect(lp.frequency); lfo.start();
      lp.connect(this.droneG); this.droneG.connect(this.bus.sfx);
      this.apply();
      this.timer = setInterval(() => this.pump(), 120);
    } catch (e) { this.bus = null; }
  }
  pump() {
    if (!this.bus || this.prefs.muted || this.prefs.music <= 0 || this.ctx.state !== 'running') return;
    this.score.intensity += (this.intensity - this.score.intensity) * 0.08;
    this.score.fill(this.ctx.currentTime + 0.4);
  }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.bus) return;
    const t = this.ctx.currentTime;
    this.bus.sfx.gain.setTargetAtTime(this.prefs.sfx * 1.5, t, 0.03);
    this.bus.music.gain.setTargetAtTime(this.prefs.music * 0.5, t, 0.1);
  }
  setTheme(th) { this.theme = th; this.score?.setTheme(th); }
  play(name, k, pan = 0, delay = 0) {
    if (!this.bus || this.prefs.muted || this.prefs.sfx <= 0 || !CUES[name]) return;
    const now = this.ctx.currentTime;
    if (now - (this.last[name] ?? -1) < 0.03) return;
    this.last[name] = now;
    try { CUES[name](this.bus, now + 0.005 + delay, k, pan); } catch { /* never let audio break play */ }
  }
  // speed 0..1.5, well 0..1
  motion(speed, well, active = true) {
    if (!this.bus) return;
    const t = this.ctx.currentTime;
    this.windG.gain.setTargetAtTime(Math.min(0.12, speed * 0.08), t, 0.08);
    this.windF.frequency.setTargetAtTime(250 + speed * 1100, t, 0.08);
    this.droneG.gain.setTargetAtTime(active ? 0.05 + well * 0.22 : 0, t, 0.25);
    this.droneF.frequency.setTargetAtTime(140 + well * 420, t, 0.2);
  }
}
