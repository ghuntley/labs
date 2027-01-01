// A small software orchestra. Pure JS, no Web Audio, so the same code renders
// music in a worker for the game and to WAV for capture.

const TS = 2048, TM = TS - 1;
const mtof = m => 440 * 2 ** ((m - 69) / 12);
let seed = 22222;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2147483648) - 1;

// ---- band-limited wavetables, built lazily per (profile, octave)
const tables = new Map();
function table(key, f0, spec) {
  const oct = Math.max(0, Math.min(10, Math.round(Math.log2(f0 / 27.5) * 2)));
  const k = key + oct;
  let t = tables.get(k);
  if (t) return t;
  const f = 27.5 * 2 ** (oct / 2), n = Math.max(1, Math.min(64, Math.floor(9000 / f)));
  t = new Float32Array(TS + 1);
  for (let h = 1; h <= n; h++) {
    const a = spec(h, h * f, f);
    if (a < 1e-4) continue;
    const ph = (h * 2.399) % 6.283, w = (2 * Math.PI * h) / TS;
    // rotate a phasor instead of calling sin per sample
    let c = Math.cos(ph), s = Math.sin(ph); const cw = Math.cos(w), sw = Math.sin(w);
    for (let i = 0; i < TS; i++) { t[i] += a * s; const nc = c * cw - s * sw; s = s * cw + c * sw; c = nc; }
  }
  let pk = 0; for (let i = 0; i < TS; i++) pk = Math.max(pk, Math.abs(t[i]));
  for (let i = 0; i < TS; i++) t[i] /= pk || 1;
  t[TS] = t[0];
  tables.set(k, t);
  return t;
}
const formant = (fs) => (h, f) => { let a = 0; for (const [fc, bw, g] of fs) a += g / (1 + ((f - fc) / (bw * 1.3)) ** 2); return Math.max(h === 1 ? 0.55 : h === 2 ? 0.3 : 0, (a + 0.03) / h ** 0.45) / (1 + (f / 5000) ** 2); };
const SPEC = {
  saw: (h, f) => (1 / h) * (1 / (1 + (f / 5000) ** 2)),
  warm: (h, f) => (1 / h ** 1.25) / (1 + (f / 2200) ** 2),
  dark: (h, f) => (1 / h ** 1.6) / (1 + (f / 900) ** 2),
  bright: (h, f) => (1 / h ** 0.9) / (1 + (f / 6500) ** 2) * (f > 1000 && f < 2600 ? 1.5 : 1),
  square: (h, f) => (h % 2 ? 1 / h : 0.08 / h) / (1 + (f / 3500) ** 2),
  reed: (h, f) => ((h % 2 ? 1 : 0.45) / h ** 0.8) * (1 + 2 / (1 + ((f - 1300) / 500) ** 2)) / (1 + (f / 4500) ** 2),
  flute: h => [0, 1, 0.35, 0.18, 0.06, 0.03][h] ?? 0,
  hollow: h => [0, 1, 0.05, 0.4, 0.03, 0.2, 0.02, 0.1][h] ?? 0,
  organ: h => ({ 1: 1, 2: 0.8, 3: 0.5, 4: 0.55, 6: 0.3, 8: 0.35, 10: 0.12, 12: 0.12, 16: 0.1 })[h] ?? 0,
  piano: (h, f) => (1 / h ** 1.1) * (h === 7 ? 0.3 : 1) / (1 + (f / 3000) ** 2),
  pianoB: (h, f) => (1 / h ** 0.7) / (1 + (f / 6000) ** 2),
  bass: (h, f) => (h === 1 ? 1.4 : 1 / h) / (1 + (f / 1400) ** 2),
  sub: h => [0, 1, 0.5, 0.25, 0.12, 0.06][h] ?? 0,
  aah: formant([[730, 90, 1], [1090, 110, 0.6], [2440, 160, 0.25], [3400, 200, 0.1]]),
  ooh: formant([[350, 70, 1], [700, 90, 0.35], [2500, 200, 0.06]]),
  eeh: formant([[300, 70, 1], [2200, 180, 0.35], [2900, 200, 0.3]]),
  oh: formant([[500, 80, 1], [850, 100, 0.6], [2500, 180, 0.12]]),
  sop: formant([[800, 130, 1], [1150, 130, 0.7], [2900, 220, 0.35]]),
  glass: h => [0, 1, 0, 0.3, 0.5, 0, 0, 0.2][h] ?? 0,
};

