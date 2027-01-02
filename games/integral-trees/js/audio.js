// Web Audio playback: effects, the score and recorded voices.
import { audioSession } from '../../audio-session.js';
import { Cues } from './cues.js';
import { SFX, SR } from './synth.js';
import { TRACKS } from './tracks.js';
import { Voices } from './voice.js';

const REV = 'ab6828ce'; // set by tests/integral-trees/stamp.mjs
const url = n => new URL(`../assets/audio/${n}.mp3?v=${REV}`, import.meta.url).href;
const LOOPS = ['wind', 'burn', 'hum'];
const GAIN = { music: 0.48, sfx: 0.64, voice: 1.2 }; // voices are mastered to peak at 0.8

export class Sound {
  constructor({ muted = false, music = 0.6, sfx = 0.8, voice = 1 } = {}) {
    this.vol = { music, sfx, voice }; this.muted = muted; this.bufs = {}; this.files = {}; this.count = 0;
    this.cues = new Cues(); this.want = null; this.cur = null; this.voices = new Voices(); this.ducked = false;
    this.session = audioSession({ muted, gain: 0.95, connect: (c, o) => this.connect(c, o) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -12; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(out);
    this.bus = {};
    for (const k in GAIN) { const g = this.bus[k] = ctx.createGain(); g.gain.value = this.vol[k] * GAIN[k]; g.connect(k === 'voice' ? out : comp); }
    this.duck = ctx.createGain(); this.duck.connect(this.bus.music);
    this.duck2 = ctx.createGain(); this.duck2.connect(this.bus.sfx);
    this.loops = {};
    // render effects a few at a time so the first click stays responsive
    const names = ['ui', 'back', ...LOOPS, ...Object.keys(SFX)];
    const next = () => { const t = performance.now(); while (names.length && performance.now() - t < 6) this.buffer(names.shift()); if (names.length) setTimeout(next, 16); };
    next();
    if (this.want) this.score(this.want);
  }
  buffer(n) {
    if (this.bufs[n] || !this.ctx || !SFX[n]) return this.bufs[n];
    const pcm = SFX[n](), b = this.ctx.createBuffer(1, pcm.length, SR); b.getChannelData(0).set(pcm); this.bufs[n] = b;
    if (LOOPS.includes(n)) { const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.loop = true; g.gain.value = 0; src.connect(g); g.connect(this.duck2); src.start(); this.loops[n] = { src, g }; }
    return b;
  }
  file(n) {
    const keys = Object.keys(this.files); if (keys.length > 4 && !this.files[n]) delete this.files[keys.find(k => k !== this.cur?.name)];
    return this.files[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => this.ctx.decodeAudioData(a, res, rej))).catch(() => { delete this.files[n]; return null; });
  }
  setMuted(m) { this.muted = m; this.session.mute(m); }
  setVolume(k, v) { this.vol[k] = v; if (this.ctx) this.bus[k].gain.setTargetAtTime(v * GAIN[k], this.ctx.currentTime, 0.05); }

  play(name, gain = 1, rate = 1, pan = 0) {
    const ctx = this.ctx; if (!ctx || this.muted || ctx.state !== 'running' || this.count > 28) return;
    const b = this.buffer(name); if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain; src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.duck2); } else g.connect(this.duck2);
    this.count++; src.onended = () => this.count--; src.start();
  }

  async score(name) {
    this.want = name && TRACKS[name] ? name : null; name = this.want;
    const ctx = this.ctx; if (!ctx) return;
    if (this.cur?.name === name) return;
    if (this.cur) { const o = this.cur; this.cur = null; o.g.gain.setTargetAtTime(0, ctx.currentTime, 0.7); o.src.stop(ctx.currentTime + 4); }
    if (!name) return;
    const b = await this.file(name);
    if (this.want !== name || !b || this.cur) return;
    const g = ctx.createGain(); g.gain.value = 0; g.connect(this.duck); g.gain.setTargetAtTime(1, ctx.currentTime + 0.3, 0.8);
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[name]);
    s.connect(g); s.start(ctx.currentTime + 0.05, 0.5);
    this.cur = { name, g, src: s };
  }

  say(v) { return this.ctx ? this.voices.play(this.ctx, this.bus.voice, { v }) : false; }
  hush() { this.voices.held = null; this.voices.stop(); }
  hold(on) { if (!this.ctx) return; if (on) this.voices.pause(); else this.voices.resume(this.ctx, this.bus.voice); }
  len(v) { return this.voices.len({ v }); }

  /** bed: { wind, burn, hum } levels 0..1 */
  update(sim, events, dt, ear, bed = {}) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const k of LOOPS) { const L = this.loops[k]; if (!L) continue; L.g.gain.setTargetAtTime(bed[k] || 0, t, 0.2); if (k === 'wind') L.src.playbackRate.setTargetAtTime(0.8 + (bed.wind || 0) * 1.2, t, 0.3); }
    const talk = this.voices.speaking && this.vol.voice > 0.05;
    if (talk !== this.ducked) { this.ducked = talk; this.duck.gain.setTargetAtTime(talk ? 0.45 : 1, t, talk ? 0.15 : 0.8); this.duck2.gain.setTargetAtTime(talk ? 0.7 : 1, t, 0.3); }
    if (sim) for (const c of this.cues.frame(sim, events, dt, ear)) this.play(c.name, c.gain, c.rate, c.pan);
  }
}
