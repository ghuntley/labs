// Live audio: buses, voice limiting, ducking and a look-ahead sequencer.
import { audioSession } from '../../audio-session.js';
import { SFX, SONGS, cueFor, musicStep, makeBus, playCue } from './synth.js';

const BIG = new Set(['solve', 'bigboom', 'eureka', 'boss', 'win', 'relay', 'boom']);
export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.ctx = null; this.last = {}; this.song = 0; this.want = 0; this.layer = 0; this.wantLayer = 0; this.i = 0; this.streak = 0; this.streakT = 0; this.vary = 0;
    this.session = audioSession({ muted: !!prefs.muted, gain: 0.9, connect: (ctx, out) => this.init(ctx, out) });
  }
  get muted() { return !!this.prefs.muted; }
  init(ctx, out) {
    this.ctx = ctx; this.bus = makeBus(ctx, out); this.apply();
    this.next = ctx.currentTime + 0.1;
    this.timer = setInterval(() => this.tick(), 40);
  }
  apply() {
    if (!this.ctx) return;
    this.bus.sfx.gain.value = this.prefs.sfx * 0.9; this.bus.mus.gain.value = this.prefs.music * 0.6;
  }
  mute(m) { this.prefs.muted = m; this.session.mute(m); }
  music(song, layer) { this.want = song; this.wantLayer = layer; }
  tick() {
    const c = this.ctx; if (!c || c.state !== 'running') return;
    if (this.next < c.currentTime - 0.2) this.next = c.currentTime + 0.05;
    while (this.next < c.currentTime + 0.16) {
      if (this.i % 8 === 0) { // change on the half bar
        if (this.want !== this.song) { this.song = this.want; this.i = 0; }
        this.layer = this.wantLayer;
      }
      if (this.layer >= 0 && this.prefs.music > 0 && !this.prefs.muted) musicStep(c, this.bus.mus, this.next, this.song, this.i, this.layer);
      this.i++; this.next += 60 / SONGS[this.song].bpm / 4;
    }
  }
  play(name, n = 0, gap = 0.03, vol = 1) {
    const c = this.ctx; if (!c || !SFX[name] || this.prefs.muted || c.state !== 'running') return;
    const t = c.currentTime;
    if (t - (this.last[name] ?? -9) < Math.max(gap, 0.025)) return;
    this.last[name] = t;
    if (name === 'pickup') { this.streak = t - this.streakT < 0.8 ? this.streak + 1 : 0; this.streakT = t; n = this.streak; }
    this.vary = (this.vary + 1 + Math.floor(Math.random() * 3)) % 5;
    let root = SONGS[this.song].root; while (root > 60) root -= 12; while (root < 53) root += 12;
    playCue(c, this.bus.sfx, name, t + 0.005, { k: [1, 1.06, 0.95, 1.03, 0.97][this.vary], n, root }, vol);
    if (BIG.has(name) && vol === 1) { const g = this.bus.duck.gain; g.cancelScheduledValues(t); g.setTargetAtTime(0.55, t, 0.02); g.setTargetAtTime(1, t + 0.3, 0.25); }
  }
  event(e, me) { const q = cueFor(e, me); if (q) this.play(q[0], q[1] || 0, q[2] || 0.03, q[3] || 1); }
}
