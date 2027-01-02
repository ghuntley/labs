// Feel values for the bespoke moments of `fall` and `london`. Units are in the names.
export const K = {
  // waking on the trolley
  wakePerPress: 0.09, wakeDrainPerSec: 0.16, wakeGraceSec: 1.5, wakeLimitSec: 14,
  // keeping your eyes open in the back of a cab
  lidsClosePerSec: 0.35, lidsOpenPerSec: 0.9, lidsSec: 9,
  // the stretching bedroom
  stretchStartM: 12, stretchWalkMps: 2.2, stretchCreepMps: 1.1, stretchSurgeEverySec: 3.0, stretchWarnSec: 0.9, stretchSurgeSec: 1.2,
  stretchSurgeMps: 4.5, stretchBraceK: 0.12, stretchMaxM: 18, stretchTireSec: 45, stretchReachM: 1.1,
  // postcards: the viewfinder drifts and the shutter wants the subject centred
  snapDriftRad: 0.16, snapDriftPerSec: 1.5, snapSteerPerSec: 0.5, snapZoneRad: 0.045, snapHoldSec: 1.3, snapLimitSec: 9, snapSettlePerSec: 0.06,
  // cheering a horse home
  raceSec: 16, racePerPress: 0.07, raceDrainPerSec: 0.22, raceCatchUp: 0.12,
  // whispering through a eulogy
  whisperSec: 5, whisperWatchEverySec: 2.6, whisperWarnSec: 0.7, whisperWatchSec: 1.4, whisperGraceSec: 0.3, whisperHeatPerSec: 1.1, whisperCoolPerSec: 0.5,
  // sizing up the others on the night coach
  glanceTurnPerSec: 1.8, glanceZoneRad: 0.22, glanceHoldSec: 0.5,
  // four abreast across the traffic
  strutMps: 3.0, strutNearM: 3.2, strutSlowScale: 0.35, strutSlowSec: 0.5, strutBrakeM: 7, strutChatEverySec: 4,
  // keeping your nerve while the buyer takes his time
  nerveSec: 10, nerveDriftPerSec: 0.9, nervePushPerSec: 2.4, nerveZone: 0.32, nerveJoltEverySec: 2.4, nerveJolt: 0.9, nerveWarnSec: 0.6, nerveOutSec: 6,
  // the dawn walk
  strideEverySec: 0.87, strideWindowMs: 220,
};
