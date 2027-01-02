// Web Audio playback of the baked effects, voices and score.
import { audioSession } from '../../audio-session.js';
import { SFX, SONGS } from './sounds.js';
import { VOICE, PACKS } from './voice.js';
import { decodeOpus } from './opus.js';
import { T } from '../core/tuning.js';

const REV = 'ffb60c96'; // set by tests/dungeon-crawler-carl/stamp.mjs
const url = n => new URL(`../assets/${n}.mp3?v=${REV}`, import.meta.url).href;
const packUrl = n => new URL(`../assets/voice/${n}.bin?v=${REV}`, import.meta.url).href;
export const packOf = ch => String(ch).padStart(2, '0');
/** [pack, byteOffset, byteLength, seconds] of a recorded line. */
export function findLine(pack, key) {
  const L = PACKS[pack]?.[key]; if (L) return [pack, ...L];
  const C = PACKS.common?.[key]; return C ? ['common', ...C] : null;
}

export class Sound {
  constructor(prefs) {
    this.vol = { music: prefs.music, sfx: prefs.sfx, voice: prefs.voice }; this.muted = prefs.muted;
    this.ctx = null; this.buf = {}; this.loading = {}; this.want = null; this.cur = null; this.voices = 0; this.lastVar = {}; this.speaking = null; this.quietUntil = 0;
    this.packs = {}; this.pack = null; this.clips = new Map(); this.voiceDuck = 1; this.paused = false; this.keepSongs = matchMedia('(pointer: coarse)').matches ? 1 : 3;
    this.loops = { _amb: { v: 0 }, _cave: { v: 0 }, _motor: { v: 0, rate: 1 } }; this.at = {};
    this.session = audioSession({ muted: this.muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(out);
    const g = (v, to) => { const n = ctx.createGain(); n.gain.value = v; n.connect(to); return n; };
    this.bus = { sfx: g(1, comp), music: g(1, comp), voice: g(1, out) };
    this.duckBus = g(1, this.bus.music); this.talkDuck = g(1, this.duckBus); this.sfxDuck = g(1, this.bus.sfx);
    this.meter = ctx.createAnalyser(); this.meter.fftSize = 512; this.meterBuf = new Float32Array(512); this.voiceIn = g(1, this.bus.voice); this.voiceIn.connect(this.meter);
    this.applyVol();
    this.load('sfx').then(b => {
      if (!b) return;
      for (const k in this.loops) {
        const L = this.loops[k], [s, d] = SFX[k], src = ctx.createBufferSource();
        src.buffer = b; src.loop = true; src.loopStart = s; src.loopEnd = s + d; L.g = g(0, this.sfxDuck); L.src = src; src.connect(L.g); src.start(0, s);
        L.g.gain.setTargetAtTime(L.v, ctx.currentTime, 0.5);
      }
    });
    this.fetchPack('common');
    if (this.want) this.music(this.want);
  }
  load(n) {
    return this.loading[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => this.ctx.decodeAudioData(a, res, rej))).then(b => (this.buf[n] = b)).catch(() => { delete this.loading[n]; return null; });
  }
  applyVol() { if (!this.ctx) return; this.bus.sfx.gain.value = this.vol.sfx * 0.8; this.bus.music.gain.value = this.vol.music * 0.6; this.bus.voice.gain.value = this.vol.voice; }
  setVol(k, v) { this.vol[k] = v; this.applyVol(); }
  setMuted(m) { this.muted = m; this.session.mute(m); }
  get live() { return this.ctx && !this.muted && this.ctx.state === 'running'; }

  duck(depth = 1, hold = T.duckS) {
    const t = this.ctx.currentTime, G = this.duckBus.gain, k = 10 ** (-T.duckDb * depth / 20);
    G.cancelScheduledValues(t); G.setTargetAtTime(k, t, 0.03); G.setTargetAtTime(1, t + hold, 0.5);
  }
  play(name, vol = 1, o = {}) {
    const S = SFX[name], b = this.buf.sfx;
    if (!S?.c || !b || !this.live) return;
    if (this.voices >= T.maxVoices && vol < 0.7) return;
    let i = Math.floor(Math.random() * S.c.length);
    if (S.c.length > 1 && i === this.lastVar[name]) i = (i + 1) % S.c.length;
    this.lastVar[name] = i;
    const [s, d] = S.c[i], ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.playbackRate.value = (o.rate || 1) * (1 + (Math.random() * 2 - 1) * T.pitchJitter * (o.vary ?? 1));
    g.gain.value = vol * S.g; src.connect(g);
    if (o.pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = o.pan; g.connect(p); p.connect(this.sfxDuck); } else g.connect(this.sfxDuck);
    this.voices++; src.onended = () => { this.voices--; };
    src.start(0, s, d);
    if (o.duck) this.duck(o.duck, Math.min(2, d * 0.6));
  }
  loop(k, v, rate = 1) {
    const L = this.loops[k]; if (!L) return;
    if (Math.abs(v - L.v) > 0.02 || (v === 0 && L.v !== 0)) { L.v = v; if (L.g) L.g.gain.setTargetAtTime(v, this.ctx.currentTime, k === '_motor' ? 0.1 : 0.6); }
    if (L.src && Math.abs(rate - (L.rate || 1)) > 0.02) { L.rate = rate; L.src.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.1); }
  }
  // ------------------------------------------------------------ voices
  /** Fetch one chapter's recordings. Clips stay compressed until they are spoken. */
  fetchPack(n) {
    if (!PACKS[n]) return Promise.resolve(null);
    const P = this.packs[n] ||= {};
    return P.p ||= fetch(packUrl(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => (P.buf = b)).catch(() => { delete this.packs[n]; return null; });
  }
  useChapter(ch) {
    this.pack = packOf(ch);
    for (const k in this.packs) if (k !== 'common' && k !== this.pack) delete this.packs[k];
    this.clips.clear();
    return this.fetchPack(this.pack);
  }
  length(key) { return findLine(this.pack, key)?.[3] || 0; }
  get audible() { return !!this.live && this.vol.voice > 0; }
  decode(L) {
    const id = L[0] + ':' + L[1];
    let c = this.clips.get(id);
    if (!c) {
      c = this.fetchPack(L[0]).then(b => b && this.clip(b.slice(L[1], L[1] + L[2]), L[3])).catch(() => null);
      this.clips.set(id, c);
      if (this.clips.size > (this.keepSongs > 1 ? 24 : 12)) this.clips.delete(this.clips.keys().next().value);
    }
    return c;
  }
  async clip(a, secs) {
    if (!this.soft) {
      const keep = a.slice(0); // decoding detaches the buffer
      try {
        const b = await new Promise((res, rej) => { const p = this.ctx.decodeAudioData(a, res, rej); p?.catch?.(rej); });
        if (b && b.duration > secs - 0.15) return b;
      } catch { /* fall through */ }
      this.soft = true; a = keep;
    }
    const pcm = await decodeOpus(new Uint8Array(a)), b = this.ctx.createBuffer(1, pcm.length, 48000);
    b.getChannelData(0).set(pcm); return b;
  }
  /** Decode ahead so the next line starts without a gap. */
  warm(key) { const L = findLine(this.pack, key); if (L && this.ctx) this.decode(L); }
  stopVoice() {
    for (const v of [this.speaking, this.tail]) if (v?.src) { v.over = true; try { const t = this.ctx.currentTime; v.g.gain.setTargetAtTime(0, t, 0.015); v.src.stop(t + 0.08); } catch { /* done */ } }
    this.speaking = this.tail = null;
  }
  /** Lowers the mix under a voice. `hold` keeps it down across the pause before the next line. */
  under(on, hold = 0) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    for (const [G, db, up] of [[this.talkDuck.gain, T.voiceDuckDb, 0.5], [this.sfxDuck.gain, T.voiceSfxDuckDb, 0.4]]) {
      G.cancelScheduledValues(t);
      G.setTargetAtTime(on ? 10 ** (-db / 20) : 1, t + hold, on ? 0.08 : up);
    }
  }
  /** Seconds left of the line being spoken. */
  get left() { const v = this.speaking; return this.busy && !v.silent ? Math.max(0, v.end - performance.now() / 1000) : 0; }
  speak(L, prio, delay = 0, after = false) {
    if (after) { const v = this.speaking; this.tail = v; this.speaking = null; v.tail = true; } else this.stopVoice();
    const d = L[3], now = performance.now() / 1000;
    const v = this.speaking = { L, d, end: now + d + delay, prio, src: null, at: 0, off: 0, buf: null, delay };
    this.quietUntil = now + d + 4;
    if (this.audible) {
      v.pending = true;
      this.decode(L).then(b => {
        v.pending = false;
        if (this.speaking !== v || !b) { if (this.speaking === v) v.silent = true; return; }
        v.buf = b; v.d = b.duration;
        if (!this.paused) this.start(v, 0, Math.max(0, delay - (performance.now() / 1000 - now)));
      });
    } else v.silent = true;
    return v;
  }
  start(v, off, delay = 0) {
    const ctx = this.ctx, src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = v.buf; src.connect(g); g.connect(this.voiceIn);
    v.src = src; v.g = g; v.off = off; v.at = ctx.currentTime + delay;
    v.end = performance.now() / 1000 + delay + v.d - off;
    src.onended = () => { if (this.speaking === v && v.src === src) { v.over = true; this.under(false, v.prio >= 4.5 ? T.voiceHoldS : 0); } };
    src.start(v.at, off); this.under(true);
  }
  /** Seconds into the current line, or -1. */
  get voicePos() { const v = this.speaking; if (!v || v.silent) return -1; if (!v.src) return v.off; return v.over ? v.d : v.off + Math.max(0, this.ctx.currentTime - v.at); }
  /** Loudness of the voice right now, 0..1, for lip sync. */
  level() {
    const v = this.speaking; if (!v?.src || v.over) return 0;
    this.meter.getFloatTimeDomainData(this.meterBuf); let s = 0; for (let i = 0; i < 512; i += 2) s += this.meterBuf[i] ** 2;
    return Math.min(1, Math.sqrt(s / 256) * 7);
  }
  pauseVoice(on) {
    if (this.paused === on) return;
    const v = this.speaking;
    if (on && this.tail) { const t = this.tail; this.tail = null; try { t.src?.stop(); } catch { /* done */ } }
    if (on && v?.src && !v.over) { v.off = this.voicePos; const s = v.src; v.src = null; try { s.stop(); } catch { /* done */ } this.under(false); }
    this.paused = on;
    if (!on && v?.buf && !v.src && !v.over) this.start(v, v.off);
  }
  /** A bark. Returns {who, text, dur} for captions even when silent. */
  say(key, prio = 1) {
    const list = VOICE[key]; if (!list) return null;
    const now = performance.now() / 1000;
    if (this.busy && prio <= this.speaking.prio) return null;
    if (prio < 2 && now < this.quietUntil) return null;
    let i = Math.floor(Math.random() * list.length); if (list.length > 1 && i === this.lastVar['v' + key]) i = (i + 1) % list.length; this.lastVar['v' + key] = i;
    const [o, n, d, text, who] = list[i]; this.speak(['common', o, n, d], prio);
    return { who, text, dur: d };
  }
  get busy() { const v = this.speaking; return !!v && !v.over && (v.pending || this.paused || performance.now() / 1000 < v.end); }
  /** A voiced story line. Returns the playing handle, or null when the line has no recording. */
  line(key, prio = 5, delay = 0, polite = false) {
    const L = findLine(this.pack, key);
    if (!L) { if (this.speaking?.prio >= 5 && prio >= 5) this.hush(); return null; }
    if (this.busy && prio < this.speaking.prio) return null;
    // let a line begun on the road finish before the conversation starts
    const left = polite && this.speaking?.src && this.speaking.prio >= 4 ? this.left : 0;
    if (left > 0.2 && left < T.voiceYieldS) return this.speak(L, prio, left + T.barkPauseS * 0.6, true);
    return this.speak(L, prio, delay);
  }
  hush(hold = 0) { this.stopVoice(); this.quietUntil = 0; this.under(false, hold); }

