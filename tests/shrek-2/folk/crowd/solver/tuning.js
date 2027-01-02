// Feel values for animation. Lengths given as `Frac` are shares of a limb or body length.
export const ANIM = {
  // switches
  on: { gait: true, talk: true, gaze: true, fidget: true, ground: true, lean: true, squash: true, pairs: true, lod: true, props: true },

  // blending
  poseBlendSec: 0.28,        // between base poses
  slowBlendSec: 0.45,        // sitting down, lying down, getting up
  moveOutSec: 0.22,          // leaving a one-shot
  moveInMaxSec: 0.25,
  attackInSec: 0.06,
  contactHoldSec: 0.06,      // how long a strike holds its contact pose
  cutShortFrac: 0.55,        // share of a move after which walking away ends it

  // locomotion
  moveStartFrac: 0.25,       // leg lengths per second that count as moving
  moveBlendRate: 10,
  speedSmoothRate: 12,
  walkDuty: 0.62, runDuty: 0.36, sprintDuty: 0.26,
  walkReachFrac: 0.95,       // ground covered by one planted foot, in leg lengths
  runReachFrac: 1.25,
  minCycleSec: 0.3, maxCycleSec: 1.5,
  runAtFroude: 0.55,         // v^2 / (g L) where walking turns to running
  walkLiftFrac: 0.1, runLiftFrac: 0.42,
  walkBobFrac: 0.035, runBobFrac: 0.09,
  walkArmSwing: 0.32, runArmSwing: 0.5,
  hipTwistRad: 0.1, chestTwistRad: 0.16,
  leanPerAccel: 0.012, maxLeanRad: 0.16, runLeanRad: 0.2, turnLeanPerRadps: 0.035, maxTurnLeanRad: 0.2,
  turnStepRad: 0.5,          // turning in place beyond this takes a step
  groundMaxFrac: 0.35,       // largest slope correction under a foot
  groundRate: 14,

  // air
  airBlendRate: 14, landSquashFrac: 0.22, landSpringHz: 3.2, landDamping: 0.55, squashAmt: 0.07,

  // idle
  breathHz: 0.26, breathRad: 0.022, swayHz: 0.11, swayFrac: 0.03,
  fidgetAfterSec: [6, 12], fidgetSec: 2.6,

  // gaze
  gazeRate: 7, gazeMaxYawRad: 1.25, gazeMaxPitchRad: 0.6, gazeGiveUpRad: 2.3, gazeChestShare: 0.25,
  noticeRangeBodies: 4, noticeHoldSec: [1.5, 3.5],

  // talking
  talkInRate: 6, talkOutRate: 3, beatMinSec: 0.28, beatDecay: 7, gestureEverySec: [1.1, 2.2], gestureBlendRate: 7,
  talkNodRad: 0.07, talkAmp: 1,

  // pairs
  pairRangeBodies: 1.25, pairMaxShiftFrac: 0.45,

  // quadrupeds
  quadWalkDuty: 0.65, quadTrotDuty: 0.42, quadGallopDuty: 0.3,
  quadReachFrac: 0.85, quadGallopReachFrac: 1.15, quadMinCycleSec: 0.36, quadMaxCycleSec: 1.4,
  quadTrotAt: 2.2, quadGallopAt: 6.5,   // leg lengths per second
  quadNodRad: 0.06, quadTailRad: 0.25,

  // level of detail: fraction of screen height below which figures update less often
  lodHalfFrac: 0.12, lodQuarterFrac: 0.05, lodFingerFrac: 0.15, offscreenSec: 0.25,
};
