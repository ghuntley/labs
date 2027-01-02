import { audioSession } from '../../audio-session.js';
import { Synth, Score } from './synth.js';
import { T } from '../core/tuning.js';

// bed: [filter type, freq, q, gain, swell Hz]; extras sprinkled on top
const AMB = {
  wind: [['bandpass', 400, 0.7, 0.10, 0.13]], city: [['lowpass', 500, 0.5, 0.12, 0.2], ['bandpass', 1200, 1, 0.02, 0.7]], crowd: [['bandpass', 600, 1.2, 0.10, 0.9], ['bandpass', 1100, 2, 0.04, 1.7]],
  surf: [['lowpass', 700, 0.5, 0.16, 0.11]], sea: [['lowpass', 500, 0.5, 0.14, 0.15], ['bandpass', 900, 1, 0.03, 0.08]], harbor: [['lowpass', 450, 0.5, 0.12, 0.12]],
  jungle: [['bandpass', 5200, 3, 0.025, 0.3], ['lowpass', 300, 0.5, 0.05, 0.1]], night: [['bandpass', 4300, 8, 0.03, 6]], forest: [['bandpass', 600, 0.6, 0.06, 0.1]],
  river: [['bandpass', 1100, 0.4, 0.14, 0.3]], battle: [['lowpass', 220, 0.7, 0.25, 0.2], ['highpass', 2500, 0.5, 0.015, 3]],
  room: [['lowpass', 200, 0.5, 0.05, 0.1]], office: [['lowpass', 300, 0.5, 0.05, 0.1]], church: [['lowpass', 180, 1, 0.07, 0.07]], machine: [['lowpass', 260, 2, 0.12, 0.5], ['bandpass', 2000, 1, 0.012, 0.2]],
  sub: [['lowpass', 140, 3, 0.2, 0.4]], cave: [['lowpass', 160, 1, 0.12, 0.1]], cabin: [['lowpass', 400, 0.7, 0.16, 0.05]], plane: [['lowpass', 180, 4, 0.25, 8]], train: [['lowpass', 240, 1, 0.18, 1.6]],
  jail: [['lowpass', 200, 1, 0.07, 0.1]], under: [['lowpass', 200, 2, 0.2, 0.2]], rain: [['highpass', 1800, 0.5, 0.05, 0.2]],
};

