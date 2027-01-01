// Original soundtrack, sequenced and rendered in code. Each race track has
// three stems of equal length that fade in with the action.
import { SR, buf, tone, hiss, I, mtof, reseed, rnd, voice } from './synth.js';

// Melodies: one token per eighth note. Numbers are semitones above the key
// root (in the lead octave), '-' holds, '.' rests.
const SONGS = {
  menu: { bpm: 112, key: 60, swing: 0.12, lead: 'whistle', comp: 'uke', drums: 'bossa',
    chords: [[0, 'M7'], [-3, 'm7'], [2, 'm7'], [7, '7'], [0, 'M7'], [4, 'm7'], [5, 'M7'], [7, '7']],
    mel: ['7 . 4 . 7 . 11 -', '9 - . 7 4 - . .', '5 . 9 . 12 - 9 .', '11 - - . 7 . . .', '7 . 4 . 7 . 12 -', '11 - 7 . 4 - . .', '9 . 5 . 9 12 11 9', '7 - - - . . . .'] },
  suburb: { bpm: 148, key: 60, swing: 0, lead: 'surf', comp: 'ska', drums: 'drive',
    chords: [[0, 'M'], [9, 'm'], [5, 'M'], [7, 'M'], [0, 'M'], [9, 'm'], [2, 'm'], [7, '7']],
    mel: ['12 . 12 11 12 . 7 .', '9 . 9 7 9 . 4 .', '5 . 9 . 12 . 14 12', '11 - - 7 . 7 9 11', '12 . 12 11 12 . 16 .', '16 14 12 . 9 . 12 .', '14 . 12 9 . 5 9 12', '11 - 14 - 11 . 7 .'],
    mel2: ['4 4 7 . 4 4 7 .', '4 4 9 . 4 4 9 .', '5 5 9 . 5 5 9 12', '11 11 7 7 2 . . .', '4 4 7 . 4 4 7 12', '12 . 11 . 9 . 7 .', '5 . 5 9 . 9 14 .', '14 12 11 9 7 . . .'] },
  office: { bpm: 132, key: 57, swing: 0.08, lead: 'square', comp: 'funk', drums: 'funk',
    chords: [[0, 'm7'], [0, 'm7'], [5, '7'], [5, '7'], [0, 'm7'], [3, 'M7'], [5, '7'], [7, '7']],
    mel: ['12 . 15 12 . 10 7 .', '. 7 10 . 12 - . .', '12 . 15 17 . 15 12 .', '10 - 9 . 5 . . .', '12 . 15 12 . 10 7 .', '7 . 10 . 14 - 12 10', '9 . 12 . 15 - 14 12', '11 - - . 14 . 11 .'],
    mel2: ['0 3 7 . 0 3 7 10', '. . 12 . 10 . . .', '5 9 12 . 5 9 12 15', '. . 17 . 15 . . .', '19 . 17 15 . 12 . 10', '10 . 12 . 14 . 15 .', '17 . 15 . 12 . 9 .', '7 8 9 10 11 . . .'] },
  beach: { bpm: 140, key: 62, swing: 0.1, lead: 'steel', comp: 'uke', drums: 'island',
    chords: [[0, 'M'], [7, 'M'], [9, 'm'], [5, 'M'], [0, 'M'], [7, 'M'], [5, 'M'], [7, 'M']],
    mel: ['4 . 7 7 . 9 7 .', '2 . 7 7 . 11 9 .', '4 . 9 9 . 12 11 9', '9 - 5 . 5 7 9 .', '12 . 11 12 . 7 4 .', '11 . 9 11 . 7 2 .', '5 5 9 . 12 . 9 .', '7 - - . 14 12 11 .'],
    mel2: ['16 . 14 . 12 . . 7', '14 . 12 . 11 . . 7', '12 . 11 . 9 . 11 12', '12 - 9 - . . . .', '7 9 12 . 7 9 12 .', '7 11 14 . 7 11 14 .', '17 . 16 . 14 . 12 .', '14 - - . 11 . . .'] },
  mesa: { bpm: 156, key: 64, swing: 0, lead: 'hero', comp: 'power', drums: 'rock',
    chords: [[0, 'm'], [-4, 'M'], [3, 'M'], [-2, 'M'], [0, 'm'], [-4, 'M'], [-7, 'm'], [7, 'M']],
    mel: ['7 - - 12 - - 10 7', '8 - - 7 8 . 12 -', '10 - - 7 - 3 7 10', '14 - - 12 10 - . .', '7 - - 12 - - 15 14', '12 - - 8 - . 12 15', '17 - 15 - 12 - 8 -', '11 - - - 14 - 11 .'],
    mel2: ['12 12 . 12 10 . 7 .', '8 8 . 8 7 . 3 .', '7 7 . 7 10 . 15 .', '14 . 14 12 10 . . .', '12 . 15 . 19 - 17 15', '15 - 12 - 8 . 12 .', '8 . 12 . 17 - 15 12', '11 . 14 . 17 . 14 11'] },
};
export const TRACKS = Object.keys(SONGS);
export const STEMS = ['base', 'lead', 'hype'];
const QUAL = { M: [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], M7: [0, 4, 7, 11] };

