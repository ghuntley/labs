// Synthesised sound effects, ambience and the streamed score.
import { audioSession } from '../../audio-session.js';
import { url } from './assets.js';
import { T } from '../core/tuning.js';

// Every cue is built from a few primitives so the same code renders live or offline.
export class Synth {
  constructor(ctx, out) {
    this.c = ctx; this.out = out; this.last = {}; this.voices = 0;
    const n = ctx.sampleRate * 2, b = this.noise = ctx.createBuffer(1, n, ctx.sampleRate), d = b.getChannelData(0); let s = 7;
    for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647) * 2 - 1; }
    this.seed = 3;
    const len = ctx.sampleRate * 1.8, ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const x = ir.getChannelData(ch); for (let i = 0; i < len; i++) x[i] = (this.r() * 2 - 1) * (1 - i / len) ** 3; }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir; this.wet = ctx.createGain(); this.wet.gain.value = 0.22; this.verb.connect(this.wet).connect(out);
    this.bus = ctx.createGain(); this.bus.connect(out); this.bus.connect(this.verb);
  }
  r() { this.seed = (this.seed * 16807) % 2147483647; return this.seed / 2147483647; }
  env(t, a, d, g) { const e = this.c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + d); e.connect(this.bus); return e; }
  tone(t, f0, f1, d, g, type = 'sine', a = 0.005) { const o = this.c.createOscillator(); o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + d); o.connect(this.env(t, a, d, g)); o.start(t); o.stop(t + a + d + 0.05); }
  hiss(t, type, f0, f1, d, g, q = 1, a = 0.005) {
    const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true; const f = this.c.createBiquadFilter(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + a + d);
    s.connect(f).connect(this.env(t, a, d, g)); s.start(t, this.r()); s.stop(t + a + d + 0.05);
  }
  chime(t, notes, gap = 0.07, g = 0.12, d = 0.8) { notes.forEach((f, i) => { this.tone(t + i * gap, f, f, d, g, 'sine'); this.tone(t + i * gap, f * 2.01, f * 2.01, d * 0.5, g * 0.3, 'triangle'); }); }
  metal(t, f, g) { for (const [k, d] of [[1, 0.5], [1.51, 0.4], [2.23, 0.3], [2.97, 0.2]]) this.tone(t, f * k, f * k * 0.99, d, g / k, 'sine', 0.002); }
  play(name, g = 1, p = 1, at) {
    const t = at ?? this.c.currentTime + 0.005, j = p * (0.94 + this.r() * 0.12), S = SCALE;
    if (at === undefined) { if (t - (this.last[name] || -1) < 0.045) return; this.last[name] = t; }
    switch (name) {
      case 'swing': this.hiss(t, 'bandpass', 500 * j, 2200 * j, 0.16, 0.35 * g, 1.5, 0.05); break;
      case 'heavy': this.hiss(t, 'bandpass', 250 * j, 1400 * j, 0.3, 0.5 * g, 1.2, 0.12); break;
      case 'hit': this.tone(t, 160 * j, 55, 0.14, 0.5 * g); this.hiss(t, 'lowpass', 3000 * j, 400, 0.1, 0.5 * g); this.hiss(t, 'highpass', 3000, 5000, 0.04, 0.15 * g); break;
      case 'hitHeavy': this.tone(t, 130 * j, 38, 0.35, 0.8 * g); this.hiss(t, 'lowpass', 4000, 200, 0.3, 0.7 * g); this.metal(t, 420 * j, 0.05 * g); break;
      case 'crit': this.metal(t, 900 * j, 0.08 * g); break;
      case 'hurt': this.tone(t, 110 * j, 45, 0.25, 0.7 * g); this.hiss(t, 'lowpass', 1200, 150, 0.25, 0.6 * g); this.tone(t, 220 * j, 140, 0.15, 0.12 * g, 'sawtooth'); break;
      case 'kill': this.tone(t, 100, 30, 0.5, 0.7 * g); this.hiss(t, 'lowpass', 2000, 100, 0.5, 0.5 * g); this.chime(t + 0.05, [587, 880], 0.05, 0.05 * g, 0.5); break;
      case 'block': this.metal(t, 520 * j, 0.14 * g); this.hiss(t, 'highpass', 2000, 4000, 0.08, 0.3 * g); break;
      case 'parry': this.metal(t, 780, 0.2 * g); this.metal(t + 0.03, 1170, 0.12 * g); this.chime(t, [1175, 1760], 0.04, 0.1 * g, 1); this.tone(t, 120, 50, 0.2, 0.5 * g); break;
      case 'dodge': this.hiss(t, 'bandpass', 300 * j, 900, 0.25, 0.3 * g, 1, 0.06); break;
      case 'perfect': this.tone(t, 1200, 300, 0.5, 0.12 * g, 'sine'); this.chime(t, [880, 1319], 0.06, 0.08 * g); break;
      case 'cast': this.tone(t, 300 * j, 900 * j, 0.3, 0.12 * g, 'triangle', 0.05); this.hiss(t, 'bandpass', 800, 4000, 0.35, 0.2 * g, 2, 0.1); this.chime(t, [S[0] * 2, S[4] * 2], 0.05, 0.05 * g, 0.6); break;
      case 'nova': this.tone(t, 90, 28, 0.9, 0.9 * g); this.hiss(t, 'lowpass', 5000, 120, 0.9, 0.7 * g); this.tone(t, 600, 100, 0.5, 0.1 * g, 'sawtooth'); break;
      case 'fire': this.hiss(t, 'lowpass', 400, 2500, 0.6, 0.6 * g, 0.8, 0.1); this.hiss(t + 0.1, 'bandpass', 3000, 1500, 0.5, 0.15 * g, 3); break;
      case 'stone': this.tone(t, 70, 30, 0.7, 0.8 * g); for (let i = 0; i < 5; i++) this.hiss(t + i * 0.05, 'lowpass', 1500, 200, 0.2, 0.4 * g); break;
      case 'beam': this.tone(t, 200, 1600, 0.4, 0.15 * g, 'sawtooth', 0.02); this.tone(t, 400, 2400, 0.5, 0.12 * g); break;
      case 'blink': this.tone(t, 1800, 300, 0.25, 0.12 * g, 'sine'); this.hiss(t, 'highpass', 6000, 1500, 0.25, 0.2 * g); break;
      case 'aura': this.chime(t, [S[0], S[2], S[4], S[7]].map(f => f * 2), 0.06, 0.08 * g, 1.2); break;
      case 'heal': this.chime(t, [S[2] * 2, S[4] * 2, S[7] * 2], 0.08, 0.06 * g, 0.8); break;
      case 'bolt': this.tone(t, 900 * j, 200, 0.18, 0.12 * g, 'square'); this.hiss(t, 'bandpass', 2000, 800, 0.15, 0.2 * g); break;
      case 'arrow': this.tone(t, 180 * j, 120, 0.12, 0.2 * g, 'triangle'); this.hiss(t, 'highpass', 3000, 6000, 0.12, 0.12 * g); break;
      case 'thunder': this.hiss(t, 'highpass', 1500, 800, 0.2, 0.5 * g); this.hiss(t + 0.05, 'lowpass', 1200, 60, 2.4, 0.9 * g, 0.7, 0.05); this.tone(t, 60, 30, 1.5, 0.5 * g); break;
      case 'blast': this.tone(t, 80 * j, 30, 0.6, 0.7 * g); this.hiss(t, 'lowpass', 2500, 100, 0.7, 0.6 * g); break;
      case 'warn': this.tone(t, 660 * j, 990 * j, 0.12, 0.06 * g, 'triangle'); this.tone(t + 0.1, 990 * j, 990 * j, 0.1, 0.05 * g, 'triangle'); break;
      case 'roar': this.tone(t, 90, 50, 1.6, 0.3 * g, 'sawtooth', 0.2); this.tone(t, 137, 70, 1.5, 0.2 * g, 'sawtooth', 0.2); this.hiss(t, 'bandpass', 500, 200, 1.6, 0.8 * g, 1.5, 0.2); break;
      case 'step': this.hiss(t, 'lowpass', 700 * j, 200, 0.06, 0.12 * g); break;
      case 'pickup': this.chime(t, [S[Math.floor(p) % 8] * 4], 0, 0.06 * g, 0.4); break;
      case 'gather': this.chime(t, [S[Math.floor(p) % 8] * 2, S[(Math.floor(p) + 4) % 8] * 2], 0.06, 0.09 * g, 0.6); break;
      case 'lore': this.hiss(t, 'bandpass', 2500, 1500, 0.15, 0.15 * g, 1, 0.03); this.chime(t + 0.05, [S[4] * 2, S[7] * 2], 0.1, 0.06 * g, 1); break;
      case 'ui': this.tone(t, 520, 480, 0.06, 0.08 * g, 'triangle'); break;
      case 'confirm': this.chime(t, [S[0] * 2, S[4] * 2], 0.05, 0.08 * g, 0.4); break;
      case 'back': this.tone(t, 440, 330, 0.08, 0.08 * g, 'triangle'); break;
      case 'page': this.hiss(t, 'bandpass', 1800 * j, 3200, 0.08, 0.06 * g, 1.2, 0.02); break;
      case 'good': this.chime(t, [S[0] * 2, S[2] * 2, S[4] * 2], 0.07, 0.1 * g, 0.7); break;
      case 'bad': this.tone(t, 200, 150, 0.25, 0.15 * g, 'triangle'); this.tone(t + 0.12, 160, 120, 0.3, 0.15 * g, 'triangle'); break;
      case 'refuse': this.tone(t, 140, 130, 0.1, 0.15 * g, 'square'); break;
      case 'tick': this.chime(t, [S[Math.floor(p) % 8] * 2], 0, 0.1 * g, 0.5); break;
      case 'objective': this.chime(t, [S[4], S[7] * 1, S[9]], 0.09, 0.08 * g, 1.2); break;
      case 'level': this.chime(t, [S[0], S[2], S[4], S[7], S[9], S[11]].map(f => f * 2), 0.07, 0.1 * g, 1.4); break;
      case 'oath': this.tone(t, 73, 73, 3, 0.4 * g, 'sine', 0.3); this.hiss(t, 'bandpass', 300, 6000, 2.5, 0.3 * g, 1, 0.8); this.chime(t, S.map(f => f * 2), 0.08, 0.07 * g, 2.5); break;
      case 'resolve': this.chime(t, [S[0], S[4], S[7]], 0.25, 0.06 * g, 2.5); break;
      case 'horn': for (const f of [146.8, 220]) { this.tone(t, f, f, 1.1, 0.1 * g, 'sawtooth', 0.15); this.tone(t, f * 1.005, f, 1.1, 0.1 * g, 'triangle', 0.15); } break;
      case 'volley': for (let i = 0; i < 8; i++) this.hiss(t + i * 0.04, 'bandpass', 2500, 900, 0.5, 0.1 * g, 4, 0.2); break;
      case 'thud': for (let i = 0; i < 8; i++) this.tone(t + this.r() * 0.2, 200 * this.r() + 100, 80, 0.08, 0.3 * g, 'triangle'); break;
      case 'wind': this.hiss(t, 'bandpass', 200, 1200, 1.2, 0.4 * g, 1, 0.4); break;
      case 'ring': this.chime(t, [S[Math.floor(p) % 8] * 2, S[Math.floor(p) % 8] * 3], 0.05, 0.1 * g, 0.8); break;
      case 'alert': this.tone(t, 880, 880, 0.08, 0.1 * g, 'square'); this.tone(t + 0.1, 1175, 1175, 0.15, 0.1 * g, 'square'); break;
    }
  }
}
// D dorian, in key with the score.
const SCALE = [0, 2, 3, 5, 7, 9, 10, 12, 14, 15, 17, 19].map(n => 293.66 * 2 ** (n / 12));

