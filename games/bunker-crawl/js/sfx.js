// Sound effects, synthesised into mono buffers. Pure functions so the same
// sounds can be rendered offline.
import { rng } from './util.js';

export const SFX_RATE = 32000;
const SR = SFX_RATE, TAU = Math.PI * 2;
export const semis = n => 2 ** (n / 12);
const hz = m => 440 * 2 ** ((m - 69) / 12);
// D minor pentatonic, the key of the score.
export const LADDER = [0, 3, 5, 7, 10, 12, 15, 17];

class Buf {
  constructor(dur, seed = 1) { this.d = new Float32Array(Math.ceil(dur * SR)); const r = rng(seed * 977 + 13); this.r = () => r() * 2 - 1; this.u = r; }
  // Add a voice: fn(t, u) -> sample
  add(at, dur, g, fn) {
    const o = Math.floor(at * SR), n = Math.min(Math.floor(dur * SR), this.d.length - o);
    for (let i = 0; i < n; i++) this.d[o + i] += fn(i / SR, i / n) * g;
    return this;
  }
  // Pitched sweep f0 -> f1 with exponential decay.
  tone(at, dur, f0, f1, g = 1, o = {}) {
    let ph = 0; const dec = o.dec ?? 5, att = o.att ?? 0.002, sw = o.sw ?? 1, wave = o.wave || 'sin';
    return this.add(at, dur, g, (t, u) => {
      const f = f0 * (f1 / f0) ** Math.min(1, u / sw); ph += f / SR;
      const p = ph % 1;
      let s = wave === 'sin' ? Math.sin(ph * TAU + (o.fm ? Math.sin(ph * TAU * o.fm) * (o.fmi ?? 1) * (1 - u) : 0)) : wave === 'saw' ? p * 2 - 1 : wave === 'sq' ? (p < 0.5 ? 0.7 : -0.7) : 1 - 4 * Math.abs(p - 0.5);
      return s * Math.min(1, t / att) * (o.hold ? Math.min(1, (1 - u) * 4) : Math.exp(-dec * u));
    });
  }
  // Filtered noise. mode: lp, bp, hp. f may be [from, to].
  noise(at, dur, f, g = 1, o = {}) {
    const [f0, f1] = Array.isArray(f) ? f : [f, f], q = 1 / (o.q ?? 1), mode = o.mode || 'bp', dec = o.dec ?? 5, att = o.att ?? 0.002;
    let lp = 0, bp = 0;
    return this.add(at, dur, g, (t, u) => {
      const fr = f0 * (f1 / f0) ** u, k = Math.min(1.1, 2 * Math.sin(Math.PI * Math.min(fr, 6000) / SR));
      const x = this.r(); lp += k * bp; const hp = x - lp - bp * q; bp += k * hp;
      const s = mode === 'lp' ? lp : mode === 'hp' ? hp : bp;
      const e = o.swell ? Math.sin(Math.PI * u ** (o.swell)) ** 1.5 : Math.min(1, t / att) * (o.hold ? Math.min(1, (1 - u) * 5) : Math.exp(-dec * u));
      return s * e * (o.am ? 0.5 + 0.5 * Math.sin(t * TAU * o.am) : 1);
    });
  }
  bell(at, m, g = 0.5, dur = 0.6) { const f = hz(m); this.tone(at, dur, f, f, g, { dec: 6, fm: 3.5, fmi: 0.8 }); return this.tone(at, dur * 0.5, f * 2, f * 2, g * 0.25, { dec: 8 }); }
  pluck(at, m, g = 0.5, dur = 0.4) { const f = hz(m); this.tone(at, dur, f, f, g, { wave: 'tri', dec: 7 }); return this.tone(at, dur * 0.4, f * 2, f * 2, g * 0.3, { dec: 9 }); }
  // Brass-ish stab: detuned saws through a closing lowpass.
  brass(at, m, dur, g = 0.4) {
    const f = hz(m); let a = 0, b = 0.3, lp = 0;
    return this.add(at, dur, g, (t, u) => { a = (a + f / SR) % 1; b = (b + f * 1.006 / SR) % 1; const k = 0.04 + 0.2 * Math.exp(-t * 6); lp += (a + b - 1 - lp) * k; return lp * Math.min(1, t / 0.03) * Math.min(1, (1 - u) * 3); });
  }
  thud(at, f = 120, g = 1, dur = 0.25) { return this.tone(at, dur, f, f * 0.35, g, { dec: 6, sw: 0.5 }); }
  drive(k) { for (let i = 0; i < this.d.length; i++) this.d[i] = Math.tanh(this.d[i] * k); return this; }
  echo(t = 0.09, fb = 0.3) { const n = Math.floor(t * SR); for (let i = n; i < this.d.length; i++) this.d[i] += this.d[i - n] * fb; return this; }
}
const mk = (dur, seed, fn) => { const b = new Buf(dur, seed); fn(b); return b.d; };

