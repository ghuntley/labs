// Chooses focus and aperture for depth of field. Shallow on faces in
// conversation; in play everything from the player out past the farthest
// threat stays sharp.
import { T, FEEL } from '../../core/tuning.js';
import { damp } from '../../core/util.js';

// kind: 'cine' | 'scene' | 'ride' | 'walk' | 'duel' | 'other'. dist: metres to the subject.
export function lensFor(kind, dist, { fov = 60, aperture = 0, depth = 0 } = {}) {
  if (kind === 'cine') return fov < 40 ? { dist, depth: T.lensTalkDepthM, aperture: T.lensTalkGain, play: false } : { dist, depth: T.lensCineDepthM * Math.max(1, dist / 5), aperture: T.lensCineGain, play: false };
  if (kind === 'scene') return { dist, depth, aperture, play: false };
  const reach = { ride: T.lensRideReachM, walk: T.lensWalkReachM, duel: T.lensDuelReachM }[kind];
  if (!reach) return { dist, depth: 10, aperture: 0, play: true };
  return { dist: dist + reach / 2, depth: reach / 2, aperture: T.lensPlayGain, play: true };
}

export function pullFocus(L, want, dt, { cut = false, k = 1 } = {}) {
  const ap = FEEL.depthOfField ? want.aperture * k : 0;
  L.dist = cut || !dt || want.play || !L.aperture ? want.dist : damp(L.dist, want.dist, T.lensPullPerS, dt);
  L.depth = want.depth; L.aperture = ap; L.play = want.play;
  return L;
}
