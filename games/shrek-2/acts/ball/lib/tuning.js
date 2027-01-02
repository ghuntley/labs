// Feel values for act 3's own mechanics.
export const T = {
  leniency: [1.45, 1, 0.85],
  assistAfterSec: 18, assistPerSec: 0.12, giveUpSec: 45,
  lineGapSec: 0.2, banterFlushSec: 8,
  shakeLight: 0.25, shakeHeavy: 0.6, hitStopSec: 0.06, streakPitch: 0.05,
  brawlCapSec: 150,

  // hold to fill
  fillPerSec: 0.55, drainPerSec: 0.25, tapFill: 0.07,
  // pour to a line
  pourPerSec: 0.38, pourBand: 0.09, pourSpill: 1,
  // wiggle free
  wiggleGain: 0.09, wiggleDecayPerSec: 0.12,
  // losing struggle
  struggleSec: 6, struggleGain: 0.05,

  // eavesdropping
  listenFillPerSec: 0.5, peekWarnSec: 0.9, peekHoldSec: 1.3, peekGapSec: [2.5, 4.5], suspicionPerSec: 1.1, suspicionCoolPerSec: 0.3,

  // hazards on a ride
  boltGapSec: 1.5, boltWarnSec: 1.25, boltRadiusM: 2.6, boltAheadJitterM: 2.5,

  // giant
  giantSpeedMul: 0.17, giantStepM: 9, giantSmashM: 7, giantCamM: 40, giantStrideShake: 0.18,
  lureNearM: 22, lureFarM: 55, lureDanceGain: 0.22, lureDecayPerSec: 0.07, lureFollowMps: 9,

  // barrage while advancing
  barrageGapSec: 1.3, barrageWarnSec: 1.6, barrageRadiusM: 7, giantLives: [99, 6, 4],

  // lowering on a string
  lowerMps: 2.2, lowerDriftMps: 1.6, lowerSteerMps: 3.2, lowerHitPadM: 0.5,

  // nose bridge
  noseGrowM: 0.9, noseRunMps: 1.1, noseWobble: 0.5,

  // climbing under falling milk
  climbMps: 3, climbSideMps: 4, spillGapSec: 1.8, spillWarnSec: 1.1, spillWidthM: 2.2, spillSetbackM: 2.5,

  // fending off kisses while dancing
  leanEverySec: 3.2, leanWindowSec: 1.1,

  // keep the heat in band
  heatRisePerSec: 0.45, heatFallPerSec: 0.22, heatBand: 0.14, heatFillSec: 7,

  // rewind
  rewindPerSec: 0.35, rewindBand: 0.05, rewindHoldSec: 0.8,

  // catching
  catchFallSec: 1.7, catchWidth: 0.11, catchMovePerSec: 0.9,

  // launch power
  launchSweepPerSec: 0.9, launchBand: 0.13,

  // carrying a tray
  trayWobblePerMps: 0.05, trayCalmPerSec: 0.5, traySpill: 1,

  // waiting out the clock
  chimeGapSec: 1.6, chimes: 6,

  // crowd work
  cheerGain: 0.2, cheerDecayPerSec: 0.06, cheerCoolSec: 0.7, cheerRangeM: 9,

  tempo: { fiesta: 120, powerballad: 120, tavern: 110, rampage: 120, chase: 150, copshow: 100 },
};
export const ease = g => T.leniency[g.difficulty] ?? 1;
