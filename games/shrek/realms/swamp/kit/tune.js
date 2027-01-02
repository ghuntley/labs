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
  // cameras for activities and comic beats, in body heights
  actCamDist: 1.55, actCamAngle: 0.85, actCamFov: 40, beatCamDist: 1.6, groupCamZoom: 0.85, chaseCamBack: 1.9, chaseCamUp: 1.0, chaseCamSide: 0.45, chaseCamAhead: 0.8,
  // walking and talking
  strollMinMps: 1.1, strollMaxMps: 2.6, strollStopSec: 10, strollMaxStops: 2, strollSideM: 3, strollLegM: 30, strollBendM: 4, strollPauseSec: 2.2, strollPauseEvery: 4,
  strollLeadM: 3.5, strollWaitM: 9, tailSec: 5, tailInPlaySec: 9,
  // how far an activity may stretch to carry its conversation
  stretchMax: 2, stretchTailSec: 1.5, tugMaxSec: 8, mashMaxSec: 8,
  // hands on people and things
  patSec: 0.7, patBeatSec: 0.14, claspSec: 0.35, liftReachSec: 0.35,
  // reactions to choices
  reactSec: 0.9,
  // quick mode length for tests
  quickSec: 1.2,
  // toggles for optional feel layers
  on: { shake: true, hitStop: true, dust: true, idleLife: true, lookAhead: true, bodyToys: true, strollPauses: true, coverWarps: true },
};
// Set-piece moves.
export const MOVE = {
  bouncePeriodSec: 1.1, bounceWindow: 0.22, bounceGain: 0.2, bounceHeightM: 1.4,
  swingPeriodSec: 2.4, swingPump: 0.16, swingLoss: 0.03,
  haulMps: 1.6, haulMinSec: 3.5, haulTalkSec: 5.5, haulTapsPerSec: 3, haulSlowest: 0.7, haulHoldRate: 0.8, haulSlipPerSec: 0.03, haulIdleSec: 1.2, haulCreepPerSec: 0.25,
  critterFleeMps: 3.2, critterScareM: 5, critterTireSec: 3,
  coaxMps: 2.2, coaxGapM: 4,
};

// Beats per minute of each music cue, mirroring audio/cues.js so rhythm games land on the beat.
export const TEMPO = {
  title: 96, fairytale: 84, romp: 124, mischief: 112, swamp: 88, sneaky: 100, chase: 152, whimsy: 132, villain: 92, gameshow: 128,
  duloc: 120, fanfare: 112, brawl: 140, travel: 108, dread: 60, peril: 132, dragon_theme: 76, escape: 156, romance_comic: 138, tender: 72,
  stars: 66, morning: 96, folkdance: 120, kungfu: 136, courtship: 104, longing: 70, sorrow: 60, resolve: 84, flight: 120, wedding: 80,
  suspense: 90, triumph: 116, party: 120, lullaby: 72,
};

// Notes per minute for songs sung over `perform`, by chapter. DuLoc's waltz is 200 in 3/4, one note a bar.
export const SONG = { duloc: 200 / 3, merrymen: 120, everafter: 120 };
