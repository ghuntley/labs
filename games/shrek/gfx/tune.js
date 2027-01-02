// Feel and budget tuning for the renderer. Switches in `on` turn single features off for comparison.
export const TUNE = {
  on: { pom: true, silhouette: true, ao: true, contact: true, bounce: true, gi: true, shafts: true, volumetrics: true, bloom: true, dof: true, autoExposure: true, rim: true, finish: true, dapple: true, dynamicRes: true, reflections: true, refraction: true, flicker: true, dappleClouds: true, shotLight: true, shotShadow: true, taa: true, reactive: true, motionBlur: true, fit: true },

  // exposure
  exposureAdaptUpPerSec: 2.2, exposureAdaptDownPerSec: 1.4, exposureKey: 0.16,
  // fit toward the film: share kept in play, seconds to ease between play and cutscene, calibration of the meter,
  // widest colour shift in stops, and how far one frame's reading counts in general, in close-ups and under bursts of light
  fitPlay: 0.85, fitEaseSec: 1.2, fitBias: 0.16, fitSpread: 0.85, fitChroma: 0.6, fitTintMax: 0.45, fitTrust: 0.8, fitTrustClose: 0.7, fitTrustBurst: 0.25, fitKeep: 1,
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
  // temporal antialiasing
  taaFrames: 12, taaFramesMoving: 5, taaClip: 1.25, taaReactive: 1, taaSharpen: 0.45, taaSharpenMoving: 0.3, taaLodBias: -0.25,
  taaSettleFrames: 6, taaJumpM: 6, taaJumpCos: 0.8, taaMinScale: 0.5,
  velocityDraws: 300, velocityInstances: 4096, velocityJumpM: 4,
  // motion blur: exposure time, longest streak in pixels at 1080p, share kept for camera motion in play
  motionBlurSec: 1 / 160, motionBlurMaxPx: 22, motionBlurPlayCam: 0.4,
  // character light
  charFill: 0.8, charRim: 0.9, charFillTie: 0.6, charFillMax: 0.45, rigKnee: 0.75,
  // shot light
  shotFadeSec: 0.25, shotSettleSec: 0.3, shotLow: 0.65, shotHigh: 1.35, shotRound: 0.45, shotEven: 0.6, shotKeepMax: 0.2,
  shotSat: 0.9, shotFireGold: 0.6, shotFlicker: 0.6, shotRim: 0.35, shotForm: 0.6, shotWrap: 0.06, shotKnee: 0.8, shotFlat: 0.45, shotFlatDim: 0.8,
  shotReach: 3.5, shotQuad: 0.85, charFire: 0.35, shotSoft: 0.06,
};