// a,d,s,r envelope; tab / tab2 with crossfade; uni = unison voices; vib [rate, depth semitones, delay]
export const INST = {
  strings: { tab: 'warm', tab2: 'saw', x2: 0.35, a: 0.16, d: 0.4, s: 0.85, r: 0.35, uni: 3, det: 9, vib: [5.2, 0.07, 0.3], g: 0.2, rev: 0.5 },
  slowstr: { tab: 'warm', tab2: 'saw', x2: 0.25, a: 0.5, d: 0.5, s: 0.9, r: 0.8, uni: 3, det: 10, vib: [5, 0.06, 0.5], g: 0.2, rev: 0.6 },
  stacc: { tab: 'saw', tab2: 'warm', x2: 0.5, a: 0.012, d: 0.12, s: 0.35, r: 0.09, uni: 2, det: 8, g: 0.3, rev: 0.35 },
  violin: { tab: 'bright', tab2: 'warm', x2: 0.5, a: 0.07, d: 0.2, s: 0.85, r: 0.22, uni: 2, det: 5, vib: [5.6, 0.16, 0.18], g: 0.22, rev: 0.45 },
  cello: { tab: 'warm', tab2: 'saw', x2: 0.4, a: 0.09, d: 0.3, s: 0.85, r: 0.25, uni: 2, det: 6, vib: [5, 0.12, 0.25], g: 0.24, rev: 0.4 },
  trem: { tab: 'saw', a: 0.08, d: 0.2, s: 0.9, r: 0.2, uni: 3, det: 12, tremolo: 11, g: 0.24, rev: 0.5 },
  brass: { tab: 'dark', tab2: 'bright', x2: 0.75, xenv: [0.06, 0.35, 0.55], a: 0.035, d: 0.25, s: 0.8, r: 0.16, uni: 2, det: 6, vib: [5.3, 0.08, 0.35], g: 0.24, rev: 0.4, blat: 1 },
  horn: { tab: 'dark', tab2: 'warm', x2: 0.8, xenv: [0.1, 0.5, 0.6], a: 0.07, d: 0.3, s: 0.85, r: 0.25, uni: 2, det: 5, vib: [4.8, 0.05, 0.4], g: 0.24, rev: 0.55 },
  trumpet: { tab: 'warm', tab2: 'bright', x2: 0.95, xenv: [0.03, 0.25, 0.7], a: 0.02, d: 0.2, s: 0.8, r: 0.12, uni: 1, vib: [5.6, 0.1, 0.25], g: 0.24, rev: 0.4, blat: 1 },
  flute: { tab: 'flute', a: 0.05, d: 0.15, s: 0.85, r: 0.12, uni: 1, vib: [5, 0.13, 0.2], g: 0.24, rev: 0.45, breath: 0.05 },
  ocarina: { tab: 'hollow', tab2: 'flute', x2: 0.7, a: 0.04, d: 0.1, s: 0.9, r: 0.1, uni: 1, vib: [5.5, 0.15, 0.15], g: 0.25, rev: 0.5, breath: 0.03 },
  oboe: { tab: 'reed', a: 0.035, d: 0.15, s: 0.85, r: 0.1, uni: 1, vib: [5.4, 0.1, 0.2], g: 0.22, rev: 0.4 },
  clarinet: { tab: 'hollow', tab2: 'square', x2: 0.3, a: 0.04, d: 0.2, s: 0.85, r: 0.1, uni: 1, vib: [5, 0.05, 0.3], g: 0.2, rev: 0.4 },
  accordion: { tab: 'reed', tab2: 'square', x2: 0.4, a: 0.03, d: 0.1, s: 0.9, r: 0.07, uni: 2, det: 14, g: 0.15, rev: 0.3 },
  choir: { tab: 'aah', tab2: 'oh', x2: 0.4, a: 0.25, d: 0.4, s: 0.9, r: 0.6, uni: 3, det: 13, vib: [5, 0.12, 0.2], g: 0.24, rev: 0.7 },
  oohs: { tab: 'ooh', a: 0.3, d: 0.4, s: 0.9, r: 0.7, uni: 3, det: 12, vib: [4.7, 0.1, 0.3], g: 0.2, rev: 0.7 },
  voice: { tab: 'sop', tab2: 'oh', x2: 0.3, vowel: 1, a: 0.09, d: 0.3, s: 0.9, r: 0.3, uni: 2, det: 4, vib: [5.4, 0.28, 0.22], g: 0.24, rev: 0.65, breath: 0.015 },
  organ: { tab: 'organ', a: 0.02, d: 0.1, s: 1, r: 0.12, uni: 2, det: 4, g: 0.22, rev: 0.6 },
  pad: { tab: 'dark', tab2: 'glass', x2: 0.3, a: 0.6, d: 1, s: 0.8, r: 1.2, uni: 3, det: 12, g: 0.17, rev: 0.7 },
  synth: { tab: 'saw', tab2: 'square', x2: 0.5, a: 0.008, d: 0.2, s: 0.6, r: 0.1, uni: 2, det: 10, vib: [5.5, 0.1, 0.25], g: 0.21, rev: 0.35 },
  piano: { tab: 'piano', tab2: 'pianoB', x2: 0.6, xenv: [0.002, 0.5, 0.05], a: 0.003, d: 1.6, s: 0, r: 0.25, uni: 2, det: 3, g: 0.5, rev: 0.4, perc: 1 },
  epiano: { fm: [1, 1.6, 2.5], a: 0.004, d: 1.4, s: 0.1, r: 0.3, g: 0.24, rev: 0.4 },
  celesta: { fm: [4, 1.2, 6], a: 0.002, d: 0.9, s: 0, r: 0.5, g: 0.26, rev: 0.55 },
  bell: { fm: [3.5, 2.2, 2.2], a: 0.002, d: 2.2, s: 0, r: 1.2, g: 0.14, rev: 0.6 },
  glock: { fm: [3.01, 0.9, 9], a: 0.001, d: 0.6, s: 0, r: 0.4, g: 0.26, rev: 0.5 },
  marimba: { fm: [4, 1.4, 30], a: 0.002, d: 0.35, s: 0, r: 0.15, g: 0.42, rev: 0.35 },
  musicbox: { fm: [5, 0.8, 12], a: 0.001, d: 1.1, s: 0, r: 0.6, g: 0.25, rev: 0.55 },
  harp: { ks: [2.6, 0.5, 2.6], g: 0.5, rev: 0.5, r: 0.9 },
  guitar: { ks: [1.8, 0.6, 1.8], g: 0.42, rev: 0.35, r: 0.3 },
  pizz: { ks: [0.6, 0.45, 0.7], g: 0.5, rev: 0.4, r: 0.2 },
  lute: { ks: [1.2, 0.75, 1.3], g: 0.42, rev: 0.35, r: 0.12 },
  harpsi: { ks: [1.5, 0.95, 1.5], g: 0.34, rev: 0.35, r: 0.15, bright: 1 },
  bass: { tab: 'sub', tab2: 'bass', x2: 0.7, xenv: [0.003, 0.18, 0.25], a: 0.004, d: 0.5, s: 0.55, r: 0.07, uni: 1, g: 0.3, rev: 0.05 },
  synbass: { tab: 'dark', tab2: 'saw', x2: 0.8, xenv: [0.002, 0.14, 0.2], a: 0.003, d: 0.25, s: 0.6, r: 0.05, uni: 2, det: 7, g: 0.26, rev: 0.05 },
  cbass: { tab: 'warm', a: 0.06, d: 0.3, s: 0.85, r: 0.2, uni: 2, det: 6, g: 0.2, rev: 0.25 },
  timp: { drum: 'timp', g: 0.45, rev: 0.4 },
};

