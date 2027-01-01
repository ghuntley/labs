// Web Audio front end: pooled one-shots and three-stem adaptive music.
import { audioSession } from '../../audio-session.js';
import { renderSfx, renderSong, BPM } from './synth.js';
import { FX } from './tuning.js';

const SFX_SR = 32000, MUSIC_SR = 32000, MENU = 5;

export class Sound {
  constructor(prefs) {
    this.prefs = prefs;
    this.buf = new Map(); this.raw = new Map(); this.songs = new Map(); this.asked = new Set();
    this.want = MENU; this.cur = null; this.mix = { base: 1, drive: 0, hype: 0 };
    this.voices = new Map(); this.lastAt = {};
    this.session = audioSession({ connect: (ctx, out) => this.connect(ctx, out), muted: !!prefs.muted, gain: 0.9 });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.music = ctx.createGain(); this.duckG = ctx.createGain();
    this.music.connect(this.duckG); this.duckG.connect(comp);
    this.apply();
    try {
      this.worker = new Worker(new URL('./music-worker.js', import.meta.url), { type: 'module' });
      this.worker.onmessage = ({ data }) => {
        if (data.sfx) { if (!this.buf.has(data.sfx)) this.raw.set(data.sfx, data.d); return; }
        this.loaded(data.song, data.stems);
      };
      this.worker.onerror = () => { this.worker = null; this.asked.clear(); this.song(this.want); };
    } catch { this.worker = null; }
    this.song(this.want);
    this.worker?.postMessage({ sfx: true, sr: SFX_SR });
  }
  apply() {
    this.session.mute(!!this.prefs.muted);
    if (!this.ctx) return;
    this.sfx.gain.value = (this.prefs.sfx ?? 0.8) * 0.9;
    this.music.gain.value = (this.prefs.music ?? 0.6) * 0.75;
  }
  toBuffer(chs, sr) {
    const b = this.ctx.createBuffer(chs.length, Math.max(1, chs[0].length), sr);
    chs.forEach((c, i) => b.getChannelData(i).set(c));
    return b;
  }
  play(name, v = 0, gain = 1, pan = 0, duck = false, rate = 1) {
    const ctx = this.ctx;
    if (!ctx || this.prefs.muted || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    if (now - (this.lastAt[name] ?? -1) < 0.03 || (this.voices.get(name) ?? 0) >= 4) return;
    this.lastAt[name] = now;
    const key = name + v;
    let b = this.buf.get(key);
    if (!b) {
      try { b = this.toBuffer([this.raw.get(key) ?? renderSfx(name, v, SFX_SR)], SFX_SR); } catch { return; }
      this.buf.set(key, b); this.raw.delete(key);
    }
    const src = ctx.createBufferSource(), g = ctx.createGain();
    src.buffer = b; src.playbackRate.value = rate; g.gain.value = gain;
    src.connect(g);
    if (ctx.createStereoPanner && pan) { const p = ctx.createStereoPanner(); p.pan.value = pan; g.connect(p); p.connect(this.sfx); }
    else g.connect(this.sfx);
    this.voices.set(name, (this.voices.get(name) ?? 0) + 1);
    src.onended = () => this.voices.set(name, this.voices.get(name) - 1);
    src.start();
    if (duck) this.duck();
  }
  cue(list) {
    for (const [n, v, g, pan, duck] of list) {
      const vary = n === 'boost' || n === 'post' || n === 'stamp' || n === 'nope' ? 1 + (Math.random() - 0.5) * 0.12 : 1;
      this.play(n, v, g, pan, duck, vary);
    }
  }
  duck(sec = FX.duckSec) {
    if (!this.ctx) return;
    const g = this.duckG.gain, t = this.ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(10 ** (-FX.duckDb / 20), t, 0.02); g.setTargetAtTime(1, t + sec, 0.25);
  }

  song(i) {
    this.want = i;
    if (!this.ctx) return;
    if (this.cur?.i === i) return;
    if (this.songs.has(i)) return this.start(i);
    if (this.asked.has(i)) return;
    this.asked.add(i);
    const only = i === MENU ? ['base'] : undefined;
    if (this.worker) this.worker.postMessage({ song: i, sr: MUSIC_SR, only });
    else setTimeout(() => {
      const s = renderSong(i, 22050, only), stems = {};
      for (const k in s) stems[k] = s[k].ch;
      this.loaded(i, stems, 22050);
    }, 50);
  }
  loaded(i, stems, sr = MUSIC_SR) {
    const bufs = {};
    for (const k in stems) bufs[k] = this.toBuffer(stems[k], sr);
    // Keep memory bounded: the menu plus the two latest venues.
    for (const k of this.songs.keys()) if (this.songs.size >= 3 && k !== MENU && k !== this.cur?.i) { this.songs.delete(k); this.asked.delete(k); }
    this.songs.set(i, bufs);
    if (this.want === i) this.start(i);
  }
  start(i) {
    const ctx = this.ctx, t = ctx.currentTime + 0.05;
    if (this.cur) {
      const old = this.cur;
      old.g.gain.setTargetAtTime(0, t, 0.15);
      for (const s of old.src) s.stop(t + 0.8);
    }
    const g = ctx.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(this.level ?? 1, t, 0.1); g.connect(this.music);
    const cur = this.cur = { i, g, src: [], stems: {}, t0: t };
    for (const [k, b] of Object.entries(this.songs.get(i))) {
      const s = ctx.createBufferSource(), sg = ctx.createGain();
      s.buffer = b; s.loop = true; sg.gain.value = this.mix[k] ?? 0;
      s.connect(sg); sg.connect(g); s.start(t);
      cur.src.push(s); cur.stems[k] = sg;
    }
  }
  // Layers change on the next beat; `now` skips the wait for big moments.
  layers(mix, now = false) {
    for (const k in mix) {
      if (this.mix[k] === mix[k]) continue;
      this.mix[k] = mix[k];
      const st = this.cur?.stems[k];
      if (!st) continue;
      const t = this.ctx.currentTime, beat = 60 / BPM;
      const at = now ? t : this.cur.t0 + Math.ceil((t - this.cur.t0) / beat) * beat;
      st.gain.cancelScheduledValues(t);
      st.gain.setTargetAtTime(mix[k], at, now ? 0.08 : 0.3);
    }
  }
  fade(level) {
    if (this.level === level) return;
    this.level = level;
    if (this.cur) this.cur.g.gain.setTargetAtTime(level, this.ctx.currentTime, 0.2);
  }
}
