// Lip sync for lines without an aligned track: the sounds of the text laid over the voiced parts of a
// loudness envelope (one letter a..z per 1/25 s).
import { makeTrack, isVowel } from './kit/face/track.js';

const HZ = 25;

export function envelope(env) {
  const n = env.length, e = new Float32Array(n);
  for (let i = 0; i < n; i++) e[i] = Math.min(1, Math.max(0, (env.charCodeAt(i) - 97) / 25));
  return e;
}

/** face: the performer service. line: { id, text, mood, duration, env }. */
export function trackFromEnvelope(face, line) {
  const e = envelope(line.env), n = e.length, dur = n / HZ;
  const S = new Float32Array(n);
  for (let i = 0; i < n; i++) S[i] = (e[Math.max(0, i - 1)] + 2 * e[i] + e[Math.min(n - 1, i + 1)]) / 4;
  const on = i => S[i] > 0.1 || (i > 0 && i < n - 1 && S[i - 1] > 0.12 && S[i + 1] > 0.12);
  const cum = new Float32Array(n + 1);
  for (let i = 0; i < n; i++) cum[i + 1] = cum[i] + (on(i) ? 0.6 + S[i] : 0);
  const total = cum[n];
  const o = { id: line.id ?? '', mood: line.mood ?? undefined, dur };
  const lay = face.fromText(line.text || 'ah oh ee ah mm oh', o);
  if (total < 1 || !lay.n) return face.fromText(line.text || '', { ...o, dur: line.duration || dur });
  const at = u => {
    const want = u * total; let lo = 0, hi = n;
    while (lo < hi) { const m = (lo + hi) >> 1; if (cum[m + 1] < want) lo = m + 1; else hi = m; }
    const i = Math.min(lo, n - 1), d = cum[i + 1] - cum[i];
    return (i + (d > 0 ? Math.min(1, Math.max(0, (want - cum[i]) / d)) : 0)) / HZ;
  };
  const loud = (a, b) => { let m = 0; for (let i = Math.floor(a * HZ); i <= Math.min(n - 1, Math.floor(b * HZ)); i++) m = Math.max(m, e[i]); return m; };
  let span = 0; for (let i = 0; i < lay.n; i++) span += lay.t1[i] - lay.t0[i];
  const segs = [], map = []; let c = 0;
  for (let i = 0; i < lay.n; i++) {
    const d = lay.t1[i] - lay.t0[i], t0 = at((c + d * 0.02) / span), t1 = Math.max(t0 + 0.02, at((c + d * 0.98) / span));
    map.push([lay.t0[i], t0]); c += d;
    const l = loud(t0, t1);
    segs.push({ c: lay.cls[i], t0, t1: Math.min(t1, t0 + d * 3), amp: isVowel(lay.cls[i]) ? Math.max(0.2, l) : Math.max(0.2, l * 0.7), stress: lay.stress[i], word: lay.word[i] });
  }
  for (let i = 1; i < segs.length; i++) { const g = segs[i].t0 - segs[i - 1].t1; if (g < 0.12) segs[i - 1].t1 = segs[i].t0; }
  const remap = t => { let j = 0; while (j < map.length - 1 && map[j + 1][0] <= t) j++; return Math.min(dur, map[j][1] + Math.min(0.3, Math.max(0, t - map[j][0]))); };
  return makeTrack({ ...lay, dur: Math.max(dur, segs[segs.length - 1].t1), segs, events: lay.events.map(v => ({ ...v, t: remap(v.t) })) });
}
