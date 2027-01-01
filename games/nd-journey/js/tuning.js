// Every number that shapes how Higher Dimensions feels. Distances are in
// world units (u), the same unit on every axis, seen or hidden.
export const T = {
  stepSec: 1 / 60,
  maxStepsPerFrame: 6,

  // Space
  cellU: 2,            // ground lattice used for planning and guidance
  stopU: 4,            // spacing of resting stops on every hidden axis
  taperU: 3.4,         // reach of a body's soft rind past its firm core on hidden axes
  firmU: 0.6,          // rind thick enough to carry a traveller between stops
  maxDims: 16,

  // Walking
  radiusU: 0.42,
  walkU: 7.6,          // u/s
  accelSec: 0.07,      // time to full speed
  stopSec: 0.06,
  turnBoost: 2,
  inhaleMoveMul: 0.45,
  boostMul: 1.35,
  hotboxMul: 1.2,
  cornerNudgeU: 0.5,   // slide around small snags

  // Shifting along a hidden axis
  shiftSec: 0.32,
  shiftChainSec: 0.16,  // each further stop while held
  shiftHoldSec: 0.42,  // delay before a held shift repeats
  shiftRepeatSec: 0.3,
  shiftBufferSec: 0.25,
  shiftSnapU: 1.1,     // forgiveness: slide onto a nearby landing
  shiftCostSec: 1.0,   // lift spent per shift
  shiftExtraCostSec: 0.3, // and per extra stop ridden through
  expressMax: 4,
  refuseGapSec: 0.35,

  // Bong rips
  ripFullSec: 0.75,    // inhale time that reaches a full rip
  ripCleanFromSec: 0.6,
  ripCleanToSec: 1.0,
  ripCoughSec: 1.5,   // held past this: coughing fit
  ripMinSec: 0.12,
  liftPuffSec: 5,
  liftFullSec: 9,
  liftCleanSec: 13,
  liftCoughSec: 6,
  liftMaxSec: 16,
  liftWarnSec: 2.5,
  coughStunSec: 0.9,
  coughRecoilU: 5,
  boostSec: 2.5,
  ripCooldownSec: 0.25,
  exhalePushU: 4.5,    // radius in which an exhale shoves buzzkills
  coughPushU: 7,
  startLiftSec: 0,

  // Pickups
  snackU: 1.25,        // pickup reach, measured through all n dimensions
  snackLiftSec: 0.25,
  snackPts: 20,
  comboSec: 1.6,
  comboMax: 8,
  donutPts: 500,
  donutLiftSec: 6,
  goalU: 1.5,

  // Buzzkills
  hurtU: 0.3,          // player hurt radius, smaller than the body
  mercySec: 1.6,
  bonkStunSec: 0.45,
  bonkPushU: 11,
  bonkLiftLossSec: 4,
  bonkDrop: 5,
  dropLifeSec: 6,
  shoveSec: 1.6,
  warnU: 3.5,          // hidden distance at which an incoming buzzkill is marked

  // Shared smoke
  cloudU: 3.2,
  cloudSec: 9,
  cloudLiftPerSec: 5,

  // Scoring
  arrivePts: 1000,
  parPtsPerSec: 25,
  cleanPts: 50,
  timePtsCapSec: 60,

  // Guide
  guideSteps: 30,
  guideCleanSteps: 70,
  hintAfterSec: 6,
  stuckSec: 30,

  // Bots
  botSkill: [0.6, 0.72, 0.84],
  botPace: 0.8,
  botLag: 2.4,         // how long rivals ponder after each shift
  botDawdleSec: 1.4,
  botPar: [1.25, 1.05, 0.9], // finish times rivals aim for, as multiples of par
  botBand: 0.1,

  // Camera and effects
  camLerp: 6,
  camLookU: 1.6,
  shakeDecay: 1.6,
  shakeU: 0.5,
  hitStopSec: 0.07,
  slowMoScale: 0.35,
  slowMoSec: 0.5,

  feel: {
    snap: true, nudge: true, buffer: true, shake: true, hitStop: true, magnet: true, autoFocus: true, shove: true,
  },
};

// Endless drift: seconds on the clock, and what each arrival pays back.
// The purse tightens with depth so that every drift ends somewhere.
export const DRIFT = { startSec: 70, capSec: 150, gainPar: 1.05, gainFlatSec: 6, decayPerLeg: 0.07, floor: 0.4 };
export const driftGain = (par, i) => Math.round((par * DRIFT.gainPar + DRIFT.gainFlatSec) * Math.max(DRIFT.floor, 1 - i * DRIFT.decayPerLeg));
