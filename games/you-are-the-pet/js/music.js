// One sneaky little theme, dressed six ways. Rendered to seamless stereo loops.
import { RATE, tone, hiss, mtof, OSC, reseed, noise } from './synth.js';

// Melody in C, as [step, midi, len] on a 16th grid, eight bars.
const A = [
  [0, 72, 2], [3, 75, 1], [4, 76, 2], [6, 79, 2], [10, 76, 1], [12, 72, 2], [14, 67, 2],
  [16, 69, 2], [19, 72, 1], [20, 76, 3], [24, 74, 1], [26, 72, 1], [28, 69, 3],
  [32, 65, 2], [35, 69, 1], [36, 72, 2], [38, 77, 2], [42, 76, 1], [44, 72, 2], [46, 69, 2],
  [48, 67, 1], [50, 71, 1], [52, 74, 2], [54, 79, 4], [60, 78, 1], [61, 79, 3],
  [64, 72, 2], [67, 75, 1], [68, 76, 2], [70, 79, 2], [74, 84, 2], [76, 83, 1], [78, 79, 2],
  [80, 81, 3], [83, 79, 1], [84, 76, 2], [88, 72, 2], [90, 76, 2], [92, 81, 3],
  [96, 77, 2], [98, 76, 1], [100, 74, 2], [102, 72, 2], [104, 74, 2], [106, 77, 2], [108, 81, 3],
  [112, 79, 2], [115, 77, 1], [116, 74, 2], [118, 71, 2], [120, 74, 1], [122, 71, 1], [124, 67, 3],
];
const B = [
  [0, 81, 4], [4, 79, 2], [6, 76, 2], [8, 81, 4], [12, 84, 4],
  [16, 83, 4], [20, 79, 2], [22, 76, 2], [24, 79, 6],
  [32, 77, 4], [36, 76, 2], [38, 72, 2], [40, 77, 4], [44, 81, 4],
  [48, 79, 3], [51, 78, 1], [52, 79, 2], [54, 83, 2], [56, 86, 6], [62, 83, 2],
  [64, 84, 4], [68, 81, 2], [70, 76, 2], [72, 81, 2], [74, 84, 2], [76, 88, 4],
  [80, 86, 4], [84, 83, 2], [86, 79, 2], [88, 83, 6], [94, 79, 2],
  [96, 81, 2], [98, 77, 2], [100, 81, 2], [102, 84, 4], [106, 81, 2], [108, 77, 4],
  [112, 79, 1], [114, 79, 1], [116, 81, 2], [118, 79, 2], [120, 77, 2], [122, 74, 2], [124, 71, 2], [126, 74, 2],
];
const CA = [[48, 0], [45, 1], [41, 0], [43, 0], [48, 0], [45, 1], [41, 0], [43, 0]]; // [root, minor]
const CB = [[45, 1], [40, 1], [41, 0], [43, 0], [45, 1], [43, 0], [41, 0], [43, 2]];
const chord = ([r, m]) => [r, r + (m === 1 ? 3 : 4), r + 7, ...(m === 2 ? [r + 10] : [])];

