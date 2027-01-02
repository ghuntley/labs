// Feel tuning for the runtime animator. Every value can be changed live: V.anim.tuning.
export const TUNE = {
  // switches
  footIK: true, footLock: true, handIK: true, lookAt: true, breathing: true, lean: true, fidgets: true,
  autoGestures: true, autoStance: true, autoAir: true, flinch: true, ragdoll: true, deathPhysics: true, turnSteps: true, throttle: true,

  // blending
  fadeSec: 0.15, fadeOutSec: 0.22, baseFadeSec: 0.3, strikeFadeSec: 0.07, hitFadeSec: 0.05, layerFadeSec: 0.35,

  // locomotion
  moveStartMps: 0.15, moveStopMps: 0.08, speedDampK: 12, moveBlendSec: 0.18, dirDampK: 10,
  maxWarpRad: 0.9, strideWarpMax: 0.25, leanPerAccel: 0.012, leanMaxRad: 0.16, turnLeanPerRad: 0.035, leanHalflifeSec: 0.12,
  stopDipM: 0.05, airDelaySec: 0.12, landMinMps: 5, landHardMps: 13,

  // turning in place
  turnStartRad: 0.7, turnStepSec: 0.32, turnMaxLagRad: 1.6, stepLiftM: 0.07,

  // feet
  stepMaxM: 0.45, footDampK: 18, pelvisDampK: 10, lockReleaseM: 0.35, lockBlendSec: 0.12, slopeMaxRad: 0.6,

  // look
  lookYawMaxRad: 1.3, lookPitchMaxRad: 0.7, lookHalflifeSec: 0.14, eyeHalflifeSec: 0.04, eyeMaxRad: 0.4,
  lookSpine: 0.25, lookNeck: 0.3, lookFadeSec: 0.3, glanceEverySec: 4, glanceRangeM: 6,

  // aim
  aimYawMaxRad: 1.4, aimPitchMaxRad: 1.2, aimDampK: 18, aimHoldSec: 1.2,

  // life
  breathHz: 0.26, breathRad: 0.018, fidgetAfterSec: 7, fidgetJitterSec: 8, gestureWeight: 0.85,

  // impact
  flinchRad: 0.28, flinchFreq: 16, flinchZeta: 0.45, recoilM: 0.05, recoilRad: 0.25,

  // face
  faceInK: 9, faceOutK: 5, blinkEverySec: 3.6, blinkSec: 0.16, mouthK: 30,

  // ragdoll
  gravity: 13, ragdollIters: 8, ragdollDamp: 0.6, ragdollFriction: 0.5, deathPowerSec: 0.5, ragdollSleepSec: 1.0, ragdollMaxM: 6,

  // level of detail (metres from camera)
  lodNearM: 14, lodMidM: 28, lodFarM: 55,
};