// ---- Karplus-Strong cache
const ksCache = new Map();
function pluck(name, I, m, sr) {
  const k = name + m + sr; let b = ksCache.get(k); if (b) return b;
  const [damp, tone, len] = I.ks, f = mtof(m), c = (0.5 * (1 - tone * 0.75)) * Math.min(1, (300 / f) ** 0.7);
  const N = sr / f - c - 0.1, n = Math.floor(N), frac = N - n + 0.1;
  b = new Float32Array(Math.floor(sr * len));
  const buf = new Float32Array(n); let lp = 0, mean = 0;
  // excitation: a plucked-string displacement plus softened noise
  const pickAt = 0.18 + (1 - tone) * 0.2, cut = Math.min(0.9, (f * (3 + tone * 14)) / sr * 2);
  for (let i = 0; i < n; i++) { const u = i / n, tri = u < pickAt ? u / pickAt : (1 - u) / (1 - pickAt); lp += (rnd() - lp) * cut; buf[i] = (I.bright ? (u < 0.3 ? 0.6 : -0.25) : tri - 0.5) * 1.2 + lp * (0.5 + tone * 0.6); }
  for (let i = 0; i < n; i++) mean += buf[i] / n;
  for (let i = 0; i < n; i++) buf[i] -= mean;
  const t60 = damp * Math.max(0.6, Math.min(1.5, (260 / f) ** 0.35));
  const w = 2 * Math.PI * f / sr, filt = Math.hypot(1 - c + c * Math.cos(w), c * Math.sin(w));
  const loss = Math.min(0.9995, 0.001 ** (1 / (f * t60)) / filt);
  let idx = 0, prev = 0, apx = 0, apy = 0; const apc = (1 - frac) / (1 + frac);
  for (let i = 0; i < b.length; i++) {
    const cur = buf[idx];
    const y = (cur * (1 - c) + prev * c) * loss; prev = cur;
    const o = apc * (y - apy) + apx; apx = y; apy = o;
    buf[idx] = o; b[i] = cur; if (++idx >= n) idx = 0;
  }
  let pk = 0, ss = 0; const win = Math.min(b.length, Math.floor(sr * 0.25));
  for (let i = 0; i < b.length; i++) { pk = Math.max(pk, Math.abs(b[i])); if (i < win) ss += b[i] * b[i]; }
  const norm = Math.min(1.6 / (pk || 1), 0.3 / (Math.sqrt(ss / win) || 1));
  const fade = Math.floor(sr * 0.05), att = Math.floor(sr * 0.002);
  for (let i = 0; i < b.length; i++) b[i] = b[i] * norm * (i > b.length - fade ? (b.length - i) / fade : i < att ? i / att : 1);
  ksCache.set(k, b); return b;
}

