// Feel tuning for the motion layer. Units in names: Sec, Frac, Mul, K (damping per second), Rad, M.
export const MT = {
  on: { clips: true, loco: true, act: true, listen: true, mood: true, blend: true, plant: true, contact: true, frame: true, crowd: true },

  // idles
  idleRateJitter: 0.12,      // ± fraction of playback rate per figure
  idleShiftFrac: 0.035,      // slow weight shift in leg lengths
  idleShiftSec: 7,
  idleHabitMul: 0.6,         // share of a take's habitual lean and head carriage kept under the character's posture
  postureMul: 1,             // how much of each character's own posture rides on captured motion

  // one-shots
  gestureInFrac: 0.14, gestureOutFrac: 0.22,
  gestureMaxRate: 2.2,       // fastest a captured gesture is squeezed into a game clip
  strikeInFrac: 0.45,        // share of the wind-up spent leaving the stance
  strikeOutFrac: 0.4,        // share of the recovery spent returning to it
  strikeHoldSec: 0.045,      // the blow hangs at full extension
  strikeLunge: 0.1,          // extra forward drive at contact, leg lengths
  strikeReachMul: 1.04,
  hitMul: 1.5,

  // locomotion
  strideExp: 0.5, maxStrideMul: 1.7, minStrideMul: 0.35,
  maxSpan: 1.2,              // longest stance travel in leg lengths
  minDuty: 0.2, maxCadenceHz: 4.2,
  runBlend: [2.3, 3.3],      // leg lengths per second where walking turns to running
  sprintBlend: [4.5, 7.5],
  styleRunMul: 0.45,         // share of a character's own gait kept while running
  locoArmMul: 1.3, locoBobMul: 1.3, runStrideMul: 1.12, runLiftMul: 1.25, runLeanRad: 0.1, runPump: 0.2,

  // blending and weight
  blendSec: 0.3, blendActSec: 0.2, blendOutSec: 0.28, blendHitSec: 0.07, blendTalkSec: 0.35,
  leanPerAcc: 0.02, leanMaxRad: 0.1, startLeanRad: 0.08,
  turnLagRad: 0.45, turnLagHeroRad: 0.25,

  // feet, in leg lengths
  lockMax: 0.4, releaseK: 14,
  stepMin: 0.16, stepFight: 0.3, stepYawRad: 0.6, settleSec: 0.5,
  stepSec: 0.3, stepQuickSec: 0.18, stepLift: 0.1,

  // contact
  pairRange: 1.5,            // furthest partner, in average body heights
  stepMax: 0.75,             // furthest a body steps to meet, in its own heights
  closeSec: 0.55, releaseSec: 0.5,
  hugSqueeze: 0.95,          // share of the two torso depths kept between hugging bodies
  kissSqueeze: 0.04,         // torso overlap allowed in a kiss, in body heights

  // acting
  talkInSec: 0.25, talkOutSec: 0.45,
  gestureLeadSec: 0.06,      // strokes land slightly ahead of the stressed syllable
  warpMin: 0.6, warpMax: 1.7,
  accentRad: 0.09, accentDecaySec: 0.28,
  talkTorsoRad: 0.09, talkHeadRad: 0.15,   // soft limits on captured sway while speaking
  idleHushMul: 0.7,                        // share of the idle's wandering that settles during speech
  talkDriftSec: 1.2, talkDriftCut: 0.65,   // slower sway than this is mostly taken out
  listenRangeM: 7, listenDelaySec: [0.25, 0.8], listenK: 3,
  moodHoldSec: 5, moodFadeSec: 6,

  // keeping faces in frame. Lengths are metres for a 1.8 m person and scale with the actor's framing size.
  frameDropM: 0.04, frameRiseM: 0.04, frameSideM: 0.06, frameDeepM: 0.08,
  frameBowRad: 0.2, frameTipRad: 0.16, frameSadRad: 0.08, frameGrandRad: 0.1,   // how far the face may bow below or tip above its gaze, and the extra for moods
  frameGazeRad: 0.28, frameTurnRad: 0.45, frameTiltRad: 0.18,
  frameOwnRad: 0.16,         // how much of a character's habitual head pitch is kept
  frameLookDownRad: 0.3, frameLookUpRad: 0.2,               // how far the head follows a steep gaze on camera
  frameLensPull: 0.4, frameLensYawPull: 0.15,
  frameLensBowRad: 0.38, frameLensTipRad: 0.34,             // outer limit from the line to the lens
  frameSlackM: 0.06, frameLiftM: 0.05,                      // bodies built low stand a little taller
  frameTightM: 1.6, frameWideM: 3.2,                        // visible shot heights over which the hold fades
  frameLooseMul: 2.4, frameCine: 0.5,
  frameInK: 8, frameOutK: 2.5,
};
