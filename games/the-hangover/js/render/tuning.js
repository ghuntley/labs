// Feel and budget values of the renderer. Units are in the names.
export const RT = {
  // dynamic resolution
  frameBudgetMs: 18.5,
  slowFrameMs: 24,
  fastFrameMs: 15,
  resStepDown: 0.1,
  resStepUp: 0.05,
  resMin: 0.6,
  resSettleSec: 1.5,
  resRaiseAfterSec: 4,
  tierDropAfterSec: 8,

  // transitions
  lookBlendSec: 0,
  lightFadeSec: 0.35,
  lightRepickSec: 0.25,
  exposureAdaptPerSec: 2.5,
  focusPullPerSec: 10,
  dofFadePerSec: 6,

  // lens
  dofMaxPx: 9,            // at 1080p and blur 1
  dofDeadZone: 0.06,
  gameplayDof: 0.12,      // faint background softness while walking
  flashMax: 0.85,
  flashPerSec: 3,         // no more full-screen flashes than this
  dazeSwingHz: 0.35,
  dazeSplit: 0.018,

  // shadows
  shadowNearM: 9,
  shadowFarM: 45,
  shadowIndoorM: 14,
  shadowRoadNearM: 16,
  shadowRoadFarM: 110,
  contactShadowAlpha: 0.55,

  // switches for individual effects
  on: { dynamicRes: true, autoExposure: true, autoLights: true, ao: true, contact: true, gi: true, vol: true, dof: true, bloom: true, mirror: true, ssr: true, rim: true, grain: true, blobs: true, probe: true, pom: true },
};