// ---- percussion one-shots
const drumCache = new Map();
export const DRUMS = ['kick', 'snare', 'hat', 'ohat', 'crash', 'ride', 'toml', 'tomm', 'tomh', 'taiko', 'shaker', 'tamb', 'clap', 'tri', 'sleigh', 'conga', 'bongo', 'gong', 'swell', 'block', 'anvil'];
function drum(name, sr, m = 45) {
  const k = name + sr + (name === 'timp' ? m : ''); let b = drumCache.get(k); if (b) return b;
  const len = { kick: 0.4, snare: 0.3, hat: 0.07, ohat: 0.4, crash: 2.2, ride: 0.8, toml: 0.5, tomm: 0.4, tomh: 0.35, taiko: 1.1, shaker: 0.09, tamb: 0.2, clap: 0.25, tri: 1.2, sleigh: 0.3, conga: 0.3, bongo: 0.18, gong: 4, swell: 1.6, timp: 1.6, block: 0.1, anvil: 0.8 }[name];
  const n = Math.floor(len * sr); b = new Float32Array(n);
  let ph = 0, lp = 0, lp2 = 0, hp = 0;
  const metal = [205.3, 304.4, 369.6, 522.7, 540, 800];
  for (let i = 0; i < n; i++) {
    const t = i / sr, w = rnd(); let v = 0;
    switch (name) {
      case 'kick': ph += (48 + 110 * Math.exp(-t * 32)) / sr; v = Math.sin(ph * 6.283) * Math.exp(-t * 9) * 1.1 + w * Math.exp(-t * 300) * 0.3; break;
      case 'snare': { ph += (185 + 60 * Math.exp(-t * 40)) / sr; lp += (w - lp) * 0.55; hp += (lp - hp) * 0.08; v = Math.sin(ph * 6.283) * Math.exp(-t * 28) * 0.55 + (lp - hp) * Math.exp(-t * 16) * 1.1; break; }
      case 'hat': case 'ohat': { hp += (w - hp) * 0.5; let mt = 0; for (let j = 0; j < 6; j++) mt += Math.sin(t * metal[j] * 40 * 1.0) > 0 ? 1 : -1; v = ((w - hp) * 0.8 + mt * 0.03) * Math.exp(-t * (name === 'hat' ? 70 : 11)) * 0.7; break; }
      case 'crash': case 'swell': { hp += (w - hp) * 0.25; lp += (w - lp) * 0.7; let mt = 0; for (let j = 0; j < 6; j++) mt += Math.sin(t * metal[j] * 53 + j); const e = name === 'crash' ? Math.exp(-t * 2.4) * Math.min(1, t * 400) : (t / len) ** 3; v = ((lp - hp) * 1.3 + mt * 0.05) * e * 0.6; break; }
      case 'ride': { let mt = 0; for (let j = 0; j < 6; j++) mt += Math.sin(t * metal[j] * 71); hp += (w - hp) * 0.5; v = (mt * 0.12 + (w - hp) * 0.25) * Math.exp(-t * 6) * 0.8; break; }
      case 'toml': case 'tomm': case 'tomh': { const f = { toml: 85, tomm: 125, tomh: 175 }[name]; ph += f * (1 + 0.5 * Math.exp(-t * 25)) / sr; lp += (w - lp) * 0.2; v = Math.sin(ph * 6.283) * Math.exp(-t * 9) + lp * Math.exp(-t * 40) * 0.5; break; }
      case 'taiko': ph += (58 + 40 * Math.exp(-t * 18)) / sr; lp += (w - lp) * 0.08; v = (Math.sin(ph * 6.283) + 0.4 * Math.sin(ph * 6.283 * 1.52)) * Math.exp(-t * 4.5) + lp * Math.exp(-t * 22) * 2.5; break;
      case 'timp': { const f = mtof(m); ph += f * (1 + 0.04 * Math.exp(-t * 30)) / sr; lp += (w - lp) * 0.12; const P = ph * 6.283; v = (Math.sin(P) + 0.5 * Math.sin(P * 1.5) * Math.exp(-t * 3) + 0.3 * Math.sin(P * 1.99) * Math.exp(-t * 5) + 0.15 * Math.sin(P * 2.44) * Math.exp(-t * 8)) * Math.exp(-t * 2.8) * 0.7 + lp * Math.exp(-t * 50) * 1.5; break; }
      case 'shaker': hp += (w - hp) * 0.4; v = (w - hp) * Math.sin(Math.PI * t / len) ** 2 * 0.5; break;
      case 'tamb': case 'sleigh': { hp += (w - hp) * 0.5; let mt = Math.sin(t * 33000) * Math.sin(t * 47500) + Math.sin(t * 39000 + Math.sin(t * 9000)); const e = name === 'sleigh' ? Math.exp(-t * 14) * (0.6 + 0.4 * Math.sin(t * 90)) : Math.exp(-t * 22); v = ((w - hp) * 0.4 + mt * 0.3) * e; break; }
      case 'clap': { lp += (w - lp) * 0.4; hp += (lp - hp) * 0.1; const e = t < 0.03 ? Math.exp(-((t * 100) % 1) * 5) : Math.exp(-(t - 0.03) * 20); v = (lp - hp) * e * 1.6; break; }
      case 'tri': v = (Math.sin(t * 6.283 * 4200) + 0.6 * Math.sin(t * 6.283 * 5630) + 0.4 * Math.sin(t * 6.283 * 7210)) * Math.exp(-t * 4) * 0.18; break;
      case 'conga': case 'bongo': { const f = name === 'conga' ? 210 : 390; ph += f * (1 + 0.25 * Math.exp(-t * 50)) / sr; v = Math.sin(ph * 6.283) * Math.exp(-t * (name === 'conga' ? 16 : 28)) + w * Math.exp(-t * 200) * 0.2; break; }
      case 'block': v = (Math.sin(t * 6.283 * 900) + 0.5 * Math.sin(t * 6.283 * 2350)) * Math.exp(-t * 60) * 0.6; break;
      case 'anvil': v = (Math.sin(t * 6.283 * 1250) + Math.sin(t * 6.283 * 1873) * 0.7 + Math.sin(t * 6.283 * 2960) * 0.5) * Math.exp(-t * 7) * 0.25 + w * Math.exp(-t * 100) * 0.3; break;
      case 'gong': { lp2 += (w - lp2) * 0.05; for (const [r, a] of [[1, 1], [1.48, 0.7], [2.03, 0.6], [2.74, 0.5], [3.76, 0.35], [5.1, 0.2]]) v += Math.sin(t * 6.283 * 82 * r + Math.sin(t * 3 * r) * 0.5) * a; v = v * 0.3 * Math.exp(-t * 1.1) * Math.min(1, t * 30) + lp2 * Math.exp(-t * 3); break; }
    }
    b[i] = v * (i > n - 200 ? (n - i) / 200 : 1);
  }
  drumCache.set(k, b); return b;
}
const DRUM_MIX = { kick: [0.5, 0, 0.05], snare: [0.55, 0.05, 0.3], hat: [0.8, 0.3, 0.1], ohat: [0.6, 0.3, 0.15], crash: [0.42, -0.3, 0.3], ride: [0.5, 0.35, 0.2], toml: [0.4, -0.35, 0.25], tomm: [0.4, 0, 0.25], tomh: [0.42, 0.35, 0.25], taiko: [0.42, 0, 0.4], shaker: [0.45, -0.4, 0.15], tamb: [0.7, 0.4, 0.2], clap: [0.4, -0.1, 0.3], tri: [0.7, 0.5, 0.4], sleigh: [0.5, -0.4, 0.25], conga: [0.36, -0.3, 0.25], bongo: [0.45, 0.3, 0.25], gong: [0.5, 0, 0.5], swell: [0.4, 0, 0.3], block: [0.45, 0.2, 0.3], anvil: [0.35, -0.2, 0.4] };

