// Feel tuning for the animator. Every value can be changed live through anim.tuning.
export const TUNE = {
  // switches
  footIK: true, footLock: true, handIK: true, lookAt: true, breathing: true, lean: true, fidgets: true,
  turnSteps: true, perform: true, contact: true, throttle: true, autoStance: true, autoShift: true, style: true, landOnHit: true,

  // blending
  fadeSec: 0.2, fadeOutSec: 0.25, baseFadeSec: 0.35, strikeFadeSec: 0.08, hitFadeSec: 0.05, layerFadeSec: 0.3,
  queueSec: 0.25, holdAfterHitSec: 0.04,
  maxWindupRate: 2.5, windupLeadSec: 0.14, windupDrawShare: 0.6, windupCreep: 0.25, dashFrom: 1.6, dashLeanRad: 0.22,

  // locomotion
  moveStartMps: 0.15, moveStopMps: 0.08, speedDampK: 12, moveInSec: 0.2, moveOutSec: 0.3, runFromMps: 2.25, gaitBand: 0.35, dirDampK: 10,
  maxWarpRad: 1.0, diagFromRad: 0.85, diagBandRad: 0.3, settleStepSec: 0.26, settleBelowMps: 0.6, strideMin: 0.7, strideMax: 1.15, leanPerAccel: 0.012, leanMaxRad: 0.14, turnLeanPerRad: 0.035, leanHalflifeSec: 0.12,
  stopDipM: 0.04, stopDipMps: 3, autoMoveK: 10, teleportM: 2.5,

  // turning in place
  turnStartRad: 0.6, turnStepSec: 0.3, turnMaxLagRad: 1.6, turnSnapRad: 2.2, stepLiftM: 0.07, stepErrM: 0.09, stepErrRad: 0.45, turnRadPerSec: 5,

  // feet
  seatReachM: 0.07, dangleSwingRad: 0.22, dangleHz: 0.8,
  stepMaxM: 0.45, footDampK: 18, pelvisDampK: 10, lockReleaseM: 0.3, lockBlendSec: 0.14, slopeMaxRad: 0.6,

  // look
  lookYawMaxRad: 1.35, lookPitchMaxRad: 0.7, lookHalflifeSec: 0.13, lookSpine: 0.28, lookNeck: 0.35, lookFadeSec: 0.35, lookBehindRad: 2.5,

  // aim and reach
  aimYawMaxRad: 1.4, aimPitchMaxRad: 1.1, aimDampK: 16,
  reachSec: 0.35, touchHoldSec: 0.25, reachLeanMaxRad: 0.45, reachMaxM: 1.6,
  contactInSec: 0.16, contactOutSec: 0.25, contactRangeM: 0.35, lungeMax: 1.8, deflectSec: 0.14, deflectOutSec: 0.35,
  trackUntil: 0.6, strikeArmShare: 0.7, parryGapM: 0.4, parryAlongM: 0.3, parryInSec: 0.12, parryOutSec: 0.3,

  // impact
  flinchRad: 0.26, flinchFreq: 16, flinchZeta: 0.45,

  // life
  breathHz: 0.25, breathRad: 0.016, swayRad: 0.012, fidgetAfterSec: 8, fidgetJitterSec: 10, paceJitter: 0.06, styleJitter: 1,

  // performance
  talkInSec: 0.35, talkOutSec: 0.6, talkWeight: 0.9, talkSwapSec: 5, talkSwapJitterSec: 4, talkHoldSec: 0.5,
  beatRad: 0.05, beatHandRad: 0.12, listenNodEverySec: 4.5, listenNodRad: 0.09, moodRad: 0.07, moodK: 3,
};

// Per quality tier: distances (m) beyond which figures drop IK and update less often.
export const TIERS = {
  min:    { ikM: 0,  midM: 8,  farM: 20, midSec: 1 / 20, farSec: 1 / 8,  cubic: false, fingers: false, decodedMB: 6,  crowd: 60,  crowdFps: 10 },
  low:    { ikM: 10, midM: 16, farM: 35, midSec: 1 / 30, farSec: 1 / 12, cubic: false, fingers: true,  decodedMB: 10, crowd: 150, crowdFps: 12 },
  medium: { ikM: 16, midM: 24, farM: 50, midSec: 1 / 30, farSec: 1 / 15, cubic: true,  fingers: true,  decodedMB: 16, crowd: 300, crowdFps: 15 },
  high:   { ikM: 24, midM: 32, farM: 60, midSec: 1 / 30, farSec: 1 / 15, cubic: true,  fingers: true,  decodedMB: 32, crowd: 600, crowdFps: 20 },
  ultra:  { ikM: 40, midM: 50, farM: 90, midSec: 1 / 30, farSec: 1 / 20, cubic: true,  fingers: true,  decodedMB: 64, crowd: 1200, crowdFps: 24 },
};
