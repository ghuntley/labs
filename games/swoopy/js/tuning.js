// Every feel and rules number for Swoopy Boi. Units live in the names.
// The swoop arc is specified by shape; lift and launch speed derive from it.

export const T = {
  clock: {
    stepHz: 120,
    maxCatchUpSec: 0.25,
  },

  // The play window. x runs along the street, y is height above the footpath.
  arena: {
    perchXM: 6.3,        // hover points either side of centre
    perchYM: 6.1,
    spawnXM: 11.5,       // pedestrians enter here, off the right edge
    exitXM: -11.5,
    viewHalfM: 8.6,      // half width the desktop camera frames
  },

  flight: {
    dropM: 4.45,         // perch to the bottom of the arc
    halfSec: 0.95,       // perch to the bottom of the arc
    glideMps: 6.5,       // drift back to a perch after an early pull-up
    glideEasePerSec: 7,
    launchSpanMinRatio: 0.72, // off-perch launches may shorten or stretch
    launchSpanMaxRatio: 1.2,  // the horizontal run to land near the far perch
    pullUpMps: 10,       // added to vertical speed by a second tap
    pullUpMinMps: 5.5,   // a pull-up always climbs at least this fast
    pullUpMaxMps: 13,
    pullUpMinSec: 0.08,  // ignore a double-fire on the same press
    bufferSec: 0.22,     // a tap just before reaching the sky queues the next swoop
    hurtKickMps: 7,      // upward shove when whacked
  },

  hit: {
    reachXM: 0.3,       // generous padding around a target
    reachYM: 0.25,
    hurtXM: 0.12,        // tight padding around a hazard
    hurtYM: 0.1,
    mercySec: 1.2,
    perfectBandM: 0.07,  // "sweet spot": contact this close to the arc bottom
    shaveSec: 0.55,      // pull up this soon before a hazard for a close shave
  },

  score: {
    basePts: 20,
    repeatCap: 5,        // same person, again and again
    chainCap: 6,         // nth person in one swoop
    ambushMult: 5,      // armed postie from behind
    ambushCapPts: 600,
    perfectPts: 30,
    shavePts: 80,
    streakMin: 3,
    streakPts: 40,      // per hit, paid on return to the sky
    guardAmbushPts: 400,
    maxPts: 9_999_990,
  },

  lives: {
    classic: 3,
    assist: 5,
    race: 3,
    groundedSec: 4,      // race: time out after losing every feather
  },

  poop: {
    count: 10,
    gravityMps2: 11,
    carryRatio: 0.35,    // share of the bird's horizontal speed inherited
    cooldownSec: 0.35,
    reachXM: 0.45,
    targetPts: 150,
    hazardPts: 300,
    cassowaryPts: 2500,
    splatSec: 6,
  },

  boost: {
    maxCharge: 100,
    perHit: 3.2,
    perChain: 1.6,         // extra for each earlier hit in the same swoop
    perAmbush: 8,
    decayDelaySec: 4,
    decayPerSec: 2,
    hurtLoss: 20,
    cassowaryMps: 8.5,
    cassowaryStartXM: -11,
    cassowaryEndXM: 12,
    cassowaryReachM: 0.9,
    cassowaryPts: 150,
    cassowaryHazardPts: 300,
  },

  crowd: {
    gapStartSec: 3.4,
    gapEndSec: 2.4,
    rampSec: 180,
    clusterChance: 0.28,
    clusterGapM: 1.15,
    postieEverySec: 7.5,
    postieArmedChance: 0.5,
    cyclistFirstSec: 16,
    cyclistEverySec: 13,
    cyclistEveryEndSec: 6.5,
    cyclistWarnSec: 1.4,
    grumpEverySec: 26,
    rareEverySec: 34,
    flinchSec: 0.55,
    fleeSec: 2.6,
    guardChance: 0.6,
    guardSec: 7,
    guardTurnSec: 2.2,
    maxActive: 22,
  },

  classic: {
    // Score needed to move on to each district.
    districtPts: [0, 2500, 7500],
    grumpFromPts: 1500,
    transitSec: 2.6,
    overDelaySec: 1.5,
  },

  race: {
    countdownSec: 3,
    legSec: 28,
    transitSec: 3,
    legs: 3,
    intermissionSec: 5,
    rankedJoinSec: 10,   // later drop-ins race for fun, unranked
    seats: 8,
    fieldSize: 4,        // AI magpies fill the field up to this many
    sendHz: 10,
    interpSec: 0.12,
  },

  feel: {
    hitStopSec: 0.045,
    ambushStopSec: 0.09,
    hurtStopSec: 0.12,
    slowMoScale: 0.3,
    slowMoSec: 0.7,
    traumaHit: 0.16,
    traumaAmbush: 0.35,
    traumaHurt: 0.7,
    traumaDecayPerSec: 1.8,
    shakeM: 0.35,
    shakeRollRad: 0.025,
    flashSec: 0.09,
    squashRatio: 0.18,
    squashReturnPerSec: 14,
    camFollowPerSec: 3.2,
    camLeadM: 0.9,
    camDropM: 0.35,
    fovKickDeg: 3.5,
    fovEasePerSec: 5,
    speedFxFromMps: 8,
    speedFxFullMps: 13,
    popupSec: 1.1,
    bubbleSec: 1.7,
    bubbleChance: 0.55,
    bubbleGapSec: 1.1,
    countUpSec: 0.8,
    retryLockSec: 0.6,
    hintAfterMisses: 3,
    vibrateHitMs: 18,
    vibrateHurtMs: 120,
  },

  switches: {
    buffer: true,
    mercy: true,
    perfect: true,
    shave: true,
    hitStop: true,
    slowMo: true,
    spanFit: true,
  },
};

// Derived arc constants.
export const ARC = {
  liftMps2: (2 * T.flight.dropM) / (T.flight.halfSec ** 2),
  launchMps: (2 * T.flight.dropM) / T.flight.halfSec,
  runMps: T.arena.perchXM / T.flight.halfSec,
  bottomYM: T.arena.perchYM - T.flight.dropM,
  fullSec: 2 * T.flight.halfSec,
};

export const RACE_SEC = T.race.legs * T.race.legSec + (T.race.legs - 1) * T.race.transitSec;
export const STEP = 1 / T.clock.stepHz;
