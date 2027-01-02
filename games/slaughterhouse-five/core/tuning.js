// Every feel number in one place. Units are in the names.
export const T = {
  stepHz: 60,
  // movement
  walkInMps: 2.2, jogAboveMps: 2.1, jogInAboveMps: 2.6, walkOutMps: 3.6, runOutMps: 5.6, runInMps: 3.4, marchMps: 2.6, giraffeMps: 4.2, floatMps: 2.2,
  accelSec: 0.1, stopSec: 0.07, reverseBoost: 2, turnPerSec: 14, bodyRadiusM: 0.3, groundSnapPerSec: 18,
  stickDeadzone: 0.18, stickCurve: 1.6,
  iceAccelSec: 0.5, iceStopSec: 0.9, mudScale: 0.85,
  // interaction
  reachInM: 1.9, reachOutM: 2.8, reachGraceM: 0.5, arriveM: 1.6, bufferMs: 200, detailReachM: 2.4,
  sightFadeSec: 0.25,
  unstuckHoldSec: 0.7, unstuckOutSec: 0.7, unstuckInSec: 0.9, cutSec: 0.25,
  // dialogue
  readCharsPerSec: 15, minLineSec: 1.4, lineGapSec: 0.35, skipGuardMs: 180, cmdWaitMaxSec: 6,
  // followers
  leadMps: 2.8, leadWaitM: 9, leadResumeM: 6, followGapM: 1.8, npcMps: 1.8,
  // activities
  beatSec: 0.62, beatGoodMs: 200, beatPerfectMs: 70, beatLeadSec: 1.2, beatMissCredit: 0.34,
  focusZone: 0.2, focusDriftPerSec: 0.5, focusPushPerSec: 1.1, focusDrain: 0.25,
  powerPeriodSec: 1.6, powerZone: 0.16, powerGrow: 0.08,
  mashDecayPerSec: 0.6,
  dodgeWarnSec: 1.0, dodgeRadiusM: 1.6, dodgeGapSec: 0.35, dodgeBurstMps: 9, dodgeBurstSec: 0.18, dodgeCoolSec: 0.5,
  sneakCalmSec: 3.2, sneakWarnSec: 1.0, sneakWatchSec: 1.6, sneakGraceSec: 0.25, sneakPushM: 2.5,
  stillMaxSec: 6,
  gatherRadiusM: 1.3, glideRadiusM: 2.2, glideMps: 6.5,
  driveMps: 17, driveAccel: 7, driveSteerMps: 7, driveLaneM: 3, sledLaneM: 8, wagonLaneM: 2, sledMps: 15, wagonMps: 6,
  rewindSlip: 0.15,
  clockGood: 0.12, clockPeriodSec: 1.5,
  memoryShowSec: 0.55, memoryGapSec: 0.2,
  hideSlip: 0.2, pipeMps: 8,
  assistScale: 1.5,
  // feedback
  hitStopMs: 60, traumaDecayPerSec: 1.5, shakeMaxM: 0.12, shakeMaxDeg: 1.5, flashSec: 0.5,
  hintAfterSec: 25, toastSec: 3.2, titleSec: 3.6,
  // camera
  camInM: 3.6, camOutM: 4.6, camCutM: 2.6, camInFovDeg: 52, camInPitch: 0.2, camFrameK: 0.22, camFrameMaxM: 1.2, camFramePortraitK: 0.35, camOutsideCost: 0.5, camShotSideRad: 0.9, camGlassM: 3, camGlassFrameK: 1.1, camGlassDriftK: 0.03, camShotPortraitRad: 0.4, camRideM: 8, camFollowPerSec: 10, camTurnPerSec: 2.4, camMouse: 0.0042, camTouch: 0.006,
  camAutoPerSec: 1.2, touchStickPx: 56, tapSlopPx: 10, camAutoDelaySec: 1.5, camBlendSec: 0.7, fovDeg: 55, fovRunDeg: 6, lookAheadM: 0.6, farDofK: 0.3,
  // score
  ptsMoment: 100, ptsDetail: 50, ptsPerfect: 20, ptsGood: 10, ptsAct: 40,
  // All at Once
  twinRadiusM: 2.2, botPace: 0.8, botRestSec: 3, coopSpreadM: 26,
  // net
  revealSec: 20,
  sendHz: 8, interpDelayMs: 130, retryMs: 1500, retryMaxMs: 20000,
  // audio
  duckDb: -9, duckSec: 0.25, musicFadeSec: 1.8, stepGapM: 1.5,
};

// Switches for the optional feel patterns.
export const FEEL = { buffer: true, reachGrace: true, autoCam: true, lookAhead: true, fovKick: true, assistGrow: true, surfaces: true, duck: true, hints: true, shots: true, cutaway: true, frame: true };
