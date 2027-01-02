// Feel tuning for the core engine. Combat keeps its own values in combat/tuning.js.
export const T = {
  stepSec: 1 / 60,
  maxStepsPerFrame: 4,
  gravity: 18,
  walkSpeed: 1.6, jogSpeed: 3.6, runSpeed: 5.6, sprintSpeed: 8, crouchSpeed: 1.5,
  accelSec: 0.12, decelSec: 0.1, turnRate: 14,
  jumpHeightM: 1.1, jumpApexSec: 0.36, fallGravityMul: 1.5, coyoteMs: 100, jumpBufferMs: 120,
  stepUpM: 0.4, actorRadiusM: 0.3,
  interactRadiusM: 2.0, gotoRadiusM: 1.5,
  camDistM: 3.4, camHeightM: 1.55, camShoulderM: 0.45, camFov: 55, camFollowK: 14, camSens: 0.0026, camMinPitch: -1.1, camMaxPitch: 0.9,
  shakeDecay: 1.6, shakeMaxM: 0.12, shakeMaxRad: 0.03,
  lineCharsPerSec: 15, lineMinSec: 1.4, linePadSec: 0.35, lineGapSec: 0.25,
  qteWindowSec: 1.6, qtePerfectSec: 0.25,
  hintAfterSec: 45, hintCarrySec: 0.5,
  skipHoldSec: 0.6,
  slowEaseK: 10,
  subMinSec: 1.3, subReadCps: 18, subLingerSec: 0.3,
  captionSec: 2.6, captionGapSec: 6, captionRangeM: 40,
  // shared broadcast
  linkShareFrac: 0.6, linkRescueFrac: 0.5, linkSurgeHealFrac: 0.5, linkSurgeDmgMul: 1.5, linkSurgeTakenMul: 0.6,
  // live sparring
  sparHitScale: 1.8, sparMinHit: 6, sparGraceSec: 0.22, sparMemorySec: 0.5, sparGuardSec: 0.6,
  sparChipFrac: 0.15, sparChipHeavyFrac: 0.4, sparGuardCost: 12, sparGuardHeavyCost: 32, sparGuardMax: 100,
  sparStunSec: 0.18, sparStunHeavySec: 0.45, sparBreakSec: 0.8, sparChainMax: 3, sparChainResetSec: 1.2, sparMercySec: 0.8, sparPoiseSec: 0.3,
  sparReachM: 4.5, sparBotRestSec: 2.5,
  // siege
  siegeAlive: 6, siegeAlivePerPeer: 2, siegeStaggerSec: 0.6, siegeSpawnM: 14, siegeArenaM: 20,
  siegeHealFrac: 0.35, siegeDropEvery: 3, siegeReviveSec: 2.5, siegeReviveM: 2.6, siegeReviveFrac: 0.6, siegeSelfReviveSec: 20,
  siegeStrayM: 45, siegeBossHpPerPeer: 0.5,
};
