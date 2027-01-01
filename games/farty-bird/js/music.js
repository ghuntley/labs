// "The Flight of the Bumble-Bean": one cheeky theme, dressed four ways.
// Rendered into seamless stereo loops, off the main thread.
import { rng } from './course.js';

export const MRATE = 24000;
const TAU = Math.PI * 2;
const hz = m => 440 * 2 ** ((m - 69) / 12);

// ---- instruments: each returns a mono Float32Array ----
const cache = new Map();
function inst(kind, m, dur) {
  const key = kind + m + ':' + dur.toFixed(2);
  let b = cache.get(key);
  if (!b) { b = INSTR[kind](hz(m), dur, m); cache.set(key, b); }
  return b;
}
const mk = d => new Float32Array(Math.max(1, Math.floor(d * MRATE)));

function additive(f, dur, parts, { att = 0.005, dec = 0, vib = 0, vibHz = 5.5, vibIn = 0.15, scoop = 0, bright = 0, tail = 0.05 }) {
  const out = mk(dur + tail), n = out.length;
  const K = parts.filter(([k]) => f * k < MRATE * 0.45);
  // Per-sample phase with optional vibrato; partial amps decay faster up high.
  let ph = 0;
  const amps = K.map(p => p[1]), ks = K.map(p => p[0]), ds = K.map(([k]) => dec + bright * (k - 1));
  const g = amps.slice();
  for (let i = 0; i < n; i++) {
    const t = i / MRATE;
    if ((i & 31) === 0) for (let j = 0; j < g.length; j++) g[j] = amps[j] * (ds[j] ? Math.exp(-t * ds[j]) : 1);
    const ff = f * (1 + vib * Math.sin(TAU * vibHz * t) * Math.min(1, t / vibIn) - scoop * Math.exp(-t * 30));
    ph += (ff / MRATE) * TAU;
    let v = 0;
    for (let j = 0; j < g.length; j++) v += SIN[((ph * ks[j] * SINN / TAU) | 0) & (SINN - 1)] * g[j];
    const e = (t < att ? t / att : 1) * (t > dur ? Math.max(0, 1 - (t - dur) / tail) : 1);
    out[i] = v * e;
  }
  return out;
}
const SINN = 4096, SIN = new Float32Array(SINN).map((_, i) => Math.sin((i / SINN) * TAU));
const harm = (...a) => a.map((v, i) => [i + 1, v]);

function pluck(f, dur, damp = 0.996, tone = 0.5, seed = 1) {
  const out = mk(dur), N = Math.max(2, Math.round(MRATE / f)), r = rng(seed + N), d = new Float32Array(N);
  let lp = 0;
  for (let i = 0; i < N; i++) { lp += ((r() * 2 - 1) - lp) * tone; d[i] = lp; }
  for (let i = 0, j = 0; i < out.length; i++) {
    const nx = (j + 1) % N; out[i] = d[j]; d[j] = (d[j] + d[nx]) * 0.5 * damp; j = nx;
  }
  const f2 = Math.min(400, out.length); for (let i = 0; i < f2; i++) out[out.length - 1 - i] *= i / f2;
  return out;
}

