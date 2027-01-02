// Every number that shapes how the game feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 12, touchStickPx: 56, stickDeadzone: 0.18, stickCurve: 1.4, keyLookRadPerS: 2.2,

  // on foot
  walkMps: 3.2, runMps: 5.8, indoorMps: 2.8, accelS: 0.1, stopS: 0.07, turnBoost: 2, turnPerS: 12, bodyRadiusM: 0.35,
  interactM: 2.6, bufferMs: 180, npcMps: 2.2, followGapM: 1.8,

  // camera
  camDistM: 4.4, camIndoorM: 3.0, camShoulderM: 0.5, camAutoPerS: 1.8, camAutoDelayS: 1.2,
  mouseRadPerPx: 0.004, stickRadPerS: 2.8, touchRadPerPx: 0.006, fovDeg: 55, speedFovDeg: 12, shakeM: 0.2, shakeDeg: 1.3, traumaPerS: 1.6,

  // the feed
  startCredit: 400, maxCredit: 5000, creditPerS: 1.5, adEveryS: 11, adJitterS: 4, adLifeS: 9, adMax: 3, adFirstS: 4,
  buyHype: 14, buyHandle: 4, oddHandle: -9, dismissHandle: -2, newsAware: 8, newsHype: -4, chatHype: 6, chatAware: 2,
  noisePerCard: 0.22, noiseExpire: 0.25, noiseDecayPerS: 0.03, noiseClear: 0.15, hypeDecayPerS: 0.4,
  lookCost: 20, boostCost: 25, perkS: 8, ownAware: 6, feedHype: 10, crewHype: 6, quietAware: 3, spotAware: 8, driftPerS: 0.12,

  // flying
  flyMps: 42, flyBoostK: 1.4, flyBrakeK: 0.6, flyAccel: 30, flySteerMps: 17, flySteerResp: 7, flyMinS: 42, flyMaxS: 80,
  gateM: 6, gateCoreM: 2.2, gateKick: 5, adM: 5, hitM: 1.7, nearM: 3.6, crashCost: 14, crashSlow: 0.5, mercyS: 1.3, lastStandFrac: 0.3,
  boostDrainPerS: 35, boostGainPerS: 4, boostPerGate: 14, regenPerS: 1.5, gustEveryS: 10, gustWarnS: 1.5, gustS: 2.5, gustMps: 7, flyCamM: 10, flyCamH: 3.2,

  // roaming
  roamMps: 4.2, reachM: 1.6, pushS: 0.8, dashMps: 11, dashS: 0.2, dashCooldownS: 0.7,
  chaseMps: 3.6, chaseCatchM: 1.0, chaseGraceS: 1.5, leadMps: 3.0, leadWaitM: 7,
  beamEveryS: 2.4, beamWarnS: 1.1, beamM: 1.5, beamCost: 20, slalomPerM: 0.55, slalomSlackS: 8,

  // low gravity
  gravMps2: 3.2, launchMps: 11, airMps: 5, airAccel: 9, groundMps: 5, bounceK: 0.55, slamM: 1.5, slamKick: 9, coyoteMs: 120, launchCooldownS: 0.35, foeLaunchS: 1.4, foeStunS: 3, slamsK: 1.5, aimConeRad: 0.7,

  // swarm
  swarmLive: 3, swarmLifeS: 5, swarmGapS: 1.1, swarmK: 1.5, swarmPick: 0.16, cursorPerS: 1.8, swarmMaxS: 45,

  // sift
  siftS: 4.2, siftGapS: 0.5,

  // dance
  beatS: 0.5, danceWindowS: 0.16, dancePerfectS: 0.07, danceLeadS: 1.6, dancePerRound: 10,

  // resist
  browseFillPerS: 0.32, browseNeed: 0.6, browseLimit: 1, browseDrainPerS: 0.5, browseM: 2.4,

  // maze
  rivalMps: 3.6, rivalBand: 0.25,

  // rites
  holdFillPerS: 0.3, holdDrainPerS: 0.12, holdBand: 0.17, holdRise: 2.6, holdFall: 2.2, holdDamp: 2.5, pressFillPerS: 0.4,
  beatSweepS: 1.5, beatWindow: 0.13, beatPerfect: 0.045,
  tuneFillPerS: 0.36, tuneRadius: 0.2, tunePerS: 1.5,
  weaveWindowS: 1.6, weaveGapS: 0.25, weaveLen: 3, waitS: 3.5,
  fidgetTailS: 0.4, limboTailS: 1.4, volleyTailS: 1.1, hoopsTailS: 1.5, limboMps: 2.6,

  hitStopMs: 70, killStopMs: 130, slowMoScale: 0.3, slowMoS: 0.7,

  // story
  readPerCharS: 0.06, readMinS: 1.8, gapS: 0.45, barkGapS: 0.6, hintAfterS: 25, retryS: 1.2, autosaveS: 3,

  // scoring
  scoreGood: 150, scoreChat: 200, scoreSpot: 80, scoreOpt: 120, scorePick: 40, scorePerfect: 25, scoreGate: 40, scoreClear: 300, scoreFlawless: 200, scoreBuy: 20, scoreNews: 60, maxScore: 20000,

  // network
  sendHz: 8, interpS: 0.15, retryMs: 1500, retryMaxMs: 20000, shareBoost: 30, shareCooldownS: 12, companyM: 60, slipK: 0.08, rushLenM: 2600,
};

// Switch individual patterns off while tuning.
export const FEEL = { hitStop: true, slowMo: true, magnetism: true, lastStand: true, firstMiss: true, adaptive: true, buffer: true, coyote: true, assist: true };

export const DIFFICULTY = {
  story: { name: 'Easygoing', hurt: 0.45, win: 1.4, wind: 1.3 },
  normal: { name: 'Standard', hurt: 1, win: 1, wind: 1 },
  hard: { name: 'Premium', hurt: 1.4, win: 0.8, wind: 0.85 },
};
