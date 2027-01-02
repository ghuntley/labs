// Every number that shapes how Ender's Game feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 12, touchStickPx: 56, stickDeadzone: 0.18, stickCurve: 1.4, keyLookRadPerS: 2.2,

  // on foot
  walkMps: 2.4, runMps: 4.6, sprintMps: 6.2, accelS: 0.11, stopS: 0.08, turnBoost: 2, turnPerS: 12, bodyRadiusM: 0.28,
  bufferMs: 200, goPadM: 1.2, npcWalkMps: 1.6, npcRunMps: 4.4, followGapM: 1.8, leadWaitM: 7, leadAheadM: 3.5,
  dashMps: 13, dashS: 0.18, dashIFramesS: 0.3, dashCooldownS: 0.6,

  // camera
  camShoulderM: 0.4, camFollowPerS: 12, camAutoPerS: 1.4, camAutoDelayS: 1.4,
  mouseRadPerPx: 0.004, mouseAimRadPerPx: 0.0024, stickRadPerS: 2.8, touchRadPerPx: 0.006, fovDeg: 55, sprintFovDeg: 6, shakeM: 0.2, shakeDeg: 1.5, traumaPerS: 1.6,

  // story
  readMinS: 1.8, readPerCharS: 0.06, lineGapS: 0.45, skipGuardS: 0.25, cueGapS: 0.3, waitMaxS: 6, fadeS: 1.2, hintAfterS: 30, introS: 1.6, outroS: 1.6, retryS: 1.2,

  // hold: keep the needle in the band
  holdRisePerS: 0.75, holdFallPerS: 0.6, holdInertiaPerS: 7, holdDriftPerS: 0.16, holdDrainPerS: 0.22, holdGraceS: 0.6, holdMercyS: 0.35, holdShoveEveryS: 2.6, holdShoveWarnS: 0.7, holdShove: 0.22, holdPerfectFrac: 0.4,

  // rhythm
  hitWindowMs: 190, perfectWindowMs: 75, leadBeats: 4, rhythmPassFrac: 0.4, rhythmGraceBeats: 2,

  // quiz
  quizWrongS: 0.8, quizRightS: 1.1, quizLives: 3,

  // flight
  flySteerMps: 26, flyAccelPerS: 5, flySpanX: 30, flySpanY: 16, gateRadiusM: 8, gateK: 1.3, flyBoostK: 1.35, flyBoostS: 1.2, breathDrainPerS: 0.16, breathFillPerS: 0.5, flyPerGateS: 3.2, flyAssist: 0.25,

  // arena
  arenaMps: 5.6, pickupM: 1.3, magnetM: 3, hurtK: 0.7, hazardRadiusM: 1.3, hazardMps: 2.6, hazardWarnS: 0.9, hazardEveryS: 2.2, waveMps: 7, waveWidthM: 0.7,
  arenaLives: 4, mercyS: 1.2, knockMps: 8, hitStopMs: 70, firstGraceS: 2.5,

  // fold
  foldDoneS: 1.3,

  // Battle Room
  brMps: 7, brShieldMps: 4.5, brAccelPerS: 3.2, brDriftPerS: 0.35, brBrakePerS: 2.2, brBodyM: 0.6, brBounce: 0.35,
  launchMps: 17, launchSurfaceK: 1.25, launchReachM: 2.2, launchCoyoteMs: 250, launchCharges: 2, launchRechargeS: 2.2, launchDecayPerS: 1.1,
  beamRangeM: 34, freezeNearS: 0.9, freezeFarS: 2.4, heatPerS: 0.16, coolPerS: 0.3, freezeDecayPerS: 0.12, aimConeDeg: 5, aimConeTouchDeg: 11, aimStickS: 0.25, aimPullPerS: 2.5,
  hurtPerS: 0.3, hurtTricklePerS: 0.05, armyHurtK: 0.85, armyFreezeK: 0.7, hurtDelayS: 2.2, hurtHealPerS: 0.22, shieldK: 0.3, coverK: 0.3, coverM: 1.8, shieldConeDeg: 70, spinS: 0.9, spinCooldownS: 3, spinShed: 0.25, spinK: 0.15,
  thawS: 3, mercyThawS: 1.5, brLives: 3,
  foeMps: 5, foeRangeM: 26, foeWindupS: 0.7, foeBurstS: 1.6, foeRestS: 1.8, foeTokens: 2, foeHuntM: 8, foeFreezeS: 22, allyFreezeS: 18, foeHopS: 3.5, foeGraceS: 3,
  matchBotFreezeS: 6, matchHurtPerS: 0.5, matchBotHurtK: 1.6, matchFreezeK: 1.5, ringM: 3.4, gateM: 4, gateHoldS: 2.5, brCamM: 4.2, brShoulderM: 0.9, brFovDeg: 68, brFovKickDeg: 10,

  // command simulations
  flShipMps: 8, flFoeMps: 5, flRangeM: 14, flDps: 0.13, flFoeDps: 0.085, flSpreadM: 2.2, flTurnPerS: 4,
  flPickM: 5, flOrderM: 7, doctorCdS: 16, doctorChainM: 3.4, doctorMax: 16, doctorHopS: 0.09, doctorFlyS: 0.8, planetCrackS: 0.7,
  scatterS: 4, scatterCdS: 10, focusS: 6, focusCdS: 14, focusK: 1.8,
  pilotMps: 16, pilotTurnPerS: 5, pilotFireS: 0.2, pilotBoltMps: 60, pilotDmg: 0.24, trapCdS: 3, trapR: 5.5, trapMax: 3, fuelPerS: 0.02, mineR: 5,

  // help from others
  courageBoost: 0.25, courageS: 6, courageCooldownS: 12, aidBoost: 0.03,

  // scoring
  scoreSpot: 100, scoreSecret: 75, scoreClear: 300, scorePerfect: 25, scoreHit: 10, scoreGate: 40, scorePick: 50, scoreQuiz: 100, scoreFlawless: 200, scoreCourage: 50, scoreFreeze: 60, scoreShip: 8, scoreChain: 20, maxScore: 20000,

  // network
  sendHz: 8, matchHz: 9, interpS: 0.15, retryMs: 1500, retryMaxMs: 20000,
};

// Switch individual patterns off while tuning.
export const FEEL = { buffer: true, hitStop: true, magnetism: true, assist: true, adaptive: true, firstGrace: true, autoAdvance: true, tokens: true, firstMiss: true, aimHelp: true, slowmo: true };

// window: leniency of timing and zones. drain: how fast mistakes cost. pace: speed of hazards.
export const DIFFICULTY = {
  story: { name: 'Story', window: 1.5, drain: 0.4, pace: 0.75, lives: 3 },
  normal: { name: 'Soldier', window: 1, drain: 1, pace: 1, lives: 0 },
  hard: { name: 'Commander', window: 0.8, drain: 1.4, pace: 1.2, lives: -1 },
};
