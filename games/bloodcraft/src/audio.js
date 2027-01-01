// Synthesized score and sound effects. The same voices render live or into
// an OfflineAudioContext for capture.
import { audioSession } from '../../audio-session.js';
import { T } from './tuning.js';

const mtof = (m) => 440 * 2 ** ((m - 69) / 12);
// D minor / harmonic minor colour.
const SCALE = [0, 2, 3, 5, 7, 8, 10, 12, 14, 15, 17, 19];

export class Synth {
  constructor(ctx, out) {
    this.c = ctx; this.out = out; this.voices = 0; this.rand = Math.random;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
    comp.connect(out);
    this.sfx = ctx.createGain(); this.sfx.gain.value = 0.8; this.sfx.connect(comp);
    this.mus = ctx.createGain(); this.mus.gain.value = 0.5; this.duckG = ctx.createGain(); this.mus.connect(this.duckG).connect(comp);
    // cathedral reverb
    const len = Math.floor(ctx.sampleRate * 2.8), ir = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = ir.getChannelData(ch); let lp = 0; for (let i = 0; i < len; i++) { lp += ((Math.random() * 2 - 1) - lp) * 0.35; d[i] = lp * (1 - i / len) ** 3; } }
    this.verb = ctx.createConvolver(); this.verb.buffer = ir; const vg = ctx.createGain(); vg.gain.value = 0.55; this.verb.connect(vg).connect(comp);
    this.musSend = ctx.createGain(); this.musSend.gain.value = 0.7; this.duckG.connect(this.musSend).connect(this.verb);
    this.sfxSend = ctx.createGain(); this.sfxSend.gain.value = 0.22; this.sfx.connect(this.sfxSend).connect(this.verb);
    const nb = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = nb.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
    this.noise = nb;
    this.layers = {};
    for (const n of ['pad', 'mel', 'perc', 'choir', 'drive']) { const g = ctx.createGain(); g.gain.value = 0; g.connect(this.mus); this.layers[n] = g; }
  }
  env(g, t, a, peak, dur, hold = 0) { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); if (hold) g.gain.setValueAtTime(peak, t + a + hold); g.gain.exponentialRampToValueAtTime(0.0001, t + a + hold + dur); return t + a + hold + dur; }
  dest(bus, pan) { if (!pan || !this.c.createStereoPanner) return bus; const p = this.c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); p.connect(bus); return p; }
  tone(t, f, dur, o = {}) {
    const c = this.c, osc = c.createOscillator(), g = c.createGain();
    osc.type = o.type || 'sine'; osc.frequency.setValueAtTime(f, t);
    if (o.to) osc.frequency.exponentialRampToValueAtTime(Math.max(10, o.to), t + (o.glide || dur));
    if (o.detune) osc.detune.value = o.detune;
    const end = this.env(g, t, o.a || 0.005, o.v || 0.2, dur, o.hold || 0);
    let n = osc;
    if (o.lp) { const fl = c.createBiquadFilter(); fl.type = o.ft || 'lowpass'; fl.frequency.setValueAtTime(o.lp, t); if (o.lpTo) fl.frequency.exponentialRampToValueAtTime(o.lpTo, t + dur); fl.Q.value = o.q || 0.8; n.connect(fl); n = fl; }
    if (o.vib) { const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = o.vibF || 5.5; lg.gain.value = f * o.vib; l.connect(lg).connect(osc.frequency); l.start(t); l.stop(end + 0.05); }
    n.connect(g).connect(this.dest(o.bus || this.sfx, o.pan));
    osc.start(t); osc.stop(end + 0.05);
    this.voices++; osc.onended = () => this.voices--;
  }
  hiss(t, dur, o = {}) {
    const c = this.c, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = this.noise; s.loop = true; f.type = o.ft || 'bandpass'; f.frequency.setValueAtTime(o.f || 1000, t); f.Q.value = o.q || 1;
    if (o.to) f.frequency.exponentialRampToValueAtTime(o.to, t + (o.a || 0.005) + dur);
    // narrow filters eat most of the noise energy
    const makeup = f.type === 'bandpass' ? 2.2 + (o.q || 1) * 1.3 : f.type === 'highpass' ? 1.5 : (o.f || 1000) < 800 ? 2.5 : 1.3;
    const end = this.env(g, t, o.a || 0.005, (o.v || 0.2) * makeup, dur, o.hold || 0);
    s.connect(f).connect(g).connect(this.dest(o.bus || this.sfx, o.pan));
    s.start(t, this.rand() * 1.5); s.stop(end + 0.05);
  }
  bell(t, m, v = 0.12, dur = 1.6, bus, pan) { const f = mtof(m); this.tone(t, f, dur, { v, bus, pan }); this.tone(t, f * 2.76, dur * 0.5, { v: v * 0.35, bus, pan }); this.tone(t, f * 5.4, dur * 0.2, { v: v * 0.15, bus, pan }); }
  pluck(t, m, v, bus, pan) { const f = mtof(m); this.tone(t, f, 0.9, { type: 'triangle', v, bus, pan, lp: 3000, lpTo: 400 }); this.tone(t, f * 2, 0.3, { v: v * 0.3, bus, pan }); }
  strings(t, m, dur, v, bus, o = {}) { for (const d of [-9, 8]) this.tone(t, mtof(m), o.rel || 0.8, { type: 'sawtooth', detune: d, a: o.a || 0.5, hold: dur, v: v * 0.5, lp: o.lp || 900, bus, pan: d / 14, vib: 0.003 }); }
  choir(t, m, dur, v, bus) {
    for (const [ff, q, k, d] of [[700, 4, 1.3, -7], [1150, 5, 1, 7], [2600, 6, 0.4, 0]]) this.tone(t, mtof(m), 0.9, { type: 'sawtooth', detune: d, a: 0.45, hold: dur, v: v * k, lp: ff, ft: 'bandpass', q, bus, pan: d / 12, vib: 0.006 });
  }
  brass(t, m, dur, v, bus) { for (const d of [-6, 6]) this.tone(t, mtof(m), 0.25, { type: 'sawtooth', detune: d, a: 0.05, hold: dur, v: v * 0.5, lp: 500, lpTo: 2200, bus }); }
  drum(t, v = 0.5, f = 110, bus, pan) { this.tone(t, f, 0.45, { to: f * 0.4, glide: 0.25, v, bus, pan }); this.hiss(t, 0.12, { f: 500, ft: 'lowpass', v: v * 0.6, bus, pan }); }
  duck(t, k = T.duckRatio, d = T.duckSec) { const g = this.duckG.gain; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, 0.03); g.setTargetAtTime(1, t + d, 0.4); }

  play(name, t, o = {}) {
    if (this.voices > T.voiceCap * 3 && !o.force) return;
    const j = o.exact ? 1 : 1 + (this.rand() * 2 - 1) * T.pitchJitterRatio, v = o.v ?? 1, pan = o.pan || 0;
    const tn = (dt, f, d, p = {}) => this.tone(t + dt, f * j, d, { ...p, to: p.to && p.to * j, v: (p.v || 0.2) * v, pan });
    const ns = (dt, d, p = {}) => this.hiss(t + dt, d, { ...p, f: (p.f || 1000) * j, v: (p.v || 0.2) * v, pan });
    const arp = (notes, gap, vol = 0.1, dur = 1.2) => notes.forEach((n, i) => this.bell(t + i * gap, n, vol * v, dur));
    switch (name) {
      case 'swing': ns(0, 0.16, { f: 600, to: 2600, q: 1.5, v: 0.22, a: 0.03 }); break;
      case 'stab': ns(0, 0.09, { f: 2500, to: 6000, q: 2, v: 0.16 }); ns(0.07, 0.08, { f: 3000, to: 6500, q: 2, v: 0.12 }); break;
      case 'hit': tn(0, 150, 0.14, { to: 50, v: 0.4 }); ns(0, 0.09, { f: 1400, v: 0.3, q: 0.8 }); ns(0.01, 0.12, { f: 500, to: 200, v: 0.25, q: 3 }); break;
      case 'heavy': tn(0, 120, 0.35, { to: 32, v: 0.6 }); ns(0, 0.25, { f: 900, to: 150, v: 0.4, ft: 'lowpass' }); ns(0, 0.06, { f: 3500, v: 0.2 }); tn(0, 320, 0.2, { type: 'square', to: 180, v: 0.05, lp: 1500 }); break;
      case 'crit': tn(0, 1320, 0.25, { type: 'triangle', v: 0.08 }); tn(0, 1980, 0.18, { v: 0.05 }); break;
      case 'zap': tn(0, 500, 0.18, { to: 120, v: 0.22, type: 'triangle' }); ns(0, 0.18, { f: 1800, to: 400, v: 0.2 }); break;
      case 'charge': ns(0, 0.15, { f: 300, to: 1800, a: (o.d || 0.8) * 0.8, v: 0.03, q: 4 }); tn(0, 110, 0.2, { to: 220, glide: o.d || 0.8, a: (o.d || 0.8) * 0.8, v: 0.08, type: 'sawtooth', lp: 600 }); break;
      case 'bolt': tn(0, 700, 0.25, { to: 140, type: 'sawtooth', v: 0.12, lp: 2400, lpTo: 300 }); ns(0, 0.25, { f: 3000, to: 500, v: 0.2 }); tn(0, 180, 0.2, { to: 60, v: 0.3 }); break;
      case 'holy': tn(0, 880, 0.4, { v: 0.1 }); tn(0, 1318, 0.35, { v: 0.07 }); tn(0, 440, 0.3, { to: 660, type: 'triangle', v: 0.12 }); ns(0, 0.3, { f: 5000, v: 0.06, ft: 'highpass' }); break;
      case 'burst': tn(0, 90, 0.5, { to: 30, v: 0.6 }); ns(0, 0.4, { f: 1200, to: 100, v: 0.45, ft: 'lowpass' }); for (let i = 0; i < 4; i++) tn(0.03 + i * 0.04, 300 + i * 90, 0.08, { to: 900, v: 0.08 }); break;
      case 'drain': tn(0, 200, 0.5, { to: 600, type: 'sawtooth', v: 0.08, lp: 900, vib: 0.05, vibF: 18 }); ns(0, 0.5, { f: 400, to: 2000, q: 5, v: 0.2, a: 0.1 }); break;
      case 'heal': [74, 78, 81, 86].forEach((n, i) => this.tone(t + i * 0.05, mtof(n), 0.7, { v: 0.06 * v, a: 0.03, pan })); ns(0, 0.6, { f: 6000, v: 0.04, a: 0.15 }); break;
      case 'ward': tn(0, 220, 0.6, { v: 0.18, type: 'triangle' }); tn(0, 331, 0.5, { v: 0.1 }); this.bell(t, 62, 0.1 * v, 0.8); ns(0, 0.2, { f: 2500, v: 0.1 }); break;
      case 'spin': for (let i = 0; i < 3; i++) ns(i * 0.09, 0.16, { f: 500, to: 3000, q: 1.5, v: 0.25, a: 0.04 }); tn(0, 100, 0.3, { to: 50, v: 0.3 }); break;
      case 'rain': ns(0, 0.9, { f: 2500, to: 300, v: 0.3, a: 0.05 }); tn(0, 80, 0.7, { to: 30, v: 0.5 }); for (let i = 0; i < 6; i++) tn(i * 0.06, 200 + this.rand() * 300, 0.1, { to: 80, v: 0.12 }); break;
      case 'roar': tn(0, 110, 0.7, { to: 70, type: 'sawtooth', v: 0.18, lp: 900, lpTo: 200, a: 0.05 }); tn(0, 165, 0.6, { to: 98, type: 'sawtooth', v: 0.1, lp: 700 }); ns(0, 0.6, { f: 700, to: 200, v: 0.25, a: 0.05 }); break;
      case 'blink': tn(0, 1200, 0.2, { to: 200, v: 0.12 }); ns(0, 0.25, { f: 4000, to: 300, v: 0.2 }); tn(0.05, 200, 0.2, { to: 900, v: 0.08 }); break;
      case 'rush': ns(0, 0.35, { f: 300, to: 1500, v: 0.3, a: 0.1 }); break;
      case 'price': tn(0, 70, 0.12, { to: 45, v: 0.4 }); tn(0.16, 65, 0.14, { to: 40, v: 0.3 }); break;
      case 'kill': tn(0, 130, 0.4, { to: 30, v: 0.55 }); ns(0, 0.35, { f: 1600, to: 120, v: 0.35, ft: 'lowpass' }); ns(0.05, 0.2, { f: 600, to: 1800, q: 6, v: 0.15 }); break;
      case 'hurt': tn(0, 110, 0.18, { to: 55, v: 0.4, type: 'triangle' }); ns(0, 0.12, { f: 700, v: 0.3 }); break;
      case 'dodge': ns(0, 0.22, { f: 400, to: 1800, v: 0.2, a: 0.05, q: 1.2 }); break;
      case 'jump': ns(0, 0.12, { f: 500, to: 900, v: 0.07 }); break;
      case 'step': ns(0, 0.05, { f: o.wet ? 1500 : 300 + this.rand() * 200, v: o.wet ? 0.06 : 0.07, q: o.wet ? 0.7 : 1.5, ft: o.wet ? 'bandpass' : 'lowpass' }); break;
      case 'land': tn(0, 90, 0.12, { to: 45, v: 0.2 }); ns(0, 0.1, { f: 400, ft: 'lowpass', v: 0.15 }); break;
      case 'refuse': tn(0, 180, 0.09, { type: 'square', v: 0.09, lp: 900 }); tn(0.07, 140, 0.1, { type: 'square', v: 0.09, lp: 900 }); break;
      case 'ui': tn(0, 660, 0.06, { type: 'triangle', v: 0.08 }); ns(0, 0.03, { f: 3000, v: 0.05 }); break;
      case 'open': ns(0, 0.18, { f: 1200, to: 3000, v: 0.08, a: 0.04 }); tn(0, 294, 0.2, { type: 'triangle', v: 0.07 }); break;
      case 'target': tn(0, 990, 0.05, { v: 0.05, type: 'triangle' }); break;
      case 'coin': { const n = 74 + SCALE[Math.min(SCALE.length - 1, o.n || 0)]; this.bell(t, n, 0.07 * v, 0.5); tn(0, 300, 0.1, { to: 700, v: 0.08 }); break; }
      case 'loot': { const r = o.r || 0; arp([62, 69, 74, 77, 81, 86].slice(0, 2 + r + (r > 2 ? 1 : 0)), 0.07, 0.08, 0.8 + r * 0.4); if (r >= 3) { this.duck(t); [50, 57, 62].forEach((n) => this.choir(t, n + 12, 0.6, 0.12, this.sfx)); } break; }
      case 'quest': this.bell(t, 62, 0.12, 1.5); this.bell(t + 0.12, 69, 0.12, 1.8); break;
      case 'tick': this.bell(t, 81, 0.06, 0.5); break;
      case 'questDone': this.duck(t); [62, 66, 69, 74].forEach((n, i) => { this.brass(t + i * 0.1, n, i === 3 ? 0.6 : 0.1, 0.09, this.sfx); this.bell(t + i * 0.1, n + 12, 0.06, 1.4); }); this.drum(t + 0.3, 0.35, 90); break;
      case 'level': this.duck(t, 0.3, 1.8); [50, 57, 62, 66, 69].forEach((n) => { this.brass(t + 0.05, n, 1.1, 0.07, this.sfx); this.choir(t, n + 12, 1.2, 0.1, this.sfx); }); arp([74, 78, 81, 86, 90], 0.08, 0.08, 2); this.drum(t, 0.6, 80); ns(0, 1.5, { f: 3000, to: 9000, v: 0.06, a: 0.3 }); break;
      case 'pact': this.duck(t, 0.4, 1); [38, 50, 57, 62, 65].forEach((n) => this.choir(t, n + 12, 0.9, 0.13, this.sfx)); this.drum(t, 0.7, 70); this.drum(t + 0.25, 0.5, 70); ns(0, 1, { f: 200, to: 3000, v: 0.15, a: 0.2 }); break;
      case 'warn': tn(0, 196, 0.5, { type: 'sawtooth', v: 0.07, lp: 800, a: 0.08, to: 185 }); tn(0, 208, 0.5, { type: 'sawtooth', v: 0.07, lp: 800, a: 0.08 }); break;
      case 'warnKick': [0, 0.14, 0.28].forEach((d) => tn(d, 1175, 0.12, { type: 'square', v: 0.05, lp: 3000 })); break;
      case 'soak': arp([69, 76, 81], 0.12, 0.1, 1.2); break;
      case 'boom': tn(0, 80, 0.8, { to: 25, v: 0.7 }); ns(0, 0.8, { f: 1500, to: 80, v: 0.5, ft: 'lowpass' }); break;
      case 'kick': tn(0, 1800, 0.3, { to: 300, type: 'square', v: 0.06, lp: 4000 }); ns(0, 0.2, { f: 5000, v: 0.2, ft: 'highpass' }); this.bell(t, 88, 0.08, 0.6); break;
      case 'growl': tn(0, 85, 0.4, { to: 60, type: 'sawtooth', v: 0.12, lp: 400, vib: 0.15, vibF: 28, a: 0.05 }); break;
      case 'bossRoar': this.duck(t, 0.2, 1.5); for (const f of [55, 58, 82.5]) tn(0, f * 1.5, 1.8, { to: f, glide: 1.2, type: 'sawtooth', v: 0.16, lp: 1200, lpTo: 150, a: 0.15, vib: 0.04, vibF: 11 }); ns(0, 1.8, { f: 900, to: 100, v: 0.4, a: 0.15 }); this.drum(t, 0.8, 60); break;
      case 'die': this.duck(t, 0.2, 2); [57, 53, 50, 45].forEach((n, i) => this.bell(t + i * 0.3, n, 0.12, 2)); tn(0, 110, 1.5, { to: 40, v: 0.3, type: 'triangle' }); break;
      case 'gather': for (let i = 0; i < 3; i++) ns(i * 0.25, 0.1, { f: 1500 + i * 300, v: 0.1 }); break;
      case 'flask': for (let i = 0; i < 3; i++) tn(i * 0.09, 300 + i * 80, 0.08, { to: 600 + i * 100, v: 0.15 }); break;
      case 'infuse': this.bell(t, 50, 0.2, 2); tn(0, 1250, 0.5, { type: 'square', v: 0.04, lp: 3000 }); ns(0, 0.8, { f: 300, to: 4000, v: 0.15, a: 0.3 }); arp([62, 65, 69, 74], 0.09, 0.07); break;
      case 'equip': ns(0, 0.08, { f: 2500, v: 0.15 }); tn(0, 420, 0.15, { type: 'triangle', v: 0.1 }); tn(0.06, 630, 0.2, { type: 'triangle', v: 0.08 }); break;
      case 'travel': ns(0, 1, { f: 200, to: 4000, v: 0.2, a: 0.3 }); arp([62, 69, 74, 81], 0.1, 0.07); break;
      case 'discover': arp([57, 64, 69], 0.18, 0.07, 2.2); break;
      case 'victory': this.duck(t, 0.2, 4); [[50, 57, 62, 66], [46, 53, 58, 62], [48, 55, 60, 64], [50, 57, 62, 66, 69]].forEach((ch, i) => { ch.forEach((n) => { this.brass(t + i * 0.45, n, i === 3 ? 2.2 : 0.35, 0.06, this.sfx); this.choir(t + i * 0.45, n + 12, i === 3 ? 2.2 : 0.3, 0.07, this.sfx); }); this.drum(t + i * 0.45, 0.6, 80); }); break;
    }
  }
}

