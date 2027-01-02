// Feel values for act 2's own mechanics. Units are in the names.
export const T = {
  // Shared
  mercySec: 1.2,            // grace after a hit in bespoke hazards
  bufferSec: 0.18,          // how long an early press is remembered
  mashHoldHz: 4, mashAssistHz: 7, // taps per second while a mash button is held
  assistAfterSec: 14,       // bespoke games start helping after this long
  assistPerSec: 0.12,       // extra progress per second once help begins
  ease: [1.5, 1, 0.8],      // window multiplier per difficulty
  harm: [0.5, 1, 1.35],     // penalty multiplier per difficulty
  hitStopSec: 0.07,
  shakeLight: 0.2, shakeHeavy: 0.45,
  streakStep: 0.06,
  brawlCapSec: 75,          // a story brawl never drags on longer than this

  // Sleepless bedroom
  noiseRunPerSec: 0.32, noiseWalkPerSec: 0.07, noiseCalmPerSec: 0.16,
  noiseCreak: 0.3, noiseJump: 0.25, creakRadiusM: 0.75, creakCoolSec: 2.5, stirAt: 0.6,

  // Toss and turn / wiggle
  wiggleGain: 0.13, wiggleDecayPerSec: 0.08, wiggleDead: 0.45,

  // Steady hand (lifting, pouring)
  steadyDriftPerSec: 0.5, steadyPushPerSec: 1.1, steadyZone: 0.2, steadyFillSec: 3.5,

  // Page turning
  pageGapSec: 0.35, flipPerPress: 1, flipNeed: 14, flipDecayPerSec: 1.5,

  // Puss duel
  catEvadeM: 5, catWindupSec: 0.75, catDashMps: 16, catOpenSec: 2.6, catGapSec: 1.1, catHitR: 1.3,

  // Catching
  catchSpeed: 1.5, catchWidth: 0.16, catchFallSec: 1.7,

  // Resisting the eyes
  resistPerPress: 0.075, resistHoldPerSec: 0.3, resistPullPerSec: 0.26, resistMaxSec: 9,

  // Pursuit
  fleeMps: 5.2, fleeLeadM: 9, fleeCatchM: 2.6, fleeCamPull: 2.2, fleeCamFreeRad: 0.45, fleeGrabM: 1.3,

  // Flying books and bolts
  hazardWarnSec: 1.0, hazardRadiusM: 1.5, hazardGapSec: 0.85, hazardLives: 4,

  // Disguise
  cartSpeedMul: 0.75, suspectPerSec: 0.45, suspectCalmPerSec: 0.35, watchRangeM: 9, greetCoolSec: 1.2, greetRelief: 0.45,

  // Shelf climbing
  climbMps: 2.6, climbUpMps: 2.0, leapM: 2.2, leapSec: 0.42, climbReachM: 0.75, slipSec: 0.6,

  // Glass cutting
  cutRate: 2.6,

  // Conveyor course
  beltMps: 1.6, jetPeriodSec: 2.6, jetOnSec: 1.0, jetWarnSec: 0.6,

  // Pulley ride
  zipMps: 7.5, zipHitLean: 0.45,

  // Drinking
  sipPerSec: 0.45, sipDrainPerSec: 0.25,

  // Dizziness
  dizzySway: 0.9, dizzyRate: 1.3,

  // Clues
  glintEverySec: 3.5, glintRangeM: 16,

  // Parade
  cheerGain: 0.16, cheerDecayPerSec: 0.05, cheerCoolSec: 0.5,
};
export const ease = g => T.ease[g.difficulty] ?? 1;
export const harm = g => T.harm[g.difficulty] ?? 1;
