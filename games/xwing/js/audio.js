// Web Audio playback: synthesized effects and the layered orchestral score.
import { audioSession } from '../../audio-session.js';
import { Cues } from './cues.js';
import { SFX, SR } from './synth.js';

const LOOPS = { theme: 16 * 4 * 60 / 84, battle: 32 * 4 * 60 / 132, lead: 32 * 4 * 60 / 132 };
const REV = '438dfd0b'; // set by tests/xwing/stamp.mjs
const url = n => new URL(`../assets/${n}.mp3?v=${REV}`, import.meta.url).href;

export class Sound {
  constructor({ muted = false, music = 0.7, sfx = 0.9 } = {}) {
    this.vol = { music, sfx }; this.muted = muted; this.bufs = {}; this.files = {}; this.voices = 0;
    this.cues = new Cues(); this.want = null; this.cur = null; this.intensity = 0;
    this.session = audioSession({ muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(out);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(comp);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.vol.music * 0.75; this.musicBus.connect(comp);
    this.duck = ctx.createGain(); this.duck.connect(this.musicBus);
    this.loops = {};
    // render effects a few at a time so the first click stays responsive
    const names = ['ui', 'back', 'engine', 'rush', ...Object.keys(SFX)];
    const next = () => { const t = performance.now(); while (names.length && performance.now() - t < 8) this.buffer(names.shift()); if (names.length) setTimeout(next, 16); };
    next();
    if (this.want) this.score(this.want, this.intensity);
  }
  buffer(n) {
    if (this.bufs[n] || !this.ctx) return this.bufs[n];
    const pcm = SFX[n](), b = this.ctx.createBuffer(1, pcm.length, SR); b.getChannelData(0).set(pcm); this.bufs[n] = b;
    if (n === 'engine' || n === 'rush') {
      const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.loop = true; g.gain.value = 0; src.connect(g); g.connect(this.sfxBus); src.start(); this.loops[n] = { src, g };
    }
    return b;
  }
  file(n) {
    return this.files[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => this.ctx.decodeAudioData(a, res, rej))).catch(() => { delete this.files[n]; return null; });
  }
  setMuted(m) { this.muted = m; this.session.mute(m); }
  setVolume(k, v) { this.vol[k] = v; if (this.ctx) (k === 'music' ? this.musicBus : this.sfxBus).gain.setTargetAtTime(k === 'music' ? v * 0.75 : v, this.ctx.currentTime, 0.05); }

  play(name, gain = 1, rate = 1, pan = 0, duck = 0) {
    const ctx = this.ctx; if (!ctx || this.muted || ctx.state !== 'running' || this.voices > 26) return;
    const b = this.bufs[name] || (name === 'ui' || name === 'back' ? this.buffer(name) : null); if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain; src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    this.voices++; src.onended = () => this.voices--; src.start();
    if (duck) { const t = ctx.currentTime, d = this.duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(1 - 0.45 * duck, t, 0.03); d.setTargetAtTime(1, t + 0.4, 0.4); }
  }
  sting(n) {
    if (!this.ctx) return;
    this.file(n).then(b => { if (!b) return; const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.musicBus); s.start(); });
  }

  // name: 'theme' | 'battle' | null. intensity fades the heroic layer in.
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
      this.loading = null;
      if (this.want !== name || !bufs[0] || this.cur) return;
      const g = ctx.createGain(); g.gain.value = 0; g.connect(this.duck); g.gain.setTargetAtTime(1, ctx.currentTime, 0.6);
      const t0 = ctx.currentTime + 0.05, cur = { name, g, srcs: [], t0 };
      bufs.forEach((b, i) => {
        if (!b) return;
        const s = ctx.createBufferSource(), lg = ctx.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = 0.5 + LOOPS[layers[i]];
        lg.gain.value = i ? this.intensity : (name === 'battle' ? 0.8 : 1); s.connect(lg); lg.connect(g); s.start(t0, 0.5); cur.srcs.push(s);
        if (i) { cur.lead = lg; cur.lv = this.intensity; }
      });
      this.cur = cur;
      if (name === 'battle') for (const n of ['clear', 'victory', 'defeat']) this.file(n);
    }
    const c = this.cur;
    if (c?.lead && c.lv !== this.intensity) {
      c.lv = this.intensity; const bar = 240 / 132, t = ctx.currentTime, next = c.t0 + Math.ceil((t - c.t0) / bar) * bar;
      c.lead.gain.cancelScheduledValues(t); c.lead.gain.setTargetAtTime(this.intensity, Math.max(t, next - 0.1), 0.5);
    }
  }

  update(g, events, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, on = !!g && g.p.alive, p = g?.p;
    const k = on ? Math.max(0, (p.speed - 150) / 120) : 0;
    const E = this.loops.engine, R = this.loops.rush;
    if (E) { E.g.gain.setTargetAtTime(on ? 0.22 + k * 0.1 : 0, t, 0.15); E.src.playbackRate.setTargetAtTime(on ? 0.7 + p.speed / 400 + Math.abs(p.yr) * 0.05 : 0.7, t, 0.2); }
    if (R) R.g.gain.setTargetAtTime(on ? k * 0.3 + (g.S.air ? 0.05 : 0) : 0, t, 0.2);
    if (g) for (const c of this.cues.frame(g, events, dt)) this.play(c.name, c.gain, c.rate, c.pan, c.duck);
  }
}
