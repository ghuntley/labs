// Feel and budget tuning for the renderer. Switches in `on` turn single features off for comparison.
export const TUNE = {
  on: { pom: true, silhouette: true, ao: true, contact: true, bounce: true, gi: true, shafts: true, volumetrics: true, bloom: true, dof: true, autoExposure: true, rim: true, finish: true, dapple: true, dynamicRes: true, reflections: true, refraction: true, flicker: true, dappleClouds: true },

  // exposure
  exposureAdaptUpPerSec: 2.2, exposureAdaptDownPerSec: 1.4, exposureKey: 0.16,
  // light blending and flicker
  envRefreshSec: 0.35, flickerHz: 9, flickerDepth: 0.22, lightFadePerSec: 6, flashMaxPerSec: 3,
  // shadows
  shadowNearM: 9, shadowFarM: 48, shadowFarEveryFrames: 3, shadowSoftTexels: 1.6, contactShadowM: 0.35,
  // relief
  pomFadeStartM: 9, pomFadeEndM: 22, pomShadow: 0.75,
  // post
  aoRadiusM: 0.9, aoStrength: 1.0, bounceStrength: 0.8, bloomThreshold: 1.1, bloomStrength: 0.07,
  dofMaxPx: 11, dofFocusPerSec: 8, dofGameplay: 0.0,
  // dynamic resolution
  frameBudgetMs: 24, dynMinScale: 0.6, dynStepDown: 0.08, dynStepUp: 0.04, dynHoldSec: 2.5,
  cloudDriftRadPerSec: 0.0012,
  glowMax: 1.6, volMax: 0.5,
  // character light
  charFill: 1, charRim: 1, charFillTie: 0.5, charFillMax: 0.45, rigKnee: 0.75,
};
