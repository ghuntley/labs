// One theme for one life, re-scored for every chapter. Rendered to seamless stereo loops.
import { RATE, W, osc, hiss, pluck, bell, drum, metal, mtof, reseed, rnd } from './synth.js';

// The Zeus motif, in scale degrees (0 = tonic) and beats. Eight bars of four.
const THEME = [
  [0, 1.5], [4, 0.5], [4, 1], [5, 1], [4, 2], [2, 1], [3, 1],
  [4, 1.5], [7, 0.5], [9, 1], [7, 1], [8, 1], [6, 1], [4, 2],
  [5, 1.5], [4, 0.5], [3, 1], [5, 1], [4, 1.5], [3, 0.5], [2, 2],
  [1, 1], [2, 1], [3, 1], [1, 1], [0, 4],
];
// Chords that sit under each bar of the two phrases.
const HARM_A = [0, 0, 0, 4, 3, 0, 4, 0], HARM_B = [0, 4, 5, 4, 3, 0, 4, 0];
const COLOUR = { battle: { 1: 5, 5: 5 }, boss: { 5: 5 }, fate: { 1: 5, 5: 5 }, after: { 5: 5 }, olympus: { 1: 5 }, title: { 5: 5 }, dusk: { 1: 5, 5: 5 } };
const ANSWER = [
  [7, 1.5], [6, 0.5], [7, 1], [9, 1], [8, 2], [6, 1], [8, 1],
  [5, 1.5], [7, 0.5], [9, 1], [7, 1], [8, 4],
  [3, 1], [5, 1], [7, 1.5], [5, 0.5], [4, 1], [2, 1], [4, 2],
  [1, 1], [3, 1], [1, 1], [-1, 1], [0, 4],
];
const MODES = { major: [0, 2, 4, 5, 7, 9, 11], minor: [0, 2, 3, 5, 7, 8, 10], dorian: [0, 2, 3, 5, 7, 9, 10], phryg: [0, 1, 4, 5, 7, 8, 10], harm: [0, 2, 3, 5, 7, 8, 11] };
const deg = (root, mode, d) => { const M = MODES[mode], o = Math.floor(d / 7); return root + M[((d % 7) + 7) % 7] + 12 * o; };

// chords: one scale degree per bar
export const SONGS = {
  title: { bpm: 84, root: 50, mode: 'dorian', lead: 'horn', lead2: 'choirLead', pad: 'str', arp: 8, drums: 'slow', bass: 'long', choir: 0.8 },
  void: { bpm: 50, root: 38, mode: 'minor', chords: [0, 0, 5, 0], pad: 'drone', bells: 0.25, bars: 4 },
  dread: { bpm: 66, root: 45, mode: 'phryg', chords: [0, 1, 0, 1, 0, 5, 1, 0], pad: 'low', arp: 4, arpPat: [0, 1, 0, 4], drums: 'heart', bass: 'pulse', lead: null, lead2: 'reedLow', sparse: true },
  cave: { bpm: 92, root: 55, mode: 'major', lead: 'flute', lead2: 'lyre', arp: 8, pad: 'soft', drums: 'hand', bass: 'pluck' },
  hall: { bpm: 108, root: 52, mode: 'phryg', lead: 'reed', lead2: 'lyre', arp: 8, arpPat: [0, 2, 4, 2, 7, 4, 2, 1], pad: 'low', drums: 'sneak', bass: 'walk' },
  pit: { bpm: 76, root: 40, mode: 'harm', chords: [0, 5, 3, 4, 0, 5, 5, 4], lead: null, lead2: 'hornLow', pad: 'low', choir: 0.7, arp: 4, drums: 'anvil', bass: 'pulse' },
  battle: { bpm: 138, root: 50, mode: 'minor', lead: 'brass', lead2: 'strings', ost: 8, pad: 'str', drums: 'war', bass: 'drive', choir: 0.5 },
  boss: { bpm: 150, root: 49, mode: 'harm', lead: 'brass', lead2: 'choirLead', ost: 16, pad: 'str', drums: 'war2', bass: 'drive', choir: 1 },
  olympus: { bpm: 100, root: 53, mode: 'major', lead: 'flute', lead2: 'horn', arp: 8, pad: 'str', drums: 'march', bass: 'walk', choir: 0.4, glock: true },
  dusk: { bpm: 60, root: 50, mode: 'minor', lead: 'lyreSlow', lead2: 'flute', arp: 4, pad: 'soft', bass: 'long' },
  fate: { bpm: 126, root: 47, mode: 'harm', lead: 'choirLead', lead2: 'strings', arp: 16, arpPat: [0, 4, 7, 9, 7, 4, 2, 4], ost: 8, pad: 'str', drums: 'fate', bass: 'drive', choir: 0.9, glock: true },
  after: { bpm: 96, root: 50, mode: 'major', lead: 'lyre', lead2: 'full', arp: 8, pad: 'str', drums: 'gentle', bass: 'long', choir: 0.6, glock: true },
};

