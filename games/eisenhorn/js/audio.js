// Web Audio playback: synthesized effects, ambience and the score.
import { audioSession } from '../../audio-session.js';
import { Cues } from './cues.js';
import { SFX, SR } from './synth.js';
import { T } from '../core/tuning.js';

const LOOPS = { theme: 16 * 240 / 66, inquest: 16 * 240 / 72, dread: 12 * 4, battle: 24 * 240 / 132, lead: 24 * 240 / 132 };
const LEVEL = { theme: 0.8, inquest: 0.55, dread: 0.6, battle: 0.7 };
const AMB = ['engine', 'wind_', 'rain', 'fire', 'hum', 'hall', 'warp'];
const REV = 'eb4eaebd'; // set by tests/eisenhorn/stamp.mjs
const url = n => new URL(`../assets/music/${n}.mp3?v=${REV}`, import.meta.url).href;

export class Sound {
  constructor({ muted = false, music = 0.7, sfx = 0.9, voice = 1 } = {}) {
    this.vol = { music, sfx, voice }; this.muted = muted; this.bufs = {}; this.files = {}; this.voices = 0;
    this.cues = new Cues(); this.want = null; this.cur = null; this.intensity = 0; this.amb = null; this.loops = {};
  }
  start() { this.session ||= audioSession({ muted: this.muted, gain: 0.9, connect: (c, o) => this.connect(c, o) }); }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(out);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(comp);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.vol.music * 0.6; this.musicBus.connect(comp);
    this.under = ctx.createGain(); this.under.connect(this.musicBus);
    this.duck = ctx.createGain(); this.duck.connect(this.under);
    this.voiceBus = ctx.createGain(); this.voiceBus.gain.value = this.vol.voice; this.voiceBus.connect(out);
    this.ambBus = ctx.createGain(); this.ambBus.connect(this.sfxBus);
    const names = ['ui', 'back', 'page', ...Object.keys(SFX).filter(n => !AMB.includes(n))];
    const next = () => { const t = performance.now(); while (names.length && performance.now() - t < 6) this.buffer(names.shift()); if (names.length) setTimeout(next, 30); };
    next();
    if (this.want) this.score(this.want, this.intensity);
    if (this.amb) this.ambience(this.amb);
  }
  buffer(n) {
    if (this.bufs[n] || !this.ctx || !SFX[n]) return this.bufs[n];
    const pcm = SFX[n](), b = this.ctx.createBuffer(1, pcm.length, SR); b.getChannelData(0).set(pcm); return (this.bufs[n] = b);
  }
  loop(n, g, rate = 1) {
    if (!this.ctx) return; let l = this.loops[n];
    if (!l) { if (g <= 0) return; const src = this.ctx.createBufferSource(), gn = this.ctx.createGain(); src.buffer = this.buffer(n); src.loop = true; gn.gain.value = 0; src.connect(gn); gn.connect(this.ambBus); src.start(); l = this.loops[n] = { src, g: gn, v: 0 }; }
    if (Math.abs(l.v - g) > 0.005) { l.v = g; l.g.gain.setTargetAtTime(g, this.ctx.currentTime, 0.4); }
    if (rate !== 1) l.src.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.2);
  }
  ambience(n) { this.amb = n; for (const k of AMB) if (k !== 'engine') this.loop(k, k === n ? 0.16 : 0); }
  file(n) {
    return this.files[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => this.ctx.decodeAudioData(a, res, rej))).catch(() => { delete this.files[n]; return null; });
  }
  setMuted(m) { this.muted = m; this.session?.mute(m); }
  setVolume(k, v) {
    this.vol[k] = v; if (!this.ctx) return;
    const [bus, g] = k === 'music' ? [this.musicBus, v * 0.6] : k === 'voice' ? [this.voiceBus, v] : [this.sfxBus, v];
    bus.gain.setTargetAtTime(g, this.ctx.currentTime, 0.05);
  }
  // Make room for speech.
  speaking(on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = on ? 1 - (1 - T.voiceDuck) * Math.min(1, this.vol.voice * 1.5) : 1;
    this.under.gain.setTargetAtTime(k, t, on ? 0.12 : 0.6);
    this.ambBus.gain.setTargetAtTime(on ? 0.6 : 1, t, on ? 0.12 : 0.6);
  }

  play(name, gain = 1, rate = 1, pan = 0, duck = 0) {
    const ctx = this.ctx; if (!ctx || this.muted || ctx.state !== 'running' || this.voices > 24) return;
    const b = this.buffer(name); if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain; src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    this.voices++; src.onended = () => this.voices--; src.start();
    if (duck) { const t = ctx.currentTime, d = this.duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(1 - 0.45 * duck, t, 0.03); d.setTargetAtTime(1, t + 0.5, 0.5); }
  }
  sting(n) {
    if (!this.ctx) return;
    this.file(n).then(b => { if (!b) return; const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); g.gain.value = 0.45; s.buffer = b; s.connect(g); g.connect(this.musicBus); s.start(); });
  }
  async score(name, intensity = 0) {
    this.want = name; this.intensity = intensity;
    const ctx = this.ctx; if (!ctx) return;
    if (this.cur && this.cur.name !== name) { const o = this.cur; this.cur = null; o.g.gain.setTargetAtTime(0, ctx.currentTime, 0.5); o.srcs.forEach(s => s.stop(ctx.currentTime + 3)); }
    if (!name) return;
    if (!this.cur) {
      if (this.loading === name) return;
      this.loading = name;
      const layers = name === 'battle' ? ['battle', 'lead'] : [name];
      const bufs = await Promise.all(layers.map(l => this.file(l)));
      if (this.loading === name) this.loading = null;
      if (this.want !== name || !bufs[0] || this.cur) return;
      const g = ctx.createGain(); g.gain.value = 0; g.connect(this.duck); g.gain.setTargetAtTime(LEVEL[name], ctx.currentTime, 0.7);
      const cur = { name, g, srcs: [] };
      bufs.forEach((b, i) => {
        if (!b) return;
        const s = ctx.createBufferSource(), lg = ctx.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + LOOPS[layers[i]]);
        lg.gain.value = i ? this.intensity * 0.8 : 1; s.connect(lg); lg.connect(g); s.start(ctx.currentTime + 0.05, 0.5); cur.srcs.push(s);
        if (i) { cur.lead = lg; cur.lv = this.intensity; }
      });
      this.cur = cur;
    }
    const c = this.cur;
    if (c.lead && c.lv !== this.intensity) { c.lv = this.intensity; c.lead.gain.setTargetAtTime(this.intensity * 0.8, ctx.currentTime, 0.8); }
  }
  update(sim, events, dt) {
    if (!sim) { this.loop('engine', 0); return; }
    if (sim.ride) this.loop('engine', sim.p.st === 'dead' ? 0 : 0.18, 0.8 + (sim.p.speed / sim.base - 1) * 0.8 + (sim.air ? 0.2 : 0)); else this.loop('engine', 0);
    for (const c of this.cues.frame(sim, events, dt)) { this.play(c.name, c.gain, c.rate, c.pan, c.duck); if (c.cap) this.onCaption?.(c.cap); }
  }
}