function parse(bar) {
  const tk = bar.trim().split(/\s+/), out = [];
  tk.forEach((t, i) => { if (t === '.') return; if (t === '-') { if (out.length) out[out.length - 1].len++; return; } out.push({ at: i, n: +t, len: 1 }); });
  return out;
}

const LEADS = {
  whistle: (b, t, m, d) => tone(b, t, { f: mtof(m + 12), dur: d + 0.05, vol: 0.22, a: 0.03, rel: 0.06, vib: 0.008, vibF: 5.5, wrap: true }),
  surf: (b, t, m, d, e8) => { // tremolo-picked on long notes
    const n = d > e8 * 1.5 ? Math.round(d / (e8 / 2)) : 1;
    for (let i = 0; i < n; i++) { I.string(b, t + (i * d) / n, m, Math.max(0.25, d / n + 0.1), 0.5, true, 0.498, 0.9); tone(b, t + (i * d) / n, { f: mtof(m), dur: d / n + 0.05, vol: 0.07, wave: 'saw', lp: 2500, lp1: 700, wrap: true }); }
  },
  square: (b, t, m, d) => { tone(b, t, { f: mtof(m), dur: d * 0.9 + 0.03, vol: 0.13, wave: 'pulse', lp: 3500, lp1: 1200, rel: 0.03, decay: 4, vib: d > 0.3 ? 0.006 : 0, wrap: true }); },
  steel: (b, t, m, d) => { const f = mtof(m); tone(b, t, { f, dur: 0.5 + d * 0.5, vol: 0.26, curve: 3, wrap: true }); tone(b, t, { f: f * 2, dur: 0.3, vol: 0.14, curve: 3, wrap: true }); tone(b, t, { f: f * 3.01, dur: 0.12, vol: 0.07, wrap: true }); tone(b, t, { f: f * 4.2, dur: 0.04, vol: 0.05, wrap: true }); },
  hero: (b, t, m, d) => { tone(b, t, { f: mtof(m), dur: d + 0.04, vol: 0.13, wave: 'saw', detune: 0.01, lp: 3800, lp1: 1600, a: 0.01, rel: 0.05, decay: 0.8, vib: d > 0.3 ? 0.007 : 0, vibF: 5.5, wrap: true }); tone(b, t, { f: mtof(m - 12), dur: d, vol: 0.07, wave: 'sq', lp: 1500, rel: 0.04, wrap: true }); },
};

const OCTAVE = { steel: 12, square: 12, surf: 12 };
export function songInfo(name) { const S = SONGS[name]; const bars = S.mel2 ? 16 : 8; return { bpm: S.bpm, bars, sec: (bars * 4 * 60) / S.bpm, key: S.key }; }

