// Sound effects, synthesized to mono buffers. Pure JS so capture can reuse them.
export const SFX_RATE = 32000;
const SR = SFX_RATE, TAU = Math.PI * 2;
let seed = 99;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2147483648) - 1;
const mtof = m => 440 * 2 ** ((m - 69) / 12);

class Buf {
  constructor(len) { this.d = new Float32Array(Math.ceil(len * SR)); }
  // tone with pitch sweep. shape: sin tri saw sq
  tone(at, len, f0, f1 = f0, o = {}) {
    const { a = 0.004, g = 0.5, w = 'sin', dec = 5, vib = 0, vr = 6, hold = 0, fm = 0, fr = 2, curve = 1 } = o;
    const n = Math.floor(len * SR), s0 = Math.floor(at * SR); let ph = 0, mp = 0;
    for (let i = 0; i < n && s0 + i < this.d.length; i++) {
      const t = i / SR, u = i / n;
      let f = f0 * (f1 / f0) ** (u ** curve);
      if (vib) f *= 1 + Math.sin(t * vr * TAU) * vib;
      ph += f / SR; ph -= Math.floor(ph);
      let v;
      if (w === 'sin') { if (fm) { mp += (f * fr) / SR; v = Math.sin(ph * TAU + Math.sin(mp * TAU) * fm * Math.exp(-t * dec)); } else v = Math.sin(ph * TAU); }
      else if (w === 'tri') v = 1 - 4 * Math.abs(ph - 0.5);
      else if (w === 'saw') v = ph * 2 - 1;
      else { const du = o.duty ?? 0.5; v = (ph < du ? 1 : 0) * 1.4 - du * 1.4; }
      const e = (t < a ? t / a : t < a + hold ? 1 : Math.exp(-(t - a - hold) * dec)) * Math.min(1, (n - i) / 200);
      this.d[s0 + i] += v * e * g;
    }
    return this;
  }
  // filtered noise with sweeping cutoff. mode lp bp hp
  noise(at, len, f0, f1 = f0, o = {}) {
    const { a = 0.003, g = 0.5, dec = 8, q = 1, mode = 'bp', hold = 0, am = 0, ar = 20, shape } = o;
    const n = Math.floor(len * SR), s0 = Math.floor(at * SR); let lo = 0, bp = 0;
    const damp = Math.min(1.4, 1 / q);
    for (let i = 0; i < n && s0 + i < this.d.length; i++) {
      const t = i / SR, u = i / n;
      const fc = Math.min(SR / 6, f0 * (f1 / f0) ** u), F = 2 * Math.sin((Math.PI * fc) / SR);
      const x = rnd(); lo += F * bp; const hp = x - lo - damp * bp; bp += F * hp;
      let e = shape ? shape(u) : (t < a ? t / a : t < a + hold ? 1 : Math.exp(-(t - a - hold) * dec));
      if (am) e *= 1 - am * (0.5 + 0.5 * Math.sin(t * ar * TAU));
      e *= Math.min(1, (n - i) / 300);
      this.d[s0 + i] += (mode === 'lp' ? lo : mode === 'hp' ? hp * 0.6 : bp * damp * 1.6) * e * g;
    }
    return this;
  }
  arp(at, notes, step, len, o = {}) { notes.forEach((m, i) => this.tone(at + i * step, len, mtof(m), mtof(m), { w: 'tri', g: 0.3, dec: 6, ...o })); return this; }
  bell(at, m, len = 1, g = 0.3) { const f = mtof(m); this.tone(at, len, f, f, { g, dec: 4 / len, fm: 1.5, fr: 3.5 }); return this.tone(at, len * 0.6, f * 2, f * 2, { g: g * 0.3, dec: 8 / len }); }
  // a crude vowel: saw through two formants
  voice(at, len, f0, f1, F1, F2, o = {}) {
    const { g = 0.5, vib = 0.02, vr = 7, F1b = F1, F2b = F2, rough = 0 } = o;
    const n = Math.floor(len * SR), s0 = Math.floor(at * SR); let ph = 0; const st = [[0, 0], [0, 0], [0, 0]];
    for (let i = 0; i < n && s0 + i < this.d.length; i++) {
      const t = i / SR, u = i / n;
      const f = (o.contour ? o.contour(u) : f0 * (f1 / f0) ** u) * (1 + Math.sin(t * vr * TAU) * vib);
      ph += f / SR; ph -= Math.floor(ph);
      let x = ph * 2 - 1 + rnd() * rough;
      if (rough) x *= 0.7 + 0.3 * Math.sin(t * 37 * TAU);
      const fs = [F1 + (F1b - F1) * u, F2 + (F2b - F2) * u, 2800]; let v = 0;
      for (let k = 0; k < 3; k++) {
        const F = 2 * Math.sin((Math.PI * fs[k]) / SR), s = st[k];
        s[0] += F * s[1]; const hp = x - s[0] - 0.18 * s[1]; s[1] += F * hp; v += s[1] * [1, 0.7, 0.25][k];
      }
      const e = Math.min(1, t / (o.a ?? 0.02)) * Math.min(1, (1 - u) * 4);
      this.d[s0 + i] += v * e * g * 0.5;
    }
    return this;
  }
  echo(delay = 0.09, fb = 0.3, mix = 0.3) {
    const n = Math.floor(delay * SR), m = Math.floor(delay * 1.37 * SR), d = this.d, e = new Float32Array(d.length);
    for (let i = 0; i < d.length; i++) { e[i] = d[i] + (i >= n ? e[i - n] * fb : 0) + (i >= m ? e[i - m] * fb * 0.5 : 0); }
    for (let i = 0; i < d.length; i++) d[i] += (e[i] - d[i]) * mix * 2;
    return this;
  }
  drive(k = 2) { for (let i = 0; i < this.d.length; i++) this.d[i] = Math.tanh(this.d[i] * k); return this; }
}
const B = len => new Buf(len);
const swell = u => Math.sin(Math.PI * u) ** 1.5;

