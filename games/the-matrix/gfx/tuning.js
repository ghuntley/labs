// Feel and comfort tuning for the renderer. Every timing is in seconds.
export const TUNE = {
  // Quality governor: lowers resolution first, then drops a tier.
  governor: true,
  govTargetMs: 1000 / 50,      // frame time the governor tries to hold
  govSlowMs: 1000 / 38,        // sustained frames slower than this reduce quality
  govFastMs: 1000 / 57,        // sustained frames faster than this restore resolution
  govWindowSec: 1.5,           // averaging window
  govSettleSec: 3,             // ignore frames this long after a load or tier change
  govStepDown: 0.1, govStepUp: 0.05,
  govMinScale: 0.6,
  govDropSec: 6,               // time pinned at minimum scale before dropping a tier
  govCapMs: 1000 / 30,         // cadence of battery savers that cap the frame rate
  govRegretSec: 8,             // slowing again this soon after recovering doubles the next wait

  // Exposure adaptation.
  autoExposure: true,
  adaptUpPerSec: 2.2,          // rate when the scene gets brighter
  adaptDownPerSec: 1.2,        // rate when the scene gets darker
  meterTrimLow: 0.1,           // share of the darkest and brightest parts the meter ignores
  meterTrimHigh: 0.97,
  meterBias: -0.15,            // stops added to the trimmed mean, so `key` keeps its meaning
  highlightCeiling: 3.5,       // exposed level the brightest 5% of the frame should stay under
  highlightPull: 1,            // most stops that protection may take away
  exposureReadSec: 0.15,       // how often the metered exposure is read back for R.exposure

  // Adaptive levels: remove stray light that lifts the blacks and restore missing range.
  veilRemoval: 0.6,            // share of the measured veil taken out
  veilMax: 0.3,                // never more than this share of the mean
  veilFloor: 0.2,              // level the darkest part may sit at untouched, relative to the key
  rangeStops: 4.5,             // wanted spread between the 5th and 95th percentile
  rangeGainMax: 1.2,
  levelsPerSec: 1.2,

  // Comfort. settings.flash and settings.motion scale these down to zero.
  maxFlashesPerSec: 3,
  flashGain: 1.6,
  flashLightComfort: 0.35,     // share of flashLight energy kept when settings.flash is 0
  strobeMaxHz: 3,
  motionBlurShutter: 0.5,      // fraction of the frame interval
  motionBlurMaxPx: 28,         // at 1080p
  damagePulseHz: 1.4,
  glitchHz: 14,

  // Depth of field. aperture 1 maps to this f-number-like strength.
  dofStrength: 1.0,
  dofBoost: 1.6,               // exaggeration over a physical 35 mm lens
  dofMaxPx: 14,                // at 1080p
  dofFocusPerSec: 10,

  fxaa: true,

  // Atmosphere. Authored fog above the knee is compressed; its colour is held near the scene's level.
  fogKneeInside: 0.01, fogKneeOutside: 0.004,
  fogExcess: 0.5,              // share of the density above the knee that is kept
  fogStartInside: 3, fogStartOutside: 8,    // metres kept clear in front of the camera
  fogMaxInside: 0.85, fogMaxOutside: 0.95,
  fogLevelOutside: 4,          // brightest fog, relative to the look's key
  fogLevelInside: 1,
  volGain: 0.7,                // overall strength of the global volumetric pass
  volCeiling: 0.6,             // exposed brightness it rolls off toward
  volExtinction: 0.5,          // share of extinction applied, so haze adds light more than it greys
  shaftGain: 0.8,
  shaftCompensation: 0.5,      // how far authored shafts ignore auto exposure

  // Lights.
  lightFadeSec: 0.25,          // fade when a light enters or leaves the active set
  flashDecayPow: 2,
  specularLimit: 16,           // exposed brightness at which highlights from lamps roll off
  charSpecularLimit: 0.7,      // ceiling for lamp highlights on characters (exposed)
  charLightLimit: 1.6,         // ceiling for lamp light on characters (exposed irradiance / pi)
  ownEnvLevel: 4,              // brightest a material's own studio envMap may average, relative to local light
  charLightRadius: 0.4,        // metres; lamps nearer than this stop getting stronger on characters

  // Atmosphere faked by set authors with sprites and cards.
  cardCompensation: 0.5,       // how far additive cards ignore exposure above 1
  beamCardGain: 0.8,
  cardCeiling: 0.4,            // exposed brightness beams ease toward
  hazeCardLight: 1.5,          // brightest haze, relative to the set's mean radiance
  hazeCardOpacity: 0.75,

  // Character fill.
  charFill: true,
  charFillScale: 1,

  // Lightning in storm skies.
  lightningMinGapSec: 5, lightningMaxGapSec: 13, lightningSec: 0.9,
};
