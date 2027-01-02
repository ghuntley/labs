// Feel, budgets and safety limits of the effects. Times in seconds, lengths in metres.
export const FX_TUNE = {
  // budgets at R.q.particles = 1 (the rest are per tier below)
  maxRibbonVerts: 12000, maxField: 2400,
  minBudget: 0.35,            // share of particles kept when the pool is nearly full
  maxStepSec: 0.1,            // longer frames are split
  maxCatchUpSec: 0.5,
  hitStopFlow: 0.6,           // impacts keep moving through hit stop
  cullM: 90,                  // emitters beyond this rest
  cullPerM: 12,               // ... plus this many times their size

  // light
  glowRef: 0.16, glowGain: 0.62, glowAdapt: 0.45, glowMin: 0.6, glowMax: 1.2,
  glowCover: 0.3,             // share of the background that light hides in daylight
  litFloor: 0.55,             // lit particles never sink fully into the dark
  flashGapSec: 0.34,          // at most three bright flashes a second
  flashCalm: 0.25,            // what remains of a flash with the setting at zero
  maxCover: 0.8,              // largest share of the half view height one glow may fill

  // small effects seen from afar grow a little so they still read
  legibleFrom: 3.2, legiblePow: 0.5, legibleMax: 1.6,
  // ... and shrink in close-ups so they stay inside the frame
  fitFrom: 1.1, fitMin: 0.3,

  // combat
  hitSec: 0.22, hitHeavySec: 0.38, slashSec: 0.2, pickupSec: 0.45, landSec: 0.6,
  starsSec: 2, boltSec: 0.4, beamSec: 1.5, transformSec: 2, roarSec: 0.9, breathSec: 1.1,
  markSec: 6,

  // destruction
  gravity: 14, bounce: 0.32, friction: 0.6, restSec: 7, sinkSec: 1.2, chunkRestSec: 2.5,
  maxTrisPerProp: 14000, heavyForce: 10, heavyGrow: 1.4, heavyGlow: 0.2, prepareGapSec: 0.25,
};

// Per quality level (min low medium high ultra).
export const FX_TIERS = [
  { sprites: 700, field: 0.2, chunks: 40, pieces: 40, perProp: 6, sort: false, soft: false, lit: false, shadow: false, ribbons: 0.5, lights: false },
  { sprites: 2200, field: 0.45, chunks: 90, pieces: 90, perProp: 10, sort: true, soft: true, lit: true, shadow: false, ribbons: 0.7, lights: true },
  { sprites: 4000, field: 0.7, chunks: 160, pieces: 150, perProp: 13, sort: true, soft: true, lit: true, shadow: true, ribbons: 0.85, lights: true },
  { sprites: 6000, field: 1, chunks: 260, pieces: 220, perProp: 16, sort: true, soft: true, lit: true, shadow: true, ribbons: 1, lights: true },
  { sprites: 8000, field: 1.3, chunks: 320, pieces: 280, perProp: 20, sort: true, soft: true, lit: true, shadow: true, ribbons: 1, lights: true },
];
