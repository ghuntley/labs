// Feel values for the engine. Set pieces keep theirs in js/play/tuning.js.
export const TUNE = {
  stepSec: 1 / 60,
  maxStepsPerFrame: 5,

  // on foot
  walkMps: 1.5,
  strollMps: 2.3,          // default pace indoors
  jogMps: 3.4,             // default pace outdoors
  runMps: 5.0,
  sneakMps: 1.3,
  speedUpSec: 0.14,
  slowDownSec: 0.1,
  turnRadPerSec: 11,
  bodyRadiusM: 0.3,
  stepUpM: 0.4,
  gravityMps2: 16,
  stickDeadZone: 0.18,
  stickCurve: 1.4,

  // company
  followGapM: 1.7,
  followCatchUpM: 5,
  followWarpM: 28,

  // reaching things
  useRadiusM: 1.9,
  arriveRadiusM: 1.4,
  useBufferMs: 200,
  swapCooldownMs: 250,
  knackCooldownSec: 2.5,
  knackPulseSec: 5,

  // camera
  camDistM: 3.3,
  camIndoorDistM: 2.7,
  camHeightM: 1.55,
  camShoulderM: 0.4,
  camFovDeg: 55,
  camFollowRate: 12,
  camAutoTurnRate: 1.2,
  camRadPerPx: 0.0042,
  camPitchMin: -1.0,
  camPitchMax: 0.6,
  shakeDecayPerSec: 1.8,
  shakeMaxM: 0.1,
  shakeMaxRad: 0.025,

  // dialogue
  charsPerSec: 14.5,
  lineMinSec: 1.3,
  linePadSec: 0.4,
  lineGapSec: 0.22,
  lineSkipAfterSec: 0.3,
  skipHoldSec: 0.7,

  // prompts
  promptWindowSec: 1.8,
  promptPerfectSec: 0.22,
  promptBufferMs: 120,
  promptMercy: 0.25,       // each miss on the same prompt makes the next try easier
  promptMercyMax: 1,
  promptTapShare: 0.2,     // progress from each press on a hold prompt
  promptDrain: 0.3,
  hintAfterSec: 30,

  // scoring
  pointsClue: 100,
  pointsExtra: 50,
  pointsPhoto: 250,
  pointsGood: 60,
  pointsPerfect: 120,
  maxChapterScore: 20000,

  // live pack
  netSendHz: 8,
  netDelaySec: 0.15,
  netRetryMs: 1500,
  netRetryMaxMs: 30000,
  packAssist: 0.25,
  backBoost: 0.7,
  backBoostSec: 10,
  pointsBet: 300,
  pointsSpotted: 75,       // for following up a find a friend pointed out
  spottedReach: 1.5,

  // switches for individual feel patterns
  feel: { buffer: true, autoCamera: true, lateHints: true, bodyPush: true, shake: true, hitStop: true },
};
