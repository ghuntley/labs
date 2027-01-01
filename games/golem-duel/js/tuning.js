// Feel and pacing of the page around the duel. The rules of the fight itself
// are tuned inside the compiled game (source: tuning.blood); the values under
// RULES mirror them for display and validation.

export const T = {
  stepHz: 60,
  maxCatchUpSteps: 6,
  maxFrameMs: 250,

  // looking around
  mouseRadPerPx: 0.0026,
  mouseSpikePx: 400,
  dragRadPerPx: 0.006,
  touchRadPerPx: 0.0065,
  padLookRadPerSec: 2.8,
  padDeadZone: 0.18,
  stickRadiusPx: 56,
  stickDeadZone: 0.14,
  stickCurve: 1.25,
  repeatStrikeMs: 180,

  // flow
  retryGuardMs: 500,
  countUpMs: 900,
  menuFadeMs: 350,
  toastMs: 3200,
  captionMs: 1800,
  loadPatienceMs: 45000,
  skipLoadAfterMs: 6000,
  maxPixelRatio: 2,
  flatMaxPixelRatio: 1.5,

  // sound
  masterGain: 0.9,
  maxVoices: 20,
  lateSoundMs: 300,
  loopFadeSec: 0.4,
  pauseDuck: 0.35,

  // vibration, milliseconds
  buzzHitMs: 12,
  buzzHeavyMs: 28,
  buzzHurtMs: 90,
  buzzSlamMs: 35,

  // live rivals
  sendEveryMs: 250,
  keepAliveMs: 4000,
  rivalStaleMs: 12000,
  retryBaseMs: 800,
  retryMaxMs: 16000,
  lingerAfterEndMs: 20000,
  rivalsShown: 5,
};

export const RULES = {
  health: 1500,
  phaseTwo: 750,
  pips: 4,
  dangerSec: 0.7,
  arenaM: 13,
  waveHalfM: 0.45,
  // A kill faster than this cannot happen under the rules.
  minKillMs: 15000,
  maxKillMs: 3600000,
};

export const MOVES = ['slam', 'sweep', 'quake', 'fissure', 'leap', 'embers'];
export const EVENTS = ['swing', 'clank', 'hit', 'heavy', 'riposte', 'roll', 'perfect', 'hurt', 'heal',
  'windup', 'lock', 'slam', 'sweep', 'quake', 'fissure', 'ember', 'leap', 'wave',
  'wake', 'roar', 'shift', 'kill', 'fall', 'footfall', 'step', 'open'];
