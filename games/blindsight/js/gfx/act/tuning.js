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
  eyeLeadS: 0.09, eyePerS: 38, headPerS: 5.5, headMaxYawRad: 1.15, headMaxPitchRad: 0.55, eyeMaxYawRad: 0.42, eyeMaxPitchRad: 0.3, eyeDownRad: 0.16,
  chestShare: 0.3, saccadeMinS: 0.35, saccadeMaxS: 1.6, saccadeRad: 0.035, avertChance: 0.3, avertRad: 0.25, avertS: 0.8, rollKeep: 0.4, rollMaxRad: 0.1,
  blinkMinS: 3, blinkMaxS: 6.5, blinkGapS: 2.2, blinkCueChance: 0.15, blinkGazeChance: 0.3, blinkCloseS: 0.06, blinkHoldS: 0.02, blinkOpenS: 0.12,

  // mouth
  lipLeadS: 0.045, lipAttackS: 0.06, lipReleaseS: 0.075, lipSharp: 0.8, lipGain: 1.15, jawGain: 1.1, lipMax: 1.0,

  // expression
  exprGain: 0.9, exprMax: 0.9, exprSwell: 0.12, exprInPerS: 4, exprOutPerS: 1.8, exprHoldS: 3.5, listenDelayS: 0.45, listenShare: 0.35, asym: 0.18, lidMax: 0.4,
  beatRad: 0.05, beatS: 0.32, nodRad: 0.1, shakeRad: 0.11,

  // body
  breathHz: 0.24, breathRad: 0.018, idleSwapMinS: 9, idleSwapMaxS: 20, fidgetMinS: 10, fidgetMaxS: 24,
  stressBelow: 0.5, alarmHoldS: 8, alarmAbove: 0.5,

  // gestures
  gestureChance: 0.75, gestureRestMinS: 1.4, gestureRestMaxS: 4, gestureBothChance: 0.12, gestureCaptureShare: 0.4,
  gestureLeadS: 0.4, gestureStrokeS: 0.28, gestureStayS: 0.55, gestureOutS: 0.5, gestureAmp: 1, gestureCaptureK: 0.8, gestureTorsoK: 0.35,

  // weightless
  floatDriftM: 0.05, floatDriftHz: 0.11, floatSwayRad: 0.07, glideFromMps: 0.6, glideFullMps: 3, glidePitchRad: 1.05, glidePerS: 2.2,

  // staging
  camWideM: 1.15, camMidM: 0.85, camCloseM: 0.6, camTightM: 0.5, camMinFov: 10, camMaxFov: 58, camEdgeRad: 0.12,
  camThirds: 0.26, camFrontK: 0.4, camEyeLine: 0.22, camHeadroomM: 0.3, camCrownM: 0.21, camSuitCrownM: 0.3, camAboveM: 0.12, camCorridorM: 2.6, camEnterRad: 0.2, camPushK: 0.06, camPushS: 8, camHoldS: 2.2, camCutRad: 0.75, camTurnPerS: 3.5,
  camNearM: 1.3, camFarM: 2.8, camReachM: 4.2, camClearM: 0.25, camDriftM: 0.012, camDof: 0.55, camDofClose: 0.8, camRollRad: 0.025,
  camNarrateM: 6, camEstablishM: 2.3, camEstablishS: 3.2, camEstablishMinS: 1.8, camEstablishFov: 52, camEstablishAgainS: 20, camProfileRad: 1.0,
};
