// Web Audio playback: synthesized effects, ambience beds and the score.
import { audioSession } from '../../audio-session.js';
import { SFX, AMB, SR, eridianTone } from './synth.js';
import { WORDS } from '../core/eridian.js';
import { T } from '../core/tuning.js';
import { Voices } from './voice.js';

const REV = 'd25bf336'; // set by tests/project-hail-mary/stamp.mjs
const L = (bpm, bars) => bars * 240 / bpm;
export const LOOPS = { theme: L(80, 16), mystery: L(64, 12), earth: L(84, 16), wonder: L(60, 12), sorrow: L(60, 12), think: L(92, 16), tense: L(100, 16), school: L(112, 16), stratt: L(96, 16),
  hope: L(76, 12), voyage: L(104, 16), calm: L(68, 12), contact: L(72, 12), danger: L(132, 20), party: L(116, 16), home: L(72, 12), triumph: L(84, 12) };
const CAPTIONS = { blast: 'Explosion', alarm: 'Alarm sounds', knock: 'Three knocks', clunk: 'Heavy clunk', hiss: 'Hissing air', vent: 'Airlock vents', quake: 'The hull shudders', groan: 'Metal groans', crack: 'Something cracks',
  bell: 'School bell', static: 'Radio static', bang: 'Banging on the hull', thump: 'A thump', slap: 'A slap', cutoff: 'Engines cut out', power: 'Power returns', clatter: 'Clatter', chords: 'A chorus of chords', tap: 'Tapping', fall: 'A fall' };
const url = n => new URL(`../assets/m_${n}.mp3?v=${REV}`, import.meta.url).href;

