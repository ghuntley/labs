// Every number that shapes how the night feels. Units are in the names.
export const T = {
  stepSec: 1 / 60,
  maxFrameSec: 0.1,

  // Clock: 02:00 to 06:00.
  nightSec: 390,
  startHour: 2,
  endHour: 6,

  // Switches for individual feel patterns.
  feel: {
    inputBuffer: true, aimAssist: true, firstShotMisses: true, mercy: true,
    lastSliver: true, coyote: true, hitStop: true, ducking: true,
  },

  // Response
  inputBufferSec: 0.22,
  tapLatchMs: 350,          // a tap this short carries a held action through by itself
  tapPumpSec: 6,            // how long one tap keeps the pump going
  turnSec: 0.32,            // time to swing between facings
  mountSec: 0.38,           // climbing onto the fire step
  dropSec: 0.2,             // dropping off it is quicker
  coverCoyoteSec: 0.15,     // a drop this late still counts as cover
  refusalGapSec: 0.35,

  // The young soldier
  healthMax: 100,
  healthRegenPerSec: 0.15,
  healthRegenCap: 60,
  mercySec: 1.2,
  lastSliverBelow: 25,      // below this, blows land lighter
  lastSliverScale: 0.6,
  windedBelow: 35,

  // Rifle
  magSize: 5,
  startLoaded: 5,
  startSpare: 5,
  boltSec: 1.05,
  boltShakySec: 0.5,        // extra at zero nerve
  reloadSec: 2.3,
  misfireClearSec: 0.7,
  storesRounds: 6,
  storesSearchSec: 3.0,
  hitRadiusM: 0.6,         // generous body radius at the target
  hitRadiusPerM: 0.008,
  nearMissM: 3,
  spreadBaseRad: 0.002,
  spreadFearRad: 0.016,
  spreadMaskRad: 0.006,
  spreadRainRad: 0.003,
  assistConeRad: 0.045,
  assistPull: 0.6,

  // Flares
  startFlares: 3,
  flareRiseSec: 1.1,
  flareBurnSec: 11,
  flareRadiusM: 48,
  flareCooldownSec: 2,

  // Water. 0 is a wet floor, 1 is waist deep and over the dugout sill.
  waterStart: 0.38,
  waterRainPerSec: 0.0021,
  waterBreachPerSec: 0.004,
  pumpPerSec: 0.03,
  pumpStrokeSec: 0.75,
  waterOfficer: 0.55,
  waterStores: 0.68,
  waterDeep: 0.8,
  breachFixSec: 3.5,
  soakMisfireMax: 0.3,

  // Morale of the post, 0..100
  moraleStart: 55,
  moraleFloorDrainPerSec: 0.11,
  moraleRainPerSec: 0.08,
  moraleWaterPerSec: 0.22,
  moraleMaskPerSec: 0.22,
  moraleVoicePerSec: 0.14,
  moraleOfficerDeadPerSec: 0.12,
  steadySec: 2.2,
  steadyGain: 8,
  steadyCooldownSec: 32,
  steadyRepeatScale: 0.8,
  shakenBelow: 38,
  breakBelow: 20,
  boltAfterSec: 9,
  boltWindowSec: 12,
  collapseSec: 10,
  trustStart: 0.55,         // how far the older men heed a boy
  trustPerDeed: 0.07,

  // Officer
  officerStart: 62,
  officerDrainPerSec: 0.06,
  officerBleedPerSec: 0.8,
  officerWaterPerSec: 0.25,
  officerGasPerSec: 2.2,
  pressSec: 3.0,            // holding the wound closed slows a bleed for a while
  pressHoldSec: 30,
  pressScale: 0.25,
  dressSec: 2.6,
  dressGain: 16,
  startDressings: 2,
  selfDressGain: 40,
  listenSec: 1.6,
  talkCooldownSec: 35,
  talkMorale: 4,

  // Gas
  maskOnSec: 0.7,
  maskOffSec: 0.45,
  gasWarnSec: 9,
  gasRiseSec: 5,
  gasHoldSec: 20,
  gasClearSec: 9,
  gasDamagePerSec: 5.5,
  whiffSec: 12,
  fitMaskSec: 1.5,
  maskWorkScale: 0.75,

  // Shelling
  shellWarnSec: 1.7,
  shellNearM: 7,
  shellHitUp: 34,
  shellHitDown: 4,
  shellMorale: 5,
  dazeSec: 2.5,

  // Exposure on the fire step
  exposeSafeSec: 11,
  exposeLitScale: 1.6,
  exposeShotSec: 3.5,
  exposeCoolPerSec: 1.5,
  sniperWarnSec: 0.9,
  sniperDamage: 24,

  // Raiders
  raidCrawlMps: 2.0,
  raidRushMps: 4.0,
  raidRushSec: 2.2,
  raidPauseSec: 2.6,
  raidClimbSec: 2.8,
  struggleHits: 3,
  struggleWindowSec: 4,
  struggleDamage: 18,
  struggleFailDamage: 30,
  bombDamage: 26,
  bombFuseSec: 2.4,
  resolveHit: 0.34,
  resolveNear: 0.1,
  resolveFlare: 0.25,
  comradeFireSec: 9,
  comradeHitChance: 0.22,
  overrunCount: 3,

  // Seeing and hearing
  sightDarkM: 20,
  sightRainLossM: 9,
  sightLitM: 75,
  sightMoveBonusM: 9,

  // The voice
  listenSecPerClue: 5,
  voiceCallGapSec: 9,
  voiceLifeSec: 105,
  challengeGapSec: 3,
  crawlMps: 1.9,
  dragMps: 1.35,
  reachSec: 2.0,
  outFlareGapSec: 9,
  outFlareWarnSec: 1.3,
  outFlareBurnSec: 4.5,
  outSeenSec: 0.7,          // moving this long under a flare draws fire
  outFireDamage: 20,
  comeInMps: 0.9,

  // Neighbours
  aidRounds: 3,
  aidGapSec: 20,
  coverResolve: 0.25,
  wordMorale: 3,
  wordGapSec: 30,

  // Camera and effects
  fovDeg: 62,
  stepZoom: 0.86,           // field of view narrows on the fire step
  lookYawRad: 0.75,
  lookPitchRad: 0.3,
  camFollowK: 9,
  shakeDecayPerSec: 1.4,
  shakeMaxRad: 0.035,
  traumaShot: 0.35,
  traumaShell: 0.8,
  traumaHurt: 0.5,
  hitStopSec: 0.05,
  swayRad: 0.004,
  swayFearRad: 0.014,
  endDelaySec: 5,
};
T.minuteSec = T.nightSec / ((T.endHour - T.startHour) * 60);
