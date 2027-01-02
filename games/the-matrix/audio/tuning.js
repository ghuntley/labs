// Mix and feel values for the audio runtime. Gains are linear unless named Db.
export const MIX = {
  // bus trims applied under the player's sliders
  musicGain: 0.62, sfxGain: 0.8, ambGain: 0.55, voiceGain: 1.0, barkGain: 0.85,
  limiterThresholdDb: -4, limiterRatio: 12, limiterAttackSec: 0.003, limiterReleaseSec: 0.2,

  // decode sample rates (memory) and the longest a chapter load waits for audio
  voiceRateHz: 32000, sfxRateHz: 44100, musicRateHz: 32000, loadCapSec: 12,

  // ducking under dialogue
  duckMusicDb: -8, duckAmbDb: -6, duckSfxDb: -4, duckAttackSec: 0.08, duckReleaseSec: 0.7, duckHoldSec: 0.35,
  duckEqHz: 2200, duckEqDb: -4,
  // brief dip under explosions and other heavy hits
  hitDuckDb: -4, hitDuckSec: 0.5,

  // music
  musicFadeSec: 2.0, layerFadeSec: 1.4, layerQuantize: true, layerMaxWaitSec: 1.6,
  layerLow: 0.25, layerHigh: 0.85,     // intensity range over which the upper layer fades in
  musicCacheCount: 3,
  autoIntensity: true, fightLevel: 0.7, // floor on intensity while a fight without its own cue has live foes

  // ambience
  ambFadeSec: 1.5, spotMinSec: 5, spotMaxSec: 14, emitterLoops: true,

  // voices of sound effects
  maxVoices: 28, maxPerSound: 4, retriggerSec: 0.025, stealFadeSec: 0.03,
  pitchJitter: 0.04, gainJitterDb: 1.5,
  streakResetSec: 0.9, streakMaxSteps: 7,

  // 3D
  refDistM: 5, maxDistM: 80, rolloff: 1.0, airAbsorbHz: 2500, behindCutHz: 7000, panWidth: 0.8, earToHero: 0.6,

  // slow motion
  slowPitchFloor: 0.55, slowCutHz: 1100, slowMusicCutHz: 2600, slowEaseSec: 0.06, slowMinScale: 0.97,
  autoSlowCues: true, slowCueGapSec: 0.8, slowCueMinSec: 0.7,

  // dialogue
  voiceFadeSec: 0.04, voiceTailGraceSec: 0.35, voiceReverb: 0.12, voicePan: 0.25, voiceLateSec: 1.5,
  mouthLeadSec: 0.03, maxBarks: 2, radioGain: 0.45, radioLowHz: 350, radioHighHz: 3400,

  // reverb
  reverbGain: 1.0, reverbSwapSec: 0.6,

  // automatic foley
  autoSteps: true, stepStrideM: 0.75, runStrideM: 1.3, runSpeed: 3.2, stepRangeM: 22, stepGain: 0.6, otherStepGain: 0.45,
  manualStepHoldSec: 0.4,
  autoSlowBullets: true, slowBulletGapSec: 0.4,

  pauseFadeSec: 0.08, pauseMusicGain: 0.4,
};
