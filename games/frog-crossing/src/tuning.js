// Every number that shapes how Leapfrog Rally feels. Distances are in tiles
// (one tile = one hop), times in seconds, speeds in tiles per second.

export const T = {
  // Simulation
  stepSec: 1 / 120,
  maxCatchUpSec: 0.25,
  halfWidthTiles: 5, // playable columns run from -5 to +5
  loopTiles: 64, // traffic wraps around this span, well outside the view

  // Hop
  hopSec: 0.13,
  hopHeightTiles: 0.42,
  hopApexAt: 0.42, // fraction of the hop spent rising; the fall is quicker
  bufferSec: 0.2,
  repeatDelaySec: 0.24,
  repeatEverySec: 0.15,

  // Charged leap
  leapCharge1Sec: 0.2, // hold this long for 3 tiles
  leapCharge2Sec: 0.46, // hold this long for 4 tiles
  leapMaxHoldSec: 1.6, // a fully wound frog lets go by itself
  leapBaseSec: 0.2,
  leapPerTileSec: 0.075,
  leapHeightBaseTiles: 0.75,
  leapHeightPerTileTiles: 0.24,
  leapCooldownSec: 0.25,
  springPips: 3, // leaps held in the legs
  springRegenSec: 2.4, // time to regrow one pip
  springPerFly: 0.34,
  springPerStyle: 0.5,
  leapClearFrom: 0.12, // airborne window in which low traffic passes beneath
  leapClearTo: 0.9,
  leapAssistTiles: 0.55, // nudge a landing onto a nearby log or pad
  airSteerTiles: 1, // one sideways correction during a leap
  bonkStunSec: 0.28,

  // Leapfrog
  leapfrogReachTiles: 0.62,
  leapfrogSec: 0.3,
  leapfrogHeightTiles: 1.15,
  leapfrogPairCooldownSec: 4,

  // Tongue
  tongueReachTiles: 3.1,
  tongueOutSec: 0.07,
  tongueBackSec: 0.11,
  tongueCooldownSec: 0.16,
  tongueBufferSec: 0.15,
  grabReachTiles: 5.2,
  grabMinAheadTiles: 1.5, // rivals nearer than this are leapfrogged instead
  grabConeRatio: 0.75, // sideways reach per tile ahead
  grabSec: 0.3,
  grabCooldownSec: 4,
  logGrabReachTiles: 3.4,
  flyPickupTiles: 0.55,

  // Forgiveness
  hurtHalfTiles: 0.24, // the frog is drawn about 0.7 wide
  hurtHalfDepth: 0.3,
  rideGraceTiles: 0.32, // how far past a log's end still counts as aboard
  flailSec: 0.7, // time to tongue your way out of the water
  flailNoHopeSec: 0.32,
  coyoteSec: 0.14, // hop away just after a pad or turtle goes under
  padSinkSec: 1.5,
  padGoneSec: 2.5,
  respawnSec: 0.85,
  shieldSec: 1.6,
  edgeLimitTiles: 5.6,

  // Near misses
  nearMissSec: 0.32,
  closeCallSec: 0.14,

  // Heron
  heronGraceSec: 5,
  heronStartGapTiles: 8,
  heronMaxGapTiles: 10,
  heronBaseSpeed: 0.6,
  heronMaxSpeed: 1.7,
  heronRampRows: 320,
  heronCreepPerRow: 0.006, // past the ramp she keeps getting quicker, forever
  heronWarnTiles: 5,
  heronFlingTiles: 5,

  // Lives and power-ups
  hearts: 3,
  maxHearts: 3,
  frenzySec: 8,
  frenzyWarnSec: 2,
  frenzyHopScale: 0.72,
  frenzyShieldSec: 1,

  // Scoring
  rowPoints: 10,
  flyPoints: 25,
  goldPoints: 250,
  nearMissPoints: 50,
  closeCallPoints: 100,
  vaultPoints: 40,
  leapfrogPoints: 80,
  grabPoints: 40,
  perfectPoints: 30,
  perfectTiles: 0.2,
  bowlPoints: 30,
  gatePoints: 250,
  placePoints: [400, 250, 150, 75],
  soloGatePoints: 150,
  cupPoints: 500,
  chainWindowSec: 3.5,
  chainPerLevel: 2,
  maxMultiplier: 5,
  chainPerRowSec: 0.12, // pushing forward keeps a chain warm, briefly
  maxScore: 9_999_999,

  // Course
  stageRows: 46,
  trainWarnSec: 1.7,
  trainSpeed: 34,

  // Rivals
  packSize: 4,
  botCatchUpTiles: 14,
  botRubberBand: 0.08,
  botLeadTiles: [-5, -1, 3, 1], // where each rival likes to sit relative to you

  // Live
  sendEverySec: 0.1,
  cupRegroupTiles: 14,

  // Feel switches. Each can be turned off to compare.
  feel: {
    buffer: true,
    coyote: true,
    assist: true,
    rescue: true,
    squash: true,
    particles: true,
    shake: true,
    hitStop: true,
    scarf: true,
  },

  // Presentation
  landKick: 5.5, // spring impulses; big moves scale these up
  takeoffKick: 5,
  springStiffness: 320,
  springDamping: 17,
  camFollowRate: 6.5,
  camSideRate: 3.5,
  camLookAheadTiles: 2.4,
  shakeDecayPerSec: 1.6,
  shakeMaxTiles: 0.35,
  shakeMaxRollDeg: 1.4,
  hitStopSec: 0.07,
  deathStopSec: 0.12,
  slowMoScale: 0.35,
  slowMoSec: 0.45,
};