class Mix {
  constructor(sec) { this.n = Math.ceil(sec * RATE); this.len = this.n + RATE * 4; this.L = new Float32Array(this.len); this.R = new Float32Array(this.len); this.tmp = new Float32Array(RATE * 8); this.sL = new Float32Array(this.len); this.sR = new Float32Array(this.len); }
  // Render a mono voice and place it.
  put(t, dur, pan, rev, fn, vol = 1) {
    const n = Math.min(this.tmp.length, Math.ceil(dur * RATE) + 8), b = this.tmp.subarray(0, n); b.fill(0); fn(b);
    const i0 = Math.floor(t * RATE), gl = Math.cos(((pan + 1) * Math.PI) / 4) * vol * 1.41, gr = Math.sin(((pan + 1) * Math.PI) / 4) * vol * 1.41;
    for (let i = 0; i < n; i++) { const v = b[i]; if (v === 0) continue; const j = i0 + i; if (j >= this.len) break; this.L[j] += v * gl; this.R[j] += v * gr; if (rev) { this.sL[j] += v * gl * rev; this.sR[j] += v * gr * rev; } }
  }
  done(loop = true, peak = 0.8) {
    reverb(this.sL, this.L, 0); reverb(this.sR, this.R, 23);
    const n = loop ? this.n : this.len, L = this.L.slice(0, n), R = this.R.slice(0, n);
    if (loop) for (let i = n; i < this.len; i++) { L[(i - n) % n] += this.L[i]; R[(i - n) % n] += this.R[i]; }
    let m = 1e-6; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(L[i]), Math.abs(R[i]));
    const k = 1.25 / m;
    for (let i = 0; i < n; i++) { L[i] = (Math.tanh(L[i] * k) / Math.tanh(1.25)) * peak; R[i] = (Math.tanh(R[i] * k) / Math.tanh(1.25)) * peak; }
    return [L, R];
  }
}
export { Mix };
function reverb(inp, out, sp) {
  const combs = [1116, 1188, 1277, 1356, 1422, 1491].map(d => ({ b: new Float32Array(Math.floor(((d + sp) * RATE) / 44100 * 1.3)), i: 0, z: 0 }));
  const aps = [556, 441, 341].map(d => ({ b: new Float32Array(Math.floor(((d + sp) * RATE) / 44100)), i: 0 }));
  for (let n = 0; n < inp.length; n++) {
    const x = inp[n] * 0.12; let y = 0;
    for (const c of combs) { const o = c.b[c.i]; c.z = o * 0.7 + c.z * 0.3; c.b[c.i] = x + c.z * 0.86; if (++c.i >= c.b.length) c.i = 0; y += o; }
    for (const a of aps) { const o = a.b[a.i]; a.b[a.i] = y + o * 0.5; y = o - y; if (++a.i >= a.b.length) a.i = 0; }
    out[n] += y * 0.9;
  }
}

