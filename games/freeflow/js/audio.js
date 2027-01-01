// Plays the synthesised bank through Web Audio: voices, loops, ducking and
// a bar-quantised score whose layers follow the heat of the fight.
import { audioSession } from '../../audio-session.js';
import { FEEL } from '../engine/js/tuning.js';
import { RATE, SONGS, SOUND_NAMES, INST_NAMES, variants, renderSfx, renderLoop, renderInst, instRate, scoreBar, barSec } from './synth.js';

const LIMIT = { hit: 4, swing: 3, bolt: 4, pop: 3, boom: 3, rock: 2, dash: 2, warn: 2, heavy: 2, quake: 1, beam: 2, charge: 2 };

/** Mixer shared by live and offline contexts. */
export class Mixer {
  constructor(ctx, out) {
    this.ctx = ctx; this.bufs = new Map(); this.voices = []; this.last = {}; this.loops = {};
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2; comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.connect(comp);
    this.music = ctx.createGain(); this.duckG = ctx.createGain(); this.music.connect(this.duckG); this.duckG.connect(comp);
    // a short generated hall
    this.verb = ctx.createConvolver(); const n = Math.floor(ctx.sampleRate * 1.8), ir = ctx.createBuffer(2, n, ctx.sampleRate);
    let s = 9; for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 1073741823 - 1) * Math.pow(1 - i / n, 3); } }
    this.verb.buffer = ir; const wet = ctx.createGain(); wet.gain.value = 0.5; this.verb.connect(wet); wet.connect(comp);
    this.send = ctx.createGain(); this.send.gain.value = 0.12; this.sfx.connect(this.send); this.send.connect(this.verb);
    this.msend = ctx.createGain(); this.msend.gain.value = 0.3; this.duckG.connect(this.msend); this.msend.connect(this.verb);
  }
  buffer(key, make) { let b = this.bufs.get(key); if (!b) { const d = make(); b = this.ctx.createBuffer(1, d.length, RATE); b.copyToChannel ? b.copyToChannel(d, 0) : b.getChannelData(0).set(d); this.bufs.set(key, b); } return b; }
  voice(b, dest, t, g, rate = 1, pan = 0) {
    const c = this.ctx, src = c.createBufferSource(), gn = c.createGain(); src.buffer = b; src.playbackRate.value = rate; gn.gain.value = g; src.connect(gn);
    if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); gn.connect(p); p.connect(dest); } else gn.connect(dest);
    src.start(t); return src;
  }
  play(name, t, { g = 1, rate = 1, pan = 0, duck = false } = {}) {
    const n = variants(name); if (!n || g < 0.03) return;
    this.voices = this.voices.filter(v => v.end > t);
    if (this.voices.length >= FEEL.maxVoices && !duck) return;
    if (this.voices.filter(v => v.name === name).length >= (LIMIT[name] ?? 3)) return;
    let v = Math.floor(Math.random() * n); if (n > 1 && v === this.last[name]) v = (v + 1) % n; this.last[name] = v;
    const b = this.buffer(`s${name}${v}`, () => renderSfx(name, v));
    if (n > 1) rate *= 1 + (Math.random() * 2 - 1) * FEEL.pitchJitter;
    this.voice(b, this.sfx, t, g, rate, pan);
    this.voices.push({ name, end: t + Math.min(0.5, b.duration / rate) });
    if (duck && FEEL.on.ducking) this.duck(t);
  }
  duck(t) { const p = this.duckG.gain, k = Math.pow(10, -FEEL.duckDb / 20); p.cancelScheduledValues(t); p.setTargetAtTime(k, t, 0.02); p.setTargetAtTime(1, t + FEEL.duckSec, 0.25); }
  bar(id, i, heat, t, dest = this.music, len = barSec(id)) {
    for (const [s, inst, m, g, pan] of scoreBar(id, i, heat)) this.voice(this.buffer('i' + inst, () => renderInst(inst)), dest, t + s * len / 16, g * 0.5, instRate(inst, m), pan * 0.6);
  }
  loop(name, g, rate = 1) {
    let l = this.loops[name];
    if (!l) { if (g < 0.01) return; const src = this.ctx.createBufferSource(), gn = this.ctx.createGain(); src.buffer = this.buffer('l' + name, () => renderLoop(name)); src.loop = true; gn.gain.value = 0; src.connect(gn); gn.connect(this.sfx); src.start(); l = this.loops[name] = { src, gn }; }
    l.gn.gain.setTargetAtTime(g, this.ctx.currentTime, 0.08); l.src.playbackRate.setTargetAtTime(rate, this.ctx.currentTime, 0.1);
  }
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.song = 'menu'; this.want = 'menu'; this.heat = 0.3; this.target = 0.3; this.i = 0; this.next = 0; this.quiet = 0;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (ctx, out) => {
      this.ctx = ctx; this.mix = new Mixer(ctx, out); this.apply();
      setInterval(() => this.pump(), 120);
      // warm the bank a little at a time
      const todo = [...INST_NAMES.map(n => () => this.mix.buffer('i' + n, () => renderInst(n))), ...SOUND_NAMES.map(n => () => this.mix.buffer(`s${n}0`, () => renderSfx(n, 0)))];
      const warm = () => { const t = performance.now(); while (todo.length && performance.now() - t < 6) todo.shift()(); if (todo.length) setTimeout(warm, 30); };
      setTimeout(warm, 50);
    } });
  }
  get live() { return this.mix && !this.prefs.muted && this.ctx.state === 'running'; }
  apply() { this.session.mute(!!this.prefs.muted); if (this.mix) { this.mix.music.gain.value = this.prefs.music * 0.8; this.mix.sfx.gain.value = this.prefs.sfx; } }
  play(name, o) { if (this.live && this.prefs.sfx > 0) try { this.mix.play(name, this.ctx.currentTime + 0.003, o); } catch (e) { console.warn(e); } }
  loop(name, g, rate) { if (this.mix && this.ctx.state === 'running') this.mix.loop(name, this.prefs.muted ? 0 : g, rate); }
  hush() { for (const k in this.mix?.loops ?? {}) this.mix.loop(k, 0); }
  /** Change song. `now` cuts over at once after a beat of silence. */
  score(id, now = false) {
    if (!SONGS[id]) id = 'battle';
    this.want = id;
    if (now && this.mix && id !== this.song) { this.cut(); this.next = this.ctx.currentTime + 0.35; }
  }
  cut() { if (this.bus) { this.bus.gain.setTargetAtTime(0, this.ctx.currentTime, 0.08); this.bus = null; } }
  pump() {
    if (!this.live || this.prefs.music <= 0) return;
    const t = this.ctx.currentTime;
    if (this.next < t) this.next = t + 0.05;
    if (this.next - t > 0.4) return;
    if (this.want !== this.song || !this.bus) {
      this.cut(); this.song = this.want; this.i = 0;
      this.bus = this.ctx.createGain(); this.bus.gain.setValueAtTime(0, this.next); this.bus.gain.linearRampToValueAtTime(1, this.next + FEEL.musicFadeSec * 0.5); this.bus.connect(this.mix.music);
    }
    this.heat += Math.max(-0.2, Math.min(0.4, this.target - this.heat));
    this.mix.bar(this.song, this.i++, this.heat, this.next, this.bus);
    this.next += barSec(this.song);
  }
}

