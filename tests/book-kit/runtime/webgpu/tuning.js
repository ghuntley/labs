// Tunables and per-tier feature tables for the gpu backend.

export const TUNE = {
  // selection and health
  initTimeoutMs: 15000, healthFrames: 3, healthTimeoutMs: 20000, maxLateErrors: 20,
  // lights
  clusterX: 16, clusterY: 9, clusterZ: 24, clusterNearM: 0.5, clusterFarM: 160,
  lightCutoff: 0.02, minRangeM: 1, maxRangeM: 80, defaultRadiusM: 0.05, maxFlashes: 8,
  // shadows
  cascadeSplitLambda: 0.8, cascadeBlend: 0.12, cascadePadM: 60, shadowBiasTexels: 1.0, shadowNormalTexels: 1.6,
  shadowSoftTexels: 1.6, localShadowNearM: 0.08, localShadowRefreshPerFrame: 6,
  // screen space
  aoRadiusM: 0.8, aoStrength: 1.0, contactLengthM: 0.35, contactThicknessM: 0.12,
  ssrMaxM: 24, ssrThicknessM: 0.35, ssrMaxRough: 0.55,
  taaBlend: 0.08, taaSettleFrames: 12,
  // volumetrics and fog
  volMaxM: 60, volTemporal: 0.12,
  // exposure
  meterHz: 10, meterW: 48, meterH: 27,
  // probes and GI
  probeSizePx: 128, giMaxProbes: 1536, giRays: 48, giCellM: 0.35,
  maxObjectSamples: 256, maxProbes: 7, maxVolumes: 8,
  // post
  dofMaxPx: 14, motionBlurMaxPx: 24, bloomLevels: 5,
  captureQuality: 0.92,
};

// lights: drawn per frame. perCluster. cascades. shadowPx per cascade. localShadows, localPx.
// ao: [slices, steps] or 0. ssr: steps or 0. vol: [scale, steps] or 0.
export const FEATURES = {
  min:    { lights: 8,   perCluster: 8,  cascades: 0, shadowPx: 0,    taps: 0,  localShadows: 0, localPx: 0,    aa: 'none', ao: 0,      contact: 0,  ssr: 0,  planar: 0,    vol: 0,          dof: 0,  bloom: 0, motionBlur: 0, gi: 0, probes: 0, scale: 1 },
  low:    { lights: 24,  perCluster: 16, cascades: 2, shadowPx: 1024, taps: 4,  localShadows: 1, localPx: 256,  aa: 'fxaa', ao: [1, 4], contact: 0,  ssr: 0,  planar: 0,    vol: [0.25, 12], dof: 0,  bloom: 1, motionBlur: 0, gi: 1, probes: 2, scale: 1 },
  medium: { lights: 64,  perCluster: 32, cascades: 3, shadowPx: 1024, taps: 8,  localShadows: 2, localPx: 512,  aa: 'taa',  ao: [2, 4], contact: 8,  ssr: 16, planar: 0.5,  vol: [0.35, 16],  dof: 16, bloom: 1, motionBlur: 0, gi: 1, probes: 4, scale: 1 },
  high:   { lights: 128, perCluster: 48, cascades: 4, shadowPx: 2048, taps: 12, localShadows: 4, localPx: 512,  aa: 'taa',  ao: [2, 6], contact: 12, ssr: 32, planar: 0.5,  vol: [0.5, 20],  dof: 32, bloom: 1, motionBlur: 8, gi: 1, probes: 6, scale: 1 },
  ultra:  { lights: 256, perCluster: 64, cascades: 4, shadowPx: 2048, taps: 16, localShadows: 6, localPx: 1024, aa: 'taa',  ao: [3, 8], contact: 16, ssr: 48, planar: 0.75, vol: [0.5, 32],  dof: 48, bloom: 1, motionBlur: 12, gi: 1, probes: 7, scale: 1 },
};

const ALIASES = { taa: 'aa', shadows: 'cascades', volumetrics: 'vol', volumetric: 'vol', reflections: 'ssr', ssgi: 'ssgi' };

// Resolves the feature table for a tier with user overrides and ?off= / ?on=.
export function resolveFeatures(tier, over = {}, search = '') {
  const f = { ssgi: 0, taau: 0, oit: 0, meshlets: 0, compute: 1, ...FEATURES[tier] || FEATURES.high };
  const q = new URLSearchParams(search), o = { ...over };
  for (const k of (q.get('off') || '').split(',').filter(Boolean)) o[k] = false;
  for (const k of (q.get('on') || '').split(',').filter(Boolean)) o[k] = true;
  for (let [k, v] of Object.entries(o)) {
    if (k === 'taa') { if (v === false && f.aa === 'taa') f.aa = 'fxaa'; else if (v === true) f.aa = 'taa'; continue; }
    if (k === 'taau' && v) { f.taau = v === true ? 0.67 : v; f.aa = 'taa'; continue; }
    k = ALIASES[k] || k;
    if (v === false || v === 0) f[k] = k === 'aa' ? 'none' : 0;
    else if (v === true) f[k] = f[k] || FEATURES.high[k] || 1;
    else if (v !== undefined) f[k] = v;
  }
  if (!f.cascades && !f.shadowPx) f.localShadows = 0;
  if (f.cascades && !f.shadowPx) { f.shadowPx = 1024; f.taps = f.taps || 4; }
  return f;
}
