// Procedural sound effects, rendered to mono PCM. The trailer mix uses the same set.
import { TONES } from '../core/eridian.js';

export const SR = 24000;
const TAU = Math.PI * 2;
let seed = 7;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2147483648 - 1; };
const hz = m => 440 * 2 ** ((m - 69) / 12);

/** A mixing buffer with a few layer primitives. */
class Mix {
  constructor(len) { this.b = new Float32Array(Math.ceil(len * SR)); }
  each(at, len, fn) { const o = Math.floor(at * SR), n = Math.min(Math.floor(len * SR), this.b.length - o); for (let i = 0; i < n; i++) this.b[o + i] += fn(i / SR, i / n); return this; }
  /** Pitched sweep with exponential decay. */
  tone(at, len, f0, f1 = f0, g = 1, dec = 5, o = {}) {
    let ph = 0; const att = o.att || 0.004, h = o.h || 0, vib = o.vib || 0;
    return this.each(at, len, (t, u) => {
      const f = (f0 * (f1 / f0) ** (o.curve ? 1 - (1 - u) ** o.curve : u)) * (1 + vib * Math.sin(t * 38));
      ph += f / SR * TAU;
      const e = Math.min(1, t / att) * (o.hold ? Math.sin(Math.PI * u) ** 0.7 : Math.exp(-t * dec)) * Math.min(1, (1 - u) * 12);
      return (Math.sin(ph) + h * Math.sin(ph * 2) + h * 0.5 * Math.sin(ph * 3) + (o.fm ? Math.sin(ph * 1.41 + Math.sin(ph * 2.3) * o.fm) * 0.5 : 0)) * e * g;
    });
  }
  /** Filtered noise sweep. mode: 'lo' | 'bp' | 'hi' */
  noise(at, len, f0, f1 = f0, g = 1, dec = 8, mode = 'bp', q = 1, o = {}) {
    let lo = 0, bp = 0; const att = o.att || 0.003;
    return this.each(at, len, (t, u) => {
      const F = 2 * Math.sin(Math.PI * Math.min(f0 * (f1 / f0) ** u, 3800) / SR);
      lo += F * bp; const hi = rnd() - lo - bp / q; bp += F * hi;
      const e = Math.min(1, t / att) * (o.hold ? Math.sin(Math.PI * u) ** (o.hold) : Math.exp(-t * dec)) * Math.min(1, (1 - u) * 10);
      return (mode === 'lo' ? lo : mode === 'hi' ? hi : bp) * e * g;
    });
  }
  bell(at, m, g = 0.5, len = 1, dec = 5) { const f = hz(m); this.tone(at, len, f, f, g, dec); this.tone(at, len * 0.6, f * 2.76, f * 2.76, g * 0.25, dec * 2); return this.tone(at, len * 0.4, f * 5.4, f * 5.4, g * 0.1, dec * 3); }
  knock(at, f = 180, g = 1) { this.tone(at, 0.12, f * 1.5, f, g, 40); this.tone(at, 0.06, f * 3.1, f * 3, g * 0.35, 70); return this.noise(at, 0.03, 2500, 1500, g * 0.5, 120); }
  thud(at, f = 90, g = 1, len = 0.35) { this.tone(at, len, f * 2.2, f * 0.6, g, 4 / len, { curve: 3 }); return this.noise(at, len * 0.6, 900, 150, g * 0.8, 8 / len, 'lo'); }
  arp(at, notes, gap, g = 0.4, len = 0.8) { notes.forEach((m, i) => this.bell(at + i * gap, m, g, len)); return this; }
  out(g = 0.8, wet = 0.15) {
    let b = this.b;
    if (wet) {
      const o = new Float32Array(b.length + SR * 0.5); o.set(b); const r = new Float32Array(o.length);
      for (const d of [839, 1069, 1277, 1499]) { const c = new Float32Array(d); let k = 0, l = 0; for (let i = 0; i < o.length; i++) { const y = c[k]; l += (y - l) * 0.4; c[k] = o[i] + l * 0.74; r[i] += y * 0.25; k = (k + 1) % d; } }
      for (let i = 0; i < o.length; i++) o[i] += r[i] * wet; b = o;
    }
    let m = 1e-6; for (const v of b) m = Math.max(m, Math.abs(v));
    for (let i = 0; i < b.length; i++) b[i] *= g / m;
    for (let i = 0; i < 300 && i < b.length; i++) b[b.length - 1 - i] *= i / 300;
    return b;
  }
}
const X = len => new Mix(len);

