// Generative score: chanting voices, plucked strings, bells and low drums.
// Works on a live or an offline AudioContext.
import { rng } from '../core/util.js';

const mtof = m => 440 * 2 ** ((m - 69) / 12);
// chords as semitone offsets from the root; each lasts `bars` bars
const SONGS = {
  theme: { root: 50, bpm: 60, prog: [[0, 7, 12, 15], [-4, 3, 8, 12], [-2, 5, 10, 14], [0, 7, 12, 14]], scale: [0, 2, 3, 5, 7, 10, 12, 14, 15], choir: 1, pluck: 0.5, bell: 0.5, drum: 0.3 },
  cloister: { root: 50, bpm: 72, prog: [[0, 7, 12, 15], [5, 9, 12, 17], [-2, 5, 10, 14], [0, 7, 12, 15]], scale: [0, 2, 3, 5, 7, 9, 10, 12, 14], choir: 0.7, pluck: 0.9, bell: 0.3, drum: 0.4 },
  night: { root: 45, bpm: 56, prog: [[0, 7, 12, 15], [1, 8, 13, 17], [0, 7, 12, 15], [-2, 5, 10, 13]], scale: [0, 1, 3, 5, 7, 8, 12], choir: 0.8, pluck: 0.4, bell: 0.4, drum: 0.3 },
  road: { root: 52, bpm: 84, prog: [[0, 7, 12, 16], [-2, 5, 10, 14], [5, 9, 12, 17], [0, 7, 12, 14]], scale: [0, 2, 4, 7, 9, 10, 12, 14], choir: 0.5, pluck: 1, bell: 0.15, drum: 0.8 },
  peril: { root: 48, bpm: 108, prog: [[0, 7, 12, 15], [1, 8, 13, 17], [0, 7, 12, 15], [-2, 5, 10, 13]], scale: [0, 1, 3, 5, 7, 8, 12], choir: 0.9, pluck: 0.8, bell: 0.1, drum: 1.3 },
  cosmos: { root: 47, bpm: 52, prog: [[0, 7, 14, 16], [2, 9, 14, 18], [-3, 4, 11, 16], [-5, 2, 9, 14]], scale: [0, 2, 4, 6, 7, 9, 11, 14], choir: 0.8, pluck: 0.5, bell: 0.7, drum: 0.2 },
  arena: { root: 50, bpm: 100, prog: [[0, 7, 12, 15], [-4, 3, 8, 12], [3, 10, 15, 19], [-2, 5, 10, 14]], scale: [0, 2, 3, 5, 7, 10, 12, 15], choir: 1, pluck: 1, bell: 0.2, drum: 1.2 },
};
const VOWELS = [[700, 1150, 2600], [450, 800, 2500], [350, 2000, 2700], [550, 1700, 2500]];

export function reverb(ctx, sec = 3.5) {
  const n = Math.floor(ctx.sampleRate * sec), b = ctx.createBuffer(2, n, ctx.sampleRate), r = rng(5);
  for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); let lp = 0; for (let i = 0; i < n; i++) { lp += ((r() * 2 - 1) - lp) * (0.5 - 0.4 * i / n); d[i] = lp * (1 - i / n) ** 3; } }
  const cv = ctx.createConvolver(); cv.buffer = b; return cv;
}

export class Score {
  constructor(ctx, out, seed = 1) {
    this.ctx = ctx; this.r = rng(seed); this.out = ctx.createGain(); this.out.gain.value = 0.8; this.out.connect(out);
    this.verb = reverb(ctx); const wet = ctx.createGain(); wet.gain.value = 0.9; this.verb.connect(wet).connect(this.out);
    this.bus = ctx.createGain(); this.bus.connect(this.out); this.bus.connect(this.verb);
    const n = ctx.sampleRate; this.noise = ctx.createBuffer(1, n, n); const d = this.noise.getChannelData(0); for (let i = 0; i < n; i++) d[i] = this.r() * 2 - 1;
    this.name = null; this.want = null; this.level = 0.5; this.wantLevel = 0.5; this.next = 0; this.step = 0; this.mel = 3;
  }
  set(name, level = 0.5, at = this.ctx.currentTime) {
    if (level !== this.wantLevel || !this.name) this.out.gain.setTargetAtTime(0.8 * (0.3 + 0.8 * Math.min(1, level / 0.7)), at, 0.8);
    this.want = name; this.wantLevel = level; if (!this.name && name) { this.name = name; this.step = 0; this.next = this.ctx.currentTime + 0.05; } }

