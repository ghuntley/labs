// Feel tuning for the quest chapters' own mechanics. Units in the names.
export const TUNE = {
  ease: [1.4, 1, 0.85],              // tolerance scale per difficulty
  on: { assist: true, mercy: true, buffer: true },
  mercyAfterMisses: 3,               // widen windows after this many misses
  mercyWidenFrac: 0.35,
  bufferSec: 0.15,
  tallLiftFrac: 0.07,                // how far portrait play shots raise their subject

  // timing bar
  sweepPerSec: 0.9, sweepZoneFrac: 0.2, sweepPerfectFrac: 0.35, sweepCoolSec: 0.35,
  // hold and release
  chargeFillSec: 1.3, chargeZoneFrac: 0.22, chargeOverSec: 0.5,
  // following a wisp with the cursor
  traceRadius: 0.13, traceFillSec: 3.2, traceDrainPerSec: 0.12, traceAssistK: 2.5, traceStickK: 1.5,
  // shushing hecklers
  hushWindowSec: 2.4, hushGapSec: 0.7,
  // carrying something wriggly
  carryDriftPerSec: 0.9, carryPushPerSec: 2.4, carryDampK: 2.2, carrySpeedMul: 0.75, carryGraceSec: 0.8,
  // cranking
  crankPerStroke: 0.07, crankDecayPerSec: 0.05,
  // rope swing
  swingPumpK: 0.16, swingDampK: 0.05, swingGravity: 9.8, swingReleaseRad: 0.7, swingAutoK: 0.06,
  // steering the ship
  helmTurnMps: 11, helmGripK: 3, helmSpeedMps: 20, helmHalfWidthM: 16, helmHitSlowSec: 1, helmNearM: 3,
  // dodging in lanes
  dodgeWarnSec: 1.1, dodgeMoveK: 14, dodgeInvSec: 0.8,
  // searching with the spyglass
  scopeTurnK: 1.4, scopeLockSec: 0.7, scopeConeRad: 0.09,
  // breathing / blowing
  puffPerPress: 0.16, puffDecayPerSec: 0.12,
  // follow spot
  spotHoldSec: 0.9, spotRadius: 0.11, spotFollowK: 7, spotStickK: 1.3,
  // galloping on the spot through rolling scenery
  paradeSpeedMps: 8, paradeGapSec: 1.35, paradeLeadM: 16, paradeSlashM: 3.6, paradeHopSec: 0.75, paradeHopM: 1.5, paradeBufferSec: 0.15,
  // hopping between swaying platforms
  hopWindowM: 0.9, hopSwayM: 1.6, hopSwayHz: 0.4, hopSec: 0.7,
  // holding a crowd's attention
  swayDrainPerSec: 0.09, swayPerPress: 0.4,
  // hazards in the world
  hazardWarnSec: 1.2, hazardKnockMps: 9,
};