const INSTR = {
  tuba: (f, d) => additive(f, d, harm(1, 0.8, 0.55, 0.35, 0.2, 0.12, 0.06), { att: 0.02, dec: 2.5, bright: 0.8, scoop: 0.04, tail: 0.05 }),
  bassoon: (f, d) => additive(f, d, harm(0.5, 1, 0.8, 0.5, 0.45, 0.3, 0.15, 0.1), { att: 0.015, dec: 1.5, bright: 0.3, vib: 0.004, tail: 0.04 }),
  clarinet: (f, d) => additive(f, d, harm(1, 0.05, 0.6, 0.04, 0.35, 0.03, 0.2, 0.02, 0.1), { att: 0.02, vib: 0.005, tail: 0.05, dec: 0.6 }),
  accordion: (f, d) => {
    const p = harm(1, 0.7, 0.6, 0.45, 0.35, 0.3, 0.2, 0.15, 0.12, 0.1);
    const a = additive(f, d, p, { att: 0.02, tail: 0.05 }), b = additive(f * 1.006, d, p, { att: 0.02, tail: 0.05 });
    for (let i = 0; i < a.length; i++) a[i] = (a[i] + b[i]) * 0.4; return a;
  },
  pizz: (f, d) => pluck(f, Math.max(0.35, d), 0.992, 0.45),
  banjo: (f, d) => pluck(f, 0.5, 0.994, 0.9, 3),
  harp: (f, d) => additive(f, 0.5, harm(1, 0.5, 0.35, 0.3, 0.2, 0.2, 0.15, 0.1, 0.08), { att: 0.002, dec: 5, bright: 0.9, tail: 0.1 }), // harpsichord-ish
  strings: (f, d) => {
    const p = harm(1, 0.6, 0.45, 0.35, 0.25, 0.2, 0.14, 0.1);
    const a = additive(f, d, p, { att: 0.06, vib: 0.006, tail: 0.12 }), b = additive(f * 0.996, d, p, { att: 0.07, vib: 0.005, vibHz: 4.7, tail: 0.12 });
    for (let i = 0; i < a.length; i++) a[i] = (a[i] + b[i]) * 0.45; return a;
  },
  horn: (f, d) => additive(f, d, harm(1, 0.9, 0.8, 0.6, 0.45, 0.3, 0.2, 0.12), { att: 0.03, dec: 1.2, bright: 0.5, scoop: 0.03, vib: 0.004, tail: 0.07 }),
  glock: (f) => additive(f, 0.6, [[1, 1], [2.76, 0.4], [5.4, 0.15]], { att: 0.001, dec: 6, bright: 2, tail: 0.05 }),
  xylo: (f) => additive(f, 0.25, [[1, 1], [3, 0.5], [6.2, 0.1]], { att: 0.001, dec: 16, bright: 3 }),
  theremin: (f, d) => additive(f, d, harm(1, 0.25, 0.08), { att: 0.06, vib: 0.018, vibHz: 6, vibIn: 0.05, scoop: 0.06, tail: 0.1 }),
  synbass: (f, d) => additive(f, d, harm(1, 0.7, 0.6, 0.5, 0.4, 0.3, 0.25, 0.2), { att: 0.004, dec: 5, bright: 2.5 }),
  choir: (f, d) => additive(f, d, [1, 2, 3, 4, 5, 6, 7, 8].map(k => [k, Math.exp(-(((f * k - 750) / 350) ** 2)) + 0.5 * Math.exp(-(((f * k - 1150) / 300) ** 2)) + (k === 1 ? 0.4 : 0)]), { att: 0.12, vib: 0.008, tail: 0.2 }),
  whistle: (f, d) => additive(f, d, harm(1, 0.06), { att: 0.03, vib: 0.01, scoop: 0.05, tail: 0.05 }),
};

function drum(kind) {
  const key = 'drum' + kind;
  if (cache.has(key)) return cache.get(key);
  const r = rng(kind.length * 99);
  let o, lp = 0, hp = 0;
  const noise = () => r() * 2 - 1;
  if (kind === 'kick') { o = mk(0.25); let ph = 0; for (let i = 0; i < o.length; i++) { const t = i / MRATE; ph += (50 + 110 * Math.exp(-t * 35)) / MRATE; o[i] = Math.sin(ph * TAU) * Math.exp(-t * 14); } }
  if (kind === 'snare') { o = mk(0.2); for (let i = 0; i < o.length; i++) { const t = i / MRATE, n = noise(); lp += (n - lp) * 0.5; o[i] = (n - lp * 0.6) * Math.exp(-t * 22) * 0.7 + Math.sin(t * 190 * TAU) * Math.exp(-t * 30) * 0.5; } }
  if (kind === 'brush') { o = mk(0.12); for (let i = 0; i < o.length; i++) { const t = i / MRATE, n = noise(); lp += (n - lp) * 0.3; o[i] = (n - lp) * Math.exp(-t * 35) * Math.min(1, t * 200); } }
  if (kind === 'hat') { o = mk(0.06); for (let i = 0; i < o.length; i++) { const t = i / MRATE, n = noise(); const h = n - hp; hp = n; o[i] = h * Math.exp(-t * 70); } }
  if (kind === 'block') { o = mk(0.08); for (let i = 0; i < o.length; i++) { const t = i / MRATE; o[i] = (Math.sin(t * 900 * TAU) + 0.5 * Math.sin(t * 1450 * TAU)) * Math.exp(-t * 60); } }
  if (kind === 'timp') { o = mk(0.9); for (let i = 0; i < o.length; i++) { const t = i / MRATE; lp += (noise() - lp) * 0.1; o[i] = (Math.sin(t * 87 * TAU) + 0.5 * Math.sin(t * 131 * TAU) * Math.exp(-t * 4)) * Math.exp(-t * 4.5) + lp * Math.exp(-t * 20); } }
  if (kind === 'crash') { o = mk(1.4); for (let i = 0; i < o.length; i++) { const t = i / MRATE, n = noise(); const h = n - hp; hp = n; o[i] = h * Math.exp(-t * 3.2) * 0.6; } }
  if (kind === 'clap') { o = mk(0.15); for (let i = 0; i < o.length; i++) { const t = i / MRATE, n = noise(); lp += (n - lp) * 0.25; const e = t < 0.03 ? Math.exp(-((t % 0.01)) * 300) : Math.exp(-(t - 0.03) * 30); o[i] = (n - lp) * e; } }
  cache.set(key, o);
  return o;
}

