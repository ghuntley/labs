import { audioSession } from '../../audio-session.js';
import { Synth } from './synth.js';
import { T } from '../core/tuning.js';

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.syn = null; this.want = null; this.wantBed = null; this.cues = null; this.clock = 0; this.last = {};
    if (prefs.silent) return;
    this.session = audioSession({ muted: !!prefs.muted, connect: (ctx, out) => { this.syn = new Synth(ctx, out); this.apply(); this.cur = null; this.curBed = null; this.sync(); } });
    setInterval(() => this.pump(), 200);
  }
  apply() {
    this.session?.mute(!!this.prefs.muted);
    if (!this.syn) return;
    this.syn.mus.gain.value = 0.75 * this.prefs.music; this.syn.sfx.gain.value = this.prefs.sfx; this.syn.amb.gain.value = 0.5 * this.prefs.sfx;
  }
  play(name, k) {
    if (this.cues) { this.cues.push({ t: +this.clock.toFixed(3), name, k }); return; }
    if (!this.syn || this.prefs.muted) return;
    const now = this.syn.now; if (now - (this.last[name] ?? -1) < 0.04) return; this.last[name] = now;
    try { this.syn.play(name, k); } catch { /* audio is optional */ }
  }
  score(name) { if (name === this.want) return; this.want = name; this.cues?.push({ t: +this.clock.toFixed(3), score: name }); this.sync(); }
  bed(kind) { if (kind === this.wantBed) return; this.wantBed = kind; this.cues?.push({ t: +this.clock.toFixed(3), bed: kind }); this.sync(); }
  duck(on) {
    const s = this.syn; if (!s) return; const t = s.c.currentTime;
    s.vox.gain.cancelScheduledValues(t); s.vox.gain.setTargetAtTime(on ? 10 ** (-T.voiceDuckDb / 20) : 1, t, on ? 0.08 : 0.5);
  }
  sync() {
    const s = this.syn; if (!s) return;
    if (this.curBed !== this.wantBed) { this.curBed = this.wantBed; s.bed(this.wantBed); }
    if (this.cur !== this.want) {
      this.cur = this.want; const t = s.c.currentTime;
      if (s.bus) { const old = s.bus; old.gain.setTargetAtTime(0, t, 0.5); setTimeout(() => old.disconnect(), 4000); }
      s.bus = s.c.createGain(); s.bus.gain.value = 0; s.bus.gain.setTargetAtTime(1, t, 0.5); s.bus.connect(s.duckG);
      this.nextT = t + 0.1; this.i = 0;
    }
  }
  pump() {
    const s = this.syn; if (!s || !this.cur || s.c.state !== 'running' || this.prefs.muted) return;
    if (this.nextT < s.c.currentTime - 1) this.nextT = s.c.currentTime + 0.05;
    while (this.nextT < s.c.currentTime + 0.6) this.nextT += s.bar(this.cur, this.i++, this.nextT);
  }
}
