// Feel and budget values for props. Units are in the names.
export const PT = {
  // vehicles
  steerMaxRad: 0.5,
  steerWheelTurns: 5,          // steering wheel rotation per radian of road wheel
  doorSwingPerSec: 7,
  lidSwingPerSec: 9,
  bodyRollPerSteer: 0.035,     // radians of lean at full lock and speed
  bodyPitchPerAccel: 0.004,    // radians per m/s²
  bodySpringHz: 1.6,
  bodyDamping: 0.45,
  idleShakeM: 0.0015,
  wheelBlurRadPerSec: 40,
  lodNearM: 28,
  headlightPower: 60,
  headlightRangeM: 38,
  headlightGlow: 6,
  tailGlow: 1.6,
  brakeGlow: 5,
  sirenHz: 2.4,
  sirenCalmHz: 0.8,
  sirenGlow: 9,
  sirenPower: 14,
  sirenRangeM: 14,
  maxLitCars: 2,
  cabinFillNight: 0.9,         // fill light on riders after dark
  cabinFillDay: 0.8,           // and under a roof by day
  cabinFillColor: '#ffe2c0',
  cabinFillReachM: 30,

  // creatures
  blendSec: 0.25,
  lookPerSec: 5,
  settleSec: 0.7,              // blend between standing, sitting and lying
  tigerRunAtMps: 2.8,
  tigerTurnRadPerSec: 2.2,          // how fast a planted tiger swings round to face someone
  tigerTurnFastRadPerSec: 6,
  tigerWatchM: 7,              // people nearer than this draw its eye
  tigerRoarM: 14,
  tigerJawShut: -0.22,
  tigerJawOpen: 0.72,
  tigerCarScale: 0.82,         // a full-grown tiger is squeezed a little to fit a back seat
  tigerShareScale: 0.78,       // and a little more when someone sits beside it
  chickenRunAtMps: 1.4,
  furShells: [0, 5, 8, 12, 16],
  furFadeM: 14,

  // models
  glintEverySec: 2.4,
  linenGain: 1.5,              // white bedding on the covered cart stays bright in dim corridors

  // effects
  maxParticles: 2400,
  maxMarks: 12,                // decals left by effects
  particleLightEverySec: 0.25,
  weedNearM: 20,               // tumbleweeds cross at least this far ahead of the camera
  weedSpreadM: 12,
  weedStageM: 24,              // people this far ahead count as the stage they stay behind
  weedCamClearM: 13,
  weedClearM: 8,               // room left around people

  // physics
  gravity: 9.81,
  maxBodies: 80,
  substepSec: 1 / 120,
  sleepAfterSec: 0.6,
  sleepSpeed: 0.08,
  debrisLifeSec: 12,
};