/** Maps a game event to [cue, gain, pitch]. */
const CRAFT_CUE = { mend: 'heal', surge: 'cast', weave: 'blink', flame: 'fire', shape: 'stone', song: 'ring', coin: 'pickup', strike: 'swing', chips: 'thud', sketch: 'page', spark: 'bolt' };
export function cueFor(e, p) {
  const near = e.a && p ? Math.max(0.15, 1 - Math.hypot(e.a.x - p.x, e.a.z - p.z) / 30) : e.x !== undefined && p ? Math.max(0.2, 1 - Math.hypot(e.x - p.x, e.z - p.z) / 35) : 1;
  switch (e.type) {
    case 'swing': return [e.heavy ? 'heavy' : 'swing', 0.8, 1 + e.n * 0.08];
    case 'foeSwing': return ['swing', 0.5 * near, 0.8];
    case 'hit': if (e.a.hero) return null; return [e.heavy ? 'hitHeavy' : 'hit', e.src?.hero ? 1 : 0.4 * near, 1];
    case 'hurt': return ['hurt', 1];
    case 'kill': return e.a.team === 1 ? ['kill', e.a.boss ? 1.4 : 0.8 * near] : null;
    case 'block': return ['block', 1]; case 'parry': return ['parry', 1]; case 'dodge': return ['dodge', 1]; case 'perfect': return ['perfect', 1];
    case 'tonic': case 'secondWind': return ['heal', 1.2];
    case 'cast': return ['cast', 1]; case 'nova': return ['nova', e.big ? 1.3 : 0.8];
    case 'cone': return ['fire', 1]; case 'wall': case 'slam': return ['stone', 0.9]; case 'beam': return ['beam', 1]; case 'blink': return ['blink', near]; case 'aura': return ['aura', 1];
    case 'shoot': return [e.a.team === 1 ? 'arrow' : 'bolt', 0.7 * near];
    case 'blast': return [e.kind === 'lightning' || e.kind === 'storm' ? 'thunder' : e.kind === 'fire' ? 'fire' : e.kind === 'arrows' ? 'thud' : 'blast', 0.6 * near];
    case 'telegraph': return e.a.tgt?.hero || e.a.strikeMe ? (e.a.ai === 'giant' && Math.random() < 0.25 ? ['roar', 0.8] : ['warn', 0.8, e.mv === 'swing' ? 1 : 0.75]) : null;
    case 'pickup': return ['pickup', 1, Math.floor(Math.random() * 6)];
    case 'refuse': return ['refuse', 0.6];
    case 'gather': return ['gather', 1, e.n]; case 'clue': case 'detail': return ['lore', 1];
    case 'ring': return ['ring', 1, e.n]; case 'takeoff': return ['wind', 1];
    case 'oath': return ['oath', 1]; case 'resolve': return ['resolve', 1];
    case 'beatDone': return ['objective', 0.8]; case 'wave': case 'order': case 'squad': return ['horn', 0.8];
    case 'right': case 'virtue': return ['good', 0.8]; case 'wrong': case 'miss': return ['bad', 0.8];
    case 'step': return CRAFT_CUE[e.fx] ? [CRAFT_CUE[e.fx], e.perfect ? 0.8 : 0.5, e.fx === 'song' ? (e.n || 0) + 2 : 1] : ['good', e.perfect ? 1 : 0.6]; case 'tick': return ['tick', 1, e.n];
    case 'riposte': return ['hitHeavy', 1.1, 1.2]; case 'fury': return [e.a.ai === 'giant' ? 'roar' : 'nova', 1.2, 0.8]; case 'raid': return ['warn', 1, 0.6];
    case 'via': return ['tick', 0.5, e.n]; case 'shelter': return ['heal', 1]; case 'lure': return [e.how === 'Toss a stone' ? 'thud' : 'blink', 0.8]; case 'slip': return ['alert', 1, 0.8];
    case 'volley': return ['volley', 1]; case 'volleyHit': return ['thud', 1]; case 'noticed': return ['alert', 0.7];
    default: return null;
  }
}