  music(name) {
    this.want = name;
    if (!this.ctx || this.cur?.name === name) return;
    const t = this.ctx.currentTime;
    if (this.cur) { const c = this.cur; this.cur = null; this.at[c.name] = (c.off + t - c.t0) % SONGS[c.name]; c.g.gain.cancelScheduledValues(t); c.g.gain.setTargetAtTime(0, t, 0.5); c.src.stop(t + 4); }
    if (!name || !SONGS[name]) return;
    this.load(name).then(b => {
      if (!b || this.want !== name || this.cur) return;
      const ctx = this.ctx, now = ctx.currentTime, src = ctx.createBufferSource(), g = ctx.createGain(), len = SONGS[name];
      src.buffer = b; src.loop = true; src.loopStart = 0.5; src.loopEnd = 0.5 + len;
      const hot = name === 'battle' || name === 'boss' || name === 'ride';
      g.gain.value = 0; g.gain.setTargetAtTime(1, now, hot ? 0.2 : 0.8); src.connect(g); g.connect(this.talkDuck);
      const off = name === 'boss' ? 0 : (this.at[name] || 0) % len;
      src.start(now, 0.5 + off); this.cur = { name, src, g, off, t0: now };
      // keep only a few decoded songs in memory
      const held = Object.keys(this.buf).filter(k => SONGS[k] && k !== name);
      for (const k of held.slice(0, Math.max(0, held.length - this.keepSongs))) { delete this.buf[k]; delete this.loading[k]; }
    });
  }
}
