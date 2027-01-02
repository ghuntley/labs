// Follows the renderer's exposure and look so highlight limits and skin colour hold in every scene.
import * as THREE from '../vendor/three.module.min.js';
import { TUNING as T } from './tuning.js';

// uExp: x exposure, y strength of the diffuse shoulder, z scale on every specular limit.
// uSkinG: x target brightness of fair skin (exposed units), y compression, z strength, w colour balance.
// uSkinC: rgb gain on skin for the current grade, w strength of the shaping light.
// uEyeG: rgb gain on eyes for the current grade, w most that dim skin may be lifted.
export const EXPOSURE = {
  uExp: { value: new THREE.Vector3(1, 0, 1) }, uSkinG: { value: new THREE.Vector4(1, 0.5, 0, 0) },
  uSkinC: { value: new THREE.Vector4(1, 1, 1, 0) }, uEyeG: { value: new THREE.Vector4(1, 1, 1, 1) },
};
export const EXPOSURE_PARS = 'uniform vec3 uExp; uniform vec4 uSkinG; uniform vec4 uSkinC; uniform vec4 uEyeG;\n#define vExp uExp\n';

// Used only when the renderer does not expose its grade (tests/the-matrix/cast/grades.mjs).
export const LOOK_SKIN = {
  'matrix-day': [1.14, 0.94, 0.92], rooftop: [1.15, 0.93, 1], 'matrix-night': [1.29, 0.85, 1.15], 'matrix-rain': [1.47, 0.77, 0.97],
  'matrix-noir': [1.21, 0.89, 1.13], 'matrix-interior': [1.08, 0.94, 1.26], club: [1.17, 0.9, 1.18], office: [1.18, 0.92, 0.92],
  interrogation: [1.19, 0.9, 1.14], lobby: [1.21, 0.9, 0.89], subway: [1.14, 0.93, 0.97], 'real-world': [1.27, 0.89, 0.73],
  pod: [1.13, 0.94, 0.92], wasteland: [1.14, 0.94, 0.88], dojo: [0.96, 1.01, 1.14], 'warm-interior': [0.86, 1.04, 1.4], oracle: [0.92, 1.01, 1.4],
};

