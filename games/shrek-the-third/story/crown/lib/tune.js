// Feel tuning for crown's own mechanics. Units are in the names.
export const TUNE = {
  // shared
  easeByDiff: [1.5, 1, 0.8],          // multiplies forgiving windows per difficulty
  paceByDiff: [0.75, 1, 1.2],         // multiplies hazard speed per difficulty
  chatterGapSec: 0.35,
  hitStopSec: 0.06,
  // gaze limits (drop per metre, radians off the body's facing)
  gazeDrop: 0.3, gazeDropOgre: 0.16, gazeTurnRad: 0.9,
  // herding / shooing
  herdReachM: 1.5, herdFleeM: 4.5, herdFleeMps: 3.2, herdTireSec: 3.5, herdRestSec: 1.6, herdWanderMps: 1.2,
  // timing gauge
  gaugeSpeed: 0.9, gaugeZoneFrac: 0.22, gaugePerfectFrac: 0.07, gaugeLockSec: 0.35,
  // dodging
  dodgeSpeedMps: 7, dodgeWarnSec: 1.1, dodgeRadiusM: 1.1, dodgeInvSec: 0.8, dodgeRollM: 2.6, dodgeRollSec: 0.3,
  // catching
  catchSpeedMps: 7.5, catchFallMps: 4.2, catchReachM: 1.15, catchEverySec: 1.15,
  // tossing
  tossRadiusFrac: 0.09, tossFlightSec: 0.55, tossCoolSec: 0.35,
  // courses
  courseSteerK: 1.7, courseHitM: 1.6, courseSlowFrac: 0.55, courseSlowSec: 0.8, courseHopSec: 0.7, courseHopM: 1.6,
  // carrying
  carryReachM: 2.2, carrySpeedMul: 0.85,
  // hold-and-release charge
  chargeSec: 1.3,
  // microgames
  microSec: 7, microIntroSec: 1.1,
  freezeStepFrac: 0.07, freezeGraceSec: 0.45, freezePenaltyFrac: 0.2, freezeSafeSec: [1.6, 3], freezeWatchSec: 1.4, freezeWarnSec: 0.8,
  strideKick: 0.16, strideDecayPerSec: 0.55, strideNeed: 0.35,
  whackUpSec: 1.5, whackEverySec: 0.75,
  // sneaking
  sneakAlertPerSec: 1.1, sneakCalmPerSec: 0.45,
  // the stretching hallway
  hallRunMps: 9, hallSteerMps: 6, hallStretchSec: 16, hallGapM: 6, hallGapMinM: 1.6, hallGapMaxM: 9, hallHitGapM: 2.5, hallHopSec: 0.65, hallHopM: 1.3,
  // reframing for portrait screens (lib/portrait.js)
  tallMargin: 0.9, tallScenery: 1.15, tallDrive: 1.2, tallMaxGroup: 1.45, tallMaxPlay: 1.7, tallMaxFit: 2.6, tallSwingAt: 1.7,
  tallDolly: 1.25, tallDollyPlay: 1.5, tallPlayLift: 0.14,
  // fleeing pursuers
  fleeGapM: 9, fleeCatchM: 1.3, fleeStumbleSec: 0.7,
};
export const ease = g => TUNE.easeByDiff[g.difficulty] ?? 1;
export const pace = g => TUNE.paceByDiff[g.difficulty] ?? 1;
