// Every number that shapes how Diaspora feels. Units are in the names.
// The feeling to protect: weightless wonder, chasing something vast from one universe into the next.
export const T = {
  stepHz: 60, maxCatchUpSteps: 12, touchStickPx: 56, stickDeadzone: 0.18, stickCurve: 1.4, keyLookRadPerS: 2.2,

  // moving through a place
  walkMps: 2.4, runMps: 5, sprintMps: 8, accelS: 0.11, stopS: 0.09, turnBoost: 2, turnPerS: 12, bodyRadiusM: 0.28,
  bufferMs: 220, goPadM: 1.2, npcWalkMps: 1.8, npcRunMps: 4.6, followGapM: 2, leadWaitM: 8, leadAheadM: 3.5,
  dashMps: 15, dashS: 0.18, dashIFramesS: 0.35, dashCooldownS: 0.55, carryDecayPerS: 3,
  sliceCooldownS: 0.25, rushDecayPerS: 0.25,
  chaseLeadS: 3.2, chaseReachM: 2.4,
  stormEveryS: 1.5, stormWarnS: 1.1, stormRadiusM: 2.6, stormGraceS: 3, hurtK: 0.75, mercyS: 1.4, knockMps: 9, hitStopMs: 70,

  // camera
  camShoulderM: 0.4, camFollowPerS: 12, camAutoPerS: 1.4, camAutoDelayS: 1.4,
  mouseRadPerPx: 0.004, stickRadPerS: 2.8, touchRadPerPx: 0.006, fovDeg: 55, sprintFovDeg: 7, shakeM: 0.2, shakeDeg: 1.5, traumaPerS: 1.6,

  // story
  readMinS: 1.8, readPerCharS: 0.06, lineGapS: 0.45, skipGuardS: 0.25, cueGapS: 0.3, waitMaxS: 6, hintAfterS: 30, introS: 1.5, outroS: 1.6, retryS: 1.1,

  // flight
  flySteerMps: 30, flyAccelPerS: 7, flySpanX: 24, flySpanY: 13, gateRadiusM: 7, gateK: 1.3, flyBoostK: 1.4, flyKickS: 1, flyPerGateS: 2.8, flyAssist: 0.3,
  flyDashMps: 70, flyDashS: 0.16, flyLives: 5, flyHitK: 0.7, flySlowK: 0.6, flySlowS: 0.8, flyHealGates: 5, pushMps: 9, pushWarnS: 0.8, pushS: 1.6, pushEveryS: 5,

  // tuning: bring two dials onto a hidden resonance
  tuneSpeedPerS: 0.75, tuneFineK: 0.55, tuneRadius: 0.13, tuneLockS: 1.1, tuneSlipPerS: 1.5, tuneRestS: 0.9, tunePerfectFrac: 0.45, tuneRevealS: 9, tuneSnapPerS: 1.5,

  // orbits
  orbitAimPerS: 1.6, orbitPowerPerS: 0.6, orbitLaps: 1.5, orbitTimeK: 2.2, orbitThrust: 1.6, orbitBand: 0.22, orbitHoldS: 16, orbitDrainPerS: 0.16, orbitFillPerS: 0.08,
  orbitTries: 3, orbitMercyS: 0.5, orbitShoveEveryS: 3.2, orbitShoveWarnS: 0.8, orbitShove: 0.35,

  // bridges between minds
  bridgeHopS: 0.28, bridgeSlack: 3, bridgeDoneS: 1.2, bridgeFadeS: 9,

  // tiles
  tileDoneS: 1.2, tileWrongS: 0.3,

  // the Long Pursuit
  runMps2: 17, runRushK: 1.7, runAccelPerS: 5, runPickM: 3.2, runMagnetM: 7, runGateM: 7, runHazardM: 4, runHazardMps: 6, runStunS: 0.9, runBotMps: 8.5, runEnergyPerS: 0.3, runEnergyFillPerS: 0.12,

  // help from others
  courageBoost: 0.25, courageS: 6, courageCooldownS: 12, aidBoost: 0.03,

  // scoring
  scoreSpot: 100, scoreSecret: 75, scoreClear: 300, scorePerfect: 25, scoreHit: 10, scoreGate: 40, scorePick: 50, scoreSolve: 100, scoreFlawless: 200, scoreCourage: 50, maxScore: 20000,

  // network
  sendHz: 8, interpS: 0.15, retryMs: 1500, retryMaxMs: 20000,
};

// Switch individual patterns off while tuning.
export const FEEL = { buffer: true, hitStop: true, magnetism: true, assist: true, adaptive: true, firstGrace: true, autoAdvance: true, carry: true };

// window: leniency of timing and zones. drain: how fast mistakes cost. pace: speed of hazards.
export const DIFFICULTY = {
  story: { name: 'Story', window: 1.5, drain: 0.4, pace: 0.75, lives: 3 },
  normal: { name: 'Traveller', window: 1, drain: 1, pace: 1, lives: 0 },
  hard: { name: 'Unflinching', window: 0.8, drain: 1.4, pace: 1.2, lives: -1 },
};