// ---- score ----
// Melody as [beat, midi, len]. Written in F major, 4/4, cheeky and chromatic.
const A1 = [ // 8 bars
  [0, 72, 0.5], [0.5, 74, 0.5], [1, 72, 0.5], [1.5, 69, 0.5], [2, 65, 0.75], [3, 69, 0.5], [3.5, 72, 0.5],
  [4, 77, 0.75], [5, 76, 0.5], [5.5, 77, 0.5], [6, 74, 1.5],
  [8, 70, 0.5], [8.5, 74, 0.5], [9, 77, 0.5], [9.5, 74, 0.5], [10, 73, 0.5], [10.5, 74, 0.5], [11, 70, 0.75],
  [12, 69, 0.5], [12.5, 70, 0.5], [13, 71, 0.5], [13.5, 72, 0.5], [14, 67, 1.5],
  [16, 72, 0.5], [16.5, 74, 0.5], [17, 72, 0.5], [17.5, 69, 0.5], [18, 65, 0.75], [19, 69, 0.5], [19.5, 72, 0.5],
  [20, 78, 0.75], [21, 76, 0.5], [21.5, 78, 0.5], [22, 81, 0.5], [22.5, 78, 0.5], [23, 74, 0.75],
  [24, 79, 0.5], [24.5, 77, 0.5], [25, 74, 0.5], [25.5, 70, 0.5], [26, 76, 0.5], [26.5, 74, 0.5], [27, 72, 0.5], [27.5, 70, 0.5],
  [28, 67, 0.75], [29, 64, 0.5], [29.5, 67, 0.5], [30, 65, 1],
];
const B1 = [
  [0, 74, 1.5], [1.5, 73, 0.5], [2, 74, 0.5], [2.5, 77, 0.5], [3, 81, 1],
  [4, 79, 1.5], [5.5, 77, 0.5], [6, 76, 0.5], [6.5, 73, 0.5], [7, 69, 1],
  [8, 70, 0.5], [9, 70, 0.25], [9.5, 74, 0.5], [10, 77, 1], [11, 74, 0.75],
  [12, 72, 0.5], [13, 72, 0.25], [13.5, 77, 0.5], [14, 81, 1.5],
  [16, 83, 0.5], [16.5, 81, 0.5], [17, 79, 0.5], [17.5, 77, 0.5], [18, 74, 0.5], [18.5, 71, 0.5], [19, 74, 0.75],
  [20, 82, 0.5], [20.5, 81, 0.5], [21, 79, 0.5], [21.5, 76, 0.5], [22, 72, 1.5],
  [24, 77, 0.5], [24.5, 76, 0.5], [25, 77, 0.5], [25.5, 72, 0.5], [26, 78, 0.5], [26.5, 77, 0.5], [27, 78, 0.5], [27.5, 74, 0.5],
  [28, 79, 0.5], [28.5, 78, 0.5], [29, 79, 0.5], [29.5, 81, 0.5], [30, 82, 0.5], [30.5, 79, 0.5], [31, 76, 0.5], [31.5, 73, 0.5],
];
const CH = { F: [53, 57, 60], Dm: [50, 53, 57], Bb: [46, 50, 53], C7: [48, 52, 55, 58], D7: [50, 54, 57, 60], Gm: [43, 46, 50], A7: [45, 49, 52, 55], G7: [43, 47, 50, 53], C: [48, 52, 55] };
// two chords per bar
const PA = ['F', 'F', 'F', 'Dm', 'Bb', 'Bb', 'F', 'C7', 'F', 'F', 'D7', 'D7', 'Gm', 'C7', 'C7', 'F'];
const PB = ['Dm', 'Dm', 'A7', 'A7', 'Bb', 'Bb', 'F', 'F', 'G7', 'G7', 'C7', 'C7', 'F', 'D7', 'Gm', 'C7'];

