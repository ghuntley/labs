// Every feel and balance number, with units in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 5,

  // input
  stickDeadzone: 0.18, stickCurve: 1.6, touchStickPx: 56,
  mouseRadPerPx: 0.0024, touchRadPerPx: 0.005, keyTurnRadS: 2.2, padTurnRadS: 2.8,
  actionBufferMs: 180,

  // on foot
  eyeM: 1.65, walkMs: 4.2, runMs: 9, accelS: 0.1, stopS: 0.08, airControl: 0.35,
  jumpSpeedMs: 3.4, jumpCut: 0.5, coyoteMs: 110, jumpBufferMs: 130, stepUpM: 0.45, bodyR: 0.35,
  iceFriction: 0.12, spongeDrag: 0.55, reachM: 3.2, reachConeRad: 1.3, turnGain: 2, bobM: 0.035, fovRunDeg: 6,
  coriolisGain: 1, // 1 = true Coriolis on jumps

  // zero g
  evaAccelMs2: 3.2, evaMaxMs: 6, evaBoostMs: 11, evaDampPerS: 0.9, evaWorkS: 1.4, evaClockS: 120,

  // scanning
  scanHoldS: 0.9, scanConeRad: 0.07, scanAssist: 0.5, flareLifeS: 16, flareRiseS: 0.4,

  // stairs (shown speeds are real; world progress is compressed)
  stairSlideAccel: 5, stairSlideMax: 26, stairSafeMs: 17, stairBrake: 14, stairDrift: 0.55, stairSteer: 2.4,
  stairClimbMs: 3.2, stairRushMs: 6.5, stairStaminaDrain: 0.16, stairStaminaRegen: 0.22, stairWindPush: 0.5, stairPull: 0.35,
  ladderMs: 5,

  // raft
  raftAccel: 6, raftMaxMs: 26, raftTurnRadS: 0.9, raftShownKmh: 12, waveSpeedMs: 60, waveHitDepthM: 12,

  // sky-bike
  flyMaxMs: 34, flyDrag: 0.22, flyTurnRadS: 0.9, flyPitchRadS: 0.7, flyStaminaDrain: 0.07, flySprintDrain: 0.2, flyRegen: 0.25,
  flySinkPerG: 60, flyGustAccel: 14, flyStrainPerS: 0.35, flyStrainHeal: 0.12,
  crashSinkMs: 26, crashGlideRad: -0.3, crashSpiralRad: 6, crashPullRadS: 0.7,

  // spacecraft
  shipAccel: 30, shipMaxMs: 220, shipTurnRadS: 0.8, dockSafeMs: 4, dockRadiusM: 30,

  // freefall
  fallTerminalMs: 25, fallSteer: 3, fallAlignRate: 1.6, fallDrift: 0.9, swimMs: 2.2,

  // rigs
  tuneTol: 0.06, tuneHoldS: 0.6, tuneRate: 0.55, crankTurns: 1.5, crankRate: 0.9, steadyRate: 0.28, steadyDrift: 1.1, traceRate: 0.22, traceTol: 0.12,
  orderPenaltyS: 0.6,

  // feedback
  traumaDecay: 1.4, shakeRad: 0.025, hitStopMs: 70, slowMoScale: 0.35, slowMoS: 0.8,

  // scoring
  ptsTask: 100, ptsFind: 150, ptsAnswer: 100, ptsPerfect: 50, ptsChapter: 200, maxScore: 20000,

  // assists
  hintAfterS: 25, failMercy: 3,

  // speech
  readSPerChar: 0.055, lineGapS: 0.4, wrapLines: 3, wrapS: 1.2, aidS: 12, paceMin: 0.6, carryAfterS: 4, carryMaxS: 30, flareCooldownS: 11, duckGain: 0.5, voiceWaitMs: 4000, notesAfterMs: 1400,

  autosaveS: 5,

  // network
  sendHz: 8, interpDelayMs: 140, retryMs: 1000, retryMaxMs: 15000,
};

// Switches for each feel pattern.
export const FEEL = { coyote: true, jumpBuffer: true, variableJump: true, coriolis: true, aimAssist: true, slowMo: true, hitStop: true, fovKick: true, headBob: true, mercy: true };
