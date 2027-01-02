// Feel values for the engine. Units are in the names.
export const TUNE = {
  stepSec: 1 / 60,
  maxStepsPerFrame: 5,
  // movement, for a 1.8 m body; scaled by size
  walkMps: 1.7, jogMps: 3.8, runMps: 6.2, sneakMps: 1.4,
  accelSec: 0.1, stopSec: 0.08, turnRadps: 13,
  jumpHeightM: 1.15, jumpApexSec: 0.38, fallGravityMul: 1.7, shortHopMul: 0.5, airControl: 0.8,
  coyoteMs: 110, jumpBufferMs: 130, stepUpM: 0.45, snapDownM: 0.5, gravityMps2: 20,
  // interaction
  useRadiusM: 2.2, reachRadiusM: 1.6, pickupRadiusM: 1.3,
  // camera
  camDistM: 4.6, camHeightFrac: 0.82, camShoulderM: 0.35, camFovDeg: 55, camFollowRate: 12, camRadPerPx: 0.0028,
  // On tall screens words and thumbs fill the lower part, so subjects ride higher (share of the half view).
  tallLift: 0.2,
  camPitchMin: -1.15, camPitchMax: 0.75, camAutoTurnRate: 1.2, camAutoTurnDelaySec: 1.5,
  // brawl camera (engine/ring.js)
  fightPitchRad: -0.04, fightDistMul: 0.92, fightFovDeg: 50, fightDrop: 0.2, fightShoulderM: 0.2, fightTurnRate: 1.8, fightEaseRate: 2.5,
  fightLean: 0.4, fightLeanMaxM: 1.6, fightSpread: 0.55, fightBackMaxM: 1.6, fightSideRad: 0.75, fightSideMaxRad: 1.35, fightStickM: 1.5,
  fightShowM: 1.2, fightPunchM: 0.35,
  // gameplay camera that keeps a second character in view
  watchTurnRate: 1.6, watchBackMul: 1.35, watchSmallBackMul: 1.1, watchSideRad: 0.45, watchFovMaxDeg: 72, watchBias: 0.45,
  // walking-and-talking camera
  strollCam: true, strollAfterSec: 0.25, strollMinM: 6, strollNearM: 9, strollSpanM: 4.5, strollGapM: 0.7, strollHallM: 30, strollLingerSec: 4, strollCutSec: 3.5, strollFovDeg: 34, strollZoom: 1, strollBlur: 0.3,
  strollLookRad: 0.6, strollLeaveSec: 0.6, talkLean: 0.3,
  // the same camera for talk in one place, with ordinary steering
  chatCam: true, chatAfterSec: 0.25, chatMinSec: 1.4, chatNearM: 6.5, chatFarM: 10, chatWanderM: 5, chatCutSec: 3, chatLingerSec: 1.5, chatSpanM: 7, chatGoalM: 9, chatApartM: 4.5,
  // closer shots inside that coverage, in head heights of frame; talk alone; cutting away to a distant speaker
  singleFovDeg: 30, oneHeads: 4.2, nearHeads: 3.0, wideHeads: 6.5, singleBlur: 0.45,
  soloCam: true, soloMinM: 7, soloMinSec: 2.2, cutawayMaxM: 60, cutawayMaxSec: 4.5, cutawayGapSec: 7,
  // coverage of conversations in cutscenes (engine/director.js)
  coverMemorySec: 6, twoShotGap: 1.4, coverSplit: true, coverSplitSec: 6.5, overEdge: 0.5,
  // framed shots keep their subjects in view; walkers step round one another
  angleYieldCost: 0.6, keepInFrame: true, keepInFrameRate: 4, avoidOthers: true, avoidLookM: 1.6, glanceInPlay: true,
  shakeDecayPerSec: 1.8, shakeMaxM: 0.14, shakeMaxRad: 0.03,
  // dialogue
  charsPerSec: 14, lineMinSec: 1.3, linePadSec: 0.4, lineGapSec: 0.22, barkGapSec: 4,
  // prompts
  promptWindowSec: 1.8, promptPerfectSec: 0.22, mashCount: 8, holdSec: 1,
  hintAfterSec: 40, skipHoldSec: 0.6,
  camReturnSec: 0.7, shotBlur: 0.3, playBlur: 0.2, lineSkipAfterSec: 0.3,
  timeEaseRate: 9,
};
