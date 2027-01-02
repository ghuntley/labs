// Feel tuning for the runtime animator. Every value can be changed live: V.anim.tuning.
export const TUNE = {
  // switches
  footIK: true, footLock: true, handIK: true, lookAt: true, breathing: true, lean: true, fidgets: true,
  autoGestures: true, autoStance: true, autoAir: true, flinch: true, ragdoll: true, deathPhysics: true, turnSteps: true, throttle: true,
  autoPair: true, autoPhone: true, meet: true, liftComp: true, keepSeat: true, fitProps: true, contact: true,
  variety: true, easeTurns: true, autoShift: true, bearing: true,

  // blending
  fadeSec: 0.15, fadeOutSec: 0.22, baseFadeSec: 0.3, strikeFadeSec: 0.07, hitFadeSec: 0.05, layerFadeSec: 0.35,
  gestureInSec: 0.12, gestureOutSec: 0.25, postureMemorySec: 0.5, holdAfterHitSec: 0.04,

  // locomotion
  moveStartMps: 0.15, moveStopMps: 0.08, speedDampK: 12, moveBlendSec: 0.18, dirDampK: 10,
  maxWarpRad: 0.9, strideMin: 0.7, leanPerAccel: 0.012, leanMaxRad: 0.16, turnLeanPerRad: 0.035, leanHalflifeSec: 0.12,
  stopDipM: 0.05, flyMps: 5, flyPitchMaxRad: 1.1, flyBankPerRad: 0.12, climbMps: 0.62, airDelaySec: 0.12, landMinMps: 5, landHardMps: 13,

  // turning in place
  turnStartRad: 0.7, turnStepSec: 0.32, turnMaxLagRad: 1.6, turnSnapRad: 1.0, stepLiftM: 0.07,
  // thresholds below hold at 60 fps; longer frames allow for this much ordinary turning
  turnFastRadPerSec: 24,

  // feet
  ikJumpM: 0.25, ikGlideK: 14,
  stepMaxM: 0.45, footDampK: 18, pelvisDampK: 10, stepGlideK: 12, slopeStrideCut: 0.3, slopeLean: 0.3, lockReleaseM: 0.35, lockBlendSec: 0.12, slopeMaxRad: 0.6,

  // look
  lookYawMaxRad: 1.3, lookPitchMaxRad: 0.7, lookHalflifeSec: 0.14, eyeHalflifeSec: 0.04, eyeMaxRad: 0.4,
  lookSpine: 0.25, lookNeck: 0.3, lookFadeSec: 0.3, glanceEverySec: 4, glanceRangeM: 6,

  // aim
  aimYawMaxRad: 1.4, aimSeatedYawMaxRad: 2.0, aimPitchMaxRad: 1.2, aimDampK: 18, aimHoldSec: 1.2,

  // life
  breathHz: 0.26, breathRad: 0.018, fidgetAfterSec: 7, fidgetJitterSec: 8, gestureWeight: 0.85, phoneHoldSec: 4,
  paceJitter: 0.08, listenNodRad: 0.07, listenEverySec: 5, moodRad: 0.06,

  // partners
  meetRangeM: 1.9, meetShiftMaxM: 0.45, pairShiftMaxM: 0.8, pairReleaseK: 7, holdShiftMaxM: 0.4, pointRangeM: 12,

  // strikes meeting their target
  contactInSec: 0.14, contactOutSec: 0.22, contactRangeM: 0.4, contactLungeM: 0.25, contactInK: 30, contactOutK: 12,

  // impact
  impactLeadSec: 0.05, corpseSpreadRad: 0.5, turnEaseMinRad: 0.45, turnEaseSec: 0.14,
  flinchRad: 0.28, flinchFreq: 16, flinchZeta: 0.45, recoilM: 0.05, recoilRad: 0.35,

  // face
  faceInK: 9, faceOutK: 5, blinkEverySec: 3.6, blinkSec: 0.16, mouthK: 30,

  // ragdoll
  gravity: 13, ragdollIters: 8, ragdollDamp: 0.6, ragdollFriction: 0.5, deathPowerSec: 0.5, ragdollSleepSec: 1.0, ragdollRestSec: 6, ragdollMaxM: 6,

  // level of detail (metres from camera) and how often distant figures update
  lodNearM: 14, lodMidM: 28, lodFarM: 55, lodMidSec: 1 / 30, lodFarSec: 1 / 15,

  // decoded clip frames kept between chapters
  decodedMB: 16, decodedMobileMB: 6,
};
