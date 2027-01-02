// Mix and feel values for sound. Gains are linear, times in seconds unless named otherwise.
export const MIX = {
  // buses, before the player's sliders
  masterGain: 0.9, musicGain: 0.62, sfxGain: 0.8, voiceGain: 1.0, ambienceGain: 0.5, stepGain: 0.5, uiGain: 0.7,
  limiterThresholdDb: -6, limiterRatio: 12, limiterAttackSec: 0.003, limiterReleaseSec: 0.2,
  volumeGlideSec: 0.05,

  // ducking under speech and big sounds
  duckMusicDb: -7, duckAmbienceDb: -4, duckSfxDb: -2.5, duckBarkDb: -3,
  duckAttackSec: 0.12, duckReleaseSec: 0.7, duckHoldSec: 0.45,
  duckBigSoundDb: -4, duckBigSoundSec: 0.4,

  // music
  musicFadeSec: 1.2, musicCutSec: 0.05, layerFadeSec: 1.0, layerLeadSec: 0.25,
  bodyIn: [0.05, 0.35], driveIn: [0.5, 0.9], bedFloorGain: 0.7, layerStep: 0.04,
  fightRelaxSec: 2.5, musicKeep: 3, endFadeSec: 3,
  syncMaxStretch: 0.18, syncDriftSec: 0.06,
  pauseMusicGain: 0.45, pauseMusicHz: 900,

  // voice
  voiceFadeSec: 0.06, voicePan: 0.35, voiceReverb: 0.5, voicePrefetch: 4, voiceKeep: 14, voiceLateSec: 0.6,
  barkGain: 0.85, barkGapSec: 0.4, barkFadeSec: 0.12,
  mouthHz: 25, mouthLeadSec: 0.03,

  // effects
  maxVoices: 28, maxSame: 4, sameGapSec: 0.035, pitchJitter: 0.06, gainJitter: 0.12,
  nearM: 5, farM: 60, rolloff: 1.1, panWidth: 0.85, behindGain: 0.85, airHz: 2500, listenerPull: 0.6,
  slowPitch: 0.35, tuneMaxSemis: 12, loopFadeSec: 0.3, lateSoundSec: 0.25,

  // footsteps
  stepMinMps: 0.5, strideM: 0.75, strideRunM: 1.5, runMps: 3.6, stepFarM: 22, maxSteppers: 5, otherStepGain: 0.55, sneakStepGain: 0.35,
  landMinMps: 4, autoLandGapSec: 0.25,

  // ambience and world
  ambienceFadeSec: 1.5, reverbFadeSec: 0.8, spotGapScale: 1, maxEmitters: 4, emitterFarM: 28,
  carriageMinMps: 0.8, carriageFullMps: 10, carriageFarM: 45,
};

// Lip sync blending (lips.js). Times in seconds.
export const LIPS = {
  leadSec: 0.04,          // lips move this far ahead of the sound
  blend: 1,               // scales every overlap between neighbouring sounds
  coarticulation: 1,      // how much consonants borrow from the vowels around them
  reachSec: 0.22,         // how far ahead a vowel colours the consonants before it
  bridgeSec: 0.07,        // shorter pauses are flowed through
  onsetSec: 0.1, releaseSec: 0.14, closeSec: 0.07, crossSec: 0.045,
  firmGain: 1.2, weakGain: 0.88, consonantGain: 0.9, weakConsonant: 0.85, quietGain: 0.7, fullVowelSec: 0.1,
  rhythm: 0.5,            // how far a vowel follows the loudness within its syllable
  glideSec: 0.16, tailSec: 0.18,
  jawGain: 1.2, jawFloor: 0.7, jawLift: 1.8, // actor.mouth from the blend; quiet lines are lifted toward the floor
  stressRiseSec: 0.14, stressFallSec: 0.22,
};
