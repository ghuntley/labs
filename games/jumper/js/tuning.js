// Every number that shapes how Jumper feels. Distances in metres, times in seconds.
export const T = {
  stepS: 1 / 60, maxSteps: 6,

  // on foot
  walkMps: 1.7, runMps: 4.4, carryMps: 3.0, sneakMps: 2.6,
  accelS: 0.09, stopS: 0.06, turnBoost: 2,
  stepUpM: 0.45, eyeM: 1.55, radiusM: 0.3,
  gravity: 13, fallCapMps: 30, airControl: 0.5,
  safeFallM: 7,

  // jumping
  jumpRangeM: 14, farRangeM: 60, hopM: 6, minJumpM: 1.2,
  jumpCooldownS: 0.22, bufferS: 0.2, snapM: 2.6, magnetM: 2.2,
  riseLimitM: 14, // the most Davy climbs in one jump while learning to go in stages
  goalReachM: 1.3, goalLevelM: 1.2, knownM: 24, // a goal with no other way in can be reached without seeing it
  strollMps: 3.0, grabS: 0.35, dropGapS: 0.6,
  recallS: 0.7, recallDecay: 2.5,
  doorS: 0.32, // how long the body-shaped doorway lingers
  chainS: 1.6, chainMax: 8,

  // hands
  reachM: 1.7, grabM: 1.9, useS: 0.35, markS: 1.3, markFarS: 2.0, liftS: 0.9, heavyS: 1.5,
  holdS: 4, waitS: 1.6, throwS: 0.8,

  // threats
  chaseMps: 3.3, chaseDelayS: 1.2, escapeMinS: 2.6, graceS: 2.5, catchM: 0.8, escapeLimitS: 7,
  sightM: 8, sightConeM: 2.2, noticeS: 0.9, forgetS: 1.5, patrolMps: 1.4, lookS: 1.8,
  sweepS: 3.0, sweepWarnS: 0.8, sneakRangeM: 12, hideS: 2.5, hideRestS: 3,
  windupS: 1.0, recoverS: 1.2, alertMps: 2.6,
  mercyS: 1.0, retryS: 1.0, easeAfter: 2, easeStep: 0.12, easeMax: 0.4,
  drillWindowS: 1.1, drillPerfectS: 0.4, drillGapMinS: 1.0, drillGapMaxS: 2.4,
  fallWindowM: 2.5, fallMinM: 2, timedS: 14, rideGapS: 0.6, rideWindowS: 1.3, baitS: 1.6, baitGapS: 1.4,
  alarmS: 6, evadeM: 9, evadeS: 1.2, leadM: 10, hauntS: 1.4, behindM: 0.9, turnS: 2.6, calmDrift: 0.5, calmPush: 1.1, calmBand: 0.35,
  catchMps: 12, catchSteer: 9, catchGapM: 8, catchLimitS: 24, catchDiveM: 2.2, catchReachM: 3.2, throwGapS: 0.7, markRangeM: 14,
  hintS: 25, skipAfter: 3,

  // input
  stickDeadzone: 0.18, stickCurve: 1.4, touchStickPx: 52, tapPx: 12, tapS: 0.35, skipGuardS: 0.25, padAimMps: 16,

  // story
  readCps: 15, lineMinS: 1.6, lineGapS: 0.3, visitS: 1.4, outroS: 0.5, autosaveS: 4,

  // camera
  camDistM: 15, camFov: 34, camFollow: 6, camJumpFollow: 9, camLookM: 2.2, camLookRate: 1.8,
  camHeightM: 1.6, camPitch: 0.07, camZoomRate: 2.5, camTalkM: 7.5,
  shakeM: 0.25, traumaPerS: 1.6, hitStopS: 0.07, slowMo: 0.35, slowMoS: 0.6, fovKick: 4,

  // co-op rescue
  relayStunS: 2.5, relayRecallS: 1.0, relayFreeS: 0.8, relayHomeM: 16, relaySafeM: 3, relayRangeM: 18, // round length and crew size live in rules.js

  // network
  sendHz: 10, interpS: 0.12, retryMs: 1500, retryMaxMs: 20000, aidS: 12, aidCooldownS: 15,
};

// How hard the threats press. `story` removes failure altogether.
export const DIFFICULTY = {
  story: { name: 'Story (no failing)', k: 0.6, safe: true },
  easy: { name: 'Relaxed', k: 0.75 },
  normal: { name: 'Normal', k: 1 },
  hard: { name: 'Hard', k: 1.25 },
};

// Switches for each feel pattern.
export const FEEL = {
  buffer: true, magnet: true, hitStop: true, slowMo: true, shake: true, lookAhead: true,
  fovKick: true, ease: true, chain: true, ripple: true, doorway: true, hints: true, haptics: true, mercy: true, smart: true,
};