  // Schedule everything up to time `until`.
  run(until) {
    if (!this.name) return;
    if (this.next < this.ctx.currentTime - 0.5) this.next = this.ctx.currentTime + 0.05;
    while (this.next < until) {
      if (this.step % 8 === 0) { // changes land on the bar
        this.level += (this.wantLevel - this.level) * 0.6;
        if (this.want !== this.name) { this.name = this.want; this.step = 0; if (!this.name) return; }
      }
      const S = SONGS[this.name], e = 30 / S.bpm; this.play(S, this.step, this.next, e); this.next += e; this.step++;
    }
  }
  play(S, i, t, e) {
    const bar = Math.floor(i / 8), s = i % 8, ch = S.prog[Math.floor(bar / 2) % S.prog.length], L = this.level, r = this.r, R = S.root;
    if (s === 0 && bar % 2 === 0) {
      const dur = e * 16;
      this.pad(mtof(R + ch[0] - 12), t, dur, 0.07);
      const v = VOWELS[(bar / 2) % 4 | 0];
      ch.forEach((c, k) => { if (k < 2 || L > 0.35 || k === 3) this.choir(mtof(R + c + (k === 0 ? 12 : 0)), t + k * 0.08, dur, 0.05 * S.choir, v); });
    }
    if (s === 0 && r() < S.bell) this.bell(mtof(R + 12 + r.pick(ch)), t, 0.05);
    const density = S.pluck * (0.25 + L * 0.75);
    if ((s % 2 === 0 || L > 0.6) && r() < density * (s === 0 ? 1 : 0.55)) {
      this.mel = Math.max(0, Math.min(S.scale.length - 1, this.mel + r.pick([-2, -1, -1, 1, 1, 2])));
      this.pluck(mtof(R + 12 + (s === 0 ? ch[r.int(1, 3)] % 12 : S.scale[this.mel])), t, 0.16);
    }
    if (L > 0.55 && S.pluck > 0.7) this.pluck(mtof(R + ch[[0, 1, 2, 1, 3, 2, 1, 2][s]]), t, 0.07 * L);
    const dr = S.drum * Math.max(0, L - 0.4) * 1.8;
    if (dr > 0.05) {
      if (s === 0 || s === 3 || (s === 6 && dr > 0.6)) this.drum(t, 0.35 * Math.min(1.2, dr), s === 0 ? 1 : 1.3);
      if (dr > 0.7 && (s === 4 || s === 7)) this.drum(t, 0.2 * dr, 1.8);
      if (dr > 0.5 && s % 2 === 1) this.hat(t, 0.08 * dr);
    }
  }
  env(t, a, peak, dur, rel) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.setValueAtTime(peak, Math.max(t + a, t + dur - rel)); g.gain.linearRampToValueAtTime(0, t + dur + rel * 0.5); return g; }
  osc(type, f, t, end, dest, det = 0) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det; o.connect(dest); o.start(t); o.stop(end); return o; }
  pad(f, t, dur, a) { const g = this.env(t, 1.5, a, dur, 1.5); g.connect(this.bus); this.osc('sine', f, t, t + dur + 1, g); const lp = this.ctx.createBiquadFilter(); lp.frequency.value = 300; const g2 = this.ctx.createGain(); g2.gain.value = 0.4; lp.connect(g2).connect(g); this.osc('sawtooth', f * 2, t, t + dur + 1, lp, 6); }
  choir(f, t, dur, a, V) {
    const g = this.env(t, Math.min(1.6, dur * 0.3), a * 3, dur, Math.min(1.8, dur * 0.4)); g.connect(this.bus);
    const src = this.ctx.createGain();
    V.forEach((fr, i) => { const b = this.ctx.createBiquadFilter(); b.type = 'bandpass'; b.frequency.value = fr; b.Q.value = 6; const k = this.ctx.createGain(); k.gain.value = [1, 0.6, 0.2][i]; src.connect(b).connect(k).connect(g); });
    const lfo = this.ctx.createOscillator(), lg = this.ctx.createGain(); lfo.frequency.value = 4.6 + this.r(); lg.gain.value = 9; lfo.connect(lg); lfo.start(t); lfo.stop(t + dur + 1.2);
    for (const d of [-8, 7]) lg.connect(this.osc('sawtooth', f, t, t + dur + 1.2, src, d).detune);
  }
  hit(f, t, a, dec, type = 'sine', f1 = 0) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); g.connect(this.bus); const o = this.osc(type, f, t, t + dec + 0.05, g); if (f1) { o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(f1, t + dec * 0.5); } return g; }
  pluck(f, t, a) { this.hit(f, t, a, 1.4, 'triangle'); this.hit(f * 2, t, a * 0.3, 0.5); this.hit(f * 3, t, a * 0.12, 0.25); }
  bell(f, t, a) { for (const [m, k, d] of [[1, 1, 4], [2, 0.5, 3], [2.76, 0.35, 2], [5.4, 0.15, 1]]) this.hit(f * m, t, a * k, d); }
  drum(t, a, p = 1) { this.hit(110 * p, t, a, 0.6, 'sine', 42 * p); this.burst(t, a * 0.3, 0.12, 900, 'lowpass'); }
  hat(t, a) { this.burst(t, a, 0.05, 6000, 'highpass'); }
  burst(t, a, dec, f, type) { const s = this.ctx.createBufferSource(); s.buffer = this.noise; const b = this.ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; const g = this.ctx.createGain(); g.gain.setValueAtTime(a, t); g.gain.exponentialRampToValueAtTime(0.0001, t + dec); s.connect(b).connect(g).connect(this.bus); s.start(t, this.r() * 0.5); s.stop(t + dec + 0.05); }
}