export function renderStem(name, stem) {
  const S = SONGS[name], { bars, sec } = songInfo(name);
  reseed(name.length * 977 + stem.length);
  const beat = 60 / S.bpm, e8 = beat / 2, s16 = beat / 4;
  const L = buf(sec), R = buf(sec), M = buf(sec);
  const T = (bar, pos8) => (bar * 8 + pos8) * e8 + (pos8 % 1 === 0 && pos8 % 2 === 1 ? S.swing * e8 : 0);
  // Cached one-shots keep rendering quick.
  const shots = new Map();
  const shot = (key, dur, fn) => { let s = shots.get(key); if (!s) { s = buf(dur); fn(s); shots.set(key, s); } return s; };
  const put = (dst, src, t, v = 1) => { const o = Math.floor(t * SR), n = dst.length; for (let i = 0; i < src.length; i++) dst[(o + i) % n] += src[i] * v; };
  const K = shot('k', 0.3, b => I.kick(b, 0, 0.9)), SN = shot('s', 0.2, b => I.snare(b, 0, 0.8)), CL = shot('c', 0.22, b => I.clap(b, 0, 0.8));
  const H = shot('h', 0.06, b => I.hat(b, 0, 0.8)), HO = shot('ho', 0.25, b => I.hat(b, 0, 0.7, true));

  for (let bar = 0; bar < bars; bar++) {
    const [cr, q] = S.chords[bar % 8], ch = QUAL[q], root = S.key + cr;
    let low = root - 24; while (low < 33) low += 12; while (low > 45) low -= 12;
    const mid = ch.map(i => { let m = root + i; while (m > S.key + 9) m -= 12; while (m < S.key - 3) m += 12; return m; });
    const fill = bar % 8 === 7, mel = parse((bar < 8 ? S.mel : S.mel2)[bar % 8]);

    if (stem === 'base') {
      const d = S.drums;
      for (let i = 0; i < 16; i++) {
        const t = T(bar, i >> 1) + (i & 1) * s16;
        if (d === 'bossa') { if ([0, 6, 8, 14].includes(i)) put(M, K, t, 0.55); if ([0, 3, 6, 10, 12].includes(i)) put(R, shot('rim', 0.05, b => tone(b, 0, { f: 1700, dur: 0.04, vol: 0.3, wave: 'tri' })), t, 0.5); if (i % 2 === 0) put(L, H, t, 0.5); }
        if (d === 'drive' || d === 'rock') {
          if (i % 8 === 0 || i === 10 || (d === 'drive' && i % 4 === 0) || (d === 'rock' && i === 7)) put(M, K, t, 0.9);
          if ((i === 4 || i === 12) && !(fill && i > 8)) put(M, SN, t, 0.8);
          if (i % 2 === 0) put(i % 4 ? L : R, i % 4 === 2 && d === 'drive' ? HO : H, t, i % 4 === 2 ? 0.55 : 0.6);
        }
        if (d === 'funk') { if ([0, 3, 8, 10].includes(i) || (bar % 2 && i === 13)) put(M, K, t, 0.9); if (i === 4 || i === 12) { put(M, SN, t, 0.8); put(M, CL, t, 0.4); } if (i === 7 || i === 15) put(M, SN, t, 0.2); put(i % 2 ? L : R, i === 14 ? HO : H, t, i % 2 ? 0.35 : 0.6); }
        if (d === 'island') { if (i % 4 === 0) put(M, K, t, 0.8); if ([3, 6, 12].includes(i) || (i === 14 && bar % 2)) put(M, SN, t, 0.5); if (i === 4 || i === 12) put(M, CL, t, 0.5); put(L, H, t, i % 2 ? 0.3 : 0.5); if ([2, 7, 10].includes(i)) put(R, shot('conga' + i, 0.2, b => tone(b, 0, { f: 300 + i * 20, f1: 220 + i * 15, dur: 0.18, vol: 0.4 })), t, 0.6); }
      }
      if (fill && d !== 'bossa') for (let i = 0; i < 4; i++) put(i % 2 ? L : R, i < 2 || d === 'funk' ? SN : shot('tom' + i, 0.3, b => I.tom(b, 0, 160 - i * 30, 0.8)), T(bar, 6) + i * s16, 0.5 + i * 0.12);
      if (bar % 8 === 0 && d !== 'bossa') put(M, shot('crash', 1.5, b => I.crash(b, 0, 1)), T(bar, 0), 0.8);

      // bass
      const B = (pos, n, len, v = 1) => put(M, shot(`b${low + n}:${len}`, len * e8 + 0.05, b => I.bass(b, 0, low + n, len * e8, 0.42)), T(bar, pos), v);
      const fifth = 7, third = ch[1];
      if (d === 'bossa') { B(0, 0, 2.5); B(3, fifth, 1); B(4, fifth, 2.5); B(7, 0, 1); }
      else if (d === 'drive') for (let i = 0; i < 8; i++) B(i, i % 4 === 3 ? 12 : i === 6 && bar % 2 ? fifth : 0, 0.9, i % 2 ? 0.8 : 1);
      else if (d === 'rock') for (let i = 0; i < 8; i++) B(i, i === 7 ? fifth : 0, 0.95);
      else if (d === 'funk') { B(0, 0, 1.4); B(1.5, 12, 0.5, 0.8); B(3, 0, 0.5); B(3.5, third, 0.5, 0.8); B(4, fifth, 1); B(5.5, 10, 0.5, 0.8); B(6.5, 12, 0.5); B(7, bar % 2 ? 10 : fifth, 0.8); }
      else { B(0, 0, 1.4); B(1.5, 0, 1.2); B(3, fifth, 1); B(4, 0, 1.4); B(5.5, third, 1.2); B(7, fifth, 0.9); }

      // comping
      const C = S.comp, ck = `${C}${root}${q}`;
      if (C === 'uke') { const s = shot(ck, 0.7, b => mid.forEach((m, i) => I.string(b, i * 0.012, m + 12, 0.6, 0.22, false, 0.494, 0.6))); for (const p of d === 'bossa' ? [0, 3, 6] : [1, 3, 4, 6, 7]) put(p % 2 ? L : R, s, T(bar, p), p === 7 ? 0.5 : 0.8); if (d === 'bossa') put(L, s, T(bar, 4.5), 0.5); }
      if (C === 'ska') { const s = shot(ck, 0.2, b => mid.forEach(m => tone(b, 0, { f: mtof(m + 12), dur: 0.13, vol: 0.12, wave: 'saw', lp: 3000, lp1: 800, detune: 0.006 }))); for (const p of [1, 3, 5, 7]) { put(L, s, T(bar, p), 0.9); put(R, s, T(bar, p) + 0.008, 0.6); } }
      if (C === 'funk') { const s = shot(ck, 0.3, b => mid.forEach(m => { tone(b, 0, { f: mtof(m), dur: 0.22, vol: 0.13, wave: 'sq', lp: 2200, lp1: 500 }); tone(b, 0, { f: mtof(m + 12), dur: 0.3, vol: 0.06, curve: 3 }); })); for (const p of bar % 2 ? [0, 1.5, 3.5, 6] : [0.5, 2, 3.5, 5.5]) { put(R, s, T(bar, p), 0.9); put(L, s, T(bar, p), 0.5); } }
      if (C === 'power') { const r0 = low + 12; const s = shot(ck, 0.3, b => [0, 7, 12].forEach(i => tone(b, 0, { f: mtof(r0 + i), dur: 0.24, vol: 0.16, wave: 'saw', detune: 0.012, lp: 2400, lp1: 700, curve: 1.2 }))); for (let i = 0; i < 8; i++) { put(L, s, T(bar, i), i % 2 ? 0.55 : 0.8); put(R, s, T(bar, i) + 0.012, i % 2 ? 0.55 : 0.8); }
        const pad = shot(ck + 'p', beat * 4, b => mid.forEach(m => tone(b, 0, { f: mtof(m), dur: beat * 4, vol: 0.05, wave: 'saw', detune: 0.008, lp: 1200, a: 0.3, rel: 0.4 }))); put(M, pad, T(bar, 0)); }
    }

    if (stem === 'lead') {
      for (const n of mel) LEADS[S.lead](M, T(bar, n.at), S.key + (OCTAVE[S.lead] ?? 0) + n.n, n.len * e8, e8);
    }

    if (stem === 'hype') {
      // Brass answers, an arpeggio an octave up, claps and shouts.
      const stab = shot(`st${root}${q}`, 0.5, b => mid.forEach(m => I.brass(b, 0, m + 12, 0.4, 0.12)));
      const short = shot(`sh${root}${q}`, 0.2, b => mid.forEach(m => I.brass(b, 0, m + 12, 0.14, 0.12)));
      put(L, short, T(bar, 0), 1); put(R, short, T(bar, 0), 1); put(L, short, T(bar, 3), 0.8); put(R, short, T(bar, 3), 0.8);
      if (bar % 2) { put(L, stab, T(bar, 6), 0.9); put(R, stab, T(bar, 6), 0.9); }
      for (let i = 0; i < 16; i++) { const m = root + 12 + ch[[0, 1, 2, 1][i % 4]] + (i % 8 > 3 ? 12 : 0); put(i % 2 ? L : R, shot('ar' + m, 0.12, b => tone(b, 0, { f: mtof(m), dur: 0.1, vol: 0.07, wave: 'pulse', lp: 5000, lp1: 1500 })), T(bar, 0) + i * s16, 0.8); }
      put(M, CL, T(bar, 2), 0.6); put(M, CL, T(bar, 6), 0.6);
      for (let i = 0; i < 4; i++) put(M, shot('tamb', 0.08, b => hiss(b, 0, { f: 8000, mode: 'hp', dur: 0.07, vol: 0.3 })), T(bar, i * 2 + 1), 0.8);
      if (bar % 4 === 3) put(M, shot('hey', 0.4, b => { for (let i = 0; i < 5; i++) voice(b, i * 0.008, { f: 220 + i * 45 + rnd() * 10, f1: 180 + i * 40, dur: 0.28, from: 'e', to: 'i', vol: 0.25 }); }), T(bar, 6), 0.9);
    }
  }
  // A dotted-eighth echo widens the lead.
  if (stem === 'lead') { const dl = Math.floor(e8 * 1.5 * SR), n = M.length; for (let i = 0; i < n; i++) { L[i] += M[(i - dl + n) % n] * 0.22; R[i] += M[(i - 2 * dl + 2 * n) % n] * 0.16; } }
  // Level every stem by loudness so the balance holds across tracks.
  let sum = 0;
  for (let i = 0; i < M.length; i++) { L[i] += M[i]; R[i] += M[i]; sum += L[i] * L[i] + R[i] * R[i]; }
  const g = { base: 0.15, lead: 0.085, hype: 0.06 }[stem] / Math.sqrt(sum / (2 * M.length) || 1);
  for (let i = 0; i < M.length; i++) { L[i] = Math.tanh(L[i] * g); R[i] = Math.tanh(R[i] * g); }
  return [L, R];
}
