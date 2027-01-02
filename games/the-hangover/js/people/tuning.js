// Feel of the cast. Times in seconds, distances in metres, angles in radians.
export const FEEL = {
  on: { breathe: true, shift: true, look: true, feet: true, lean: true, talk: true, fidget: true, sway: true, notice: true, blink: true, darts: true },

  // blending
  poseBlendSec: 0.3,
  actInSec: 0.16,
  actOutSec: 0.24,
  hitInSec: 0.06,          // strikes and reactions start at once
  moveInPerSec: 9,         // standing -> walking
  moveOutPerSec: 7,
  speedFollowPerSec: 10,
  talkInPerSec: 4,
  talkOutPerSec: 2.2,
  talkHoldSec: 0.7,        // keep gesturing through short gaps between lines

  // locomotion
  moveMinMps: 0.12,
  jogFromMps: 2.1,
  runFromMps: 4.2,
  cadenceMin: 0.55,
  cadenceMax: 1.7,
  leanPerAccel: 0.012,     // rad per m/s²
  leanMaxRad: 0.12,
  bankPerTurn: 0.035,      // rad per rad/s
  bankMaxRad: 0.14,
  turnStepRadPerSec: 1.5,  // turning on the spot faster than this takes steps

  // life
  breathSec: 4.2,
  breathRad: 0.018,
  shiftEverySec: 7,
  shiftM: 0.025,
  fidgetAfterSec: 8,
  fidgetGapSec: 9,
  noticeM: 5,

  // gaze
  lookPerSec: 7,
  lookMaxYawRad: 1.25,
  lookMaxPitchRad: 0.6,
  lookGiveUpRad: 2.3,      // beyond this the head returns forward
  eyePerSec: 30,
  eyeMaxRad: 0.45,
  blinkEverySec: 3.6,
  blinkSec: 0.16,
  dartEverySec: 1.1,
  dartRad: 0.07,

  // face
  facePerSec: 9,
  mouthOpenPerSec: 32,
  mouthClosePerSec: 22,
  mouthOpenM: 0.0095,      // how far the lips part on a full 'aa'

  // seated hands
  tableAboveSeatM: 0.31,   // where a table top is when none can be found
  tableMinM: 0.17,         // range above the seat searched for a table
  tableMaxM: 0.55,
  scootMaxM: 0.14,         // how far a sitter slides forward to reach a table
  tableLeanMaxRad: 0.28,

  // feet and reach
  footMaxStepM: 0.35,
  footPerSec: 14,
  reachPerSec: 8,

  // secondary motion
  swayStiffness: 60,
  swayDamping: 7,
  swayMaxM: 0.05,

  flashSec: 0.35,

  // background crowds
  crowdSeatM: 0.45,
  crowdStoolM: 0.6,        // casino stools
  crowdFps: 12,
  crowdLoopSec: 6,
  crowdBlendSec: 0.35,
  crowdTurnRadPerSec: 3,
  crowdWrapM: 70,          // on a long street, walkers stay within this of the viewer
  crowdLodM: [4, 10, 16, 22, 30],
  crowdFarM: [40, 70, 110, 150, 200],
  crowdShadowM: [0, 6, 12, 18, 26],

  // detail, by quality level 0..4
  lodM: [4, 9, 13, 18, 26],
  faceM: [0, 7, 11, 15, 20],
  softHairM: [0, 0, 3, 5, 7],
  groomSoftM: [0, 0, 6, 9, 12],
  hairM: [6, 14, 22, 30, 40],
  gearM: [10, 18, 28, 40, 60],
  farAnimM: [8, 14, 20, 28, 40],
  texMax: [256, 768, 1536, 2048, 2048],
  keepUnused: [2, 4, 8, 14, 20],
};
