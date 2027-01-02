// Every feel and balance number in one place. Units are in the names.
export const T = {
  stepSec: 1 / 60,
  maxCatchUpSteps: 5,

  // movement
  runSpeedMps: 5.6,
  walkSpeedMps: 3.4,
  sneakSpeedMps: 2.6,
  accelSec: 0.09,
  stopSec: 0.07,
  turnBoost: 2,
  bodyRadiusM: 0.38,
  hurtRadiusM: 0.3,

  // input forgiveness
  bufferMs: 220,
  stickDeadzone: 0.18,
  stickCurve: 1.6,

  // player
  hpMax: 100,
  willMax: 100,
  willRegenPerSec: 4,
  mercyMs: 500,
  lastStandFrac: 0.25, // one hit can't kill from above this
  lowHpArmor: 0.7,

  // melee
  combo: [
    { dmg: 14, leadMs: 80, durMs: 340, cancelMs: 240, reachM: 2.5, arcDeg: 130, push: 3, stopMs: 45 },
    { dmg: 16, leadMs: 90, durMs: 360, cancelMs: 260, reachM: 2.5, arcDeg: 140, push: 3, stopMs: 50 },
    { dmg: 28, leadMs: 130, durMs: 540, cancelMs: 400, reachM: 3.0, arcDeg: 200, push: 8, stopMs: 95 },
  ],
  comboResetMs: 450,
  magnetRangeM: 4.2,
  magnetConeDeg: 75,
  lungeMaxM: 2.4,
  deflectWindowMs: 200,
  willPerHit: 3,

  // pistol
  shotDmg: 11,
  shotCooldownMs: 300,
  shotRangeM: 22,
  magSize: 8,
  reloadMs: 1100,
  aimConeDeg: 28,

  // dodge
  dodgeMs: 300,
  dodgeSpeedMps: 13,
  dodgeIFramesMs: 280,
  dodgeCooldownMs: 380,
  perfectDodgeMs: 200,
  perfectWill: 15,
  riposteMs: 1500, // after a perfect dodge the next blows land harder
  ripostePow: 1.6,
  slowMoScale: 0.3,
  slowMoMs: 450,

  // psychic
  willCost: 35,
  willDmg: 14,
  willRangeM: 9,
  willArcDeg: 110,
  willStunMs: 2200,
  willCooldownMs: 1500,
  staffChain: 3,
  staffChainDmg: 16,
  sightMs: 4000,
  sightRangeM: 30,

  // forbidden power
  forbidDmg: 70,
  forbidRadiusM: 7,
  forbidHeal: 20,
  forbidCooldownMs: 9000,
  forbidWindMs: 250,
  forbidRad: 1.5,
  forbidRadCapPerBeat: 4.5,
  perilPerUse: 45,
  perilDecayPerSec: 1.2, // three uses in quick succession overreach
  backlashDmg: 18,
  summonMs: 9000,

  // foes
  meleeTokens: 3,
  rangedTokens: 3,
  foeWindMinMs: 450,
  foeHp: 1.7,
  foeDmg: 1.35,
  gruntDmg: 1.4, // ordinary foes press harder once the player has found their feet
  gruntHp: 1.15,
  mortalDmg: 0.8, // damage taken by heroes without psychic powers
  gruntPoiseSec: 2, // how long a staggered foe shrugs off further staggers
  killHeal: 2,
  foeCd: 0.7,
  reinforce: 0.6, // extra foes per authored foe
  firstShotGraceMs: 1200,
  offscreenHoldM: 20,
  boltSpeedMps: 20,
  waveGapMs: 1200,
  titanFallMs: 2200, // hold the scene while a slain Titan topples
  surviveSec: 30,
  surviveDmg: 0.8, // holding out should be tense, not hopeless
  allyDmg: 7,
  allyCooldownMs: 1300,

  // feedback
  killStopMs: 90,
  traumaDecayPerSec: 1.6,
  shakeMaxM: 0.35,
  hitFlashMs: 120,

  // camera
  camDistM: 8.5,
  camPitchDeg: 30,
  camFovDeg: 50,
  camFollowK: 7,
  camLookAheadM: 1.2,
  camCombatZoomM: 2.5,
  camTitanDistM: 15, // how far behind the hero the camera stands before a Titan
  camTitanFovDeg: 60,
  dofFarStartM: 16, // in play, everything this far beyond the subject stays sharp
  dofFarRadius: 0.0022, // widest blur of the far background, as a share of screen height

  // investigation
  interactRangeM: 2.4,
  clueScore: 100,
  hiddenScore: 200,
  hintAfterSec: 25,
  deduceScore: 250,
  deducePenalty: 80,

  // interrogation
  probeTension: 30,
  probeCalm: 35,
  probeFocusMs: 1100,
  probeFocusWindow: 0.22,
  probePerfectWindow: 0.08,

  // stealth
  sightRangeGuardM: 9,
  sightConeDeg: 70,
  detectPerSec: 1.3,
  detectDecayPerSec: 0.5,
  distractMs: 4000,

  // pursuit
  runLengthM: 120,
  runHazardDmg: 10,
  chaseGapM: 14,
  driveSpeedMps: 34,
  driveLengthM: 900,
  flySpeedMps: 70,
  flyLengthM: 1800,
  laneHalfM: 9,

  // rites
  riteZone: 0.2,
  riteFillPerSec: 0.55,
  riteDriftPerSec: 0.9,
  riteSeqLen: 4,
  riteBeatMs: 900,
  riteWindowMs: 230,
  ritePerfectMs: 80,

  // conviction
  radStart: 12,
  radChoice: 6,
  radProbe: 2,
  trustChoice: 5,
  puritanBelow: 35,
  radicalAbove: 62,

  // voices
  voiceGapMs: 320, // between clips played back to back
  voiceAdvanceMs: 550, // breath after a spoken line before the next
  voiceClueAdvanceMs: 1400, // the same after examining evidence
  voiceLeadMs: 120, // lets the interface sound clear first
  voiceLoadWaitMs: 2500, // longest a chapter waits for its voices
  voiceDuck: 0.45, // music level under speech
  voiceRiteHoldSec: 5, // longest a sealed rite waits for its line

  // co-op
  sanctionPow: 1.4,
  sendHz: 8,
  retryMs: 1500,
  retryMaxMs: 20000,

  // scoring
  killScore: 50,
  bossScore: 500,
  beatScore: 150,
  deathPenalty: 100,

  difficulty: {
    story: { dmg: 0.5, hp: 0.75, wind: 1.25, tokens: -1 },
    normal: { dmg: 1, hp: 1, wind: 1, tokens: 0 },
    hard: { dmg: 1.4, hp: 1.3, wind: 0.85, tokens: 1 },
  },

  // switches for comparing feel
  on: { hitStop: true, slowMo: true, magnet: true, buffer: true, lastStand: true, tokens: true, aimAssist: true, grace: true },
};
