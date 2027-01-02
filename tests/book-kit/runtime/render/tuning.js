// Tunable numbers and per-tier feature tables for the gl backend.

export const TUNE = {
  // shadows
  cascadeLambda: 0.82,          // 0 uniform .. 1 logarithmic splits
  cascadeNearM: 0.3,
  shadowPenumbraM: 0.02,        // filter radius at softness 1
  shadowBackM: 150,             // how far behind a cascade casters are kept
  shadowNormalBiasTexels: 1.5,
  shadowDepthBiasTexels: 1.0,
  farCascadeEveryFrames: 2,
  interiorFixedMaxM: 28,        // interiors smaller than this use one fitted map
  localShadowNearM: 0.08,
  // lights
  clusterCellMinM: 1.5,
  clusterMaxExtentM: 160,
  specularClamp: 48,
  // characters
  charLightLimit: 2.2,          // exposed irradiance/PI where lamp light on characters saturates
  charMinLevel: 0.25,
  // atmosphere
  fogSunExponent: 8,
  fogSunGain: 0.12,
  volSunGain: 1.0,
  volSunGainIndoor: 0.8,        // interiors are exposed for shade, so the same haze reads far stronger
  volLightGain: 0.7,
  volCeiling: 0.35,             // exposed in-scatter where the roll-off acts
  volCeilingIndoor: 0.45,
  volExtinction: 0.5,           // share of extinction applied to the scene behind
  volNearM: 2.5,
  volNearIndoorM: 1.0,
  // screen space
  aoRadiusM: 1.4,
  aoStrength: 1.8,              // exponent on visibility
  aoDirect: 0.6,                // share of occlusion applied to local lights without shadows
  contactLengthM: 0.35,
  contactThicknessM: 0.25,
  // post
  taaBlend: 0.1,
  taaSettleFrames: 12,
  taaSettleSoftware: 6,
  bloomKnee: 0.6,
  dofMaxPx: 14,                 // at 1080p
  dofSensorM: 0.024,
  motionBlurMaxPx: 40,
  meterEveryFrames: 6,
  cutDistanceM: 4,
  cutAngleRad: 0.8,
  staleAfterUpdates: 8,         // updates without a frame after which temporal history is dropped
};

// maxLights per frame, perCell per cluster, grid = cluster dims.
export const FEATURES = {
  min:    { scale: 1, maxLights: 4, perCell: 4, grid: [8, 2, 8], shadow: 0, cascades: 0, taps: 0, localShadows: 0, cubeShadows: 0,
            env: 0, probes: 0, gi: 0, giRays: 0, aa: 'none', ao: 0, aoDiv: 4, contact: 0, vol: 0, volDiv: 4, ssr: 0, planar: 0, bloom: 0, dof: 0, mblur: 0, post: 0, meter: 0 },
  low:    { scale: 0.8, maxLights: 16, perCell: 4, grid: [12, 4, 12], shadow: 1024, cascades: 2, taps: 4, localShadows: 1, cubeShadows: 0,
            env: 128, probes: 2, gi: 500, giRays: 32, aa: 'fxaa', ao: 4, aoDiv: 2, contact: 6, vol: 10, volDiv: 4, ssr: 0, planar: 0, bloom: 4, dof: 8, mblur: 0, post: 1, meter: 1 },
  medium: { scale: 0.9, maxLights: 32, perCell: 8, grid: [16, 6, 16], shadow: 1536, cascades: 3, taps: 8, localShadows: 2, cubeShadows: 1,
            env: 256, probes: 4, gi: 1000, giRays: 48, aa: 'taa', ao: 8, aoDiv: 2, contact: 8, vol: 16, volDiv: 3, ssr: 0, planar: 0.35, bloom: 5, dof: 16, mblur: 6, post: 2, meter: 1 },
  high:   { scale: 1, maxLights: 64, perCell: 12, grid: [16, 8, 16], shadow: 2048, cascades: 3, taps: 12, localShadows: 4, cubeShadows: 2,
            env: 512, probes: 6, gi: 2000, giRays: 64, aa: 'taa', ao: 15, aoDiv: 2, contact: 12, vol: 24, volDiv: 2, ssr: 16, planar: 0.5, bloom: 6, dof: 28, mblur: 8, post: 3, meter: 1 },
  ultra:  { scale: 1, maxLights: 128, perCell: 16, grid: [16, 8, 16], shadow: 2048, cascades: 4, taps: 16, localShadows: 6, cubeShadows: 3,
            env: 512, probes: 8, gi: 3500, giRays: 96, aa: 'taa', ao: 18, aoDiv: 1, contact: 16, vol: 40, volDiv: 2, ssr: 24, planar: 0.75, bloom: 6, dof: 40, mblur: 12, post: 4, meter: 1 },
};

const OFF = { taa: { aa: 'fxaa' }, aa: { aa: 'none' }, ssr: { ssr: 0 }, dof: { dof: 0 }, vol: { vol: 0 }, volumetrics: { vol: 0 }, ao: { ao: 0 }, contact: { contact: 0 }, gi: { gi: 0 },
  bloom: { bloom: 0 }, shadows: { shadow: 0, cascades: 0, localShadows: 0 }, planar: { planar: 0 }, reflections: { planar: 0, ssr: 0 }, probes: { probes: 0 }, motionBlur: { mblur: 0 }, mblur: { mblur: 0 }, exposure: { meter: 0 } };

// What `features: { x: true }` turns on where the tier leaves x off, on the two lowest tiers.
const CHEAP = { dof: 8, mblur: 4, ssr: 8, ao: 4, contact: 6, vol: 8, bloom: 3, planar: 0.25 };

export function featuresFor(tier, over = {}, caps = {}) {
  const f = { ...FEATURES[tier] || FEATURES.high, tier, ssgi: 0 };
  if (caps.handheld) { f.shadow = Math.min(f.shadow, 1024); f.env = Math.min(f.env, 256); f.probes = Math.min(f.probes, 3); f.gi = Math.min(f.gi, 800); }
  if (caps.hdr === false) Object.assign(f, { env: 0, probes: 0, aa: 'none', ao: 0, contact: 0, vol: 0, ssr: 0, planar: 0, bloom: 0, dof: 0, mblur: 0, post: 0, meter: 0 });
  for (const [k, v] of Object.entries(over || {})) {
    if (v === false || v === 0) Object.assign(f, OFF[k] || { [k]: 0 });
    else if (k === 'taa' && v === true) f.aa = 'taa';
    else if (k === 'fxaa' && v === true) f.aa = 'fxaa';
    else if (k === 'motionBlur') f.forceMotionBlur = v === true ? 0.5 : v;
    else if (k === 'ssgi') f.ssgi = v === true ? 1 : v;
    else if (v !== true && k in f) f[k] = v;
    else if (v === true && k in f && !f[k]) f[k] = (tier === 'low' || tier === 'min') && CHEAP[k] !== undefined ? CHEAP[k] : FEATURES.high[k];
  }
  if (!f.shadow) { f.cascades = 0; f.localShadows = 0; }
  if (caps.maxTexture) f.shadow = Math.min(f.shadow, caps.maxTexture / 2);
  return f;
}
