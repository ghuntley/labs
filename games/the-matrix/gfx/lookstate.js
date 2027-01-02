// Turns a resolved look into linear runtime values that can be blended.
import * as THREE from '../vendor/three.module.min.js';
import { toColor, toVec } from './lights.js';
import { TUNE } from './tuning.js';
import { fitFogDensity, liftHaze } from './exposure.js';
import { fitFor, thin } from './lookfit.js';

export const lumC = c => 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b;
const col = (c, k = 1) => toColor(c).multiplyScalar(k);
const amount = v => (v === false ? 0 : v === true || v === undefined || v === null ? 1 : Math.max(0, +v || 0));
const clamp01 = v => Math.min(1, Math.max(0, +v || 0));

// A tinted rim keeps most of the brightness of a white one, with its colour eased a little.
function rimTint(c, k) {
  const t = toColor(c), l = Math.max(lumC(t), 0.05), g = (k * Math.pow(Math.min(l, 1), 0.4)) / l;
  t.r += (l - t.r) * 0.25; t.g += (l - t.g) * 0.25; t.b += (l - t.b) * 0.25;
  return t.multiplyScalar(g);
}

export function buildState(L, sky, env = {}) {
  const dim = Math.max(0, L.dimK ?? 1);
  // dimming lowers the light and, more gently, what auto exposure aims for
  const dimLight = dim, dimKey = Math.pow(Math.max(dim, 0.02), 0.55);
  const sunDir = toVec(L.sun.dir || [0.4, 0.8, 0.3]).normalize();
  if (sunDir.lengthSq() < 0.5) sunDir.set(0.4, 0.8, 0.3).normalize();
  if (sunDir.y < 0) sunDir.negate(); // given as the direction the light travels
  const sunI = Math.max(0, L.sun.intensity ?? 0) * dimLight;
  const sunCol = col(L.sun.color);
  let skyType = L.sky, skyOver = L.skyParams || {};
  if (L.background !== undefined && L.background !== null) { skyType = L.background; skyOver = {}; }
  const sp = sky.resolve(skyType, skyOver);
  const skyLum = lumC(sp.horizon) * 0.6 + lumC(sp.zenith) * 0.4;

  const ambK = (L.ambient.intensity ?? 0.5) * dimLight;
  const ambSky = col(L.ambient.sky, ambK), ambGround = col(L.ambient.ground ?? L.ambient.sky, ambK);

  // fog colour follows the sky outdoors unless the set chose one
  const authoredFog = env.fog && (typeof env.fog === 'string' || env.fog.color !== undefined);
  let fogCol = col(L.fog.color, L.fog.gain ?? 1);
  const hz = lumC(sp.horizon), fl = Math.max(lumC(fogCol), 1e-4);
  if (L.fog.gain !== undefined) { /* explicit radiance scale */ }
  else if (sp.flat && !L.interior && skyLum > 1) fogCol = sp.horizon.clone();
  else if (!L.interior && !authoredFog && !sp.flat) fogCol.lerp(sp.horizon, 0.6);
  else if (!L.interior && !sp.flat) fogCol.multiplyScalar(THREE.MathUtils.clamp((hz * 0.8) / fl, 0.5, 3)); // authored swatches describe hue; the sky sets the level
  else if (L.interior) {
    // keep haze in proportion to the room's light
    const cap = Math.max(0.004, (L.key ?? 0.16) * 0.6);
    fogCol.multiplyScalar(Math.min(authoredFog ? 1 : 0.5, cap / fl) * Math.max(dimLight, 0.3));
  }
  const fogSun = sunCol.clone().multiplyScalar(sunI * (L.fog.sun ?? 0) * 0.1);
  // Heavy authored fog is eased off so the middle distance stays readable.
  const exact = L.fog.exact || (sp.flat && !L.interior && skyLum > 1);
  let fogGlow = 0;
  // haze marched over a long distance indoors was sized for a cavern
  const vast = !!L.interior && (L.vol.dist ?? 0) > TUNE.vastInsideM;
  let fogD = L.fog.density ?? 0, fogS = L.fog.start ?? 0, fogMax = L.fog.max ?? 1;
  if (!exact) {
    if (L.fog.authored) fogD = fitFogDensity(fogD, !!L.interior);
    if (!L.fog.start && !L.fog.exp2) fogS = L.interior ? TUNE.fogStartInside : TUNE.fogStartOutside;
    fogMax = Math.min(fogMax, L.interior ? TUNE.fogMaxInside : TUNE.fogMaxOutside);
    if (L.interior && !vast && !L.fog.exp2 && fogD > 0) {
      const thin = 1 - THREE.MathUtils.smoothstep(fogD, TUNE.fogLiftKnee, TUNE.fogLiftKnee * 2.5);
      // volumetric haze already carries depth where it is dense
      const carried = THREE.MathUtils.smoothstep(L.vol.density ?? 0, 0.01, 0.02);
      fogD = liftHaze(fogD, TUNE.fogLiftInside * (1 - carried), TUNE.fogLiftKnee);
      if (L.fog.max === undefined || L.fog.max >= 1) fogMax += (Math.min(fogMax, TUNE.fogGlowMax) - fogMax) * thin;
      if (!authoredFog && L.fog.gain === undefined) fogGlow = 1 - carried;
    }
  }
  const ev = [...(L.ev || [0, 0])], fixed = !ev[0] && !ev[1];

  const daylight = THREE.MathUtils.clamp((lumC(sp.horizon) + sunI * 0.3) / 2, 0, 1);
  // fitted corrections; voids and flat white worlds keep what they were given
  const fit = fitFor(L.id, env.void || sp.flat && !L.interior && skyLum > 1 || L.lookFit === false ? 0 : L.lookFit ?? 1, L.key ?? 0.16, dimKey), fk = Math.min(1, fit.on);
  // exposure fixed by hand stays exact unless the author asks for the correction
  fit.fixed = fixed ? 1 : 0;
  if (fixed && L.lookFit === undefined) fit.max = fit.lift = fit.shape = 0;
  const ease = v => 1 + (v - 1) * fk;
  const veil = (L.interior ? TUNE.veilInside : TUNE.veilOutside);
  const ambFill0 = L.ambient.fill ?? (L.interior ? 0.3 : 0.12);
  const fill = L.fill || {};
  const st = {
    id: L.id, interior: !!L.interior, dim,
    // what a set with baked light gets back of the thinning below
    unthin: [ambFill0 > 0 ? ambFill0 / Math.max(1e-6, thin(ambFill0, veil, L.interior ? TUNE.veilInsideFloor : TUNE.veilOutsideFloor, fk)) : 1, L.interior && (L.gi ?? 1) > 0 ? (L.gi ?? 1) / thin(L.gi ?? 1, TUNE.veilBounce, TUNE.veilBounce / Math.min(1, Math.max(0.3, L.bounce ?? 1)), fk) : 1],
    sunDir, sunCol, sunI, sunSoft: L.sun.soft ?? 1, sunShadow: L.sun.shadow === false ? 0 : +(L.sun.shadow ?? 1),
    ambSky, ambGround, ambFill: thin(ambFill0, veil, L.interior ? TUNE.veilInsideFloor : TUNE.veilOutsideFloor, fk) * fit.amb, fit,
    sky: sp, skyType,
    fogCol, fogSun, fogD, fogGlow: fogGlow * ease(TUNE.veilFog), fogH: L.fog.height || (typeof L.ground === 'number' ? L.ground : 0), fogF: L.fog.falloff ?? 0, fogS, fogMax, fogSq: L.fog.exp2 ? 1 : 0, fogFit: exact || L.fog.gain !== undefined ? 0 : (L.fog.fit ?? 1),
    volD: (L.vol.density ?? 0), volLift: vast ? 0 : 1, volA: L.vol.aniso ?? 0.5, volAmb: thin(L.vol.ambient ?? 0.2, TUNE.veilHaze, TUNE.veilHazeFloor, fk), volSun: L.vol.sun ?? 1, volL: L.vol.lights ?? 1, volN: L.vol.noise ?? 0.3, volDist: L.vol.dist ?? 50,
    volTint: col(L.vol.color ?? '#ffffff'), volH: L.vol.height ?? 0, volF: L.vol.falloff ?? 0,
    exposure: L.exposure ?? 0, key: (L.key ?? 0.16) * dimKey, ev,
    envI: (L.envI ?? 1) * (sp.flat && skyLum > 1 && !L.interior ? Math.min(1, (lumC(ambSky) / Math.PI) * 1.5 / skyLum) : 1), gi: L.interior ? thin(L.gi ?? 1, TUNE.veilBounce, TUNE.veilBounce / Math.min(1, Math.max(0.3, L.bounce ?? 1)), fk) : (L.gi ?? 1), bounce: L.bounce ?? 1, ao: L.ao ?? 1,
    lightmap: (L.lightmap ?? 1) * dimLight, lmTint: col(L.lightmapTint ?? (L.id === 'alarm' ? '#ff5040' : '#ffffff')),
    giTint: col(L.giTint ?? '#ffffff'),
    practical: (L.practical ?? 1) * dimLight,
    bloom: L.bloom, softGlow: ease(TUNE.veilBloom), bloomThreshold: L.bloomThreshold, halation: L.halation, halC: col(L.halationColor),
    vignette: L.vignette, grain: L.grain, aberration: L.aberration, distortion: L.distortion, sharpen: L.sharpen,
    fillKey: col(fill.color ?? '#ffffff', thin(fill.key ?? 0, TUNE.veilCharFill, TUNE.veilCharFloor, fk)), fillRim: col(fill.rimColor ?? '#ffffff', fill.rim ?? 0), rimTint: rimTint(fill.rimColor ?? '#ffffff', fill.rim ?? 0),
    wet: L.wet ?? 0, rain: L.rain ?? 0, windows: L.windows ?? 0.1, windowGlow: L.windowGlow ?? 1, daylight,
    emissive: L.emissive ?? 1,
    code: L.code ?? 0, pulse: L.pulse ?? 0, lightning: L.lightning ?? 0, refl: L.refl ?? 1, ssr: L.ssr ?? 1,
    dof: L.dof ?? 1, playDof: amount(L.playDof), motionBlur: L.motionBlur ?? 1, aoRadius: L.aoRadius ?? 0.9, adapt: L.adapt ?? 0.8, levels: clamp01(L.levels ?? (fixed ? 0 : 1)), range: L.range ?? TUNE.rangeStops,
    // where an author turned occlusion off, these stay off unless asked for
    contact: amount(L.contact ?? (L.ao > 0 || L.ao === undefined ? 1 : 0)), grounding: amount(L.grounding ?? L.contact ?? (L.ao > 0 || L.ao === undefined ? 1 : 0)),
    charLimit: L.charLimit === false ? 0 : Math.max(0, L.charLimit ?? 1),
    raw: L,
  };
  return st;
}

// Blend two states. Non-numeric values switch halfway.
export function mixState(a, b, t) {
  if (t <= 0) return a; if (t >= 1) return b;
  const o = mix(a, b, t);
  if (a.hdri !== b.hdri) o.hdriBlend = { from: a, to: b, t };
  return o;
}
function mix(a, b, t) {
  if (typeof b === 'number') return typeof a === 'number' ? a + (b - a) * t : b;
  if (b?.isColor) return a?.isColor ? a.clone().lerp(b, t) : b;
  if (b?.isVector3) return a?.isVector3 ? a.clone().lerp(b, t).normalize() : b;
  if (Array.isArray(b)) return Array.isArray(a) && a.length === b.length ? b.map((v, i) => mix(a[i], v, t)) : b;
  if (b && typeof b === 'object' && a && typeof a === 'object') {
    const o = {};
    for (const k in b) o[k] = k === 'hdri' ? (t < 0.5 ? a[k] : b[k]) : k === 'raw' || k === 'flat' || k === 'hidden' ? (k === 'raw' ? b : t < 0.5 ? a[k] : b[k]) : mix(a[k], b[k], t);
    return o;
  }
  return t < 0.5 ? a : b;
}
