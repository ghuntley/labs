// Playback pacing for authored strikes. Gameplay decides when a blow lands; this decides how the clip
// gets there, so that wide arcs stay readable at 30 fps. Pure.
import { clamp } from '../core/util.js';
import { TUNE, PACE } from './tuning.js';

const M = TUNE.melee;

// Fastest playback at which this clip still reads.
export function paceCap(clip, m = {}) {
  const P = PACE[clip]; if (P) return P[0];
  return m.kind === 'kick' || m.air ? M.wideClipSpeed : M.clipSpeed;
}

/**
 * Fit the wind-up of `clip` (contact at clip time `hit`) into `contact` seconds.
 * A pose the clip holds on the way is shortened first; what still does not fit is skipped at the start.
 * Returns {from, rate, keys} where keys maps move time to clip time, or null when `rate` alone does.
 */
export function windup(clip, hit, contact, cap) {
  const plain = hit / contact;
  if (plain <= cap + 1e-6) return { from: 0, rate: plain, keys: null };
  const P = PACE[clip], a = P?.[1], b = P?.[2] !== undefined ? Math.min(P[2], hit) : 0;
  if (b > a) {
    const hold = b - a, moving = hit - hold, room = contact - moving / cap;
    const quick = Math.max(hold / M.holdClipSpeed, Math.min(room, hold / cap));
    const from = Math.max(0, moving - (contact - quick) * cap);
    if (from < a) { const t1 = (a - from) / cap; return { from, rate: cap, keys: [[0, from], [t1, a], [t1 + quick, b], [contact, hit]] }; }
  }
  return { from: Math.max(0, hit - contact * cap), rate: cap, keys: null };
}

// Clip time at move time t, and the rate of the stretch it falls in.
export function paced(keys, t) {
  for (let i = 1; i < keys.length; i++) {
    const [t0, c0] = keys[i - 1], [t1, c1] = keys[i];
    if (t < t1 || i === keys.length - 1) { const r = (c1 - c0) / Math.max(1e-6, t1 - t0); return [c0 + clamp(t - t0, 0, t1 - t0) * r, r]; }
  }
  return [keys[0][1], 1];
}