/** Render cues and score offline to base64 16-bit stereo PCM at 48 kHz. */
export async function renderOffline({ seconds = 30, cues = [], bars = [], music = 0.7, sfx = 0.8, extra } = {}) {
  const ctx = new OfflineAudioContext(2, Math.ceil(seconds * 48000), 48000), m = new Mixer(ctx, ctx.destination);
  m.music.gain.value = music; m.sfx.gain.value = sfx;
  for (const b of bars) {
    let dest = m.music;
    if (b.until) { dest = ctx.createGain(); dest.connect(m.music); dest.gain.setValueAtTime(1, b.until - 0.05); dest.gain.linearRampToValueAtTime(0, b.until + 0.05); }
    m.bar(b.song, b.bar, b.heat ?? 1, b.t, dest, b.len);
  }
  for (const c of [...cues].sort((a, b) => a.t - b.t)) if (c.t < seconds) m.play(c.s, Math.max(0, c.t), c);
  extra?.(m, ctx);
  const out = await ctx.startRendering(), L = out.getChannelData(0), R = out.getChannelData(1), pcm = new Int16Array(L.length * 2);
  for (let i = 0; i < L.length; i++) { pcm[i * 2] = Math.max(-1, Math.min(1, L[i])) * 32767; pcm[i * 2 + 1] = Math.max(-1, Math.min(1, R[i])) * 32767; }
  const u = new Uint8Array(pcm.buffer); let bin = '';
  for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode.apply(null, u.subarray(i, i + 32768));
  return btoa(bin);
}