// ---- instruments: (bus, t, midi, len, vol) ----
const I = {
  pluck: (b, t, m, len, v) => { tone(b, t, Math.min(0.5, len + 0.15), mtof(m), { wave: OSC.warm, vol: v, d: 5, lp: 2600 }); tone(b, t, 0.08, mtof(m + 12), { wave: OSC.tri, vol: v * 0.3, d: 5 }); },
  marimba: (b, t, m, len, v) => { tone(b, t, 0.4, mtof(m), { fm: 1.6, fmRatio: 4, fmDecay: 35, vol: v * 1.2, d: 4.5 }); },
  chip: (b, t, m, len, v) => tone(b, t, len + 0.04, mtof(m), { wave: OSC.pulse, vol: v * 0.55, hold: len * 0.6, d: 3, vib: len > 0.25 ? 0.006 : 0, vibHz: 6, lp: 4200, rel: 0.03 }),
  square: (b, t, m, len, v) => tone(b, t, len + 0.03, mtof(m), { wave: OSC.soft, vol: v * 0.5, hold: len * 0.5, d: 3, lp: 3000, rel: 0.03 }),
  bell: (b, t, m, len, v) => tone(b, t, Math.max(0.8, len * 1.5), mtof(m), { fm: 1.8, fmRatio: 3.5, fmDecay: 5, vol: v * 0.8, d: 3.5 }),
  box: (b, t, m, len, v) => { tone(b, t, 1.1, mtof(m), { fm: 0.9, fmRatio: 5, fmDecay: 14, vol: v, d: 3.5 }); },
  clarinet: (b, t, m, len, v) => tone(b, t, len + 0.05, mtof(m), { wave: p => OSC.soft(p, 3), vol: v * 0.7, a: 0.02, hold: len * 0.7, d: 4, vib: 0.005, lp: 1800, rel: 0.04 }),
  brass: (b, t, m, len, v) => { for (const dt of [-0.08, 0.08]) tone(b, t, len + 0.05, mtof(m + dt), { wave: OSC.warm, vol: v * 0.5, a: 0.015, hold: len * 0.6, d: 3, lp: 3200, rel: 0.04 }); },
  bass: (b, t, m, len, v) => { tone(b, t, len + 0.05, mtof(m), { wave: OSC.tri, vol: v, hold: len * 0.5, d: 3, rel: 0.03 }); tone(b, t, len, mtof(m), { wave: OSC.warm, vol: v * 0.25, d: 5, lp: 700 }); },
  synbass: (b, t, m, len, v) => { tone(b, t, len + 0.03, mtof(m), { wave: OSC.warm, vol: v * 0.7, hold: len * 0.4, d: 4, lp: 1100, rel: 0.02 }); tone(b, t, len, mtof(m), { vol: v * 0.6, hold: len * 0.5, d: 3 }); },
  pad: (b, t, m, len, v) => { for (const dt of [-0.1, 0.1]) tone(b, t, len + 0.3, mtof(m + dt), { wave: OSC.warm, vol: v * 0.4, a: 0.25, lp: 1200, shape: (u, tt) => Math.min(1, Math.max(0, (len + 0.3 - tt) / 0.4)), rel: 0.05 }); },
  keys: (b, t, m, len, v) => tone(b, t, len + 0.4, mtof(m), { fm: 1.1, fmRatio: 1, fmDecay: 6, vol: v, d: 3 }),
};
const D = {
  kick: (b, t, v) => { tone(b, t, 0.22, u => 48 + 110 * Math.exp(-u * 9), { vol: v, d: 3 }); },
  snare: (b, t, v) => { hiss(b, t, 0.16, { fc: 2200, q: 0.8, vol: v * 0.8, d: 5 }); tone(b, t, 0.08, u => 240 - 80 * u, { wave: OSC.tri, vol: v * 0.5, d: 4 }); },
  clap: (b, t, v) => { for (let i = 0; i < 3; i++) hiss(b, t + i * 0.011, i === 2 ? 0.12 : 0.02, { fc: 1500, q: 1.2, vol: v, d: 5 }); },
  hat: (b, t, v) => hiss(b, t, 0.04, { fc: 6500, type: 'hp', vol: v * 0.5, d: 5 }),
  open: (b, t, v) => hiss(b, t, 0.18, { fc: 6000, type: 'hp', vol: v * 0.4, d: 4 }),
  wood: (b, t, v) => tone(b, t, 0.06, 1050, { fm: 2, fmRatio: 1.48, fmDecay: 60, vol: v * 0.6, d: 5 }),
  snap: (b, t, v) => hiss(b, t, 0.05, { fc: 2600, q: 3, vol: v * 1.4, d: 6 }),
  shaker: (b, t, v) => hiss(b, t, 0.06, { fc: 5000, q: 1, vol: v * 0.4, a: 0.02, d: 4 }),
};