/** One Eridian tone: breathy, organ-like, with a slight scoop into pitch. */
export function eridianTone(i, len = 0.5, oct = 0) {
  const f = hz(TONES[i] + 12 * oct), m = X(len + 0.05);
  let ph = 0;
  m.each(0, len, (t, u) => {
    const fr = f * (1 - 0.03 * Math.exp(-t * 30)) * (1 + 0.005 * Math.sin(t * 33));
    ph += fr / SR * TAU;
    const e = Math.min(1, t / 0.035) * Math.min(1, (1 - u) * 4) * (0.75 + 0.25 * Math.exp(-t * 6));
    return (Math.sin(ph) + 0.5 * Math.sin(ph * 2) + 0.28 * Math.sin(ph * 3) + 0.12 * Math.sin(ph * 4.01) + 0.08 * Math.sin(ph * 6)) * e;
  });
  m.noise(0, len, f * 2, f * 2, 0.12, 0, 'bp', 6, { hold: 1 });
  return m.out(0.5, 0.3);
}

export const SFX = {
  ui: () => X(0.12).tone(0, 0.1, hz(84), hz(84), 0.5, 40).knock(0, 600, 0.4).out(0.3, 0.05),
  hover: () => X(0.06).tone(0, 0.05, 1600, 1500, 1, 80).out(0.07, 0),
  back: () => X(0.14).tone(0, 0.12, hz(79), hz(76), 0.5, 35).knock(0, 400, 0.4).out(0.28, 0.05),
  page: () => X(0.25).noise(0, 0.2, 1200, 3200, 1, 0, 'bp', 1.2, { hold: 1.5 }).out(0.14, 0),
  deny: () => X(0.25).tone(0, 0.1, 170, 160, 1, 20, { h: 0.6 }).tone(0.1, 0.12, 140, 130, 1, 20, { h: 0.6 }).out(0.32, 0),
  select: () => X(0.3).knock(0, 700, 0.4).tone(0, 0.25, hz(88), hz(88), 0.5, 18, { h: 0.3 }).out(0.3, 0.1),
  tick: () => X(0.05).tone(0, 0.04, 1400, 1400, 1, 90).out(0.16, 0),
  dial: () => X(0.06).knock(0, 1100, 1).out(0.22, 0),
  step: () => X(0.15).noise(0, 0.12, 800, 300, 1, 30, 'lo').knock(0, 160, 0.5).out(0.3, 0.06),
  float: () => X(0.4).noise(0, 0.35, 300, 900, 1, 0, 'bp', 1.5, { hold: 1.5 }).out(0.2, 0.05),
  clip: () => X(0.2).knock(0, 1500, 0.8).knock(0.05, 1900, 0.6).tone(0, 0.15, 2600, 2600, 0.2, 30, { fm: 2 }).out(0.35, 0.08),
  good: () => X(0.7).bell(0, 81, 0.5, 0.5, 8).bell(0.07, 88, 0.45, 0.6, 7).out(0.4, 0.2),
  perfect: () => X(0.8).arp(0, [81, 84, 88, 93], 0.05, 0.4, 0.6).out(0.42, 0.25),
  bad: () => X(0.4).tone(0, 0.3, 220, 150, 1, 9, { h: 0.7 }).thud(0, 100, 0.6, 0.2).out(0.4, 0.08),
  bump: () => X(0.3).thud(0, 90, 1, 0.25).out(0.45, 0.08),
  pickup: () => X(0.6).arp(0, [76, 83, 88], 0.05, 0.4, 0.5).out(0.38, 0.2),
  place: () => X(0.25).knock(0, 280).knock(0.05, 340, 0.3).out(0.45, 0.1),
  use: () => X(0.3).knock(0, 500, 0.7).tone(0.03, 0.2, 600, 900, 0.4, 15).out(0.35, 0.1),
  look: () => X(0.5).tone(0, 0.4, 500, 1000, 0.5, 0, { hold: 1, h: 0.3 }).tone(0.1, 0.1, 1500, 1500, 0.3, 30).out(0.28, 0.2),
  glow: () => X(0.8).tone(0, 0.7, hz(69), hz(69), 0.6, 4, { h: 0.5, att: 0.05 }).tone(0, 0.7, hz(76), hz(76), 0.4, 4, { att: 0.08 }).out(0.32, 0.3),
  heat: () => X(0.9).noise(0, 0.8, 300, 1400, 1, 3.5, 'lo', 1, { att: 0.06 }).noise(0, 0.7, 2000, 900, 0.4, 4, 'bp', 0.8, { att: 0.05 }).out(0.45, 0.12),
  cool: () => X(0.8).noise(0, 0.7, 3500, 2500, 1, 5, 'hi', 1, { att: 0.03 }).arp(0.05, [96, 93, 91], 0.05, 0.15, 0.4).out(0.3, 0.2),
  ping: () => X(1).tone(0, 0.9, 1250, 1240, 1, 5).tone(0.25, 0.6, 1250, 1240, 0.3, 6).out(0.35, 0.3),
  zap: () => X(0.5).tone(0, 0.4, 900, 2400, 0.7, 7, { fm: 8, vib: 0.08 }).noise(0, 0.3, 3000, 3000, 0.4, 12, 'hi').out(0.38, 0.2),
  thrust: () => X(0.9).noise(0, 0.8, 200, 700, 1.2, 0, 'lo', 1, { hold: 0.8 }).tone(0, 0.8, 70, 90, 0.6, 0, { hold: 1, h: 0.6 }).out(0.45, 0.1),
  pulse: () => X(0.5).tone(0, 0.25, 440, 440, 0.7, 0, { hold: 0.4, h: 0.8 }).noise(0, 0.25, 800, 500, 0.5, 0, 'lo', 1, { hold: 0.5 }).out(0.4, 0.15),
  pulseL: () => X(0.9).tone(0, 0.65, 330, 330, 0.7, 0, { hold: 0.3, h: 0.8 }).noise(0, 0.65, 700, 400, 0.5, 0, 'lo', 1, { hold: 0.4 }).out(0.4, 0.15),
  beat: () => X(0.2).knock(0, 320).tone(0, 0.15, hz(76), hz(76), 0.4, 25).out(0.4, 0.1),
  drop: () => X(0.3).knock(0, 900).knock(0.08, 1100, 0.4).tone(0, 0.2, 2200, 2200, 0.2, 25).out(0.4, 0.1),
  bubble: () => { const m = X(0.8); for (let i = 0; i < 9; i++) { const f = 300 + (rnd() + 1) * 300; m.tone(i * 0.07 + rnd() * 0.02, 0.08, f, f * 1.9, 0.5, 35); } return m.out(0.35, 0.15); },
  door: () => X(0.8).noise(0, 0.5, 2500, 1200, 0.6, 6, 'bp').thud(0.4, 90, 0.8, 0.3).tone(0, 0.45, 120, 180, 0.4, 0, { hold: 1, h: 0.8 }).out(0.45, 0.15),
  undo: () => X(0.3).tone(0, 0.2, 700, 400, 0.6, 12).out(0.28, 0.1),
  hint: () => X(0.8).arp(0, [79, 86], 0.1, 0.4, 0.6).out(0.3, 0.25),
  learn: () => X(1.4).arp(0, [69, 72, 76, 79, 83], 0.07, 0.4, 1).out(0.4, 0.3),
  win: () => X(1.8).arp(0, [60, 64, 67, 72, 76, 79], 0.08, 0.4, 1.2).tone(0.3, 1.3, hz(48), hz(48), 0.4, 2.5, { h: 0.5, att: 0.05 }).out(0.5, 0.3),
  fail: () => X(1.4).arp(0, [67, 63, 60, 55], 0.16, 0.4, 0.9).out(0.4, 0.3),
  star: () => X(0.6).bell(0, 91, 0.5, 0.5, 9).out(0.3, 0.2),
  lore: () => X(1).bell(0, 84, 0.4, 0.9, 5).bell(0.12, 91, 0.25, 0.8, 6).out(0.22, 0.3),
  chapter: () => X(2.6).tone(0, 2.4, hz(45), hz(45), 0.8, 1.6, { h: 0.6, att: 0.3 }).tone(0.1, 2.3, hz(52), hz(52), 0.5, 1.6, { h: 0.4, att: 0.4 }).bell(0.5, 76, 0.25, 1.8, 2.5).out(0.45, 0.35),
  voice: () => X(0.08).tone(0, 0.07, 300, 280, 1, 40, { h: 0.5 }).out(0.08, 0),
  // story
  memory: () => X(1.8).noise(0, 1.2, 300, 3000, 0.6, 0, 'bp', 3, { hold: 2 }).arp(0.3, [88, 84, 81, 76, 72], 0.09, 0.3, 1.2).tone(0, 1.5, 200, 400, 0.3, 0, { hold: 1, vib: 0.02 }).out(0.4, 0.4),
  sleep: () => X(1.6).tone(0, 1.5, 300, 110, 0.7, 0, { hold: 1, h: 0.3 }).out(0.3, 0.3),
  wake: () => X(1.4).tone(0, 1.2, 150, 320, 0.6, 0, { hold: 1, h: 0.3 }).noise(0, 1.2, 400, 1500, 0.3, 0, 'bp', 2, { hold: 1 }).out(0.28, 0.3),
  servo: () => X(1).tone(0, 0.5, 180, 260, 0.6, 0, { hold: 0.6, h: 1 }).tone(0.45, 0.4, 260, 200, 0.5, 0, { hold: 0.6, h: 1 }).knock(0.85, 600, 0.5).out(0.3, 0.15),
  fall: () => X(0.7).thud(0, 70, 1.2, 0.5).noise(0, 0.3, 900, 200, 0.8, 12, 'lo').out(0.6, 0.15),
  clatter: () => { const m = X(0.9); for (let i = 0; i < 9; i++) { m.knock(i * 0.07 + rnd() * 0.03, 500 + rnd() * 300, 1 - i * 0.09); m.tone(i * 0.07, 0.2, 1800 + rnd() * 600, 1800, 0.15, 20, { fm: 3 }); } return m.out(0.5, 0.15); },
  bell: () => { const m = X(1.6); for (let i = 0; i < 30; i++) m.tone(i * 0.045, 0.2, 1900, 1900, 0.4, 25, { fm: 2 }); return m.out(0.3, 0.2); },
  vent: () => X(2.2).thud(0, 80, 0.6, 0.3).noise(0.1, 2, 2500, 300, 1, 1.8, 'bp', 0.7, { att: 0.1 }).out(0.45, 0.2),
  hiss: () => X(1.3).noise(0, 1.2, 3500, 2800, 1, 2.5, 'hi', 1, { att: 0.05 }).out(0.3, 0.1),
  cutoff: () => X(2).tone(0, 1.8, 110, 30, 1, 1.5, { h: 0.8 }).noise(0, 1.6, 600, 80, 0.8, 2.2, 'lo').out(0.55, 0.2),
  power: () => X(1.6).thud(0, 90, 0.6, 0.2).tone(0.1, 1.4, 40, 110, 1, 0, { hold: 0.8, h: 0.8 }).tone(1.0, 0.15, 880, 880, 0.2, 15).out(0.45, 0.2),
  throw: () => X(0.6).noise(0, 0.5, 400, 1600, 1, 0, 'bp', 1.5, { hold: 1.2 }).out(0.3, 0.1),
  blast: () => X(2).thud(0, 50, 1.3, 1.4).noise(0, 1.9, 3000, 80, 1.6, 2.6, 'lo').noise(0, 0.12, 3000, 2000, 0.6, 25, 'hi').out(0.85, 0.25),
  alarm: () => { const m = X(1.6); for (let i = 0; i < 3; i++) m.tone(i * 0.5, 0.4, 620, 880, 0.8, 0, { hold: 0.4, h: 0.7 }); return m.out(0.35, 0.2); },
  clunk: () => X(0.7).thud(0, 70, 1, 0.4).tone(0, 0.6, 210, 205, 0.4, 8, { fm: 5 }).knock(0.02, 400, 0.6).out(0.6, 0.25),
  knock: () => { const m = X(1.3); for (let i = 0; i < 3; i++) { m.knock(i * 0.38, 140, 1); m.tone(i * 0.38, 0.3, 420, 415, 0.2, 14, { fm: 2 }); } return m.out(0.6, 0.3); },
  tap: () => X(0.6).knock(0, 500, 0.8).knock(0.25, 520, 0.7).out(0.4, 0.2),
  quake: () => X(1.8).noise(0, 1.7, 220, 90, 1.6, 0, 'lo', 1, { hold: 0.8 }).thud(0, 50, 1, 1).tone(0, 1.6, 45, 40, 0.8, 0, { hold: 1, vib: 0.1 }).out(0.7, 0.15),
  groan: () => X(2.2).tone(0, 2, 95, 70, 1, 0, { hold: 1, h: 1, fm: 4, vib: 0.03 }).tone(0.3, 1.6, 143, 120, 0.5, 0, { hold: 1, fm: 6 }).out(0.5, 0.3),
  crack: () => { const m = X(1).noise(0, 0.15, 3500, 1500, 1.4, 30, 'hi').thud(0, 100, 1, 0.4); for (let i = 0; i < 12; i++) { const f = 2500 + rnd() * 1500; m.tone((rnd() + 1) * 0.25, 0.2, f, f, 0.25, 25); } return m.out(0.65, 0.2); },
  slap: () => X(0.3).noise(0, 0.12, 2200, 1200, 1.5, 45, 'bp', 0.8).thud(0, 160, 0.5, 0.12).out(0.55, 0.15),
  thump: () => X(0.6).thud(0, 75, 1.2, 0.45).knock(0, 200, 0.6).out(0.65, 0.2),
  bang: () => { const m = X(1.4); for (let i = 0; i < 3; i++) { m.thud(i * 0.35, 110, 0.8, 0.3); m.tone(i * 0.35, 0.5, 310, 305, 0.5, 9, { fm: 6 }); } return m.out(0.6, 0.25); },
  static: () => { const m = X(1.2).noise(0, 1.1, 2500, 2200, 1, 0, 'bp', 0.6, { hold: 0.3 }); for (let i = 0; i < 25; i++) m.noise((rnd() + 1) * 0.5, 0.02, 3000, 3000, 2, 100, 'hi'); return m.out(0.25, 0); },
  chords: () => { const m = X(2.2); for (let i = 0; i < 16; i++) { const f = hz(TONES[i * 7 % 6] + 12 * (i % 2)); m.tone(i * 0.07, 0.8, f, f, 0.4, 0, { hold: 1, h: 0.5 }); } return m.out(0.45, 0.35); },
};