export const CAPTION = { thunder: 'Thunder', horn: 'A war horn', roar: 'A monstrous roar', volley: 'Arrows incoming', alert: 'You have been noticed', warn: 'Attack incoming' };

export function scoreFor(m) {
  if (!m) return 'title'; const b = m.beat || {}, mood = m.mood, env = m.env;
  if (m.isArena) return 'battle';
  const quiet = m.g?.calm || (m.g?.how === 'follow' && !b.foe);
  if (['fight', 'duel', 'boss', 'defend', 'command', 'escape', 'chase', 'bridge', 'survive'].includes(b.type) && m.phase !== 'done' && !quiet) return 'battle';
  if (b.type === 'resolve' || mood === 'gloom' || env === 'prison') return 'sorrow';
  if (b.type === 'oath' || b.type === 'fly' || mood === 'radiant') return 'title';
  if (env === 'shadesmar' || env === 'vision' || env === 'depths') return 'mystic';
  if (['palace', 'library', 'chamber', 'tavern', 'tower', 'city', 'market'].includes(env)) return 'court';
  return 'wander';
}
const AMB = { out: ['lowpass', 500, 0.10], storm: ['lowpass', 900, 0.3], rain: ['highpass', 1500, 0.08], sea: ['lowpass', 700, 0.16], in: ['lowpass', 180, 0.08], cave: ['bandpass', 240, 0.12], crowd: ['bandpass', 600, 0.05] };

