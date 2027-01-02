// Every number that shapes how Blindsight feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 12, touchStickPx: 56, stickDeadzone: 0.18, stickCurve: 1.4, keyLookRadPerS: 2.2,

  // on foot
  walkMps: 2.2, runMps: 3.8, sprintMps: 6.0, accelS: 0.1, stopS: 0.08, turnBoost: 2, turnPerS: 12, bodyRadiusM: 0.28, eyeM: 1.62,
  bufferMs: 200, goPadM: 1.0, npcWalkMps: 1.6, npcRunMps: 4.6, followGapM: 1.8,

  // weightless
  driftMps: 3.6, driftFastMps: 5.4, driftBoostK: 1.45, driftAccelPerS: 3.2, driftDragPerS: 2.2, staminaS: 3, staminaFillPerS: 0.35,

  // camera
  camFollowPerS: 12, camTurnPerS: 3.2, camAutoPerS: 1.2, camAutoDelayS: 1.5,
  mouseRadPerPx: 0.0045, lockRadPerPx: 0.0024, stickRadPerS: 2.8, touchRadPerPx: 0.006, fovDeg: 62, talkFovDeg: 50, sprintFovDeg: 6, bobM: 0.025, shakeM: 0.06, shakeDeg: 2.2, traumaPerS: 1.6,
  dofTalk: 0.5, dofFixed: 0.3, lensPlay: 0.18, // depth of field, as a share of the widest blur

  // story
  readMinS: 1.8, readPerCharS: 0.06, lineGapS: 0.45, skipGuardS: 0.25, cueGapS: 0.3, waitMaxS: 6, fadeS: 1.2, hintAfterS: 30, introS: 1.8, outroS: 1.6, retryS: 1.2,

  // crew composure, 0..100
  crewStart: 60, crewPrep: 20, crewCalm: 8, crewFalter: -6, crewMin: 10,

  // hold: keep the needle in the band
  holdRisePerS: 0.75, holdFallPerS: 0.6, holdInertiaPerS: 7, holdDriftPerS: 0.16, holdDrainPerS: 0.22, holdGraceS: 0.6, holdMercyS: 0.35, holdShoveEveryS: 2.6, holdShoveWarnS: 0.7, holdShove: 0.22, holdPerfectFrac: 0.4,

  // read: catch tells as they surface
  tellShowS: 1.7, tellHardK: 0.75, tellGapS: 0.7, tellPerfectFrac: 0.45, tellDecoyChance: 0.35, tellMercyAfter: 2,

  // conclusions
  quizWrongS: 0.8, quizRightS: 1.1, quizLives: 3, weighS: 0.35,

  // aiming in a field that runs from -1 to 1
  aimPerS: 1.7, aimAccelPerS: 14,

  // tune: find the signal and hold it
  tuneRadius: 0.16, tuneLockS: 1.1, tuneDecayPerS: 0.8, tuneDriftPerS: 0.12, tuneGuideS: 3, tuneHintS: 6, tunePerS: 4,

  // blind: reach for what cannot be seen
  blindRadius: 0.26, blindWaitS: 0.8, blindLives: 4, willMinS: 0.8, saccadeS: 1.6,

  // guard: aim and fire
  guardRadius: 0.17, guardCooldownS: 0.28, guardEveryS: 1.5, guardLifeS: 6.5, guardLives: 5, guardAssist: 0.5, guardTouchK: 1.5,

  // room: match patterns
  roomGapS: 0.45, roomWrongS: 0.5, roomLimitS: 6, roomLives: 4, roomRivalS: 0.9,

  // flight
  flyMps: 60, flySteerMps: 28, flyAccelPerS: 5, flySpanX: 30, flySpanY: 16, gateRadiusM: 8, gateK: 1.3, flyBoostK: 1.35, flyBoostS: 1.0, flyPerGateS: 3.0, flyAssist: 0.25,
  flyHazardR: 6, flyHurtK: 0.7, flyLives: 5, flyPerHazardS: 1.6,

  // inside Rorschach
  workS: 1.6, workReachM: 2.8, workDecayPerS: 0.5, calmS: 1.4,
  dosePerS: 0.004, surgeDosePerS: 0.045, surgeWarnS: 7, surgeS: 5, shelterM: 3.4,
  nerveDrainPerS: 0.011, nerveSurgePerS: 0.04, nerveFalter: 0.3, nerveRecover: 0.75, nerveAloneS: 14, nerveLullS: 25,
  symptomEveryS: 16, symptomS: 7, sonarS: 2.4, sonarCooldownS: 3, sonarMps: 16,
  foeMps: 3.4, foeReachM: 1.6, foeLives: 4, foeGraceS: 4, chaseLeadM: 9, chaseMps: 5.2,
  mercyS: 1.6, hitStopMs: 70, firstGraceS: 2.5,

  // help from others
  courageBoost: 0.25, courageS: 6, courageCooldownS: 12, aidBoost: 0.03,

  // scoring
  scoreSpot: 100, scoreSecret: 75, scoreClear: 300, scorePerfect: 25, scoreHit: 10, scoreGate: 40, scorePick: 50, scoreQuiz: 100, scoreFlawless: 200, scoreCourage: 50, maxScore: 20000,

  // network
  sendHz: 8, interpS: 0.15, retryMs: 1500, retryMaxMs: 20000,
};

// Switch individual patterns off while tuning.
export const FEEL = { buffer: true, hitStop: true, assist: true, adaptive: true, firstGrace: true, autoAdvance: true };

// window: leniency of timing and zones. drain: how fast mistakes cost. pace: speed of hazards.
export const DIFFICULTY = {
  story: { name: 'Observer', window: 1.5, drain: 0.4, pace: 0.75, lives: 3 },
  normal: { name: 'Synthesist', window: 1, drain: 1, pace: 1, lives: 0 },
  hard: { name: 'Predator', window: 0.8, drain: 1.4, pace: 1.2, lives: -1 },
};
