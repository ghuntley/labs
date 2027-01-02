// Feel values for the act's own mechanics. Units are in the names.
export const T = {
  // shared
  inputBufferSec: 0.18,
  mercySec: 1.0,
  hitStopSec: 0.06,
  assistAfterSec: 25,          // after this long in one mechanic, help ramps up
  easyMul: [0.7, 1, 1.25],     // pressure by difficulty
  windowMul: [1.5, 1, 0.85],   // timing generosity by difficulty
  quickSec: 1.2,

  // road driving and galloping
  ride: { cruiseMps: 13, boostMps: 19, accelPerSec: 2.2, steerMps: 9, steerRespPerSec: 9, jumpHeightM: 1.8, jumpApexSec: 0.42, coyoteSec: 0.12, bufferSec: 0.15,
    bumpSlowMul: 0.45, bumpSec: 0.7, hurtHalfM: 0.7, pickHalfM: 1.8, camBackM: 6.4, camUpM: 2.9, camLookM: 10, camLookUpM: 0.9, camFovDeg: 58, camFovBoostDeg: 8, leanRad: 0.25 },
  cart: { cruiseMps: 12, boostMps: 16, accelPerSec: 1.4, steerMps: 6.5, steerRespPerSec: 6, jumpHeightM: 1.2, jumpApexSec: 0.38, coyoteSec: 0.12, bufferSec: 0.15,
    bumpSlowMul: 0.5, bumpSec: 0.8, hurtHalfM: 1.0, pickHalfM: 2.2, camBackM: 10.5, camUpM: 4.4, camLookM: 12, camLookUpM: 0, camFovDeg: 56, camFovBoostDeg: 6, leanRad: 0.08 },

  // timing gauge
  gauge: { sweepPerSec: 0.9, zone: 0.2, perfect: 0.07, missPauseSec: 0.35, growPerMiss: 0.05 },
  // cranking / stirring
  crank: { perTap: 0.07, perHold: 0.32, perTurn: 0.12, decayPerSec: 0.06 },
  // charge and release
  charge: { fillSec: 1.3, zoneLo: 0.68, zoneHi: 0.9 },
  // catching
  catcher: { speed: 1.5, respPerSec: 14, radius: 0.16, spawnSec: 0.9, driftPerSec: 0.25 },
  // food fight
  duel: { lanes: 3, moveRespPerSec: 16, throwCoolSec: 0.38, flySec: 0.75, foeFlySec: 1.15, foeGapSec: [1.5, 2.3], telegraphSec: 0.55, foeMoveSec: 1.6, hp: 10, hurt: 0.12, regenPerSec: 0.02 },
  // patience
  calm: { drainPerSec: 0.09, breathePerSec: 0.22, breathSec: 2.4, pokeCost: 0.08 },
  // stealth
  sneak: { fillPerSec: 0.9, drainPerSec: 0.4, crouchMul: 0.6, rangeM: 6, fovRad: 1.3 },
  // herding
  herd: { pushM: 3.2, fleeMps: 3.2, wanderMps: 1.2 },
  // flight
  flight: { speedMps: 24, steerMps: 12, spanM: 9, ringR: 4.5, camBackM: 13, camUpM: 4.5 },
  // climbing
  climb: { stepM: 1.2, slipPerSec: 0.5, windowSec: 1.4 },
  // dodging on foot inside a mechanic
  dodge: { speedMps: 6, warnSec: 1.0, radiusM: 1.6, gapSec: 0.9 },
};