// name: [peak level, builder]
const D = {};
const def = (n, lvl, dur, fn, vars = 1) => { for (let i = 0; i < vars; i++) D[vars > 1 ? n + i : n] = [lvl, () => mk(dur, i + n.length * 7, (b, k = 1 + (i - (vars - 1) / 2) * 0.09) => fn(b, k, i))]; };

// ---- interface ----
def('click', 0.35, 0.08, b => { b.tone(0, 0.06, 900, 600, 1, { dec: 8 }); b.noise(0, 0.02, 3000, 0.5); });
def('back', 0.3, 0.1, b => b.tone(0, 0.09, 600, 380, 1, { dec: 7 }));
def('confirm', 0.45, 0.5, b => { b.pluck(0, 62, 1); b.pluck(0.07, 69, 1); });
def('refuse', 0.3, 0.14, b => { b.tone(0, 0.06, 150, 140, 1, { wave: 'sq', dec: 4 }); b.tone(0.07, 0.07, 130, 120, 1, { wave: 'sq', dec: 5 }); });
def('equip', 0.5, 0.3, b => { b.noise(0, 0.12, [800, 2500], 0.8, { swell: 0.6 }); b.tone(0.08, 0.2, 1400, 1380, 0.5, { fm: 2.76, fmi: 2, dec: 9 }); b.thud(0.08, 200, 0.6, 0.1); });
def('craft', 0.55, 0.7, b => { for (const t of [0, 0.16]) { b.tone(t, 0.5, 1250, 1250, 0.6, { fm: 2.41, fmi: 3, dec: 8 }); b.tone(t, 0.3, 1870, 1870, 0.3, { dec: 9 }); b.noise(t, 0.05, 4000, 0.8); } b.echo(0.07, 0.25); });
def('learn', 0.45, 0.7, b => { [62, 69, 74].forEach((m, i) => b.bell(i * 0.06, m + 12, 0.6, 0.5)); });
def('buy', 0.45, 0.5, b => { b.bell(0, 88, 0.6, 0.3); b.bell(0.08, 93, 0.6, 0.4); b.noise(0, 0.05, 5000, 0.4); });
def('page', 0.3, 0.25, b => b.noise(0, 0.22, [1500, 4000], 1, { swell: 0.7, q: 0.8 }));