// ------------------------------------------------------------ score
// Eight-bar progressions; layers fade with danger.
const SONGS = {
  town: { bpm: 76, root: 50, prog: [[0, 3, 7], [-4, 0, 3], [-2, 2, 5], [-5, -1, 2], [0, 3, 7], [3, 7, 10], [-4, 0, 3], [-5, -1, 2]], mel: [12, -1, 10, 7, -1, 8, 7, -1, 5, -1, 7, 10, -1, -1, -1, -1, 14, -1, 12, 10, -1, 7, -1, -1, 8, 7, 5, -1, 7, -1, -1, -1], lead: 'pluck' },
  wood: { bpm: 84, root: 45, prog: [[0, 3, 7], [1, 5, 8], [0, 3, 7], [-2, 2, 5], [0, 3, 7], [-4, 0, 3], [1, 5, 8], [-5, -1, 2]], mel: [7, -1, 8, 7, -1, 3, -1, -1, 12, -1, 10, 8, 7, -1, -1, -1, 3, 5, 7, -1, 8, -1, 7, 5, -1, 3, 1, -1, 0, -1, -1, -1], lead: 'flute' },
  fen: { bpm: 66, root: 52, prog: [[0, 3, 7], [-2, 2, 5], [-4, 0, 3], [-5, -2, 2], [0, 3, 10], [5, 8, 12], [-4, 0, 3], [-5, -1, 2]], mel: [12, -1, -1, 10, -1, -1, 7, -1, -1, -1, 6, -1, 7, -1, -1, -1, 15, -1, -1, 14, -1, 10, -1, -1, 8, -1, -1, 7, -1, -1, -1, -1], lead: 'bell' },
  reach: { bpm: 88, root: 48, prog: [[0, 3, 7], [-4, 0, 3], [3, 7, 10], [-2, 2, 5], [0, 3, 7], [5, 8, 12], [-4, 0, 3], [-5, -1, 2]], mel: [0, 7, -1, 12, -1, 10, 7, -1, 8, -1, 7, -1, 3, -1, -1, -1, 5, 7, 8, -1, 12, -1, 10, -1, 7, -1, -1, -1, -1, -1, -1, -1], lead: 'brass' },
  boss: { bpm: 132, root: 50, prog: [[0, 3, 7], [0, 3, 7], [-4, 0, 3], [-2, 2, 5], [0, 3, 7], [1, 5, 8], [-4, 0, 3], [-5, -1, 2]], mel: [12, -1, 12, 13, 12, -1, 7, -1, 8, -1, -1, 7, 8, -1, 12, -1, 15, -1, 14, 12, -1, 13, -1, 12, 10, -1, 8, -1, 7, -1, -1, -1], lead: 'brass' },
};
SONGS.hollow = SONGS.fen; SONGS.sanctum = { ...SONGS.boss, bpm: 70 };

