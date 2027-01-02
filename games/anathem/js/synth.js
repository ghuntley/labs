// Every sound effect, synthesized to mono PCM. No audio files.
import { rng } from '../core/util.js';

export const SR = 32000;
const TAU = Math.PI * 2;
const buf = s => new Float32Array(Math.ceil(s * SR));
const mtof = m => 440 * 2 ** ((m - 69) / 12);
export const SCALE = [0, 2, 3, 5, 7, 9, 10, 12, 14, 15, 17, 19, 21, 22, 24]; // D dorian
export const note = (i, base = 62) => mtof(base + SCALE[((i % 14) + 14) % 14]);

function tone(o, f, { at = 0, dur = 0.5, amp = 0.3, att = 0.005, dec = 5, f1 = f, type = 'sine', vib = 0 } = {}) {
  const s0 = Math.floor(at * SR), n = Math.min(o.length - s0, Math.floor(dur * SR)); let ph = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, k = i / n, fr = f * (f1 / f) ** k * (1 + vib * Math.sin(t * 30)); ph += fr / SR;
    const x = ph % 1; let v = type === 'sine' ? Math.sin(ph * TAU) : type === 'tri' ? 4 * Math.abs(x - 0.5) - 1 : type === 'saw' ? 2 * x - 1 : x < 0.5 ? 0.6 : -0.6;
    o[s0 + i] += v * amp * Math.min(1, t / att) * Math.exp(-dec * t) * Math.min(1, (n - i) / 200);
  }
  return o;
}
function noise(o, { at = 0, dur = 0.3, amp = 0.3, att = 0.005, dec = 8, lo = 200, hi = 4000, hi1 = hi, seed = 1, swell = false } = {}) {
  const r = rng(seed), s0 = Math.floor(at * SR), n = Math.min(o.length - s0, Math.floor(dur * SR)); let a = 0, b = 0;
  for (let i = 0; i < n; i++) {
    const t = i / SR, k = i / n, h = hi * (hi1 / hi) ** k, ca = 1 - Math.exp(-TAU * h / SR), cb = 1 - Math.exp(-TAU * lo / SR);
    a += (r() * 2 - 1 - a) * ca; b += (a - b) * cb;
    const env = swell ? Math.sin(Math.PI * k) ** 2 : Math.min(1, t / att) * Math.exp(-dec * t);
    o[s0 + i] += (a - b) * amp * env * Math.min(1, (n - i) / 200) * (1 + 2000 / (h + 500));
  }
  return o;
}
const bell = (o, f, at = 0, amp = 0.25, dur = 2.5) => { for (const [m, a, d] of [[0.5, 0.5, 1.2], [1, 1, 1.8], [1.19, 0.5, 2.5], [1.5, 0.35, 3], [2, 0.6, 3.2], [2.51, 0.25, 4.5], [3.01, 0.2, 5], [4.1, 0.12, 7]]) tone(o, f * m, { at, dur, amp: amp * a, dec: d * (2.5 / dur) ** 0.5, att: 0.002 }); return o; };
const chime = (o, f, at = 0, amp = 0.2, dur = 1) => { tone(o, f, { at, dur, amp, dec: 5 / dur }); tone(o, f * 2.76, { at, dur: dur * 0.5, amp: amp * 0.3, dec: 10 / dur }); tone(o, f * 5.4, { at, dur: 0.2, amp: amp * 0.12, dec: 25 }); return o; };
const pluck = (o, f, at = 0, amp = 0.3, dur = 0.8) => { const r = rng(Math.round(f)), N = Math.max(2, Math.round(SR / f)), d = Float32Array.from({ length: N }, () => r() * 2 - 1), s0 = Math.floor(at * SR), len = Math.min(dur * SR, o.length - s0); const mean = d.reduce((a, v) => a + v, 0) / N; for (let i = 0; i < N; i++) d[i] -= mean;
  for (let i = 0; i < len; i++) { const j = i % N, v = d[j]; d[j] = (v + d[(j + 1) % N]) * 0.497; o[s0 + i] += v * amp * Math.min(1, (len - i) / (len * 0.3)); } return o; };
