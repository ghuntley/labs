import { audioSession } from '../../audio-session.js';
import { SFX, SFX_RATE, build, cues } from './sfx.js';

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.buf = {}; this.stems = {}; this.voices = {}; this.lift = 0; this.heat = 0; this.last = {};
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (c, out) => this.connect(c, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.music = ctx.createGain(); this.music.connect(comp);
    this.duckG = ctx.createGain(); this.duckG.connect(this.music);
    this.liftG = ctx.createGain(); this.liftG.gain.value = 0; this.liftG.connect(this.duckG);
    this.music.gain.value = 0;
    // wind bed
    const len = ctx.sampleRate * 2, nb = ctx.createBuffer(1, len, ctx.sampleRate), d = nb.getChannelData(0);
    let b = 0; for (let i = 0; i < len; i++) { b = (b + (Math.random() * 2 - 1) * 0.05) * 0.995; d[i] = b * 3; }
    const src = ctx.createBufferSource(); src.buffer = nb; src.loop = true;
    this.windF = ctx.createBiquadFilter(); this.windF.type = 'bandpass'; this.windF.frequency.value = 400; this.windF.Q.value = 0.8;
    this.windG = ctx.createGain(); this.windG.gain.value = 0;
    src.connect(this.windF).connect(this.windG).connect(this.sfx); src.start();
    this.apply();
    // Build the common sounds first, the rest in idle slices.
    const names = Object.keys(SFX);
    const slice = () => { const t = performance.now(); while (names.length && performance.now() - t < 8) this.buffer(names.shift()); if (names.length) setTimeout(slice, 30); };
    ['click', 'swoop0', 'bonk0', 'chime'].forEach(n => this.buffer(n));
    setTimeout(slice, 50);
    this.loadMusic();
  }
  buffer(name) {
    if (this.buf[name]) return this.buf[name];
    const data = build(name), b = this.ctx.createBuffer(1, data.length, SFX_RATE);
    b.copyToChannel(data, 0);
    return (this.buf[name] = b);
  }
  loadMusic() {
    if (this.worker || this.stems.base) return;
    try { this.worker = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' }); } catch { return; }
    this.worker.onmessage = ({ data: { stem, ch, rate } }) => {
      const b = this.ctx.createBuffer(2, ch[0].length, rate);
      ch.forEach((c, i) => b.copyToChannel(c, i));
      const s = this.ctx.createBufferSource(); s.buffer = b; s.loop = true;
      s.connect(stem === 'base' ? this.duckG : this.liftG);
      if (stem === 'base') { this.t0 = this.ctx.currentTime + 0.05; s.start(this.t0); }
      else { const off = (this.ctx.currentTime + 0.05 - this.t0) % b.duration; s.start(this.ctx.currentTime + 0.05, off); this.worker.terminate(); }
      this.stems[stem] = s;
    };
    this.worker.onerror = () => { this.worker?.terminate(); };
  }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.prefs.sfx, t, 0.03);
    this.music.gain.setTargetAtTime(this.prefs.music * 0.55 * (this.quiet ? 0.6 : 1), t, 0.15);
  }
  setQuiet(q) { if (q !== this.quiet) { this.quiet = q; this.apply(); } }
  play(name, gain = 1, rate = 1, delay = 0, pan = 0) {
    const ctx = this.ctx;
    if (!ctx || this.prefs.muted || !this.prefs.sfx || ctx.state !== 'running' && ctx.state !== 'suspended') return;
    const now = ctx.currentTime, fam = name.replace(/\d$/, '');
    // Limit pile-ups of the same family.
    const v = (this.voices[fam] = (this.voices[fam] || []).filter(e => e > now));
    if (v.length >= (fam === 'yelp' ? 2 : 3)) return;
    if (fam === 'refuse' && now - (this.last.refuse || 0) < 0.25) return;
    this.last[fam] = now;
    const b = this.buffer(name), s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain;
    s.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p).connect(this.sfx); }
    else g.connect(this.sfx);
    s.start(now + delay);
    v.push(now + delay + Math.min(0.4, b.duration / rate));
  }
  duck(depth = 0.5, hold = 0.4) {
    if (!this.ctx) return;
    const g = this.duckG.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.02); g.setTargetAtTime(1, t + hold, 0.3);
  }
  event(e) {
    if (!this.ctx) return;
    const pan = e.type === 'bell' ? 0.7 : e.x !== undefined ? e.x / 12 : 0;
    for (const [n, g, r, d] of cues(e)) this.play(n, g, r, d || 0, pan);
    if (e.type === 'hurt' || e.type === 'cassowary' || (e.type === 'hit' && e.ambush)) this.duck(0.45, e.type === 'cassowary' ? 1.2 : 0.4);
  }
  // Continuous layers: wind follows airspeed, the lift stem follows the heat.
  drive(speed, heat) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.windG.gain.setTargetAtTime(speed * 0.5, t, 0.08);
    this.windF.frequency.setTargetAtTime(300 + speed * 900, t, 0.1);
    if (Math.abs(heat - this.heat) > 0.05) { this.heat = heat; this.liftG.gain.setTargetAtTime(heat * 0.8, t, 0.6); }
  }
}
