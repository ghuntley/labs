// Every number that shapes how the game feels. Units are in the names.

export const T = {
  stepHz: 60,
  maxCatchUpSteps: 6,

  // movement
  runSpeedMps: 7.2,
  sprintSpeedMps: 11.5,
  indoorSpeedMps: 5.2,
  mountSpeedMps: 22,
  giantSpeedMps: 26,
  accelTimeS: 0.09,
  stopTimeS: 0.07,
  airControl: 0.75,
  turnRatePerS: 16,
  jumpHeightM: 1.7,
  jumpApexS: 0.36,
  fallGravityMul: 1.7,
  jumpCutMul: 0.5,
  apexHangFrac: 0.15,
  apexGravityMul: 0.55,
  maxFallMps: 40,
  coyoteTimeS: 0.11,
  jumpBufferS: 0.13,
  stepUpM: 0.5,
  bodyRadiusM: 0.38,
  jetSpeedMps: 9,
  jetFuelS: 4,
  jetRefillPerS: 1.5,
  overspeedDecayPerS: 1.5,

  // dodge
  dodgeTimeS: 0.36,
  dodgeSpeedMps: 17,
  dodgeInvulnS: 0.32,
  dodgeCooldownS: 0.55,
  dodgeCost: 18,
  perfectDodgeWindowS: 0.3,
  perfectSlowS: 0.6,
  perfectSlowMul: 0.35,

  // input
  inputBufferS: 0.22,
  stickDeadzone: 0.18,
  stickCurve: 1.6,
  touchStickPx: 56,
  mouseSensRadPx: 0.0045,
  touchSensRadPx: 0.007,
  tapMaxMs: 300,
  tapClickMs: 700,
  tapSlopPx: 44,
  keyTurnRadS: 2.4,

  // melee
  strikeWindupS: 0.08,
  strikeActiveS: 0.08,
  strikeRecoverS: 0.24,
  strikeCancelS: 0.2,
  comboWindowS: 0.7,
  strikeReachM: 2.6,
  strikeArcRad: 2.2,
  magnetRangeM: 5.5,
  magnetConeRad: 1.1,
  lungeSpeedMps: 14,
  finisherMul: 1.7,
  critChance: 0.12,
  critMul: 1.8,
  knockbackMps: 7,
  knockbackDecayPerS: 10,

  // ranged
  boltSpeedMps: 48,
  boltIntervalS: 0.32,
  boltRangeM: 45,
  boltDamageMul: 0.7,
  boltCost: 4,
  aimAssistConeRad: 0.45,
  boltRadiusM: 0.6,

  // resources
  baseHp: 120,
  hpPerLevel: 14,
  baseDamage: 14,
  damagePerLevel: 2.2,
  energyMax: 100,
  energyRegenPerS: 14,
  hpRegenDelayS: 5,
  hpRegenFracPerS: 0.06,
  healFrac: 0.5,
  healCharges: 3,
  healRechargeS: 25,
  mercyInvulnS: 0.7,
  lastStandFrac: 0.15,
  lastStandMul: 0.6,
  hurtboxMul: 0.7,
  respawnS: 2.5,
  deathCreditLossFrac: 0.05,

  // enemies
  foeHpHits: 5.5, // basic strikes to fell an ordinary foe
  foeHpPerAbility: 0.12, // extra health for each ability the hero has learned beyond the first
  rainOnBossMul: 0.7, // a big body catches every meteor
  enemyDamageFrac: 0.13,
  enemyWindupS: 0.6,
  enemyRecoverS: 0.55,
  enemyAggroM: 18,
  enemyLeashM: 55,
  meleeTokens: 2,
  rangedTokens: 2,
  firstAttackDelayS: 0.8,
  enemyBoltSpeedMps: 20,
  enemyRespawnS: 45,
  telegraphS: 1.2,
  bossTelegraphS: 1.5,
  giantHazardMul: 0.65, // giants cover less ground for their size, so their danger zones shrink to match
  staggerS: 0.3,
  staggerGapS: 2.2,
  corpseS: 3,

  // impact
  hitStopLightS: 0.045,
  hitStopHeavyS: 0.1,
  hitStopKillS: 0.09,
  hitFlashS: 0.08,
  traumaLight: 0.12,
  traumaHeavy: 0.3,
  traumaHurt: 0.35,
  traumaBoom: 0.5,
  traumaDecayPerS: 1.6,
  shakeMaxM: 0.35,
  shakeMaxRad: 0.025,
  fxLightBudget: 0.16, // mean glow over the picture before large effects are dimmed
  fxSmokeBudget: 0.22,
  killSlowS: 0.5,
  killSlowMul: 0.3,

  // camera
  camDistM: 5.2,
  camMinM: 2.2,
  camMaxM: 14,
  camIndoorM: 3.6,
  camHeightM: 1.6,
  camShoulderM: 0.45,
  camFollowPerS: 14,
  camHeightPerS: 6,
  camFovDeg: 58,
  camSprintFovDeg: 8,
  camFovPerS: 4,
  camAutoFollowPerS: 1.2,
  camAutoDelayS: 1.5,
  revealS: 2.4,
  camFrameBossMul: 1.7,
  camFrameMaxMul: 3.2,
  camFramePerS: 1.6,
  camBossFollowPerS: 1.1,
  camOccluderFade: 0.3,

  // world
  interactM: 3.2,
  talkDistM: 2.1, // how far apart two people stand to talk
  giantTalkMul: 1.8, // giants need more room still
  touchDistM: { hug: 0.3, shake: 0.8, hands: 0.56 },
  touchSideM: 0.13, // sideways offset in a hug, so heads pass each other
  pickupM: 2.2,
  magnetPickupM: 6,
  arriveM: 4,
  hintAfterS: 60,
  assistAfterFails: 2,
  barkM: 9,
  crowdRadiusM: 60,
  npcCount: 14,

  // progression
  xpPerLevelBase: 100,
  xpPerLevel: 40,
  xpPerKillFrac: 0.08,
  chapterCreditBase: 150,
  chapterCreditPerLevel: 60,
  assistPerDeath: 0.85,
  assistFloor: 0.5,
  raidScore: 2500,
  sideScore: 1500,
  loreScore: 250,
  fightStartM: 16,
  ultraTimeS: 20,
  ultraCooldownS: 90,

  // interface
  barDelayS: 0.4,
  barDrainPerS: 1.5,
  toastS: 3.2,
  bannerS: 3.5,
  countUpS: 0.7,
  textCharsPerS: 70,
  autosaveS: 15,
  hudReachFrac: 0.39, // share of the screen height the top stack may fill on an upright phone
  hudUnfoldS: 1,

  // audio
  pitchJitter: 0.07,
  musicFadeS: 1.5,
  duckDb: 5,
  streakResetS: 1.2,
  voiceDuckDb: 9,
  voiceWaitS: 4,
  lineGapS: 0.45,
  readCharsPerS: 16,
  readMinS: 2.2,
  barkGapS: 14,
  barkChance: 0.35,

  // network
  sendHz: 8,
  interpDelayMs: 150,
  retryMs: 1500,
  retryMaxMs: 30000,
};

// Switches for comparing feel patterns live (?debug, RPO.FEEL).
export const FEEL = { coyote: true, buffer: true, hitStop: true, slowMo: true, magnet: true, aimAssist: true, tokens: true, lastStand: true, assist: true, shake: true, frameBoss: true };

export const DIFFICULTY = {
  story: { label: 'Story', taken: 0.45, dealt: 1.5, arcade: 0.7 },
  normal: { label: 'Gunter', taken: 1, dealt: 1, arcade: 1 },
  hard: { label: 'High Five', taken: 1.6, dealt: 0.8, arcade: 1.25 },
};

export const gravity = () => (2 * T.jumpHeightM) / (T.jumpApexS * T.jumpApexS);
export const jumpSpeed = () => (2 * T.jumpHeightM) / T.jumpApexS;
