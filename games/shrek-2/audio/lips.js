// Reads the lip-sync tracks written by tests/shrek-2/audio/voice/lips.py.
import { MIX } from './tuning.js';

/** [envelope, shapes, word times in centiseconds, words] -> track */
export function unpack([env, shapes, times, words]) {
  const n = env.length, open = new Float32Array(n), shape = new Array(n).fill('M');
  for (let i = 0; i < n; i++) { const c = env.charCodeAt(i); open[i] = (c < 58 ? c - 48 : c - 87) / 31; }
  let at = 0;
  for (const m of shapes.matchAll(/([A-Z])(\d+)/g)) { const k = +m[2]; shape.fill(m[1], at, at + k); at += k; }
  const w = words ? words.split(' ') : [];
  return { open, shape, words: times.map((t, i) => [t / 100, w[i] || '']) };
}

export function sample(track, t) {
  const x = (t + MIX.mouthLeadSec) * MIX.mouthHz, i = Math.floor(x), n = track.open.length;
  if (i < 0 || i >= n) return { open: 0, viseme: 'M' };
  const a = track.open[i], b = i + 1 < n ? track.open[i + 1] : 0;
  return { open: a + (b - a) * (x - i), viseme: track.shape[i] };
}
