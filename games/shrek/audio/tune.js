// Mix and feel values for sound. Units are in the names; `on` switches each behaviour.
export const TUNE = {
  on: { footsteps: true, ducking: true, reverb: true, emitters: true, variation: true, streaks: true, slowPitch: true, autoMusic: false, layers: true, inKey: true, sprinkle: true, syncSongs: true, fatigue: true },

  // bus levels before the player's sliders
  masterGain: 1, voiceGain: 1.0, musicGain: 0.62, sfxGain: 0.8, ambGain: 0.55, uiGain: 0.7, barkGain: 0.8,
  volumeFadeSec: 0.05,

  // ducking under dialogue and big sounds
  duckMusicDb: -7, duckSungDb: -22, duckBarkDb: -3, duckAmbDb: -4, duckSfxDb: -3, duckSfxSungDb: -6, duckImpactDb: -4,
  duckAttackSec: 0.12, duckReleaseSec: 0.7, duckHoldSec: 0.45, sungHoldSec: 1.0, songChainSec: 1.5, impactHoldSec: 0.5,

  // music
  musicFadeSec: 1.6, layerFadeSec: 1.2, layerFrom: 0.3, layerFull: 0.85,
  calmBelow: 0.3, calmCutoffHz: 1400, calmDb: -4, energyFollowSec: 0.8,
  autoMusicAfterSec: 2.5, rhythmLeadSec: 1.5, resumeWithinSec: 20,

  // ambience
  ambFadeSec: 2.0, emitterRangeM: 22, maxEmitters: 4, maxEmittersPhone: 2,

  // space
  nearM: 5, farM: 60, rolloff: 1.1, panWidth: 0.8, airCutoffHz: 3500, listenerTowardPlayer: 0.6,
  voicePanWidth: 0.35, voiceFarM: 40, voiceMinGain: 0.7, reverbFadeSec: 1.0, reverbSend: 1.1, voiceReverb: 0.5,

  // limits
  maxVoices: 28, maxVoicesPhone: 14, maxSame: 3, minGapSec: 0.035, lateDropSec: 0.4, voiceLateSec: 0.6,
  pitchJitter: 0.06, gainJitterDb: 1.5, streakResetSec: 1.2, slowPitch: 0.18,
  fatigueAfter: 4, fatigueDb: 1, fatigueMaxDb: 6, fatigueCoolPerSec: 1.5,

  // speech
  hushFadeSec: 0.06, tailSec: 1.4, lipLeadSec: 0.03, driftSec: 1.2, preloadLines: 3,

  // footsteps
  strideM: 0.78, runStrideM: 1.35, minStepMps: 0.35, stepGain: 0.5, otherStepGain: 0.32, sneakStepGain: 0.45, stepRangeM: 18, maxSteppers: 5, manualStepHoldSec: 1.0,

  // pause
  pauseMusicDb: -8, pauseCutoffHz: 900,

  // memory, in decoded megabytes
  sfxCacheMb: 48, sfxCacheMbPhone: 18, musicCache: 3, musicCachePhone: 2,
};
