// Feel values for the friday and morning acts. Shared set pieces keep theirs in js/play/tuning.js.
export const FEEL = {
  // staging
  establishSec: 3.2,
  reactHoldSec: 0.9,
  gatherRadiusM: 1.5,
  gatherWalkM: 7,          // friends further than this are placed instead of walked
  lensClearM: 0.85,        // bystanders keep at least this far from the lens
  shoulderEdge: 0.95,      // where the listener's head sits in an over-the-shoulder shot, as a share of half the frame

  // gameplay camera
  frameOffRad: 0.18,       // turn off the line to the goal so that it sits beside the player
  frameBlendSec: 0.6,
  frameRoomM: 2.2,         // less room than this behind the player and the view swings round
  frameSweepM: 3.5,        // longer moves back to the gameplay camera are cuts
  flankEdge: 0.9,          // how far toward the edge of the frame friends may stand, as a share of half the frame
  tuckNearM: 1.0,          // friends this close to the lens drop out of sight
  tuckWideM: 0.45,         // ...or this close to the line between lens and player

  // idle life
  idleMinSec: 5,
  idleMaxSec: 10,

  // choices under pressure
  easyChoiceScale: 1.6,

  // timed pickups and rescues
  almondSec: 30,

  // following a sound
  cooEverySec: 2.6,
  cooNearM: 2.5,
  cooFarM: 14,
  cooRevealSec: 25,

  // keeping a straight face
  coolSec: 6,
  coolDrainPerSec: 0.16,
  coolGainPerPress: 0.09,
  coolHoldPerSec: 0.45,

  // dodging a truck
  swerveWindowSec: 1.6,
  swerveSlow: 0.35,

  // traffic crawl
  crawlM: 18,
  crawlMps: 3,

  // chases on foot
  chaseLeadM: 7,
  docMps: 2.6,

  // the tiger
  tigerBeatSec: 0.5,       // silence between the growl and the reveal
  roarHoldSec: 1.2,        // how long the camera stays on a roar

  // impact
  shakeLight: 0.25,
  hitStopSec: 0.08,

  // points
  pointsChoice: 80,
  pointsBonus: 150,

  on: { framing: true, carGlance: true, idle: true, slowmo: true, gather: true, clearShots: true },
};
