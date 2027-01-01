// Every feel number lives here. Distances are in stage pixels (1600 x 900).
export const T = {
  // walking
  walkSpeedPxPerSec: 330, // at scale 1
  runSpeedPxPerSec: 620,
  walkAccelSec: 0.08,
  walkStopSec: 0.06,
  strideRate: 0.05, // walk-cycle radians per px
  arriveDistPx: 4,
  doubleTapMs: 380,
  depthSpeedFactor: 0.62,

  // input
  touchSlopPx: 14, // extra hotspot padding for fingers, in screen px
  mouseSlopPx: 4,
  longPressMs: 480,
  dragStartPx: 12,
  lineGuardMs: 140, // ignore the click that opened a line
  choiceGuardMs: 220,

  // speech
  lineBaseSec: 1.1,
  linePerCharSec: 0.052,
  lineMinSec: 1.7,
  lineMaxSec: 7.5,
  textSpeeds: [1.45, 1, 0.7],

  // camera and transitions
  fadeSec: 0.28,
  camFollow: 5,
  camLookAhead: 90,
  duelZoom: 1.12,
  zoomRate: 3.5,
  shakeDecay: 1.8,
  shakeMaxPx: 16,
  maxDpr: 2,

  // feedback
  pickupFlySec: 0.65,
  toastSec: 3.6,
  bannerSec: 3.2,
  idleJokeSec: 38,
  hintNudgeSec: 100,
  hintNudgeMisses: 6,
  coinGlintEverySec: 3.2,
  revealSec: 3,

  // story duels
  duelToWin: 3,
  duelChoices: 4,
  knownChoices: 3,
  improvChoices: 6,
  assistChoices: 2,
  clashSec: 0.75,
  hitStopSec: 0.09,
  duelStepPx: 46,
  duelMaxShiftPx: 120,

  // live cove
  liveSendHz: 5,
  peerRunDist: 160, // beyond this a peer hurries to catch up
  peerSnapDist: 500,
  emoteSec: 3.4,
  emoteGapMs: 900,
  retryMs: 2000,
  maxRetryMs: 30000,
  ackResendMs: 600,
  awayGraceMs: 45000,

  // audio
  musicGain: 0.5,
  sfxGain: 0.8,
  duckDb: 5,
  crossfadeSec: 1.6,
};

export const COVE = {
  maxSeats: 8,
  rooms: 6,
  puzzles: 24,
  deck: 16,
  emotes: 8,
  milestones: 8,
  inviteMs: 20000,
  attackMs: 15000,
  answerMs: 11000,
  soreAnswerMs: 7000,
  quickMs: 3500,
  revealMs: 4200,
  introMs: 2200,
  doneMs: 9000,
  toWin: 3,
  hand: 3,
  choices: 4,
  maxBottles: 10,
  bottleGapMs: 8000,
  feed: 8,
  maxDuels: 4,
};
