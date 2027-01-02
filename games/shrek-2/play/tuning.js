// Gameplay feel values. Distances are for a human-sized body and scale with the hero.
export const PLAY = {
  // on foot
  accelSec: 0.1, stopSec: 0.07, reverseMul: 2, turnRadps: 16, airControl: 0.75, carryDecaySec: 0.8,
  jogMps: 4.6, fightMps: 5.6, runMps: 6.4, sprintMps: 8.5, sneakMps: 2.3, strollMps: 2.1, carryMul: 0.8,
  stickCurve: 1.3,
  jumpHeightM: 1.3, jumpApexSec: 0.36, fallGravityMul: 1.6, jumpCutMul: 0.5, apexHangMul: 0.6, maxFallMps: 30,
  coyoteMs: 110, jumpBufferMs: 130, doubleJumpMul: 0.9, ledgeCatchFrac: 0.35, climbMps: 2.6, hardLandMps: 13,
  flyMps: 7,
  // dodge and slide
  dodgeMps: 12, dodgeSec: 0.26, dodgeCooldownSec: 0.3, dodgeInvSec: 0.36, perfectDodgeSec: 0.3, slideSec: 0.6, slideMps: 11,
  // riding
  rideMps: 11, rideBoostMps: 17, rideTurnRadps: 2.6, rideAccelSec: 0.9, rideBrakeSec: 0.6, mountWalkMps: 7.5,
  rideLaneM: 5, rideSteerMps: 9, rideAssist: 1.6, rideBumpSlow: 0.45, rideBumpSec: 0.7, rideJumpM: 1.8, rideStaminaSec: 4, rideRefillSec: 5,
  // camera
  camFightDistMul: 1.35, camFightPull: 1.4, camIndoorDistM: 3.4, camSpeedFovDeg: 9, camRecentreRate: 1.6,

  // brawling
  bufferMs: 220, comboResetSec: 0.7, magnetM: 4.5, lungeMaxM: 3, reachM: 1.5, hitArcRad: 1.5,
  hitStopSec: 0.045, heavyStopSec: 0.09, koStopSec: 0.11, flashSec: 0.08, knockDecay: 9,
  mercySec: 0.9, hurtStunSec: 0.25, lastSliver: 0.25, regenDelaySec: 6, regenPerSec: 5, regenCap: 0.4,
  specialCooldownSec: 7, specialPerHitSec: 0.35, counterWindowSec: 1.2, counterMul: 2, perfectSlow: 0.3, perfectSlowSec: 0.5,
  finalSlow: 0.3, finalSlowSec: 0.6, grabHoldSec: 3, throwMps: 16, throwDmg: 35,
  comboFadeSec: 3, waveGapSec: 1.2, maxBodies: 8, dropChance: 0.18, dropHeal: 20,
  // foes
  foeWindupSec: 0.6, foeGapSec: [1.0, 2.2], foeMps: 3.6, foeCircleM: 3.6, foeStunSec: 0.35, foeDownSec: 1.3, foeRecoverSec: 0.6,
  maxAttackers: [1, 2, 3], maxShooters: [1, 1, 2], offscreenGraceSec: 0.6, shotMps: 16, allyDmgMul: 0.6, allyGapSec: [1.2, 2.2],
  bossPhaseAt: [0.66, 0.33], bossStaggerHits: 14, bossStaggerSec: 2.2, flinchLimit: 3, steadySec: 2.5, foeDmgMul: 1.4,
  // per difficulty: story, adventure, heroic
  damageTaken: [0.35, 1, 1.5], damageDealt: [1.3, 1, 0.85], foeGapMul: [1.5, 1, 0.8], windupMul: [1.3, 1, 0.85],
  botAssistSec: 12, botGiveUpSec: 25,

  // challenges
  leniency: [1.5, 1, 0.85],
  chaseCatchM: 2.5, chaseRubber: 0.25, escapeCatchM: 1.3, escapeGraceSec: 1.5, escapeStrikes: [99, 2, 1],
  sneakRangeM: 8, sneakFovRad: 1.3, sneakFillPerSec: 1.1, sneakDrainPerSec: 0.45, sneakCrouchMul: 0.65, sneakNearM: 1.6,
  rhythmPerfectSec: 0.09, rhythmGoodSec: 0.18, rhythmLeadSec: 1.6, rhythmPass: [0, 0.4, 0.6],
  tugPerPress: 0.05, tugHoldPerSec: 0.24, tugPullPerSec: 0.1, tugMercySec: 12,
  aimRadius: 0.085, aimAssist: 0.5, aimCoolSec: 0.35, aimFlightSec: 0.45,
  balanceBand: 0.2, balanceDrift: 0.3, balanceSteer: 0.9,
  dodgeWarnSec: 1.1, dodgeRadiusM: 2, dodgeGapSec: 1.1, dodgeLives: [99, 4, 3],
  keepawayWindowSec: 1.8, crankPerTurn: 0.16, mixWindow: 0.16, searchlightM: 3,
};
