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

  // Exposure adaptation.
  autoExposure: true,
  adaptUpPerSec: 2.2,          // rate when the scene gets brighter
  adaptDownPerSec: 1.2,        // rate when the scene gets darker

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

  // Lights.
  lightFadeSec: 0.25,          // fade when a light enters or leaves the active set
  flashDecayPow: 2,

  // Character fill.
  charFill: true,
  charFillScale: 1,

  // Lightning in storm skies.
  lightningMinGapSec: 5, lightningMaxGapSec: 13, lightningSec: 0.9,
};
