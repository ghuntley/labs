// Every number that shapes how The Hitchhiker's Guide feels. Units are in the names.
// The feeling: being swept through an absurd universe with a towel and a straight face.
export const T = {
  stepHz: 60, maxCatchUpSteps: 12, touchStickPx: 56, stickDeadzone: 0.18, stickCurve: 1.4, keyLookRadPerS: 2.2,

  // on foot
  walkMps: 2.4, runMps: 4.6, sprintMps: 6.2, accelS: 0.11, stopS: 0.08, turnBoost: 2, turnPerS: 12, bodyRadiusM: 0.28,
  bufferMs: 200, goPadM: 1.2, npcWalkMps: 1.6, npcRunMps: 4.4, followGapM: 1.8, followCatchM: 5, leadWaitM: 7, leadAheadM: 3.5,
  dashMps: 13, dashS: 0.18, dashIFramesS: 0.3, dashCooldownS: 0.6,

  // camera
  camShoulderM: 0.4, camFollowPerS: 12, camAutoPerS: 1.4, camAutoDelayS: 1.4, camBlendPerS: 4,
  mouseRadPerPx: 0.004, stickRadPerS: 2.8, touchRadPerPx: 0.006, fovDeg: 55, sprintFovDeg: 6, shakeM: 0.2, shakeDeg: 1.5, traumaPerS: 1.6,

  // story
  readMinS: 1.4, readPerCharS: 0.06, skipGuardS: 0.25, cueGapS: 0.3, waitMaxS: 6, warpS: 1.8, fadeS: 1.2, hintAfterS: 30, introS: 1.6, outroS: 1.6, carryOverS: 2.5, retryS: 1.2,

  // comic timing: the silence between two lines
  lineGapS: 0.32, sameGapS: 0.38, narrGapS: 0.45, replyGapS: 0.22, shortGapS: 0.26, cutInS: 0.06,

  // hold: keep the needle in the band
  holdRisePerS: 0.75, holdFallPerS: 0.6, holdInertiaPerS: 7, holdDriftPerS: 0.16, holdDrainPerS: 0.22, holdGraceS: 0.6, holdMercyS: 0.35, holdShoveEveryS: 2.6, holdShoveWarnS: 0.7, holdShove: 0.22, holdPerfectFrac: 0.4,

  // rhythm
  hitWindowMs: 190, perfectWindowMs: 75, leadBeats: 4, rhythmPassFrac: 0.4, rhythmGraceBeats: 2,

  // quiz
  quizWrongS: 0.8, quizRightS: 1.1, quizReplyS: 0.35, quizLives: 3,

  // flight
  flySteerMps: 26, flyAccelPerS: 5, flySpanX: 30, flySpanY: 16, gateRadiusM: 8, gateK: 1.3, flyBoostK: 1.35, flyBoostS: 1.2, flyPerGateS: 3.2, flyAssist: 0.25,
  flyLives: 4, rockRadiusM: 6, rockSlowK: 0.6, rockSlowS: 0.8,

  // arena
  arenaMps: 5.6, pickupM: 1.3, magnetM: 3, hurtK: 0.7, hazardRadiusM: 1.3, hazardMps: 2.6, hazardWarnS: 0.9, hazardEveryS: 2.2, waveMps: 7, waveWidthM: 0.7,
  arenaLives: 4, mercyS: 1.2, knockMps: 8, hitStopMs: 70, firstGraceS: 2.5,

  // puzzles
  foldTurnS: 0.18, foldDoneS: 1.3,
  mixShowS: 2.2, mixShowPerItemS: 0.9, mixPeekS: 1.8,
  alignTolRad: 0.13, alignRadPerS: 2.6, alignCouple: 0.3,

  // help from other hitchhikers
  courageBoost: 0.25, courageS: 6, courageCooldownS: 12, aidBoost: 0.03,

  // scoring
  scoreSpot: 100, scoreSecret: 75, scoreClear: 300, scorePerfect: 25, scoreHit: 10, scoreGate: 40, scorePick: 50, scoreQuiz: 100, scoreFlawless: 200, scoreCourage: 50, maxScore: 20000,

  // network
  sendHz: 8, interpS: 0.15, retryMs: 1500, retryMaxMs: 20000,
};

// Switch individual patterns off while tuning.
export const FEEL = { buffer: true, hitStop: true, magnetism: true, assist: true, adaptive: true, firstGrace: true, autoAdvance: true, memory: true };

// window: leniency of timing and zones. drain: how fast mistakes cost. pace: speed of hazards.
export const DIFFICULTY = {
  story: { name: 'Story', window: 1.5, drain: 0.4, pace: 0.75, lives: 3 },
  normal: { name: 'Hitchhiker', window: 1, drain: 1, pace: 1, lives: 0 },
  hard: { name: 'Hoopy frood', window: 0.8, drain: 1.4, pace: 1.2, lives: -1 },
};
