// Tunable values for facial performance. Mutate at runtime to experiment.
export const T = {
  // speech
  lipLeadSec: 0.035,          // the mouth runs ahead of the sound
  curveHz: 100,               // rate at which curves are built
  jawGain: 1.05,
  jawKnee: 0.34,              // jawOpen above this is compressed
  jawMax: 0.56,               // and never passes this while speaking
  lipGain: 1.0,
  loudFloor: 0.5,             // share of a vowel's opening that remains at the quietest
  stressGain: [0.82, 1.0, 1.12, 1.22],
  syllableArch: 0.25,         // how much the jaw swells inside each syllable
  closureMinSec: 0.05,        // shortest full closure on M B P
  closureInSec: 0.045,
  closureOutSec: 0.05,
  shortPauseSec: 0.28,        // pauses shorter than this keep the mouth loosely open
  restOpen: 0.05,             // jawOpen held through a short pause
  visemeGain: 1.0,

  // expression
  exprGain: 1.0,
  exprCurve: 0.8,             // intensity is raised to this power; below 1 lifts middling intensities
  moodHoldSec: 1.6,           // how long a line's mood lingers after it ends
  moodFadeSec: 1.8,
  settleSec: 2.5,
  mouthLagSec: 0.08,          // the mouth follows the brows into an expression
  asymJitter: 0.08,
  browMax: 0.95,              // ceiling on brow lowering once accents are added
  accentGain: 1.0,            // brow and eye accents on stressed syllables

  // blinking
  blinkGapMinSec: 2.6,
  blinkGapMaxSec: 6.5,
  blinkRestSec: 1.6,          // prompted blinks wait at least this long after the last one
  blinkCloseSec: 0.075,
  blinkHoldSec: 0.035,
  blinkOpenSec: 0.17,
  doubleBlinkChance: 0.1,
  blinkOnShiftRad: 0.3,

  // gaze
  saccadeGapMinSec: 0.4,
  saccadeGapMaxSec: 2.4,
  saccadeRad: 0.035,          // scan across a face at conversation distance
  idleSaccadeRad: 0.12,
  gazeYawMaxRad: 0.55,
  gazePitchMaxRad: 0.38,
  lidFollowRad: 0.35,
  lidSideRad: 0.61,
  avertMinSec: 0.5,
  avertMaxSec: 1.4,
  avertYawRad: 0.26,

  // head
  headShare: 0.7,             // share of a gaze shift the head takes when face drives it
  headDeadRad: 0.12,
  headYawMaxRad: 1.1,
  headPitchMaxRad: 0.5,
  headFollowSec: 0.32,
  headDelaySec: 0.06,
  neckShare: 0.4,
  beatRad: 0.045,             // head dip on a full-strength stressed syllable
  beatRiseSec: 0.24,
  beatFallSec: 0.6,
  swayRad: 0.035,             // slow drift of the head from phrase to phrase
  nodRad: 0.11,
  shakeRad: 0.13,
  idleRad: 0.022,
  headGain: 1.0,

  // life
  breathPeriodSec: 4.2,
  microGain: 1.0,
  listenerDelaySec: 0.55,
  listenerGain: 0.5,
  seekJumpSec: 0.35,
  gestureHoldSec: 0.6,
};

// Per tier. Hz 0 = every frame. micro scales idle micro motion. full: every channel; otherwise minor ones are dropped.
export const TIERS = {
  min:    { idleHz: 8, speakHz: 20, micro: 0, full: false, head: false, curveHz: 50, extras: false },
  low:    { idleHz: 15, speakHz: 30, micro: 0.6, full: true, head: true, curveHz: 60, extras: false },
  medium: { idleHz: 30, speakHz: 0, micro: 1, full: true, head: true, curveHz: 100, extras: true },
  high:   { idleHz: 0, speakHz: 0, micro: 1, full: true, head: true, curveHz: 100, extras: true },
  ultra:  { idleHz: 0, speakHz: 0, micro: 1, full: true, head: true, curveHz: 100, extras: true },
};
