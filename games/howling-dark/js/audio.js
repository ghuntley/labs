// Score playback, per-chapter voices, ambience and synthesized effects.
import { audioSession } from '../../audio-session.js';
import { TRACKS } from './tracks.js';

const REV = '6e028a08'; // set by tests/howling-dark/stamp.mjs
const url = n => new URL(`../assets/${n}?v=${REV}`, import.meta.url).href;
const hz = m => 440 * 2 ** ((m - 69) / 12);
export const voiceFile = n => `voice/${String(n).padStart(2, '0')}.bin`;

// One chapter's voices: a run of separately encoded clips, decoded as they are needed.
export class Voices {
  constructor(ch) { this.ch = ch; this.buf = null; this.cache = new Map(); }
  load() {
    if (!this.ch.vo) return Promise.resolve(null);
    return (this.job ||= fetch(url(voiceFile(this.ch.n))).then(r => { if (!r.ok) throw new Error('voice'); return r.arrayBuffer(); }).then(b => (this.buf = b)).catch(() => { this.job = null; return null; }));
  }
  async clip(c, id) {
    const e = this.ch.vo?.[id]; if (!e) return null;
    if (!this.cache.has(id)) this.cache.set(id, this.load().then(b => (b ? c.decodeAudioData(b.slice(e[0], e[0] + e[1])) : null)).catch(() => null));
    if (this.cache.size > 24) this.cache.delete(this.cache.keys().next().value);
    return this.cache.get(id);
  }
}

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
  play(name, t = this.c.currentTime, v = 1, r = 1) {
    const T = (dt, ...a) => this.tone(t + dt, ...a), H = (dt, ...a) => this.hiss(t + dt, ...a);
    switch (name) {
      case 'swing': H(0, 0.16, 0.16 * v, 'bandpass', 500 * r, 1800 * r, { a: 0.04, q: 1.5 }); T(0, 180 * r, 320 * r, 0.16, 0.05 * v, 'sine', { a: 0.03 }); break;
      case 'swingH': H(0, 0.28, 0.22 * v, 'bandpass', 300 * r, 1400 * r, { a: 0.08, q: 1.2 }); T(0, 120 * r, 260 * r, 0.28, 0.08 * v, 'triangle', { a: 0.05 }); break;
      case 'parry': [1, 1.51, 2.42, 3.1].forEach((h, i) => T(0, 1200 * h, 1190 * h, 0.9 - i * 0.15, 0.06 * v, 'sine', { wet: 0.5 })); T(0, 160, 50, 0.2, 0.5 * v); H(0, 0.08, 0.3 * v, 'highpass', 4000); break;
      case 'guard': H(0, 0.08, 0.1 * v, 'bandpass', 2500, 3500); T(0, 700, 900, 0.06, 0.04 * v, 'triangle'); break;
      case 'draw': T(0, 200, 1200, 0.4, 0.08 * v, 'sine', { wet: 0.5 }); H(0, 0.4, 0.08 * v, 'bandpass', 2000, 6000, { a: 0.1 }); break;
      case 'virtue': [60, 67, 72].forEach((m, i) => this.bell(t + i * 0.07, m + 12 + Math.round(r), 0.06 * v, 1)); break;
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
      case 'zapbig': H(0, 0.5, 0.4 * v, 'bandpass', 3000, 500, { q: 0.7 }); T(0, 120, 60, 0.5, 0.25 * v, 'sawtooth', { lp: 2000 }); T(0, 80, 30, 0.7, 0.5 * v); break;
      case 'pick': this.bell(t, 72 + Math.round(r), 0.09 * v, 0.9); this.bell(t + 0.07, 79 + Math.round(r), 0.06 * v, 0.9); break;
      case 'heal': [72, 75, 79].forEach((m, i) => this.bell(t + i * 0.06, m, 0.07 * v, 0.7)); break;
      case 'step': H(0, 0.06, 0.07 * v, 'lowpass', 500 * r, 200, { wet: 0.05 }); break;
      case 'click': T(0, 660, 660, 0.06, 0.06 * v, 'triangle'); break;
      case 'page': H(0, 0.12, 0.05 * v, 'bandpass', 2500, 1500, { a: 0.03, wet: 0.05 }); break;
      case 'visit': this.bell(t, 60, 0.1 * v, 1.6); this.bell(t + 0.12, 67, 0.08 * v, 1.6); break;
      case 'right': [72, 75, 79, 84].forEach((m, i) => this.bell(t + i * 0.08, m, 0.08 * v, 1.2)); break;
      case 'wrong': T(0, 180, 150, 0.25, 0.12 * v, 'triangle'); T(0.12, 170, 140, 0.3, 0.1 * v, 'triangle'); break;
      case 'deny': T(0, 140, 120, 0.1, 0.1 * v, 'square', { lp: 600 }); break;
      case 'perfect': H(0, 0.6, 0.15 * v, 'bandpass', 3000, 400, { a: 0.05 }); this.bell(t, 91, 0.07 * v, 1); break;
      case 'dread': [0, 1, 6, 11].forEach(k => T(0, hz(36 + k), hz(35 + k), 3, 0.12 * v, 'sawtooth', { lp: 900, a: 0.3, wet: 0.7 })); H(0, 2.5, 0.15 * v, 'bandpass', 5000, 2500, { q: 8, a: 0.4, wet: 0.8 }); [2340, 3170, 4410].forEach(f => T(0.1, f, f * 0.98, 2, 0.03 * v, 'sine', { wet: 0.8 })); break;
      case 'kill': T(0, 120, 40, 0.4, 0.5 * v); H(0.05, 0.3, 0.2 * v, 'lowpass', 700, 100); break;
      case 'miss': T(0, 110, 90, 0.15, 0.1 * v, 'triangle'); break;
      case 'done': [60, 67, 72, 75].forEach((m, i) => { this.bell(t + i * 0.12, m + 12, 0.07 * v, 2); T(i * 0.12, hz(m), hz(m), 2.2, 0.05 * v, 'sawtooth', { lp: 1200, a: 0.3, wet: 0.6 }); }); break;
      case 'fail': [55, 51, 48].forEach((m, i) => T(i * 0.3, hz(m), hz(m) * 0.98, 1.4, 0.1 * v, 'sawtooth', { lp: 700, a: 0.1, wet: 0.6 })); T(0, 80, 30, 1.2, 0.4 * v); break;
      case 'wave': T(0, hz(48), hz(48), 0.9, 0.12 * v, 'sawtooth', { lp: 800, a: 0.08, wet: 0.5 }); T(0, hz(55), hz(55), 0.9, 0.08 * v, 'sawtooth', { lp: 800, a: 0.08, wet: 0.5 }); T(0, 90, 40, 0.6, 0.5 * v); break;
      case 'gather': T(0, 110, 330, 0.4, 0.08 * v, 'sawtooth', { lp: 900, a: 0.3 }); H(0, 0.4, 0.08 * v, 'bandpass', 400, 2400, { a: 0.3, q: 3 }); break;
      case 'charged': this.bell(t, 84, 0.08 * v, 0.6); T(0, 220, 440, 0.15, 0.1 * v, 'triangle'); break;
      case 'crush': this.play('clashH', t, v, r * 0.7); T(0, 70, 25, 0.6, 0.7 * v); H(0, 0.5, 0.3 * v, 'lowpass', 3000, 150); break;
      case 'shield': T(0, 900 * r, 300, 0.25, 0.1 * v, 'sine', { wet: 0.4 }); T(0, 1350 * r, 500, 0.2, 0.06 * v, 'triangle'); H(0, 0.2, 0.12 * v, 'bandpass', 4000, 1200, { q: 4 }); break;
      case 'shatter': this.play('shield', t, v * 1.3, 0.7); H(0, 0.6, 0.25 * v, 'highpass', 3000, 6000); [2400, 3100, 3900].forEach((f, i) => T(i * 0.04, f, f * 0.7, 0.3, 0.05 * v)); break;
      case 'ready': [72, 79, 84].forEach((m, i) => this.bell(t + i * 0.06, m, 0.07 * v, 1)); break;
      case 'stillness': [60, 64, 67, 72, 76].forEach((m, i) => { this.bell(t + i * 0.05, m + 12, 0.06 * v, 1.8); T(0, hz(m), hz(m), 1.6, 0.05 * v, 'sine', { a: 0.2, wet: 0.7 }); }); H(0, 1, 0.15 * v, 'bandpass', 600, 3000, { a: 0.2 }); break;
      case 'quiet': T(0, 1200, 60, 1.2, 0.15 * v, 'sine', { wet: 0.8 }); H(0, 1.2, 0.2 * v, 'bandpass', 5000, 200, { q: 2, wet: 0.8 }); T(0.1, 55, 50, 2, 0.3 * v, 'sine', { a: 0.2 }); this.bell(t, 96, 0.06 * v, 2); break;
      case 'tempest': for (let i = 0; i < 3; i++) H(i * 0.07, 0.35, 0.25 * v, 'bandpass', 300, 2600, { a: 0.05, q: 1.2 }); this.play('crush', t + 0.1, v, 1); break;
      case 'heave': T(0, 90 * r, 60, 0.12, 0.3 * v); H(0, 0.1, 0.15 * v, 'bandpass', 700 * r, 400); break;
      case 'tick': T(0, 500 * r, 380 * r, 0.05, 0.1 * v, 'triangle'); H(0, 0.03, 0.1 * v, 'highpass', 3000); break;
      case 'notch': this.bell(t, 76 + Math.round(r), 0.07 * v, 0.8); break;
      case 'glyph': this.bell(t, 67 + Math.round(r), 0.12 * v, 1); break;
      case 'shift': H(0, 0.4, 0.25 * v, 'lowpass', 500, 150, { a: 0.05 }); T(0.25, 110, 60, 0.2, 0.3 * v); break;
      case 'alarm': for (let i = 0; i < 3; i++) { T(i * 0.6, 520, 780, 0.45, 0.07 * v, 'sawtooth', { lp: 1800, a: 0.05, wet: 0.5 }); } break;
      case 'rumble': H(0, 2.2, 0.6 * v, 'lowpass', 220, 60, { a: 0.4, wet: 0.4 }); T(0, 45, 32, 2, 0.4 * v, 'sine', { a: 0.4 }); break;
      case 'thunder': H(0, 0.3, 0.4 * v, 'highpass', 1200); H(0.05, 2.5, 0.7 * v, 'lowpass', 1500, 60, { wet: 0.6 }); break;
      case 'dark': T(0, 200, 30, 1.2, 0.3 * v, 'sine', { wet: 0.6 }); H(0, 1, 0.15 * v, 'lowpass', 1500, 80); break;
      case 'light': [72, 79, 84, 88].forEach((m, i) => T(i * 0.1, hz(m), hz(m), 2.2, 0.05 * v, 'sine', { a: 0.6, wet: 0.8 })); break;
      case 'chime': this.bell(t, 79, 0.1 * v, 2); this.bell(t + 0.25, 84, 0.08 * v, 2); break;
      case 'rally': [67, 74, 79].forEach((m, i) => this.bell(t + i * 0.1, m, 0.08 * v, 1.4)); break;
    }
  }
}

