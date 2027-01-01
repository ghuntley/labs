// Every feel and rules number for the game. Times in seconds unless the name says otherwise.

// Switch individual feel patterns off to compare.
export const FEEL = {
  timingTiers: true,      // Perfect / Great / Good instead of one window
  releaseGrace: true,     // lifting just before a sustain ends still completes it
  regrab: true,           // a dropped sustain can be caught again briefly
  chordGrace: true,       // double stops wait for the second finger
  strayForgiveness: true, // a stray press right after a hit is ignored
  legatoBonus: true,
  bowBuffer: true,        // true bowing: string and bow may land slightly apart
  mercy: true,            // misses hurt less when the crowd is nearly gone (solo only)
  shake: true, flash: true, particles: true,
};

export const T = {
  // ---- judgement
  perfectSec: 0.045,
  greatSec: 0.085,
  goodSec: 0.125,
  maxDispatchSec: 0.04,     // how far back an input timestamp may reach
  chordGraceSec: 0.07,      // wait this long for the second finger of a double stop
  strayGuardSec: 0.09,

  // ---- sustains
  releaseGraceSec: 0.16,
  releaseGraceRatio: 0.18,
  regrabSec: 0.14,
  holdPointsPerBeat: 50,
  holdDoneBonus: 25,
  holdTailGapSec: 0.12,

  // ---- bowing
  bowMinSec: 0.12,
  turnPoints: 40,
  legatoOverlapSec: 0.06,   // next finger within this of lifting the last counts as legato
  legatoPoints: 10,
  grandBonus: 60,
  bowBufferSec: 0.09,       // true bowing: grace between finger and bow

  // ---- vibrato
  vibratoDelaySec: 0.18,    // let the note speak before vibrato counts
  vibratoRateHz: 5.8,
  vibratoCents: 38,
  vibratoRestCents: 9,
  vibratoPointsPerBeat: 40,
  vibratoChargePerBeat: 0.035,
  vibratoRampSec: 0.12,
  wiggleMinPx: 5,
  wiggleHoldSec: 0.35,

  // ---- scoring
  perfectPoints: 100, greatPoints: 70, goodPoints: 40,
  comboStep: 8, maxMult: 4,

  // ---- crescendo
  phraseCharge: 0.25,
  crescendoMin: 0.5,
  crescendoBeats: 32,       // a full meter lasts this long
  crescendoMult: 2,
  crescendoWarnSec: 2,

  // ---- crowd
  crowdStart: 0.6,
  crowdHit: 0.018, crowdPerfect: 0.024, crowdMiss: 0.06, crowdStray: 0.012, crowdDrop: 0.02,
  crowdCrescendo: 2,
  mercyBelow: 0.25, mercyScale: 0.6,

  // ---- flow
  leadInSec: 2.2,
  outroSec: 2.6,
  resumeSec: 1.5,
  failDelaySec: 1.6,

  // ---- feedback
  judgeShowSec: 0.55,
  sparksPerfect: 16, sparksGreat: 10, sparksGood: 6,
  sparkLifeSec: 0.45,
  holdSparksPerSec: 40,
  traumaHit: 0.04, traumaCrescendo: 0.5, traumaMiss: 0.12, traumaDecay: 1.6,
  shakeMaxPx: 16,           // in 1600-wide stage units
  maxFlashHz: 3,
  bowTiltRate: 18,
  scoreRollRate: 12,

  // ---- touch
  laneSlopRatio: 0.18,      // extra reach toward the lane that needs you
  slideHystRatio: 0.12,

  // ---- audio
  lookaheadSec: 0.25,
  missDuckSec: 0.03,
  sfxGapSec: 0.05,

  // ---- net
  sendHz: 5, retryMs: 1500, retryMaxMs: 20000,
};

// Four rungs. gapSec is the shortest spacing between notes and perSec caps
// the density of busier passages (0 = uncapped).
// handBow: how much of the bowing is left to the player (0 = none).
// anyWay: either bow direction is accepted.
export const LEVELS = [
  { id: 'easy', name: 'Easy', sub: 'Andante', blurb: 'Just the strings. The bow follows you.', gapSec: 0.36, perSec: 2, maxJump: 1, window: 1.3, approachSec: 1.9, chords: 0, sweeps: false, turnSec: 1.5, holdMin: 0.7, slurMax: 0, drain: 0.55, anyWay: true, handBow: 0 },
  { id: 'medium', name: 'Medium', sub: 'Moderato', blurb: 'Bow the arrow notes, either direction.', gapSec: 0.2, perSec: 3, maxJump: 2, window: 1.15, approachSec: 1.65, chords: 0.5, sweeps: true, turnSec: 1.25, holdMin: 0.62, slurMax: 3, drain: 0.8, anyWay: true, handBow: 0.5 },
  { id: 'hard', name: 'Hard', sub: 'Allegro', blurb: 'Bow every stroke the way it points.', gapSec: 0.18, perSec: 4.5, maxJump: 3, window: 1.0, approachSec: 1.4, chords: 1, sweeps: true, turnSec: 1.1, holdMin: 0.6, slurMax: 3, drain: 1, anyWay: false, handBow: 1 },
  { id: 'expert', name: 'Expert', sub: 'Presto', blurb: 'The full part, at full flight.', gapSec: 0.09, perSec: 0, maxJump: 3, window: 0.92, approachSec: 1.2, chords: 1.5, sweeps: true, turnSec: 1.0, holdMin: 0.58, slurMax: 4, drain: 1.1, anyWay: false, handBow: 1 },
];

export const STRINGS = [
  { name: 'G', open: 55, color: '#ff4d6d', deep: '#a3123a', glow: '#ff9aae', gauge: 4.2, shape: 'circle' },
  { name: 'D', open: 62, color: '#ffb52e', deep: '#a85a00', glow: '#ffdc94', gauge: 3.4, shape: 'diamond' },
  { name: 'A', open: 69, color: '#2ee6a8', deep: '#0a7d63', glow: '#a4ffdf', gauge: 2.7, shape: 'triangle' },
  { name: 'E', open: 76, color: '#4db8ff', deep: '#1747b0', glow: '#b0dcff', gauge: 2.0, shape: 'square' },
];