// [peak level, builder]
const DEF = {
  // interface
  move: [0.22, () => B(0.07).tone(0, 0.06, 1320, 1180, { w: 'tri', dec: 50 }).tone(0, 0.04, 2640, 2640, { g: 0.15, dec: 80 })],
  ok: [0.3, () => B(0.3).tone(0, 0.08, 880, 880, { w: 'tri', dec: 30 }).tone(0.05, 0.22, 1320, 1320, { w: 'tri', dec: 18 }).tone(0.05, 0.2, 2640, 2640, { g: 0.12, dec: 20 })],
  back: [0.25, () => B(0.16).tone(0, 0.07, 990, 990, { w: 'tri', dec: 35 }).tone(0.05, 0.1, 660, 660, { w: 'tri', dec: 30 })],
  buzz: [0.3, () => B(0.3).tone(0, 0.12, 140, 130, { w: 'sq', dec: 8, hold: 0.06 }).tone(0.14, 0.14, 120, 110, { w: 'sq', dec: 10, hold: 0.05 })],
  open: [0.25, () => B(0.3).arp(0, [72, 79, 84], 0.035, 0.18, { dec: 18 }).noise(0, 0.15, 1500, 4000, { g: 0.15, shape: swell })],
  blip: [0.07, () => B(0.04).tone(0, 0.035, 520, 480, { w: 'tri', dec: 90 })],
  ready: [0.2, () => B(0.25).tone(0, 0.22, 1568, 1568, { dec: 20, fm: 0.8, fr: 2 })],
  // world
  chest: [0.4, () => B(0.9).noise(0, 0.12, 500, 900, { g: 0.6, dec: 20 }).tone(0, 0.1, 160, 90, { dec: 25 }).arp(0.1, [76, 79, 84, 88], 0.06, 0.5, { fm: 0, dec: 7 }).echo()],
  item: [0.4, () => B(1.1).arp(0, [72, 76, 79, 84, 88], 0.07, 0.6, { dec: 6 }).bell(0.3, 96, 0.7, 0.15).echo()],
  join: [0.45, () => B(1.6).arp(0, [67, 72, 76], 0.1, 0.3, { w: 'saw', g: 0.12, dec: 8 }).arp(0.3, [79], 0, 1, { w: 'saw', g: 0.12, dec: 3, vib: 0.006 }).arp(0.3, [72, 76, 84], 0, 1.1, { dec: 3 }).bell(0.3, 91, 1, 0.15).echo()],
  coin: [0.3, () => B(0.5).tone(0, 0.08, 1976, 1976, { w: 'sq', g: 0.2, dec: 20, duty: 0.25 }).tone(0.07, 0.4, 2637, 2637, { w: 'sq', g: 0.2, dec: 10, duty: 0.25 })],
  chime: [0.4, () => B(2).bell(0, 84, 1.6).bell(0.12, 91, 1.5, 0.25).bell(0.24, 96, 1.4, 0.2).bell(0.4, 100, 1.2, 0.12).echo(0.13)],
  level: [0.45, () => B(1.4).arp(0, [72, 76, 79, 84, 88, 91, 96], 0.055, 0.7, { dec: 5 }).bell(0.4, 96, 0.9, 0.2).echo()],
  clink: [0.35, () => B(0.5).tone(0, 0.4, 2100, 2100, { dec: 14, fm: 2, fr: 2.76 }).tone(0.01, 0.3, 3170, 3170, { g: 0.3, dec: 18 }).noise(0, 0.03, 4000, 4000, { mode: 'hp', dec: 80 })],
  meow: [0.35, () => B(0.7).voice(0, 0.6, 0, 0, 500, 2400, { contour: u => 520 + 260 * Math.sin(Math.PI * Math.min(1, u * 1.2)) - 80 * u, F1b: 900, F2b: 1300, a: 0.06, vib: 0.01 })],
  step: [0.08, () => B(0.08).noise(0, 0.07, 700, 300, { dec: 50, mode: 'lp' })],
  alert: [0.3, () => B(0.25).tone(0, 0.2, 700, 1500, { w: 'tri', dec: 12, curve: 0.5 })],
  engage: [0.5, () => B(1.0).noise(0, 0.6, 400, 5000, { shape: u => u * u, g: 0.5, q: 2 }).tone(0, 0.6, 200, 1600, { w: 'saw', g: 0.12, a: 0.5, dec: 10, am: 0 }).tone(0.6, 0.4, 120, 40, { g: 0.8, dec: 8 }).noise(0.6, 0.4, 3000, 500, { g: 0.5, dec: 10 }).echo()],
  // story
  rumble: [0.6, () => B(2.4).noise(0, 2.4, 160, 90, { mode: 'lp', shape: swell, g: 3, am: 0.4, ar: 9 }).tone(0, 2.4, 45, 38, { a: 0.6, hold: 0.8, dec: 3, g: 0.5 })],
  shatter: [0.55, () => { const b = B(1.6).noise(0, 1.2, 5000, 2500, { mode: 'hp', dec: 5, g: 0.8 }).tone(0, 0.3, 200, 50, { dec: 12 }); for (let i = 0; i < 26; i++) { const f = 2500 + (rnd() + 1) * 2500; b.tone((rnd() + 1) * 0.35, 0.25, f, f, { g: 0.12, dec: 25 }); } return b.echo(); }],
  laugh: [0.5, () => { const b = B(1.6); b.voice(0, 0.28, 300, 620, 350, 1200, { F1b: 380, F2b: 2600, a: 0.05 }); for (let i = 0; i < 7; i++) { const f = 640 - i * 22 + (i % 2) * 40; b.noise(0.32 + i * 0.13, 0.04, 2500, 2500, { g: 0.3, dec: 40 }); b.voice(0.34 + i * 0.13, 0.1, f, f * 0.85, 380, 2500, { F2b: 2300, vib: 0.03, vr: 12 }); } return b.echo(0.11, 0.35); }],
  stomp: [0.6, () => B(0.9).tone(0, 0.6, 110, 35, { dec: 6, g: 1 }).noise(0, 0.5, 600, 100, { mode: 'lp', dec: 8, g: 1.5 }).tone(0.02, 0.4, 310, 300, { fm: 3, fr: 1.41, g: 0.15, dec: 10 }).drive()],
  slam: [0.6, () => B(0.8).tone(0, 0.5, 140, 38, { dec: 8, g: 1 }).noise(0, 0.5, 2000, 150, { mode: 'lp', dec: 9, g: 1.4 }).drive()],
  splash: [0.45, () => { const b = B(1.2).noise(0, 1, 2500, 600, { dec: 4, g: 0.8, a: 0.01 }); for (let i = 0; i < 14; i++) { const f = 400 + (rnd() + 1) * 500; b.tone((rnd() + 1) * 0.3, 0.06, f, f * 1.8, { g: 0.15, dec: 40 }); } return b; }],
  portal: [0.5, () => B(2.2).tone(0, 1.8, 110, 440, { w: 'saw', g: 0.12, a: 0.5, hold: 0.5, dec: 4, vib: 0.03, vr: 9 }).tone(0, 1.8, 220, 880, { g: 0.3, a: 0.4, hold: 0.6, dec: 4, fm: 2, fr: 1.5 }).noise(0, 1.8, 300, 4000, { shape: swell, q: 3, g: 0.5, am: 0.5, ar: 12 }).arp(0.4, [84, 88, 91, 95, 98], 0.12, 0.8, { g: 0.1 }).echo(0.15, 0.4)],
  warp: [0.5, () => B(2.4).noise(0, 2.2, 200, 5000, { shape: swell, q: 2, g: 0.7 }).tone(0, 2.2, 80, 1200, { a: 1, dec: 3, g: 0.3, fm: 3, fr: 0.5 }).arp(0.2, [60, 67, 72, 79, 84, 91, 96], 0.15, 1, { g: 0.15, dec: 4 }).echo(0.17, 0.4)],
  whistle: [0.4, () => { const b = B(2.2); for (const [at, len] of [[0, 0.9], [1.05, 0.9]]) { for (const f of [466, 554, 698]) b.tone(at, len, f * 0.97, f, { a: 0.08, hold: len - 0.3, dec: 12, g: 0.25, vib: 0.006, vr: 5, curve: 0.2 }); b.noise(at, len, 1200, 1200, { a: 0.05, hold: len - 0.3, dec: 12, g: 0.2, q: 3 }); } return b.echo(0.2, 0.3); }],
  bell: [0.55, () => { const b = B(3.5); for (const [r, g, d] of [[0.5, 0.4, 1], [1, 0.5, 1.3], [1.19, 0.3, 1.6], [1.5, 0.2, 2], [2, 0.3, 2.2], [2.52, 0.15, 3], [3.01, 0.12, 4]]) b.tone(0, 3.4, 196 * r, 196 * r, { g, dec: d }); return b.noise(0, 0.05, 2000, 2000, { dec: 60 }); }],
  applause: [0.4, () => { const b = B(2.8).noise(0, 2.8, 1800, 1500, { shape: u => Math.min(1, u * 6) * (1 - u), g: 0.5 }); for (let i = 0; i < 260; i++) { const t = ((rnd() + 1) / 2) * 2.5; b.noise(t, 0.03, 900 + (rnd() + 1) * 900, 1200, { g: 0.5 * (1 - t / 2.8), dec: 120, q: 1.5 }); } return b; }],
  roar: [0.65, () => B(2.4).voice(0, 2.1, 0, 0, 500, 1100, { contour: u => 70 + 40 * Math.sin(Math.PI * Math.min(1, u * 1.5)), F1b: 350, F2b: 800, rough: 1.2, a: 0.2, vib: 0.06, vr: 11, g: 1.5 }).noise(0, 2.1, 700, 200, { shape: swell, g: 0.8, am: 0.5, ar: 23 }).tone(0, 2, 60, 40, { a: 0.2, hold: 1, dec: 3 }).drive(2.5).echo(0.12)],
  // combat
  slash: [0.4, () => B(0.25).noise(0, 0.16, 1500, 6000, { a: 0.03, dec: 25, q: 1.5, g: 0.8 }).tone(0.04, 0.18, 3200, 2800, { g: 0.08, dec: 25 })],
  hit: [0.45, () => B(0.25).tone(0, 0.15, 220, 60, { dec: 22, g: 0.9 }).noise(0, 0.12, 3000, 800, { dec: 30, g: 0.8 })],
  hurt: [0.45, () => B(0.3).tone(0, 0.2, 180, 70, { w: 'sq', g: 0.3, dec: 16 }).noise(0, 0.18, 1500, 400, { dec: 20, g: 0.8 })],
  punch: [0.4, () => B(0.18).tone(0, 0.12, 160, 50, { dec: 28, g: 1 }).noise(0, 0.08, 1800, 600, { dec: 45 })],
  heavy: [0.6, () => B(0.7).noise(0, 0.15, 800, 4000, { a: 0.05, dec: 20, g: 0.6 }).tone(0.08, 0.5, 150, 40, { dec: 8, g: 1 }).noise(0.08, 0.4, 2500, 200, { mode: 'lp', dec: 10, g: 1.2 }).drive()],
  crit: [0.55, () => B(0.6).tone(0, 0.3, 260, 50, { dec: 12, g: 1 }).noise(0, 0.25, 4000, 1000, { dec: 16, g: 0.8 }).tone(0, 0.5, 1760, 1760, { fm: 2, fr: 2.41, g: 0.25, dec: 9 })],
  perfect: [0.35, () => B(0.6).tone(0, 0.5, 2093, 2093, { fm: 1, fr: 3, dec: 9 }).tone(0.05, 0.5, 3136, 3136, { g: 0.3, dec: 9 })],
  guard: [0.4, () => B(0.45).tone(0, 0.4, 620, 600, { fm: 3, fr: 1.73, dec: 12 }).noise(0, 0.06, 3000, 3000, { dec: 50 })],
  shoot: [0.3, () => B(0.2).noise(0, 0.12, 3500, 900, { dec: 30, g: 0.8 }).tone(0, 0.1, 900, 150, { w: 'sq', g: 0.2, dec: 30 })],
  whirl: [0.4, () => B(0.7).noise(0, 0.65, 700, 2500, { shape: swell, q: 2, am: 0.8, ar: 14, g: 1 })],
  throw: [0.4, () => B(0.6).noise(0, 0.55, 300, 1500, { shape: swell, q: 1.5 }).tone(0, 0.5, 120, 300, { w: 'tri', a: 0.1, dec: 6, g: 0.3 })],
  fire: [0.45, () => { const b = B(0.9).noise(0, 0.85, 300, 1400, { a: 0.08, dec: 4, g: 1, mode: 'lp' }).noise(0, 0.6, 1200, 500, { a: 0.05, dec: 6, g: 0.5 }); for (let i = 0; i < 18; i++) b.noise((rnd() + 1) * 0.35, 0.015, 3000, 3000, { dec: 200, g: 0.6 }); return b; }],
  ice: [0.4, () => { const b = B(0.9).noise(0, 0.4, 4000, 6000, { mode: 'hp', dec: 10, g: 0.4 }); for (let i = 0; i < 10; i++) { const f = 2000 + (rnd() + 1) * 1500; b.tone(i * 0.04, 0.4, f, f, { g: 0.15, dec: 14, fm: 1, fr: 2.7 }); } return b.echo(); }],
  blizzard: [0.45, () => B(1.4).noise(0, 1.35, 600, 1800, { shape: swell, q: 4, g: 1.2, am: 0.3, ar: 3 }).noise(0, 1.35, 3000, 5000, { shape: swell, mode: 'hp', g: 0.3 })],
  bolt: [0.5, () => B(0.7).noise(0, 0.5, 5000, 1500, { dec: 9, g: 1, am: 0.8, ar: 47 }).tone(0, 0.4, 1800, 80, { w: 'saw', g: 0.25, dec: 10, vib: 0.3, vr: 60 }).drive()],
  thunder: [0.6, () => B(1.8).noise(0, 0.3, 5000, 2000, { dec: 12, g: 1, am: 0.7, ar: 50 }).noise(0.05, 1.7, 900, 80, { mode: 'lp', dec: 2.5, g: 2.5, am: 0.4, ar: 7 }).tone(0, 1, 90, 35, { dec: 4, g: 0.7 }).drive()],
  dark: [0.5, () => B(1.3).tone(0, 1.2, 160, 50, { w: 'saw', g: 0.25, a: 0.15, dec: 3, vib: 0.05, vr: 8 }).tone(0, 1.2, 233, 70, { g: 0.4, a: 0.2, dec: 3, fm: 4, fr: 1.41 }).noise(0, 1.1, 1500, 200, { shape: swell, q: 3, g: 0.6 }).echo(0.1)],
  holy: [0.45, () => B(1.8).arp(0, [72, 79, 84, 88, 91, 96], 0.05, 1.4, { w: 'sin', dec: 2.5, g: 0.25, a: 0.05 }).voice(0.1, 1.3, 523, 523, 800, 1150, { a: 0.3, g: 0.4 }).voice(0.1, 1.3, 784, 784, 800, 1150, { a: 0.3, g: 0.3 }).echo(0.12)],
  heal: [0.35, () => B(1.2).arp(0, [76, 79, 83, 86, 88, 91], 0.06, 0.7, { w: 'sin', dec: 5, g: 0.3 }).noise(0, 0.8, 3000, 6000, { shape: swell, g: 0.08 }).echo()],
  song: [0.4, () => { const b = B(1.5); [72, 76, 79, 84].forEach((m, i) => b.voice(i * 0.14, i === 3 ? 0.9 : 0.25, mtof(m), mtof(m), 800, 1200, { a: 0.04, vib: 0.015, vr: 5.5 })); return b.arp(0, [84, 88, 91, 96], 0.14, 0.6, { w: 'sin', g: 0.15 }).echo(0.12); }],
  buff: [0.35, () => B(0.8).tone(0, 0.5, 300, 1200, { w: 'tri', a: 0.05, dec: 5, g: 0.3, vib: 0.04, vr: 18 }).arp(0.15, [79, 86, 91], 0.07, 0.4, { w: 'sin', g: 0.25 })],
  ascend: [0.5, () => B(1.8).tone(0, 1.2, 150, 900, { w: 'saw', g: 0.12, a: 0.6, dec: 5 }).noise(0, 1.2, 400, 5000, { shape: swell, g: 0.4, q: 2 }).arp(0.5, [76, 80, 83, 88, 92, 95], 0.06, 1, { dec: 4, g: 0.2 }).echo(0.12)],
  charge: [0.4, () => B(1.1).tone(0, 1, 120, 900, { w: 'saw', g: 0.15, a: 0.7, dec: 8, vib: 0.03, vr: 16 }).tone(0, 1, 240, 1800, { g: 0.3, a: 0.7, dec: 8, fm: 1.5, fr: 2 }).noise(0, 1, 500, 4000, { shape: u => u * u * (u > 0.9 ? (1 - u) * 10 : 1), g: 0.3, q: 3 })],
  warn: [0.35, () => B(0.8).tone(0, 0.25, 440, 440, { w: 'sq', g: 0.2, hold: 0.12, dec: 15, duty: 0.3 }).tone(0.28, 0.35, 415, 415, { w: 'sq', g: 0.2, hold: 0.15, dec: 12, duty: 0.3 })],
  brk: [0.6, () => { const b = B(1.2).tone(0, 0.5, 200, 40, { dec: 8, g: 1 }).noise(0, 0.8, 5000, 1500, { dec: 6, g: 0.8 }); for (let i = 0; i < 14; i++) { const f = 1500 + (rnd() + 1) * 1800; b.tone((rnd() + 1) * 0.15, 0.4, f, f * 0.98, { g: 0.15, dec: 12, fm: 1, fr: 2.3 }); } return b; }],
  boom: [0.6, () => B(1.4).tone(0, 0.8, 120, 30, { dec: 5, g: 1 }).noise(0, 1.3, 3000, 100, { mode: 'lp', dec: 3.5, g: 2 }).drive(2.2)],
  rocket: [0.4, () => B(0.8).noise(0, 0.75, 500, 3000, { shape: swell, q: 1.5, g: 1 }).tone(0, 0.7, 200, 700, { w: 'saw', g: 0.08, a: 0.3, dec: 6 })],
  quake: [0.6, () => B(1.4).noise(0, 1.35, 400, 80, { mode: 'lp', a: 0.02, dec: 3, g: 3, am: 0.5, ar: 13 }).tone(0, 1, 70, 32, { dec: 4, g: 1 }).noise(0, 0.3, 1500, 500, { dec: 12, g: 0.5 }).drive()],
  wave: [0.45, () => B(1.3).noise(0, 1.25, 400, 2200, { shape: swell, g: 1, mode: 'lp' }).noise(0.2, 1, 2500, 1200, { shape: swell, g: 0.4 })],
  steam: [0.35, () => B(1).noise(0, 0.95, 3000, 4500, { mode: 'hp', a: 0.05, dec: 3.5, g: 1 })],
  poison: [0.35, () => { const b = B(0.9).noise(0, 0.8, 800, 400, { shape: swell, g: 0.4 }); for (let i = 0; i < 12; i++) { const f = 200 + (rnd() + 1) * 300; b.tone(i * 0.055, 0.08, f, f * 2.2, { g: 0.3, dec: 30 }); } return b; }],
  discord: [0.4, () => { const b = B(1.1); [0, 1, 6, 11].forEach((k, i) => b.tone(i * 0.03, 0.9, mtof(64 + k), mtof(63 + k), { w: 'saw', g: 0.12, dec: 4, vib: 0.02, vr: 9 })); return b.echo(); }],
  die: [0.35, () => B(0.7).tone(0, 0.6, 900, 80, { w: 'tri', g: 0.3, dec: 5, vib: 0.08, vr: 25 }).noise(0, 0.6, 3000, 300, { dec: 6, g: 0.5, q: 2 })],
  ko: [0.4, () => B(0.8).tone(0, 0.7, 500, 100, { w: 'tri', g: 0.4, dec: 4 })],
  flee: [0.3, () => { const b = B(0.6); for (let i = 0; i < 8; i++) b.noise(i * 0.065, 0.05, 900, 500, { dec: 60 }); return b; }],
  summon: [0.5, () => B(2).tone(0, 1.6, 65, 130, { w: 'saw', g: 0.15, a: 0.5, hold: 0.4, dec: 4 }).arp(0, [60, 67, 72, 74, 79, 84, 86, 91], 0.08, 1.2, { w: 'sin', g: 0.2, dec: 3 }).noise(0, 1.6, 300, 3000, { shape: swell, g: 0.4, q: 2 }).echo(0.14, 0.4)],
  link: [0.35, () => B(0.9).arp(0, [79, 84, 91], 0.08, 0.6, { w: 'sin', dec: 6 }).echo()],
};
export const SFX_NAMES = Object.keys(DEF);
const cache = new Map();
export function renderSfx(name) {
  if (cache.has(name)) return cache.get(name);
  const def = DEF[name]; if (!def) return null;
  seed = 99 + name.length * 31;
  const d = def[1]().d;
  let pk = 1e-6; for (let i = 0; i < d.length; i++) { if (!Number.isFinite(d[i])) d[i] = 0; pk = Math.max(pk, Math.abs(d[i])); }
  // loudness of the loudest 100 ms window keeps sustained sounds in line with transients
  let loud = 1e-9; const win = SR / 10;
  for (let i = 0; i < d.length; i += win / 2) { let a = 0; const e = Math.min(d.length, i + win); for (let j = i; j < e; j++) a += d[j] * d[j]; loud = Math.max(loud, Math.sqrt(a / win)); }
  const k = Math.min(def[0] / pk, (def[0] * 0.36) / loud), tail = Math.min(d.length, 400);
  for (let i = 0; i < d.length; i++) d[i] *= k * (i > d.length - tail ? (d.length - i) / tail : 1);
  cache.set(name, d);
  return d;
}
