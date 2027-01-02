// Every number that shapes how the game feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 12, touchStickPx: 56, stickDeadzone: 0.18, stickCurve: 1.4, keyLookRadPerS: 2.2,

  // on foot
  walkMps: 3.0, runMps: 5.8, indoorMps: 2.4, accelS: 0.1, stopS: 0.07, turnBoost: 2, turnPerS: 12, bodyRadiusM: 0.35,
  interactM: 2.8, bufferMs: 180, npcMps: 2.2,

  // camera
  camDistM: 4.4, wagonCamM: 10, wagonCamH: 4.2, wagonCamSideM: -3.6, flyCamM: 16, flyCamH: 4.5, camIndoorM: 3.0, camShoulderM: 0.5, camAutoPerS: 1.8, camAutoDelayS: 1.2,
  mouseRadPerPx: 0.004, stickRadPerS: 2.8, touchRadPerPx: 0.006, fovDeg: 55, speedFovDeg: 10, shakeM: 0.22, shakeDeg: 1.4, traumaPerS: 1.6,

  // depth of field: blur strength per kind of shot, and how far past the player stays sharp in play
  dofTalkK: 0.6, dofGroupK: 0.35, dofTaskK: 0.3, dofFarK: 0.18, dofFarBand: 3,

  // journeys: seconds a course should take at cruising pace
  trekMinS: 36, trekMaxS: 80, trekPerBarkS: 9, trekLenPerS: 7.5,
  wagonMps: 5.2, crawlMps: 3.4, chaseFootMps: 6.6, cruiseFrac: 0.85, pushFrac: 1.15, easeFrac: 0.4, haulAccelPerS: 2.2, wagonAccelPerS: 1.4, steerRadPerS: 1.8, wagonSteerRadPerS: 1.3, steerMaxRad: 1.05, wagonRadM: 1.3,
  heaveBeatS: 1.15, heaveWindowS: 0.24, heavePerfectS: 0.09, heaveSurge: 0.25, heaveSurgeS: 1.0, heaveCost: 3, heaveGain: 4, heaveChainMax: 6,
  strength: 100, pushDrainPerS: 4.5, restGainPerS: 6, easeGainPerS: 14, tiredFrac: 0.75,
  thirstPerS: 1.2, stillThirstPerS: 0.8, rationWater: 35, rationStrength: 40, startRations: 1, maxRations: 4,
  pickupM: 3.6, magnetM: 8, shelterM: 7, shelterPerS: 22, hurtK: 0.7, mercyS: 1.2, lastStandFrac: 0.3,
  bumpCost: 8, bumpSlow: 0.35, crevCost: 22, crevGraceS: 0.12, fallS: 1.6, checkpointM: 90,
  // lopers on the prairie, star shells over no man's land
  gustEveryS: 12, gustWarnS: 1.8, gustS: 2.4, gustMps: 2.5, gustCostPerS: 5, braceK: 0.15,
  flareEveryS: 8, flareWarnS: 1.4, flareS: 2.6, flareGraceS: 0.5, flareCostPerS: 14,
  shellEveryS: 4, shellWarnS: 1.8, shellM: 3, shellCost: 12,
  chaseGapM: 16, chaseMaxM: 34, chaseShowK: 0.13, chaseFrac: 1.0, campAt: 0.5, campHoldS: 2.2,
  mateNearM: 16, companyM: 22, mateBonus: 0.5,

  // flying
  flyMps: 34, spaceMps: 42, flyAccel: 10, flyBoost: 1.4, flyBoostCostPerS: 30, flyBoostGainPerS: 10, flySideMps: 20, flyRiseMps: 13, flyRespPerS: 4.5, flyRollS: 0.6, flyRollMps: 26, flyRollCooldownS: 1.2,
  ringM: 8, ringBoost: 6, flyCrashCost: 16, flyRadM: 2.2,

  // driving and marching
  driveMps: 17, driveAccel: 6, driveBrake: 14, driveSteer: 1.3, crashCost: 14, gateM: 4, gateBoost: 3, rutEveryS: 5, rutWarnS: 1.8, rutM: 2.4,
  marchMps: 2.4, marchZoneM: 2.2, marchBeatS: 0.625,

  // stealth
  sneakMps: 3.4, creepMps: 1.9, sightM: 12, sightDeg: 64, spotPerS: 0.6, calmPerS: 0.4, guardMps: 1.8, taskHoldS: 0.9, coverM: 3.2, tailGapM: 9,

  // duel
  duelHp: 100, foeHp: 100, strikeDamage: 20, strikeS: 0.38, strikeLeadS: 0.08, reachM: 2.4, magnetRangeM: 4.5, dodgeS: 0.35, dodgeMps: 10, dodgeCooldownS: 0.3,
  windS: 0.75, foeDamage: 14, foeMps: 3.4, foeRecoverS: 1.0, hitStopMs: 70, killStopMs: 140, slowMoScale: 0.3, slowMoS: 0.8, perfectDodgeS: 0.25,

  // rites
  holdFillPerS: 0.3, holdDrainPerS: 0.12, holdBand: 0.17, holdRise: 2.6, holdFall: 2.2, holdDamp: 2.5,
  beatSweepS: 1.5, beatWindow: 0.13, beatPerfect: 0.045,
  tuneFillPerS: 0.36, tuneRadius: 0.2, tuneMps: 1.5,
  weaveWindowS: 1.6, weaveGapS: 0.25, weaveLen: 3,

  // parley
  insight: 1, insightMax: 3,

  // story
  readPerCharS: 0.06, readMinS: 1.8, gapS: 0.45, barkGapS: 0.6, hintAfterS: 25, retryS: 1.2, autosaveS: 3,

  // scoring
  scoreGood: 150, scoreParley: 300, scoreSpot: 80, scoreOpt: 120, scorePick: 50, scoreHeave: 10, scorePerfect: 25, scoreGate: 60, scoreClear: 300, scoreFlawless: 200, scoreFoe: 150, maxScore: 20000,

  // network
  sendHz: 8, interpS: 0.15, retryMs: 1500, retryMaxMs: 20000, shareWater: 25, shareCooldownS: 12, coopLenM: 560,
};

// Switch individual patterns off while tuning.
export const FEEL = { hitStop: true, slowMo: true, magnetism: true, lastStand: true, firstMiss: true, adaptive: true, buffer: true, magnet: true, grace: true };

// speed and grip for each kind of ground underfoot
export const SURFACES = {
  firm: { name: 'Open grass', speed: 1, grip: 1, drain: 0 },
  hard: { name: 'Hardpan', speed: 1.2, grip: 0.9, drain: -2 },
  sand: { name: 'Loose sand', speed: 0.72, grip: 1.2, drain: 4 },
  rough: { name: 'Broken ground', speed: 0.75, grip: 0.8, drain: 5, rough: 1 },
  mud: { name: 'Deep mud', speed: 0.7, grip: 0.9, drain: 4 },
};

export const DIFFICULTY = {
  story: { name: 'Gentle', hurt: 0.45, win: 1.4, wind: 1.3 },
  normal: { name: 'Pioneer', hurt: 1, win: 1, wind: 1 },
  hard: { name: 'Hard country', hurt: 1.4, win: 0.8, wind: 0.85 },
};
