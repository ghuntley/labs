// Tunables and per-tier feature tables for the gpu backend. Values that shape the look match render/tuning.js
// so the same descriptor gives the same picture on both backends.

export const TUNE = {
  // selection and health
  initTimeoutMs: 15000, healthFrames: 3, healthTimeoutMs: 20000, maxLateErrors: 20,
  // lights
  clusterX: 16, clusterY: 9, clusterZ: 24, clusterNearM: 0.5, clusterFarM: 160, specularClamp: 48,
  // shadows
  cascadeSplitLambda: 0.82, cascadeBlend: 0.12, cascadePadM: 150, shadowBiasTexels: 1.0, shadowNormalTexels: 1.5,
  shadowPenumbraM: 0.02, interiorFixedMaxM: 28, localShadowNearM: 0.08,
  // characters
  insetPenumbraM: 0.0025, insetMaxM: 6, insetTightM: 0.6,
  skinMfpMm: [3.67, 1.37, 0.68], sssRadius: 1.3, sssMaxPx: 48, skinTransmitMm: [5, 1.7, 1.0], skinTransmitGain: 1.3, poreTileM: 0.012, skinRoughScale: 1.0, catchlight: 3,
  hairDensity: 60, hairTransmit: 0.6, hairScatter: 0.5,
  giRadiusM: 2.0, giThicknessM: 0.5, giGain: 1.0, giTemporal: 0.08,
  charLightLimit: 2.2, charMinLevel: 0.25,
  // screen space
  aoRadiusM: 0.9, aoStrength: 1.25, contactLengthM: 0.35, contactThicknessM: 0.25,
  ssrMaxM: 24, ssrThicknessM: 0.35, ssrMaxRough: 0.5,
  taaBlend: 0.1, taaSettleFrames: 12, cutDistanceM: 4, cutAngleRad: 0.8,
  // volumetrics and fog
  fogSunExponent: 8, fogSunGain: 0.12, volMaxDistanceM: 80, volSunGain: 1, volLightGain: 1, volExtinction: 0.6, volTemporal: 0.15,
  // exposure
  meterHz: 10, meterW: 32, meterH: 18,
  // probes and runtime GI
  giMinCover: 0.35, giSaturation: 0.85, giSmooth: 0.5,
  maxObjectSamples: 256, maxProbes: 7, maxVolumes: 8,
  // post
  bloomKnee: 0.6, dofMaxPx: 14, dofSensorM: 0.024, motionBlurMaxPx: 40,
  captureQuality: 0.92,
};

// lights: drawn per frame. perCluster. cascades. shadowPx per cascade. localShadows, localPx.
// ao: [slices, steps] or 0. ssr: steps or 0. vol: [scale, steps] or 0. gi: probes solved. bloom: levels.
export const FEATURES = {
  min:    { sss: 0, inset: 0, ssgi: 0, strands: 0, lights: 8,   perCluster: 8,  cascades: 0, shadowPx: 0,    taps: 0,  localShadows: 0, localPx: 0,    aa: 'none', ao: 0,      contact: 0,  ssr: 0,  planar: 0,    vol: 0,          dof: 0,  bloom: 0, motionBlur: 0,  gi: 0,    giRays: 0,  probes: 0, env: 128, meter: 0, scale: 1 },
  low:    { sss: 0, inset: 0, ssgi: 0, strands: 0, lights: 24,  perCluster: 16, cascades: 2, shadowPx: 1024, taps: 4,  localShadows: 1, localPx: 256,  aa: 'fxaa', ao: [1, 4], contact: 6,  ssr: 0,  planar: 0,    vol: [0.25, 10], dof: 0,  bloom: 4, motionBlur: 0,  gi: 500,  giRays: 32, probes: 2, env: 128, scale: 1 },
  medium: { sss: 8, inset: 1024, ssgi: 0, strands: 0.4, lights: 96,  perCluster: 32, cascades: 3, shadowPx: 1536, taps: 8,  localShadows: 2, localPx: 512,  aa: 'taa',  ao: [2, 4], contact: 8,  ssr: 16, planar: 0.5,  vol: [0.35, 16], dof: 16, bloom: 5, motionBlur: 6,  gi: 1000, giRays: 48, probes: 4, env: 256, scale: 1 },
  high:   { sss: 12, inset: 1024, ssgi: [2, 6], strands: 1, lights: 128, perCluster: 48, cascades: 3, shadowPx: 2048, taps: 12, localShadows: 4, localPx: 512,  aa: 'taa',  ao: [2, 6], contact: 12, ssr: 24, planar: 0.5,  vol: [0.5, 24],  dof: 28, bloom: 6, motionBlur: 8,  gi: 2000, giRays: 64, probes: 6, env: 512, scale: 1 },
  ultra:  { sss: 20, inset: 2048, ssgi: [3, 8], strands: 1.5, lights: 256, perCluster: 64, cascades: 4, shadowPx: 2048, taps: 16, localShadows: 6, localPx: 512, aa: 'taa',  ao: [3, 6], contact: 16, ssr: 48, planar: 0.75, vol: [0.5, 40],  dof: 40, bloom: 6, motionBlur: 12, gi: 3500, giRays: 96, probes: 7, env: 512, scale: 1 },
};

