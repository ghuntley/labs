// Pure helpers for exposure, fog fitting and light limits. The GLSL in shaders.js mirrors `knee`.
import { TUNE } from './tuning.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// Auto exposure in stops for a scene whose mean luminance is `avg`.
export function autoEv(avg, key, adapt, ev) {
  return clamp(Math.log2(key / Math.max(avg, 1e-4)) * adapt, ev[0], ev[1]);
}

// Mean of log2 luminances with the extremes trimmed, as the GPU meter does.
export function trimmedMean(logs, lo = TUNE.meterTrimLow, hi = TUNE.meterTrimHigh) {
  if (!logs.length) return 0;
  const s = [...logs].sort((a, b) => a - b), n = s.length;
  const a = Math.floor(n * lo), b = Math.max(a + 1, Math.ceil(n * hi));
  let sum = 0; for (let i = a; i < b; i++) sum += s[i];
  return sum / (b - a);
}

// Authored fog densities pass unchanged up to a knee; beyond it only part of the excess counts.
export function fitFogDensity(d, interior) {
  if (!(d > 0)) return 0;
  const k = interior ? TUNE.fogKneeInside : TUNE.fogKneeOutside;
  return d <= k ? d : k + (d - k) * TUNE.fogExcess;
}

// Thin haze is lifted so that it reads; dense haze is left nearly as it is. Monotonic in `d`.
export function liftHaze(d, lift, knee) {
  if (!(d > 0)) return 0;
  const x = d / knee;
  return d + (lift * d) / (1 + x * x);
}

// Gain on the glow of lamps in volumetric haze: full in thin haze, none from `dense` up.
export function lampHazeGain(d) {
  if (!(d > 0)) return 1;
  const x = d / TUNE.volLiftKnee, t = clamp((d - TUNE.volLiftKnee) / (TUNE.volDense - TUNE.volLiftKnee), 0, 1);
  return 1 + (TUNE.volLampGain / (1 + x * x)) * (1 - t * t * (3 - 2 * t));
}

// Brightest a fog colour may be, in scene units. `exposure` is the set's steady exposure.
export function fogCap(key, exposure, interior) {
  return (key * (interior ? TUNE.fogLevelInside : TUNE.fogLevelOutside)) / Math.max(exposure, 0.05);
}

// Unchanged below half the limit, then eases toward the limit.
export function knee(x, limit) {
  if (!(limit > 0) || !Number.isFinite(limit)) return x;
  const t = x / limit;
  if (t <= 0.5) return x;
  const e = t - 0.5;
  return (0.5 + e / (1 + 2 * e)) * limit;
}

// Exponential density that roughly matches an exp2 one over the distances effects care about.
export const expEquivalent = (d, sq, interior) => (sq ? d * d * (interior ? 12 : 60) : d);