// ---------------------------------------------------------------- instruments
export const INST = {
  lyre: (b, f, d, v) => pluck(b, 0, f, { vol: 0.5 * v, len: Math.min(2.2, d + 0.9), bright: 0.6 }),
  lyreSlow: (b, f, d, v) => { pluck(b, 0, f, { vol: 0.55 * v, len: 2.6, bright: 0.4, decay: 0.998 }); },
  harp: (b, f, d, v) => pluck(b, 0, f, { vol: 0.4 * v, len: Math.min(1.6, d + 0.6), bright: 0.35 }),
  flute: (b, f, d, v) => { osc(b, 0, d + 0.12, f, { wave: W.flute, vol: 0.3 * v, a: 0.06, r: 0.14, vib: 0.007, vibHz: 5.2 }); hiss(b, 0, Math.min(d, 0.5), { vol: 0.03 * v, fc: f * 2, q: 3, a: 0.03, curve: 1 }); },
  reed: (b, f, d, v) => osc(b, 0, d + 0.05, (u, t) => f * (t < 0.05 ? 0.97 + t * 0.6 : 1), { wave: W.reed, vol: 0.2 * v, a: 0.03, r: 0.08, vib: 0.01, vibHz: 6, lp: 2200 }),
  reedLow: (b, f, d, v) => INST.reed(b, f / 2, d, v),
  horn: (b, f, d, v) => { for (const dt of [-6, 6]) osc(b, 0, d + 0.2, f, { wave: W.brass, vol: 0.16 * v, a: 0.09, r: 0.25, lp: 1500, lp1: 900, detune: dt, vib: 0.004 }); },
  hornLow: (b, f, d, v) => INST.horn(b, f / 2, d, v * 1.2),
  brass: (b, f, d, v) => { for (const dt of [-9, 0, 9]) osc(b, 0, d + 0.08, f, { wave: W.brass, vol: 0.12 * v, a: 0.025, d: 0.25, s: 0.7, r: 0.1, lp: 3800, lp1: 1600, detune: dt, vib: 0.004 }); },
  strings: (b, f, d, v) => { for (const dt of [-10, 0, 10]) osc(b, 0, d + 0.15, f, { wave: W.str, vol: 0.1 * v, a: 0.07, r: 0.18, lp: 3200, detune: dt, vib: 0.006, vibHz: 5.6, ph: rnd() }); },
  spic: (b, f, d, v) => { for (const dt of [-8, 8]) osc(b, 0, Math.min(0.22, d + 0.05), f, { wave: W.str, vol: 0.16 * v, a: 0.008, curve: 2, lp: 2600, lp1: 700, detune: dt }); },
  choirLead: (b, f, d, v) => { for (const dt of [-11, 0, 11]) osc(b, 0, d + 0.3, f, { wave: W.choir, vol: 0.13 * v, a: 0.12, r: 0.35, vib: 0.008, vibHz: 5 + dt * 0.05, detune: dt, ph: rnd() }); },
  full: (b, f, d, v) => { INST.horn(b, f, d, v * 0.8); INST.strings(b, f * 2, d, v * 0.6); INST.choirLead(b, f, d, v * 0.6); },
  glock: (b, f, d, v) => bell(b, 0, f, { vol: 0.12 * v, len: 1.2 }),
};
export function pad(b, f, d, kind, v = 1) {
  const o = { str: [W.str, 1400, 0.5, 0.07], soft: [W.warm, 1200, 0.8, 0.09], low: [W.saw, 420, 0.7, 0.09], drone: [W.warm, 500, 1.5, 0.14], choir: [W.choir, 0, 0.5, 0.07] }[kind];
  for (const dt of [-8, 8]) osc(b, 0, d + o[2], f, { wave: o[0], vol: o[3] * v, a: o[2], r: o[2] * 1.2, lp: o[1], detune: dt, ph: rnd(), vib: kind === 'choir' ? 0.006 : 0 });
}
export const DR = {
  taiko: (b, v = 1) => { drum(b, 0, { f: 130, f1: 52, len: 0.7, vol: 0.9 * v, skin: 0.5, tone: 700 }); },
  kick: (b, v = 1) => drum(b, 0, { f: 150, f1: 48, len: 0.3, vol: 0.8 * v, skin: 0.2 }),
  tom: (b, v = 1, f = 180) => drum(b, 0, { f, f1: f * 0.6, len: 0.3, vol: 0.5 * v, skin: 0.4, tone: 1500 }),
  snare: (b, v = 1) => { hiss(b, 0, 0.2, { vol: 0.45 * v, fc: 2200, q: 0.7, curve: 3 }); drum(b, 0, { f: 240, f1: 170, len: 0.1, vol: 0.3 * v, skin: 0 }); },
  frame: (b, v = 1) => drum(b, 0, { f: 200, f1: 110, len: 0.25, vol: 0.45 * v, skin: 0.5, tone: 1800 }),
  tek: (b, v = 1) => { hiss(b, 0, 0.06, { vol: 0.3 * v, fc: 3200, q: 2, curve: 2 }); osc(b, 0, 0.05, 700, { vol: 0.12 * v, curve: 3 }); },
  shaker: (b, v = 1) => hiss(b, 0, 0.07, { vol: 0.12 * v, fc: 6000, type: 'hp', a: 0.015, curve: 2 }),
  cymbal: (b, v = 1) => hiss(b, 0, 1.8, { vol: 0.16 * v, fc: 5000, type: 'hp', curve: 3 }),
  anvil: (b, v = 1) => metal(b, 0, 1250, 0.07 * v, 0.7),
  tick: (b, v = 1) => osc(b, 0, 0.03, 1800, { vol: 0.15 * v, curve: 3 }),
};
// 16 steps per bar: [inst, pattern, vol]
const PAT = {
  slow: [['taiko', 'x.......x.....x.', 0.7], ['frame', '....x.......x...', 0.5]],
  heart: [['kick', 'x..x............', 0.6]],
  hand: [['frame', 'x.....x...x.....', 0.6], ['tek', '...x..x.x...x.x.', 0.5], ['shaker', '..x...x...x...x.', 0.8]],
  sneak: [['frame', 'x..x..x...x.....', 0.8], ['tek', '..x..x..x..x.xx.', 0.7], ['shaker', 'x.x.x.x.x.x.x.x.', 0.6]],
  anvil: [['taiko', 'x.....x.x.......', 0.8], ['anvil', '....x.......x..x', 0.8], ['tom', '..........x.x...', 0.5]],
  war: [['taiko', 'x.....x.x.......', 1], ['kick', 'x...x...x...x...', 0.6], ['snare', '....x.......x..x', 0.7], ['tom', '..........x.x.xx', 0.6], ['shaker', 'x.x.x.x.x.x.x.x.', 0.8]],
  war2: [['taiko', 'x..x..x.x..x..x.', 1], ['snare', '....x.......x.xx', 0.8], ['tom', 'x.xxx.x.x.xxx.xx', 0.5], ['kick', 'x...x...x...x...', 0.7]],
  march: [['frame', 'x.......x.x.....', 0.7], ['snare', '....x.......x...', 0.3], ['shaker', 'x.x.x.x.x.x.x.x.', 0.7]],
  fate: [['taiko', 'x.....x...x.....', 0.9], ['tick', 'x.x.x.x.x.x.x.x.', 0.8], ['snare', '........x.......', 0.6], ['tom', '............x.x.', 0.5]],
  gentle: [['frame', 'x.......x.......', 0.5], ['shaker', '..x...x...x...x.', 0.7], ['tek', '....x.......x...', 0.35]],
};