export const SONGS = [
  // 0 title: music-box mischief over a lounge shuffle
  { bpm: 112, key: 0, swing: 0.16, lead: 'marimba', lead2: 'chip', comp: 'keys', compPat: [0, 6, 10], bass: 'bass', bassPat: [[0, 0, 3], [6, 7, 2], [8, 12, 2], [12, 7, 2]], drums: { kick: [0, 8, 10], snap: [4, 12], shaker: [2, 6, 10, 14] }, form: 'AB' },
  // 1 bedroom: bright and bouncy
  { bpm: 128, key: 2, swing: 0.08, lead: 'chip', lead2: 'marimba', comp: 'pluck', compPat: [2, 6, 10, 14], bass: 'bass', bassPat: [[0, 0, 2], [4, 12, 2], [6, 0, 2], [8, 7, 2], [12, 12, 2], [14, 7, 1]], drums: { kick: [0, 6, 8], clap: [4, 12], hat: [2, 6, 10, 14] }, form: 'AB', double: 'bell' },
  // 2 class: tiptoe pizzicato
  { bpm: 116, key: -3, swing: 0.2, lead: 'clarinet', lead2: 'pluck', leadOct: -12, comp: 'pluck', compPat: [4, 12], bass: 'pluck', bassPat: [[0, 0, 2], [4, 7, 2], [8, 12, 2], [12, 7, 2]], drums: { kick: [0, 8], wood: [4, 7, 12], snap: [12], shaker: [2, 6, 10, 14] }, form: 'AB', sparse: true, level: 0.17 },
  // 3 Tank: frantic toybox ska
  { bpm: 152, key: -5, leadOct: 12, swing: 0, lead: 'square', lead2: 'brass', comp: 'pluck', compPat: [2, 6, 10, 14], bass: 'synbass', bassPat: [[0, 0, 2], [2, 12, 1], [4, 0, 2], [6, 12, 1], [8, 7, 2], [10, 12, 1], [12, 4, 2], [14, 7, 2]], drums: { kick: [0, 4, 8, 12], snare: [4, 12], hat: [2, 6, 10, 14], wood: [3, 11] }, form: 'AB' },
  // 4 night: lullaby with something under the bed
  { bpm: 92, key: -1, swing: 0.1, lead: 'box', lead2: 'bell', comp: 'pad', compPat: [0], padLen: 16, bass: 'bass', bassPat: [[0, 0, 6], [8, 7, 4], [14, 12, 2]], drums: { kick: [0, 10], snap: [8], shaker: [4, 12, 14] }, form: 'AB', sparse: true, level: 0.16 },
  // 5 show and tell: full band
  { bpm: 138, key: 4, leadOct: -12, double: 'bell', arp: true, swing: 0.05, lead: 'brass', lead2: 'chip', comp: 'keys', compPat: [0, 3, 6, 10, 12], bass: 'synbass', bassPat: [[0, 0, 2], [3, 0, 1], [4, 12, 2], [6, 0, 2], [8, 7, 2], [10, 12, 2], [12, 7, 2], [14, 9, 2]], drums: { kick: [0, 4, 8, 12], clap: [4, 12], snare: [4, 12], open: [2, 6, 10, 14], hat: [1, 3, 5, 7, 9, 11, 13, 15] }, form: 'AB' },
];

