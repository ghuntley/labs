// Local feel only. Flip each pattern independently to compare the same climb.
export const tuning = {
  reversal: {
    enabled: true,
    armImpulseRadPerSec: 3,
    legImpulseRadPerSec: 5,
    maxImpulseRadPerSec: 10,
    minForwardRadPerSec: .5,
  },
  handoff: {
    enabled: true,
    graceSec: .08,
    minReachRad: .1,
    minKickRad: .45,
  },
  hang: { angleRad: -.42, pitchRad: -.16, settlePerSec: 7 },
  rope: { arrestSec: .1, recoverySec: .72 },
  balance: { kickRad: 1.55, foldRad: 3.9, warningPitchRad: -.8, tumblePitchRad: -2.75, maxSwingRad: 1.45 },
  recoveryCue: { enabled: true, stallSec: .55 },
  catchCamera: { enabled: true, settleSec: .18, pulseSec: .24, counterPopSec: .18 },

  // Existing automatic resolution budget, sampled in seconds even at 144 Hz.
  resolution: {
    intervalSec: .6, responsePerSec: 3.7, maxSampleSec: .1,
    slowSec: .024, fastSec: .0175, minScaleRatio: .64, cutRatio: .12, restoreRatio: .06,
  },
};
