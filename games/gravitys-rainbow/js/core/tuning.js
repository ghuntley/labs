// Every number that shapes how the game feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 5,
  // walking
  eyeM: 1.62, bodyRadiusM: 0.3, walkMps: 3.1, runMps: 5.2, sneakMps: 2.7, suspectMps: 2.0,
  accelS: 0.09, stopS: 0.07, turnBoost: 2,
  dashMps: 11, dashS: 0.18, dashCooldownS: 0.7, bufferS: 0.18,
  lookRadPerPx: 0.0024, touchLookRadPerPx: 0.0055, keyTurnRadS: 2.2, padTurnRadS: 2.8, pitchLimitRad: 1.35,
  stickDead: 0.18, stickCurve: 1.6, touchStickPx: 56, tapPx: 12, tapS: 0.3,
  bobM: 0.028, bobPerM: 2.6, fovDeg: 64, runFovDeg: 6, camLagK: 10, focusK: 5,
  // interacting
  reachM: 2.6, reachSlackM: 0.5, aimConeRad: 0.42, farAimM: 40, lookConeRad: 0.3, lookHoldS: 1.1, watchNearM: 20, arriveM: 1.6,
  // suspicion
  suspectInS: 0.15, suspectOutS: 0.3, paranoiaWrong: 0.22, paranoiaSeen: 0.35, paranoiaCalmPerS: 0.03, paranoiaRight: 0.2, paranoiaMax: 1,
  hintAfterS: 25, hintFails: 3,
  // health
  nerve: 4, mercyS: 1.2, hitStopS: 0.07, traumaHit: 0.55, traumaDecay: 1.6, shakeM: 0.06, shakeRad: 0.025,
  // sneak
  watchRangeM: 8.5, watchHalfRad: 0.5, watchMps: 1.4, watchPauseS: 2.2, watchTurnRadS: 2.2, alertUpPerS: 0.85, alertDownPerS: 0.4, decoyS: 4, decoyCoolS: 9, nearSenseM: 1.3, coverM: 1.2,
  // song
  songLeadS: 1.6, songGoodS: 0.16, songPerfectS: 0.065, songGapS: 0.5, songPass: 0.4,
  // grid
  gridN: 8, gridLifeS: 3.2, gridEveryS: 1.15, gridMissMax: 8,
  // seance
  seanceBand: 0.16, seanceFillPerS: 0.38, seanceDriftPerS: 0.9, seancePushPerS: 1.5,
  // lure
  lureFollowM: 9, lureSpeedMps: 2.6, lureKeepM: 3.2, lungeM: 2.6, lungeWarnS: 0.8, lungeReachM: 3.4, lungeCoolS: 2.2, lureGoalM: 2.6,
  // ride
  rideMps: 17, rideMaxMps: 25, rideLaneK: 14, rideGapM: 26, duckS: 0.75, rideHitM: 1.2,
  // fling
  pieMps: 34, pieGravity: 9, pieCoolS: 0.7, pieStaggerS: 0.9, planeHitM: 4.2, planeOrbitM: 30, strafeEveryS: 6, strafeWarnS: 1.5, aimAssistRad: 0.12,
  // circuit
  hopS: 0.38, hopRangeM: 9.5, inspectorEveryS: 1.25, inspectorStartS: 3,
  // dodge
  dodgeWarnS: 1.25, dodgeEveryS: 1.3, dodgeRadiusM: 1.9,
  // co-op
  coopNodes: 6, coopRoundS: 150, coopWireS: 2.2, coopWireM: 2.4, coopSweepEveryS: 7, coopSweepWarnS: 2.2, coopSweepM: 4.5, coopStunS: 1.6, coopSurgeS: 15, coopHelpS: 12, coopRestS: 8, coopBotMps: 2.6,
  // flow
  lineGapS: 0.35, readCharsPerS: 15, minLineS: 1.6, retryS: 0.6,
  // scoring
  ptsItem: 100, ptsLink: 250, ptsTask: 300, ptsPerfect: 30, ptsGood: 15, maxScore: 50000,
  // net
  sendHz: 10, interpS: 0.12, retryMs: 1000, retryMaxMs: 20000,
};
// Switches for individual feel patterns.
export const FEEL = { shake: true, hitStop: true, bob: true, buffer: true, assist: true, haptics: true, coyote: true };
