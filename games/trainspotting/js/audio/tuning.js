// Mix and feel values for the sound. Shared ones (pitchJitter, musicFadeSec, duckDb) live in core/tuning.js.
export const A = {
  // buses
  musicGain: 0.62, sfxBusGain: 0.9, ambGain: 0.85, voiceGain: 1.25, sfxGain: 1, sfxVerb: 0.12,
  limitDb: -6, limitRatio: 6,

  // ducking under speech
  duckInSec: 0.1, duckHoldSec: 0.6, duckOutSec: 0.5, ambDuckShare: 0.6, sfxDuckDb: 3, duckToneHz: 9000,

  // intensity: 0.5 is the cue as written
  calmGain: 0.7, calmToneHz: 1400, openToneHz: 20000, pushGain: 1.12, toneSec: 0.5,
  layerOn: 0.62, layerOff: 0.55, layerFull: 0.85, layerInSec: 0.25, layerOutSec: 1.2,
  pausedGain: 0.55, pausedToneHz: 1800,

  // screen treatments heard in the mix
  freezeToneHz: 700, freezeGain: 0.6, waterToneHz: 2400, hazeFrom: 0.25, hazeToneHz: 3500, slowToneHz: 1500,

  // keeping time with rhythm games
  lockSlackSec: 0.03, lockFadeSec: 0.06, lockMaxStretch: 0.12, lockJumpSec: 0.09, lockGapSec: 2,
  lockSteadySec: 0.06, lockSettleSec: 0.25, lockEaseSec: 3, lockNudge: 0.02,

  // ambience and footsteps
  ambFadeSec: 1.4, scatterMinSec: 7, scatterMaxSec: 18, scatterGain: 0.22,
  strideWalkM: 0.85, strideRunM: 1.5, runMps: 3, stepGain: 0.8, stepRunGain: 1.15,

  // effects
  repeatSec: 0.04, eventGain: 0.7, loadAtOnce: 6, keepTracks: 4, keepBeds: 3,

  // phones: fewer decoded loops, and effects beyond the common ones decoded on demand
  leanTracks: 2, leanBeds: 1, leanKeptFiles: 8, leanEffectsSec: 50, lateSec: 0.6,
};
