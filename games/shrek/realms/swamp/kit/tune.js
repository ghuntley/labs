// Feel values for the story kit's own toys and staging. Units are in the names.
export const FEEL = {
  // transitions
  cutFadeSec: 0.35, revealSec: 2.6, beatSec: 0.5, camBlendSec: 0.6,
  // impact
  shakeSmall: 0.25, shakeMedium: 0.45, shakeBig: 0.7, hitStopSec: 0.08,
  // difficulty multipliers per g.level (relaxed, normal, tough)
  ease: [0.65, 1, 1.25],
  // scrub: back-and-forth strokes
  scrubStrokeMin: 0.35, scrubPerStroke: 0.07, scrubTapGain: 0.06, scrubIdleAssistPerSec: 0.04,
  // trace: follow points with the cursor
  traceRadius: 0.16, traceDwellSec: 0.12, traceSpeedPerSec: 1.6,
  // crank: circle the stick or alternate directions
  crankPerTurn: 0.2, crankTapGain: 0.05,
  // echo: repeat a pattern
  echoShowSec: 0.55, echoGapSec: 0.2, echoMaxMisses: 3,
  // flip: cook and turn in the window
  cookPerSec: 0.32, cookLo: 0.6, cookHi: 0.88, cookBurn: 1.15,
  // catch: move a basket under falling things
  catchSpeedPerSec: 1.8, catchFallPerSec: 0.55, catchHalfWidth: 0.16, catchEverySec: 0.9,
  // sneak-stop: move only while unwatched
  creepSpeedPerSec: 0.16, creepWarnSec: 0.8, creepWatchSec: 1.6, creepFreeSec: 2.6, creepPenalty: 0.15,
  // dodge lanes
  dodgeWarnSec: 0.9, dodgeGapSec: 1.3, dodgeMercySec: 0.8,
  // keep quiet: hold against rising pressure
  hushRisePerSec: 0.22, hushFallPerSec: 0.35, hushSpike: 0.25,
  // quick mode length for tests
  quickSec: 1.2,
  // toggles for optional feel layers
  on: { shake: true, hitStop: true, dust: true, idleLife: true, lookAhead: true },
};
