// Tunable values for facial performance.
export const T = {
  lipLeadSec: 0.04,          // the mouth moves ahead of the sound
  jawMax: 0.55,              // jawOpen ceiling for ordinary speech
  jawGain: 1,
  lipGain: 1,
  exprGain: 0.85,
  moodHoldSec: 2.5,
  blinkGapMinSec: 2.2,
  blinkGapMaxSec: 6,
  blinkCloseSec: 0.07,
  blinkHoldSec: 0.03,
  blinkOpenSec: 0.16,
  saccadeGapMinSec: 0.35,
  saccadeGapMaxSec: 2.2,
  gazeYawMaxRad: 0.55,
  gazePitchMaxRad: 0.38,
  lidFollowRad: 0.35,        // gaze pitch at which eyeLookUp/Down reach 1
  headYawMaxRad: 1.0,
  headPitchMaxRad: 0.5,
  headLagSec: 0.28,
  breathPeriodSec: 4.2,
  seekJumpSec: 0.3,
  listenerDelaySec: 0.6,
};

// Per tier: update rate for idle performers (0 = every frame), micro motion, coarticulation reach.
export const TIERS = {
  min:    { idleHz: 10, speakHz: 20, micro: 0, reachSec: 0.12, channels: 12, head: 0 },
  low:    { idleHz: 15, speakHz: 30, micro: 0.5, reachSec: 0.2, channels: 24, head: 1 },
  medium: { idleHz: 30, speakHz: 0, micro: 1, reachSec: 0.25, channels: 40, head: 1 },
  high:   { idleHz: 0, speakHz: 0, micro: 1, reachSec: 0.3, channels: 64, head: 1 },
  ultra:  { idleHz: 0, speakHz: 0, micro: 1, reachSec: 0.3, channels: 64, head: 1 },
};