// ---- reverb (Freeverb topology)
class Reverb {
  constructor(sr, size = 0.84, damp = 0.35) {
    const sc = sr / 44100, combs = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617], aps = [556, 441, 341, 225];
    const mkc = n => ({ b: new Float32Array(Math.floor(n * sc)), i: 0, f: 0 });
    this.L = combs.map(mkc); this.R = combs.map(n => mkc(n + 23)); this.aL = aps.map(mkc); this.aR = aps.map(n => mkc(n + 23));
    this.fb = size; this.damp = damp; this.pre = new Float32Array(Math.floor(sr * 0.02)); this.pi = 0;
  }
  run(inp, L, R, n, wet) {
    const { fb, damp, pre } = this;
    for (let i = 0; i < n; i++) {
      const x = pre[this.pi]; pre[this.pi] = inp[i] * 0.03; if (++this.pi >= pre.length) this.pi = 0;
      for (let ch = 0; ch < 2; ch++) {
        const cs = ch ? this.R : this.L, as = ch ? this.aR : this.aL; let o = 0;
        for (let c = 0; c < 8; c++) { const C = cs[c], y = C.b[C.i]; C.f = y * (1 - damp) + C.f * damp; C.b[C.i] = x + C.f * fb; if (++C.i >= C.b.length) C.i = 0; o += y; }
        for (let c = 0; c < 4; c++) { const A = as[c], y = A.b[A.i]; A.b[A.i] = o + y * 0.5; o = y - o; if (++A.i >= A.b.length) A.i = 0; }
        if (ch) R[i] += o * wet; else L[i] += o * wet;
      }
    }
  }
}

