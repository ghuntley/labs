// Feel values for creature animation.
export const BEAST = {
  blendSec: 0.28, actInSec: 0.12, actOutSec: 0.2, postureBlendSec: 0.5,
  speedRate: 8, gaitFadeRate: 7, moveMinMps: 0.15,
  lookRate: 6, lookYawMax: 1.3, lookPitchMax: 0.7, neckShare: 0.55,
  breathHz: 0.35, breathAmp: 0.012,
  fidgetEverySec: [5, 11], leanGain: 0.05, leanMax: 0.18, accelLean: 0.02,
  stepUpMax: 0.45,          // in leg lengths
  replantDist: 0.28, replantSec: 0.25,
  landDip: 0.18, talkBob: 0.07,
  farHeights: 30, farStepSec: 0.1,
};
// phase offsets [fL, fR, bL, bR], duty factor, stride and lift in leg lengths
export const GAITS = {
  walk: { ph: [0.25, 0.75, 0, 0.5], duty: 0.62, stride: 1.25, lift: 0.16, bob: 0.025, rock: 0.02, nod: 0.08, sway: 0.03, curl: 0.7 },
  trot: { ph: [0, 0.5, 0.5, 0], duty: 0.45, stride: 2.0, lift: 0.24, bob: 0.06, rock: 0.015, nod: 0.05, sway: 0.02, curl: 0.9 },
  gallop: { ph: [0.55, 0.68, 0, 0.12], duty: 0.36, stride: 3.1, lift: 0.32, bob: 0.09, rock: 0.13, nod: 0.16, sway: 0.01, curl: 1.0, flex: 0.16 },
  prance: { ph: [0, 0.5, 0.5, 0], duty: 0.5, stride: 1.5, lift: 0.42, bob: 0.08, rock: 0.04, nod: 0.1, sway: 0.03, curl: 1.2 },
  sneak: { ph: [0.25, 0.75, 0, 0.5], duty: 0.72, stride: 1.1, lift: 0.24, bob: 0.01, rock: 0.01, nod: 0.03, sway: 0.04, curl: 0.9 },
  stomp: { ph: [0.25, 0.75, 0, 0.5], duty: 0.6, stride: 1.2, lift: 0.3, bob: 0.05, rock: 0.04, nod: 0.1, sway: 0.06, curl: 0.6 },
};