const STAGE = { flash: ['zapbig', 0.5, 1], red: ['dread', 0.6, 1], shake: ['thud', 0.8, 0.8], boom: ['boom', 0.8, 0.9], thunder: ['thunder', 0.8, 1], dread: ['dread', 0.7, 1], dark: ['dark', 0.9, 1],
  light: ['light', 1, 1], chime: ['chime', 1, 1], alarm: ['alarm', 0.8, 1], clash: ['clashH', 0.7, 1], shot: ['shot', 1, 0.8], rumble: ['rumble', 0.9, 1], fade: ['dark', 0.4, 1] };
const CUE = { draw: ['draw', 0.8, 1], sheathe: ['guard', 0.8, 1], fall: ['thud', 0.5, 1.2], aim: ['guard', 0.8, 1], stagger: ['hurt', 0.4, 1] };

// Which effects a simulation event makes: [name, volume, pitch].
export function cuesFor(g, e) {
  const r = 0.92 + Math.random() * 0.16, near = e.x === undefined ? 1 : Math.max(0.2, 1 - Math.hypot(e.x - g.p.x, e.z - g.p.z) / 30);
  switch (e.type) {
    case 'swing': return [[e.heavy ? 'swingH' : 'swing', e.charged ? 1.3 : 1, e.charged ? r * 0.8 : r]];
    case 'gather': return [['gather', 1, 1]];
    case 'charged': return [['charged', 1, 1]];
    case 'shield': return [[e.broke ? 'shatter' : 'shield', 1, r]];
    case 'ready': return [['ready', 1, 1]];
    case 'art': return [[e.id, 1, 1]];
    case 'undying': return [['stillness', 1, 1], ['boom', 0.5, 1]];
    case 'execute': return [['parry', 0.6, 1]];
    case 'sweep': return [['swingH', 1.2, 0.7]];
    case 'insight': return [['notch', 1, 3]];
    case 'heave': return [['heave', 0.8, 0.8 + e.v * 0.8]];
    case 'tick': return [['tick', 1, r]];
    case 'notch': return [['notch', 1, (e.i || 0) * 3]];
    case 'glyph': return [['glyph', 1, [0, 3, 7, 10][e.i] || 0]];
    case 'shift': return [['shift', 1, 1]];
    case 'pit': return [['wave', 0.9, 1]];
    case 'fx': return STAGE[e.fx] ? [STAGE[e.fx]] : [];
    case 'cue': return CUE[e.cue] ? [CUE[e.cue]] : [];
    case 'guard': return [['guard', 1, r]];
    case 'foeSwing': return [['swing', 0.6, r * 0.8]];
    case 'hit': return e.how === 'shot' || e.how === 'stun' ? [['zap', e.ally ? 0.3 : 0.9, r]] : [[e.how === 'crush' ? 'crush' : e.how === 'heavy' ? 'clashH' : 'clash', e.ally ? 0.35 : 0.9, g.spar ? r * 0.5 : r]];
    case 'block': return [e.broke ? ['shatter', 0.8, 1] : ['clash', 0.8, r * 1.3]];
    case 'parry': return [['parry', 1, 1]];
    case 'kill': return [[e.f.D.fly ? 'zapbig' : 'kill', e.f.D.fly ? 0.5 : 1, r]];
    case 'shot': return [['shot', e.ally ? 0.3 : 0.9, r]];
    case 'foeShot': return [['foeshot', 0.8, r]];
    case 'slam': return [['thud', 1, r]];
    case 'hurt': return [['hurt', 1, r]];
    case 'wardHit': return [['hurt', 0.4, 1.3]];
    case 'roll': return [['roll', 1, r]];
    case 'wind': { const soft = e.kind === 'cut' || e.kind === 'flurry'; return [[e.kind === 'shoot' || e.kind === 'barrage' ? 'charge' : 'warn', soft ? 0.5 : 1, soft ? 1 : 0.7]]; }
    case 'warn': return [['warn', 0.7, 0.8]];
    case 'strikeAt': return [[e.kind === 'hands' ? 'thud' : 'boom', near * 0.8, r]];
    case 'pickup': return [e.kind === 'heal' ? ['heal', 1, 1] : ['pick', 1, [0, 3, 5, 7, 10, 12][Math.min(5, e.chain)]]];
    case 'perfect': return [['perfect', 1, 1]];
    case 'wave': case 'phase': case 'charge': return [['wave', e.type === 'charge' ? 0.5 : 0.8, 1]];
    case 'go': return ['fight', 'duel', 'boss', 'doom', 'survive', 'defend'].includes(e.k) ? [['draw', 1, 1]] : [];
    case 'held': return [['boom', 0.6, 0.8], ['right', 1, 1]];
    case 'doom': return [['dread', 1, 1], ['boom', 0.8, 0.6]];
    case 'visit': return [['visit', 0.7, 1]];
    case 'virtue': return [['virtue', 1, { mercy: 0, guile: 3, valor: 7 }[e.g]]];
    case 'focus': return [e.ok ? ['pick', 1, [0, 3, 7, 12][Math.min(3, (e.n || 1) - 1)]] : [g.trial ? 'wrong' : 'miss', 1, 1]];
    case 'right': return [['right', 0.8, 1]];
    case 'wrong': return [['wrong', 1, 1]];
    case 'deny': return [['deny', 1, 1]];
    case 'rallied': return [['rally', 1, 1]];
    case 'done': return [['done', 1, 1]];
    case 'fail': return [['fail', 1, 1]];
  }
  return [];
}

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.bufs = {}; this.want = null; this.cur = null; this.stepT = 0; this.last = {}; this.packs = new Map(); this.vgen = 0; this.level = -1;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (c, o) => this.connect(c, o) });
  }
  connect(c, out) {
    this.c = c;
    const comp = c.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.connect(out);
    this.music = c.createGain(); this.sfx = c.createGain(); this.amb = c.createGain(); this.vox = c.createGain();
    this.music.connect(comp); this.sfx.connect(comp); this.amb.connect(this.sfx);
    this.an = c.createAnalyser(); this.an.fftSize = 512; this.wave = new Float32Array(512);
    this.vox.connect(this.an); this.vox.connect(out);
    this.syn = new Synth(c, this.sfx);
    const bed = (type, f) => { const s = c.createBufferSource(); s.buffer = this.syn.noise; s.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = c.createGain(); g.gain.value = 0; s.connect(fl).connect(g).connect(this.amb); s.start(0, Math.random()); return { fl, g }; };
    this.wind = bed('lowpass', 400); this.rain = bed('highpass', 2500);
    this.hum = c.createOscillator(); this.hum.type = 'sawtooth'; this.hum.frequency.value = 48; const ef = c.createBiquadFilter(); ef.type = 'lowpass'; ef.frequency.value = 140; this.humG = c.createGain(); this.humG.gain.value = 0; this.hum.connect(ef).connect(this.humG).connect(this.amb); this.hum.start();
    this.apply(); if (this.want) this.score(this.want);
  }
  get voiced() { return !!this.c && !this.prefs.muted && this.prefs.voice > 0; }
  apply() {
    this.session.mute(this.prefs.muted);
    if (!this.c) return;
    const t = this.c.currentTime;
    this.music.gain.setTargetAtTime(this.prefs.music * 0.7 * (this.duck ? 0.45 : 1), t, this.duck ? 0.15 : 0.6);
    this.sfx.gain.setTargetAtTime(this.prefs.sfx * (this.duck ? 0.7 : 1), t, 0.1);
    this.vox.gain.setTargetAtTime(this.prefs.voice * 1.1, t, 0.05);
  }
  setDuck(d) { if (d !== this.duck) { this.duck = d; this.apply(); } }

  // Voices load one chapter at a time; the next is fetched ahead.
  pack(ch) {
    if (!this.packs.has(ch.n)) { this.packs.set(ch.n, new Voices(ch)); for (const k of this.packs.keys()) if (this.packs.size > 2 && k !== ch.n) this.packs.delete(k); }
    const v = this.packs.get(ch.n); v.load(); return v;
  }
  async speak(ch, l) {
    this.hush();
    if (!l?.v || !this.voiced || !ch.vo?.[l.v]) return false;
    const gen = this.vgen; this.pending = true;
    const b = await this.pack(ch).clip(this.c, l.v);
    if (gen !== this.vgen) return false;
    this.pending = false;
    if (!b) return false;
    const s = this.c.createBufferSource(); s.buffer = b;
    if (l.as === 'off') { // heard over a comm
      const f = this.c.createBiquadFilter(), k = this.c.createGain(); f.type = 'bandpass'; f.frequency.value = 1500; f.Q.value = 0.7; k.gain.value = 1.8; s.connect(f).connect(k).connect(this.vox);
    } else s.connect(this.vox);
    if (l.as === 'ghost' || l.as === 'holo') { const w = this.c.createGain(); w.gain.value = 0.5; s.connect(w).connect(this.syn.verb); }
    s.start();
    this.src = s; this.spoken = (this.spoken || 0) + 1; this.setDuck(true);
    s.onended = () => { if (this.src === s) { this.src = null; this.level = -1; clearTimeout(this.unduck); this.unduck = setTimeout(() => { if (!this.src) this.setDuck(false); }, 500); } };
    return true;
  }
  hush() {
    this.vgen++; this.pending = false; this.level = -1;
    if (this.src) { const s = this.src; this.src = null; s.onended = null; try { s.stop(); } catch { /* ended */ } }
    clearTimeout(this.unduck); this.unduck = setTimeout(() => { if (!this.src) this.setDuck(false); }, 500);
  }
  get speaking() { return !!this.src || !!this.pending; }
  meter() {
    if (!this.src) return (this.level = -1);
    this.an.getFloatTimeDomainData(this.wave); let e = 0; for (let i = 0; i < 512; i += 2) e += this.wave[i] * this.wave[i];
    return (this.level = Math.min(1, Math.sqrt(e / 256) * 6 / Math.max(0.2, this.prefs.voice)));
  }

  load(n) { return (this.bufs[n] ||= fetch(url(`audio/${n}.mp3`)).then(r => { if (!r.ok) throw new Error(n); return r.arrayBuffer(); }).then(b => this.c.decodeAudioData(b)).catch(() => { delete this.bufs[n]; return null; })); }
  async score(n) {
    n = TRACKS[n] ? n : n ? 'theme' : null;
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
  cue(c) { if (c === 'distant') this.play('boom', 0.2, 0.7); }
  update(g, evs, dt) {
    if (!this.c) return;
    const t = this.c.currentTime, set = (p, v) => p.setTargetAtTime(v, t, 0.3);
    if (!g) { set(this.wind.g.gain, 0); set(this.rain.g.gain, 0); set(this.humG.gain, 0); return; }
    for (const e of evs) for (const [n, v, r] of cuesFor(g, e)) this.play(n, v, r);
    const L = g.L, out = !L.ceil;
    set(this.rain.g.gain, L.env.weather === 'rain' ? 0.04 : 0);
    set(this.wind.g.gain, out && L.env.sky !== 'space' ? 0.05 + (L.water ? 0.04 : 0) : 0.015);
    set(this.humG.gain, out ? 0 : 0.05);
    if (g.p.speed > 1.5 && !g.talk) { this.stepT -= dt * g.p.speed; if (this.stepT <= 0) { this.stepT = 1.9; this.play('step', 1, 0.8 + Math.random() * 0.5); } }
  }
}
