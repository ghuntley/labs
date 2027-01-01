// Farty Bird feel tuning. Distances are world units (u); the flight corridor
// is 640u tall. Times are seconds unless the name ends in Ms.
export const T = {
  // Simulation
  stepSec: 1 / 120,
  maxFrameSec: 0.1,

  // World
  skyU: 640,
  birdScale: 1.25, // drawn size; the body is about 26u in radius at 1x
  hurtRadiusU: 16, // well inside the drawing
  cornerNudgeU: 9, // a clipped corner slides past instead of killing
  ceilingU: 14,
  startYU: 300,

  // Toot: height and time to apex define gravity and launch speed.
  hopHeightU: 84,
  hopApexSec: 0.29,
  fallGravityMul: 1.18,
  maxFallU: 760,
  tootBufferSec: 0.12, // a press just before control returns still counts
  minTootGapSec: 0.05,

  // Rip: keep holding after a toot to ride one long continuous blast.
  ripDelaySec: 0.16,
  ripMinSec: 0.8, // once lit, a rip always lasts this long
  autoRipSec: 0.8, // length of a rip fired by double tap or second key
  doubleTapSec: 0.28,
  ripRiseU: -30, // cruise vertical speed with nothing ahead
  ripGripPerSec: 18,
  ripSteer: 6.5, // how eagerly a rip lines up with the way through
  ripSteerMaxU: 380,
  ripLookU: 420,
  ripDrainPerSec: 40,
  ripMinGas: 33, // one of three pips
  ripReachU: 125, // stink aura radius while ripping
  ripRamU: 50, // brittle walls burst this far ahead of the beak
  gasMax: 99,
  gasStart: 33,
  gasPerGate: 1,
  gasPerBean: 2,
  gasPerFeast: 33,
  gasPerLoot: 12,
  gasPerShave: 4,
  gasPerSnob: 4,
  gasTricklePerSec: 0,

  // Exhaust from a single toot, measured from the bird's rump.
  puffReachU: 70,
  puffDropU: 40,

  // Course
  speedStartU: 235,
  speedMaxU: 300,
  speedRampSec: 110,
  firstGateSec: 2.6,
  gateEverySec: 1.5,
  gateEveryMinSec: 1.28,
  gateWidthU: 92,
  gapStartU: 236,
  gapMinU: 172,
  gapRampGates: 55,
  shiftStartU: 120,
  shiftMaxU: 215,
  edgeMarginU: 70,
  biomeGates: 12,
  breatherSec: 1.5,
  plugU: 130,
  tunnelWidthU: 230,
  tunnelGapU: 160,
  moveAmpU: 55,
  movePeriodSec: 3.4,

  freshenGasLoss: 25,

  // Pickups
  pickupRadiusU: 40,
  magnetRadiusU: 62,

  // Powers
  infernoSec: 5.5,
  infernoWarnSec: 1.6,
  mercySec: 1.3,

  // Scoring
  ptsGate: 10,
  ptsBean: 2,
  ptsFeast: 10,
  ptsPerfect: 5,
  ptsShave: 10,
  ptsSnob: 15,
  ptsPest: 20,
  ptsSmash: 50,
  ptsBoom: 40,
  ptsCake: 60,
  ptsDust: 40,
  ptsGold: 60,
  perfectBandU: 16,
  shaveBandU: 9,
  streakPerMult: 4,
  maxMult: 5,
  streakGraceGates: 2,
  maxScore: 9_999_999,

  // Flock battle
  heatSec: 60,
  countdownSec: 3,
  podiumSec: 7,
  respawnSec: 1.3,
  leadMaxU: 150,
  leadDriftU: 70,
  leadPerSec: 1.5,
  leadRipU: 70,
  leadPerStreakU: 6,
  leadCatchUpU: 70, // trailing birds ride a little further forward
  dustLifeSec: 1.2,
  dustRadiusU: 46,
  blastRadiusU: 95, // lighting a rip also gasses anyone this close
  dustEverySec: 0.14,
  gassedImmuneSec: 6,
  gassedKnockU: 70,
  gassedWobbleSec: 1,
  gassedGasLoss: 15,
  battleGasTricklePerSec: 3,
  battleCatchUpGas: 4,
  flockSize: 4,

  // Flow
  deathFreezeSec: 0.11,
  deathSlowSec: 0.35,
  deathSlowScale: 0.35,
  retryLockSec: 0.75,
  resultsDelaySec: 1.05,
  smashFreezeSec: 0.05,

  // Presentation
  shakeDecayPerSec: 1.7,
  shakeMaxU: 16,
  shakeMaxRad: 0.022,
  squash: 0.26,
  springK: 260,
  springDamp: 15,
  tiltUpRad: -0.38,
  tiltDownRad: 1.0,
  tiltPerSec: 9,
  minViewU: 450,
  maxParticles: 420,
  duckDb: 5,

  // Switches for comparing feel with and without each aid.
  on: {
    cornerNudge: true,
    tootBuffer: true,
    magnet: true,
    hitStop: true,
    slowMo: true,
    fastFall: true,
    ripSteer: true,
  },
};

export const gravity = () => (2 * T.hopHeightU) / (T.hopApexSec * T.hopApexSec);
export const launch = () => (2 * T.hopHeightU) / T.hopApexSec;
export const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const damp = (k, dt) => 1 - Math.exp(-k * dt);