// ---- player ----
def('swing', 0.4, 0.2, (b, k) => b.noise(0, 0.18, [500 * k, 2200 * k], 1, { swell: 0.5, q: 1.4 }), 3);
def('hit', 0.6, 0.22, (b, k) => { b.thud(0, 170 * k, 1, 0.16); b.noise(0, 0.08, 1800 * k, 1, { dec: 7 }); b.noise(0, 0.15, 500, 0.8, { mode: 'lp', dec: 6 }); b.drive(2); }, 4);
def('heavy', 0.8, 0.45, (b, k) => { b.thud(0, 130 * k, 1.2, 0.4); b.noise(0, 0.2, [2500, 300], 1, { dec: 5 }); b.tone(0, 0.3, 420 * k, 400, 0.25, { fm: 1.41, fmi: 3, dec: 8 }); b.drive(2.5); }, 2);
def('crit', 0.4, 0.3, b => { b.tone(0, 0.28, 2200, 2100, 0.6, { fm: 1.5, fmi: 2, dec: 8 }); b.noise(0, 0.06, 5000, 1, { mode: 'hp' }); });
def('block', 0.45, 0.35, b => { b.tone(0, 0.33, 620, 610, 1, { fm: 2.76, fmi: 4, dec: 8 }); b.noise(0, 0.04, 3000, 1); });
def('shoot', 0.35, 0.12, (b, k) => { b.noise(0, 0.08, [3500 * k, 1200], 1, { dec: 8 }); b.tone(0, 0.08, 300 * k, 90, 0.8, { dec: 8 }); }, 3);
def('throw', 0.3, 0.16, b => b.noise(0, 0.15, [900, 2600], 1, { swell: 0.6, q: 2 }));
def('chord', 0.4, 0.4, (b, k, i) => { const r = [50, 53, 57][i]; for (const s of [0, 7, 12]) b.tone(0, 0.38, hz(r + s), hz(r + s), 0.5, { wave: 'saw', dec: 6 }); b.drive(3); }, 3);
def('dodge', 0.4, 0.3, b => { b.noise(0, 0.28, [400, 1400], 1, { swell: 0.5, q: 1 }); b.thud(0.2, 110, 0.4, 0.1); });
def('perfect', 0.5, 0.8, b => { b.tone(0, 0.5, 1800, 300, 0.5, { dec: 4 }); b.bell(0.02, 86, 0.7, 0.7); b.bell(0.08, 93, 0.5, 0.6); });
def('flask', 0.45, 0.6, b => { for (let i = 0; i < 3; i++) b.tone(i * 0.1, 0.08, 300 + i * 60, 600 + i * 80, 1, { dec: 5 }); b.bell(0.25, 81, 0.4, 0.35); });
def('heal', 0.35, 0.5, b => { b.bell(0, 74, 0.6, 0.4); b.bell(0.07, 81, 0.5, 0.4); });
def('hurt', 0.7, 0.3, (b, k) => { b.thud(0, 140 * k, 1.2, 0.25); b.noise(0, 0.12, 900, 1); b.tone(0.01, 0.18, 190 * k, 120, 0.5, { wave: 'saw', dec: 5 }); b.drive(2); }, 2);
def('absorb', 0.35, 0.2, b => b.tone(0, 0.18, 500, 700, 1, { fm: 2, fmi: 1.5, dec: 6 }));
def('step', 0.12, 0.08, (b, k) => { b.noise(0, 0.07, 700 * k, 1, { mode: 'lp', dec: 8 }); b.noise(0.01, 0.04, 2500, 0.2, { dec: 8 }); }, 3);
def('down', 0.8, 1.8, b => { b.thud(0, 110, 1.5, 0.8); [50, 49, 45].forEach((m, i) => b.brass(0.1 + i * 0.3, m, 1.0, 0.6)); b.echo(0.13, 0.35); });

