// Web Audio playback: effects, ambience, the score and the cast.
import { audioSession } from '../../audio-session.js';
import { Cues, LOOPS, scoreFor, ambienceFor } from './cues.js';
import { SFX, SR } from './synth.js';
import { Voice } from './voice.js';
import { T } from '../core/tuning.js';

const REV = '868c1769'; // set by tests/ready-player-one/stamp.mjs
const url = p => new URL(`../assets/${p}?v=${REV}`, import.meta.url).href;
const MIX = { music: 0.5, sfx: 0.8, voice: 1.5 };
const AMB = ['wind', 'rainfall', 'hum'];

export class Sound {
  constructor({ muted = false, music = 0.6, sfx = 0.8, voice = 1 } = {}) {
    this.vol = { music, sfx, voice }; this.muted = muted; this.bufs = {}; this.files = new Map(); this.voices = 0;
    this.cues = new Cues(); this.want = null; this.cur = null; this.hold = 0; this.duckV = 1; this.kick = 0;
    this.voice = new Voice(this, url);
    this.session = audioSession({ muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -10; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(out);
    const bus = k => { const g = ctx.createGain(); g.gain.value = this.vol[k] * MIX[k]; g.connect(comp); return g; };
    this.sfxBus = bus('sfx'); this.musicBus = bus('music'); this.voiceBus = bus('voice');
    this.duck = ctx.createGain(); this.duck.connect(this.musicBus);
    this.fxDuck = ctx.createGain(); this.fxDuck.connect(this.sfxBus);
    this.loops = {};
    const names = ['ui', 'back', ...Object.keys(SFX)];
    const next = () => { const t = performance.now(); while (names.length && performance.now() - t < 6) this.buffer(names.shift()); if (names.length) setTimeout(next, 30); };
    next();
    if (this.want) this.score(this.want);
    this.onReady?.();
  }
  buffer(n) {
    if (this.bufs[n] || !this.ctx || !SFX[n]) return this.bufs[n];
    const pcm = SFX[n](), b = this.ctx.createBuffer(1, pcm.length, SR); b.getChannelData(0).set(pcm); this.bufs[n] = b;
    if (AMB.includes(n)) { const src = this.ctx.createBufferSource(), g = this.ctx.createGain(); src.buffer = b; src.loop = true; g.gain.value = 0; src.connect(g); g.connect(this.fxDuck); src.start(); this.loops[n] = g; }
    return b;
  }
  file(n) {
    let p = this.files.get(n);
    if (p) { this.files.delete(n); this.files.set(n, p); return p; }
    p = fetch(url(`music/${n}.mp3`)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => this.ctx.decodeAudioData(a, res, rej))).catch(() => { this.files.delete(n); return null; });
    this.files.set(n, p);
    for (const k of this.files.keys()) if (this.files.size > 4) this.files.delete(k);
    return p;
  }
  setMuted(m) { this.muted = m; this.session.mute(m); if (m) this.voice.stop(); }
  setVolume(k, v) { this.vol[k] = v; if (this.ctx) this[k + 'Bus'].gain.setTargetAtTime(v * MIX[k], this.ctx.currentTime, 0.05); if (k === 'voice' && !v) this.voice.stop(); }

  play(name, gain = 1, rate = 1, pan = 0, duck = 0) {
    const ctx = this.ctx; if (!ctx || this.muted || ctx.state !== 'running' || this.voices > 24 || !this.vol.sfx) return;
    const b = this.bufs[name] || (name === 'ui' || name === 'back' ? this.buffer(name) : null); if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain; src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.fxDuck); } else g.connect(this.fxDuck);
    this.voices++; src.onended = () => this.voices--; src.start();
    if (duck) this.kick = Math.max(this.kick, duck);
  }

  async score(name) {
    this.want = name;
    const ctx = this.ctx; if (!ctx) return;
    if (this.cur && this.cur.name !== name) { const o = this.cur; this.cur = null; o.g.gain.setTargetAtTime(0, ctx.currentTime, T.musicFadeS / 3); o.src.stop(ctx.currentTime + T.musicFadeS * 2.5); }
    if (!name || this.cur || this.loading === name) return;
    this.loading = name;
    const b = await this.file(name);
    if (this.loading === name) this.loading = null;
    if (this.want !== name || !b || this.cur) return;
    const g = ctx.createGain(); g.gain.value = 0; g.connect(this.duck); g.gain.setTargetAtTime(1, ctx.currentTime, T.musicFadeS / 3);
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = 0.5 + LOOPS[name]; s.connect(g); s.start(ctx.currentTime + 0.05, 0.5);
    this.cur = { name, g, src: s };
  }

  update(g, events, dt, yaw) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.voice.update(dt);
    const amb = g ? ambienceFor(g) : null;
    const key = amb ? amb.join() + Object.keys(this.loops).length : '';
    if (key !== this.amb) { this.amb = key; for (const k in this.loops) this.loops[k].gain.setTargetAtTime(amb && amb[0] === k ? amb[1] : 0, t, 0.6); }
    if (g) {
      for (const c of this.cues.frame(g, events, dt, yaw)) this.play(c.name, c.gain, c.rate, c.pan, c.duck);
      const want = scoreFor(g), fight = want === 'battle' || want === 'boss';
      if (fight) this.hold = 4; else this.hold -= dt;
      if (want !== this.want && (fight || this.hold <= 0 || want === null || !g.sim.canFight)) this.score(want);
    }
    this.kick = Math.max(0, this.kick - dt * 1.2);
    const h = this.voice.cur, talking = h && h.started && !h.done;
    const v = Math.min(talking ? 10 ** (-(h.prio ? T.voiceDuckDb : T.voiceDuckDb / 2) / 20) : 1, 10 ** (-T.duckDb * this.kick / 20));
    if (Math.abs(v - this.duckV) > 0.02) { this.duck.gain.setTargetAtTime(v, t, v < this.duckV ? 0.08 : 0.5); this.duckV = v; }
    const f = talking && h.prio === 2 ? 0.55 : 1;
    if (f !== this.fxV) { this.fxV = f; this.fxDuck.gain.setTargetAtTime(f, t, 0.15); }
  }
}
