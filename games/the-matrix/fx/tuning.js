// Every feel and budget number for effects and cosmetic physics. Units are in the names.
// Counts and budgets are for the `high` tier and scale with R.q.particles / R.q.debris.
export const TUNE = {
  // switches
  enable: { particles: true, debris: true, decals: true, distortion: true, lights: true, soft: true, chipping: true, shells: true, blood: true, screen: true },

  // budgets at high tier
  maxVolumeParticles: 1400,
  maxSprites: 5000,
  maxDistortions: 900,
  maxDebris: 700,
  maxShells: 500,
  maxShards: 500,
  maxBodies: 160,
  maxDecals: 260,
  maxBullets: 96,
  maxFlashesPerFrame: 3,
  maxLocalLights: 6,
  maxEventsPerFrame: 160,
  cullDistanceM: 160,

  // physics
  gravityMps2: 9.81,
  physicsStepSec: 1 / 60,
  physicsMaxSteps: 3,
  bodySleepSpeedMps: 0.12,
  bodySleepSec: 0.6,
  debrisLifeSec: 40,
  debrisFadeSec: 1.5,
  shellLifeSec: 30,
  shardLifeSec: 25,
  decalFadeInSec: 0.04,

  // light and exposure
  emissiveGain: 1,
  lightGain: 1,
  ambientFloor: 0.05,
  flashMinGapSec: 0.05,
  strobeMaxHz: 3,
  screenFlashMax: 0.55,

  // guns
  muzzleFlashSec: 0.055,
  muzzleSizeM: 0.26,
  muzzleLight: 10,
  muzzleLightRangeM: 9,
  muzzleSmoke: 2,
  tracerSpeedMps: 320,
  tracerLengthM: 5,
  tracerWidthM: 0.018,
  shellSpeedMps: 2.6,

  // bullet time
  bulletLengthM: 0.05,          // drawn larger than life so rounds read on screen
  bulletMinPixels: 2.5,
  trailLengthM: 7,
  trailRadiusM: 0.075,
  trailSpacingM: 0.085,
  trailRefract: 1.0,
  trailLingerSec: 0.25,
  trailSlowBelow: 0.75,         // time scale under which trails appear
  trailSlowSpeedMps: 25,        // or when a round moves slower than this in real time
  frozenRingSec: 1.6,
  frozenRingRadiusM: 0.9,
  dropDelaySec: 0.25,

  // impacts
  impactSparks: 14,
  impactChips: 9,
  impactDust: 4,
  holeSizeM: 0.11,
  chipEvery: 3,                 // impacts on one breakable before a chunk breaks off
  bloodDrops: 14,
  bloodDecalChance: 0.6,

  // melee
  hitSec: 0.22,
  hitHeavySec: 0.4,

  // explosions
  explosionRadiusM: 3.2,
  crashScale: 3.5,              // default size of a 'crash' explosion
  explosionLight: 70,
  explosionLightSec: 1.4,
  explosionSmokeSec: 5,
  explosionForceMps: 14,

  // weather
  rainDrops: 9000,
  rainBoxM: 18,
  rainSpeedMps: 11,
  rainSplashes: 500,
  dustMotes: 500,

  // signature
  morphSec: 1.3,
  jackSec: 1.4,
  glitchSec: 0.7,
  empSec: 3.2,
  empRadiusM: 60,
  lightBurstSec: 2.6,
  shatterBodySec: 1.6,
  sonicBoomSec: 1.6,
  shockwaveSec: 0.8,
  shockwaveRadiusM: 4.5,
  codeColor: [0.03, 1.0, 0.36],
  fireGain: 1,

  // soft bodies
  ropeIterations: 12,
  clothIterations: 6,
  clothMaxCells: 28,
};