export class Audio {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null;
    this.session = audioSession({ gain: 0.9, muted: !!prefs.muted, connect: (ctx, master) => this.connect(ctx, master) });
  }
  connect(ctx, master) {
    this.ctx = ctx; const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(master);
    // Voices sit in front: music and effects dip while someone speaks.
    this.vox = ctx.createGain(); this.vox.connect(comp);
    this.bedM = ctx.createGain(); this.bedM.connect(comp); this.bedS = ctx.createGain(); this.bedS.connect(comp);
    this.sfx = ctx.createGain(); this.sfx.connect(this.bedS); this.mus = ctx.createGain(); this.mus.connect(this.bedM); this.duckG = ctx.createGain(); this.duckG.connect(this.mus);
    this.syn = new Synth(ctx, this.sfx);
    const s = ctx.createBufferSource(); s.buffer = this.syn.noise; s.loop = true; this.ambF = ctx.createBiquadFilter(); this.ambG = ctx.createGain(); this.ambG.gain.value = 0; s.connect(this.ambF).connect(this.ambG).connect(this.sfx); s.start();
    const lfo = ctx.createOscillator(), lg = ctx.createGain(); lfo.frequency.value = 0.13; lg.gain.value = 150; lfo.connect(lg).connect(this.ambF.frequency); lfo.start();
    this.apply(); if (this.want) { const w = this.want; this.want = null; this.score(w); } if (this.ambWant) this.ambience(this.ambWant);
  }
  apply() { this.session.mute(!!this.prefs.muted); if (!this.ctx) return; this.sfx.gain.value = this.prefs.sfx * 0.8; this.mus.gain.value = this.prefs.music * 0.55; this.vox.gain.value = (this.prefs.voice ?? 1) * T.voiceGain; }
  speak(on) {
    if (!this.ctx) return; const t = this.ctx.currentTime, k = on ? 0.12 : 0.6;
    for (const [g, v] of [[this.bedM.gain, T.voiceDuckMusic], [this.bedS.gain, T.voiceDuckSfx]]) { g.cancelScheduledValues(t); g.setTargetAtTime(on ? v : 1, t + (on ? 0 : 0.35), k); }
  }
  play(n, g = 1, p = 1) { if (this.syn && this.ctx.state === 'running' && !this.prefs.muted) this.syn.play(n, g, p); }
  event(e, p) { const c = cueFor(e, p); if (c) { this.play(...c); if (e.type === 'oath' || (e.type === 'nova' && e.big) || e.type === 'parry') this.duck(0.5, 1.2); } return c; }
  duck(k, d) { if (!this.ctx) return; const g = this.duckG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, 0.05); g.setTargetAtTime(1, t + d, 0.5); }
  load(n) { return (this.bufs[n] ||= fetch(url(`assets/music/${n}.mp3`)).then(r => r.arrayBuffer()).then(b => new Promise((ok, no) => this.ctx.decodeAudioData(b, ok, no))).catch(() => null)); }
  async score(n) {
    if (n === this.want) return; this.want = n; if (!this.ctx) return;
    const buf = n && await this.load(n); if (this.want !== n) return;
    // Decoded scores are large; keep only the last few.
    this.recent = [n, ...(this.recent || []).filter(k => k !== n)]; for (const k of this.recent.splice(3)) delete this.bufs[k];
    const t = this.ctx.currentTime;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, t, 0.6); o.s.stop(t + 3); this.cur = null; }
    if (!buf) return;
    const s = this.ctx.createBufferSource(), g = this.ctx.createGain(); s.buffer = buf; s.loop = true; s.loopStart = 0.5; s.loopEnd = buf.duration - 0.5;
    g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.7); s.connect(g).connect(this.duckG); s.start(t, 0.5); this.cur = { s, g };
  }
  async sting(n) {
    if (!this.ctx || this.prefs.muted) return; const buf = await this.load(n); if (!buf) return;
    const s = this.ctx.createBufferSource(); s.buffer = buf; s.connect(this.mus); s.start(); this.duck(0.25, buf.duration * 0.6);
  }
  ambience(k) {
    this.ambWant = k; if (!this.ctx) return; const a = AMB[k], t = this.ctx.currentTime;
    if (!a) { this.ambG.gain.setTargetAtTime(0, t, 0.5); return; }
    this.ambF.type = a[0]; this.ambF.frequency.setTargetAtTime(a[1], t, 0.5); this.ambG.gain.setTargetAtTime(a[2], t, 0.8);
  }
}
export function ambFor(m) {
  if (!m) return null; const e = m.env, md = m.mood;
  if (e === 'depths') return 'cave';
  if (!m.w.L.def.out) return e === 'tavern' ? 'crowd' : 'in';
  if (md === 'highstorm' || md === 'everstorm' || e === 'sky') return 'storm'; if (md === 'rain') return 'rain';
  if (e === 'shore' || e === 'ship') return 'sea'; if (e === 'market') return 'crowd'; return 'out';
}