export class Score {
  constructor(syn) { this.s = syn; this.song = 'town'; this.want = 'town'; this.step = 0; this.next = 0; this.mode = 0; this.level = -1; }
  // mode 0 calm, 1 combat, 2 boss
  set(area, mode, t) {
    this.want = mode === 2 ? 'boss' : SONGS[area] ? area : this.want;
    if (mode === this.level) return;
    this.level = mode; this.mode = mode;
    const L = this.s.layers, mixv = [[0.8, 0.8, 0, 0.25, 0], [0.7, 0.35, 0.9, 0.3, 0.7], [0.8, 0.9, 1, 0.9, 1]][mode];
    ['pad', 'mel', 'perc', 'choir', 'drive'].forEach((n, i) => L[n].gain.setTargetAtTime(mixv[i], t, T.musicFadeSec / 3));
    if (mode === 2 && this.song !== 'boss') { this.song = 'boss'; this.step = 0; this.next = t + 0.6; }
  }
  advance(until, now = until - 0.35) {
    if (this.next < now - 0.5) this.next = now;
    while (this.next < until) { this.tick(this.next); this.next += 60 / SONGS[this.song].bpm / 2; }
  }
  tick(t) {
    if (this.step % 8 === 0 && this.want !== this.song) { this.song = this.want; this.step = 0; }
    const S = SONGS[this.song], s = this.s, L = s.layers, e = 60 / S.bpm / 2;
    const bar = (this.step >> 3) % 8, i = this.step % 8, ch = S.prog[bar], R = S.root, phrase = (this.step >> 6) % 2;
    if (i === 0) {
      s.strings(t, R + ch[0] - 12, e * 7, 0.10, L.pad, { lp: 500 });
      for (const n of ch) s.strings(t, R + n, e * 7, 0.045, L.pad, { lp: 1100, a: 0.7 });
      if (this.mode > 0 || bar % 2 === 0) for (const n of ch.slice(0, 3)) s.choir(t, R + n + 12, e * 6, 0.05, L.choir);
    }
    // accompaniment
    if (this.song !== 'boss') { const pat = [0, 2, 1, 2, 0, 2, 1, 2]; if (this.song === 'fen' || this.song === 'hollow' ? i % 3 === 0 : i % 2 === 0 || this.song === 'town') s.pluck(t, R + 12 + ch[pat[i]] + (i === 4 ? 12 : 0), 0.05, L.pad, (i % 3 - 1) * 0.4); }
    const mi = ((bar % 4) * 8 + i), n = S.mel[mi];
    if (n !== -1 && (phrase === 1 || this.mode === 2 || bar >= 4)) {
      let len = 1; while (len < 6 && S.mel[(mi + len) % 32] === -1) len++;
      const m = R + 12 + n - (S.lead === 'brass' ? 12 : 0);
      if (S.lead === 'pluck') { s.pluck(t, m + 12, 0.09, L.mel, 0.2); s.tone(t, mtof(m), e * len, { v: 0.05, a: 0.08, hold: e * len * 0.5, bus: L.mel, vib: 0.005 }); }
      else if (S.lead === 'flute') s.tone(t, mtof(m + 12), 0.3, { v: 0.07, a: 0.07, hold: e * len * 0.7, bus: L.mel, vib: 0.007, type: 'triangle', lp: 2000 });
      else if (S.lead === 'bell') s.bell(t, m + 12, 0.06, 2.5, L.mel, 0.3);
      else s.brass(t, m + (this.song === 'boss' ? 0 : 12), e * len * 0.8, this.song === 'boss' ? 0.09 : 0.05, L.mel);
    }
    if (this.mode > 0) {
      const drive = [0, 0, 12, 0, 0, 12, 0, 7][i];
      s.tone(t, mtof(R - 12 + ch[0] + drive + 12), e * 0.8, { type: 'sawtooth', v: 0.09, lp: 1400, lpTo: 300, bus: L.drive, pan: -0.2 });
      if (this.mode === 2) s.tone(t + e / 2, mtof(R + ch[i % 3] + 12), e * 0.4, { type: 'sawtooth', v: 0.035, lp: 2500, bus: L.drive, pan: 0.3 });
      const pat = this.mode === 2 ? [1, 0, 0.5, 0.7, 1, 0.4, 0.6, 0.8] : [1, 0, 0, 0.6, 0.8, 0, 0.5, 0];
      if (pat[i]) s.drum(t, 0.4 * pat[i], i % 4 === 0 ? 95 : 140, L.perc);
      if (i === 4 || (this.mode === 2 && i === 6)) s.hiss(t, 0.18, { f: 1800, v: 0.16, bus: L.perc });
      s.hiss(t, 0.04, { f: 7000, ft: 'highpass', v: 0.04, bus: L.perc });
      if (bar === 7 && i >= 4) s.drum(t + e / 2, 0.25, 160 - i * 10, L.perc);
    }
    this.step++;
  }
}

