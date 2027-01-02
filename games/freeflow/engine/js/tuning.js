// Every feel number in one place. `RULES` is sent to the WebAssembly core;
// a content pack or encounter may override any of them under "rules".
// `FEEL` shapes presentation only. `FEEL.on` switches single patterns off.

export const RULES = {
  stepHz: 60,
  gravityMps2: 22,

  // Movement
  accelTimeSec: 0.09, stopTimeSec: 0.07, turnBoost: 2, airAccelTimeSec: 0.16, carryDecaySec: 0.8,
  boostMult: 3.2, boostCostPerSec: 4, takeoffSpeedMps: 9, snapDistM: 0.5, hoverMinM: 1.5,

  // Target selection and gap closing. Timings follow measurements of
  // free-flow brawlers: about 0.8 s a strike, 3-5 m leaps in 0.3-0.45 s.
  reachOpenM: 4.5, reachFlowM: 7.5, reachAirMult: 1.7, coneDeg: 60, vertWeight: 0.55,
  lungeSpeedMps: 15, lungeBaseSec: 0.12, lungeMinSec: 0.16, lungeMaxSec: 0.55, lungeAirMult: 1.6, lungeHop: 0.12,
  closeDistM: 2.6, repeatPenalty: 1.2, stickDead: 0.25, chaseSpeedMps: 70, chaseRangeM: 16,

  // Rhythm and variety
  chainGapSec: 0.44, tempo: 1, critEarlySec: 0.12, moveMemory: 4, varietyWeight: 0.08, flowHeavy: 0.6, duelGapSec: 0.3, duelSpeed: 1.5,

  // Combo
  flowAt: 3, comboTimeoutSec: 2.2, critWindowSec: 0.7, critMult: 1.4, critCombo: 2, bufferTimeSec: 0.3,
  whiffBreaks: 1, finisherAt: 10, finisherCost: 10, variationBonus: 20,
  scoreHit: 10, scoreKo: 100, scoreCounter: 50, scorePerfect: 100,

  // Defence
  counterGraceSec: 0.1, perfectWindowSec: 0.2, counterWhiffTimeSec: 0.35, multiCounter: 2,
  evadeIframesSec: 0.4, evadeTimeSec: 0.5, evadeDistM: 3.6, evadeCost: 0, evadeCooldownSec: 0.45,
  vaultTimeSec: 0.72, vaultHeightM: 0.3, vaultBeyondM: 1.8, vaultRangeM: 4.5,
  mercyTimeSec: 0.8, hurtScale: 0.75, lastStand: 0.4, escapeAfter: 6, escapeCost: 20,

  // Paired moves and beatdowns
  pairPullSec: 0.16, pairReachM: 2.5, beatdownHits: 8, beatdownGraceSec: 0.7, beatdownHoldSec: 1.2,

  // Impact
  hitstopScale: 1, koHitstop: 1, knockDrag: 7, launchGravity: 0.8, downTimeSec: 1.5, getupTimeSec: 0.75,
  crashSpeedMps: 14, crashDamage: 8,
  tossTimeSec: 0.52, tossHeightM: 0.4, tossScale: 1, tossCapM: 4, tossSlide: 0.3, duelLaunch: 9, airToss: 1.5, bowlOverM: 1.5, corpseTimeSec: 40,

  // Energy
  kiRegenPerSec: 3, chargeRatePerSec: 40, beamHoldSec: 0.28, beamClashPush: 0.025, beamClashHoldPerSec: 0.27, beamClashAiPerSec: 0.2,

  // Crowd director
  meleeTokens: 2, rangedTokens: 1, attackGapSec: 2.5, attackGapVarSec: 2.4, pairChance: 0.3, idlePressure: 0.6,
  ringMinM: 2.6, ringMaxM: 4.6, ringSlackM: 0.8, ringSpacingM: 1.7, shuffleSpeedMps: 1.3, shuffleEverySec: 4,
  engageRangeM: 6.5, approachSpeedMps: 7.5, crowdAirSpreadM: 2,
  ringRadiusM: 6.5, ringHeightM: 4, ringSpin: 0.3,
  offscreenDelaySec: 0.4, lowHpRelief: 1, firstAttackDelaySec: 1.8, maxAlive: 10, spawnGapSec: 0.2, waveGapSec: 2.5,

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
  rhythm: { chainGapSec: 0 },
  vaults: { vaultTimeSec: 0 },
  beatdowns: { beatdownHits: 0 },
  bowling: { bowlOverM: 0 },
  pairAttacks: { pairChance: 0 },
  variety: { moveMemory: 0 },
};

