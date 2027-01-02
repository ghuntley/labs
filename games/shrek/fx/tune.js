// Feel and budget for effects and cosmetic physics.
export const TUNE = {
  on: { particles: true, lights: true, flashes: true, decals: true, haze: true, soft: true, debris: true, footsteps: true, bodyFx: true, heldFlames: true, cloth: true, sorting: true },

  maxParticles: [400, 1200, 2500, 5000, 8000],
  maxDebris: [8, 24, 48, 90, 140],
  maxDecals: [0, 8, 16, 32, 48],
  decalLifeSec: 20,
  cullM: 120,

  // impact
  hitSec: .28, hitCount: 12, hitBigCount: 22, flashSec: .12, flashMaxPerSec: 3,
  starsSec: 2.2, stepEveryM: 1.1, stepMinSpeed: 3.2,

  // fire
  fireGlow: 3.2, dragonSpeedMps: 26, dragonRangeM: 22, dragonSpread: .16, burstSec: .9,
  lightCandle: 2, lightTorch: 12, lightCampfire: 30, lightHearth: 22, lightFire: 20, lightDragon: 160,

  // lava
  lavaGlow: 2.2, lavaCrust: .35,

  // magic
  transformSec: 2.6, magicGlow: 3,

  // physics
  stepSec: 1 / 60, maxSteps: 4, gravity: 9.8,
  debrisLifeSec: 6, debrisShrinkSec: .6, sleepSpeed: .25, sleepSec: .5,
  ropeIters: 8, clothIters: 4, clothWind: 2.2, clothDrag: .6,

  // bridge
  bridgeSagPerLoad: .012, bridgeSwayHz: .7, bridgeSwayDamp: 1.2, bridgeBurnMps: 2.2, bridgeBurnSec: 5, bridgeMaxDipM: .12,
};
