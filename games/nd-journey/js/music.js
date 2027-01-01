// The score: a lazy psychedelic dub-funk groove in D, generated bar by bar.
// Layers open up with lift and with the number of dimensions.
import { SR, inst, penta } from './synth.js';

export const BPM = 92;
export const STEP = 60 / BPM / 4; // seconds per sixteenth

// i – IV dorian vamp with a dreamy detour: Dm9, G13, Dm9, Cmaj9 / Bbmaj7, A7sus
const PROG = [
  { root: 38, ch: [53, 57, 60, 64] }, { root: 43, ch: [53, 57, 59, 64] }, { root: 38, ch: [53, 57, 60, 64] }, { root: 36, ch: [52, 55, 59, 62] },
  { root: 38, ch: [53, 57, 60, 64] }, { root: 43, ch: [53, 57, 59, 64] }, { root: 46, ch: [53, 57, 60, 62] }, { root: 45, ch: [52, 55, 57, 62] },
];
const BASS = [[0, 0, 3], [3, 0, 1], [6, 12, 1], [8, 7, 2], [11, 10, 1], [12, 12, 1], [14, 7, 2]];
const BASS2 = [[0, 0, 2], [4, 7, 1], [6, 0, 2], [10, 3, 1], [11, 5, 1], [12, 7, 3]];
const hsh = (a, b) => { let h = Math.imul(a * 374761393 + b * 668265263, 1274126177); h ^= h >>> 13; return ((Math.imul(h, 1103515245) >>> 8) & 0xffff) / 0xffff; };

// Notes starting on sixteenth `i`. mood: { high 0..1, dims, calm, drive }
// Returns [inst, midi, vol, pan, send].
export function notesAt(i, mood = {}) {
  const bar = Math.floor(i / 16), s = i % 16, P = PROG[bar % 8], out = [];
  const high = mood.high ?? 0, drive = mood.drive ?? 0.5, calm = mood.calm ?? 0, dims = mood.dims ?? 4;
  const add = (n, m, v, pan = 0, send = 0) => { if (v > 0.01) out.push([n, m, v, pan, send]); };
  const drums = (1 - calm * 0.75);
  // drums: swung, head-nodding
  if (s === 0 || s === 7 || s === 10 || (drive > 0.7 && s === 3)) add('kick', 0, 0.95 * drums);
  if (s === 4 || s === 12) { add('snare', 0, 0.5 * drums * (0.5 + drive * 0.6), 0.1, 0.5); if (calm > 0.5 || drive < 0.4) add('rim', 0, 0.35, -0.2, 0.8); }
  if (s === 15 && bar % 2) add('snare', 0, 0.16 * drums, 0.1);
  if (s % 2 === 0) add(s === 14 && bar % 2 ? 'ohat' : 'hat', 0, (s % 4 === 2 ? 0.3 : 0.16) * drums, 0.3);
  else if (high > 0.3 || drive > 0.6) add('shaker', 0, 0.22 * Math.max(high, drive - 0.3), -0.4);
  // bass
  for (const [st, iv] of (bar % 4 === 3 ? BASS2 : BASS)) if (st === s) add('bass', (P.root > 44 ? P.root - 12 : P.root) + iv, 0.75, 0);
  // keys: offbeat skank
  if (s === 2 || s === 6 || (s === 11 && bar % 2 === 0) || s === 14 && bar % 4 === 1) P.ch.forEach((m, j) => add('keys', m, 0.16, (j - 1.5) * 0.3, 0.7));
  if (s === 0 && bar % 2 === 0) P.ch.forEach((m, j) => add('keys', m - 12 + (j === 0 ? 12 : 0), 0.1, 0, 0.3));
  // pad swells in when lifted
  if (s === 0) { const v = 0.07 + high * 0.13 + calm * 0.05; add('pad', P.ch[0], v, -0.5, 0.4); add('pad', P.ch[2], v, 0.5, 0.4); if (high > 0.4) add('pad', P.ch[3] + 12, v * 0.6, 0, 0.6); }
  // arpeggio whose length follows the dimension count: a polymeter against the bar
  if (high > 0.15 || drive > 0.75) {
    const len = Math.max(3, Math.min(dims, 11)), j = i % len, m = P.ch[j % 4] + 12 * (1 + (Math.floor(j / 4) % 2));
    if (s % 2 === 0 || high > 0.6) add(dims > 7 ? 'zap' : 'pluck', m, (dims > 7 ? 0.10 : 0.2) * Math.max(high, drive > 0.75 ? 0.6 : 0), Math.sin(j / len * 6.283) * 0.7, 0.6);
  }
  // sparse wandering lead, four-bar phrases
  const ph = bar % 8;
  if ((ph === 2 || ph === 3 || ph === 6 || ph === 7) && s % 2 === 0) {
    const r = hsh(Math.floor(bar / 8) % 4 * 16 + (bar % 2) * 8 + (ph > 4 ? 40 : 0), s);
    if (r < (s % 4 === 0 ? 0.5 : 0.22)) { const deg = [0, 3, 5, 7, 10, 12, 7, 5][Math.floor(hsh(s, ph + Math.floor(bar / 16) % 3) * 8)]; add('lead', 69 + deg + 5 - (deg > 7 ? 12 : 0), 0.2 + high * 0.06, -0.15, 0.9); }
  }
  if (high > 0.5 && hsh(i, 7) < 0.06) add('bloop', 74 + penta(Math.floor(hsh(i, 3) * 8)), 0.15, hsh(i, 1) - 0.5, 0.8);
  return out;
}
export const swing = i => (i % 2 ? STEP * 0.16 : 0);

// Offline stereo mixdown, used for trailers and tests. cues: [{t, name|buf, vol, rate, pan}]
export function mixdown(seconds, moodAt, cues = [], { from = 0, musicVol = 0.5 } = {}) {
  const n = Math.ceil(seconds * SR), L = new Float32Array(n), R = new Float32Array(n), S = new Float32Array(n);
  const put = (b, t, vol, pan = 0, send = 0, rate = 1) => {
    const o = Math.floor(t * SR), gl = vol * Math.cos((pan + 1) * Math.PI / 4) * 1.41, gr = vol * Math.sin((pan + 1) * Math.PI / 4) * 1.41, len = Math.floor(b.length / rate);
    for (let i = Math.max(0, -o); i < len && o + i < n; i++) { const x = i * rate, j = x | 0, v = b[j] + ((b[j + 1] ?? 0) - b[j]) * (x - j); L[o + i] += v * gl; R[o + i] += v * gr; if (send) S[o + i] += v * vol * send; }
  };
  if (moodAt) for (let i = 0; i * STEP < seconds; i++) {
    const t = i * STEP + swing(i), mood = moodAt(t); if (!mood) continue;
    for (const [nm, m, v, pan, send] of notesAt(i + from, mood)) put(inst(nm, m), t, v * musicVol * (mood.vol ?? 1), pan, send);
  }
  // dub delay: dotted eighth, ping-pong
  const d = Math.floor(STEP * 3 * SR), dl = new Float32Array(n), dr = new Float32Array(n); let lp = 0, lp2 = 0;
  for (let i = d; i < n; i++) { lp += 0.35 * ((S[i - d] + dr[i - d] * 0.45) - lp); dl[i] = lp; lp2 += 0.35 * (dl[i - d] * 0.8 - lp2); dr[i] = lp2; L[i] += dl[i] * 0.5; R[i] += dr[i] * 0.5; }
  for (const c of cues) put(c.buf, c.t, c.vol ?? 1, c.pan ?? 0, 0, c.rate ?? 1);
  return [L, R];
}