// ---- one sounding note
class Voice {
  constructor(ev, sr) {
    this.sr = sr; this.t = 0; this.vel = ev.v; this.dur = Math.floor(ev.d * sr);
    let pan = ev.pan ?? 0;
    if (ev.drum) { const [g, p, r] = DRUM_MIX[ev.drum]; this.buf = drum(ev.drum, sr); this.g = g * ev.v; pan = ev.pan ?? p; this.rev = r; this.one = true; }
    else {
      const I = this.I = INST[ev.i]; this.g = I.g * ev.v * (ev.g ?? 1); this.rev = ev.rev ?? I.rev;
      this.f = mtof(ev.m);
      if (I.drum) { this.buf = drum('timp', sr, ev.m); this.one = true; }
      else if (I.ks) { this.buf = pluck(ev.i, I, ev.m, sr); this.rel = Math.floor(I.r * sr); }
      else {
        this.rel = Math.floor(I.r * sr);
        if (I.fm) { this.ph = 0; this.mph = 0; }
        else {
          this.A = table(I.tab, this.f, SPEC[I.tab]); this.B = I.tab2 ? table(I.tab2, this.f, SPEC[I.tab2]) : null;
          if (I.vowel) { const vs = ['sop', 'oh', 'aah', 'ooh', 'eeh']; const h = (ev.m * 7 + Math.floor(ev.t * 3)) % 5; this.A = table(vs[h % 3], this.f, SPEC[vs[h % 3]]); this.B = table(vs[(h + 1 + (ev.m % 2)) % 5], this.f, SPEC[vs[(h + 1 + (ev.m % 2)) % 5]]); }
          const u = I.uni ?? 1; this.u = u; this.phs = new Float64Array(u); this.inc = new Float64Array(u);
          for (let j = 0; j < u; j++) { const c = u === 1 ? 0 : ((j / (u - 1)) * 2 - 1) * I.det; this.inc[j] = (this.f * 2 ** (c / 1200) / sr) * TS; this.phs[j] = u === 1 ? 0 : ((j * 0.37 + ev.m * 0.11) % 1) * TS; }
        }
        if (I.perc) this.dk = Math.max(0.35, Math.min(1.8, 260 / this.f)) ;
      }
    }
    const a = (pan + 1) * Math.PI / 4; this.gl = Math.cos(a) * 1.41 * this.g; this.gr = Math.sin(a) * 1.41 * this.g;
    this.from = ev.from ? mtof(ev.from) / this.f : 0;
    this.done = false; this.lp = 0;
  }
  env(t) {
    const I = this.I, sr = this.sr, x = t / sr;
    let e;
    const d = I.d * (this.dk ?? 1);
    if (x < I.a) e = x / I.a; else e = I.s + (1 - I.s) * Math.exp(-(x - I.a) / (d * 0.45));
    return e;
  }
  render(L, R, S, off, n) {
    const sr = this.sr, gl = this.gl, gr = this.gr, rev = this.rev;
    if (this.buf) {
      const b = this.buf;
      for (let i = 0; i < n; i++) {
        const t = this.t++;
        if (t >= b.length) { this.done = true; return; }
        let v = b[t];
        if (!this.one && t > this.dur) { const k = 1 - (t - this.dur) / this.rel; if (k <= 0) { this.done = true; return; } v *= k; }
        L[off + i] += v * gl; R[off + i] += v * gr; S[off + i] += v * this.g * rev;
      }
      return;
    }
    const I = this.I;
    // control-rate blocks
    for (let i0 = 0; i0 < n; i0 += 32) {
      const m = Math.min(32, n - i0), t = this.t, x = t / sr;
      let e0 = this.amp(t), e1 = this.amp(t + m);
      if ((t > this.dur + this.rel) || (I.s === 0 && x > I.a + 0.05 && e0 < 0.0008)) { this.done = true; return; }
      if (I.tremolo) { const q = 0.65 + 0.35 * Math.sin(x * I.tremolo * 6.283); e0 *= q; e1 *= q; }
      const de = (e1 - e0) / m; let e = e0;
      if (I.fm) {
        const [ratio, idx, dec] = I.fm, w = this.f / sr * 6.2832, mi = idx * Math.exp(-x * dec) * (0.5 + this.vel * 0.6);
        for (let i = 0; i < m; i++) { const v = Math.sin(this.ph + Math.sin(this.mph) * mi) * e; this.ph += w; this.mph += w * ratio; e += de; const o = off + i0 + i; L[o] += v * gl; R[o] += v * gr; S[o] += v * this.g * rev; }
        if (this.ph > 1e4) { this.ph %= 6.283185307; this.mph %= 6.283185307; }
      } else {
        let mod = 1;
        if (I.vib) { const [r, d, dl] = I.vib; if (x > dl) mod = 1 + Math.sin((x - dl) * r * 6.283) * d * 0.0578 * Math.min(1, (x - dl) * 3); }
        if (this.from && x < 0.09) mod *= this.from + (1 - this.from) * (x / 0.09);
        if (I.blat && x < 0.05) mod *= 0.985 + 0.3 * x;
        let mixB = 0;
        if (this.B) { mixB = I.x2; if (I.xenv) { const [xa, xd, xs] = I.xenv; mixB *= (x < xa ? x / xa : xs + (1 - xs) * Math.exp(-(x - xa) / (xd * 0.5))) * (0.45 + this.vel * 0.65); } if (I.vowel) mixB = 0.5 - 0.5 * Math.cos(Math.min(1, x / 0.5) * 3.14) ; mixB = Math.min(1, mixB); }
        const A = this.A, B = this.B, u = this.u, norm = 1 / Math.sqrt(u), ga = (1 - mixB) * norm, gb = mixB * norm;
        for (let i = 0; i < m; i++) {
          let v = 0;
          for (let j = 0; j < u; j++) {
            let p = this.phs[j] + this.inc[j] * mod; if (p >= TS) p -= TS; this.phs[j] = p;
            const k = p | 0, fr = p - k;
            v += (A[k] + (A[k + 1] - A[k]) * fr) * ga;
            if (gb > 0.001) v += (B[k] + (B[k + 1] - B[k]) * fr) * gb;
          }
          if (I.breath) { this.lp += (rnd() - this.lp) * 0.3; v += this.lp * I.breath * (x < 0.06 ? 4 : 1.5); }
          v *= e; e += de;
          const o = off + i0 + i; L[o] += v * gl; R[o] += v * gr; S[o] += v * this.g * rev;
        }
      }
      this.t += m;
    }
  }
  amp(t) {
    if (t <= this.dur) return this.env(t);
    const k = 1 - (t - this.dur) / this.rel;
    return k <= 0 ? 0 : this.env(this.dur) * k * k;
  }
}

