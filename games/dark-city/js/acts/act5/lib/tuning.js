// Every number that sets the pace and weight of act 5's machinery, light and staging.
export const T = {
  glowGain: 1,                 // multiplies every baked emissive surface
  viewGain: 1.8,               // brightness of the traced rooms behind windows, against the painted panes

  // title backdrop
  titleDriftSec: 96,           // one full sway of the camera
  titleSwayM: 20,              // how far the camera drifts to either side
  titleRiseM: 5,               // and up and down
  titlePushM: 14,              // and toward the towers
  titleRollRad: 0.018,
  titleMoveSec: [7, 11],       // how long one tower takes to change
  titleRestSec: [2.5, 7],      // how long it stands between changes
  titleBusy: [1, 3, 4, 5, 6],  // towers changing at once, by tier
  titleStrain: 0.3,           // seam light on a working tower
  titleChaos: 0.7,             // churn of the far skyline
  titleWideX: 0.38,            // where the subject sits across a wide screen (-1..1)
  titleTallY: 0.54,            // and up a tall one
  titleTurnSec: 0.8,           // dip to black when dawn gives way to night again

  // staging
  pushSec: 7,                  // usual length of a slow push in
  portalOpenSec: 2.4,          // a Strangers' door unscrewing itself
  portalCloseSec: 1.6,
  hatchFormSec: 2.2,           // brick turning to steel in the alley wall
  hatchSwingSec: 1.1,          // that door swinging in
  hatchFadeSec: 1.8,           // and turning back to brick
  tailMps: 1.85,               // the doctor's hurried limp
  houseGrowSec: 9,             // the Goodwins' house becoming a mansion
  throwSec: 0.7,               // Schreber's flight across the street
  rageShake: 0.5,
  leadRoom: 0.3,               // how far off centre a turned face sits, as a share of the half frame
  frameFollowPerSec: 1.2,      // how readily a held framing gives way when its subject shifts
  driftRad: 0.004,             // wander of a hand-held camera
  touchInSec: 0.45,            // a hand reaching for a surface
  touchOutSec: 0.5,            // and leaving it
  bendPerSec: 4,               // how quickly the upper body takes up a bend
  tapHz: 3.2,                  // knocks on a wall
  tapM: 0.07,

  // light on faces
  keyLux: 1.5,                 // light arriving on a face from its key
  keyAzRad: 1.25,              // how far round from the lens the key stands
  keyElRad: 0.42,              // and how far above the eyes
  keyDistM: 2.2,
  keySpreadM: 0.75,            // radius of the pool it throws
  edgeLux: 1.6,                // light catching the outline from behind
  edgeAzRad: 2.35,
  fillLux: 0.12,               // what is left for the shadowed side
  keyFadePerSec: 5,
  poolI: 70,                   // strength of a street lamp throwing its pool downward
  poolAngleRad: 0.95,          // half angle of that pool

  // the square of the Midnight Shift
  clockRunMinPerSec: 1.5,      // how fast the great clock runs on once a round is over

  // in the car
  rideSwayM: 0.005,            // sway of a camera riding with a moving car
  rideAccel: 3,                // m/s per second gained by a car driven by the story
  rideBrake: 4.5,              // and lost
  pullUpSec: 3.2,              // drawing in to the kerb
  cruiseMps: 9,                // the cab's pace
  laneKeep: 1.6,               // how firmly a driven car is eased back from the kerbs
  cabinKey: 3.2,               // light arriving on a face in a car from its key
  cabinKeyElRad: 0.12,         // how far above the eyes that key stands, low enough to pass under a brim
  cabinEdge: 2.0,              // light catching the outline from behind
  cabinSweep: 4,               // light of each street lamp passing over them
  trainMps: 16,                // the elevated railway

  // Play is kept a little more readable than the staged shots.
  playExp: 1.25,               // exposure while the player is in control
  driveExp: 1.35,              // and while driving
  playExpPerSec: 2.5,
  playEdgeLux: 1.4,            // light from ahead that picks out the player's outline
  playFillLux: 0.35,           // and a little from behind the camera

  // Who grades these sets and lights their faces. See grade.js; `env.ownGrade` and `env.ownFaceLight` override per set.
  own: {
    grade: true,               // false hands overall level and contrast back to the renderer's looks and trims
    faceLight: 'auto',         // true: this act's rig; false: the renderer's; 'auto': the renderer's wherever it has one
  },
  // How the renderer's face rig behaves on these sets (fields of js/gfx/README.md, "Light on faces").
  sharedRig: { gain: 1.4, keep: 0.25, fill: 0.07, rim: 1.1, follow: 0.3, tint: 0.8, angle: 68, range: [55, 88] },

  on: { faceLight: true, halos: true, titleWorks: true, upheaval: true },
};