export const SONGS = [
  { bpm: 138, key: 0, lead: 'accordion', lead2: 'clarinet', comp: 'banjo', bass: 'tuba', kit: 'polka', swing: 0, dbl: 'whistle' },
  { bpm: 126, key: 2, lead: 'clarinet', lead2: 'pizz', comp: 'harp', bass: 'bassoon', kit: 'tea', swing: 0, dbl: 'glock', arp: true },
  { bpm: 144, key: -2, lead: 'horn', lead2: 'strings', comp: 'strings', bass: 'tuba', kit: 'opera', swing: 0, dbl: 'choir', pad: 'strings' },
  { bpm: 132, key: 3, lead: 'theremin', lead2: 'xylo', comp: 'glock', bass: 'synbass', kit: 'space', swing: 0.12, dbl: 'xylo', arp: true },
  { bpm: 168, key: 5, lead: 'horn', lead2: 'accordion', comp: 'horn', bass: 'synbass', kit: 'fire', swing: 0, dbl: 'xylo' },
];

export function renderSong(idx, { sections = 2 } = {}) {
  const S = SONGS[idx], spb = 60 / S.bpm;
  const form = idx === 4 ? [[A1, PA, 0]] : [[A1, PA, 0], [B1, PB, 1]].slice(0, sections);
  const beats = form.length * 32, N = Math.round(beats * spb * MRATE);
  const L = new Float32Array(N), R = new Float32Array(N);
  const put = (b, beat, a, pan = 0) => {
    let sw = beat;
    if (S.swing && Math.abs((beat % 1) - 0.5) < 0.01) sw += S.swing;
    const s0 = Math.round(sw * spb * MRATE), gl = a * Math.min(1, 1 - pan), gr = a * Math.min(1, 1 + pan);
    for (let i = 0; i < b.length; i++) { const j = (s0 + i) % N; L[j] += b[i] * gl; R[j] += b[i] * gr; }
  };
  const note = (k, m, beat, len, a, pan) => put(inst(k, m + S.key, Math.round(len * spb * 50) / 50), beat, a, pan);
  const root = c => { let m = CH[c][0]; while (m > 47) m -= 12; while (m < 38) m += 12; return m; };
  const voicing = c => CH[c].map(m => { while (m < 57) m += 12; while (m > 69) m -= 12; return m; }).sort((x, y) => x - y);

  form.forEach(([mel, prog, sec], si) => {
    const o = si * 32;
    const lead = sec ? S.lead2 : S.lead;
    const lv = { accordion: 0.2, clarinet: 0.2, horn: 0.15, theremin: 0.2, pizz: 0.5, strings: 0.24, xylo: 0.3 }[lead] ?? 0.2;
    for (const [b, m, l] of mel) {
      const stac = lead === 'pizz' || lead === 'xylo' ? l : l * (l <= 0.5 ? 0.7 : 0.92);
      note(lead, m - (lead === 'horn' && idx === 2 ? 12 : 0), o + b, stac, lv, -0.15);
      if (sec || idx === 4) {
        const d = S.dbl, dm = d === 'glock' ? m + 12 : d === 'whistle' ? m + 12 : d === 'choir' ? m - 12 : m;
        if (d !== 'choir' || l >= 0.75) note(d, dm, o + b, stac, { glock: 0.07, whistle: 0.07, choir: 0.16, xylo: 0.14 }[d], 0.3);
      }
    }
    prog.forEach((c, h) => {
      const b0 = o + h * 2, rt = root(c), v = voicing(c), alt = h % 2 && prog[h - 1] === c;
      // oom
      const bm = alt ? (rt + 7 > 50 ? rt - 5 : rt + 7) : rt;
      if (S.kit === 'fire' || S.kit === 'space') for (let k = 0; k < 4; k++) note(S.bass, (k % 2 ? rt + 12 : rt), b0 + k * 0.5, 0.4, 0.2, 0);
      else {
        note(S.bass, S.bass === 'bassoon' ? bm + 12 : bm, b0, 0.8, S.bass === 'bassoon' ? 0.26 : 0.36, 0);
        if (S.kit === 'opera') note('tuba', bm + 12, b0 + 1, 0.4, 0.14, 0);
      }
      // pah
      if (S.arp) for (let k = 0; k < 4; k++) note(S.comp, v[k % v.length] + (S.comp === 'glock' ? 12 : 12 * (k === 3)), b0 + k * 0.5, 0.5, S.comp === 'glock' ? 0.06 : 0.11, 0.35);
      else for (const m of v) {
        const ca = { banjo: 0.16, strings: 0.07, horn: 0.045 }[S.comp] ?? 0.1;
        note(S.comp, m, b0 + 1, 0.4, ca, 0.3);
        if (S.comp === 'banjo') note('banjo', m, b0 + 1.5, 0.3, ca * 0.5, 0.4);
        if (S.kit === 'fire') { note(S.comp, m, b0 + 0.5, 0.3, ca, -0.3); note(S.comp, m, b0 + 1.5, 0.3, ca, 0.3); }
      }
      if (S.pad && h % 2 === 0) for (const m of v) note(S.pad, m - 12, b0, 3.8, 0.035, -0.4);
      // kit
      const K = (k, b, a, p = 0) => put(drum(k), b0 + b, a, p);
      switch (S.kit) {
        case 'polka': K('kick', 0, 0.5); K('snare', 1, 0.16, 0.1); K('hat', 0.5, 0.08, 0.4); K('hat', 1.5, 0.08, 0.4); if (h % 4 === 3) { K('block', 1.5, 0.14, -0.4); K('block', 1.75, 0.14, -0.4); } break;
        case 'tea': K('kick', 0, 0.25); K('brush', 1, 0.2, 0.2); if (h % 2) K('block', 1.5, 0.08, -0.3); break;
        case 'opera': if (h % 2 === 0) K('timp', 0, 0.4); K('brush', 1, 0.14); if (h === 0) K('crash', 0, 0.16, 0.3); if (h === 15) for (let k = 0; k < 8; k++) K('snare', k * 0.25, 0.06 + k * 0.02); break;
        case 'space': K('kick', 0, 0.5); K('clap', 1, 0.25, 0.1); K('hat', 0.5, 0.1, 0.4); K('hat', 1.5, 0.1, -0.4); if (h % 2) K('kick', 1.5, 0.3); break;
        case 'fire': K('kick', 0, 0.6); K('kick', 1, 0.6); K('snare', 1, 0.3); for (let k = 0; k < 4; k++) K('hat', k * 0.5, 0.1, 0.3); if (h % 8 === 0) K('crash', 0, 0.2); break;
      }
    });
  });

  // small room, wrapped so the loop stays seamless
  const taps = [[0.031, 0.22], [0.047, 0.18], [0.071, 0.14], [0.113, 0.1], [0.173, 0.07]];
  const wl = new Float32Array(N), wr = new Float32Array(N);
  for (const [d, g] of taps) {
    const o1 = Math.floor(d * MRATE), o2 = Math.floor(d * 1.13 * MRATE);
    for (let i = 0; i < N; i++) { wl[(i + o1) % N] += R[i] * g; wr[(i + o2) % N] += L[i] * g; }
  }
  let peak = 1e-6;
  for (let i = 0; i < N; i++) { L[i] += wl[i]; R[i] += wr[i]; peak = Math.max(peak, Math.abs(L[i]), Math.abs(R[i])); }
  const gain = 1.25 / peak;
  for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * gain) * 0.85; R[i] = Math.tanh(R[i] * gain) * 0.85; }
  if (cache.size > 900) cache.clear();
  return [L, R];
}