const soft = x => { const a = x < 0 ? -x : x; if (a < 0.6) return x; const y = 0.6 + 0.4 * Math.tanh((a - 0.6) / 0.4); return x < 0 ? -y : y; };

// song: { bpm, beats, loop (beat to loop back to, or null), events:[{t,d,m,v,i,pan,drum}] in beats, gain, room }
export class Player {
  constructor(song, sr = 32000) {
    this.song = song; this.sr = sr; this.spb = 60 / song.bpm;
    this.ev = song.events.slice().sort((a, b) => a.t - b.t);
    this.len = Math.round(song.beats * this.spb * sr);
    this.loopAt = song.loop === null || song.loop === undefined ? -1 : Math.round(song.loop * this.spb * sr);
    this.pos = 0; this.idx = 0; this.voices = []; this.rev = new Reverb(sr, song.room ?? 0.86, 0.4); this.ended = false;
  }
  get loopSeconds() { return this.loopAt < 0 ? 0 : (this.len - this.loopAt) / this.sr; }
  render(n) {
    const L = new Float32Array(n), R = new Float32Array(n), S = new Float32Array(n), sr = this.sr;
    let off = 0;
    while (off < n) {
      // start due events
      while (this.idx < this.ev.length && this.ev[this.idx].t * this.spb * sr <= this.pos) { const e = this.ev[this.idx++]; const bus = e.drum ? this.song.drums ?? 1 : e.lead ? this.song.lead ?? 1 : this.song.acc ?? 1; this.voices.push(new Voice({ ...e, v: e.v * bus, d: e.d * this.spb }, sr)); }
      let next = this.idx < this.ev.length ? Math.ceil(this.ev[this.idx].t * this.spb * sr) - this.pos : Infinity;
      let chunk = Math.min(n - off, Math.max(1, next), 512);
      if (this.loopAt >= 0) chunk = Math.min(chunk, this.len - this.pos);
      for (const v of this.voices) v.render(L, R, S, off, chunk);
      if (this.voices.some(v => v.done)) this.voices = this.voices.filter(v => !v.done);
      off += chunk; this.pos += chunk;
      if (this.loopAt >= 0 && this.pos >= this.len) {
        this.pos = this.loopAt; const lb = this.song.loop;
        this.idx = this.ev.findIndex(e => e.t >= lb - 1e-6); if (this.idx < 0) this.idx = this.ev.length;
      }
    }
    this.rev.run(S, L, R, n, this.song.wet ?? 1.5);
    const g = this.song.gain ?? 1;
    for (let i = 0; i < n; i++) { L[i] = soft(L[i] * g); R[i] = soft(R[i] * g); }
    if (this.loopAt < 0 && this.pos > this.len + sr * 2.5) this.ended = true;
    return [L, R];
  }
}