const ALIASES = { volumetrics: 'vol', volumetric: 'vol', mblur: 'motionBlur', maxLights: 'lights', perCell: 'perCluster', shadow: 'shadowPx' };

// Resolves the feature table for a tier with user overrides and ?off= / ?on=.
export function resolveFeatures(tier, over = {}, search = '') {
  const f = { tier, taau: 0, compute: 1, meter: 1, forceMotionBlur: 0, ...(FEATURES[tier] || FEATURES.high) };
  const q = new URLSearchParams(search), o = { ...over };
  for (const k of (q.get('off') || '').split(',').filter(Boolean)) o[k] = false;
  for (const k of (q.get('on') || '').split(',').filter(Boolean)) o[k] = true;
  for (let [k, v] of Object.entries(o)) {
    const off = v === false || v === 0;
    if (k === 'taa') { if (off && f.aa === 'taa') f.aa = 'fxaa'; else if (v === true) f.aa = 'taa'; continue; }
    if (k === 'fxaa') { if (v) f.aa = 'fxaa'; continue; }
    if (k === 'taau') { if (!off) { f.taau = v === true ? 0.67 : v; f.aa = 'taa'; } continue; }
    if (k === 'shadows') { if (off) Object.assign(f, { cascades: 0, shadowPx: 0, localShadows: 0 }); else if (!f.shadowPx) for (const n of ['cascades', 'shadowPx', 'taps', 'localShadows', 'localPx']) f[n] = FEATURES.low[n]; continue; }
    if (k === 'reflections') { if (off) f.ssr = f.planar = 0; continue; }
    if (k === 'exposure') { f.meter = off ? 0 : 1; continue; }
    if ((k === 'motionBlur' || k === 'mblur') && !off) { f.forceMotionBlur = v === true ? 0.5 : v; f.motionBlur ||= FEATURES.high.motionBlur; continue; }
    k = ALIASES[k] || k;
    if (off) f[k] = k === 'aa' ? 'none' : 0;
    else if (v === true) f[k] = f[k] || FEATURES.high[k] || 1;
    else if (v !== undefined) f[k] = Array.isArray(FEATURES.high[k]) && typeof v === 'number' ? [FEATURES.high[k][0], v] : v;
  }
  if (!f.shadowPx) { f.cascades = 0; f.localShadows = 0; }
  if (f.cascades && !f.taps) f.taps = 4;
  if (f.localShadows && !f.localPx) f.localPx = 512;
  if (f.gi && !f.giRays) f.giRays = 32;
  f.probes = Math.min(f.probes, TUNE.maxProbes); f.localShadows = Math.min(f.localShadows, 6); f.lights = Math.min(f.lights, 256);
  return f;
}
