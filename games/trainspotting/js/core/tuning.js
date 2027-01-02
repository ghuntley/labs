// Feel values for the shared engine. Units are in the names.
// Gameplay systems keep theirs in js/play/tuning.js.
export const T = {
  stepHz: 60,

  // on foot
  walkMps: 2.2, indoorWalkMps: 1.8, runMps: 5.2, indoorRunMps: 3.4, sneakMps: 1.3,
  accelSec: 0.1, decelSec: 0.08, turnAccelMul: 2, turnRateRadPerSec: 13, npcTurnPerSec: 7,
  bodyRadiusM: 0.3, stepUpM: 0.5, groundSnapPerSec: 18, leanPerRadPerSec: 0.03, maxLeanRad: 0.14,
  rehearseMs: 150, crowdMax: 32, crowdBusy: 12, crowdShadowM: 7, onceSlowest: 0.85, onceFastest: 1.5,
  stickDeadZone: 0.18, stickCurve: 1.6, touchWalkGain: 1.7, followGapM: 1.8,

  // interaction
  reachM: 1.8, reachOutdoorM: 2.6, arriveM: 1.4, inputBufferMs: 200,
  dialogueMinMs: 250, lineGapSec: 0.35, readCharsPerSec: 15, readMinSec: 1.4, hintAfterSec: 40,
  chooseGuardMs: 300, toastSec: 2.6, cardSec: 3.2,

  // camera
  camDistM: 3.8, camDistIndoorM: 2.6, camHeightM: 1.5, camShoulderM: 0.4, camFollowPerSec: 11, camCollideInPerSec: 30, camCollideOutPerSec: 4,
  camAutoFollowPerSec: 0.9, lookRadPerPx: 0.0042, touchLookRadPerPx: 0.006, pitchMinRad: -0.45, pitchMaxRad: 1.1,
  fovDeg: 55, fovIndoorDeg: 62, fovRunAddDeg: 7, fovBlendPerSec: 5, lookAheadM: 0.7, camBlendPerSec: 6,
  tallShotKeep: 0.45, tallShotMaxDeg: 92, tallPlayKeep: 0.6, tallPlayMaxDeg: 100, tallFollowMaxDeg: 84,
  gaugeLift: 0.1, coverResetSec: 6, coverHoldSec: 7, focusPullPerSec: 6, fnDof: 0.45,
  shakeDecayPerSec: 1.6, shakeMaxM: 0.14, shakeMaxRad: 0.03, hitStopMs: 70, fadeSec: 0.4,

  // retries and scoring
  mashPerSec: 6, mashAfterSec: 0.25, countUpSec: 0.8, gameIdleSec: 20,
  easePerFail: 0.15, easeMax: 0.45, assistEase: 0.35, retryDelayMs: 900,
  scoreGame: 500, scoreTask: 50, scoreScene: 100, scoreMax: 20000,
  chapterMax: 10000, chapterFloor: 0.4, retryCost: 0.08,

  // light
  nightFill: 0.16, contactShadow: 0.55, playDof: 0.6, playDofAheadM: 8, playDofDead: 0.5,

  // faces
  faceGain: 1, faceBlendPerSec: 6, faceLingerSec: 6, jawOpen: 0.85, lipRound: 0.8, lipWide: 0.7,
  lidRest: 0.12, blinkSec: 0.16, blinkEverySec: 3.6, glanceEverySec: 1.6, glanceRad: 0.06, gazeMaxRad: 0.22, nodRad: 0.06, browLift: 0.45,

  // audio
  pitchJitter: 0.07, musicFadeSec: 1.2, duckDb: 8, voiceWaitSec: 6,

  // frame rate governor
  govWindowSec: 3, govSettleSec: 1.5, govMinScale: 0.6, govLowFps: 38, govHighFps: 57, govLowTouchFps: 26, govHighTouchFps: 50, govDropFps: 20,

  // network
  sendHz: 8, interpSec: 0.15, retryMs: 1000, retryMaxMs: 15000, aidCooldownSec: 12,
};