export const FEEL = {
  on: {
    shake: true, flash: true, slowmo: true, fovKick: true, speedLines: true, cinematic: true, hitSparks: true,
    trails: true, afterimages: true, lookAt: true, secondary: true, ducking: true, haptics: true, dynRes: true,
    radialBlur: true, shockwaves: true, captions: true, offscreen: true,
    keyed: true, contactIK: true, camSwing: true, camPush: true, camClear: true,
  },
  // Input
  stickDeadzone: 0.18, stickCurve: 1.5, mouseLookRadPerPx: 0.0032, touchLookRadPerPx: 0.006, padLookRadPerSec: 2.8,
  maxCatchUpSteps: 5, interp: true,

  // Brawl camera: about 6 m back, looking down 20 degrees, the hero centred
  // a little below the middle and filling a third of the frame.
  camDistM: 4.9, camAirDistM: 6.4, camPitchDeg: 20, camAirPitchDeg: 14, camHeightM: 0.75, camShoulderM: 0,
  camFollowK: 9, camDeadM: 0.35, camMaxLagM: 1.0, camTurnK: 5, camZoomK: 3,
  camFovDeg: 50, camFovBoostDeg: 14, camFovK: 4, camPitchMinDeg: -70, camPitchMaxDeg: 75, camManualHoldSec: 1.6,
  camFrameWeight: 0.15, camMaxPullM: 6, camDuelSideM: 1.6, camDuelDistM: 4.8, camGroundClearM: 0.6, camLookaheadM: 1.2,
  camCrowdPullM: 0.05, camCrowdMaxM: 0.4,
  camSwingMinM: 2.2, camSwingShare: 0.45, camSwingMaxDeg: 70, camSwingK: 3.2, camSwingCoolSec: 0.9, camVaultSwingDeg: 45,
  camPushTakedown: 0.7, camPushBeatdown: 0.78, camPushEnder: 0.68, camPushPitchDeg: 12, camPushK: 4, camPushTurnK: 5, camPushSideDeg: 85,
  camClearM: 2.2,
  camLookTakeRad: 0.08, camLookGroundMinDeg: -55, camLookGroundMaxDeg: -4, mouseLookMaxPx: 400,
  cineBlendK: 6, cineFinisherDistM: 4.5, cineOrbitRadPerSec: 0.7,
  finalLeadSec: 0.22, finalDistM: 2.6, finalHeightM: -0.3, finalRollDeg: 16, finalOrbitRadPerSec: 0.6, finalFovDeg: 48,

  // Impact. Weight comes from held poses and bodies hitting the floor, so
  // ordinary blows barely move the camera.
  traumaHit: 0.05, traumaHeavy: 0.2, traumaKo: 0.2, traumaThud: 0.12, traumaBlast: 0.4, traumaHurt: 0.4, traumaDecayPerSec: 1.8,
  shakeMaxM: 0.3, shakeMaxDeg: 1.4, shakeFreqHz: 22, fovKickDeg: 2.5, fovKickDecay: 8,
  slowmoScale: 0.3, slowmoFinalSec: 2.6, slowmoFinalScale: 0.33, slowmoPerfectSec: 0, flashMaxPerSec: 3, hitFlash: 0.5,
  sparksLight: 6, sparksHeavy: 14, sparkLifeSec: 0.25, ringLifeSec: 0.22, impactSize: 0.8,

  // Animation
  blendSec: 0.12, blendFastSec: 0.07, leanDeg: 55, leanK: 6, bankDeg: 30, hoverBobM: 0.08, hoverBobHz: 0.6,
  lookMaxDeg: 60, tailStiffness: 0.12, clothStiffness: 0.2, contactHoldSec: 0.15, settleHoldSec: 0.5, contactReachM: 0.4, reactBlendSec: 0.06,

  // Effects
  trailLifeSec: 0.45, trailMinSpeedMps: 22, afterimageGapSec: 0.05, dustRate: 30, maxParticles: 6000, streakLifeSec: 0.22,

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
