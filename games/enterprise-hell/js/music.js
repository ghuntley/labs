// "Hold Music for the End of the World": one lounge theme in five arrangements.
import { RATE, I, D, reseed, rnd } from './synth.js';

// Chords as [bass midi, ...voicing]. Written in F.
const CH = {
  F: [41, 57, 60, 64, 67], Am: [45, 55, 60, 64, 67], Bb: [46, 57, 62, 65, 69], Bbm: [46, 56, 61, 65, 68], Gm: [43, 58, 62, 65, 69], C: [48, 58, 62, 64, 69],
  Dm: [38, 57, 60, 65, 69], A7: [45, 55, 61, 64, 70], Eb: [39, 58, 61, 65, 67], D7: [38, 54, 60, 63, 69], G7: [43, 59, 62, 65, 69], Cs: [48, 58, 60, 65, 67],
};
const FORM = {
  A: ['F', 'Am', 'Bb', 'Bbm', 'Am', 'D7', 'Gm', 'C'],
  B: ['Dm', 'G7', 'Gm', 'C', 'F', 'Eb', 'Gm', 'Cs'],
  C: ['Dm', 'Dm', 'Bb', 'A7', 'Dm', 'Gm', 'Eb', 'A7'],
};
// [step, midi, len] in eighths... stored on a 16th grid, 8 bars each
const mel = str => { const out = []; str.trim().split('|').forEach((bar, b) => bar.trim().split(/\s+/).forEach(tok => { if (tok === '-') return; const [s, n, l] = tok.split(':'); out.push([b * 16 + +s, nm(n), +l]); })); return out; };
const N = { c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11 };
function nm(s) { const m = /^([a-g])([#b]?)(\d)$/.exec(s); return 12 * (+m[3] + 1) + N[m[1]] + (m[2] === '#' ? 1 : m[2] === 'b' ? -1 : 0); }
const MEL = {
  A: mel(`0:a4:3 3:c5:3 6:e5:4 10:d5:2 12:c5:4 | 0:g4:6 6:a4:2 8:c5:6 | 0:d5:3 3:f5:3 6:a5:4 10:g5:2 12:f5:4 | 0:ab5:6 6:f5:2 8:db5:8 |
          0:c5:3 3:e5:3 6:g5:4 10:e5:2 12:c5:4 | 0:f#5:6 6:eb5:2 8:c5:4 12:a4:4 | 0:bb4:3 3:d5:3 6:f5:4 10:e5:2 12:d5:4 | 0:e5:6 6:d5:2 8:bb4:4 12:g4:4`),
  B: mel(`0:f5:2 2:e5:2 4:d5:4 8:a4:4 12:d5:4 | 0:b4:6 6:d5:2 8:f5:8 | 0:g5:2 2:f5:2 4:d5:4 8:bb4:4 12:d5:4 | 0:e5:6 6:g5:2 8:bb5:8 |
          0:a5:6 6:g5:2 8:e5:4 12:c5:4 | 0:g5:6 6:f5:2 8:db5:8 | 0:d5:3 3:f5:3 6:a5:6 12:g5:4 | 0:f5:8 8:e5:4 12:c5:4`),
  C: mel(`0:d5:2 3:d5:1 4:f5:2 6:a5:2 10:ab5:2 12:a5:4 | 0:d5:2 3:d5:1 4:f5:2 6:e5:2 8:c#5:6 | 0:d5:2 3:d5:1 4:f5:2 6:bb5:2 10:a5:2 12:f5:4 | 0:e5:4 4:g5:4 8:c#5:8 |
          0:a5:2 3:a5:1 4:f5:2 6:d5:2 10:e5:2 12:f5:4 | 0:g5:2 3:g5:1 4:bb5:2 6:a5:2 8:g5:6 | 0:g5:3 3:f5:3 6:eb5:4 10:db5:6 | 0:c#5:2 2:e5:2 4:g5:2 6:a5:2 8:bb5:4 12:a5:4`),
};

export const SONGS = {
  // title: full bossa lounge
  title: { bpm: 118, form: 'AB', lead: ['vibes', 'flute'], comp: 'guitar', style: 'bossa', dbl: 'marimba' },
  // working day: lighter, leaves room for effects
  day: { bpm: 112, form: 'AABA', lead: ['flute', 'vibes'], comp: 'rhodes', style: 'bossa', soft: true },
  // afternoon in the upper half of the career: funkier
  climb: { bpm: 120, form: 'ABAB', lead: ['clav', 'brass'], comp: 'rhodes', style: 'funk', key: 2 },
  // a vendor is in the building
  danger: { bpm: 138, form: 'CC', lead: ['pizz', 'clar'], comp: 'pizz', style: 'sneak' },
  // in the zone / pizza party
  hype: { bpm: 132, form: 'AB', lead: ['brass', 'brass'], comp: 'organ', style: 'disco', key: 3, dbl: 'vibes' },
  // evening summary
  night: { bpm: 76, form: 'A', lead: ['vibes', 'vibes'], comp: 'rhodes', style: 'slow', key: -2 },
};
const STYLE = {
  bossa: { kick: [0, 6, 8, 14], rim: [0, 3, 6, 10, 12], shaker: [0, 2, 4, 6, 8, 10, 12, 14], bass: [[0, 0, 5], [6, 7, 2], [8, 7, 5], [14, 0, 2]], comp: [[0, 3], [3, 2], [6, 3], [10, 2], [12, 3]] },
  funk: { kick: [0, 7, 10], snare: [4, 12], hat: [0, 2, 4, 6, 8, 10, 12, 14], ohat: [14], bass: [[0, 0, 2], [3, 12, 1], [6, 0, 1], [8, 7, 2], [10, 10, 2], [12, 12, 1], [14, 7, 2]], comp: [[2, 1], [6, 2], [11, 1], [14, 2]] },
  sneak: { kick: [0, 8], rim: [4, 12], shaker: [2, 6, 10, 14], tom: [14], bass: [[0, 0, 2], [4, 7, 2], [6, 8, 2], [8, 7, 2], [12, 3, 2], [14, 1, 2]], comp: [[4, 1], [12, 1]] },
  disco: { kick: [0, 4, 8, 12], clap: [4, 12], snare: [4, 12], ohat: [2, 6, 10, 14], hat: [1, 3, 5, 7, 9, 11, 13, 15], bass: [[0, 0, 2], [2, 12, 2], [4, 0, 2], [6, 12, 2], [8, 0, 2], [10, 12, 2], [12, 7, 2], [14, 12, 2]], comp: [[0, 2], [3, 2], [6, 2], [10, 3]] },
  slow: { brush: [4, 12], kick: [0], bass: [[0, 0, 10], [10, 7, 6]], comp: [[0, 14]] },
};
const DRUMS = ['kick', 'snare', 'rim', 'hat', 'ohat', 'shaker', 'brush', 'clap', 'tom'];
const DV = { kick: 0.8, snare: 0.5, rim: 0.4, hat: 0.3, ohat: 0.35, shaker: 0.4, brush: 0.5, clap: 0.45, tom: 0.4 };

// Renders bars of a song into stems. Exposed so longer arrangements can reuse it.
export function renderBars(S, form, { tail = 2.5, onBar } = {}) {
  const st = 60 / S.bpm / 4, bars = form.length * 8, N = Math.ceil((bars * 16 * st + tail) * RATE);
  const bus = { lead: new Float32Array(N), comp: new Float32Array(N), bass: new Float32Array(N), drum: new Float32Array(N), dbl: new Float32Array(N) };
  for (let bar = 0; bar < bars; bar++) {
    const sec = form[bar >> 3], bi = bar & 7, cfg = { ...S, ...(onBar?.(bar) ?? {}) };
    if (cfg.mute) continue;
    const sty = STYLE[cfg.style], key = cfg.key ?? 0, [root, ...voic] = CH[FORM[sec][bi]];
    const T0 = s => (bar * 16 + s + (cfg.swing && s % 4 === 2 ? cfg.swing : 0)) * st;
    const lead = cfg.lead[sec === 'A' || (sec === 'C' && (bar >> 3) % 2 === 0) ? 0 : 1];
    if (!cfg.noLead) for (const [s, m, l] of MEL[sec]) {
      if (s < bi * 16 || s >= bi * 16 + 16) continue;
      const t = T0(s - bi * 16), mm = m + key + (cfg.oct ?? 0);
      I[lead](bus.lead, t, mm, l * st * 0.95, 0.5);
      if (cfg.dbl && (sec !== 'A' || bar >= 8 || cfg.always)) I[cfg.dbl](bus.dbl, t, mm + 12, l * st, 0.22);
    }
    if (!cfg.noComp) for (const [s, l] of sty.comp) voic.forEach((m, i) => I[cfg.comp](bus.comp, T0(s) + (cfg.comp === 'guitar' || cfg.style === 'slow' ? i * 0.012 : 0), m + key, l * st, cfg.comp === 'organ' ? 0.12 : 0.16));
    if (cfg.pad) voic.forEach(m => I.pad(bus.comp, T0(0), m + key, 16 * st, 0.12));
    let r = root + key; while (r > 47) r -= 12; while (r < 34) r += 12;
    if (!cfg.noBass) for (const [s, iv, l] of sty.bass) I[cfg.style === 'funk' || cfg.style === 'disco' ? 'sbass' : cfg.style === 'sneak' ? 'pizz' : 'bass'](bus.bass, T0(s), r + iv - (iv === 10 && !/m|7|C|Eb/.test(FORM[sec][bi]) ? 3 : 0) + (cfg.style === 'sneak' ? 12 : 0), l * st, 0.6);
    if (!cfg.noDrums) {
      for (const d of DRUMS) for (const s of sty[d] ?? []) { if (cfg.soft && d === 'rim' && s % 2) continue; D[d](bus.drum, T0(s), DV[d] * (0.85 + rnd() * 0.2) * (cfg.soft ? 0.7 : 1)); }
      if (bi === 7 && cfg.style !== 'slow' && !cfg.soft) for (let s = 12; s < 16; s++) D.snare(bus.drum, T0(s), 0.15 + (s - 12) * 0.08);
      if (bi === 0 && (cfg.style === 'disco' || cfg.crash)) D.crash(bus.drum, T0(0), 0.6);
    }
  }
  return { bus, st, len: Math.round(bars * 16 * st * RATE) };
}
export function mixDown({ bus, st }, N, wrap, level = 0.16) {
  const L = new Float32Array(N), R = new Float32Array(N), n = bus.lead.length;
  const d1 = Math.round(st * 3 * RATE), d2 = Math.round(st * 4.5 * RATE) | 0, rv = [1557, 1617, 1491, 1422].map(x => Math.round(x * 0.9));
  // cheap stereo room
  const send = new Float32Array(n); for (let i = 0; i < n; i++) send[i] = bus.lead[i] * 0.5 + bus.comp[i] * 0.5 + bus.dbl[i] * 0.4 + bus.drum[i] * 0.08;
  const verb = off => { const o = new Float32Array(n); for (const d0 of rv) { const d = d0 + off; const line = new Float32Array(d); let p = 0, z = 0; for (let i = 0; i < n; i++) { const y = line[p]; z += (y - z) * 0.35; line[p] = send[i] + z * 0.78; o[i] += y * 0.25; p = (p + 1) % d; } } return o; };
  const vl = verb(0), vr = verb(23);
  for (let i = 0; i < n; i++) {
    if (!wrap && i >= N) break;
    const j = wrap ? i % N : i, c = bus.bass[i] * 0.75 + bus.drum[i] * 0.6;
    const e1 = i >= d1 ? bus.lead[i - d1] * 0.16 : 0, e2 = i >= d2 ? bus.lead[i - d2] * 0.1 : 0;
    L[j] += c + bus.lead[i] * 0.6 + e2 + bus.comp[i] * 0.8 + bus.dbl[i] * 0.35 + vl[i] * 0.5;
    R[j] += c + bus.lead[i] * 0.55 + e1 + bus.comp[i] * 0.6 + bus.dbl[i] * 0.6 + vr[i] * 0.5;
  }
  let ss = 0; for (let i = 0; i < N; i++) ss += L[i] * L[i] + R[i] * R[i];
  const g = level / (Math.sqrt(ss / (2 * N)) || 1);
  for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i] * g); R[i] = Math.tanh(R[i] * g); }
  return [L, R];
}
export function renderSong(id) {
  const S = SONGS[id]; reseed(id.length * 7 + S.bpm);
  const r = renderBars(S, S.form, { onBar: bar => (S.form.length > 2 && bar >= 8 && bar < 16 ? { lead: ['vibes', 'flute'], dbl: null } : S.form.length > 2 && bar >= 24 ? { noLead: false, lead: ['marimba', 'marimba'] } : null) });
  return mixDown(r, r.len, true, S.soft ? 0.13 : 0.16);
}
