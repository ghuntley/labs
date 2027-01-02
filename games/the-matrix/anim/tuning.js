// Feel tuning for the runtime animator. Every value can be changed live: V.anim.tuning.
export const TUNE = {
  // switches
  footIK: true, footLock: true, handIK: true, lookAt: true, breathing: true, lean: true, fidgets: true,
  autoGestures: true, autoStance: true, autoAir: true, flinch: true, ragdoll: true, deathPhysics: true, turnSteps: true, throttle: true,
  autoPair: true, autoPhone: true, meet: true, liftComp: true, keepSeat: true, fitProps: true, contact: true,
  variety: true, easeTurns: true, autoShift: true, bearing: true, trueSpeed: true, strain: true, aerial: true, touch: true,
  stressSync: true, listening: true, faceLife: true, lipSync: true, lipFollowVoice: true, gaze: true, holdFrame: true, transitions: true, matchSteps: true, sectors: true,

  // blending
  fadeSec: 0.15, fadeOutSec: 0.22, baseFadeSec: 0.3, strikeFadeSec: 0.07, hitFadeSec: 0.05, layerFadeSec: 0.35,
  gestureInSec: 0.12, gestureOutSec: 0.25, lowerHandSec: 0.4, postureMemorySec: 0.5, postureMemoryM: 0.5, holdAfterHitSec: 0.04,

  // locomotion
  trueSpeedAfterSec: 0.15, trueSpeedMaxMps: 12, haltMps: 1.5, setOffWarpRad: 0.6, pivotRadPerSec: 5, runStumbleMps: 3,
  moveStartMps: 0.15, moveStopMps: 0.08, speedDampK: 12, moveBlendSec: 0.18, dirDampK: 10,
  maxWarpRad: 0.9, strideMin: 0.7, leanPerAccel: 0.012, leanMaxRad: 0.16, turnLeanPerRad: 0.035, leanHalflifeSec: 0.12,
  stopDipM: 0.05, flyMps: 5, flyPitchMaxRad: 1.1, flyBankPerRad: 0.12, climbMps: 0.62, airDelaySec: 0.12, landMinMps: 5, landHardMps: 13,

  // setting off and pulling up
  jogTransitMps: 2.6, runTransitMps: 4.6, goRateMax: 2.4, goInSec: 0.15, goOutSec: 0.1, haltMatch: 0.12, haltLatestM: 0.4, haltWithinM: 0.75,
  sectorHoldRad: 0.15, sectorWarpRad: 1.1, strideMax: 1.15,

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

  // eyes
  saccadeSec: 0.025, saccadeSecPerRad: 0.12, saccadeFromRad: 0.06, gazeScan: 1, gazeRoamRad: 0.24, gazeDriftRad: 0.003, gazeRange: 1,
  gazeEyeShare: 0.18, gazeEyeShareMaxRad: 0.1, gazeEyePitchShare: 0.35, vergence: 0.8, vergenceMaxRad: 0.05, avertHead: 0.4,
  headLagSec: 0.05, headGiveRad: 0.04, headGiveTalkRad: 0.09, headRollRad: 0.2,
  // turns a body makes by itself while a shot is framed: idle wandering, glances, and how far from the lens a face may go
  shotWanderRad: 0.24, shotGlanceRad: 0.3, shotFaceRad: 0.9, shotAvert: 0.8, talkWanderRad: 0.6, idleWanderRad: 0.9,

  // aim
  aimYawMaxRad: 1.4, aimSeatedYawMaxRad: 2.0, aimPitchMaxRad: 1.2, aimDampK: 18, aimHoldSec: 1.2,

  // life
  breathHz: 0.26, breathRad: 0.018, fidgetAfterSec: 7, fidgetJitterSec: 8, gestureWeight: 0.85, phoneHoldSec: 4,
  paceJitter: 0.08, listenNodRad: 0.07, listenEverySec: 5, moodRad: 0.06,

  // conversation
  stressGapSec: 0.7, stressNodRad: 0.07, stressLeanRad: 0.025, stressBeatRad: 0.14, speechTiltRad: 0.05, speechHeadRad: 0.045, speechBreathRad: 0.02,
  avertChance: 0.35, avertRad: 0.3, listenWeight: 1, listenFadeSec: 0.9, listenHoldSec: 2.5, replyChance: 0.45,
  weightShiftM: 0.028, weightShiftEverySec: 7, faceLingerSec: 1.4,

  // partners
  meetRangeM: 1.9, meetShiftMaxM: 0.45, pairShiftMaxM: 0.8, pairReleaseK: 7, holdShiftMaxM: 0.4,
  // fitting hands and faces to the other body
  touchOutSec: 0.25, wristMaxRad: 1.0, hugShoulderRad: 0.3, kissReachM: 0.16, kissGapM: 0.03,
  swapLeanM: 0.12, swapLeanRad: 0.35, swapStepM: 0.4, takeRangeM: 1.2,

  // strikes meeting their target
  contactInSec: 0.14, contactOutSec: 0.22, contactRangeM: 0.4, contactLungeM: 0.25, contactInK: 30, contactOutK: 12,

  // impact
  impactLeadSec: 0.05, corpseSpreadRad: 0.5, turnEaseMinRad: 0.45, turnEaseSec: 0.14,
  flinchRad: 0.28, flinchFreq: 16, flinchZeta: 0.45, recoilM: 0.05, recoilRad: 0.35,

  // a body cracking apart: where in the spread of `cracks` a convulsion gives way to the held pose
  strainFrom: 0.45, strainFull: 0.9, strainFromFast: 0.1, strainFullFast: 0.5, strainInSec: 0.3, strainOutSec: 0.35, strainWideM: 0.55,
  tremorRad: 0.03, tremorHz: 9,
  aerialWallM: 2.4,

  // face
  faceInK: 9, faceOutK: 5, blinkEverySec: 3.6, blinkCloseSec: 0.075, blinkHoldSec: 0.03, blinkOpenSec: 0.17, mouthK: 30,
  faceLifeGain: 1, faceIdle: 1, faceNearM: 8, browLeadSec: 0.2, browFallSec: 0.6, hearLagSec: 0.35,
  // lip sync: how far ahead of the sound the lips move, how far sounds blend into each other, how long and hard lips meet
  lipLeadSec: 0.03, lipGain: 1.08, lipReach: 1, lipShutSec: 0.08, lipShut: 1, lipReleaseK: 18,

  // ragdoll
  gravity: 13, ragdollIters: 8, ragdollDamp: 0.6, ragdollFriction: 0.5, deathPowerSec: 0.5, ragdollSleepSec: 1.0, ragdollRestSec: 6, ragdollMaxM: 6,

  // level of detail (metres from camera) and how often distant figures update
  lodNearM: 14, lodMidM: 28, lodFarM: 55, lodMidSec: 1 / 30, lodFarSec: 1 / 15,

  // decoded clip frames kept between chapters
  decodedMB: 16, decodedMobileMB: 6,
};
