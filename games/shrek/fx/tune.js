// Feel and budget for effects and cosmetic physics.
export const TUNE = {
  on: { particles: true, lights: true, flashes: true, decals: true, haze: true, soft: true, debris: true, footsteps: true, bodyFx: true, heldFlames: true, cloth: true, sorting: true, clear: true },

  maxParticles: [400, 1200, 2500, 5000, 8000],
  maxDebris: [8, 24, 48, 90, 140],
  maxDecals: [0, 8, 16, 32, 48],
  decalLifeSec: 20,
  cullM: 120,

  // impact
  hitSec: .28, hitCount: 12, hitBigCount: 22, flashSec: .12, flashMaxPerSec: 3,
  starsSec: 2.2, stepEveryM: 1.1, stepMinSpeed: 3.2,

  // fire
  fireGlow: 1, dragonSpeedMps: 32, dragonRangeM: 22, dragonSpread: .13, burstSec: .9,
  dragonMouthM: .35, dragonWidthM: 1.5, dragonSplashM: 1.9, dragonSplashSec: .6, dragonRate: 80,
  // scale of a fire burst, and what is left of one landing where a jet already burns
  fireBurstK: .75, fireBurstOnJet: .5, fireBurstPlayK: .8,
  // big flames thin out in front of the hero during play and close to the lens
  clearRadius: .75, clearKeep: .12, clearFireKeep: .25, clearNearM: [1.5, 5], clearFadePerSec: 6,
  lightCandle: 2, lightTorch: 12, lightCampfire: 30, lightHearth: 22, lightFire: 20, lightDragon: 70,

  // lava
  lavaGlow: 1, lavaCrust: .3,

  // magic
  transformSec: 2.6, magicGlow: 1.2,
  magicGrandScale: 2, magicGrandM: 9, magicGrandRiseSec: 1.8, magicGrandSec: 5, magicWaveM: 22, magicWaveSec: 2.4,

  // physics
  stepSec: 1 / 60, maxSteps: 4, gravity: 9.8,
  debrisLifeSec: 6, debrisShrinkSec: .6, sleepSpeed: .25, sleepSec: .5,
  ropeIters: 8, clothIters: 4, clothWind: 2.2, clothDrag: .6,

  // bridge
  bridgeSagPerLoad: .012, bridgeSwayHz: .7, bridgeSwayDamp: 1.2, bridgeBurnMps: 2.2, bridgeBurnSec: 5, bridgeMaxDipM: .12,
};
