// Mouth shapes aligned to each recording by tests/spaceballs/voice/lips.py.
// They follow the line's own clock, so lips move the same in play, muted and in capture.
import { pack, forget } from './assets.js';
import { VOICE } from '../lines/voice.js';
import { T } from '../core/tuning.js';

export const VISEMES = ['rest', 'aa', 'eh', 'ee', 'oh', 'oo', 'mm', 'ff', 'th', 'dd', 'kk', 'ch', 'ss', 'rr'];
// The coarser set older faces know: [shape, weight] pairs for each viseme.
export const COARSE = { aa: [['aa', 1]], eh: [['aa', 0.55], ['ee', 0.45]], ee: [['ee', 1]], oh: [['oo', 0.7], ['aa', 0.4]], oo: [['oo', 1]], mm: [['mm', 1]], ff: [['ff', 1]],
  th: [['ee', 0.5], ['aa', 0.2]], dd: [['ee', 0.4], ['aa', 0.3]], kk: [['aa', 0.45], ['ee', 0.2]], ch: [['ch', 1]], ss: [['ee', 0.6], ['ch', 0.3]], rr: [['oo', 0.5], ['ch', 0.4]] };
const JAW = [0, 1, 0.7, 0.4, 0.75, 0.35, 0, 0.12, 0.25, 0.3, 0.4, 0.25, 0.15, 0.3];
const MM = 6, FF = 7;

const tracks = new Map(), loaded = new Set();
export function adoptLips(ch, p) {
  const m = p.meta; if (VOICE[ch] && m.rev !== VOICE[ch].rev) return false;
  const a = p.u8(m.a), b = p.u8(m.b);
  for (const [k, [o, n, cues, on]] of Object.entries(m.l)) {
    const beats = []; for (let i = 0; i < n; i++) if (b[o + i] & 15) beats.push({ t: i / m.hz, k: (b[o + i] & 15) / 15 });
    tracks.set(k, { ch, hz: m.hz, a: a.subarray(o, o + n), b: b.subarray(o, o + n), n, beats, words: on.map(f => f / m.hz), cues: m.cues.filter((_, i) => cues & (1 << i)) });
  }
  loaded.add(ch); return true;
}
export async function loadLips(ch) {
  for (const c of [...loaded]) if (c !== ch && c !== 'common') { for (const [k, t] of tracks) if (t.ch === c) tracks.delete(k); loaded.delete(c); forget(`lips/${c}.bin`); }
  await Promise.all(['common', ch].filter(c => VOICE[c] && !loaded.has(c)).map(c => pack(`lips/${c}.bin`).then(p => adoptLips(c, p)).catch(() => null)));
}
export const lipsOf = key => tracks.get(key) || null;

// The mouth at `t` seconds into a line.
//   w: weight 0..1 of each viseme, blended across neighbours so shapes flow into one another
//   open: how far the jaw drops, 0..1      vis: the viseme sounding now      next: the one after it
//   pitch: -1..1 around the speaker's usual pitch in this line      emph: 0..1 around a stressed syllable
//   beats: [{ t, k }] stressed moments of the whole line      words: start of each word      cues: ['laugh', 'sigh', ...]
export function lipsAt(tr, t, out = { w: {}, coarse: {} }) {
  if (!tr) return null;
  const { a, b, n, hz } = tr, x = (t + T.lipsLeadS) * hz, i = Math.floor(x), W = out.w;
  for (const v of VISEMES) W[v] = 0;
  let open = 0, sum = 0, emph = 0;
  const R = T.lipsBlendS * hz;
  for (let f = Math.floor(x - R); f <= Math.ceil(x + R); f++) {
    const d = Math.abs(f + 0.5 - x) / R; if (d >= 1) continue;
    const k = (1 - d * d) ** 2, q = f >= 0 && f < n ? a[f] : 0, v = q >> 4;
    // closures must land even when brief
    const g = v === MM || v === FF ? k * 1.8 : k;
    W[VISEMES[v]] += g * (v ? 0.55 + 0.45 * Math.min(1, (q & 15) / 15 / Math.max(0.15, JAW[v])) : 1);
    open += k * (q & 15) / 15; sum += k;
  }
  for (const v of VISEMES) W[v] = sum ? Math.min(1, W[v] / sum) : v === 'rest' ? 1 : 0;
  if (W.mm > 0.3) { const c = Math.min(1, (W.mm - 0.3) * 2.5); for (const v of VISEMES) if (v !== 'mm') W[v] *= 1 - c; W.mm = Math.max(W.mm, c); }
  out.open = sum ? open / sum * (1 - W.mm * 0.8) : 0;
  const cur = i >= 0 && i < n ? a[i] >> 4 : 0; out.vis = VISEMES[cur];
  let j = i + 1; while (j < n && j >= 0 && a[j] >> 4 === cur) j++;
  out.next = VISEMES[j >= 0 && j < n ? a[j] >> 4 : 0]; out.until = Math.max(0, (j - x) / hz);
  out.pitch = i >= 0 && i < n ? Math.max(-1, Math.min(1, ((b[i] >> 4) - 8) / 7)) : 0;
  for (const e of tr.beats) { const d = t - e.t; if (d > -0.25 && d < 0.5) emph = Math.max(emph, e.k * (d < 0 ? 1 + d / 0.25 : 1 - d / 0.5)); }
  out.emph = emph; out.beats = tr.beats; out.words = tr.words; out.cues = tr.cues; out.t = t;
  const C = out.coarse; for (const c in C) C[c] = 0;
  for (const v in COARSE) if (W[v] > 0.01) for (const [c, g] of COARSE[v]) C[c] = Math.min(1, (C[c] || 0) + W[v] * g);
  return out;
}
