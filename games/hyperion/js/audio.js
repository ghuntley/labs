// Score playback, ambience and synthesized effects.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';
import { T } from './tuning.js';

const REV = '8a3ec564'; // set by tests/hyperion/stamp.mjs
const url = n => new URL(`../assets/audio/${n}.mp3?v=${REV}`, import.meta.url).href;
const MOOD = { calm: 'elegy', elegy: 'elegy', sorrow: 'elegy', tavern: 'noir', noir: 'noir', journey: 'theme', wonder: 'wonder', deep: 'wonder', mystery: 'dread', dread: 'dread', sacred: 'dread', tension: 'tension', storm: 'tension', battle: 'battle', cyber: 'cyber' };
const hz = m => 440 * 2 ** ((m - 69) / 12);

// Builds the effect graph on any context, live or offline.
export class Synth {
  constructor(c, out) {
    this.c = c; this.out = out;
    const n = c.sampleRate * 2; this.noise = c.createBuffer(1, n, c.sampleRate);
    const d = this.noise.getChannelData(0); let s = 7; for (let i = 0; i < n; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823 - 1; }
    this.verb = c.createConvolver(); const len = Math.floor(c.sampleRate * 2.4), ir = c.createBuffer(2, len, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const a = ir.getChannelData(ch); for (let i = 0; i < len; i++) { s = (s * 16807) % 2147483647; a[i] = (s / 1073741823 - 1) * (1 - i / len) ** 3; } }
    this.verb.buffer = ir; const vg = c.createGain(); vg.gain.value = 0.35; this.verb.connect(vg).connect(out);
  }
  env(t, a, dur, g, dest, wet = 0.2) {
    const e = this.c.createGain(); e.gain.setValueAtTime(0.0001, t); e.gain.linearRampToValueAtTime(g, t + a); e.gain.exponentialRampToValueAtTime(0.0001, t + a + dur);
    e.connect(dest || this.out);
    if (wet) { const w = this.c.createGain(); w.gain.value = wet; e.connect(w).connect(this.verb); }
    return e;
  }
  tone(t, f0, f1, dur, g = 0.2, type = 'sine', o = {}) {
    const s = this.c.createOscillator(); s.type = type; s.frequency.setValueAtTime(f0, t); if (f1 !== f0) s.frequency.exponentialRampToValueAtTime(Math.max(10, f1), t + (o.glide || dur));
    let node = s;
    if (o.lp) { const f = this.c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = o.lp; s.connect(f); node = f; }
    node.connect(this.env(t, o.a || 0.004, dur, g, o.dest, o.wet ?? 0.2)); s.start(t); s.stop(t + (o.a || 0.004) + dur + 0.05);
  }
  hiss(t, dur, g = 0.2, type = 'bandpass', f0 = 1000, f1 = f0, o = {}) {
    const s = this.c.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = this.c.createBiquadFilter(); f.type = type; f.Q.value = o.q || 1; f.frequency.setValueAtTime(f0, t); if (f1 !== f0) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    s.connect(f).connect(this.env(t, o.a || 0.005, dur, g, o.dest, o.wet ?? 0.2)); s.start(t, Math.random() * 1.5); s.stop(t + (o.a || 0.005) + dur + 0.05);
  }
  bell(t, m, g = 0.12, dur = 1.2) { const f = hz(m); this.tone(t, f, f, dur, g, 'sine', { wet: 0.5 }); this.tone(t, f * 2.76, f * 2.76, dur * 0.4, g * 0.3, 'sine', { wet: 0.5 }); this.tone(t, f * 2, f * 2, dur * 0.6, g * 0.25, 'triangle', { wet: 0.5 }); }
  voice(kind, pitches, t, g = 1) {
    for (const m of pitches) {
      const f = hz(m), k = g / Math.sqrt(pitches.length);
      if (kind === 'piano') {
        const dur = m < 50 ? 3.5 : 2.4;
        [[1, 0.22, 1], [2, 0.1, 0.7], [3, 0.05, 0.45], [4, 0.03, 0.3], [5, 0.015, 0.2]].forEach(([h, a, d]) => { this.tone(t, f * h * 1.0005, f * h, dur * d, a * k, 'sine', { wet: 0.45 }); });
        this.tone(t, f, f, 0.5, 0.08 * k, 'triangle', { lp: 1800, wet: 0.4 }); this.hiss(t, 0.03, 0.05 * k, 'lowpass', 1500);
      } else if (kind === 'pluck') {
        for (let i = 0; i < 4; i++) { const tt = t + i * 0.085, a = (i ? 0.5 : 1) * k; this.tone(tt, f, f, 0.35, 0.09 * a, 'sawtooth', { lp: 3200, wet: 0.35 }); this.tone(tt, f * 1.004, f * 1.004, 0.3, 0.07 * a, 'triangle', { wet: 0.35 }); }
      } else {
        this.tone(t, f * 2, f * 0.8, 0.4, 0.4 * k, 'sine', { glide: 0.12 }); this.hiss(t, 0.12, 0.2 * k, 'lowpass', 900, 200);
        this.bell(t, m + 24, 0.07 * k, 1.4);
      }
    }
  }
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a);
    switch (name) {
      case 'swing': H(0, 0.16, 0.16 * v, 'bandpass', 500 * r, 1800 * r, { a: 0.04, q: 1.5 }); break;
      case 'swingH': H(0, 0.28, 0.22 * v, 'bandpass', 300 * r, 1400 * r, { a: 0.08, q: 1.2 }); break;
      case 'punch': T(0, 160 * r, 50, 0.16, 0.5 * v); H(0, 0.08, 0.3 * v, 'lowpass', 2500, 400); break;
      case 'punchH': T(0, 130 * r, 38, 0.3, 0.7 * v); H(0, 0.16, 0.4 * v, 'lowpass', 3000, 300); break;
      case 'clash': [1, 1.47, 2.09, 2.76].forEach((h, i) => T(0, 900 * h * r, 890 * h * r, 0.35 - i * 0.05, 0.06 * v, 'square', { lp: 6000 })); T(0, 150, 60, 0.12, 0.35 * v); H(0, 0.06, 0.25 * v, 'highpass', 3000); break;
      case 'clashH': this.play('clash', t, v * 1.3, r * 0.8); T(0, 110, 35, 0.35, 0.6 * v); break;
      case 'shot': T(0, 1400 * r, 180, 0.14, 0.1 * v, 'sawtooth', { lp: 4000 }); T(0, 700 * r, 90, 0.12, 0.14 * v, 'square', { lp: 2000 }); H(0, 0.06, 0.1 * v, 'highpass', 2500); break;
      case 'foeshot': T(0, 600 * r, 120, 0.2, 0.08 * v, 'square', { lp: 2200 }); break;
      case 'zap': H(0, 0.08, 0.12 * v, 'highpass', 3000); T(0, 300, 100, 0.08, 0.1 * v, 'square', { lp: 1500 }); break;
      case 'boom': T(0, 90 * r, 28, 1.1, 0.8 * v, 'sine', { wet: 0.4 }); H(0, 1.4, 0.6 * v, 'lowpass', 2400, 80, { wet: 0.5 }); H(0, 0.2, 0.3 * v, 'highpass', 1500); break;
      case 'thud': T(0, 100 * r, 35, 0.4, 0.7 * v); H(0, 0.4, 0.4 * v, 'lowpass', 900, 100); break;
      case 'hurt': T(0, 140, 60, 0.22, 0.5 * v, 'triangle'); H(0, 0.15, 0.3 * v, 'lowpass', 1200, 200); break;
      case 'roll': H(0, 0.3, 0.14 * v, 'bandpass', 400, 900, { a: 0.08 }); break;
      case 'warn': T(0, 880, 1100, 0.12, 0.06 * v, 'triangle'); T(0.1, 1100, 1320, 0.12, 0.05 * v, 'triangle'); break;
      case 'charge': T(0, 200, 900, 0.7, 0.05 * v, 'sawtooth', { lp: 1500, a: 0.5 }); break;
      case 'thunder': H(0, 0.25, 0.5 * v, 'highpass', 1200, 400); H(0.02, 2.6, 0.7 * v, 'lowpass', 1200, 60, { wet: 0.6 }); T(0, 70, 30, 1.5, 0.5 * v); break;
      case 'zapbig': H(0, 0.5, 0.4 * v, 'bandpass', 3000, 500, { q: 0.7 }); T(0, 120, 60, 0.5, 0.25 * v, 'sawtooth', { lp: 2000 }); T(0, 80, 30, 0.7, 0.5 * v); break;
      case 'pick': this.bell(t, 81 + Math.round(r), 0.09 * v, 0.9); this.bell(t + 0.07, 88 + Math.round(r), 0.06 * v, 0.9); break;
      case 'heal': [72, 76, 79].forEach((m, i) => this.bell(t + i * 0.06, m, 0.07 * v, 0.7)); break;
      case 'ring': [74, 81, 86].forEach((m, i) => this.bell(t + i * 0.05, m + Math.round(r), 0.07 * v, 1)); H(0, 0.5, 0.12 * v, 'bandpass', 600, 3000, { a: 0.1 }); break;
      case 'step': H(0, 0.06, 0.07 * v, 'lowpass', 500 * r, 200, { wet: 0.05 }); break;
      case 'click': T(0, 660, 660, 0.06, 0.06 * v, 'triangle'); break;
      case 'page': H(0, 0.12, 0.05 * v, 'bandpass', 2500, 1500, { a: 0.03, wet: 0.05 }); break;
      case 'visit': this.bell(t, 62, 0.1 * v, 1.6); this.bell(t + 0.12, 69, 0.08 * v, 1.6); break;
      case 'right': [74, 78, 81, 86].forEach((m, i) => this.bell(t + i * 0.08, m, 0.08 * v, 1.2)); break;
      case 'wrong': T(0, 180, 150, 0.25, 0.12 * v, 'triangle'); T(0.12, 170, 140, 0.3, 0.1 * v, 'triangle'); break;
      case 'deny': T(0, 140, 120, 0.1, 0.1 * v, 'square', { lp: 600 }); break;
      case 'perfect': H(0, 0.6, 0.15 * v, 'bandpass', 3000, 400, { a: 0.05 }); this.bell(t, 93, 0.07 * v, 1); break;
      case 'shift': T(0, 800, 60, 1.2, 0.25 * v, 'sine', { wet: 0.6 }); H(0, 1.2, 0.2 * v, 'bandpass', 4000, 200, { wet: 0.6 }); break;
      case 'unshift': T(0, 80, 600, 0.5, 0.15 * v, 'sine', { a: 0.3 }); break;
      case 'shrike': [0, 1, 6, 11].forEach(k => T(0, hz(38 + k), hz(37 + k), 3, 0.12 * v, 'sawtooth', { lp: 900, a: 0.3, wet: 0.7 })); H(0, 2.5, 0.15 * v, 'bandpass', 5000, 2500, { q: 8, a: 0.4, wet: 0.8 }); [2340, 3170, 4410].forEach(f => T(0.1, f, f * 0.98, 2, 0.03 * v, 'sine', { wet: 0.8 })); break;
      case 'gust': H(0, 2.2, 0.3 * v, 'bandpass', 300, 900, { a: 0.6, q: 1.2 }); break;
      case 'boost': H(0, 0.8, 0.18 * v, 'bandpass', 300, 1600, { a: 0.15 }); T(0, 80, 160, 0.6, 0.12 * v, 'sawtooth', { lp: 500, a: 0.1 }); break;
      case 'lock': for (let i = 0; i < 4; i++) T(i * 0.18, 1200, 1200, 0.08, 0.05 * v, 'square', { lp: 3000 }); break;
      case 'portal': T(0, 200, 1200, 0.6, 0.12 * v, 'sine', { wet: 0.6 }); H(0, 0.7, 0.15 * v, 'bandpass', 500, 4000, { a: 0.2, wet: 0.6 }); break;
      case 'overheat': H(0, 0.9, 0.15 * v, 'highpass', 4000, 2000); break;
      case 'kill': T(0, 120, 40, 0.4, 0.5 * v); H(0.05, 0.3, 0.2 * v, 'lowpass', 700, 100); break;
      case 'tick': T(0, 1000, 1000, 0.04, 0.04 * v, 'sine', { wet: 0 }); break;
      case 'miss': T(0, 110, 90, 0.15, 0.1 * v, 'triangle'); break;
      case 'done': [62, 69, 74, 78].forEach((m, i) => { this.bell(t + i * 0.12, m + 12, 0.07 * v, 2); T(i * 0.12, hz(m), hz(m), 2.2, 0.05 * v, 'sawtooth', { lp: 1200, a: 0.3, wet: 0.6 }); }); break;
      case 'fail': [57, 53, 50].forEach((m, i) => T(i * 0.3, hz(m), hz(m) * 0.98, 1.4, 0.1 * v, 'sawtooth', { lp: 700, a: 0.1, wet: 0.6 })); T(0, 80, 30, 1.2, 0.4 * v); break;
      case 'wave': T(0, hz(50), hz(50), 0.9, 0.12 * v, 'sawtooth', { lp: 800, a: 0.08, wet: 0.5 }); T(0, hz(57), hz(57), 0.9, 0.08 * v, 'sawtooth', { lp: 800, a: 0.08, wet: 0.5 }); T(0, 90, 40, 0.6, 0.5 * v); break;
      case 'rally': [67, 74, 79].forEach((m, i) => this.bell(t + i * 0.1, m, 0.08 * v, 1.4)); break;
      case 'volley': H(0, 1.5, 0.12 * v, 'bandpass', 1500, 3000, { a: 0.5, q: 3 }); break;
    }
  }
}

// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e) {
  const metal = g.arms !== 'fists', r = 0.9 + Math.random() * 0.2, near = e.x === undefined ? 1 : Math.max(0.2, 1 - Math.hypot(e.x - g.p.x, e.z - g.p.z) / 30);
  switch (e.type) {
    case 'swing': return [[e.heavy ? 'swingH' : 'swing', 1, r]];
    case 'foeSwing': return [['swing', 0.6, r * 0.8]];
    case 'hit': return e.how === 'shot' ? [['zap', e.ally ? 0.3 : 0.7, r]] : [[(metal ? 'clash' : 'punch') + (e.how === 'heavy' ? 'H' : ''), e.ally ? 0.4 : 1, r]];
    case 'kill': return [['kill', 1, r]];
    case 'shot': return [['shot', e.ally ? 0.3 : 0.8, r]];
    case 'foeShot': return [['foeshot', 0.8, r]];
    case 'burst': case 'crash': case 'salvo': case 'barrageEnd': return [['boom', e.type === 'salvo' && !e.hit ? 0.5 : 1, r]];
    case 'slam': return [['thud', 1, r]];
    case 'hurt': return [['hurt', 1, r]];
    case 'roll': case 'evade': return [['roll', 1, r]];
    case 'wind': return [[e.kind === 'shoot' ? 'charge' : 'warn', e.kind === 'cut' ? 0.5 : 1, 1]];
    case 'warn': case 'glanceWarn': return [['warn', 0.8, 1]];
    case 'gustWarn': return [['warn', 1, 1], ['gust', 0.6, 1]];
    case 'gust': return [['gust', 1.2, 1]];
    case 'strikeAt': return [[e.hz === 'tesla' ? 'zapbig' : 'boom', near * 0.8, r]];
    case 'tideHit': case 'zone': case 'blink': return [['portal', e.type === 'blink' ? 0.5 : 1, 1]];
    case 'mobbed': case 'shove': case 'coreHit': return [['punch', 0.6, r]];
    case 'pickup': return [e.kind === 'heal' ? ['heal', 1, 1] : ['pick', 1, [0, 2, 4, 7, 9, 12][Math.min(5, e.chain)]]];
    case 'ring': return [['ring', 1, [0, 2, 4, 5, 7][Math.min(4, e.streak - 1)]]];
    case 'boost': return e.on ? [['boost', 1, 1]] : [];
    case 'lock': return [['lock', 1, 1]];
    case 'perfect': return [['perfect', 1, 1]];
    case 'shift': return [[e.on ? 'shift' : 'unshift', 1, 1]];
    case 'shrike': return [['shrike', 1, 1]];
    case 'wave': case 'phase': case 'rescue': case 'charge': return [['wave', e.type === 'charge' ? 0.5 : 1, 1]];
    case 'visit': return [['visit', 1, 1]];
    case 'line': return [['page', 1, 1]];
    case 'right': return [['right', 1, 1]];
    case 'wrong': return [['wrong', 1, 1]];
    case 'deny': return [['deny', 1, 1]];
    case 'overheat': return [['overheat', 1, 1]];
    case 'rallied': return [['rally', 1, 1]];
    case 'miss': return [['miss', 1, 1]];
    case 'beat': return g.o.song === 'prelude' ? [] : [['tick', e.b % 4 ? 0.6 : 1.2, 1]];
    case 'done': return [['done', g.mode === 'talk' ? 0.5 : 1, 1]];
    case 'fail': return [['fail', 1, 1]];
  }
  return [];
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.stepT = 0; this.last = {};
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    this.music = c.createGain(); this.sfx = c.createGain(); this.amb = c.createGain();
    this.music.connect(comp); this.sfx.connect(comp); this.amb.connect(this.sfx);
    // voices bypass the effects compressor so they stay clear and steady
    this.vox = c.createGain(); this.vox.connect(out);
    this.syn = new Synth(c, this.sfx);
    // two continuous beds: weather and engine
    const bed = (type, f) => { const s = c.createBufferSource(); s.buffer = this.syn.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.amb); s.start(0, Math.random()); return { fl, g }; };
    this.wind = bed('lowpass', 500); this.rain = bed('highpass', 2500);
    this.eng = c.createOscillator(); this.eng.type = 'sawtooth'; this.eng.frequency.value = 55; const ef = c.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 220; this.engG = c.createGain(); this.engG.gain.value = 0; this.eng.connect(ef).connect(this.engG).connect(this.amb); this.eng.start();
    this.apply(); if (this.want) this.score(this.want);
  }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime, v = this.voicing, ease = v ? 0.12 : 0.5;
    this.music.gain.setTargetAtTime(this.prefs.music * 0.8 * (this.duck ? 0.35 : v ? T.voiceDuckMusic : 1), t, this.duck ? 0.3 : ease);
    this.sfx.gain.setTargetAtTime(this.prefs.sfx * (v ? T.voiceDuckSfx : 1), t, v ? 0.08 : 0.3);
    this.amb.gain.setTargetAtTime(v ? T.voiceDuckAmb : 1, t, ease);
    this.voxLevel = (this.prefs.voice ?? 1) * T.voiceGain; this.vox.gain.setTargetAtTime(this.voxLevel, t, 0.03);
  }
  setDuck(d) { if (d !== this.duck) { this.duck = d; this.apply(); } }
  setVoice(v) { if (v !== !!this.voicing) { this.voicing = v; this.apply(); } }
  load(n) {
    // decoded music is large, so only the last few tracks stay in memory
    const had = this.bufs[n]; delete this.bufs[n];
    this.bufs[n] = had || fetch(url(n)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => this.c.decodeAudioData(b)).catch(() => { delete this.bufs[n]; return null; });
    const ks = Object.keys(this.bufs); for (const k of ks.slice(0, Math.max(0, ks.length - 3))) delete this.bufs[k];
    return this.bufs[n];
  }
  async score(mood) {
    const n = TRACKS[mood] ? mood : MOOD[mood] || (mood ? 'theme' : null);
    this.want = n; if (!this.c || this.cur?.n === n) return;
    if (this.cur) { const o = this.cur; o.g.gain.setTargetAtTime(0, this.c.currentTime, 0.6); o.s.stop(this.c.currentTime + 3); this.cur = null; }
    if (!n) return;
    const b = await this.load(n); if (!b || this.want !== n || this.cur) return;
    const s = this.c.createBufferSource(), g = this.c.createGain(); s.buffer = b; s.loop = true; s.loopStart = 0.5; s.loopEnd = Math.min(b.duration, 0.5 + TRACKS[n]);
    g.gain.value = 0; g.gain.setTargetAtTime(1, this.c.currentTime, 0.8); s.connect(g).connect(this.music); s.start(0, 0.5);
    this.cur = { n, s, g };
  }
  play(name, v = 1, r = 1) {
    if (!this.syn || this.prefs.muted) return;
    const t = this.c.currentTime; if (t - (this.last[name] || -1) < 0.04) return; this.last[name] = t;
    this.syn.play(name, t, v, r);
  }
  cue(c) { if (c === 'thunder') this.play('thunder', 0.7); else if (c === 'distant') this.play('boom', 0.25, 0.7); else if (c === 'volley') this.play('volley'); else if (c === 'nova') { this.play('boom', 1.2, 0.6); this.play('shrike', 0.5); } }
  update(g, evs, dt) {
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.3);
    if (!g) { set(this.wind.g.gain, 0); set(this.rain.g.gain, 0); set(this.engG.gain, 0); return; }
    for (const e of evs) {
      if (e.type === 'note') { if (!this.prefs.muted) this.syn.voice(g.song.voice, e.n.pitch, t); continue; }
      if (e.type === 'line' && g.voice) continue;
      for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    }
    const L = g.L, w = L.env.weather, out = !L.ceil;
    set(this.rain.g.gain, w === 'storm' ? 0.07 : w === 'rain' ? 0.045 : 0);
    const fly = g.mode === 'flight' && !g.failed;
    set(this.wind.g.gain, fly ? 0.12 + (g.boosting ? 0.1 : 0) : g.gust?.st === 'blow' ? 0.3 : out && L.env.sky !== 'space' ? 0.05 + (L.water ? 0.04 : 0) : 0.02);
    set(this.wind.fl.frequency, fly ? 500 + g.speed * 12 : L.env.sky === 'cyber' ? 200 : 380);
    const engine = fly && ['ship', 'skimmer', 'squid', 'data', 'barge', 'airship'].includes(g.o.vehicle);
    set(this.engG.gain, engine ? 0.06 : 0); set(this.eng.frequency, 40 + (g.speed || 0) * 0.8);
    if (!fly && g.p.speed > 1.5 && !g.talk) { this.stepT -= dt * g.p.speed; if (this.stepT <= 0) { this.stepT = 1.9; this.play('step', 1, 0.8 + Math.random() * 0.5); } }
  }
}