// ---- skills ----
def('fire', 0.6, 0.7, b => { b.noise(0, 0.65, [300, 1500], 1, { swell: 0.4, q: 0.7 }); b.noise(0, 0.6, 400, 1, { mode: 'lp', dec: 4 }); for (let i = 0; i < 8; i++) b.noise(b.u() * 0.5, 0.015, 4000, 0.6); });
def('boom', 0.85, 1.1, (b, k) => { b.thud(0, 110 * k, 1.5, 0.7); b.noise(0, 1.0, [3000, 120], 1.5, { mode: 'lp', dec: 5 }); b.noise(0, 0.1, 3000, 0.6); b.drive(2.5); }, 2);
def('pop', 0.4, 0.35, b => { b.thud(0, 160, 1, 0.2); b.noise(0, 0.3, [2500, 300], 1, { mode: 'lp', dec: 6 }); for (let i = 0; i < 4; i++) b.tone(i * 0.02, 0.1, 3000 + i * 700, 3000 + i * 700, 0.2, { dec: 9 }); });
def('zap', 0.45, 0.3, (b, k) => { b.noise(0, 0.28, 3500, 1, { am: 70 * k, dec: 5 }); b.tone(0, 0.25, 1800 * k, 200, 0.5, { wave: 'saw', fm: 0, dec: 5 }); b.tone(0, 0.25, 90, 70, 0.6, { wave: 'sq', dec: 5 }); b.drive(2); }, 2);
def('frost', 0.5, 0.7, b => { b.noise(0, 0.5, [5000, 2000], 0.8, { mode: 'hp', dec: 5 }); for (let i = 0; i < 9; i++) { const f = 2000 + b.u() * 3500; b.tone(b.u() * 0.25, 0.35, f, f, 0.3, { dec: 8 }); } b.thud(0, 200, 0.5, 0.15); });
def('toxic', 0.45, 0.6, b => { b.noise(0, 0.5, [1200, 400], 0.8, { dec: 5, q: 2 }); for (let i = 0; i < 6; i++) { const f = 150 + b.u() * 250; b.tone(b.u() * 0.4, 0.1, f, f * 2.2, 0.7, { dec: 5 }); } });
def('sonic', 0.6, 0.8, b => { b.tone(0, 0.75, 110, 40, 1.2, { dec: 4 }); for (const s of [0, 7, 12, 15]) b.tone(0, 0.6, hz(50 + s), hz(50 + s) * 0.98, 0.35, { wave: 'saw', dec: 5 }); b.drive(2.5); b.echo(0.11, 0.3); });
def('slam', 0.85, 0.9, b => { b.thud(0, 95, 1.6, 0.7); b.noise(0, 0.8, [1500, 100], 1.4, { mode: 'lp', dec: 5 }); for (let i = 0; i < 10; i++) b.noise(0.1 + b.u() * 0.5, 0.04, 1500 + b.u() * 2000, 0.3); b.drive(2.5); });
def('dash', 0.5, 0.4, b => { b.noise(0, 0.38, [300, 3000], 1, { swell: 0.4, q: 1.2 }); b.tone(0, 0.3, 200, 500, 0.3, { dec: 4 }); });
def('rattle', 0.5, 0.5, b => { for (let i = 0; i < 14; i++) b.tone(i * 0.03, 0.08, 900 + b.u() * 900, 1000, 0.4, { fm: 2.3, fmi: 3, dec: 8 }); b.noise(0, 0.45, 600, 0.8, { swell: 0.5 }); });
def('buff', 0.45, 0.8, b => { b.tone(0, 0.6, 220, 440, 0.5, { att: 0.1, dec: 3, fm: 2, fmi: 1 }); [62, 66, 69, 74].forEach((m, i) => b.bell(i * 0.05, m + 12, 0.4, 0.5)); });
def('summon', 0.4, 0.5, b => { b.noise(0, 0.4, [600, 2400], 0.8, { swell: 0.6 }); b.tone(0.05, 0.35, 300, 600, 0.6, { dec: 5, wave: 'tri' }); });
def('flap', 0.4, 0.5, b => { b.noise(0, 0.48, 900, 1, { am: 16, dec: 3 }); b.tone(0.05, 0.3, 420, 380, 0.5, { att: 0.05, dec: 3, fm: 0.05, fmi: 2 }); });
def('honk', 0.55, 0.6, b => { for (const [t, f] of [[0, 380], [0.22, 420], [0.1, 330]]) b.tone(t, 0.2, f, f * 0.9, 0.6, { wave: 'saw', att: 0.02, dec: 3 }); b.drive(3); });
def('build', 0.4, 0.35, b => { for (let i = 0; i < 3; i++) { b.tone(i * 0.08, 0.1, 700 + i * 200, 700, 0.6, { fm: 2.7, fmi: 3, dec: 8 }); b.thud(i * 0.08, 220, 0.5, 0.08); } });
def('chan', 0.4, 1.4, b => b.noise(0, 1.38, [500, 900], 1, { mode: 'lp', att: 0.08, hold: 1, am: 9 }));
def('solo', 0.4, 1.5, b => { for (let i = 0; i < 14; i++) { const m = 62 + LADDER[(i * 3 + (i >> 2)) % 8]; b.tone(i * 0.1, 0.14, hz(m), hz(m), 0.6, { wave: 'saw', dec: 3 }); } b.drive(3); });
def('whirl', 0.4, 1.5, b => b.noise(0, 1.48, 800, 1, { att: 0.05, hold: 1, am: 7, q: 1.5 }));

