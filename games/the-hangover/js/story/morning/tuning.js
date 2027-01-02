// Feel values for the friday and morning acts. Shared set pieces keep theirs in js/play/tuning.js.
export const FEEL = {
  // staging
  establishSec: 3.2,
  reactHoldSec: 0.9,
  gatherRadiusM: 1.5,
  gatherWalkM: 7,          // friends further than this are placed instead of walked
  lensClearM: 0.85,        // bystanders keep at least this far from the lens
  shoulderEdge: 0.88,      // where the listener's head sits in an over-the-shoulder shot, as a share of half the frame

  // coverage on long lenses (cover.js)
  lensScale: 1,            // multiplies every field of view in LENS; above 1 is wider
  sizeScale: 1,            // multiplies every frame height in LENS; above 1 is looser
  lensMaxDeg: 38,          // widest a squeezed single may go before the frame tightens instead
  lensMinM: 0.9,           // closest the lens comes to a face
  leadRoom: 0.3,           // how far off centre a single sits, as a share of half the frame
  wallGapM: 0.25,          // clearance between lens and walls
  pushShare: 0.035,        // share of the distance a held shot creeps in
  driftShare: 0.02,        // sideways drift of a held shot, as a share of the distance
  axisHoldSec: 20,         // how long the chosen side of the line between two people is remembered
  backdropM: 4,            // less depth than this behind a subject counts against an angle
  hideBlockers: true,      // bystanders left in the way of a composed shot drop out of view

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

  on: { director: true, framing: true, carGlance: true, idle: true, slowmo: true, gather: true, clearShots: true },
};

// Shot sizes for a 1.8 m adult. hM: metres of height in frame at the subject. fovDeg: vertical field of view.
// eye: where the eyes sit, from -1 (bottom) to 1 (top). offRad: angle off the eyeline. liftM: lens above the eyes. blur: depth of field.
export const LENS = {
  tight: { hM: 0.42, fovDeg: 15, eye: 0.2, offRad: 0.3, liftM: 0.0, blur: 0.8 },
  close: { hM: 0.58, fovDeg: 17, eye: 0.24, offRad: 0.36, liftM: -0.02, blur: 0.75 },
  mcu: { hM: 0.8, fovDeg: 19, eye: 0.3, offRad: 0.42, liftM: -0.05, blur: 0.65 },
  medium: { hM: 1.12, fovDeg: 22, eye: 0.38, offRad: 0.48, liftM: -0.1, blur: 0.55 },
  cowboy: { hM: 1.6, fovDeg: 25, eye: 0.46, offRad: 0.5, liftM: -0.18, blur: 0.4 },
  full: { hM: 2.5, fovDeg: 28, eye: 0.56, offRad: 0.5, liftM: -0.35, blur: 0.25 },
  wide: { hM: 4.6, fovDeg: 36, eye: 0.25, offRad: 0.55, liftM: -0.1, blur: 0.15 },
  low: { hM: 1.2, fovDeg: 26, eye: 0.36, offRad: 0.42, liftM: -0.75, blur: 0.5 },
  high: { hM: 1.6, fovDeg: 28, eye: 0.36, offRad: 0.42, liftM: 1.1, blur: 0.4 },
  over: { hM: 0.72, fovDeg: 19, eye: 0.28, offRad: 0.3, liftM: 0.02, blur: 0.75 },
  two: { hM: 1.15, fovDeg: 23, eye: 0.36, offRad: 0.85, liftM: -0.08, blur: 0.4 },
  group: { hM: 1.7, fovDeg: 28, eye: 0.4, offRad: 0.5, liftM: -0.1, blur: 0.3 },
};
