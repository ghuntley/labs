// Local controller tuning. No settings, queues or timers go on the wire.
export const tuning = {
  stepSec: 1 / 120,
  clockToleranceSec: 1e-9,
  maxCatchUpSec: 0.5,

  newestDirectionEnabled: true,

  aerialBufferEnabled: true,
  aerialBufferSec: 0.16,

  latePumpEnabled: true,
  pumpGraceSec: 0.1,
  pumpZoneM: 9,
  tuckChargeSec: 0.7,
  minRolloutMps: 10.5,
  minGapRolloutMps: 13,
  minPumpRatio: 0.35,
  pumpBoostMps: 2.6,
  pumpLiftMps: 2.1,
  pumpPoints: 250,

  // Time to close 90% of the gap to the requested ground velocity.
  quickCarveEnabled: true,
  carveStartSec: 0.12,
  carveStopSec: 0.07,
  carveReverseSec: 0.055,
  carveSpeedMps: 4.8,
  airSteerMps: 2.1,
  stuntSteerMps: 0.7,
  barResponsePerSec: 12,
  groundResponsePerSec: 7,
  airResponsePerSec: 3,

  // Default for a new rider. The OS and the local Reduce motion switch
  // can request a steady camera without changing the race simulation.
  steadyCameraEnabled: false,
};
