// Feel tuning for act 1. Units are in the names.
export const A = {
  // Rooftop running
  runSpeedMps: 7.6, sprintSpeedMps: 8.8, accelSec: 0.12, decelSec: 0.1, turnRateRad: 12,
  airControl: 0.7, jumpHeightM: 1.5, jumpApexSec: 0.4, fallGravityMul: 1.5, maxFallMps: 40,
  coyoteMs: 130, jumpBufferMs: 150,
  jumpClipSec: 0.3, fallPoseDelaySec: 0.1, landClipSec: 0.4, landRunClipSec: 0.25,
  leapReachM: 11, leapMinGapM: 1.2, leapEdgeM: 3.2, leapSpeedMps: 11, leapArcRatio: 0.16, leapLandInM: 2.2,
  leapPerfectM: 1.0, leapBoostMps: 1.5, boostDecaySec: 1.2,
  vaultMaxM: 1.3, vaultProbeM: 0.9, vaultSec: 0.5,
  mantleM: 0.9, fallResetM: 9,
  chaseCamDistM: 2.8, chaseCamHeightM: 1.4, chaseCamShoulderM: 0.5, chaseCamFov: 52, chaseFovGain: 5, chaseLeapPullM: 0.7, chaseCamK: 2.2,
  // Pursuers
  chaserGapM: 14, chaserCatchM: 2.2, chaserSpeedMps: 8.0, chaserBand: 0.25,
  chaserGraceSec: 1.5, shotEverySec: 2.4, shotTelegraphSec: 0.6, shotDamage: 12, mercySec: 1,
  evadeCooldownSec: 0.9, fireBackEverySec: 0.5, suppressSec: 1.5, suppressMul: 0.6,
  // Truck race
  truckSpeedMps: 13, truckStartM: 95, truckHoldM: 14, raceSpeedMps: 7.6,
  // Stealth
  sneakSpeedMps: 2.6, walkSpeedMps: 3.4, seeRangeM: 13, seeHalfAngle: 0.85, hearRangeM: 1.6,
  detectPerSec: 1.2, detectStandMul: 2.2, detectDecayPerSec: 0.45, detectWarn: 0.35, crouchEyeM: 0.95, standEyeM: 1.6,
  guardSpeedMps: 1.7, stealthCamDistM: 4.6, stealthCamPitch: -0.62, stealthTallFov: 64,
  // Ledge
  ledgeSpeedMps: 0.9, ledgeLengthM: 7, swayPerSec: 0.55, swayControl: 1.9, gustEverySec: 3.2, gustWarnSec: 0.9, gustPush: 1.1, gripDrainPerSec: 0.35, gripFillPerSec: 0.2, ledgeGiveUpSec: 40,
  // Trace
  traceDigits: 10, traceLockSec: 1.1, traceBand: 0.16, traceDrift: 0.5, traceCursor: 1.5,
  // Extraction
  huntRadius: 0.16, huntFillPerSec: 0.16, huntDrainPerSec: 0.08, huntSpeed: 0.9, huntCursor: 1.7, shockWindow: 0.14, shockSweep: 0.9,
  // Signal lock
  lockFillPerSec: 0.22, lockBand: 0.13, lockDrainPerSec: 0.1,
  // Climb
  climbStepM: 0.9, climbAutoMps: 0.6,
  // Misc
  pillHoldSec: 0.9, breathSec: 3.2, keysIdleSec: 1.6, keysTailSec: 0.9, sealSec: 5, pinnedSec: 3.2, lookHintSec: 4,
  cursorSpeed: 1.6, repeatDelaySec: 0.25, repeatEverySec: 0.12,
  indoorCamDistM: 2.5, indoorCamShoulderM: 0.4,
  hitStopSec: 0.09, craneGapM: 1.25, craneOrbitM: 3.3, craneOrbitSec: 4.2,
  // The fight in room 303: long enough for the officers to fight back, gentle for a first fight.
  officerHp: 160, fightDamageTaken: 1,
  // Agency
  talkPaceMin: 0.4, huntSlipAt: 0.62, huntSlipSec: 0.9,
  attendDwellSec: 0.6, noticeScore: 40, focusRadius: 0.1, focusPull: 0.32, focusPullEverySec: 1.3, focusControl: 0.9,
  timingWindow: 0.13, timingSweep: 1.1, strugglePushes: 10, struggleDecay: 0.12, rhythmWindowSec: 0.16,
  // Touch
  touchLookGain: 1.6, touchSwipe: 0.3, touchTargetPx: 36,
  // Camera
  keyAngleDeg: 68, keyElevDeg: 26,
  shotPush: 0.06, dofScale: 14, dofWide: 0.08, rigSettleSec: 0.25, rigFollowK: 6, rigMaxFixM: 1.2, tallMaxFov: 95, secretScore: 100,
};
