// Feel values for animation. Lengths given as `Frac` are shares of a limb or body length.
export const ANIM = {
  // switches
  on: { gait: true, talk: true, gaze: true, fidget: true, ground: true, lean: true, squash: true, pairs: true, lod: true, props: true, mocap: true, steps: true, lips: true, face: true, listen: true, contact: true, perform: true, brawl: true },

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
  shortStrideGain: 0.15,     // extra stride for stubby legs
  runBiasFrac: 0.08,         // runners land nearer under the hips
  skirtLift: 0.45,           // heel kick kept under a long skirt
  gaitSwayFrac: 0.018,       // sideways shift of weight added to captured cycles
  turnStepRad: 0.5,          // turning in place beyond this takes a step

  // starts, stops, turns and planted feet
  startLean: 0.14, stopLean: 0.16, stopDip: 0.1, settleHz: 2.4, transitionAmt: 0.6,
  pivotRadps: 7, turnLagShare: 0.7, turnLagMaxRad: 0.7, turnLagRate: 9,
  stepAfterFrac: 0.16, stepSettleFrac: 0.07, stepSec: [0.2, 0.32], stepLiftFrac: 0.13, lockSlipFrac: 0.2, releaseSec: 0.18,
  stopBlendRate: 7,
  groundMaxFrac: 0.35,       // largest slope correction under a foot
  groundRate: 14,

  // air
  airBlendRate: 14, landSquashFrac: 0.22, landSpringHz: 3.2, landDamping: 0.55, squashAmt: 0.07,

  // idle
  breathHz: 0.26, breathRad: 0.022, swayHz: 0.11, swayFrac: 0.03,
  fidgetAfterSec: [6, 12], fidgetSec: 2.6, idleLife: 1.2,

  // gaze
  gazeRate: 7, gazeMaxYawRad: 1.25, gazeMaxPitchRad: 0.6, gazeGiveUpRad: 2.3, gazeChestShare: 0.25,
  noticeRangeBodies: 4, noticeHoldSec: [1.5, 3.5],

  // talking
  talkInRate: 6, talkOutRate: 3, beatMinSec: 0.28, beatDecay: 7, gestureEverySec: [1.1, 2.2], gestureBlendRate: 7,
  talkNodRad: 0.09, talkAmp: 1,
  gestureLeadSec: 0.05,      // a stroke lands this long before its stressed syllable
  gestureGapSec: [0.8, 1.5], // least time between gestures, lively to calm
  gestureInSec: 0.22, gestureOutSec: 0.4, gestureMixSec: 0.25, gestureHoldSec: 0.5,
  gestureBig: 1.1,           // extra reach of captured gestures
  authoredShare: 0.45,       // chance a telling word gets its own authored gesture
  talkLeanRad: 0.1, talkShiftFrac: 0.06, talkStepFrac: 0.2,
  reactLagSec: 0.3, listenNodRad: 0.14, listenAmt: 1,

  // face
  lipLeadSec: 0.04, feelInRate: 12, feelOutRate: 5, feelLingerSec: 1.6, rigSpeechLife: 0.6,

  // pairs
  pairRangeBodies: 1.25, pairMaxShiftFrac: 0.45,
  // contact, as shares of body height (ballGap of both arms together)
  hugPress: 0.01, kissGap: 0.006, slowGap: 0.03, ballGap: 0.2, lapCloth: 0.012,

  // captured performances
  showInSec: 0.16, showOutSec: 0.3, showMinRate: 0.8, showMaxRate: 2,
  showBig: 1.05, showSkirt: 0.6, showSwapSec: 0.8, dropBlendSec: 0.3,
  danceBpm: 120, dancePhraseBeats: 8, danceSwapBeats: 1, dancePace: 0.95, dancePulse: 1, danceFill: 1,

  // fighting
  blowBody: 0.6, blowLegs: 0.7, blowArms: 0.55, blowBlade: 0.35, blowMaxRate: 3.2,   // share of captured motion in a strike
  lungeMaxFrac: 1.3, lungeMaxBodies: 0.55, lungeOutRate: 10, lungeBodiesPerSec: 5,   // furthest and fastest a body steps in to land a blow
  blowHoldSec: 0.05, blowOutSec: 0.16,
  reelAmt: 1.25, reelHz: 3, reelDamp: 0.45, reelKeyed: 0.45,
  snapRad: 0.35, snapRate: 22, snapMinRadps: 6, snapMaxRadps: 20, hopRate: 14, spinMaxRadps: 22, turnMaxRadps: 26,

  // quadrupeds
  quadWalkDuty: 0.62, quadTrotDuty: 0.42, quadGallopDuty: 0.3,
  quadReachFrac: 1, quadTrotReachFrac: 1.05, quadGallopReachFrac: 1.25, quadMinCycleSec: 0.34, quadMaxCycleSec: 1.4,
  quadWalkSec: 0.9, quadTrotSec: 0.6, quadGallopSec: 0.5,
  quadTrotFroude: 0.55, quadGallopFroude: 2.2, quadHyst: 0.75, quadChangeSec: 0.3,   // v^2 / (g L) at which gaits change
  quadWalkLift: 0.15, quadTrotLift: 0.28, quadGallopLift: 0.36,
  quadWalkBob: 0.025, quadTrotBob: 0.06, quadGallopBob: 0.085, quadFlexRad: 0.14,
  quadWeight: 1, quadFlop: 1, quadStopRad: 0.14, quadStopDip: 0.1,
  quadNodRad: 0.08, quadTailRad: 0.2,
  quadTalkAmt: 1, quadTalkNodRad: 0.13, quadGestureGap: 0.85,

  // level of detail: fraction of screen height below which figures update less often
  lodHalfFrac: 0.12, lodQuarterFrac: 0.05, lodFingerFrac: 0.15, offscreenSec: 0.25,
};
