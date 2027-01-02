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
  // the Goodwins' house
  transformSec: 9,             // length of the whole change from poor to rich
  panelStaggerSec: 0.08,
  // the works
  beltMps: 0.35,
  pressEverySec: 2.4,
  // staging
  pushMps: 0.06,               // default creep of a held shot
  revealSec: 3,
  hushSec: 0.8,                // silence before a heavy moment
  on: { faceLight: true, crowd: true, idleMotion: true, halos: true },
};