// ---- foes ----
def('kill', 0.5, 0.4, (b, k) => { b.thud(0, 120 * k, 1, 0.3); b.noise(0, 0.25, [1500, 200], 0.9, { mode: 'lp', dec: 6 }); b.tone(0.02, 0.22, 260 * k, 110, 0.35, { wave: 'saw', dec: 5 }); }, 3);
def('wreck', 0.5, 0.6, (b, k) => { b.tone(0, 0.4, 1200 * k, 80, 0.5, { wave: 'sq', dec: 4 }); b.noise(0, 0.4, 2500, 0.8, { dec: 6 }); for (let i = 0; i < 5; i++) b.tone(b.u() * 0.3, 0.15, 500 + b.u() * 1500, 600, 0.3, { fm: 2.7, fmi: 3, dec: 8 }); }, 2);
def('warn', 0.4, 0.5, b => { b.tone(0, 0.48, 180, 420, 0.6, { wave: 'tri', att: 0.3, hold: 1 }); b.noise(0, 0.48, [400, 2000], 0.5, { swell: 2 }); });
def('grunt', 0.25, 0.18, (b, k) => b.tone(0, 0.16, 140 * k, 170 * k, 1, { wave: 'saw', att: 0.03, dec: 4, fm: 0.5, fmi: 1 }), 2);
def('foeshot', 0.3, 0.18, b => { b.tone(0, 0.16, 1100, 250, 0.8, { wave: 'sq', dec: 6 }); b.noise(0, 0.08, 2500, 0.6); });
def('spawn', 0.35, 0.5, b => { b.noise(0, 0.45, [200, 1200], 1, { swell: 1.5 }); b.tone(0, 0.4, 80, 160, 0.6, { att: 0.2, dec: 3 }); });
def('boss', 0.85, 2.4, b => { b.thud(0, 80, 1.5, 1.2); for (const m of [38, 45, 50, 51]) b.brass(0.05, m, 2.0, 0.5); b.noise(0, 1.5, [2000, 100], 0.6, { mode: 'lp', dec: 4 }); b.drive(1.5); b.echo(0.17, 0.35); });
def('roar', 0.6, 1.0, b => { b.tone(0, 0.9, 90, 60, 1, { wave: 'saw', att: 0.08, dec: 3 }); b.tone(0, 0.9, 93, 58, 1, { wave: 'saw', att: 0.08, dec: 3 }); b.noise(0, 0.9, [900, 300], 1.2, { att: 0.08, dec: 3, am: 30 }); b.drive(3); });

