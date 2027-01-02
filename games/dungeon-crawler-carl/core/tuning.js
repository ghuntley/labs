// Every feel and pacing number in one place. Units are in the names.
export const T = {
  simHz: 60,
  maxCatchUpSteps: 5,

  // movement
  runSpeedMps: 6.4,
  sneakSpeedMps: 3.2,
  catSpeedMps: 7.5,
  dragSpeedMps: 2.6,
  carrySpeedMps: 5.6,
  accelS: 0.08,
  stopS: 0.06,
  turnAccelFactor: 2,
  faceRateRadS: 16,
  bodyRadiusM: 0.4,
  hurtRadiusM: 0.3,
  reachM: 2.6,
  arriveM: 2.2,

  // dodge roll
  rollDistM: 4.6,
  rollS: 0.36,
  rollInvulnS: 0.32,
  rollCooldownS: 0.55,
  rollCarry: 0.45,
  perfectDodgeMs: 300,

  // melee
  bufferMs: 220,
  comboResetS: 0.7,
  lightS: 0.34,
  lightHitAt: 0.3,
  lightCancelAt: 0.62,
  heavyS: 0.62,
  heavyHitAt: 0.42,
  stompS: 0.6,
  stompHitAt: 0.5,
  meleeReachM: 2.3,
  meleeArcDeg: 130,
  magnetM: 4.2,
  magnetConeDeg: 75,
  lungeMaxM: 2.2,
  stompRadiusM: 2.8,
  heavyCooldownS: 1.6,
  stompCooldownS: 3.5,

  // input
  stickDeadZone: 0.18,
  stickCurve: 1.5,
  clickSlopPx: 7,
  mouseRadPerPx: 0.0055,
  touchRadPerPx: 0.008,
  keyTurnRadS: 2.6,
  refuseGapMs: 400,

  // camera
  camDistM: 5.6,
  camMinM: 2.6,
  camMaxM: 10,
  camPitch: 0.3,
  camFollowK: 12,
  camHeightM: 1.6,
  camFovDeg: 58,
  camAutoFollowK: 1.6,
  camThreatWeight: 0.15,
  camFovKickDeg: 8,
  camShoulderM: 0.5,

  // impact
  hitStopLightMs: 45,
  hitStopHeavyMs: 90,
  hitStopKillMs: 110,
  hitFlashMs: 90,
  shakeDecayPerS: 1.6,
  shakeMaxM: 0.3,
  shakeMaxDeg: 1.4,
  knockbackMps: 6,
  corpseCarry: 1.6, // killing blows throw the body this much harder
  blastThrowMps: 9,
  blastTossM: 0.9,
  blastTossS: 0.55,
  slowMoScale: 0.3,
  slowMoS: 0.8,
  corpseS: 12,
  maxCorpses: 10,

  // combat rules
  critMult: 1.75,
  variancePct: 8,
  mercyS: 0.3,
  telegraphGraceM: 0.25,
  lastSliverPct: 15,
  lastSliverArmor: 0.6,
  potionCooldownS: 12,
  healCooldownS: 14,
  maxAttackers: 2,
  maxShooters: 2,
  spawnGraceS: 0.6,
  foeWindupS: 0.6,
  foeRecoverS: 0.9,
  foeHp: 1.3,
  foeDmg: 1.1,
  bossHp: 1.25,
  bossDmg: 0.9,
  cleaveMult: 0.6, // share of a punch that lands on everyone but the nearest target
  maxAlive: 8,
  spawnGapS: 0.3,
  waveOverlap: 1, // the next wave arrives once this few are left standing
  donutPower: 1,
  allyPower: 0.6,
  slingGroundGapS: 6, // a downed flyer cannot be knocked down again sooner than this
  assistAi: 0.06, // share of a fellow crawler's damage that lands in your fight
  assistLive: 0.25,
  weakMult: 1.8,

  // hype and viewers
  hypePerKill: 5,
  hypePerHit: 0.8,
  hypePerDodge: 12,
  hypePerTaunt: 10,
  hypePerMulti: 8,
  hypePerChoice: 8,
  hypeDecayPerS: 1.6,
  hypeDecayDelayS: 4,
  favorS: 10,
  favorMult: 1.5,
  tauntCooldownS: 6,

  // riding
  rideSpeedMps: 20,
  rideBoostMps: 28,
  rideSteerMps: 9,
  rideHalfWidthM: 5,
  rideLookBackS: 2.4, // opening shot of whatever is chasing
  rideBlastLookS: 1.5,
  rideLookGapS: 7,
  rideFuseS: 0.6,

  // pacing
  barkGapS: 3.6,
  barkPauseS: 0.5,
  barkFightDelayS: 0.6,
  barkCueWaitS: 6, // longest a cued line waits for its moment
  barkBossSpread: 0.6, // share of a boss fight over which its lines are spread
  barkLingerS: 3.5, // longest the end of a won fight waits on a line still being spoken

  typeCharsPerS: 70,
  readCharsPerS: 18,
  autoGapS: 0.45,
  autoReadBaseS: 1.2,
  voiceWaitS: 2.5,
  voiceYieldS: 5,
  introVoiceMaxS: 11,
  beatGapS: 0.5,
  craftSteps: 4,
  craftWindow: 0.3,
  craftPerfect: 0.09,
  craftSweepS: 1.1,
  introS: 2.6,
  chaserRevealS: 1.3,
  retryDelayS: 1.2,
  hintAfterS: 12,

  // interface
  barLagMs: 400,
  barDrainS: 0.35,
  combatTextS: 1.0,
  hudEdgeShare: 0.34, // share of the screen height the top or bottom stack of text may fill
  captionChars: 240, captionCharsPhone: 100, captionCharsTight: 84, // longer captions are shown a page at a time
  toastS: 4.2,
  bannerS: 3,

  // audio
  duckDb: 5,
  voiceDuckDb: 7,
  voiceSfxDuckDb: 4,
  voiceHoldS: 0.9,
  duckS: 0.4,
  pitchJitter: 0.07,
  maxVoices: 22,

  // network
  sendHz: 8,
  interpMs: 140,
  retryMs: 1500,
  retryMaxMs: 20000,
};

// Switches for individual feel patterns.
export const F = {
  buffer: true,
  hitStop: true,
  hitFlash: true,
  knockback: true,
  slowMo: true,
  magnet: true,
  mercy: true,
  lastSliver: true,
  tokens: true,
  camFollow: true,
  fovKick: true,
  hype: true,
  barkCues: true,
};

export const DIFFICULTY = {
  story: { label: 'Story', dmg: 0.5, hp: 0.75, ranked: false },
  normal: { label: 'Crawler', dmg: 1, hp: 1, ranked: true },
  hard: { label: 'Accelerated', dmg: 1.5, hp: 1.3, ranked: true },
};
