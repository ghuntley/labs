// Every number that shapes how the game feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 12, touchStickPx: 56, stickDeadzone: 0.18, stickCurve: 1.4, keyLookRadPerS: 2.2,

  // on foot
  walkMps: 3.2, runMps: 6.2, indoorMps: 2.6, accelS: 0.1, stopS: 0.07, turnBoost: 2, turnPerS: 12, bodyRadiusM: 0.35,
  interactM: 2.8, bufferMs: 180, npcMps: 2.4,

  // camera
  camDistM: 4.6, camIndoorM: 3.2, fightCamM: 5.6, camShoulderM: 0.5, camAutoPerS: 1.8, camAutoDelayS: 1.2,
  mouseRadPerPx: 0.004, stickRadPerS: 2.8, touchRadPerPx: 0.006, fovDeg: 55, speedFovDeg: 10, shakeM: 0.22, shakeDeg: 1.4, traumaPerS: 1.6,

  // courses: seconds a course should take at cruising pace
  runMinS: 28, runMaxS: 50, runPerBarkS: 7, runLenPerS: 7,
  footMps: 7.2, chaseFootMps: 8.2, rideMps: 15, ponyMps: 10, driveMps: 22, dropMps: 11, climbMps: 2.6, flyMps: 30,
  cruiseFrac: 0.9, pushFrac: 1.18, easeFrac: 0.55, accelPerS: 3, steerRate: 10, steerMaxRad: 0.85, sideMps: 7, airSideMps: 16,
  stamina: 100, pushDrainPerS: 7, restGainPerS: 9, easeGainPerS: 16, tiredFrac: 0.8,
  burstCost: 22, burstGain: 0.35, burstS: 1.1, burstCooldownS: 0.6,
  // Martian gravity makes for long, floating leaps
  jumpM: 1.5, jumpUpS: 0.36, fallK: 1.35, rideJumpM: 1.7, rideJumpUpS: 0.4, coyoteMs: 120, // a jump this late still clears a bar
  vaultClearM: 0.45,
  pickupM: 2.6, magnetM: 6, hurtK: 0.7, mercyS: 1.2, lastStandFrac: 0.3,
  bumpCost: 12, bumpSlow: 0.4, crashCost: 16, checkpointS: 12, regenPerS: 1.5,
  hazardEveryS: 3.2, hazardWarnS: 1.5, hazardM: 2.8, hazardCost: 14,
  gustEveryS: 10, gustWarnS: 1.4, gustS: 2.2, gustMps: 4,
  chaseGapM: 18, chaseMaxM: 36, chaseFrac: 0.94, raceFrac: 0.98, raceRubber: 0.012, raceLoseM: 60,
  gateM: 4.5, gateBoost: 0.3, climbBeatS: 0.8, climbWindowS: 0.22, climbPerfectS: 0.08, climbKickM: 1.1, climbChainMax: 6,
  mateNearM: 14, companyM: 30,

  // the clawDrill
  drillS: 40, drillBand: 0.2, drillMps: 1.5, drillRate: 1, drillPush: 1.8, heatPerS: 0.32, coolPerS: 0.22, overheatS: 2.2, gasEveryS: 7, gasWarnS: 1.6, gasCost: 12, rivalFrac: 0.72,

  // stealth
  sneakMps: 3.6, creepMps: 2.6, sightM: 11, sightDeg: 60, spotPerS: 0.5, calmPerS: 0.4, guardMps: 1.8, taskHoldS: 0.8, coverM: 3.2, lureM: 9, lureS: 4, lureCooldownS: 6,

  // fighting
  hp: 100, foeHp: 85, bossHp: 200, bossHpK: 3.4, bossMinHp: 340, fightMps: 5.6,
  comboDamage: [10, 11, 18], comboS: [0.32, 0.32, 0.48], strikeLeadS: 0.08, cancelFrac: 0.6, comboKeepS: 0.5,
  heavyDamage: 30, heavyS: 0.62, heavyLeadS: 0.16, heavyCooldownS: 1.4,
  reachM: 2.5, magnetRangeM: 5.5, lungeMps: 22, dodgeS: 0.36, dodgeMps: 11, dodgeCooldownS: 0.25, perfectDodgeS: 0.3, counterS: 2, counterK: 1.6,
  windS: 0.75, bossWindS: 0.7, slamWindS: 1.1, slamM: 4.2, chargeWindS: 0.9, chargeM: 11, foeDamage: 10, bossDamage: 14, slamDamage: 20,
  foeMps: 3.8, foeRecoverS: 0.9, staggerS: 0.4, knockMps: 5, tokens: 2, tokenGapS: 0.9, guardHits: 4, guardS: 1.6,
  furyPerHit: 4, furyPerPerfect: 15, furyDamage: 70, furyM: 7,
  allyDamage: 6, allyEveryS: 1.3, waveHeal: 20, waveGapS: 1.4, skyM: 60,
  hitStopMs: 60, heavyStopMs: 110, killStopMs: 140, slowMoScale: 0.3, slowMoS: 0.8,

  // trials
  holdFillPerS: 0.3, holdDrainPerS: 0.12, holdBand: 0.17, holdRise: 2.6, holdFall: 2.2, holdDamp: 2.5,
  beatSweepS: 1.7, beatWindow: 0.13, beatPerfect: 0.045,
  tuneFillPerS: 0.36, tuneRadius: 0.2, tuneMps: 1.5,
  weaveWindowS: 1.6, weaveGapS: 0.25, weaveLen: 3,

  // parley
  insight: 1, insightMax: 3,

  // story
  readPerCharS: 0.06, readMinS: 1.8, gapS: 0.45, barkGapS: 0.6, lingerMinS: 0.6, lingerMaxS: 12, lingerGraceS: 0.8, hintAfterS: 25, retryS: 1.2, autosaveS: 3,

  // scoring
  scoreGood: 150, scoreParley: 300, scoreSpot: 80, scoreOpt: 120, scorePick: 50, scoreStep: 10, scorePerfect: 25, scoreGate: 60, scoreClear: 300, scoreFlawless: 200, scoreFoe: 100, scoreBoss: 400, maxScore: 20000,

  // network
  sendHz: 8, interpS: 0.15, retryMs: 1500, retryMaxMs: 20000, rallyHeal: 25, rallyCooldownS: 12, coopLenM: 600,
};

// Switch individual patterns off while tuning.
export const FEEL = { hitStop: true, slowMo: true, magnetism: true, lastStand: true, firstMiss: true, adaptive: true, buffer: true, magnet: true, grace: true };

// What the ground does underfoot.
export const SURFACES = {
  firm: { name: 'Firm ground', speed: 1, grip: 1, drain: 0 },
  road: { name: 'Open road', speed: 1.12, grip: 1, drain: -3 },
  soft: { name: 'Deep snow', speed: 0.75, grip: 1.2, drain: 5 },
  mud: { name: 'Mud', speed: 0.75, grip: 1.1, drain: 5 },
  ice: { name: 'Ice', speed: 1.1, grip: 0.4, drain: 0 },
  brush: { name: 'Undergrowth', speed: 0.82, grip: 1, drain: 3 },
};

export const DIFFICULTY = {
  story: { name: 'Gentle', hurt: 0.45, win: 1.4, wind: 1.3 },
  normal: { name: 'Helldiver', hurt: 1, win: 1, wind: 1 },
  hard: { name: 'Peerless', hurt: 1.4, win: 0.8, wind: 0.85 },
};
