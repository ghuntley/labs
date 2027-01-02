// Every number that shapes surface relief. Distances are metres, angles are cosines.

// Per quality tier. `steps` bounds the view march, `refine` the search inside the last step.
// `fadeM` is where relief has faded out; `fadePx` is the projected shift in pixels below which it fades.
// `shadowSteps` and `lamps` bound self-shadowing. `minDepthM` drops relief too shallow to pay for.
export const TIERS = {
  min: { on: false },
  low: { on: true, level: 1, steps: [4, 10], refine: 1, pxPerStep: 3, fadeM: 7, fadePx: 1.5, shadowSteps: 0, lamps: 0, minDepthM: 0.008, lodBias: 0.5 },
  medium: { on: true, level: 2, steps: [5, 16], refine: 2, pxPerStep: 2.2, fadeM: 12, fadePx: 1.0, shadowSteps: 5, lamps: 1, minDepthM: 0.004, lodBias: 0.25 },
  high: { on: true, level: 3, steps: [6, 28], refine: 4, pxPerStep: 1.5, fadeM: 22, fadePx: 0.6, shadowSteps: 8, lamps: 2, minDepthM: 0.002, lodBias: 0 },
  ultra: { on: true, level: 4, steps: [8, 40], refine: 5, pxPerStep: 1.2, fadeM: 32, fadePx: 0.5, shadowSteps: 12, lamps: 3, minDepthM: 0.0015, lodBias: 0 },
};

export const TUNE = {
  fadeShare: 0.4,          // share of fadeM over which relief fades out
  depthReach: 900,         // fade distance per metre of depth, capped by the tier's fadeM
  minReachM: 5,
  maxSlope: 7,             // longest sideways travel per unit of depth on flat surfaces
  maxDepthM: 0.5,
  defaultDepthM: 0.02,
  defaultShadow: 0.8,
  shadowSoft: 6,           // higher is harder
  shadowMaxSlope: 6,
  shadowFade: 0.6,         // share of the fade distance over which self-shadowing runs
  scaleFollow: [0.6, 1.6], // how far library depth follows a material's texture scale
  cavity: 0.25,            // extra occlusion in deep recesses of custom materials without an aoMap
  puddleFill: 0.55,        // how strongly low areas collect water
};
