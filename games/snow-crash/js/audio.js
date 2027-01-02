// Web Audio playback for the synthesized effects and score.
import { audioSession } from '../../audio-session.js';
import { Cues, beds } from './cues.js';
import { SFX, SR, LOOPS, music } from './synth.js';
import { T } from '../core/tuning.js';

const VOICE_GAIN = 1;
const WORKER = './musicworker.js?v=2008c30c';

export class Sound {
  constructor({ muted = false, music: m = 0.6, sfx = 0.9, voice = 1 } = {}) {
    this.vol = { music: m, sfx, voice }; this.under = false; this.muted = muted; this.bufs = {}; this.tracks = {}; this.voices = 0; this.loops = {};
    this.cues = new Cues(); this.want = null; this.cur = null; this.waiting = {};
    this.session = audioSession({ muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(out);
    // voices go around the effects compressor and push everything else down
    this.voiceBus = ctx.createGain(); this.voiceBus.gain.value = this.vol.voice * VOICE_GAIN; this.voiceBus.connect(out);
    this.underSfx = ctx.createGain(); this.underSfx.connect(comp); this.underMusic = ctx.createGain(); this.underMusic.connect(comp);
    this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = this.vol.sfx; this.sfxBus.connect(this.underSfx);
    this.musicBus = ctx.createGain(); this.musicBus.gain.value = this.vol.music * 0.6; this.musicBus.connect(this.underMusic);
    this.duck = ctx.createGain(); this.duck.connect(this.musicBus);
    try { this.worker = new Worker(new URL(WORKER, import.meta.url), { type: 'module' }); this.worker.onmessage = e => this.got(e.data.name, e.data.pcm); this.worker.onerror = () => { this.worker = null; for (const n in this.waiting) this.got(n, music(n)); }; } catch { this.worker = null; }
    const names = ['ui', 'back', ...Object.keys(SFX).filter(n => !LOOPS.includes(n))];
    const next = () => { const t = performance.now(); while (names.length && performance.now() - t < 6) this.buffer(names.shift()); if (names.length) setTimeout(next, 20); };
    next();
    if (this.want) this.score(this.want);
  }
  pcm(a) { const b = this.ctx.createBuffer(1, a.length, SR); b.getChannelData(0).set(a); return b; }
  buffer(n) { return this.bufs[n] || (this.ctx && SFX[n] ? (this.bufs[n] = this.pcm(SFX[n]())) : null); }
  setMuted(m) { this.muted = m; this.session.mute(m); }
  setVolume(k, v) {
    this.vol[k] = v; if (!this.ctx) return;
    const [bus, s] = k === 'music' ? [this.musicBus, 0.6] : k === 'voice' ? [this.voiceBus, VOICE_GAIN] : [this.sfxBus, 1];
    bus.gain.setTargetAtTime(v * s, this.ctx.currentTime, 0.05);
    if (k === 'voice' && this.under) { this.under = false; this.speak(true); }
  }
  get live() { return !!this.ctx && this.ctx.state === 'running'; }
  // Lower music and effects while someone is talking.
  speak(on) {
    if (!this.ctx || on === this.under) return; this.under = on;
    const t = this.ctx.currentTime, k = on ? Math.min(1, this.vol.voice * 1.5) : 0, tc = on ? T.voiceDuckInS : T.voiceDuckOutS;
    this.underMusic.gain.setTargetAtTime(1 - (1 - T.voiceDuckMusic) * k, t, tc);
    this.underSfx.gain.setTargetAtTime(1 - (1 - T.voiceDuckSfx) * k, t, tc);
  }
  play(name, gain = 1, rate = 1, pan = 0, duck = 0) {
    const ctx = this.ctx; if (!ctx || this.muted || ctx.state !== 'running' || this.voices > 24) return;
    const b = this.bufs[name] || (['ui', 'back', 'chapter'].includes(name) ? this.buffer(name) : null); if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain; src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    this.voices++; src.onended = () => this.voices--; src.start();
    if (duck) { const t = ctx.currentTime, d = this.duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(1 - 0.45 * duck, t, 0.03); d.setTargetAtTime(1, t + 0.4, 0.4); }
  }
  got(name, pcm) { this.tracks[name] = this.pcm(pcm); delete this.waiting[name]; if (this.want === name) this.score(name); }
  score(name) {
    this.want = name; const ctx = this.ctx; if (!ctx || this.cur?.name === name) return;
    if (name && !this.tracks[name]) {
      if (!this.waiting[name]) { this.waiting[name] = 1; if (this.worker) this.worker.postMessage(name); else setTimeout(() => this.got(name, music(name)), 50); }
      return;
    }
    const t = ctx.currentTime;
    if (this.cur) { this.cur.g.gain.setTargetAtTime(0, t, 0.4); this.cur.src.stop(t + 2.5); this.cur = null; }
    if (!name) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = this.tracks[name]; src.loop = true;
    g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.5); src.connect(g); g.connect(this.duck); src.start();
    this.cur = { name, src, g };
  }
  update(g, events, dt) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, want = beds(g);
    for (const n of LOOPS) {
      let L = this.loops[n]; const w = want[n];
      if (!L && w) { const src = this.ctx.createBufferSource(), gn = this.ctx.createGain(); src.buffer = this.buffer(n); src.loop = true; gn.gain.value = 0; src.connect(gn); gn.connect(this.sfxBus); src.start(); L = this.loops[n] = { src, g: gn }; }
      if (!L) continue;
      L.g.gain.setTargetAtTime(w ? w[0] : 0, t, 0.12); if (w) L.src.playbackRate.setTargetAtTime(w[1], t, 0.1);
    }
    if (g) for (const c of this.cues.frame(g, events, dt)) this.play(c.name, c.gain, c.rate, c.pan, c.duck);
  }
}
