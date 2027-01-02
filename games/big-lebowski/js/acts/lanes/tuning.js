// Feel of the games in the alley chapters. Units in the names.
export const K = {
  bufferMs: 220,
  guardSec: 0.2,

  // keeping cool through a rant
  coolStart: 0.65, coolGainPerSec: 0.3, coolDrainPerSec: 0.06, coolJab: 0.2, coolJabHeld: 0.07, coolJabEverySec: 2.2, coolGood: 0.66,

  // nodding along
  nodEverySec: 1.6, nodGoodMs: 320, nodPerfectMs: 120,

  // scribbling on a score sheet
  scribbleStrokes: 10,

  // walking and talking
  strollMps: 1.15, strollLeadM: 1.6, strollCamDistM: 4.2,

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
    arenaM: 5.2, moveMps: 2.7, accelPerSec: 14, turnPerSec: 12,
    // the bag on its handle
    armM: 0.95, gravity: 9.8, bagDampPerSec: 0.9, swingDrive: 46, swingDriveSec: 0.32, swingCoolSec: 0.55,
    hitSpeedMps: 3.6, heavySpeedMps: 6.2, hitReachM: 0.62, windUpSec: 0.7, windUpMul: 1.5, magnetM: 2.6, magnetConeRad: 1.1, lungeMps: 3.2,
    // dodging
    dodgeMps: 7.5, dodgeSec: 0.26, dodgeSafeSec: 0.42, dodgeCoolSec: 0.45, perfectDodgeSec: 0.22,
    // the kicker
    foeMps: 2.3, foeKeepM: 1.9, warnSec: 0.85, warnMinSec: 0.6, kickReachM: 1.55, kickConeRad: 0.75, kickSec: 0.5, recoverSec: 1.15, gapSec: 0.9,
    lungeWarnSec: 1.0, lungeDistM: 3.6, lungeSec: 0.45, lungeWidthM: 0.7,
    hurtRadiusM: 0.3, mercySec: 1.4, stunSec: 0.5,
    // progress
    hp: 7, lightHit: 0.6, heavyHit: 1.3, counterHit: 1.6, maxSec: 75, tireAfterSec: 40,
    hitStopMs: 70, heavyStopMs: 120, knockMps: 4.5, shakeLight: 0.25, shakeHeavy: 0.5,
    camDistM: 5.2, camHeightM: 2.5,
  },
};
