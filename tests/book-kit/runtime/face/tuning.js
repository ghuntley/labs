// Tunable values for facial performance. Mutate at runtime to experiment.
export const T = {
  // speech
  lipLeadSec: 0.025,          // the mouth runs ahead of the sound
  curveHz: 100,               // rate at which curves are built
  jawGain: 1.15,
  jawKnee: 0.34,              // jawOpen above this is compressed
  jawMax: 0.56,               // and never passes this while speaking
  lipGain: 1.0,
  loudFloor: 0.6,             // share of a vowel's opening that remains at the quietest
  stressGain: [0.82, 1.0, 1.12, 1.22],
  syllableArch: 0.25,         // how much the jaw swells inside each syllable
  closureMinSec: 0.1,         // shortest full closure on M B P: three frames at 30 fps
  closureInSec: 0.04,
  closureOutSec: 0.04,
  roundGain: 1.1,
  roundTighten: 0.45,         // lipTighten added to draw the corners further in
  roundJaw: 0.45,             // share of jaw travel given up under full rounding
  roundFloor: 0.9,            // share of a rounded sound's target that is always reached
  roundKeep: 0.8,             // and the share no expression may take away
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
  arcDepth: 1.0,              // how far feeling builds and releases within a line (0 holds it level)
  arcRoom: 0.15,              // headroom kept below full strength while a line plays
  recruitGain: 1.0,           // how much speech moves cheeks, lids and brows
  browMax: 1.0,               // ceiling on brow lowering once accents are added
  accentGain: 1.25,           // brow and eye accents on stressed syllables
  accentLeadSec: 0.12,        // brows start up this long before the accent
  phraseBrow: 0.6,            // brow lift that opens some phrases and holds through their first words

  // blinking
  blinkGapMinSec: 3.4,
  blinkGapMaxSec: 8.5,
  blinkRestSec: 2.5,          // prompted blinks wait at least this long after the last one
  blinkLeadSec: 0.08,         // other lid shapes let go this long before a blink
  blinkCloseSec: 0.085,
  blinkHoldSec: 0.035,
  blinkOpenSec: 0.2,
  doubleBlinkChance: 0.05,
  blinkOnShiftRad: 0.3,

  // gaze
  saccadeGapMinSec: 0.4,
  saccadeGapMaxSec: 2.4,
  speakSaccadeRate: 1.5,      // eyes move more often while speaking
  saccadeRad: 0.035,          // scan across a face at conversation distance
  idleSaccadeRad: 0.12,
  gazeYawMaxRad: 0.55,
  gazePitchMaxRad: 0.38,
  lidFollowRad: 0.35,
  lidSideRad: 0.61,
  avertMinSec: 0.6,
  avertMaxSec: 1.6,
  avertYawRad: 0.26,

  // head
  headShare: 0.7,             // share of a gaze shift the head takes when face drives it
  headDeadRad: 0.12,
  headYawMaxRad: 1.1,
  headPitchMaxRad: 0.5,
  headFollowSec: 0.32,
  headDelaySec: 0.06,
  neckShare: 0.4,
  beatRad: 0.06,              // head dip on a full-strength stressed syllable
  beatRiseSec: 0.24,
  beatFallSec: 0.6,
  swayRad: 0.09,              // slow drift of the head from phrase to phrase
  swayPitchRad: 0.04,         // and its rise and fall
  phraseRad: 0.05,            // head movement that carries into a new phrase
  nodRad: 0.11,
  shakeRad: 0.13,
  idleRad: 0.022,
  headGain: 1.0,
  // shares kept when an animator also moves the head
  animMoodShare: 0.6,         // mood pose while the animator aims the head at a target
  animFreeShare: 0.25,        // mood pose, sway and idle drift while its clips move the head freely
  animSwayShare: 0.4,
  gestureGapSec: 6,           // least time between unprompted body gestures

  // life
  breathPeriodSec: 4.2,
  microGain: 1.0,
  listenerDelaySec: 0.55,
  listenerGain: 0.5,
  seekJumpSec: 0.35,
  gestureHoldSec: 0.6,
  energyRest: 0.4,            // intent.energy of a calm, idle face
};

// Per tier. Hz 0 = every frame. micro scales idle micro motion. full: every channel; otherwise minor ones are dropped.
export const TIERS = {
  min:    { idleHz: 8, speakHz: 20, micro: 0, full: false, head: false, curveHz: 50, extras: false },
  low:    { idleHz: 15, speakHz: 30, micro: 0.6, full: true, head: true, curveHz: 60, extras: false },
  medium: { idleHz: 30, speakHz: 0, micro: 1, full: true, head: true, curveHz: 100, extras: true },
  high:   { idleHz: 0, speakHz: 0, micro: 1, full: true, head: true, curveHz: 100, extras: true },
  ultra:  { idleHz: 0, speakHz: 0, micro: 1, full: true, head: true, curveHz: 100, extras: true },
};
