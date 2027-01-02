// Every number that shapes performance and staging. Units are in the names.
export const A = {
  // blending
  blendHalfS: 0.12, quickHalfS: 0.05, slowHalfS: 0.2, gestureHalfS: 0.16, gestureFadeS: 0.35,

  // locomotion
  moveOnMps: 0.25, moveOffMps: 0.12, moveFadePerS: 7, briskFromMps: 1.75, jogFromMps: 2.3, runFromMps: 3.4, gaitBandMps: 0.6,
  leanPerMps2: 0.012, leanMaxRad: 0.12, bankPerRadS: 0.03,

  // feet
  footStepM: 0.16, footStepRad: 0.5, footStepS: 0.3, footLiftM: 0.06, footPlantM: 0.035, footReleaseM: 0.22, pelvisDropM: 0.12,

  // seats
  seatFleshM: 0.1, seatBackM: 0.04, tableReachM: 0.75, tableAboveSeatM: 0.27,

  // gaze
  eyeLeadS: 0.09, eyePerS: 38, headPerS: 5.5, headMaxYawRad: 1.15, headMaxPitchRad: 0.55, eyeMaxYawRad: 0.55, eyeMaxPitchRad: 0.35,
  chestShare: 0.3, saccadeMinS: 0.35, saccadeMaxS: 1.6, saccadeRad: 0.035, avertChance: 0.35, avertRad: 0.3, avertS: 0.9,
  blinkMinS: 2.2, blinkMaxS: 5.5, blinkCloseS: 0.07, blinkHoldS: 0.03, blinkOpenS: 0.14,

  // mouth
  lipLeadS: 0.045, lipAttackS: 0.06, lipReleaseS: 0.075, lipSharp: 0.8, lipGain: 1.15, jawGain: 1.1, lipMax: 1.0,

  // expression
  exprGain: 1.15, exprSwell: 0.25, exprInPerS: 5, exprOutPerS: 1.6, exprHoldS: 5, listenDelayS: 0.45, listenShare: 0.4, asym: 0.18,
  beatRad: 0.07, beatS: 0.32, nodRad: 0.13, shakeRad: 0.14,

  // body
  breathHz: 0.24, breathRad: 0.018, idleSwapMinS: 9, idleSwapMaxS: 20, fidgetMinS: 10, fidgetMaxS: 24,
  gestureHoldS: 0.7, stressBelow: 0.5,

  // weightless
  floatDriftM: 0.05, floatDriftHz: 0.11, floatSwayRad: 0.07, glideFromMps: 0.6, glideFullMps: 3, glidePitchRad: 1.05, glidePerS: 2.2,

  // staging
  camWideM: 1.5, camMidM: 0.85, camCloseM: 0.56, camTightM: 0.42, camMinFov: 10, camMaxFov: 58, camEdgeRad: 0.12,
  camThirds: 0.28, camEyeLine: 0.26, camPushK: 0.06, camPushS: 8, camHoldS: 2.2, camCutRad: 0.75, camTurnPerS: 3.5,
  camNearM: 1.3, camFarM: 2.8, camReachM: 4.2, camClearM: 0.25, camDriftM: 0.012, camDof: 0.55, camDofClose: 0.8, camRollRad: 0.025,
};