const lum = c => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const clamp = (x, a, b) => (x < a ? a : x > b ? b : x);
const toLin = c => (c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
const toSrgb = c => (c <= 0.0031308 ? c * 12.92 : 1.055 * Math.pow(c, 1 / 2.4) - 0.055);
const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// The renderer's tone curve with no tint, as a reference for what a colour should look like.
function filmic(x, contrast, pivot) {
  if (x <= 0) return 0;
  const ev = Math.log2(x / 0.18), k = 0.64 * contrast, toe = k * 1.1, sh = k * 0.92, c = Math.log(pivot / (1 - pivot));
  const f = (e, s) => 1 / (1 + Math.exp(-(c + e * s)));
  const lo = f(-9, toe), hi = f(7.5, sh);
  return clamp((f(ev, toe + (sh - toe) * sstep(-2, 2, ev)) - lo) / (hi - lo), 0, 1);
}
function neutral(c, contrast, pivot) {
  const L = lum(c), o = c.map(v => filmic(v + (L - v) * 0.12, contrast, pivot)), mx = Math.max(...c);
  const t = toLin(filmic(L, contrast, pivot)) / Math.max(L, 1e-6), w = 0.45 * (1 - sstep(0.5, 4, mx));
  const m = o.map((v, i) => v + (toSrgb(Math.min(1, c[i] * t)) - v) * w), y = lum(m);
  return m.map(v => clamp(y + (v - y) * 1.1, 0, 1));
}
const chroma = d => { const c = d.map(toLin), l = Math.max(lum(c), 1e-5); return c.map(v => Math.max(v / l, 0.03)); };

/**
 * Gain on scene light that takes back `share` of the tint a grade puts on colour `ref` at brightness `level`.
 * `grade(r, g, b)` returns display colour.
 */
export function gradeGain(grade, ref, level, share, spec = {}) {
  const contrast = spec.contrast ?? 1, pivot = spec.pivot ?? 0.46, rl = lum(ref), acc = [0, 0, 0];
  const norm = (k, c) => { const l = lum(c.map((v, i) => v * k[i])) / lum(c); return k.map(v => v / l); };
  const steps = [0.6, 1, 1.6];
  for (const s of steps) {
    const c = ref.map(v => (v / rl) * level * s), want = chroma(neutral(c, contrast, pivot)); let k = [1, 1, 1];
    for (let it = 0; it < 8; it++) {
      const got = chroma(grade(c[0] * k[0], c[1] * k[1], c[2] * k[2], [0, 0, 0]));
      k = norm(k.map((v, i) => clamp(v * Math.pow(want[i] / got[i], 0.7), 0.4, 2.5)), c);
    }
    k.forEach((v, i) => { acc[i] += Math.log(v) / steps.length; });
  }
  // heavily drained looks keep more of their own character
  const big = Math.max(...acc.map(Math.abs)), w = share * Math.min(1, 0.7 / Math.max(big, 1e-3));
  const k = norm(acc.map(v => Math.exp(v * w)), ref);
  return k.every(Number.isFinite) ? k : [1, 1, 1];
}

const SKIN_REF = [0.5, 0.27, 0.19], EYE_REF = [0.4, 0.38, 0.36];
const KEEP = new Set(['alarm', 'code']);

/** Keeps EXPOSURE in step with R. Returns a function that stops following. */
export function followExposure(R) {
  const u = EXPOSURE.uExp.value, s = EXPOSURE.uSkinG.value, c = EXPOSURE.uSkinC.value, e4 = EXPOSURE.uEyeG.value;
  const reset = () => { u.set(1, 0, 1); s.z = 0; c.set(1, 1, 1, 0); e4.set(1, 1, 1, 1); };
  reset();
  if (!R?.fxLight || !R.onBeforeRender) return () => {};
  let seen = null, gs = [1, 1, 1], ge = [1, 1, 1];
  const sync = () => {
    const e = R.exposure ?? R.fxLight.sceneExposure;
    // When the renderer limits lamp light on characters itself, ours steps back.
    const shared = !!R.charLimits && R.charLimits.light > 0;
    const k = shared ? T.limitShare : 1, ks = shared ? T.specShare : 1;
    u.set(Math.min(16, Math.max(0.1, e > 0 ? e : 1)), T.lightShoulder * k, 1 / Math.max(0.05, T.specLimit * ks));
    const key = Math.min(0.3, Math.max(0.05, R.fxLight.key || 0.12));
    // faces sit above the scene's key, less so the brighter the scene
    const target = T.skinTarget * Math.pow(key / 0.1, T.skinFollow);
    s.set(target, T.skinCompress, T.skinGuard, T.skinBalance);
    const G = R.grade, id = (G?.color ? G.key : '') + '|' + R.lookId + '|' + T.skinGrade + '|' + target.toFixed(2);
    if (id !== seen) {
      seen = id; gs = ge = [1, 1, 1];
      if (!KEEP.has(R.lookId)) {
        if (G?.color && G.key) {
          const spec = G.spec || {};
          if (!(spec.monoAmt > 0.3)) {
            const f = (r, g, b, o) => G.color(r, g, b, o);
            gs = gradeGain(f, SKIN_REF, target, T.skinGrade, spec); ge = gradeGain(f, EYE_REF, target, T.skinGrade, spec);
          }
        } else if (LOOK_SKIN[R.lookId]) gs = LOOK_SKIN[R.lookId].map(v => 1 + (v - 1) * T.skinGrade / 0.55);
      }
    }
    c.set(gs[0], gs[1], gs[2], T.skinShape); e4.set(ge[0], ge[1], ge[2], T.skinLiftMax);
  };
  // skin sets its own resting balance; the renderer need not relax it further by default
  if (R.skinLight) R.skinLight.managed = true;
  sync();
  const off = R.onBeforeRender(sync);
  return () => { if (typeof off === 'function') off(); reset(); };
}