/** Renders a list of cues to a base64 16-bit stereo WAV for capture. */
export async function renderOffline(cues, dur, sr = 44100) {
  const ctx = new OfflineAudioContext(2, Math.ceil(dur * sr), sr), comp = ctx.createDynamicsCompressor(); comp.threshold.value = -14; comp.connect(ctx.destination);
  const g = ctx.createGain(); g.gain.value = 0.8; g.connect(comp); const syn = new Synth(ctx, g);
  for (const c of cues) if (c.t < dur) syn.play(c.s, c.g, c.p || 1, Math.max(0, c.t));
  const b = await ctx.startRendering(), L = b.getChannelData(0), R = b.getChannelData(1), n = L.length, out = new DataView(new ArrayBuffer(44 + n * 4));
  const str = (o, s) => [...s].forEach((ch, i) => out.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF'); out.setUint32(4, 36 + n * 4, true); str(8, 'WAVEfmt '); out.setUint32(16, 16, true); out.setUint16(20, 1, true); out.setUint16(22, 2, true); out.setUint32(24, sr, true); out.setUint32(28, sr * 4, true); out.setUint16(32, 4, true); out.setUint16(34, 16, true); str(36, 'data'); out.setUint32(40, n * 4, true);
  for (let i = 0; i < n; i++) { out.setInt16(44 + i * 4, Math.max(-1, Math.min(1, L[i])) * 32767, true); out.setInt16(46 + i * 4, Math.max(-1, Math.min(1, R[i])) * 32767, true); }
  const u = new Uint8Array(out.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode.apply(null, u.subarray(i, i + 32768)); return btoa(s);
}
