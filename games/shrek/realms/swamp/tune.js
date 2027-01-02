// Feel values for the swamp chapters' own set pieces. Units are in the names.
export const SWAMP = {
  // wading after floating fish
  wadeMps: 2.2, wadeAccelPerSec: 6, wadeReachM: 1.25, wadeDriftMps: 0.25, wadeAssistSec: 14, wadeDepthM: 1.4,
  // the log slide
  slideMps: 10.5, slideHalfWidthM: 1.35, slideBlockM: 0.45, slideCamBackM: 4.6, slideCamUpM: 2.4, slideSpraySec: 0.22, slideLeadM: 9,
  // digging earwax
  waxTaps: 6,
  // the mob at night
  mobGlow: 7, torchScale: 0.6, douseStepSec: 0.06, creepSec: 9,
  prowlHalfM: 1.8, prowlMps: 2.2, prowlReachM: 0.7, prowlCoolSec: 0.9, prowlAssistSec: 10,
  roarTaps: 10, roarSec: 3.4, roarHoldSec: 1.3,
  // the refugee camp
  campRevealSec: 2.2, bellowHoldSec: 1.0, broomMps: 9, brewGlow: 4,
  herdMps: 2.6, herdAccelPerSec: 8, herdReachM: 2.6, herdCoolSec: 0.7, herdAssistSec: 9, herdFleeMps: 4.5,
  huffRatePerSec: 0.75, huffZone: [0.6, 0.9],
  pluckTaps: 9, pluckSlipPerSec: 0.12, pluckAssistSec: 7,
  lidHoldSec: 3.2, lidBuckEverySec: 1.1, lidAssistSec: 8,
  stompBeats: 8, ratMps: 1.6, rats: 12, ratM: 0.46,
  scanOpenSec: 2.2, scanRadPerSec: 1.6, scanDwellSec: 0.55, scanAssistSec: 10, scanReachRad: 0.22,
  rallyMps: 0.9, rallyCoolSec: 1.1, rallyAssistSec: 4,
  roadGlow: 8, roadMinMps: 1.0, roadMaxMps: 1.8, roadWaitSec: 2.5,
  spareBeyondM: 4.5,
  on: { spray: true, assist: true },
};
