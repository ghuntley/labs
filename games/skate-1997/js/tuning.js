// Every feel number lives here. Units are in the names.
export const T = {
  stepSec: 1 / 120,

  // rolling
  pushAccel: 7.5,          // m/s^2 while pushing
  pushTopSpeed: 10.5,      // m/s reachable by pushing on the flat
  pushPeriodSec: 0.62,
  startKickSpeed: 3.2,     // instant speed when pushing off from rest
  rollDrag: 0.35,          // m/s^2
  airDragK: 0.0016,
  overSpeedDrag: 0.9,      // m/s^2 above push top speed
  maxSpeed: 24,
  brakeDecel: 9,
  slopeGravity: 9.0,       // share of g along slopes
  grassDrag: 5.5,
  grassTopSpeed: 5,
  sandDrag: 9,
  sandTopSpeed: 3.5,

  // steering
  turnRateLow: 3.3,        // rad/s at walking pace
  turnRateHigh: 1.75,      // rad/s at speed
  turnRateRefSpeed: 14,
  steerResponse: 14,       // 1/s smoothing of digital steer
  grip: 11,                // 1/s how fast velocity follows heading
  slideGrip: 2.2,
  slideDecel: 6.5,
  pivotRate: 4.5,

  // ollie, derived from height and time
  ollieHeightM: 0.95,
  ollieApexSec: 0.36,
  tapCutFactor: 0.72,      // upward speed kept when jump is released early
  minHoldSec: 0.07,
  fallGravityK: 1.25,
  maxFallSpeed: 30,
  coyoteMs: 120,
  jumpBufferMs: 140,
  trickBufferMs: 220,
  airTurnRate: 1.6,
  spinRate: 8.5,           // rad/s
  spinAssistMinAirSec: 0.75,
  rampLaunchK: 1.0,
  rampPopBonus: 1.6,
  stepUpM: 0.32,
  ledgePopM: 0.5,          // in the air, clip up onto a lip this tall
  snapDownM: 0.35,
  radiusM: 0.34,
  wallBailSpeed: 12.5,     // head-on impact that bails

  // tricks
  flipSec: 0.42,
  flipLandGraceSec: 0.1,   // a flip this close to done still lands
  grabMinSec: 0.18,
  comboGraceSec: 0.7,      // window on the ground to keep a combo alive
  repeatFalloff: 0.6,
  kindFalloff: 0.8,
  multStep: 0.5,           // each fresh trick adds this to the multiplier
  maxMultiplier: 15,
  perfectLandMs: 90,

  // grinding
  grindSnapM: 0.75,
  grindSnapUpM: 0.55,
  grindSnapDownM: 0.7,
  grindMaxAngleDeg: 68,
  grindMinSpeed: 5.5,
  grindDrag: 0.5,
  grindBoost: 1.0,
  grindCooldownSec: 0.25,
  grindPointsPerSec: 220,
  balanceDriftK: 0.55,
  balanceControl: 2.6,
  balanceFreeSec: 1.6,
  manualPointsPerSec: 120,
  manualBufferMs: 350,     // press in the air to manual on landing
  manualMinSpeed: 3,

  // fizz boost
  fizzMax: 100,
  fizzDrainPerSec: 30,
  fizzAccel: 9,
  fizzTopSpeed: 17.5,
  fizzBurst: 2.5,
  fizzPerPoint: 0.012,
  fizzRegenPerSec: 1.5,
  fizzCan: 45,

  // skitching
  skitchRangeM: 3.4,
  skitchGapM: 0.75,
  skitchPointsPerSec: 150,
  skitchReleaseBoost: 2.5,
  skitchMaxSec: 12,

  // bailing
  bailSec: 1.35,
  bailSkipSec: 0.7,
  mercySec: 1.5,
  carBailSpeed: 4.5,
  hurtScale: 0.7,
  nearMissM: 1.3,
  nearMissMinSpeed: 7,

  // pickups
  pickupM: 1.7,
  magnetM: 3.2,

  // health / heat
  healthMax: 100,
  healthRegenPerSec: 4,
  healthRegenDelaySec: 5,
  carDamage: 18,
  wallDamage: 6,
  bustSec: 2.2,
  bustRangeM: 2.2,
  bustMaxSpeed: 3.5,
  evadeSecBase: 5,
  evadeSecPerStar: 1.6,
  sightM: 55,
  rangerSpeed: 7.2,        // m/s on foot
  copFootSpeed: 8.2,
  copCarSpeed: 14.5,
  rangerCarSpeed: 13,
  lungeWindupSec: 0.6,
  lungeRangeM: 4.2,
  lungeDamage: 12,
  heatPerStar: 100,
  heatCoolPerSec: 3,
  maxStars: 5,
  roadblockEverySec: 22,

  // crew
  draftRangeM: 9,
  draftAccel: 2.2,
  syncRangeM: 14,
  syncWindowSec: 1.2,

  // camera
  camDistM: 3.7,
  camHeightM: 1.6,
  camLookM: 1.2,
  camYawK: 4.2,
  camVertK: 5,
  camFov: 60,
  camFovBoost: 12,
  camAheadM: 1.6,
  shakeDecay: 1.6,
  shakeMaxM: 0.22,
  shakeMaxDeg: 1.6,
  hitStopSec: 0.06,
  slowMoScale: 0.35,
  slowMoSec: 0.7,

  // input
  stickDead: 0.18,
  stickCurve: 1.5,
};

// Switches for individual feel patterns.
export const F = {
  coyote: true, buffer: true, varJump: true, autoGrind: true, spinAssist: true, comboGrace: true,
  ledgePop: true, hitStop: true, slowMo: true, fovKick: true, magnet: true,
};

export const gravity = () => (2 * T.ollieHeightM) / (T.ollieApexSec * T.ollieApexSec);
export const ollieSpeed = () => (2 * T.ollieHeightM) / T.ollieApexSec;