// Map simulation events to sounds. Shared by live play and capture.
export function soundFor(type, d, g, play) {
  const p = g.p, near = (o) => { if (!o) return { v: 1 }; const dist = Math.hypot(o.x - p.x, o.z - p.z); const a = Math.atan2(o.x - p.x, o.z - p.z) - g.input.camYaw; return { v: Math.max(0, 1 - dist / 45), pan: -Math.sin(a) * 0.6 }; };
  switch (type) {
    case 'ability': {
      const a = d.a, map = { swing: 'swing', cross: 'heavy', stab: 'stab', spin: 'spin', guard: 'ward', roar: 'roar', charge: 'rush' };
      if (a.blink) play('blink');
      if (a.heal || a.groupHeal) play('heal');
      if (a.bolt === 'drain') play('drain'); else if (a.bolt === 'sun') play('holy'); else if (a.burst) play('burst'); else if (a.bolt) play('bolt');
      else if (a.atTarget) play('rain'); else if (map[a.anim]) play(map[a.anim]);
      if (a.anim === 'cross') play('swing');
      break;
    }
    case 'castStart': play('charge', { d: p.cast?.dur || 0.8 }); break;
    case 'hit': if (d.a.dotTick) break; if (d.a.id === 'auto') play('hit', { v: 0.45 }); else play(g.cls.melee ? (d.heavy ? 'heavy' : 'hit') : 'zap', { v: g.cls.melee ? 0.9 : 0.6 }); if (d.crit) play('crit'); break;
    case 'kill': play('kill', { v: d.k.elite ? 1.3 : 1 }); break;
    case 'price': play('price'); break;
    case 'hurt': play('hurt', { v: Math.min(1.2, 0.5 + (d.n / g.st.maxHp) * 4) }); break;
    case 'dodge': case 'jump': case 'flask': case 'equip': play(type); break;
    case 'land': play(d.heavy ? 'heavy' : 'land'); break;
    case 'refuse': play('refuse'); break;
    case 'target': if (d) play('target'); break;
    case 'questAccept': play('quest'); break;
    case 'questProgress': play(d.done ? 'quest' : 'tick'); break;
    case 'questDone': play('questDone'); break;
    case 'levelUp': play('level', { force: true }); break;
    case 'loot': play('loot', { r: d.it.rarity }); break;
    case 'infused': play('infuse'); break;
    case 'salvage': play('coin', { n: 2 }); break;
    case 'pact': play('pact', { force: true }); break;
    case 'partyJoin': play('quest'); break;
    case 'gatherStart': play('gather'); break;
    case 'gathered': play('coin', { n: 4 }); break;
    case 'dialog': if (d) play('open'); break;
    case 'mobCast': if (d.k.boss || d.target === g.link.id || Math.hypot(d.x - p.x, d.z - p.z) < 12) play(d.cast.interrupt ? 'warnKick' : d.cast.kind === 'burden' ? 'soak' : 'warn', { exact: true }); break;
    case 'burst': { const o = near(d); if (o.v > 0.05 || d.src === g.mobs.length - 4) play('boom', { v: Math.max(0.4, o.v), pan: o.pan }); break; }
    case 'nova': play('boom', { v: 1.3 }); break;
    case 'kicked': play('kick'); break;
    case 'mobAttack': { const o = near(d.m); if (Math.random() < 0.3) play(d.bolt ? 'zap' : d.m.kind === 'wolf' ? 'growl' : 'swing', { v: o.v * 0.5, pan: o.pan }); break; }
    case 'botHit': { const o = near(d.m); if (Math.random() < 0.35) play(d.e.cls % 2 ? 'zap' : 'hit', { v: o.v * 0.3, pan: o.pan }); break; }
    case 'bossStart': case 'bossPhase': play('bossRoar', { force: true }); break;
    case 'died': play('die', { force: true }); break;
    case 'victory': play('boom', { v: 1.4, force: true }); play('victory', { force: true }); break;
    case 'travel': case 'respawn': play('travel'); break;
    case 'recallStart': play('charge', { d: 2.5 }); break;
    case 'discover': play('discover'); break;
  }
}

