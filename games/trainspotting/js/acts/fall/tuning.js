// Feel values for the bespoke moments of `fall` and `london`. Units are in the names.
export const K = {
  // waking on the trolley
  wakePerPress: 0.09, wakeDrainPerSec: 0.16, wakeGraceSec: 1.5, wakeLimitSec: 14,
  // keeping your eyes open in the back of a cab
  lidsClosePerSec: 0.35, lidsOpenPerSec: 0.9, lidsSec: 9,
  // the stretching bedroom
  stretchM: 16, stretchGrowPerSec: 0.9, stretchWalkMps: 2.3, stretchPushMps: 1.6, stretchSurgeEverySec: 3.2, stretchSurgeSec: 1.1, stretchSurgeMps: 5, stretchWarnSec: 0.8, stretchMaxM: 26,
  // the quiz buzzer
  buzzWindowSec: 1.6,
  // postcards
  snapWindowMs: 260, snapEverySec: 1.6,
  // the dawn walk
  strideEverySec: 0.87, strideWindowMs: 220,
};
