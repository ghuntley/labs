// Feel values for the afternoon and homecoming acts.
export const K = {
  establishSec: 3.2,
  beatSec: 0.9,
  lineGapSec: 0.22,
  fadeSec: 0.4,
  cardSec: 2.6,
  walkMps: 2.2,
  idleMinSec: 5,
  idleMaxSec: 11,
  choicePts: 80,
  easyScale: 1.5,
  shakeLight: 0.3,
  shakeHeavy: 0.7,
  hitStopSec: 0.09,

  // nerve / composure meter
  nerveDrainPerSec: 0.16,
  nervePerPress: 0.09,
  nerveHoldPerSec: 0.45,

  // scrubbing footage
  scrubRate: 0.32,
  scrubWindow: 0.07,
  scrubGraceSec: 0.15,
  scrubHintSec: 8,

  // holding alongside another vehicle
  laneDriftRate: 0.9,
  laneSteerRate: 2.2,
  laneZone: 0.28,

  // slideshow
  slideMinSec: 0.5,
  slideAutoSec: 3.2,

  // flashes of memory
  flashSec: 1.6,

  // coverage
  eyeLine: 0.26,             // where eyes sit, -1 bottom .. 1 top of the frame
  lookRoom: 0.3,             // how far off centre a speaker sits, away from where they look
  shoulderEdge: 0.66,        // where the inner edge of the near head sits in an over-the-shoulder shot
  frameMargin: 0.68,         // how far toward the edge a head may sit in a two-shot
  pushIn: 0.05,              // share of the distance a held shot creeps in
  pushInHot: 0.09,           // the same on a line that lands hard
  turnSpeakerRad: 0.75,      // speakers further off their listener than this turn to them
  turnListenerRad: 1.0,
  headTurnRad: 1.0,          // how far a head turns toward whoever is spoken to
  menuLift: 0.18,            // raise faces while a menu covers the bottom of the screen
  playLift: 0.1,

  // cameras while playing
  roamFollowRate: 3.5,
  roamLookAheadM: 0.9,
  roamAheadRate: 1.6,
  roamDeadM: 0.35,
  roamBlendSec: 0.6,
  roamTurnRate: 1.2,
  holdIdleSec: 2.5,          // a held shot gives way to the walking camera after this long with nothing to do

  dustEverySec: 0.35,
  danceCutSec: 4,            // how long each angle on the dance floor holds

  // a little more to do
  focusRate: 0.7,
  focusWindow: 0.09,
  focusHoldSec: 0.5,
  spotHintSec: 7,
  spotRate: 0.9,             // radians a second
  spotReachRad: 0.07,

  on: { idle: true, slowmo: true, pushIn: true, direct: true, roam: true, physics: true },
};
