// Every feel value lives here. Units are in the names.
export const T = {
  // simulation
  stepHz: 120,
  maxStepsPerFrame: 36,
  liteDrawHz: 12,            // draw rate cap on software rasterizers
  slowMoScale: 0.25,
  slowMoEaseRate: 8,

  // reaching
  reachBaseSec: 0.30,
  reachSecPerM: 0.75,
  reachMinSec: 0.32,
  reachMaxSec: 0.62,
  reachArcM: 0.05,
  anticipateM: 0.012,
  preshapeLead: 0.55,        // fraction of the reach by which fingers are pre-shaped
  approachSec: 0.16,
  gripCloseSec: 0.16,
  gripStaggerSec: 0.025,     // delay between successive fingers closing
  gripSettleSec: 0.06,
  releaseSec: 0.14,
  retractSec: 0.42,
  handStaggerSec: 0.06,      // the second hand trails the first
  actionBufferSec: 0.6,

  // springs (follow-through and weight)
  holdSpringHz: 3.2,
  holdDamping: 0.62,
  liftDipMps: 0.10,
  fingerSpringHz: 9,
  fingerDragRad: 0.10,       // fingers trail behind hand motion
  wristDragRad: 0.5,

  // idle life
  breathHz: 0.24,
  breathM: 0.0025,
  swayM: 0.0022,
  swayHz: 0.35,
  fidgetAfterSec: 7,
  fidgetEverySec: 9,

  // controller
  padLiftSec: 0.55,
  padLowerSec: 0.55,
  padTiltPerStickRad: 0.07,
  padTriggerKickMps: 0.03,
  stickRiseRate: 14,
  stickFallRate: 20,
  triggerRiseRate: 9,
  triggerFallRate: 16,
  stickDeadzone: 0.16,
  stickCurve: 1.5,
  buttonReachSec: 0.09,
  buttonHoldSec: 0.08,
  buttonReturnSec: 0.16,
  rumbleM: 0.0008,

  // drone
  droneSpeedMps: 0.45,
  droneAccel: 6,
  droneTakeoffSec: 1.4,
  droneHoverM: 0.24,
  droneBrake: 8,
  droneClimbMps: 0.32,
  droneMinM: 0.10,
  droneMaxM: 0.5,
  droneArenaM: 0.40,
  droneTiltRad: 0.35,
  ringRadiusM: 0.085,
  ringGraceM: 0.015,
  ringGapM: 0.4,
  beamRangeM: 0.24,
  beamConeRad: 0.55,
  sparkRespawnSec: 2.5,
  sparkGapM: 0.3,            // new sparks appear at least this far from the drone
  beamPullMps: 0.9,
  flipSec: 0.6,
  pulseCoolSec: 5,
  pulseRangeM: 0.3,
  glowBoost: 1.25,

  // mug
  mugLiftSec: 0.6,
  sipRaiseSec: 0.6,
  sipHoldSec: 0.7,
  sipLowerSec: 0.55,
  sipsPerMug: 4,
  refillSec: 1.6,

  // switch
  pressSec: 0.07,
  pressHoldSec: 0.08,
  lampFadeSec: 0.12,

  // drawer
  drawerTravelM: 0.11,
  drawerPullSec: 0.5,
  drawerPushSec: 0.42,

  // ball
  tossHeightM: 0.2,
  tossApexSec: 0.36,
  tossDriftM: 0.03,
  tossWindupSec: 0.16,
  tossWindupM: 0.05,
  tossDriveSec: 0.11,
  catchWindowSec: 0.20,      // early press still catches
  catchLateSec: 0.10,        // late press still catches
  catchPerfectSec: 0.06,
  ballBounce: 0.45,

  // camera
  fovDeg: 58,
  fovMaxDeg: 78,
  camBackMaxM: 0.3,
  lookRate: 3.5,
  lookReturnSec: 1.5,
  lookYawMaxRad: 1.1,
  lookPitchMaxRad: 0.45,
  dragRadPerPx: 0.004,
  shakeMaxRad: 0.012,
  shakeDecayPerSec: 2.5,
  headBobM: 0.002,

  // input
  tapSlopPx: 10,
  pickRadiusPx: 56,
  touchStickPx: 52,
  keyRampRate: 10,

  // scoring
  sessionGoals: 8,
  goalPoints: 100,
  goalParSec: 10,
  speedBonusMax: 100,
  ringPoints: 50,
  sparkPoints: 30,
  flipPoints: 20,
  flipCoolSec: 4,            // only one flip pays out per window
  sipPoints: 20,
  catchPoints: 40,
  perfectPoints: 40,
  streakStep: 10,
  streakCap: 10,
  togetherPoints: 60,
  togetherWindowSec: 5,
  starPoints: 150,
  glowPoints: 200,
  glowGoal: 24,
  glowSec: 12,
  starEverySec: 14,
  starReachM: 0.1,
  starHeadStartSec: 8,       // before computer companions chase the star
  maxScore: 99999,
  scoreRollSec: 0.5,
  hintAfterSec: 10,
  finaleSlowSec: 0.8,

  // network
  sendHz: 10,
  retryMs: 1000,
  maxRetryMs: 15000,
  peerLerpRate: 10,
};

// Switches for comparing individual feel layers.
export const FX = { anticipate: true, preshape: true, followThrough: true, idle: true, stagger: true, weight: true };