// A sung vowel: pulse train through two formant resonators.
function voice(o, f, { at = 0, dur = 1.2, amp = 0.2, att = 0.15, F = [700, 1150], rel = 0.4 } = {}) {
  const s0 = Math.floor(at * SR), n = Math.min(o.length - s0, Math.floor(dur * SR)); let ph = 0; const st = F.map(() => [0, 0]);
  const co = F.map(fr => { const w = TAU * fr / SR, r = 0.985; return [2 * r * Math.cos(w), -r * r]; });
  for (let i = 0; i < n; i++) {
    const t = i / SR; ph += f * (1 + 0.006 * Math.sin(t * 33)) / SR; const x = (ph % 1) * 2 - 1; let v = 0;
    co.forEach(([a, b], j) => { const s = st[j], y = x * 0.03 + a * s[0] + b * s[1]; s[1] = s[0]; s[0] = y; v += y; });
    o[s0 + i] += v * amp * Math.min(1, t / att) * Math.min(1, (dur - t) / rel);
  }
  return o;
}
const norm = (o, peak = 0.8) => { let m = 0; for (const v of o) m = Math.max(m, Math.abs(v)); if (m > 0) for (let i = 0; i < o.length; i++) o[i] *= peak / m; return o; };
const arp = (ns, gap = 0.08, dur = 1.2, base = 62, amp = 0.2) => { const o = buf(dur + ns.length * gap); ns.forEach((n, i) => chime(o, note(n, base), i * gap, amp, dur)); return o; };