export class Sound {
  constructor(settings) {
    this.settings = settings; this.streak = 0; this.lastCoin = 0; this.lastPlay = {};
    this.session = audioSession({ gain: 0.9, muted: !settings.sound, connect: (ctx, out) => { this.syn = new Synth(ctx, out); this.score = new Score(this.syn); this.apply(); } });
  }
  apply() {
    this.session.mute(!this.settings.sound);
    if (!this.syn) return;
    this.syn.mus.gain.value = 0.9 * this.settings.music; this.syn.sfx.gain.value = 0.8 * this.settings.sfx;
  }
  play(name, o) {
    if (!this.syn || !this.settings.sound || this.syn.c.state !== 'running') return;
    const t = this.syn.c.currentTime;
    if (t - (this.lastPlay[name] ?? -1) < (name === 'refuse' ? 0.25 : 0.04)) return;
    this.lastPlay[name] = t; this.syn.play(name, t + 0.005, o);
  }
  event(type, d, g) {
    if (type === 'ichor') { const t = g.t; this.streak = t - this.lastCoin < 6 ? this.streak + 1 : 0; this.lastCoin = t; this.play('coin', { n: this.streak }); return; }
    soundFor(type, d, g, (n, o) => this.play(n, o));
  }
  update(g, dt) {
    if (!this.syn || this.syn.c.state !== 'running') return;
    const t = this.syn.c.currentTime;
    const boss = g && g.view?.boss.phase && g.bossFight;
    this.calm = g?.inCombat ? 3 : Math.max(0, (this.calm || 0) - dt);
    this.score.set(g?.area?.id || 'town', boss ? 2 : this.calm > 0 ? 1 : 0, t);
    if (this.settings.music > 0 && this.settings.sound) this.score.advance(t + 0.35, t);
    if (g && g.p.ground && g.p.speed > 3) { this.st = (this.st || 0) - dt * g.p.speed; if (this.st < 0) { this.st = 2.6; this.play('step', { wet: g.p.wading }); } }
  }
}