export class Sound {
  constructor({ muted = false, music = 0.6, sfx = 0.85, voice = 1, silent = false } = {}) {
    this.vol = { music, sfx, voice }; this.voice = new Voices(this); this.muted = muted; this.bufs = {}; this.files = {}; this.voices = 0; this.want = null; this.cur = null; this.amb = null; this.wantAmb = null; this.last = {};
    this.log = silent ? [] : null; this.clock = 0;
    if (!silent) this.session = audioSession({ muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.25; comp.connect(out);
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    // voices bypass the effects compressor; everything else steps back while someone speaks
    this.voiceBus = gain(this.vol.voice * T.voiceGain, out);
    this.bed = gain(1, comp); this.sfxBed = gain(1, comp);
    this.sfxBus = gain(this.vol.sfx, this.sfxBed); this.musicBus = gain(this.vol.music * 0.8, this.bed); this.duck = gain(1, this.musicBus); this.ambBus = gain(0.5, this.sfxBus); this.songBus = gain(Math.max(this.vol.sfx, 0.5), comp);
    const names = Object.keys(SFX).concat([0, 1, 2, 3, 4, 5].map(i => 'tone' + i));
    const next = () => { const t = performance.now(); while (names.length && performance.now() - t < 6) this.buffer(names.shift()); if (names.length) setTimeout(next, 30); };
    next();
    if (this.want) this.score(this.want);
    if (this.wantAmb) this.ambience(this.wantAmb);
  }
  buffer(n) {
    if (this.bufs[n]) return this.bufs[n];
    const f = SFX[n] || AMB[n] || (n.startsWith('tone') ? () => eridianTone(+n[4], 0.7) : null); if (!f || !this.ctx) return null;
    const pcm = f(), b = this.ctx.createBuffer(1, pcm.length, SR); b.getChannelData(0).set(pcm); return (this.bufs[n] = b);
  }
  file(n) {
    return this.files[n] ||= fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); })
      .then(a => new Promise((res, rej) => this.ctx.decodeAudioData(a, res, rej))).catch(() => { delete this.files[n]; return null; });
  }
  setMuted(m) { this.muted = m; this.session?.mute(m); if (m) this.voice.stop(); }
  setVolume(k, v) {
    this.vol[k] = v;
    if (k === 'voice') { if (v <= 0) this.voice.stop(); else if (this.voice.id && !this.voice.packs.has(this.voice.id)) this.voice.open(this.voice.id, this.voice.next); }
    if (!this.ctx) return;
    const [bus, g] = k === 'music' ? [this.musicBus, v * 0.8] : k === 'voice' ? [this.voiceBus, v * T.voiceGain] : [this.sfxBus, v];
    bus.gain.setTargetAtTime(g, this.ctx.currentTime, 0.05);
    if (k === 'sfx') this.songBus.gain.setTargetAtTime(Math.max(v, 0.5), this.ctx.currentTime, 0.05);
  }
  /** Lower the score and effects under speech. */
  hush(on) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, k = 1 - (1 - T.voiceDuck) * Math.min(1, this.vol.voice * 1.5);
    for (const [b, to] of [[this.bed, k], [this.sfxBed, (1 + k) / 2]]) {
      b.gain.cancelScheduledValues(t);
      if (on) b.gain.setTargetAtTime(to, t, T.voiceDuckS); else b.gain.setTargetAtTime(1, t + T.voiceHoldS, T.voiceReleaseS);
    }
  }

  play(name, gain = 1, rate = 1, pan = 0) {
    if (this.log) { this.log.push({ t: this.clock, name, gain, rate }); return; }
    if (CAPTIONS[name]) this.onCaption?.(CAPTIONS[name]);
    const ctx = this.ctx; if (!ctx || this.muted || ctx.state !== 'running' || this.voices > 22) return;
    const now = ctx.currentTime; if (now - (this.last[name] || -1) < 0.035) return; this.last[name] = now;
    const b = this.buffer(name); if (!b) return;
    const src = ctx.createBufferSource(), g = ctx.createGain(); src.buffer = b; src.playbackRate.value = rate * (0.96 + Math.random() * 0.08); g.gain.value = gain; src.connect(g);
    if (pan && ctx.createStereoPanner) { const p = ctx.createStereoPanner(); p.pan.value = Math.max(-0.8, Math.min(0.8, pan)); g.connect(p); p.connect(this.sfxBus); } else g.connect(this.sfxBus);
    this.voices++; src.onended = () => this.voices--; src.start();
    if (name === 'blast' || name === 'quake' || name === 'alarm') this.dip(0.5, 0.6);
  }
  /** One Eridian chord. Returns its length. */
  chord(tones, o = {}) {
    const len = o.len || T.chordS, at = o.at || 0, gain = (o.gain ?? 1) * 0.55 / Math.sqrt(Math.max(1, tones.length));
    if (this.log) { this.log.push({ t: this.clock + at, name: 'chord', tones, gain, rate: o.rate || 1, len }); return len; }
    const ctx = this.ctx; if (!ctx || this.muted || ctx.state !== 'running') return len;
    for (const i of tones) {
      const src = ctx.createBufferSource(), g = ctx.createGain(), t0 = ctx.currentTime + at; src.buffer = this.buffer('tone' + i); src.playbackRate.value = o.rate || 1;
      g.gain.setValueAtTime(gain, t0); g.gain.setTargetAtTime(0, t0 + len, 0.06); src.connect(g); g.connect(this.songBus); src.start(t0); src.stop(t0 + len + 0.4);
    }
    return len;
  }
  /** Sing a run of words. `each(chord, i, delay)` is called for every chord. Returns the total length. */
  sing(words, o = {}) {
    const gap = o.gap || T.chordGapS; let t = o.at || 0, n = 0;
    for (const w of words) {
      for (const c of WORDS[w]?.chords || []) { this.chord(c, { ...o, at: t, len: gap * 0.85 }); o.each?.(c, n++, t, w); t += gap; }
      t += gap * 0.35;
    }
    if (this.ctx && !this.muted && !this.log) this.dip(0.6, t);
    return t;
  }
  dip(k, hold) { const t = this.ctx.currentTime, d = this.duck.gain; d.cancelScheduledValues(t); d.setTargetAtTime(1 - k, t, 0.05); d.setTargetAtTime(1, t + hold, 0.6); }
  sting(n) {
    if (this.log) { this.log.push({ t: this.clock, name: 'm_' + n, gain: 1, rate: 1 }); return; }
    if (!this.ctx || this.muted) return;
    this.file(n).then(b => { if (!b) return; const s = this.ctx.createBufferSource(); s.buffer = b; s.connect(this.musicBus); s.start(); this.dip(0.7, Math.min(4, b.duration * 0.6)); });
  }
  fadeOut(o, k = 0.5) { if (!o) return; o.g.gain.setTargetAtTime(0, this.ctx.currentTime, k); o.src.stop(this.ctx.currentTime + k * 6); }

  async score(name) {
    if (name === 'none') name = null;
    if (name && !LOOPS[name]) name = 'calm';
    this.want = name;
    const ctx = this.ctx; if (!ctx || this.cur?.name === name) return;
    this.fadeOut(this.cur, 0.6); this.cur = null;
    if (!name || this.loading === name) return;
    this.loading = name; const b = await this.file(name); if (this.loading === name) this.loading = null;
    if (this.want !== name || !b || this.cur) return;
    // keep only a few decoded loops in memory
    for (const k in this.files) if (LOOPS[k] && k !== name && Object.keys(this.files).length > 5) delete this.files[k];
    const g = ctx.createGain(); g.gain.value = 0; g.connect(this.duck); g.gain.setTargetAtTime(1, ctx.currentTime, 0.7);
    const src = ctx.createBufferSource(); src.buffer = b; src.loop = true; src.loopStart = 0.5; src.loopEnd = Math.min(b.duration, 0.5 + LOOPS[name]);
    src.connect(g); src.start(ctx.currentTime + 0.05, 0.5); this.cur = { name, g, src };
  }
  ambience(name) {
    this.wantAmb = name;
    const ctx = this.ctx; if (!ctx || (this.amb?.name || null) === (name || null)) return;
    this.fadeOut(this.amb, 0.5); this.amb = null;
    if (!name || !AMB[name]) return;
    const g = ctx.createGain(); g.gain.value = 0; g.connect(this.ambBus); g.gain.setTargetAtTime(({ hum: 0.2, crowd: 0.25, air: 0.3, room: 0.3, thrum: 0.3, engine: 0.4 })[name] ?? 0.45, ctx.currentTime, 0.8);
    const src = ctx.createBufferSource(); src.buffer = this.buffer(name); src.loop = true; src.connect(g); src.start(); this.amb = { name, g, src };
  }
}