export function renderSong(idx, { bars: maxBars, only } = {}) {
  const S = typeof idx === 'object' ? idx : SONGS[idx];
  reseed(1234 + (S.bpm | 0));
  const st = 60 / S.bpm / 4, form = only ?? S.form, bars = maxBars ?? form.length * 8;
  const N = Math.round(bars * 16 * st * RATE), tail = RATE * 2;
  const bus = () => new Float32Array(N + tail);
  const L = bus(), Rr = bus(), lead = bus(), comp = bus(), low = bus(), drum = bus(), lead2 = bus();
  // swing pushes every off-beat eighth (and its sixteenths) late
  const time = s => { const e = Math.floor(s / 4) * 4, r = s - e, sw = S.swing * 2; const m = r <= 2 ? r * (1 + sw / 2) : 2 + sw + (r - 2) * (1 - sw / 2); return (e + m) * st; };
  for (let bar = 0; bar < bars; bar++) {
    const sec = form[Math.floor(bar / 8) % form.length], bi = bar % 8, mel = sec === 'A' ? A : B;
    const ch = (sec === 'A' ? CA : CB)[bi];
    const root = ch[0] + S.key, notes = chord([root, ch[1]]);
    const b0 = bar * 16, shift = S.key + (S.leadOct ?? 0);
    for (const [s, m, l] of mel) {
      if (s < bi * 16 || s >= bi * 16 + 16) continue;
      if (S.sparse && l === 1 && s % 4 === 3 && bar % 2) continue;
      const t = time(b0 + s - bi * 16);
      I[sec === 'B' ? S.lead2 : S.lead](lead, t, m + shift, l * st * 0.92, 0.5);
      if (S.double && (sec === 'B' || bi >= 4)) I[S.double](lead2, t, m + shift + 12, l * st, 0.2);
    }
    for (const s of S.compPat) for (const n of notes) {
      let m = n + 12; while (m > 70) m -= 12; while (m < 57) m += 12;
      I[S.comp](comp, time(b0 + s), m, (S.padLen ?? 1.6) * st, S.comp === 'pad' ? 0.16 : 0.13);
    }
    for (const [s, iv, l] of S.bassPat) {
      const fix = iv === 4 && ch[1] === 1 ? 3 : iv === 9 && ch[1] === 1 ? 10 : iv;
      let base = root; while (base > 47) base -= 12; while (base < 36) base += 12; const m = base + fix;
      I[S.bass](low, time(b0 + s), m, l * st, S.bass === 'pluck' ? 0.75 : 0.5);
    }
    if (S.arp) for (let s = 0; s < 16; s += 2) I.chip(lead2, time(b0 + s), notes[(s / 2) % notes.length] + 24, st, 0.12);
    for (const [d, pat] of Object.entries(S.drums)) for (const s of pat) D[d](drum, time(b0 + s), (d === 'kick' ? 0.8 : d === 'hat' || d === 'shaker' ? 0.35 : 0.5) * (0.9 + noise() * 0.1));
    if (bi === 7 && !S.sparse) for (let s = 12; s < 16; s++) D.snare(drum, time(b0 + s), 0.18 + (s - 12) * 0.07);
  }
  // mix with a dotted-eighth echo on the lead; wrap tails for a seamless loop
  const dl = Math.round(st * 3 * RATE);
  for (let i = 0; i < N + tail; i++) {
    const e1 = i >= dl ? lead[i - dl] * 0.22 : 0, e2 = i >= dl * 2 ? lead[i - dl * 2] * 0.12 : 0;
    const c = low[i] * 0.8 + drum[i] * 0.62;
    const j = i % N;
    L[j] += c + lead[i] * 0.62 + e2 + comp[i] * 0.75 + lead2[i] * 0.35 + e1 * 0.5;
    Rr[j] += c + lead[i] * 0.55 + e1 + comp[i] * 0.55 + lead2[i] * 0.7;
  }
  let ss = 0; for (let i = 0; i < N; i++) ss += L[i] * L[i] + Rr[i] * Rr[i];
  const g = (S.level ?? 0.2) / (Math.sqrt(ss / (2 * N)) || 1);
  const outL = new Float32Array(N), outR = new Float32Array(N);
  for (let i = 0; i < N; i++) { outL[i] = Math.tanh(L[i] * g) * 0.85; outR[i] = Math.tanh(Rr[i] * g) * 0.85; }
  return [outL, outR];
}
