// Every level and timing the audio runtime uses. Safe to change while the game runs.
export const T = {
  // bus levels (linear gain at volume 1)
  masterGain: 0.9,
  musicGain: 1.05,
  sfxGain: 1.05,
  loopGain: 0.68,              // held loops, on top of the effects bus
  ambienceGain: 0.6,
  uiGain: 0.6,
  limiterThresholdDb: -8,
  limiterRatio: 6,

  // music
  musicFadeSec: 2.5,
  musicOutSec: 2.5,
  intensityFadeSec: 1.6,
  intensityDropSec: 3.0,
  intensityQuantBeats: 1,      // layer changes wait for the next beat...
  intensityMaxWaitSec: 0.75,   // ...but never longer than this
  layerInFrom: 0.15,           // intensity at which the added layer starts to enter
  layerInFull: 0.85,           // and at which it is fully in
  baseTrimDb: -2.5,            // base layer is this much quieter at intensity 0
  musicCacheCount: 2,          // decoded cues kept in memory
  musicRateHz: 32000,
  musicRateLowHz: 24000,
  effectsMB: 110,              // decoded effects and loops kept in memory
  effectsMBLow: 36,
  warmDelaySec: 3,             // after attach, the other banks load in the background
  retrySec: 20,                // wait before retrying a file that failed

  // ducking under speech, at duck(1)
  duckMusicDb: -9,
  duckAmbienceDb: -6,
  duckSfxDb: -3.5,
  duckMidDb: -5,               // extra cut in the speech band of the music
  duckMidHz: 1800,
  duckAttackSec: 0.12,
  duckReleaseSec: 0.7,
  // brief dip of the music under a major effect
  hitDuckDb: -4,
  hitDuckHoldSec: 0.35,
  hitDuckReleaseSec: 1.2,

  // muffling, at muffle(1)
  muffleOpenHz: 20000,
  muffleClosedHz: 320,
  muffleGainDb: -5,
  muffleGlideSec: 0.25,

  // a small period loudspeaker ({ radio: true })
  radioLowHz: 380,
  radioHighHz: 3200,
  radioGain: 0.8,
  musicRefDistM: 5,
  musicRangeM: 45,

  // effects
  maxVoices: 28,
  maxVoicesLow: 16,
  maxPerSound: 4,
  retriggerSec: 0.035,
  pitchJitter: 0.05,
  gainJitterDb: 1.5,
  lateGraceSec: 0.5,           // a sound whose bank arrives later than this is dropped
  lateGraceStorySec: 2.5,      // the same for long or important sounds
  stopFadeSec: 0.08,
  sfxRateHz: 32000,
  sfxRateLowHz: 22050,

  // space
  refDistM: 4,
  maxDistM: 40,
  rolloff: 1.1,
  panWidth: 0.85,
  airNearHz: 18000,
  airFarHz: 1800,
  behindCut: 0.6,              // cutoff multiplier for sources directly behind
  behindDb: -2,
  spatialGlideSec: 0.06,
  reverbFadeSec: 1.2,
  reverbGain: 1.0,
  reverbMaxSecLow: 2.2,
  reverbMaxSecMin: 1.0,

  // loops and ambience
  loopFadeInSec: 0.25,
  loopFadeOutSec: 0.4,
  loopGlideSec: 0.12,
  ambienceFadeSec: 2.0,
  frozenFadeSec: 0.25,         // the city stops dead at midnight
  scatterLookaheadSec: 0.3,

  pauseFadeSec: 0.2,
  volumeGlideSec: 0.08,

  // the moving city (audio.city)
  cityVoices: 3,
  cityFullSpeed: 6,            // m/s at which a building is at full voice
  cityMinMove: 0.04,
  cityStartGapSec: 1.2,
  cityBedGain: 0.8,
  cityIdleSec: 6,              // the machine bed stops after this long at rest

  // capture
  captureHz: 15,

  // switches, for comparing by ear
  on: { jitter: true, roundRobin: true, hitDuck: true, quantize: true, air: true, reverb: true, scatter: true, autoReverb: true, inKey: true },
};
