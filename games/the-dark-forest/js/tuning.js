// Every feel and balance number, with units in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 5,

  // input
  stickDeadzone: 0.18, stickCurve: 1.6, touchStickPx: 56,
  mouseRadPerPx: 0.0024, touchRadPerPx: 0.005, keyTurnRadS: 2.2, padTurnRadS: 2.8,
  actionBufferMs: 180,

  // on foot
  walkMs: 3.6, runMs: 7, accelS: 0.12, stopS: 0.09, turnGain: 2, faceTurnPerS: 12, bodyR: 0.32,
  reachM: 2.8, camFollowPerS: 1.4, camFollowDelayS: 1.2, fovRunDeg: 6,
  dodgeMs: 11, dodgeS: 0.32, dodgeCooldownS: 0.5, dodgeSafeS: 0.4, hazardWarnS: 1.3, hazardR: 3.2, hazardHurtR: 0.8, hurtSafeS: 1,

  // weightless
  evaAccelMs2: 5, evaMaxMs: 5, evaBoostMs: 10, evaDampPerS: 1.6, evaWorkS: 1.2,

  // observing
  scanHoldS: 1, scanConeRad: 0.08, scanAssist: 0.5,

  // the ant
  crawlMs: 4.2, crawlGripS: 1.6, crawlSlipMs: 3, crawlTraceR: 1.3,

  // roads
  driveAccelMs2: 9, driveMaxMs: 30, driveBoostMs: 42, driveBrakeMs2: 22, driveTurnRadS: 1.1, driveOffroadK: 0.5, driveGateR: 9,
  sailMaxMs: 13, sailAccelMs2: 3, sailTurnRadS: 0.7,

  // flight
  flyMaxMs: 110, flyBoostMs: 190, flyBrakeMs: 50, flyAccelPerS: 1.6, flyTurnRadS: 1.15, flyPitchRadS: 0.9, flyResponsePerS: 6, flyAssistRadS: 0.35,
  flyGateR: 34, flyHurtK: 0.7, flyHitDmg: 0.2, flyRegenPerS: 0.03, flyBoostS: 4, flyBoostRegenS: 6, flyRollS: 0.45, flyRollMs: 70, flyRollCooldownS: 0.8,
  flyGunHz: 9, flyGunRangeM: 600, flyGunConeRad: 0.12, flyRescueS: 1.5, dragonWarnS: 1.6, dragonR: 26, dragonDmg: 0.3,

  // gunnery
  guardTurnRadS: 1.3, guardGunHz: 10, guardConeRad: 0.05, guardHeatPerS: 0.28, guardCoolPerS: 0.4, guardHitDmg: 0.09, guardSalvoS: 6, guardSalvoDmg: 6,
  guardLaserS: 6, guardRailCooldownS: 1.1, guardRailLeadS: 0.25,

  // command
  cmdCursorMs: 160, cmdShipMs: 14, cmdBurstMs: 45, cmdBurstS: 2.5, cmdCooldownS: 5, cmdPhaseS: 16, cmdRadiusM: 110,

  // the forest
  sneakMs: 2.2, sneakRunMs: 5.5, seenPerS: 0.9, unseenPerS: 0.5, hunterSightM: 22, hunterConeRad: 0.7, hunterTurnRadS: 0.6, markS: 1.2,

  // instruments
  tuneTol: 0.06, tuneHoldS: 0.9, tuneRate: 0.55, steadyRate: 0.28, steadyDrift: 1.1, traceRate: 0.2, traceTol: 0.15,
  orderPenaltyS: 0.6, chargeS: 2.2, chargeLo: 0.7, chargeHi: 0.92, alignTol: 0.1, alignHoldS: 0.8, alignRate: 1.1,
  pulseBeatS: 0.9, pulseWindowMs: 170, pulseBeats: 5, judgePenaltyS: 0.7,

  // feedback
  traumaDecay: 1.4, shakeRad: 0.025, hitStopMs: 70, slowMoScale: 0.35, slowMoS: 0.8,

  // scoring
  ptsTask: 100, ptsFind: 150, ptsAnswer: 100, ptsPerfect: 50, ptsChapter: 200, ptsGate: 20, ptsKill: 10, ptsRescue: 250, maxScore: 20000,

  // assists
  hintAfterS: 25, failMercy: 3,

  // speech
  readSPerChar: 0.055, lineGapS: 0.4, wrapLines: 3, wrapS: 1.2, aidS: 12, paceMin: 0.6, carryAfterS: 4, carryMaxS: 30, flareCooldownS: 11, duckGain: 0.5, voiceWaitMs: 4000, notesAfterMs: 1400,

  autosaveS: 5,

  // network
  sendHz: 8, interpDelayMs: 140, retryMs: 1000, retryMaxMs: 15000,
};

// Switches for each feel pattern.
export const FEEL = { actionBuffer: true, aimAssist: true, camFollow: true, slowMo: true, hitStop: true, fovKick: true, mercy: true, mercyFrames: true, regen: true };
// How long an early press is remembered.
export const bufferS = () => (FEEL.actionBuffer ? T.actionBufferMs / 1000 : 1e-6);
