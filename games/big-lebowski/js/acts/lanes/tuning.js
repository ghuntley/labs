// Feel of the games in the alley chapters. Units in the names.
export const K = {
  bufferMs: 220,

  // keeping cool through a rant
  coolStart: 0.65, coolGainPerSec: 0.3, coolDrainPerSec: 0.06, coolJab: 0.2, coolJabHeld: 0.07, coolJabEverySec: 2.2, coolGood: 0.66,

  // nodding along
  nodEverySec: 1.6, nodGoodMs: 320, nodPerfectMs: 120,

  // scribbling on a score sheet
  scribbleStrokes: 10,

  // walking and talking
  strollMinMps: 0.6, strollMaxMps: 1.7,

  // showboating
  danceBpm: 104,

  // polishing a ball
  polishStrokes: 12,

  // the ringing phone
  ringEverySec: 3.4, ringVolume: 0.3, ringQuietVolume: 0.12,
  smotherRings: 4, smotherLeadSec: 1.4, smotherOnSec: 1.5, smotherOffSec: 1.3, smotherTirePerSec: 0.3, smotherRestPerSec: 0.6, smotherGood: 0.55,

  // keeping a straight face
  pokerZone: 0.4, pokerDriftPerSec: 1.1, pokerPushPerSec: 2.6,

  // at the bar
  swirlKick: 3.2, swirlCruise: 7, swirlMax: 12, swirlMin: 3, swirlDragPerSec: 1.1,
  breathSec: 4.4, breathPoints: 10,

  // counting loose change
  coinGoodMs: 300, coinPerfectMs: 110, coinPeriodSec: 1.1,

  // the standoff tug over the score sheet
  tugPushPerSec: 0.9, tugPullPerSec: 0.75, tugHoldSec: 0.9, tugZone: 0.62,

  // the brawl
  brawl: {
    stepHz: 120, arenaM: 4.6, bodyM: 0.75,
    moveMps: 2.8, swingMoveMul: 0.55, accelPerSec: 12, turnPerSec: 11,
    // the bag on its handle: a weight on a tether from the chest
    pivotM: 1.3, armM: 0.95, bagRadiusM: 0.16, gravity: 9.8, bagDampPerSec: 1.2, restPullPerSec2: 14, restAheadM: 0.32,
    // swinging: each press drives the bag round; pressing again while it still moves builds momentum
    swingMps: 6, swingGainMps: 1.3, swingDrive: 60, swingArcRad: 2.9, swingHeightM: 1.0, swingDriveSec: 0.45, swingCoolSec: 0.5, chainSec: 1.1, chainMax: 3, maxBagMps: 11,
    hitSpeedMps: 3.2, heavySpeedMps: 8.2, hitReachM: 0.55, hitBounce: -0.25, magnetM: 2.8, lungeMps: 3.4, lungeStopM: 1.05,
    // dodging
    dodgeMps: 7.5, dodgeSec: 0.24, dodgeSafeSec: 0.45, dodgeCoolSec: 0.4, perfectDodgeSec: 0.22, counterSec: 1.6,
    // the kicker
    foeMps: 2.4, foeKeepM: 1.9, foeCircleMps: 1.1, firstWaitSec: 3, gapSec: 1.3, gapMinSec: 0.7,
    warnSec: 0.8, warnMinSec: 0.6, firstWarnMul: 1.5, trackUntil: 0.6,
    kickReachM: 1.7, kickConeRad: 0.6, kickSec: 0.45, kickStepMps: 2.5, recoverSec: 1.2,
    highReachM: 1.8, highConeRad: 1.0, highWarnMul: 1.2,
    flyWarnSec: 1.05, flyDistM: 4.2, flySec: 0.5, flyWidthM: 0.6, flyFromM: 2.6, flyRecoverSec: 1.6,
    hurtRadiusM: 0.25, mercySec: 1.5, stunSec: 0.45, hurtPushMps: 4,
    // progress
    hp: 18, lightHit: 1, heavyHit: 1.7, counterMul: 1.3, reelSec: 0.55, heavyReelSec: 0.9, maxSec: 80, tireAfterSec: 45, tirePerSec: 0.3,
    // while guarding he turns most swings aside; each one wears the guard down
    guardChip: 0.12, guardBreak: 4, guardBreakHit: 1.0, openHits: 2,
    hitStopMs: 60, heavyStopMs: 120, knockMps: 3.5, heavyKnockMps: 6, shakeLight: 0.25, shakeHeavy: 0.5, endSec: 1.6,
    axisSlackRad: 0.45, homePull: 0.25,
    camDistM: 4.5, camHeightM: 1.9, camAimM: 0.6, camFrameM: 3.7, camTallFrameM: 3.8, camTurnPerSec: 1.6, camSwingRad: 0.6, camFovDeg: 42,
  },
};