const step = (seed, lo, hi, dur, dec) => () => norm(noise(buf(dur), { dur, lo, hi, dec, seed, att: 0.004 }), 0.5);
export const SFX = {
  ui: () => norm(tone(buf(0.12), 900, { f1: 700, dur: 0.12, dec: 40, type: 'tri' }), 0.3),
  open: () => norm(noise(buf(0.35), { dur: 0.35, lo: 1500, hi: 6000, swell: true, seed: 3 }), 0.25),
  page: () => { const o = buf(0.4); noise(o, { dur: 0.18, lo: 1200, hi: 5000, swell: true, seed: 5 }); noise(o, { at: 0.12, dur: 0.25, lo: 800, hi: 4000, swell: true, seed: 6 }); return norm(o, 0.3); },
  refuse: () => { const o = buf(0.2); tone(o, 160, { dur: 0.09, dec: 20, type: 'tri' }); tone(o, 130, { at: 0.08, dur: 0.1, dec: 20, type: 'tri' }); return norm(o, 0.3); },
  stone0: step(1, 300, 2500, 0.09, 45), stone1: step(2, 250, 2000, 0.1, 40), stone2: step(3, 350, 3000, 0.08, 50),
  grass0: step(4, 800, 5000, 0.16, 22), grass1: step(5, 700, 4500, 0.18, 20), grass2: step(6, 900, 5500, 0.15, 24),
  wood0: () => norm(tone(noise(buf(0.12), { dur: 0.08, lo: 200, hi: 1500, dec: 50 }), 140, { f1: 100, dur: 0.12, dec: 35 }), 0.5),
  wood1: () => norm(tone(noise(buf(0.12), { dur: 0.08, lo: 200, hi: 1300, dec: 50, seed: 8 }), 160, { f1: 110, dur: 0.12, dec: 35 }), 0.5),
  snow0: step(9, 500, 3000, 0.22, 14), snow1: step(10, 400, 2600, 0.24, 13),
  sand0: step(11, 300, 2200, 0.2, 16), sand1: step(12, 350, 2400, 0.2, 16),
  metal0: () => norm(tone(noise(buf(0.2), { dur: 0.06, lo: 800, hi: 5000, dec: 60 }), 420, { dur: 0.2, dec: 25, amp: 0.1 }), 0.4),
  dash: () => norm(noise(buf(0.4), { dur: 0.4, lo: 300, hi: 800, hi1: 3500, swell: true, seed: 13 }), 0.4),
  mote: () => norm(chime(buf(0.6), note(0, 74), 0, 0.3, 0.6), 0.35),
  claim: () => { const o = arp([0, 4, 7, 9], 0.06, 1.4); bell(o, note(0, 50), 0, 0.25, 1.6); noise(o, { dur: 0.6, lo: 3000, hi: 9000, swell: true, amp: 0.05 }); return norm(o, 0.6); },
  read: () => norm(arp([2, 4], 0.08, 0.8), 0.4),
  rival: () => { const o = buf(0.7); tone(o, note(4, 50), { dur: 0.4, dec: 8, type: 'tri' }); tone(o, note(3, 50), { at: 0.12, dur: 0.5, dec: 7, type: 'tri' }); return norm(o, 0.35); },
  lore: () => norm(arp([0, 2, 4, 6, 7, 9, 11], 0.05, 1.2, 67), 0.5),
  insight: () => norm(tone(chime(buf(0.8), note(7, 62), 0.05, 0.2, 0.7), 400, { f1: 1200, dur: 0.25, dec: 6, amp: 0.15 }), 0.3),
  focus: () => { const o = buf(1.4); tone(o, 220, { f1: 440, dur: 1, att: 0.2, dec: 2 }); chime(o, 880, 0.3, 0.2, 1); noise(o, { dur: 1, lo: 500, hi: 1000, hi1: 5000, swell: true, amp: 0.1 }); return norm(o, 0.5); },
  revise: () => { const o = buf(1.5); for (let i = 0; i < 6; i++) noise(o, { at: i * 0.07, dur: 0.1, lo: 1500, hi: 7000, swell: true, seed: 20 + i, amp: 0.3 }); tone(o, 600, { f1: 150, dur: 0.6, dec: 3, type: 'saw', amp: 0.06 }); voice(o, note(0, 50), { at: 0.3, dur: 1.1, amp: 0.5 }); voice(o, note(4, 50), { at: 0.3, dur: 1.1, amp: 0.4 }); bell(o, note(0, 62), 0.4, 0.2, 1); return norm(o, 0.65); },
  misdirect: () => { const o = buf(1.3); for (let i = 0; i < 8; i++) tone(o, note(7 - i, 62), { at: i * 0.06, dur: 0.4, dec: 8, type: 'tri', vib: 0.03, amp: 0.15 }); noise(o, { dur: 1, lo: 400, hi: 3000, hi1: 500, swell: true, amp: 0.2 }); return norm(o, 0.55); },
  foresee: () => { const o = buf(1.8); [0, 4, 7, 11].forEach((n, i) => tone(o, note(n, 62), { at: i * 0.08, dur: 1.4, att: 0.3, dec: 2, amp: 0.15 })); voice(o, note(0, 50), { dur: 1.7, amp: 0.5, att: 0.4, F: [400, 800] }); return norm(o, 0.45); },
  shift: () => { const o = buf(1.2); noise(o, { dur: 0.5, lo: 200, hi: 400, hi1: 8000, swell: true, amp: 0.4 }); tone(o, 80, { f1: 40, at: 0.25, dur: 0.8, dec: 5, amp: 0.6 }); tone(o, 2000, { f1: 300, dur: 0.4, dec: 6, amp: 0.1 }); chime(o, note(11, 62), 0.3, 0.15, 0.8); return norm(o, 0.65); },
  gate: () => { const o = arp([4, 7], 0.05, 0.7); noise(o, { dur: 0.4, lo: 600, hi: 4000, swell: true, amp: 0.08 }); return norm(o, 0.45); },
  pick: () => norm(pluck(buf(0.5), note(4, 62), 0, 0.4, 0.5), 0.4),
  deliver: () => { const o = buf(1); [0, 2, 4].forEach((n, i) => pluck(o, note(n, 62), i * 0.07, 0.4, 0.8)); return norm(o, 0.45); },
  warn: () => norm(tone(buf(0.9), 300, { f1: 700, dur: 0.9, att: 0.5, dec: 1, amp: 0.2, vib: 0.02 }), 0.2),
  impact: () => { const o = buf(1); tone(o, 110, { f1: 35, dur: 0.8, dec: 5, amp: 0.8 }); noise(o, { dur: 0.9, lo: 80, hi: 2500, hi1: 200, dec: 5, amp: 0.5, seed: 30 }); return norm(o, 0.6); },
  hurt: () => { const o = buf(0.4); tone(o, 150, { f1: 60, dur: 0.3, dec: 12, amp: 0.8 }); noise(o, { dur: 0.15, lo: 300, hi: 3000, dec: 25, amp: 0.5, seed: 31 }); return norm(o, 0.6); },
  strike: () => { const o = buf(0.35); tone(o, 180, { f1: 55, dur: 0.3, dec: 14, amp: 0.9 }); noise(o, { dur: 0.12, lo: 800, hi: 6000, dec: 35, amp: 0.6, seed: 32 }); return norm(o, 0.7); },
  perfect: () => { const o = buf(0.9); tone(o, 160, { f1: 45, dur: 0.5, dec: 9, amp: 0.9 }); noise(o, { dur: 0.15, lo: 800, hi: 7000, dec: 30, amp: 0.6, seed: 33 }); chime(o, note(7, 62), 0.02, 0.3, 0.8); chime(o, note(11, 62), 0.02, 0.2, 0.8); return norm(o, 0.75); },
  windup: () => norm(noise(buf(0.5), { dur: 0.5, lo: 500, hi: 600, hi1: 2500, swell: true, seed: 34 }), 0.25),
  notice: () => norm(tone(buf(0.3), 500, { f1: 800, dur: 0.3, dec: 10, type: 'tri' }), 0.3),
  caught: () => { const o = buf(1); tone(o, 233, { dur: 0.9, dec: 4, type: 'saw', amp: 0.1 }); tone(o, 247, { dur: 0.9, dec: 4, type: 'saw', amp: 0.1 }); tone(o, 90, { f1: 50, dur: 0.6, dec: 5 }); return norm(o, 0.5); },
  good: () => norm(arp([4, 7], 0.07, 0.7), 0.4),
  bad: () => { const o = buf(0.5); tone(o, 196, { dur: 0.25, dec: 10, type: 'tri' }); tone(o, 185, { at: 0.1, dur: 0.4, dec: 8, type: 'tri' }); return norm(o, 0.35); },
  right: () => { const o = arp([0, 4, 7, 11], 0.07, 1.3); voice(o, note(0, 50), { dur: 1.4, amp: 0.3 }); voice(o, note(4, 50), { dur: 1.4, amp: 0.25 }); return norm(o, 0.6); },
  wrong: () => { const o = buf(1); bell(o, 110, 0, 0.3, 1); tone(o, 116.5, { dur: 0.8, dec: 4, type: 'tri', amp: 0.2 }); return norm(o, 0.5); },
  tick: () => norm(tone(buf(0.06), 1200, { dur: 0.06, dec: 80 }), 0.15),
  tap: () => norm(pluck(buf(0.25), note(0, 62), 0, 0.4, 0.25), 0.25),
  drum: () => { const o = buf(0.6); tone(o, 120, { f1: 50, dur: 0.6, dec: 7, amp: 1 }); noise(o, { dur: 0.1, lo: 200, hi: 2000, dec: 40, amp: 0.3 }); return norm(o, 0.7); },
  bell: () => norm(bell(buf(3), note(0, 62), 0, 0.3, 3), 0.5),
  bigbell: () => norm(bell(buf(5), note(0, 45), 0, 0.3, 5), 0.7),
  chant: () => { const o = buf(1.2); voice(o, note(0, 50), { dur: 1.2, amp: 0.5, att: 0.04 }); voice(o, note(4, 50), { dur: 1.2, amp: 0.3, att: 0.05 }); voice(o, note(7, 50), { dur: 1.2, amp: 0.2, att: 0.06 }); return norm(o, 0.5); },
  quill: () => { const o = buf(0.3); noise(o, { dur: 0.2, lo: 2500, hi: 8000, dec: 15, amp: 0.3, seed: 40 }); pluck(o, note(0, 62), 0, 0.4, 0.3); return norm(o, 0.4); },
  pluck: () => norm(pluck(buf(1), note(0, 62), 0, 0.5, 1), 0.45),
  done: () => { const o = arp([0, 2, 4, 7, 9, 11], 0.08, 1.6); bell(o, note(0, 50), 0.4, 0.3, 1.6); return norm(o, 0.6); },
  win: () => { const o = buf(4); [0, 4, 7, 9, 11].forEach((n, i) => { voice(o, note(n, 50), { at: i * 0.12, dur: 3.3, amp: 0.3, att: 0.3, rel: 1.5 }); chime(o, note(n, 62), i * 0.12, 0.12, 2); }); bell(o, note(0, 45), 0, 0.3, 4); return norm(o, 0.7); },
  lose: () => { const o = buf(3); [4, 2, 0].forEach((n, i) => voice(o, note(n, 50), { at: i * 0.4, dur: 2, amp: 0.4, att: 0.2, rel: 1, F: [450, 800] })); return norm(o, 0.5); },
  ascend: () => { const o = buf(4); noise(o, { dur: 1.5, lo: 200, hi: 300, hi1: 8000, swell: true, amp: 0.3 }); tone(o, 70, { f1: 30, at: 0.7, dur: 2.5, dec: 1.5, amp: 0.8 }); [0, 4, 7, 11, 13].forEach((n, i) => voice(o, note(n, 50), { at: 0.6 + i * 0.05, dur: 3.2, amp: 0.3, att: 0.2, rel: 1.8 })); bell(o, note(0, 50), 0.7, 0.3, 3); return norm(o, 0.8); },
  ask: () => norm(bell(buf(1.5), note(4, 57), 0, 0.3, 1.5), 0.3),
};
