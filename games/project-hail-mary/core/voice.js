// Which lines are voiced, and how a line finds its recording.
import { walk } from './script.js';

/** FNV-1a over speaker and text. */
export function lineKey(who, text) {
  let h = 0x811c9dc5; const s = `${who || 'narr'}|${text}`;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(36);
}

/** Every voiced line of a chapter: [speaker, text, kind]. */
export function chapterLines(c) {
  const out = [];
  for (const b of walk(c.beats)) {
    if (b.k === 'say') out.push([b.who, b.text, '']);
    else if (b.k === 'play') for (const [w, t] of Object.values(b.cues)) out.push([w, t, 'play']);
    else if (b.k === 'choice') out.push(['narr', b.text, 'ask']);
  }
  return out;
}

/** Loudness envelope of a clip at `hz` frames a second, scaled to 0..1. */
export function envelope(pcm, sr, hz = 30) {
  const n = Math.max(1, Math.round(sr / hz)), out = new Float32Array(Math.ceil(pcm.length / n));
  let peak = 1e-4;
  for (let i = 0; i < out.length; i++) {
    let s = 0, c = 0; const end = Math.min(pcm.length, (i + 1) * n);
    for (let j = i * n; j < end; j += 4) { s += pcm[j] * pcm[j]; c++; }
    out[i] = Math.sqrt(s / Math.max(1, c)); if (out[i] > peak) peak = out[i];
  }
  for (let i = 0; i < out.length; i++) out[i] = Math.min(1, out[i] / (peak * 0.7));
  return out;
}
