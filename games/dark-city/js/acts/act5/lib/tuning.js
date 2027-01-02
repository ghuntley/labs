// Every number that sets the pace and weight of act 5's machinery, light and staging.
export const T = {
  glowGain: 1,                 // multiplies every baked emissive surface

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
  houseGrowSec: 9,             // the Goodwins' house becoming a mansion
  throwSec: 0.7,               // Schreber's flight across the street
  rageShake: 0.5,

  // the square of the Midnight Shift
  clockRunMinPerSec: 1.5,      // how fast the great clock runs on once a round is over

  on: { faceLight: true, halos: true, titleWorks: true, upheaval: true },
};