// ---- rewards ----
def('coin', 0.25, 0.25, b => { b.bell(0, 86, 1, 0.22); b.bell(0.04, 93, 0.6, 0.18); });
def('loot', 0.4, 0.3, b => { b.thud(0, 240, 0.6, 0.1); b.pluck(0.02, 74, 0.8, 0.25); b.noise(0, 0.08, 1500, 0.4); });
def('rare', 0.5, 1.0, b => { [74, 78, 81, 86].forEach((m, i) => b.bell(i * 0.06, m, 0.6, 0.7)); b.echo(0.12, 0.3); });
def('legend', 0.75, 2.2, b => { b.thud(0, 100, 1.2, 0.8); for (const m of [50, 57, 62, 66]) b.brass(0, m, 1.6, 0.4); [74, 78, 81, 86, 90, 93].forEach((m, i) => b.bell(0.1 + i * 0.07, m, 0.5, 1.2)); b.echo(0.15, 0.35); });
def('chest', 0.5, 0.7, b => { b.tone(0, 0.2, 120, 180, 0.5, { wave: 'saw', dec: 3, fm: 0.3, fmi: 2 }); b.thud(0.18, 150, 1, 0.2); for (let i = 0; i < 6; i++) b.bell(0.2 + i * 0.05, 86 + LADDER[i % 5], 0.3, 0.25); });
def('shrine', 0.5, 1.4, b => { [62, 69, 74, 77, 81].forEach((m, i) => b.bell(i * 0.08, m, 0.5, 1)); b.tone(0, 1.2, 147, 147, 0.5, { att: 0.2, dec: 3 }); b.echo(0.14, 0.3); });
def('levelup', 0.7, 1.8, b => { [[62, 0], [69, 0.1], [74, 0.2], [78, 0.3]].forEach(([m, t]) => { b.brass(t, m - 12, t > 0.25 ? 1.3 : 0.3, 0.5); b.bell(t, m + 12, 0.5, 1); }); b.brass(0.3, 50, 1.3, 0.5); b.echo(0.13, 0.3); });
def('rampage', 0.8, 1.5, b => { b.thud(0, 100, 1.5, 0.8); b.noise(0, 1.2, [300, 3000], 0.8, { swell: 0.5 }); for (const m of [38, 45, 50, 57]) b.brass(0, m, 1.3, 0.5); b.drive(2); });
def('ready', 0.4, 0.5, b => { b.bell(0, 81, 0.7, 0.4); b.bell(0.1, 86, 0.7, 0.4); });
def('streak', 0.45, 0.6, b => { [74, 77, 81].forEach((m, i) => b.pluck(i * 0.06, m, 0.8, 0.4)); });
def('chain', 0.25, 0.25, b => b.pluck(0, 74, 1, 0.24));
def('lift', 0.55, 1.6, b => { b.bell(0, 74, 0.8, 1.2); b.bell(0.35, 70, 0.8, 1.2); b.noise(0.3, 1.2, 200, 0.8, { mode: 'lp', swell: 1 }); b.echo(0.16, 0.3); });
def('locked', 0.4, 0.35, b => { b.tone(0, 0.3, 110, 110, 1, { wave: 'sq', hold: 1 }); b.tone(0, 0.3, 116, 116, 1, { wave: 'sq', hold: 1 }); });
def('victory', 0.75, 2.6, b => { [[62, 0, 0.2], [62, 0.15, 0.2], [65, 0.3, 0.3], [69, 0.55, 0.3], [74, 0.8, 1.6]].forEach(([m, t, d]) => { b.brass(t, m - 12, d, 0.6); b.brass(t, m, d, 0.3); }); for (const m of [38, 50, 54, 57]) b.brass(0.8, m, 1.6, 0.4); b.thud(0.8, 90, 1.2, 0.8); b.echo(0.15, 0.3); });
def('heart', 0.5, 0.5, b => { b.thud(0, 70, 1, 0.18); b.thud(0.22, 60, 0.7, 0.18); });
def('ping', 0.35, 0.4, b => { b.tone(0, 0.35, hz(81), hz(81), 1, { dec: 6 }); b.tone(0.08, 0.3, hz(86), hz(86), 0.7, { dec: 6 }); });

export const SFX = D;
export function build(name) {
  const [lvl, fn] = D[name], d = fn();
  let p = 1e-6; for (const v of d) p = Math.max(p, Math.abs(v));
  const g = lvl / p, f = Math.min(300, d.length);
  for (let i = 0; i < d.length; i++) d[i] *= g;
  for (let i = 0; i < f; i++) d[d.length - 1 - i] *= i / f;
  return d;
}

const EL_SFX = { fire: 'fire', shock: 'zap0', frost: 'frost', toxic: 'toxic', sonic: 'sonic', phys: 'slam' };

