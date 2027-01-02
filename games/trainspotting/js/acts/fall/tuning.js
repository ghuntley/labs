// Feel values for the bespoke moments of `fall` and `london`. Units are in the names.
export const K = {
  // waking on the trolley
  wakePerPress: 0.09, wakeDrainPerSec: 0.16, wakeGraceSec: 1.5, wakeLimitSec: 14,
  // keeping your eyes open in the back of a cab
  lidsClosePerSec: 0.35, lidsOpenPerSec: 0.9, lidsSec: 9,
  // the stretching bedroom
  stretchStartM: 12, stretchWalkMps: 2.2, stretchCreepMps: 1.1, stretchSurgeEverySec: 3.0, stretchWarnSec: 0.9, stretchSurgeSec: 1.2,
  stretchSurgeMps: 4.5, stretchBraceK: 0.12, stretchMaxM: 18, stretchTireSec: 45, stretchReachM: 1.1,
  // postcards
  snapWindowMs: 260, snapEverySec: 1.6,
  // the dawn walk
  strideEverySec: 0.87, strideWindowMs: 220,
};
