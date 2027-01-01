// Every number that shapes how Just Send It! feels.
// Feeling: the giddy rush of ignoring the committee in your head, hurling
// yourself at the obvious bold move and watching the universe catch you.
// Distances in metres (M), times in seconds (Sec) or milliseconds (Ms),
// speeds in metres per second (Mps). `s` runs along the track, `x` across it.

export const T = {
  // Switches for the main feel patterns, so each can be compared on and off.
  feel: {
    buffer: true, coyote: true, magnetism: true, hitStop: true, shake: true,
    slowMo: true, speedFov: true, squash: true, nearMiss: true, rubberBand: true,
    mercy: true, duck: true,
  },

  // Simulation
  stepSec: 1 / 60,
  halfWidthM: 6.5,
  laneM: 4.2,
  hurtHalfM: 0.38, // about 70% of the drawn body

  // Running
  baseMps: 21,
  lowVibesMps: 16.5,
  highVibesMps: 24,
  fullSendMps: 29,
  accelMps2: 16,
  brakeMps2: 30,
  boostDecayMps2: 5, // earned speed bleeds away slowly
  maxMps: 40,

  // Steering: quick start, quicker stop, fastest reversal
  steerMps: 13.5,
  steerAccelSec: 0.08,
  steerStopSec: 0.06,
  steerTurnSec: 0.04,
  airSteerRatio: 0.8,
  stickDeadZone: 0.18,
  stickCurve: 1.5,

  // Neutral SEND on the ground: a bounding hop that clears hurdles
  hopHeightM: 1.7,
  hopApexSec: 0.27,
  fallGravityRatio: 1.6,
  hopCooldownSec: 0.12,

  // Forgiveness
  bufferMs: 180,
  coyoteMs: 140, // a press just after the brink still counts as on time
  magnetM: 1.1, // extra sideways reach when choosing a target
  pickupReachM: 1.5,
  magnetPerkReachM: 5,
  mercySec: 1.3,

  // Moments of commitment
  lessonScale: 0.4, // first-race slow motion while a new prompt is explained
  windowSec: 1.15, // the call to send opens this long before the brink
  fearlessSec: 0.6, // committing within this long of the call is FEARLESS
  spamWindowSec: 1.6,
  spamLimit: 2, // this many empty hops just before a call forfeit FEARLESS
  kickHalfM: 2.3,

  // Leaps
  chargeMps: 60,
  chargeMaxSec: 0.32,
  brinkM: 1.5, // hesitating racers stop this far short of the edge
  flyMps: 30,
  flyFearlessMps: 32,
  flyScrappyMps: 26,
  flyLateMps: 22,
  flyApexM: 6,
  flyFearlessApexM: 7.5,
  megaApexM: 15,
  landPadM: 8,
  chainOpenSec: 0.4, // a helper can be grabbed this early
  chainPerfectSec: 0.11,
  chainLateSec: 0.16,
  exitBoostMps: 5,
  fearlessBoostMps: 8,
  chainBoostMps: 1.5,

  // Smashes, rides, doors
  bargeMps: 36,
  smashBoostMps: 5,
  rideSec: 2.3,
  rideMps: 33,
  doorWindowSec: 1.7,
  doorWaffleLimit: 3,
  waffleGraceSec: 0.45,

  // Hesitation
  stallMaxSec: 1.8,
  stallDrainPerSec: 14,
  fumbleSec: 1.4, // the slow, undignified way across
  queueMps: 9,
  trapMps: 11,
  trapDrainPerSec: 16,

  // Getting hit
  stumbleSec: 0.75,
  stumbleRatio: 0.45,
  hitVibes: 14,
  stampWarnSec: 1.05,
  stampRadiusM: 1.9,
  nearMissM: 1.3,

  // Vibes
  vibesStart: 40,
  vibesLow: 25,
  vibesHigh: 70,
  vibesFearless: 5,
  vibesSent: 3.5,
  vibesChain: 2,
  vibesSpark: 0.25,
  vibesNear: 2,
  vibesSnapBack: 14, // first clean send after bottoming out
  fullSendSec: 8,
  fullSendWarnSec: 2,
  vibesAfterFull: 20,

  // Scoring
  pts: {
    spark: 10, fearless: 200, sent: 100, scrappy: 50, late: 20, chain: 100, perfectChain: 150,
    pin: 20, near: 50, button: 250, gold: 500, ride: 150, door: 150, train: 100, shove: 150,
    mega: 400, boss: 1500,
  },
  finishPts: [4000, 3000, 2200, 1600, 1200, 900, 700, 500],
  comboStep: 7, // clean moves per extra multiplier step
  comboMax: 4,
  maxScore: 200000,

  // Race flow
  countdownSec: 3,
  bots: 5,
  rubberBandRatio: 0.07,
  trainWindowSec: 0.9,
  trainRangeM: 22,
  draftRangeM: 14,
  draftMps: 2.5,
  shoveRangeM: 3,

  // Impact and camera
  hitStopLightMs: 45,
  hitStopHeavyMs: 90,
  slowMoScale: 0.35,
  slowMoSec: 0.7,
  traumaDecayPerSec: 1.6,
  shakeMaxM: 0.45,
  shakeMaxDeg: 1.6,
  camBackM: 8.6,
  camUpM: 4.4,
  camLookM: 10,
  camFollowK: 7,
  camSideK: 4.5,
  fovDeg: 62,
  fovFastDeg: 74,
  fovK: 3,
};

export const hopGravity = () => (2 * T.hopHeightM) / (T.hopApexSec * T.hopApexSec);
export const hopSpeed = () => (2 * T.hopHeightM) / T.hopApexSec;