/** Seamless ambience beds. */
export const AMB = {
  wind: () => bed(6, 400, 'bp', 1.5, 0.7),
  fire: () => bed(4, 500, 'lo', 0.8, 0.4, 14),
  sea: () => bed(8, 700, 'lo', 0.7, 0.9),
  room: () => bed(6, 300, 'lo', 0.7, 0.2),
  air: () => { const o = bed(4, 500, 'lo', 0.7, 0.15); for (let i = 0; i < o.length; i++) { const t = i / SR; o[i] = o[i] * 0.6 + Math.sin(t * TAU * 60) * 0.12 + Math.sin(t * TAU * 120.25) * 0.06; } return o; },
  hum: () => { const m = X(4); m.each(0, 4, t => Math.sin(t * TAU * 55) * 0.5 + Math.sin(t * TAU * 110.25) * 0.25 + Math.sin(t * TAU * 165) * 0.1 * (1 + Math.sin(t * TAU / 4))); return m.out(0.5, 0); },
  engine: () => bed(4, 140, 'lo', 1, 0.2),
  crowd: () => bed(6, 600, 'bp', 2, 0.5, 0, 9),
  thrum: () => { const m = X(8); m.each(0, 8, t => { let v = 0; for (let i = 0; i < 6; i++) v += Math.sin(t * TAU * Math.round(hz(TONES[i] - 12) * 8) / 8) * (0.5 + 0.5 * Math.sin(t * TAU / 8 * (1 + i % 3) + i * 2)); return v; }); return m.out(0.4, 0); },
};
function bed(len, f, mode, q, swell, drops = 0, voices = 1) {
  const m = X(len + 0.5);
  for (let v = 0; v < voices; v++) {
    let lo = 0, bp = 0; const ph = v * 1.7;
    m.each(0, len + 0.5, t => {
      const w = 0.5 + 0.5 * Math.sin(t * TAU / len * (voices > 1 ? 3 + v : 1) + ph), F = 2 * Math.sin(Math.PI * Math.min(3800, f * (0.7 + 0.6 * w) * (1 + v * 0.08)) / SR);
      lo += F * bp; const hi = rnd() - lo - bp / q; bp += F * hi;
      return (mode === 'lo' ? lo : bp) * (1 - swell + swell * w);
    });
  }
  for (let i = 0; i < drops * len; i++) m.noise((rnd() + 1) / 2 * len, 0.015, 2500 + rnd() * 1000, 2000, 0.5, 200, 'hi');
  const n = len * SR, x = SR / 2, o = m.b.slice(0, n);
  for (let i = 0; i < x; i++) { const k = i / x; o[i] = m.b[i] * k + m.b[n + i] * (1 - k); }
  let mx = 1e-6; for (const v of o) mx = Math.max(mx, Math.abs(v));
  for (let i = 0; i < n; i++) o[i] *= 0.6 / mx;
  return o;
}
