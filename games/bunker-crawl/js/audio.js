import { audioSession } from '../../audio-session.js';
import { SFX, SFX_RATE, build, cues } from './sfx.js';

const LIMIT = { hit: 3, coin: 3, kill: 3, shoot: 2, swing: 2, zap: 2, pop: 2, boom: 3, grunt: 1, flap: 2, heavy: 2, warn: 2, slam: 2 };
const DUCK = { boss: [0.15, 1.6], bossdead: [0.2, 3], levelup: [0.5, 1], down: [0.3, 1.5], rampage: [0.5, 0.6], phase: [0.5, 0.6] };

export class Sound {
  constructor(prefs) {
    Object.assign(this, { prefs, buf: {}, stems: {}, voices: {}, last: {}, scene: 'camp', heat: 0, coins: 0, coinAt: 0, total: 0 });
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (c, out) => this.connect(c, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -16; comp.ratio.value = 5; comp.attack.value = 0.003; comp.release.value = 0.2; comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.music = ctx.createGain(); this.music.gain.value = 0; this.music.connect(comp);
    this.duckG = ctx.createGain(); this.duckG.connect(this.music);
    this.bus = {};
    for (const s of ['camp', 'base', 'fight']) { const g = ctx.createGain(); g.gain.value = 0; g.connect(this.duckG); this.bus[s] = g; }
    // A short concrete-room reverb shared by every effect.
    const len = Math.floor(ctx.sampleRate * 1.1), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 3; }
    const verb = ctx.createConvolver(); verb.buffer = ir; this.verb = ctx.createGain(); this.verb.gain.value = 0.16;
    this.sfx.connect(this.verb).connect(verb).connect(comp);
    this.apply(); this.mix();
    const names = Object.keys(SFX);
    const slice = () => { const t = performance.now(); while (names.length && performance.now() - t < 6) this.buffer(names.shift()); if (names.length) setTimeout(slice, 40); };
    setTimeout(slice, 60);
    try {
      const w = new Worker(new URL('./studio.js', import.meta.url), { type: 'module' });
      w.onmessage = ({ data: { stem, ch, rate } }) => {
        const b = ctx.createBuffer(2, ch[0].length, rate); ch.forEach((c, i) => b.copyToChannel(c, i));
        const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.connect(this.bus[stem]);
        const at = ctx.currentTime + 0.05;
        if (stem === 'fight' && this.t0 !== undefined) s.start(at, (at - this.t0) % b.duration); else { if (stem === 'base') this.t0 = at; s.start(at); }
        this.stems[stem] = s; if (stem === 'fight') w.terminate();
      };
      w.onerror = () => w.terminate();
    } catch { /* no worker, no music */ }
  }
  buffer(n) {
    if (this.buf[n]) return this.buf[n];
    const d = build(n), b = this.ctx.createBuffer(1, d.length, SFX_RATE); b.copyToChannel(d, 0);
    return (this.buf[n] = b);
  }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.sfx.gain.setTargetAtTime(this.prefs.sfx * 0.8, t, 0.03);
    this.music.gain.setTargetAtTime(this.prefs.music * 0.6 * (this.quiet ? 0.5 : 1), t, 0.2);
  }
  setScene(scene, quiet = false) { if (scene !== this.scene || quiet !== this.quiet) { this.scene = scene; this.quiet = quiet; if (scene === 'camp') this.heat = 0; this.apply(); this.mix(); } }
  setHeat(h) { h = Math.round(h * 4) / 4; if (h !== this.heat) { this.heat = h; this.mix(); } }
  mix() {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, c = this.scene === 'camp';
    this.bus.camp.gain.setTargetAtTime(c ? 1 : 0, t, 0.6);
    this.bus.base.gain.setTargetAtTime(c ? 0 : 1 - this.heat * 0.35, t, 0.6);
    this.bus.fight.gain.setTargetAtTime(c ? 0 : this.heat * 0.85, t, this.heat > 0 ? 0.4 : 1.5);
    this.verb.gain.setTargetAtTime(c ? 0.05 : 0.16, t, 0.3);
  }
  play(name, gain = 1, rate = 1, delay = 0, pan = 0) {
    const ctx = this.ctx;
    if (!ctx || this.prefs.muted || !this.prefs.sfx || !SFX[name]) return;
    const now = ctx.currentTime, fam = name.replace(/\d$/, '');
    const v = (this.voices[fam] = (this.voices[fam] || []).filter(e => e > now));
    if (v.length >= (LIMIT[fam] || 2) || now - (this.last[fam] ?? -1) < (fam === 'refuse' ? 0.3 : 0.035)) return;
    this.last[fam] = now;
    const b = this.buffer(name), s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = b; s.playbackRate.value = rate; g.gain.value = gain; s.connect(g);
    if (Math.abs(pan) > 0.05 && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.7, Math.min(0.7, pan)); g.connect(p).connect(this.sfx); } else g.connect(this.sfx);
    s.start(now + delay);
    v.push(now + delay + Math.min(0.35, b.duration / rate));
  }
  duck(depth, hold) {
    if (!this.ctx) return;
    const g = this.duckG.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(depth, t, 0.03); g.setTargetAtTime(1, t + hold, 0.5);
  }
  event(e, g) {
    if (!this.ctx) return;
    let pan = 0, att = 1;
    if (g && e.x !== undefined) {
      const dx = e.x - g.p.x, dz = e.z - g.p.z, d = Math.hypot(dx, dz);
      if (d > 30 && !DUCK[e.type] && e.type !== 'cleared') return;
      pan = (dx - dz) * 0.707 / 12; att = 1 / (1 + Math.max(0, d - 6) * 0.12);
    }
    if (e.type === 'pickup' && e.k === 'scrip') { const now = this.ctx.currentTime; this.coins = now - this.coinAt < 0.8 ? this.coins + 1 : 0; this.coinAt = now; e = { ...e, streak: this.coins }; }
    for (const [n, gain, rate, delay] of cues(e)) this.play(n, gain * att, rate, delay || 0, pan);
    const dk = DUCK[e.type] || (e.type === 'drop' && e.r >= 4 ? [0.4, 1.2] : null);
    if (dk) this.duck(...dk);
  }
}
