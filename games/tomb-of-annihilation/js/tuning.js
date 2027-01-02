// Every number that shapes how the game feels. Units are in the names.
export const T = {
  stepHz: 60, maxCatchUpSteps: 8,

  // walking
  walkMps: 4.2, runMps: 6.6, accelS: 0.12, stopS: 0.09, turnPerS: 12, bodyRadiusM: 0.32,
  reachM: 2.6, reachSlackM: 0.5, followGapM: 1.5, followCatchUpM: 14, inputBufferMs: 200,
  stickDeadzone: 0.14, touchStickPx: 52, stickCurve: 1.5, tapSlopPx: 10, lookRadPerPx: 0.006, lookRadPerS: 2.4,

  // camera
  camDistM: 10, camFrameAheadM: 1.8, camPitchRad: 0.54, camOpenTiltRad: 0.1, camMinPitchRad: 0.25, camMaxPitchRad: 1.2, camMinZoom: 0.55, camMaxZoom: 1.6,
  camFollowPerS: 7, camLookAheadM: 0.8, camFovDeg: 45, runFovDeg: 4, revealS: 2.6,
  talkDistM: 3.1, talkFovDeg: 36, talkDriftMps: 0.04, battlePitchRad: 0.9, battleFollowPerS: 3.5,
  dofExplore: 0.28, dofExploreRange: 0.7, dofTalk: 0.9, dofTalkRange: 0.18, dofBattle: 0.3, dofPerS: 4,

  // story
  lineGapS: 0.35, readCharsPerS: 17, minLineS: 1.6, skipGuardS: 0.18, rollS: 1.1, barkHoldS: 1.2, noteS: 3.6, bannerS: 3.2, idleHintS: 25,

  // battle presentation
  cellM: 1.5, battleMoveMps: 7, windupS: 0.22, shotMps: 22, enemyThinkS: 0.35, afterActS: 0.25,
  hitStopMs: 70, critStopMs: 130, killSlowS: 0.7, killSlowScale: 0.3, shakeDecayPerS: 1.8, shakeM: 0.35,
  traumaHit: 0.18, traumaCrit: 0.45, traumaBlast: 0.5, knockM: 0.35, barLagS: 0.5, fastScale: 2.2,

  // battle rules
  gridW: 10, gridH: 8, flankBonus: 2, guardAc: 3, potionFrac: 0.5, downedRounds: 3, mercyFrac: 0.5, pityPerMiss: 1, maxPity: 3,
  enemyHpScale: 1, enemyHpPerLevel: 0.02, enemyDmgScale: 1, enemyDmgPerLevel: 0.02, meleeFoeScale: 1.2, packDmgScale: 1.2, assistPerLoss: 0.12, maxAssist: 0.4, bondAssistAt: 25, bondDevotedAt: 50,

  // the road
  curseDays: 79, mapUnitsPerDay: 3.6, maxLegDays: 7, encounterChance: 0.45, lostChance: 0.18, forageSup: 2,
  startGold: 200, startSup: 12, startPot: 3, supPrice: 5, potPrice: 40, campActions: 2, cluesForOmu: 2,

  // challenges
  hitWindowMs: 170, perfectWindowMs: 75, coyoteMs: 110, jumpBufferMs: 130, mercyS: 1.2, hurtScale: 0.7, pickScale: 1.5,
  raceLenM: 520, raceMps: 17, boostMps: 8, laneM: 3, laneRatePerS: 9, laneRepeatS: 0.4, jumpHeightM: 1.7, jumpTimeS: 0.36, fallScale: 1.5,
  retryEase: 0.15, maxEase: 0.45, puzzleHintS: 20,

  // shared world
  sendHz: 6, interpS: 0.25, retryMs: 2000, retryMaxMs: 30000, aidCooldownS: 15,
};

export const FEEL = { hitStop: true, shake: true, slowMo: true, mercy: true, pity: true, assist: true, coyote: true, buffer: true, dof: true, reveal: true };

export const DIFFICULTY = {
  story: { name: 'Story', hp: 0.65, dmg: 0.6, check: 3, ease: 0.3 },
  normal: { name: 'Adventurer', hp: 1, dmg: 1, check: 0, ease: 0 },
  hard: { name: 'Deadly', hp: 1.25, dmg: 1.25, check: -1, ease: -0.1 },
};