export class Sound {
  constructor(prefs) {
    this.prefs = prefs; this.mood = null; this.ambName = null; this.last = {}; this.streak = 0;
    this.session = audioSession({ muted: prefs.muted, gain: 0.9, connect: (ctx, out) => this.connect(ctx, out) });
  }
  connect(ctx, out) {
    this.ctx = ctx;
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(out);
    this.syn = new Synth(ctx, comp);
    const g = v => { const n = ctx.createGain(); n.gain.value = v; n.connect(comp); return n; };
    this.music = g(0); this.bedG = ctx.createGain(); this.bedG.connect(this.music); this.duckG = ctx.createGain(); this.duckG.connect(this.bedG); this.fx = g(0); this.amb = g(0);
    this.voice = ctx.createGain(); this.voice.connect(out); this.talking = false;
    this.score = new Score(this.syn, this.duckG); this.apply();
    this.timer = setInterval(() => this.pump(), 200);
    const m = this.mood, a = this.ambName; this.mood = this.ambName = null; this.setMood(m); this.setAmb(a);
  }
  apply() {
    this.session.mute(this.prefs.muted); if (!this.ctx) return;
    const t = this.ctx.currentTime; this.music.gain.setTargetAtTime(this.prefs.music * 0.8, t, 0.05); this.fx.gain.setTargetAtTime(this.prefs.sfx, t, 0.05); this.amb.gain.setTargetAtTime(this.prefs.sfx * 0.8 * (this.talking ? T.voiceAmbDuck : 1), t, 0.05); this.voice.gain.setTargetAtTime((this.prefs.voice ?? 1) * T.voiceGain, t, 0.03);
  }
  play(name, o = {}) {
    if (!this.ctx || this.prefs.muted || this.ctx.state !== 'running') return;
    const t = this.ctx.currentTime; if (t - (this.last[name] || 0) < (o.gap ?? 0.04)) return;
    if (name === 'good' || name === 'note') { this.streak = t - (this.last[name] || 0) < 4 ? this.streak + 1 : 0; o = { n: this.streak, ...o }; }
    this.last[name] = t; this.syn.sfx(name, t + 0.005, this.fx, o);
    if (name === 'blast' || name === 'win' || name === 'lose') this.duck(0.5, 0.6);
  }
  // music and ambience step back while someone speaks
  under(on) {
    if (!this.ctx || this.talking === on) return; this.talking = on; const t = this.ctx.currentTime, k = on ? 0.08 : 0.5;
    this.bedG.gain.setTargetAtTime(on ? T.voiceDuck : 1, t, k); this.amb.gain.setTargetAtTime(this.prefs.sfx * 0.8 * (on ? T.voiceAmbDuck : 1), t, k);
  }
  duck(k = 0.6, s = 0.4) { if (!this.ctx) return; const g = this.duckG.gain, t = this.ctx.currentTime; g.cancelScheduledValues(t); g.setTargetAtTime(k, t, 0.03); g.setTargetAtTime(1, t + s, 0.3); }
  note(voice, midi, dur = 0.3) { if (this.ctx && !this.prefs.muted) this.syn.inst(voice, this.ctx.currentTime + 0.005, midi, dur, 0.16, this.fx); }
  morse(code, unit = 0.09) {
    if (!this.ctx || this.prefs.muted) return; let t = this.ctx.currentTime + 0.25;
    for (const c of code) { const d = c === '.' ? unit : unit * 3; this.syn.tone(t, 700, 0.01, { vol: 0.1, hold: d, dest: this.fx }); t += d + unit; }
  }
  setMood(m) {
    if (m === this.mood) return; this.mood = m; if (!this.ctx) return;
    const t = this.ctx.currentTime;
    if (this.cur) { const old = this.cur; old.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => old.disconnect(), 3000); this.cur = null; }
    if (!m) return;
    this.cur = this.ctx.createGain(); this.cur.gain.value = 0; this.cur.gain.setTargetAtTime(1, t, 0.5); this.cur.connect(this.duckG);
    this.next = t + 0.1; this.score.bar = 0; this.pump();
  }
  pump() {
    if (!this.ctx || this.ctx.state !== 'running') return; const t = this.ctx.currentTime;
    if (this.cur && this.prefs.music > 0) { if (this.next < t) this.next = t + 0.05; while (this.next < t + 0.6) this.next += this.score.play(this.mood, this.next, this.cur); }
    if (this.ambName && Math.random() < 0.12) this.sprinkle(t + 0.05);
  }
  sprinkle(t) {
    const s = this.syn, d = this.amb, pan = Math.random() * 1.6 - 0.8, r = Math.random;
    switch (this.ambName) {
      case 'jungle': case 'forest': { const f = 1800 + r() * 2000; for (let i = 0; i < 2 + r() * 3; i++) s.tone(t + i * 0.13, f, 0.08, { to: f * (1.2 + r() * 0.4), vol: 0.02, dest: d, pan, wet: 0.5 }); break; }
      case 'battle': s.sfx('blast', t, d, { vol: 0.18, pan, pitch: 0.6 }); break;
      case 'cave': case 'sub': case 'jail': s.tone(t, 900 + r() * 800, 0.08, { to: 1800, vol: 0.03, dest: d, pan, wet: 0.9 }); break;
      case 'office': for (let i = 0; i < 6; i++) s.sfx('type', t + i * 0.09 + r() * 0.04, d, { vol: 0.25, pan }); break;
      case 'harbor': case 'surf': if (r() < 0.4) for (let i = 0; i < 3; i++) s.tone(t + i * 0.25, 1500, 0.18, { to: 1000, vol: 0.015, dest: d, pan, type: 'triangle' }); break;
      case 'city': if (r() < 0.3) s.tone(t, 330, 0.1, { hold: 0.2, vol: 0.012, type: 'square', lp: 900, dest: d, pan }); break;
      case 'under': for (let i = 0; i < 4; i++) s.tone(t + i * 0.08, 300 + r() * 300, 0.06, { to: 900, vol: 0.03, dest: d, pan }); break;
      case 'train': s.sfx('step', t, d, { vol: 2 }); s.sfx('step', t + 0.15, d, { vol: 2 }); break;
    }
  }
  setAmb(name, rain = false) {
    const key = name && rain ? name + '+rain' : name; if (key === this.ambKey && this.ambName === name) return;
    this.ambName = name; this.ambKey = key; if (!this.ctx) return;
    const c = this.ctx, t = c.currentTime;
    if (this.bed) { const b = this.bed; b.g.gain.setTargetAtTime(0, t, 0.4); setTimeout(() => { b.src.forEach(s => s.stop()); b.g.disconnect(); }, 2500); this.bed = null; }
    if (!name) return;
    const g = c.createGain(); g.gain.value = 0; g.gain.setTargetAtTime(1, t, 0.6); g.connect(this.amb); const src = [];
    for (const [type, f, q, vol, sw] of [...(AMB[name] || AMB.wind), ...(rain ? AMB.rain : [])]) {
      const n = c.createBufferSource(); n.buffer = this.syn.noise; n.loop = true; const fl = c.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q;
      const a = c.createGain(); a.gain.value = vol; const l = c.createOscillator(), lg = c.createGain(); l.frequency.value = sw; lg.gain.value = vol * 0.5; l.connect(lg).connect(a.gain);
      n.connect(fl).connect(a).connect(g); n.start(t, Math.random()); l.start(t); src.push(n, l);
    }
    this.bed = { g, src };
  }
  // engine drone for driving
  engine(level, kind) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime;
    if (level == null) { if (this.eng) { const e = this.eng; e.g.gain.setTargetAtTime(0, t, 0.1); setTimeout(() => { e.o.stop(); e.g.disconnect(); }, 600); this.eng = null; } return; }
    if (!this.eng) { const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain(); o.type = 'sawtooth'; f.type = 'lowpass'; f.frequency.value = 300; g.gain.value = 0; o.connect(f).connect(g).connect(this.fx); o.start(); this.eng = { o, f, g }; }
    const base = kind === 'plane' ? 70 : kind === 'sub' ? 32 : 45;
    this.eng.o.frequency.setTargetAtTime(base * (0.7 + level * 0.6), t, 0.1); this.eng.f.frequency.setTargetAtTime(200 + level * 300, t, 0.1); this.eng.g.gain.setTargetAtTime(0.07, t, 0.1);
  }
}
