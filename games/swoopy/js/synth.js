// Tiny offline synthesiser shared by the soundtrack and the sound effects.
export const hz = n => 440 * 2 ** ((n - 69) / 12);
const TAU = Math.PI * 2;

export function noiseGen(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 2147483648 - 1);
}

export class Tape {
  constructor(seconds, rate = 32000, loop = false) {
    this.rate = rate; this.n = Math.ceil(seconds * rate); this.loop = loop;
    this.L = new Float32Array(this.n); this.R = new Float32Array(this.n);
    this.rnd = noiseGen(12345);
  }
  // fn(t, i) -> sample
  play(at, dur, gain, pan, fn) {
    const { rate, n, L, R } = this, o = Math.round(at * rate), len = Math.floor(dur * rate);
    const gl = gain * Math.cos((pan + 1) * Math.PI / 4) * 1.41, gr = gain * Math.sin((pan + 1) * Math.PI / 4) * 1.41;
    for (let i = 0; i < len; i++) {
      let j = o + i;
      if (j >= n) { if (!this.loop) break; j %= n; }
      if (j < 0) continue;
      const v = fn(i / rate, i);
      L[j] += v * gl; R[j] += v * gr;
    }
  }
  add(buf, at, gain = 1, pan = 0) { this.play(at, buf.length / this.rate, gain, pan, (t, i) => buf[i] || 0); }

  // ---- instruments ----
  kick(at, g = 1) { let ph = 0; this.play(at, 0.32, g, 0, t => { ph += (TAU * (48 + 110 * Math.exp(-t * 32))) / this.rate; return Math.sin(ph) * Math.exp(-t * 11) + (t < 0.004 ? this.rnd() * 0.3 : 0); }); }
  snare(at, g = 1) { let lp = 0; this.play(at, 0.22, g * 0.6, 0.05, t => { const w = this.rnd(); lp += (w - lp) * 0.5; return ((w - lp * 0.6) * Math.exp(-t * 20) * 0.8 + Math.sin(TAU * 190 * t) * Math.exp(-t * 30) * 0.7); }); }
  clap(at, g = 1) { let bp = 0, lp = 0; this.play(at, 0.25, g * 0.7, -0.1, t => { const w = this.rnd(); lp += (w - lp) * 0.35; bp += (lp - bp) * 0.08; const e = t < 0.03 ? 0.5 + 0.5 * Math.sin(t * 600) : Math.exp(-(t - 0.03) * 18); return (lp - bp) * 2.2 * e; }); }
  hat(at, g = 1, open = false, pan = 0.25) { let lp = 0; this.play(at, open ? 0.3 : 0.06, g * 0.3, pan, t => { const w = this.rnd(); lp += (w - lp) * 0.6; return (w - lp) * Math.exp(-t * (open ? 12 : 70)); }); }
  shaker(at, g = 1) { let lp = 0; this.play(at, 0.08, g * 0.22, -0.35, t => { const w = this.rnd(); lp += (w - lp) * 0.5; return (w - lp) * Math.sin((Math.PI * t) / 0.08); }); }
  tom(at, f = 110, g = 1, pan = 0) { let ph = 0; this.play(at, 0.4, g * 0.8, pan, t => { ph += (TAU * f * (1 + 0.6 * Math.exp(-t * 25))) / this.rate; return Math.sin(ph) * Math.exp(-t * 9); }); }
  crash(at, g = 1) { let lp = 0; this.play(at, 1.8, g * 0.25, -0.2, t => { const w = this.rnd(); lp += (w - lp) * 0.4; return (w - lp) * Math.exp(-t * 2.6); }); }

