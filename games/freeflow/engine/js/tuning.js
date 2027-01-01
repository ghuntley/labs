// Every feel number in one place. `RULES` is sent to the WebAssembly core;
// a content pack or encounter may override any of them under "rules".
// `FEEL` shapes presentation only. `FEEL.on` switches single patterns off.

export const RULES = {
  stepHz: 60,
  gravityMps2: 22,

  // Movement
  accelTimeSec: 0.09, stopTimeSec: 0.07, turnBoost: 2, airAccelTimeSec: 0.16, carryDecaySec: 0.8,
  boostMult: 3.2, boostCostPerSec: 4, takeoffSpeedMps: 9, snapDistM: 0.5, hoverMinM: 1.5,

  // Target selection and gap closing
  reachOpenM: 9, reachFlowM: 24, reachAirMult: 1.6, coneDeg: 65, vertWeight: 0.55,
  lungeSpeedMps: 55, lungeMinSec: 0.07, lungeMaxSec: 0.32, closeDistM: 3.2, repeatPenalty: 0.8, stickDead: 0.25,

  // Combo
  flowAt: 3, comboTimeoutSec: 1.6, critWindowSec: 0.3, critMult: 1.6, critCombo: 2, bufferTimeSec: 0.25,
  whiffBreaks: 1, finisherAt: 12, finisherCost: 12, variationBonus: 20,
  scoreHit: 10, scoreKo: 100, scoreCounter: 50, scorePerfect: 100,

  // Defence
  counterGraceSec: 0.1, perfectWindowSec: 0.2, counterWhiffTimeSec: 0.35, multiCounter: 2,
  evadeIframesSec: 0.32, evadeTimeSec: 0.26, evadeDistM: 6, evadeCost: 0, evadeCooldownSec: 0.3,
  mercyTimeSec: 0.6, hurtScale: 0.75, lastStand: 0.4, escapeAfter: 6, escapeCost: 20,

  // Impact
  hitstopScale: 1, koHitstop: 2, knockDrag: 7, launchGravity: 0.8, downTimeSec: 0.9, getupTimeSec: 0.45,
  crashSpeedMps: 14, crashDamage: 8,

  // Energy
  kiRegenPerSec: 3, chargeRatePerSec: 40, beamHoldSec: 0.28, beamClashPush: 0.025, beamClashHoldPerSec: 0.27, beamClashAiPerSec: 0.2,

  // Crowd director
  meleeTokens: 2, rangedTokens: 1, attackGapSec: 0.4, attackGapVarSec: 0.5, ringRadiusM: 6.5, ringHeightM: 4, ringSpin: 0.35,
  offscreenDelaySec: 0.4, lowHpRelief: 1, firstAttackDelaySec: 1.5, maxAlive: 8, spawnGapSec: 0.35, waveGapSec: 2.5,

  // Difficulty and assists
  dmgTaken: 1, dmgDealt: 1, telegraphScale: 1, aggression: 1, enemyHp: 1, autoCounter: 0, generousCounter: 0, autoSkill: 0.85,

  // Destruction
  craterScale: 1, debrisLifeSec: 14, propDamage: 3, maxCraterM: 12,

  // Match
  respawnTimeSec: 0, introTimeSec: 0.5, pvp: 0, noEnd: 0, coopScale: 0.6,
};

// Switches for simulation patterns. Turning one off rewrites the rules it owns.
export const RULE_SWITCHES = {
  hitstop: { hitstopScale: 0 },
  buffering: { bufferTimeSec: 0.02 },
  criticals: { critMult: 1 },
  mercy: { mercyTimeSec: 0 },
  lastStand: { lastStand: 0 },
  craters: { craterScale: 0 },
  whiffPenalty: { whiffBreaks: 0 },
  momentum: { carryDecaySec: 0.05 },
  offscreenHold: { offscreenDelaySec: 0 },
};

export const FEEL = {
  on: {
    shake: true, flash: true, slowmo: true, fovKick: true, speedLines: true, cinematic: true, hitSparks: true,
    trails: true, afterimages: true, lookAt: true, secondary: true, ducking: true, haptics: true, dynRes: true,
    radialBlur: true, shockwaves: true, captions: true, offscreen: true,
  },
  // Input
  stickDeadzone: 0.18, stickCurve: 1.5, mouseLookRadPerPx: 0.0032, touchLookRadPerPx: 0.006, padLookRadPerSec: 2.8,
  maxCatchUpSteps: 5, interp: true,

  // Camera
  camDistM: 4.8, camAirDistM: 5.8, camHeightM: 0.9, camShoulderM: 0.7, camFollowK: 18, camTurnK: 5, camZoomK: 3,
  camFovDeg: 55, camFovBoostDeg: 14, camFovK: 4, camPitchMinDeg: -70, camPitchMaxDeg: 75, camManualHoldSec: 1.6,
  camFrameWeight: 0.3, camMaxPullM: 6, camDuelSideM: 1.6, camGroundClearM: 0.6, camLookaheadM: 1.2,
  cineBlendK: 6, cineFinisherDistM: 4.5, cineOrbitRadPerSec: 0.7,

  // Impact
  traumaHit: 0.12, traumaHeavy: 0.35, traumaKo: 0.3, traumaBlast: 0.4, traumaHurt: 0.4, traumaDecayPerSec: 1.6,
  shakeMaxM: 0.35, shakeMaxDeg: 1.6, shakeFreqHz: 22, fovKickDeg: 4, fovKickDecay: 8,
  slowmoScale: 0.3, slowmoFinalSec: 1.1, slowmoPerfectSec: 0.35, flashMaxPerSec: 3, hitFlash: 0.8,
  sparksLight: 10, sparksHeavy: 26, sparkLifeSec: 0.35, ringLifeSec: 0.3,

  // Animation
  blendSec: 0.12, blendFastSec: 0.05, leanDeg: 55, leanK: 6, bankDeg: 30, hoverBobM: 0.08, hoverBobHz: 0.6,
  lookMaxDeg: 60, tailStiffness: 0.12, clothStiffness: 0.2, contactHoldSec: 0.08,

  // Effects
  trailLifeSec: 0.45, trailMinSpeedMps: 22, afterimageGapSec: 0.05, dustRate: 30, maxParticles: 6000,

  // Interface
  barLagSec: 0.4, barDrainPerSec: 0.8, bannerSec: 2.4, hintAfterFails: 3, hintIdleSec: 12, countUpSec: 0.8, retryLockSec: 0.6, endDelaySec: 2.2,

  // Sound
  pitchJitter: 0.08, maxVoices: 28, duckDb: 5, duckSec: 0.35, musicFadeSec: 1.2,
  hapticHitMs: 18, hapticHeavyMs: 60, hapticHurtMs: 120,
};

export const DIFFICULTY = [
  { id: 'rookie', name: 'Rookie', score: 0.6, rules: { dmgTaken: 0.55, dmgDealt: 1.25, telegraphScale: 1.3, aggression: 0.7, meleeTokens: 1, enemyHp: 0.85 } },
  { id: 'warrior', name: 'Warrior', score: 1, rules: {} },
  { id: 'elite', name: 'Elite', score: 1.5, rules: { dmgTaken: 1.4, dmgDealt: 0.9, telegraphScale: 0.82, aggression: 1.35, meleeTokens: 3, rangedTokens: 2, enemyHp: 1.2 } },
];
