// Web Audio playback of the baked effects, voices and score.
import { audioSession } from '../../audio-session.js';
import { SFX, SONGS } from './sounds.js';
import { VOICE, SPEAKERS } from './voice.js';
import { T } from './tuning.js';

const url = n => new URL(`../assets/${n}.mp3`, import.meta.url).href;

export class Sound {
  constructor(prefs) {
    this.vol = { music: prefs.music, sfx: prefs.sfx, voice: prefs.voice }; this.muted = prefs.muted;
    this.ctx = null; this.buf = {}; this.loading = {}; this.want = null; this.cur = null; this.voices = 0; this.lastVar = {}; this.amb = 0.3; this.speaking = null; this.quietUntil = 0;
    this.session = audioSession({ muted: this.muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(out);
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.bus = { sfx: g(1, comp), music: g(1, comp), voice: g(1, comp) };
    this.duckBus = g(1, this.bus.music); this.ambBus = g(0, this.bus.sfx);
    this.applyVol();
    this.load('sfx').then(b => {
      if (!b) return;
      const [s, d] = SFX._amb, src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = s; src.loopEnd = s + d; src.connect(this.ambBus); src.start(0, s);
      this.ambBus.gain.setTargetAtTime(this.amb, ctx.currentTime, 1);
    });
    this.load('voice');
    if (this.want) this.music(this.want);
  }
  load(n) {
    return this.loading[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => this.ctx.decodeAudioData(a, res, rej))).then(b => (this.buf[n] = b)).catch(() => null);
  }
  applyVol() { if (!this.ctx) return; this.bus.sfx.gain.value = this.vol.sfx * 0.8; this.bus.music.gain.value = this.vol.music * 0.7; this.bus.voice.gain.value = this.vol.voice * 1.3; }
  setVol(k, v) { this.vol[k] = v; this.applyVol(); }
  setMuted(m) { this.muted = m; this.session.mute(m); }
  get live() { return this.ctx && !this.muted && this.ctx.state === 'running'; }

  duck(depth = 1, hold = T.duckS) {
    const t = this.ctx.currentTime, G = this.duckBus.gain, k = 10 ** (-T.duckDb * depth / 20);
    G.cancelScheduledValues(t); G.setTargetAtTime(k, t, 0.03); G.setTargetAtTime(1, t + hold, 0.5);
  }
  play(name, vol = 1, o = {}) {
    const S = SFX[name], b = this.buf.sfx;
    if (!S || !b || !this.live) return;
    if (this.voices >= T.maxVoices && vol < 0.7) return;
    let i = Math.floor(Math.random() * S.c.length);
    if (S.c.length > 1 && i === this.lastVar[name]) i = (i + 1) % S.c.length;
    this.lastVar[name] = i;
    const [s, d] = S.c[i], ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.playbackRate.value = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * T.pitchJitter * (o.vary ?? 1));
    g.gain.value = vol * S.g; src.connect(g);
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); p.connect(this.bus.sfx); } else g.connect(this.bus.sfx);
    this.voices++; src.onended = () => { this.voices--; };
    src.start(0, s, d);
    if (o.duck) this.duck(o.duck, Math.min(2, d * 0.6));
  }
  ambience(v) { if (Math.abs(v - this.amb) < 0.03) return; this.amb = v; if (this.ctx) this.ambBus.gain.setTargetAtTime(v, this.ctx.currentTime, 0.6); }

  /** Speak a line. Returns {who, text, dur} for captions even when silent. */
  say(key, prio = 1) {
    const list = VOICE[key]; if (!list) return null;
    const now = performance.now() / 1000;
    if (this.speaking && now < this.speaking.end && prio <= this.speaking.prio) return null;
    if (prio < 2 && now < this.quietUntil) return null;
    let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === this.lastVar['v' + key]) i = (i + 1) % list.length; this.lastVar['v' + key] = i;
    const [s, d, text, who] = list[i];
    try { this.speaking?.src?.stop(); } catch { /* done */ }
    this.speaking = { end: now + d - 0.4, prio, src: null }; this.quietUntil = now + d + 5;
    if (this.live && this.buf.voice && this.vol.voice > 0) {
      const src = this.ctx.createBufferSource(); src.buffer = this.buf.voice; src.connect(this.bus.voice); src.start(0, s, d); this.speaking.src = src;
      this.duck(1, d - 0.5);
    }
    return { who: SPEAKERS[who], text, dur: d };
  }
  hush() { try { this.speaking?.src?.stop(); } catch { /* done */ } this.speaking = null; this.quietUntil = 0; }

  music(name) {
    this.want = name;
    if (!this.ctx || this.cur?.name === name) return;
    const t = this.ctx.currentTime;
    if (this.cur) { const c = this.cur; this.cur = null; c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, name === 'calm' || !name ? 0.8 : 0.3); c.src.stop(t + 5); }
    if (!name) return;
    this.load(name).then(b => {
      if (!b || this.want !== name || this.cur) return;
      const ctx = this.ctx, now = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain(), len = SONGS[name];
      src.buffer = b; src.loop = true; src.loopStart = 0.5; src.loopEnd = 0.5 + len;
      g.gain.value = 0; g.gain.setTargetAtTime(1, now, name === 'calm' ? 1.0 : 0.25); src.connect(g); g.connect(this.duckBus);
      // pick the fight music up somewhere new each wave
      const off = name === 'calm' ? (this.calmAt || 0) % len : name === 'battle' ? [0, 0.25, 0.5][Math.floor(Math.random() * 3)] * len : 0;
      src.start(now, 0.5 + off); this.cur = { name, src, g };
      if (name === 'calm') this.calmAt = off + len / 4;
    });
  }
  preload() { if (this.ctx) for (const n in SONGS) this.load(n); }
}
