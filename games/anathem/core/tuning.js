// Every number that shapes how Anathem feels. Units are in the names.
export const T = {
  simHz: 60, maxCatchUpSteps: 6,
  // movement
  runSpeedMps: 5.2, sprintSpeedMps: 7.6, sneakSpeedMps: 2.6, driftSpeedMps: 6.5,
  accelTimeS: 0.12, stopTimeS: 0.09, turnBoost: 2, iceAccelTimeS: 0.3, iceStopTimeS: 0.35, driftAccelTimeS: 0.7, driftStopTimeS: 1.4,
  turnRate: 14, bodyRadiusM: 0.35,
  dashSpeedMps: 13, dashTimeS: 0.22, dashCooldownS: 0.9, dashCarry: 0.5,
  staminaMax: 100, sprintDrainPerS: 16, staminaRegenPerS: 22, staminaDelayS: 0.6,
  inputBufferMs: 180, stickDeadzone: 0.15, stickCurve: 1.4,
  // interaction
  reachM: 2.8, reachGraceMs: 250, moteRadiusM: 1.6, motePullM: 3.2, loreRadiusM: 2.0, gateRadiusM: 2.2,
  // study race
  openWindow: 3, motesPerChapter: 14,
  rivalSpeedMps: 4.4, rivalDwellS: 3.4, rivalStartDelayS: 1.5, rivalRubber: 0.08, rivalRampPerPart: 0.012,
  // scoring
  ptsFirst: 100, ptsLate: 40, ptsMote: 10, ptsLore: 50, ptsPraxis: 300, ptsAnswer: 150, ptsSpeed: 60, ptsStreak: 25,
  insightMax: 3, motesPerInsight: 5, insightStart: 1,
  // powers
  focusTimeS: 6, focusBoost: 1.3, misdirectTimeS: 6, foresightTimeS: 10, shiftRangeM: 14,
  rhetorCooldownS: 6, incanterCooldownS: 8, ptsRevise: 40, convergeK: 1.6, foreseeK: 1.25, againK: 0.6, focusCooldownS: 6, delayRivalS: 5, reviseRangeM: 30,
  // dialog
  answerTimeS: 22, rivalAnswerMinS: 5, rivalAnswerMaxS: 11, rivalAccuracy: 0.72, revealTimeS: 3.2, duelExtra: 2,
  // praxis
  praxisTimeS: 45, courseGates: 7, gatherItems: 6, hazardWarnS: 1.1, hazardRadiusM: 2.4, hurtRadiusK: 0.7, mercyS: 1.2, knockMps: 9,
  watchRangeM: 8, watchHalfAngleDeg: 32, watchNoticeS: 0.9, stealthPenaltyS: 4,
  vlorRounds: 8, vlorWindupS: 0.75, vlorWindowMs: 320, vlorPerfectMs: 110, hitStopMs: 70,
  beatWindowMs: 190, beatPerfectMs: 70, beatLeadS: 1.8, beatCount: 16,
  trackRadius: 0.11, trackTimeS: 16, pinLifeS: 1.5, pinCount: 10, pinRadius: 0.1,
  alignTolDeg: 7, alignSpeedDeg: 110, orbitTolInc: 6, orbitTolEcc: 0.07,
  judgeTimeS: 12, memShowS: 0.65, memRounds: 3, puzzleTimeS: 90, hazardEveryS: 1.6, hazardCost: 0.08,
  outroDelayS: 1.4, rivalPowerS: 20, dazeS: 4, rivalPraxis: 0.7,
  // camera
  camDistM: 5.2, camHeightM: 1.55, camFollow: 10, camTurnRate: 2.4, camAutoFollow: 1.6, fovDeg: 55, fovSprintAdd: 7, mouseSens: 0.0042, touchSens: 0.006,
  introCamS: 2.6, traumaDecay: 1.6, shakeMaxM: 0.25,
  dofRead: 0.8, dofDialog: 0.5, dofFight: 0.3, dofEase: 4, farBlur: 0.45,
  // feedback
  countUpS: 0.7, streakResetS: 1.6, hintAfterS: 25, toastS: 3.2,
  // voices
  voiceGapS: 0.22, barkGapS: 9, voiceDuck: 0.38, voiceHoldMaxS: 12, voiceWaitMs: 2500, subtitleTailS: 0.4, readerGuardS: 0.35,
  // resolution follows the frame rate
  adaptWindowS: 2.5, adaptLowFps: 35, adaptHighFps: 57, adaptFloorFps: 24, adaptMinScale: 0.6,
  // live arena
  arenaSeats: 8, arenaTeam: 3, gatherS: 8, studyS: 50, claimS: 1.2, arenaCards: 5, arenaAnswerS: 15, arenaRevealS: 4.5, resultS: 10,
  botSpeedMps: 3.8, botAccuracy: 0.72, botGuess: 0.36, claimRangeM: 3.2,
  sendHz: 10, hubHz: 10, interpDelayMs: 120, retryMs: 1500, retryMaxMs: 20000,
};

// Switches for individual feel patterns.
export const FEEL = { buffer: true, grace: true, dash: true, pull: true, rubber: true, hitStop: true, fovKick: true, autoCam: true, mercy: true };

// Difficulty: rivals and timers. 'calm' removes time pressure.
export const PACE = {
  calm: { name: 'Unhurried', rival: 0.7, dwell: 1.6, timer: 0, window: 1.6, acc: -0.15 },
  steady: { name: 'Steady', rival: 1, dwell: 1, timer: 1, window: 1, acc: 0 },
  sharp: { name: 'Exacting', rival: 1.18, dwell: 0.7, timer: 0.75, window: 0.8, acc: 0.15 },
};
