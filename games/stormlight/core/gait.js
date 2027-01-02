// Choosing and timing body motion: which gait fits a speed, and how a blow is
// paced so that it gathers, lands on the frame the simulation strikes, and follows through.
import { clamp } from './util.js';

export const GAIT = {
  ladder: ['walk', 'brisk', 'trot', 'jog', 'run'],
  stickiness: 0.12, minRate: 0.45, maxRate: 1.7, sideMaxSpeed: 4.5, sideAngleRad: 0.9, backAngleRad: 2.2,
  strikeSec: 0.13, gatherShare: 0.55, heroLeadSec: 0.1, holdAfterSec: 0.05, holdRate: 0.45, followMaxRate: 1.8, followMinRate: 0.8,
};

/** The gait whose natural speed is nearest `speed`. `natural(name)` gives m/s. Stays with `cur` near a boundary. */
export function chooseGait(speed, natural, cur, ladder = GAIT.ladder) {
  let best = ladder[0], err = Infinity;
  for (const g of ladder) {
    const v = natural(g); if (!v) continue;
    const e = Math.abs(Math.log(Math.max(speed, 0.1) / v)) - (g === cur ? GAIT.stickiness : 0);
    if (e < err) { err = e; best = g; }
  }
  return best;
}

/** Gait for moving `rel` radians off the way the body faces (+ is to its left). */
export function sideGait(rel, speed) {
  if (speed > GAIT.sideMaxSpeed || Math.abs(rel) < GAIT.sideAngleRad) return null;
  return Math.abs(rel) > GAIT.backAngleRad ? 'back' : rel > 0 ? 'strafeL' : 'strafeR';
}

export const gaitRate = (speed, natural) => clamp(speed / natural, GAIT.minRate, GAIT.maxRate);

/**
 * Where in a strike clip to be `t` seconds after it began.
 * c: { hit, pre, len } in clip seconds; windup and total in real seconds.
 * A long windup gathers into the coiled pose and creeps there before the release.
 * A short one starts close to the release so the blow still lands on time.
 */
export function strikeTime(c, t, windup, total) {
  const hit = c.hit, pre = Math.min(c.pre ?? hit * 0.65, hit - 0.01), rel = hit - pre;
  if (t < windup) {
    const u = Math.max(0, t) / windup;
    if (windup < hit * 0.9) {
      // quick blows: skip most of the gather but keep its last instant
      const from = Math.max(0, Math.min(pre, hit - Math.max(windup * 1.8, GAIT.heroLeadSec)));
      return from + (hit - from) * (u * (0.6 + 0.4 * u));
    }
    const r = Math.min(Math.max(rel, GAIT.strikeSec * 0.6), GAIT.strikeSec * 1.3, windup * 0.4), g = windup - r;
    if (t >= g) { const v = (t - g) / r; return pre + rel * v * v * 0.5 + rel * v * 0.5; }
    const creep = Math.min(0.04, pre * 0.3), gather = Math.min(g * 0.8, Math.max(pre * 1.2, g * GAIT.gatherShare));
    if (t < gather) { const v = t / gather; return (pre - creep) * (1 - (1 - v) * (1 - v)); }
    return pre - creep + creep * ((t - gather) / (g - gather));
  }
  const a = t - windup, left = c.len - hit, room = Math.max(0.15, total - windup);
  // the blow bites, then carries through
  const h = GAIT.holdAfterSec, rate = clamp(left / (room * 1.25), GAIT.followMinRate, GAIT.followMaxRate);
  const x = a < h ? a * GAIT.holdRate : h * GAIT.holdRate + (a - h) * rate;
  return Math.min(c.len, hit + x);
}