  bass(at, note, dur, g = 1) {
    const f = hz(note); let ph = 0, lp = 0;
    this.play(at, dur + 0.05, g * 0.5, 0, t => {
      ph = (ph + f / this.rate) % 1;
      const saw = ph * 2 - 1, sub = Math.sin(ph * TAU);
      lp += (saw - lp) * (0.04 + 0.2 * Math.exp(-t * 14));
      const e = Math.min(1, t * 300) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.05) : 1) * (0.65 + 0.35 * Math.exp(-t * 6));
      return (lp * 0.9 + sub * 0.8) * e;
    });
  }
  // Karplus-Strong plucked string, cached per pitch.
  pluck(at, note, dur, g = 1, pan = 0, bright = 0.5) {
    const key = `${note}:${bright}:${Math.round(dur * 20)}`;
    this.cache ??= new Map();
    let buf = this.cache.get(key);
    if (!buf) {
      const f = hz(note), N = Math.max(2, Math.round(this.rate / f)), len = Math.floor((dur + 0.08) * this.rate);
      buf = new Float32Array(len);
      const ring = new Float32Array(N), r = noiseGen(note * 77);
      let lp = 0; for (let i = 0; i < N; i++) { lp += (r() - lp) * (0.3 + bright * 0.7); ring[i] = lp; }
      const damp = 0.496 + bright * 0.0035;
      for (let i = 0, k = 0; i < len; i++) {
        const nx = (k + 1) % N, v = ring[k];
        ring[k] = (v + ring[nx]) * damp; k = nx;
        const t = i / this.rate;
        buf[i] = v * (t > dur ? Math.max(0, 1 - (t - dur) / 0.08) : 1);
      }
      this.cache.set(key, buf);
    }
    this.add(buf, at, g * 0.5, pan);
  }
  strum(at, notes, dur, g = 1, pan = 0, down = true, bright = 0.5) {
    const ns = down ? notes : [...notes].reverse();
    ns.forEach((n, i) => this.pluck(at + i * 0.012, n, dur, g, pan, bright));
  }
  marimba(at, note, g = 1, pan = 0) {
    const f = hz(note);
    this.play(at, 0.6, g * 0.4, pan, t => (Math.sin(TAU * f * t) * Math.exp(-t * 9) + Math.sin(TAU * f * 4 * t) * Math.exp(-t * 40) * 0.35) * Math.min(1, t * 800));
  }
  // Whistled / fluted lead with vibrato and a little portamento.
  whistle(at, note, dur, g = 1, pan = 0, from = note) {
    let ph = 0; const f1 = hz(note), f0 = hz(from);
    this.play(at, dur + 0.08, g * 0.26, pan, t => {
      const f = f1 + (f0 - f1) * Math.exp(-t * 40), vib = 1 + 0.006 * Math.sin(TAU * 5.5 * t) * Math.min(1, t * 4);
      ph += (TAU * f * vib) / this.rate;
      const e = Math.min(1, t * 40) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.08) : 1);
      return (Math.sin(ph) + 0.12 * Math.sin(ph * 2) + this.rnd() * 0.03) * e;
    });
  }
  // Brassy stab: detuned saws through a closing filter.
  brass(at, notes, dur, g = 1, pan = 0) {
    for (const n of notes) {
      const f = hz(n); let a = 0, b = 0.3, lp = 0, lp2 = 0;
      this.play(at, dur + 0.1, (g * 0.22) / Math.sqrt(notes.length), pan, t => {
        a = (a + f / this.rate) % 1; b = (b + (f * 1.006) / this.rate) % 1;
        const c = 0.05 + 0.3 * Math.exp(-t * 8) * Math.min(1, t * 60);
        lp += ((a + b - 1) - lp) * c; lp2 += (lp - lp2) * c;
        return lp2 * 1.6 * Math.min(1, t * 80) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.1) : 1);
      });
    }
  }
  pad(at, notes, dur, g = 1) {
    notes.forEach((n, i) => {
      const f = hz(n); let a = i * 0.2, b = 0.5, lp = 0;
      this.play(at, dur + 0.4, (g * 0.12) / Math.sqrt(notes.length), (i % 2 ? 0.5 : -0.5), t => {
        a = (a + f / this.rate) % 1; b = (b + (f * 1.008) / this.rate) % 1;
        lp += ((a + b - 1) - lp) * 0.06;
        return lp * Math.min(1, t / 0.25) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.4) : 1);
      });
    });
  }
  // Surf-guitar twang: pluck doubled with a driven edge.
  twang(at, note, dur, g = 1, pan = 0) {
    const f = hz(note); let ph = 0, lp = 0;
    this.play(at, dur + 0.1, g * 0.2, pan, t => {
      ph = (ph + (f * (1 + 0.004 * Math.sin(TAU * 6 * t))) / this.rate) % 1;
      const sq = (ph < 0.3 ? 1 : -0.6) + (ph * 2 - 1) * 0.5;
      lp += (sq - lp) * (0.08 + 0.35 * Math.exp(-t * 10));
      return Math.tanh(lp * 2) * Math.exp(-t * 3.5) * Math.min(1, t * 500) * (t > dur ? Math.max(0, 1 - (t - dur) / 0.1) : 1);
    });
  }

  // Schroeder-style stereo reverb, wrapped for loops.
  reverb(mix = 0.2, size = 1) {
    const { n, L, R, rate } = this;
    const out = [new Float32Array(n), new Float32Array(n)];
    const combs = [0.0297, 0.0371, 0.0411, 0.0437].map(s => s * size);
    [L, R].forEach((src, ch) => {
      const dst = out[ch];
      for (const c of combs) {
        const d = Math.floor((c + ch * 0.0013) * rate), buf = new Float32Array(d); let k = 0, lp = 0;
        const passes = this.loop ? 2 : 1;
        for (let p = 0; p < passes; p++) for (let i = 0; i < n; i++) {
          const v = buf[k]; lp += (v - lp) * 0.4; buf[k] = src[i] * 0.3 + lp * 0.8; if (++k >= d) k = 0;
          if (p === passes - 1) dst[i] += v;
        }
      }
      for (const a of [0.005, 0.0017]) {
        const d = Math.floor(a * rate), buf = new Float32Array(d); let k = 0;
        for (let i = 0; i < n; i++) { const b = buf[k], v = dst[i]; buf[k] = v + b * 0.5; dst[i] = b - v * 0.5; if (++k >= d) k = 0; }
      }
    });
    for (let i = 0; i < n; i++) { L[i] += out[0][i] * mix; R[i] += out[1][i] * mix; }
    return this;
  }
  master(gain = 1) {
    for (const ch of [this.L, this.R]) for (let i = 0; i < this.n; i++) ch[i] = Math.tanh(ch[i] * gain);
    return this;
  }
}