// Simulation event -> [[sound, gain, rate, delay], ...]
export function cues(e, R = Math.random) {
  const v = (n, k) => n + Math.floor(R() * k), w = () => 0.93 + R() * 0.14, el = EL_SFX[e.el] || 'slam';
  switch (e.type) {
    case 'cast':
      if (e.basic) {
        if (e.kind === 'arc') return [[v('swing', 3), 1, w()]];
        if (e.id === 'c0') return [[v('shoot', 3), 0.8, w()]];
        if (e.id === 'b0') return [['chord' + (e.combo % 3), 0.7, 1]];
        return [['throw', 1, w()]];
      }
      if (e.id === 'k1') return [['rattle', 1, 1], ['dash', 0.7, 0.8]];
      if (e.id === 'w4') return [['honk', 1, 1]];
      if (e.kind === 'dash' || e.kind === 'leap') return [['dash', 1, w()]];
      if (e.kind === 'bolt') return e.id === 'c5' ? [['shoot0', 1, 0.7], ['shoot1', 1, 0.8, 0.04]] : [['dash', 0.8, 1.4]];
      if (e.kind === 'lob' || e.kind === 'trap') return [['throw', 1.2, 0.8]];
      if (e.kind === 'zone') return [[e.el === 'phys' ? 'rattle' : el, 0.9, w()]];
      if (e.kind === 'rain') return [['summon', 1, 0.7]];
      if (e.kind === 'orbit') return [['whirl', 0.6, 1.5], [el === 'slam' ? 'block' : el, 0.5, 1.2]];
      if (e.kind === 'arc') return [['swing0', 1.3, 0.7]];
      return [];
    case 'channel': return e.kind === 'whirl' ? [['whirl', 1, 1], ['whirl', 0.8, 1, 1.4]] : e.kind === 'beam' ? [['solo', 1, 1]] : [['chan', 1.2, 1], [el, 0.7, 0.8]];
    case 'swing': return e.ally ? [['swing1', 0.3, 1.1]] : e.id === 'k6' ? [['slam', 1, 1]] : [];
    case 'hit': {
      if (e.dot) return [];
      if (!e.mine) return R() < 0.3 ? [[v('hit', 4), 0.25, 1.2]] : [];
      const out = [[e.blocked ? 'block' : e.heavy ? v('heavy', 2) : v('hit', 4), e.heavy ? 0.9 : 0.7, w()]];
      if (e.crit) out.push(['crit', 0.8, w()]);
      return out;
    }
    case 'kill': return e.boss ? [] : [[e.mech ? v('wreck', 2) : v('kill', 3), e.elite ? 1.3 : 0.8, e.elite ? 0.75 : w()], ...(e.elite ? [['heavy0', 1, 0.7]] : [])];
    case 'dodge': return [['dodge', 1, w()]];
    case 'perfect': return [['perfect', 1, 1]];
    case 'refuse': return e.a === 'use' ? [] : [['refuse', 0.8, 1]];
    case 'flask': return [['flask', 1, 1]];
    case 'heal': return [['heal', 0.8, 1]];
    case 'hurt': return e.dot ? [] : [[v('hurt', 2), e.heavy ? 1.1 : 0.8, w()]];
    case 'absorb': return [['absorb', 0.8, w()]];
    case 'evade': return [['swing2', 0.6, 1.5]];
    case 'down': return [['down', 1, 1]];
    case 'revive': case 'allyup': return [['heal', 1, 0.8], ['buff', 0.6, 1]];
    case 'allydown': return [['hurt0', 0.8, 0.7]];
    case 'slam': return [['slam', 1, w()]];
    case 'nova': return [[el, e.ally ? 0.35 : 1, w()]];
    case 'boom': return e.small ? [['pop', 0.8, w()]] : [[v('boom', 2), e.big ? 1.1 : 0.7, w()], ...(e.el !== 'fire' && e.el !== 'phys' ? [[el, 0.6, 1]] : [])];
    case 'strike': return e.fx === 'birds' ? [['flap', 0.5, w()]] : e.fx === 'cases' ? [['heavy1', 0.6, w()]] : e.big ? [['boom0', 1.2, 0.8]] : [[e.el === 'shock' ? v('zap', 2) : 'pop', 0.8, 0.8 * w()]];
    case 'zap': return [[v('zap', 2), 0.8, w()]];
    case 'summon': return [[e.kind === 'pigeon' ? 'flap' : e.kind === 'raccoon' ? 'summon' : 'build', 0.8, w()]];
    case 'mshoot': return [['shoot2', 0.25, 1.3]];
    case 'buff': return [[e.id === 'b3' ? 'chord0' : 'buff', 1, 1], ...(e.id === 'b3' ? [['buff', 0.8, 1]] : [])];
    case 'status': return e.k === 'freeze' ? [['frost', 0.4, 1.3]] : [];
    case 'windup': return e.heavy ? [['warn', e.boss ? 1.2 : 0.8, e.boss ? 0.7 : 1]] : R() < 0.35 ? [[v('grunt', 2), 0.8, w()]] : [];
    case 'blast': return e.fx === 'swipe' ? [['swing1', 0.5, 0.8]] : [[e.fx === 'slam' || e.fx === 'ring' || e.fx === 'sweep' ? 'slam' : e.fx === 'boom' ? 'boom1' : el, 0.7, 0.9 * w()]];
    case 'rush': return [['dash', 0.7, 0.7]];
    case 'foeshoot': return [['foeshot', e.big ? 1.5 : 0.8, e.big ? 0.5 : w()]];
    case 'spawn': case 'blink': return [['spawn', 0.7, w()]];
    case 'foeheal': return [['heal', 0.5, 0.7]];
    case 'boss': return [['boss', 1, 1]];
    case 'phase': return [['roar', 1, 1]];
    case 'bossdead': return [['boom0', 1.2, 0.7], ['boom1', 1, 0.8, 0.4], ['boom0', 1, 0.6, 0.8], ['victory', 1, 1, 1.3]];
    case 'levelup': return [['levelup', 1, 1]];
    case 'rampage': return [['rampage', 1, 1]];
    case 'rampageReady': return [['ready', 1, 1]];
    case 'streak': return [['streak', 1, 1]];
    case 'chain': return [['chain', 1, semis(LADDER[Math.min(LADDER.length - 1, e.n + 1)])]];
    case 'proc': return [['chain', 0.8, 1.5]];
    case 'drop': return e.r >= 4 ? [['legend', 1, 1]] : e.r === 3 ? [['rare', 1, 1]] : e.r === 2 ? [['loot', 0.8, 1.2]] : [];
    case 'pickup':
      if (e.k === 'scrip' || e.k === 'cache') return [['coin', 0.8, semis(LADDER[Math.min(LADDER.length - 1, e.streak || 0)])]];
      if (e.k === 'orb') return [['heal', 0.6, 1.2]];
      if (e.k === 'gem' || e.k === 'gilt') return [['ready', 0.7, 1.2]];
      return [['loot', e.k === 'scrap' || e.salvaged ? 0.5 : 1, e.k === 'scrap' ? 0.8 : w()]];
    case 'full': return [['refuse', 1, 0.8]];
    case 'chest': return [['chest', 1, 1 - e.tier * 0.1]];
    case 'shrine': return [['shrine', 1, 1]];
    case 'note': return [['page', 1.3, 1]];
    case 'implant': return [['rare', 1, 0.8, 2.5]];
    case 'cleared': return [['lift', 1, 1, 0.4]];
    case 'locked': return [['locked', 0.8, 1]];
    case 'descend': case 'lift': return [['lift', 0.8, 0.8]];
    case 'rally': return [['buff', 1, 0.8], ['streak', 1, 0.75]];
    case 'emote': case 'crew': return [['ping', 0.8, 1]];
    default: return [];
  }
}

// Captions for sounds that carry information.
export function caption(e) {
  switch (e.type) {
    case 'windup': return e.heavy ? (e.boss ? 'Boss winds up' : 'Heavy attack incoming') : '';
    case 'boss': return 'Ominous brass';
    case 'phase': return 'Boss roars';
    case 'drop': return e.r >= 4 ? 'Legendary chime' : e.r === 3 ? 'Rare chime' : '';
    case 'cleared': return 'Lift chimes';
    case 'boom': return e.big ? 'Explosion' : '';
    case 'rampageReady': return 'Rampage ready';
    case 'spawn': return 'Foes arrive';
    case 'levelup': return 'Fanfare';
    default: return '';
  }
}
