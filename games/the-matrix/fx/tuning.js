// Every feel and budget number for effects and cosmetic physics. Units are in the names.
// Counts and budgets are for the `high` tier and scale with R.q.particles / R.q.debris.
export const TUNE = {
  // switches
  enable: { particles: true, debris: true, decals: true, distortion: true, lights: true, soft: true, chipping: true, shells: true, blood: true, screen: true, volumes: true },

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
  lowTierCountCurve: 0.75,      // exponent on R.q.particles below 1: lighter tiers keep enough particles to read
  lowTierPuffFill: 0.5,         // how much of the missing smoke density each remaining puff makes up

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
  smokeLightPerKey: 1.6,        // expected light on smoke, in multiples of the look's exposure key
  smokeKeyScale: 1.3,           // lifts the lower keys of renderers that publish R.fxLight.key
  indoorLightPull: 0.7,         // how far an estimated light level is pulled toward that
  outdoorLightPull: 0.35,
  lightGainKnee: 0.2,           // lowest gain of that pull, reached indoors at about 10x the expected light
  indoorLightGainMin: 0.005,    // indoors the gain goes on down to this, holding smoke at the brightness of the knee; 0.2 turns that off
  smokeLocalMax: 1.2,            // ceiling on light from nearby flashes and fires inside smoke
  glowExposureFollow: 0.7,      // share of the renderer's metered exposure that glows compensate for
  fireExposureFollow: 1,        // the same for fire
  fireProtect: 1,               // 0..1: give fire its colour back under grades that drain warm highlights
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
  bulletShine: 0.26,            // brightness of the surroundings reflected in a round, in exposed light
  bulletMinPixels: 2.5,
  trailLengthM: 9,
  trailRadiusM: 0.07,
  trailSpacingM: 0.075,
  trailRefract: 1.0,
  trailLingerSec: 0.25,
  trailSlowBelow: 0.75,         // time scale under which trails appear
  trailSlowSpeedMps: 25,        // or when a round moves slower than this in real time
  frozenRingSec: 2.2,
  frozenRingRadiusM: 0.2,
  frozenCoilsMax: 5,
  frozenCoilGain: 0.75,
  frozenCoilRefract: 1,         // how far the glassy rims of those coils bend the background
  frozenCoilM: 2.4,           // length of the coil left behind a stopped round
  dropDelaySec: 0.25,

  // impacts
  impactSparks: 14,
  impactChips: 9,
  impactGrit: 48,               // single grains thrown by one hit on masonry
  impactDust: 3,
  impactDustOpacity: 0.75,
  dustBuildup: 24,              // recent impacts' worth of dust in the air that halves each new cloud
  // masonry breaking up (wreck.js)
  maxDustClouds: 360,
  maxGrit: 16000,               // grains in flight at once
  ambientGrit: 3000,            // grains hanging in the haze around the camera
  impactSpray: 200,             // grains thrown by one hit on masonry
  gritShutterSec: 0.006,
  gritLight: 1.5,
  dustLight: 0.85,
  dustContrast: 1.3,
  maxDustTrails: 6,
  chipFill: 0.5,               // light the surrounding dust throws back onto flying chips
  hazeAuto: 0.5,                // build-up of haze on sets that do not ask for it
  hazeFull: 1,                  // standing haze of a fully wrecked set
  hazeExtinction: 0.036,        // per metre at full standing haze
  hazePerHit: 0.16,
  hazeSettleSec: 14,
  hazeSpread: 1.2,
  hazeLight: 2.5,
  hazeLampShare: 0.85,           // how far the room's lamps shape the light in the haze
  hazeFlash: 1,
  hazeNoiseM: 11,
  hazeContrast: 1.7,
  hazeClearM: 3.5,
  hazeMaxCover: 0.5,
  cratersAuto: 0,               // how readily craters open on plain walls of sets that do not ask for them
  craterAfterHits: 4,
  craterCellM: 0.018,            // spacing of the carved field; the mesh follows every third sample
  craterBump: 0.45,
  craterGrain: 1.4,             // contrast of the scanned relief inside a break
  craterShade: 1.15,             // strength of the shading baked into each facet
  craterDust: 0.45,
  craterFacets: 0.4,            // how far the slope of a hollow tilts its normal
  craterBreakup: 0.035,          // how ragged the outline of a break is, metres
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
  crashBurnSec: 2.4,            // how long a crash burns before black smoke takes over
  crashLagSec: 0.4,             // glass flies this long before the fuel of a crash ignites
  explosionLight: 50,
  explosionLightSec: 1.4,
  explosionSmokeSec: 5,
  explosionForceMps: 14,
  blastExposureHold: 0.8,       // 0..1, how firmly auto exposure is held during a blast where the renderer allows it

  // ray-marched fire
  volumeMinDetail: 3,           // lowest R.q.detail that marches volumes; lighter tiers and handhelds use flipbooks
  volumeMinRadiusM: 1.4,        // smaller blasts stay flipbooks
  volumeForAllBlasts: false,    // march ordinary explosions and fireballs too; otherwise only 'crash', 'elevator' and `volume: true`
  maxVolumeGroups: 3,
  volumeVoxels: 520000,         // cells in the grid one blast is composed into
  volumeSteps: 72,              // most steps along one ray
  volumeRays: 420000,           // rays marched per frame for a volume that fills the view

  // weather
  rainDrops: 6500,
  rainBoxM: 18,
  rainSpeedMps: 11,
  rainSplashes: 350,
  dustMotes: 500,

  // signature
  morphSec: 1.3,
  jackSec: 1.4,
  glitchSec: 0.7,
  empSec: 3.2,
  empRadiusM: 60,
  empBoltsPerSec: 13,           // discharges thrown off by an EMP at full strength
  empBoltWidth: 0.014,          // half width of a bolt's glowing channel, as a share of the visible radius
  empBoltGain: 1.6,
  empReplacesSetArcs: true,     // hide the plain line arcs a set draws for its own EMP while this one plays
  lightBurstSec: 2.6,
  shatterBodySec: 1.6,
  burstDim: 0.9,                // how far the room around a light burst or shattering body falls dark (0 = off)
  burstRoomLevel: 0.012,        // exposed brightness the darkened room aims for; dimmer rooms are spared
  burstTakesCracks: true,       // draw an actor's `cracks` body effect as these golden fissures
  burstShaftGain: 1.6,          // energy of the shafts tearing out of a body
  shatterShards: 70,            // large burning shards thrown by a shattering body
  shatterFlecks: 360,           // fine splinters in and around the column
  shatterGlow: 1,               // energy of the column of light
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
