// Every number that shapes how Spaceballs feels. Units are in the names.
export const T = {
  stepS: 1 / 60,

  // walking
  walkMps: 1.7, runMps: 4.2, heroMps: 3.6, strollMps: 1.5, accelS: 0.1, stopS: 0.07, turnPerS: 12, actorTurnPerS: 7,
  bodyR: 0.32, arriveM: 0.12, followGapM: 1.8, stuckS: 2.5, gravity: 18,

  // camera
  camDistM: 4.2, camHeightM: 1.5, camShoulderM: 0.45, camLagPerS: 9, camFov: 50, camTurnPerS: 2.4, camAutoPerS: 1.2, camBlendS: 0.6,
  camPitchMin: -0.5, camPitchMax: 1.1, shakeDecayPerS: 1.6, shakeM: 0.12, shakeRad: 0.03, dofK: 0.55, refitPerS: 2.5, gazeMaxRad: 1.2, seatGazeRad: 0.8, cheatRad: 0.45, openRad: 0.4, twoMaxM: 2.05, heldMaxM: 3.2,
  performSpanM: 1.9, performLagPerS: 5, leadDistM: 3.4, leadTurnPerS: 2.2, threatDistM: 5.2, threatUpM: 3.0, threatTurnPerS: 1.6,

  // talking and comic timing
  gapS: 0.22, cutGapS: -0.12, slowGapS: 0.85, holdAfterBeatS: 0.55, readCharsPerS: 15, minLineS: 0.9,
  beatLeadS: 0.75, beatPerfectS: 0.11, beatGoodS: 0.26, beatLateS: 0.7, beatEarlyS: 0.45,
  skipHoldS: 0.6, advanceLockS: 0.25, shotMinS: 1.6,

  // interaction
  reachM: 1.6, useM: 2.0, bufferS: 0.2, hintAfterS: 25, qteWindowS: 1.4, qtePerfect: 0.18, mashPerPress: 0.09, mashDecayPerS: 0.25,

  // scoring, in spacebucks
  payPerfect: 500, payGood: 250, payOk: 100, payQte: 300, payMerch: 1000, payScene: 1000, streakK: 0.1,

  // faces and bodies
  mouthHz: 50, lipsLeadS: 0.05, lipsBlendS: 0.07, mouthLeadS: 0.04, mouthK: 0.8, blinkS: 0.16, blinkEveryS: 4, nodRad: 0.06,
  feelK: 1.1, feelPerS: 7, hearFeelK: 0.4, clothTrail: 0.03, faceKeyK: 0.5, bodiesKept: 16, bodiesKeptLow: 10, faceFarM: 25,

  // flow
  fadeS: 0.35, retryS: 1.6, hitStopS: 0.07, stuntWindsMax: 3,

  // devices
  mouseRadPerPx: 0.005, touchRadPerPx: 0.006, touchStickPx: 56,

  // voice
  voiceWaitS: 4, voiceCacheClips: 24, voiceFadeS: 0.06, duckK: 0.45,

  // live
  sendHz: 8, interpS: 0.15, retryMs: 1500, retryMaxMs: 30000,
};

// Switches for individual patterns.
export const ON = { shake: true, hitStop: true, autoCam: true, buffer: true, assist: true, laugh: true, dof: true };

// 0 matinee, 1 feature, 2 director's cut
export const DIFF = [
  { name: 'Matinee', window: 1.6, hurt: 0.5, foe: 0.7, time: 1.5 },
  { name: 'Feature presentation', window: 1, hurt: 1, foe: 1, time: 1 },
  { name: 'Director’s cut', window: 0.75, hurt: 1.4, foe: 1.25, time: 0.85 },
];