export function renderSong(id, { bars } = {}) {
  const S = SONGS[id]; reseed(id.length * 977 + S.bpm);
  const beat = 60 / S.bpm, bar = beat * 4, nb = bars ?? S.bars ?? 16;
  const M = new Mix(nb * bar);
  const N = d => deg(S.root, S.mode, d);
  // cache identical notes: synthesis is the expensive part
  const memo = new Map();
  const note = (inst, m, t, d, v, pan = 0, rev = 0.3) => {
    const key = inst + m + ':' + d.toFixed(2); let c = memo.get(key);
    if (!c) { c = new Float32Array(Math.ceil(Math.min(7.5, d + 2.8) * RATE)); INST[inst](c, mtof(m), d, 1); let e = c.length; while (e > 1 && c[e - 1] === 0) e--; c = c.slice(0, e); memo.set(key, c); }
    M.put(t, c.length / RATE, pan, rev, b => b.set(c.subarray(0, b.length)), v);
  };
  const hit = (inst, t, v, pan = 0, rev = 0.15) => {
    let c = memo.get(inst); if (!c) { c = new Float32Array(RATE * 2); DR[inst](c, 1); let e = c.length; while (e > 1 && c[e - 1] === 0) e--; c = c.slice(0, e); memo.set(inst, c); }
    M.put(t, c.length / RATE, pan, rev, b => b.set(c.subarray(0, b.length)), v);
  };
  const padNote = (kind, m, t, d, v, pan) => {
    const key = 'p' + kind + m + d.toFixed(2); let c = memo.get(key);
    if (!c) { c = new Float32Array(Math.ceil(Math.min(7.9, d + 1.6) * RATE)); pad(c, mtof(m), Math.min(6.3, d), kind, 1); memo.set(key, c); }
    M.put(t, c.length / RATE, pan, 0.5, b => b.set(c.subarray(0, b.length)), v);
  };

  for (let i = 0; i < nb; i++) {
    const t = i * bar, second = i >= 8;
    const melodic = second ? !!S.lead2 : !!S.lead;
    let ch = !melodic && S.chords ? S.chords[i % 8] : (second && S.lead ? HARM_B : HARM_A)[i % 8];
    if (melodic && !(second && S.lead) && COLOUR[id]?.[i % 8] != null) ch = COLOUR[id][i % 8];
    const tri = [ch, ch + 2, ch + 4];
    const lift = second ? 1.15 : 1;
    // keep voicings in a comfortable register
    const reg = (m, lo) => { while (m < lo) m += 12; while (m >= lo + 12) m -= 12; return m; };
    if (S.pad) tri.forEach((d, k) => padNote(S.pad, reg(N(d), S.pad === 'low' || S.pad === 'drone' ? 40 : 52), t, bar, 1, (k - 1) * 0.5));
    if (S.choir && (second || S.choir > 0.8 || !S.lead)) tri.forEach((d, k) => padNote('choir', reg(N(d), 57), t, bar, S.choir, (k - 1) * -0.6));
    const bm = reg(N(ch), 33);
    const bass = (tt, d, m = bm, v = 1) => M.put(tt, d + 0.1, 0, 0, b => { osc(b, 0, d, mtof(m), { wave: W.warm, vol: 0.32 * v, a: 0.01, r: Math.min(0.1, d * 0.4), d: 0.3, s: 0.6 }); osc(b, 0, d, mtof(m), { vol: 0.25 * v, a: 0.01, r: 0.08 }); });
    if (S.bass === 'long') bass(t, bar * 0.98);
    else if (S.bass === 'pulse') for (let k = 0; k < 4; k++) bass(t + k * beat, beat * 0.8, bm, k ? 0.6 : 1);
    else if (S.bass === 'drive') for (let k = 0; k < 8; k++) bass(t + (k * beat) / 2, beat * 0.45, k === 7 ? bm + 12 : bm, k % 2 ? 0.7 : 1);
    else if (S.bass === 'walk') [0, 4, 7, 4].forEach((d, k) => bass(t + k * beat, beat * 0.7, reg(N(ch + (d === 7 ? 0 : d)), 33) + (d === 7 ? 12 : 0), 0.8));
    else if (S.bass === 'pluck') [0, 1.5, 2.5].forEach((k, j) => note('lyre', bm + 12 + (j === 2 ? 7 : 0), t + k * beat, 0.5, 0.8, 0, 0.1));
    if (S.arp) {
      const pat = S.arpPat || [0, 4, 7, 9, 11, 9, 7, 4], step = bar / S.arp;
      for (let k = 0; k < S.arp; k++) { if (S.sparse && k % 2 && rnd() < 0.5) continue; note('harp', reg(N(ch), 50) + (N(ch + pat[k % pat.length]) - N(ch)), t + k * step, 0.3, (k % 4 ? 0.4 : 0.55) * (S.arp > 8 ? 0.7 : 1), k % 2 ? 0.45 : -0.45, 0.35); }
    }
    if (S.ost) {
      const pat = [0, 0, 7, 0, 4, 0, 7, 4], step = bar / S.ost;
      for (let k = 0; k < S.ost; k++) { const d = ch + pat[k % 8]; note('spic', reg(N(ch), 48) + (N(d) - N(ch)), t + k * step, step, (k % 4 === 0 ? 0.9 : 0.55) * lift, -0.3, 0.2); if (second && k % 2 === 0) note('spic', reg(N(ch + 4), 64), t + k * step, step, 0.4, 0.4, 0.2); }
    }
    if (S.bells) for (let k = 0; k < 8; k++) if (rnd() < S.bells) note('glock', N([0, 2, 4, 7, 9][Math.floor(rnd() * 5)]) + 36, t + (k * beat) / 2, 1, 0.8, rnd() * 1.6 - 0.8, 0.9);
    if (S.glock && i % 2 === 1) [0, 2, 4].forEach((d, k) => note('glock', reg(N(ch + d), 84), t + beat * (2.5 + k * 0.5), 1, 0.5, 0.5, 0.6));
    if (S.drums) {
      for (const [inst, p, v] of PAT[S.drums]) for (let k = 0; k < 16; k++) if (p[k] === 'x') hit(inst, t + (k * beat) / 4, v * lift * (k % 4 ? 0.85 : 1), inst === 'tom' ? (k % 3 - 1) * 0.4 : inst === 'shaker' || inst === 'tek' ? 0.35 : 0);
      if ((S.drums.startsWith('war') || S.drums === 'fate')) { if (i % 4 === 0) hit('cymbal', t, 1, 0.2, 0.3); if (i % 4 === 3) for (let k = 12; k < 16; k++) hit('snare', t + (k * beat) / 4, 0.4 + (k - 12) * 0.15); }
    }
  }
  // melody
  const play = (mel, inst, start, oct, v) => {
    if (!inst) return; let b = 0;
    for (const [d, len] of mel) {
      const t = start + b * beat; b += len; if (t >= nb * bar - 0.01) break;
      if (S.sparse && rnd() < 0.4) continue;
      let m = N(d) + oct; note(inst, m, t, len * beat * 0.95, v, 0.1, 0.4);
    }
  };
  const base = S.root < 45 ? 24 : 12;
  const octFor = inst => base + ({ brass: 0, horn: 0, hornLow: 12, reedLow: 12, choirLead: 12, strings: 12, flute: 12, full: 12 }[inst] ?? 12) - (S.root > 54 && inst !== 'flute' ? 12 : 0);
  play(THEME, S.lead, 0, octFor(S.lead), 1);
  if (nb > 8) { play(S.lead ? ANSWER : THEME, S.lead2, 8 * bar, octFor(S.lead2), 1.05); if (S.drums?.startsWith('war')) play(ANSWER, 'brass', 8 * bar, base, 0.6); }
  return M.done(true, { void: 0.5, dusk: 0.55, dread: 0.6, cave: 0.65, title: 0.7 }[id] ?? 0.8);
}
