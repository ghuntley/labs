// Feel target: the whole planet in your hand, falling from orbit to a
// mountainside in one unbroken breath.
// Every distance is in true metres. One world unit is one metre.

export const T = {
  // ---- Camera rig -------------------------------------------------------
  fovDeg: 50,
  minRangeM: 6, // closest orbit distance to the focus point
  maxRangeM: 60_000_000,
  homeRangeM: 17_500_000,
  eyeHeightM: 1.8, // hard floor above terrain or water
  clearanceM: 4, // soft floor the rig prefers
  groundFollowPerSec: 6,
  groundRisePerSec: 14,

  // Zoom is exponential: each wheel notch scales range by exp(step).
  wheelZoomPerNotch: 0.22,
  pinchZoomGain: 1.25,
  keyZoomPerSec: 1.5, // e-folds per second while a zoom key is held
  zoomGlidePerSec: 11, // spring rate at which range chases its target
  zoomAnchorOn: true, // zoom toward the cursor
  maxZoomStepLog: 1.2,

  // Automatic tilt: straight down from orbit, toward the horizon near ground.
  autoTiltOn: true,
  tiltStartM: 2_500_000,
  tiltEndM: 400,
  tiltMaxDeg: 80,
  tiltLimitDeg: 88,
  tiltGlidePerSec: 5,
  lookUpDeg: 40,
  northUpOn: true,
  inertiaOn: true,

  // Panning and flight. Speeds scale with range so every altitude feels alike.
  panPerSec: 0.9, // ranges per second
  boostRatio: 3.2,
  startSec: 0.12,
  stopSec: 0.22,
  turnDegPerSec: 70,
  pitchDegPerSec: 45,
  dragInertiaPerSec: 4.5,
  dragInertiaMax: 2.5,
  lookRadPerPx: 0.0042,
  stickDeadRatio: 0.15,
  stickPower: 1.6,
  stickRadiusPx: 56,
  tapSlopPx: 8,
  doubleTapMs: 320,
  doubleTapZoomLog: 1.1,

  // Comfort. Each has a user setting that reaches zero.
  fovKickDeg: 6,
  bankDeg: 4,
  shakeDeg: 0.25,
  idleSpinDegPerSec: 1.2,

  // ---- Guided flight ----------------------------------------------------
  flyMinSec: 3,
  flyMaxSec: 14,
  flySecPerLog: 1.25, // seconds per unit of van Wijk path length
  flyRho: 1.4,
  flyApexM: 9_000_000,
  flyCancelGlideSec: 0.5,

  // ---- Terrain streaming ------------------------------------------------
  splitFactor: 2.3, // split a tile when nearer than this many tile widths
  morphStartRatio: 0.72, // fraction of the split distance where morphing begins
  maxLevel: 19,
  arrivalSec: 0.6,
  uploadBudgetMs: 3,
  maxUploadsPerFrame: 6,
  upgradeSec: 0.9, // crossfade when sharper data replaces a stand-in
  streamWaitMs: 6000, // how long a parent stands in while children stream
  streamUrgentWaitMs: 1200,
  streamUrgentRatio: 0.5, // nearer than this many tile widths, wait less
  cacheTiles: 420,

  // ---- Expedition -------------------------------------------------------
  courseStartM: 1_400_000, // scale at the top of a descent
  courseEndRatio: 1.15, // course ends this many site ranges out
  courseUpRatio: 0.6, // height per unit of scale at the top
  courseBackRatio: 0.9, // setback per unit of scale at the top
  courseLeadLog: 0.45,
  courseTailLog: 0.35,
  gateSpreadRatio: 0.26,
  gateRadiusRatio: 0.06, // gate radius relative to local scale
  gateGraceRatio: 1.3, // generous capture radius
  gatePerfectRatio: 0.42,
  simStepSec: 1 / 60, // longest simulation step inside a descent
  diveCruiseSec: 32, // every course takes this long at cruise
  gatherSec: 6, // longest a countdown waits for crewmates on approach
  catchUpOn: true,
  catchUpGapLog: 0.35, // how far behind the lead crewmate before help starts
  catchUpRatio: 1.5,
  diveBoostRatio: 1.55,
  diveBrakeRatio: 0.6,
  diveRampSec: 0.35,
  slipOn: true,
  slipRatio: 1.18, // extra pace inside another pilot's wake
  slipReachLog: 0.5,
  slipWidthRatio: 0.09,
  steerPerSec: 0.17, // scale units per second
  steerLimitRatio: 0.4,
  steerStartSec: 0.1,
  steerStopSec: 0.14,
  assistOn: true,
  assistPullPerSec: 0.5,
  assistConeRatio: 1.8, // in gate radii
  chaseDistRatio: 0.26, // camera distance behind the craft, in scale units
  chaseRiseRatio: 0.24,
  chaseLiftRatio: 0.0, // how far the view tilts above the flight line
  craftRatio: 0.03, // craft half-length relative to local scale
  chaseFollowRatio: 0.75,
  countdownSec: 3,
  blendSec: 1.6,
  scanSec: 2.0,
  scanDecayPerSec: 0.5,
  scanConeDeg: 16,
  scanRangeRatio: 3.2,
  scanGraceMs: 300, // keep scanning briefly after slipping off target

  // ---- Look -------------------------------------------------------------
  exposureOrbit: 0.34,
  exposureGround: 0.5,
  skyGain: 1.6,
  hazeGround: 0.8,
  vibrance: 0.22,
  contrast: 0.35,

  // ---- Network ----------------------------------------------------------
  sendSec: 0.15,
  idleSendSec: 2,
  peerLagMs: 220,
  retryMs: 2000,
  retryLimitMs: 30000,
};
