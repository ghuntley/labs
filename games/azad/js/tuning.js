// Feel tuning. Times in seconds (S) or milliseconds (Ms), distances in metres (M).
export const T = {
  // board
  cellM: 2.0,            // centre to centre
  stepM: 0.34,           // height of one terrace
  floorM: 0.7,          // height of level ground above the hall floor
  jitter: 0.2,           // how far cell corners wander from a true hexagon
  pieceScale: 1.3,

  // walking
  walkMps: 4.2, runMps: 7.5, accelPerS: 11, stopPerS: 14,
  eyeM: 1.7, chaseM: 5.2, chaseUpM: 1.6, chasePitch: 0.42, shoulderM: 1.3, stepEasePerS: 10, turnEasePerS: 12,
  bobM: 0.025, strideM: 1.5,
  lookRadPerPx: 0.0042, touchLookRadPerPx: 0.006, keyTurnRadPerS: 2.2,
  stickDead: 0.14, stickCurve: 1.6,

  // high seat
  seatPitch: 0.95, seatMinPitch: 0.45, seatMaxPitch: 1.45, seatMinM: 7, seatMaxK: 1.5,
  seatPanMps: 14, seatEasePerS: 9, zoomStep: 1.25, viewBlendS: 0.7,
  fovWalk: 62, fovSeat: 45,

  // pointing
  tapSlopPx: 9, pickRadiusM: 0.62, pickTouchK: 1.35, bufferMs: 600,

  // pieces in motion
  liftM: 0.55, hopS: 0.16, moveMinS: 0.32, moveMaxS: 0.9, landSquash: 0.16, squashS: 0.28,
  selectLiftM: 0.18, selectEasePerS: 16, leanRad: 0.22, idleBreath: 0.025,
  windupS: 0.08, foeWindupS: 0.3, lungeS: 0.11, recoverS: 0.3, recoilM: 0.35,
  hitStopMs: 70, killStopMs: 140, flashMs: 90,
  slowMo: 0.35, slowMoS: 0.6,
  spawnS: 0.5, dieS: 0.7, claimS: 0.45,
  contactM: 1.05, witherS: 0.9, killBeatS: 0.18, trapKillS: 0.2,
  chunks: 14, burstMps: 3.6, debrisG: 13, debrisBounce: 0.32, debrisS: 2.2, debrisSinkS: 0.5, emberS: 0.35,

  // camera feel
  traumaHit: 0.22, traumaKill: 0.42, traumaBig: 0.7, traumaDrainPerS: 1.6, shakeM: 0.18, shakeRad: 0.02,
  faceEasePerS: 8, dofFar: 0.35,

  // pacing of other players' turns
  aiThinkMs: 250, aiSliceMs: 8, aiPhoneEffort: 0.6, aiGapMs: 220, aiFastK: 0.35, aiCrowdK: 0.3,
  endTurnGraceMs: 350, hintAfterS: 45, bannerS: 2.6, toastS: 3.2, countUpPerS: 6,

  // sound and voice
  pitchJitter: 0.06, streakS: 6, voiceGapS: 0.35, voiceWaitS: 4, duck: 0.45, duckS: 0.25, lipEasePerS: 22, readCps: 16, lineMinS: 1.8,

  // frame pacing
  maxDtS: 0.05, slowFrameMs: 26, fastFrameMs: 15,
};

// Switches for individual patterns.
export const ON = { hitStop: true, slowMo: true, undo: true, buffer: true, follow: true, bob: true, autoQuality: true };
