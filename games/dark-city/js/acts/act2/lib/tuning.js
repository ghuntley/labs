// Every number that sets the pace and weight of act2's machinery, light and staging.
export const T = {
  glowGain: 1,                 // multiplies every baked emissive surface
  // the chamber
  clockTickSec: 1,             // one step of the great hand
  clockSettleSec: 0.35,        // how long the hand shudders after a step
  clockOvershoot: 0.25,        // share of a step the hand swings past
  engineSpinUpPerSec: 1.2,     // how quickly the machine gathers or loses speed
  engineTurnRadSec: 0.35,      // turn of the main rings at full drive
  crowdSwayRad: 0.025,         // idle sway of the assembled Strangers
  crowdSwayHz: 0.21,
  crowdBowSec: 1.6,            // time for the assembly to bow as one
  eyeGlow: 0.9,
  // midnight
  churnEverySec: 0.9,
  seamGlow: 0.22,              // light leaking from under a moving building
  seamHeightM: 3,
  seamNearM: 4, seamFarM: 22,  // the glow thins as the camera closes in
  seamNearK: 0.25,
  seamLight: 40, seamLightRangeM: 14,
  seamClearM: 9,               // that light keeps this far from the player
  // the Goodwins' house
  transformSec: 16,             // length of the whole change from poor to rich
  // the works
  beltMps: 0.35,
  pressEverySec: 2.4,
  // staging
  pushMps: 0.06,               // default creep of a held shot
  revealSec: 3,
  hushSec: 0.8,                // silence before a heavy moment
  on: { faceLight: true, crowd: true, idleMotion: true, halos: true },
};
