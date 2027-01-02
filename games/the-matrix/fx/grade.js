// Keeps fire and other warm glows reading as intended through a filmic tone curve and a tinted grade.
import { clamp } from './util.js';

// Ramp for plain tone mapping (three.js ACES).
export const RAMP_PLAIN = [[0.5, 0.05, 0.004], [1.5, 0.3, 0.02], [2.8, 0.95, 0.12], [5.0, 2.8, 0.9]];
// Ramp for a long-shouldered filmic curve under a green-leaning grade: [red, green share, blue share].
const FILMIC = [[1.0, 0.07, 0], [2.4, 0.1, 0], [4.0, 0.14, 0.005], [7, 0.26, 0.06]];
const filmicRamp = k => FILMIC.map(([r, g, b]) => [r, r * g * k, r * b]);

// The renderer's grading function, when it has one. `R.gradeColor(r, g, b)` may be offered directly.
export async function loadGrade(R) {
  if (typeof R.gradeColor === 'function') return () => (r, g, b) => R.gradeColor(r, g, b);
  if (!R.fxLight || !R.look?.grade || !R.uniforms) return null;
  try {
    const m = await import('../gfx/grade.js');
    if (!m.gradeColor || !m.resolveGrade) return null;
    return grade => { const G = m.resolveGrade(grade), o = [0, 0, 0]; return (r, g, b) => m.gradeColor(r, g, b, G, o); };
  } catch (e) { return null; }
}

// Returns {ramp, warm}: the fire ramp and a factor on the green share of warm emissive colours.
export function calibrate(fn) {
  if (!fn) return { ramp: filmicRamp(1), warm: 0.75 };
  try {
    // Find the green share that shows up as a mid orange on screen.
    let lo = 0.6, hi = 2.0;
    for (let i = 0; i < 14; i++) { const k = (lo + hi) / 2, o = fn(2.4, 2.4 * 0.1 * k, 0); if (!o || !Number.isFinite(o[0])) throw 0; if (o[1] / Math.max(o[0], 1e-3) < 0.72) lo = k; else hi = k; }
    const k = (lo + hi) / 2;
    return { ramp: filmicRamp(k), warm: clamp(0.55 + k * 0.22, 0.65, 1) };
  } catch (e) { return { ramp: filmicRamp(1), warm: 0.75 }; }
}
