// Lighting moods. `overcast` is matched to the 1997 footage.
import * as THREE from 'three';
import { U } from './mat.js';

const C = (h, k = 1) => { const c = new THREE.Color(h); return [c.r * k, c.g * k, c.b * k]; };
export const MOODS = {
  overcast: { sun: [-0.5, 0.6, 0.5], sunCol: C('#ffe0d0', 0.95), sky: C('#cfc8d4', 0.85), gnd: C('#6e565e', 0.65), top: C('#c4c0cc', 1.25), hor: C('#efe6e0', 1.75), cloud: C('#fbf8f6', 1.9), cloudDark: C('#b4aebb', 1.35), fog: C('#c8bcbc', 1.05), fogSun: C('#e8d8cc', 1.2), fogD: 0.0024, cover: 0.85, shadow: 0.6, night: 0, exposure: 0.95, sat: 1.0, contrast: 1.1, lift: [0.035, 0.022, 0.03], gain: [1.03, 0.98, 0.97], tint: [0.02, -0.004, 0.012], bloom: 0.3, sunSize: 0 },
  golden: { sun: [-0.8, 0.3, 0.35], sunCol: C('#ffb878', 2.6), sky: C('#a8b0d8', 0.85), gnd: C('#8a6458', 0.7), top: C('#5a78b8', 1.1), hor: C('#ffc890', 1.7), cloud: C('#ffd0a0', 1.8), cloudDark: C('#8a7090', 1.0), fog: C('#e8b898', 1.25), fogSun: C('#ffc080', 2.2), fogD: 0.0032, cover: 0.45, shadow: 0.85, night: 0.08, exposure: 1.0, sat: 1.12, contrast: 1.06, lift: [0.03, 0.015, 0.03], gain: [1.04, 1.0, 0.95], tint: [0.0, 0.0, 0.03], bloom: 0.5, sunSize: 0.0006 },
  clear: { sun: [0.4, 0.75, 0.45], sunCol: C('#fff0dc', 2.3), sky: C('#b0c8f0', 0.95), gnd: C('#80705e', 0.7), top: C('#3a70c8', 1.2), hor: C('#cfe0f0', 1.6), cloud: C('#ffffff', 2.0), cloudDark: C('#a0acc0', 1.3), fog: C('#c4d4e4', 1.35), fogSun: C('#fff0d8', 1.8), fogD: 0.0017, cover: 0.35, shadow: 0.85, night: 0, exposure: 0.95, sat: 1.1, contrast: 1.05, lift: [0.02, 0.02, 0.03], gain: [1.02, 1.0, 0.98], tint: [0, 0, 0.02], bloom: 0.35, sunSize: 0.0004 },
  dusk: { sun: [-0.85, 0.16, -0.3], sunCol: C('#ff8a60', 1.7), sky: C('#8a80c0', 0.85), gnd: C('#5a4050', 0.7), top: C('#2a3470', 1.0), hor: C('#ff9070', 1.4), cloud: C('#ff9a80', 1.3), cloudDark: C('#4a4070', 0.9), fog: C('#a07890', 1.0), fogSun: C('#ff9060', 1.8), fogD: 0.0026, cover: 0.5, shadow: 0.7, night: 0.6, exposure: 1.15, sat: 1.12, contrast: 1.05, lift: [0.03, 0.02, 0.05], gain: [1.03, 0.98, 1.0], tint: [0.01, 0, 0.04], bloom: 0.7, sunSize: 0.0008 },
  night: { sun: [0.3, 0.7, -0.5], sunCol: C('#8098e0', 0.55), sky: C('#5060a0', 0.75), gnd: C('#403848', 0.7), top: C('#0a1030', 1.0), hor: C('#3a3a68', 1.0), cloud: C('#4a4a78', 1.0), cloudDark: C('#1a1a38', 1.0), fog: C('#2c2c50', 1.0), fogSun: C('#404878', 1.0), fogD: 0.003, cover: 0.4, shadow: 0.5, night: 1, exposure: 1.35, sat: 1.1, contrast: 1.05, lift: [0.02, 0.02, 0.05], gain: [1, 1, 1.03], tint: [0, 0.005, 0.03], bloom: 0.9, sunSize: 0.0002 },
};

export function mixMood(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b;
  const o = {};
  for (const k in a) o[k] = Array.isArray(a[k]) ? a[k].map((v, i) => v + (b[k][i] - v) * t) : a[k] + (b[k] - a[k]) * t;
  return o;
}
const set = (c, v, k = 1) => c.setRGB(v[0] * k, v[1] * k, v[2] * k);
export function applyMood(R, m) {
  U.uSunDir.value.set(m.sun[0], Math.max(0.12, m.sun[1]), m.sun[2]).normalize();
  set(U.uSunCol.value, m.sunCol); set(U.uSkyCol.value, m.sky); set(U.uGndCol.value, m.gnd);
  set(U.uFogCol.value, m.fog); set(U.uFogSun.value, m.fogSun);
  U.uFog.value.set(m.fogD, 30, 0.9, 0);
  U.uNight.value = m.night; U.uShadowK.value = m.shadow;
  set(U.uRefl.value, m.hor, 0.8); set(U.uReflLow.value, m.gnd, 0.6);
  const s = R.sky.material.uniforms;
  set(s.uTop.value, m.top); set(s.uHor.value, m.hor); set(s.uCloud.value, m.cloud); set(s.uCloudDark.value, m.cloudDark); set(s.uSunCol.value, m.sunCol);
  s.uCover.value = m.cover; s.uSunSize.value = m.sunSize;
  const f = R.fx; f.exposure = m.exposure; f.sat = m.sat; f.contrast = m.contrast; f.bloom = m.bloom;
  f.lift.set(...m.lift); f.gain.set(...m.gain); f.tint.set(...m.tint);
}
