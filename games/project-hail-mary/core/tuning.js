// Feel tuning. Units are in the names; times drive dt-based motion.
export const T = {
  // camera
  camFovDeg: 30, camFollowPerS: 5,
  dragStartPx: 8, shakeDecayPerS: 1.6, shakeFrac: 0.04, fadePerS: 4.5, revealZoom: 1.18, revealTurnRad: 0.18,
  viewMinFrac: 0.42, viewPadPx: 10,
  // story camera
  storyFovDeg: 40, shotPitchDeg: 9, shotSizeM: 1.25, shotLines: 4, storyFollowPerS: 1.5, driftRad: 0.06,
  // people
  walkMps: 1.5, floatMps: 1.4, turnPerS: 7,
  // dialogue
  charsPerS: 70, autoAdvanceS: 1.6, lineGuardS: 0.12, chapterHoldS: 1.6, logLines: 60, singHoldS: 0.9,
  // voices
  voiceWaitS: 2.5, voiceLoadS: 6, voiceGapS: 0.55, voiceCutS: 0.08, voiceDuck: 0.4, voiceDuckS: 0.15, voiceReleaseS: 0.6, voiceHoldS: 1.0, voiceGain: 1.25,
  cueGapS: 0.35, listenMaxS: 25, cueEndWaitS: 14, barkGapS: 14, barkChance: 0.3,
  // Eridian song
  chordS: 0.5, chordGapS: 0.62, chordShortS: 0.34,
  // puzzles
  bufferS: 0.45, busyS: 0.18, roundGapS: 0.6, queueStepS: 0.12, stageGapS: 1.1, endHoldS: 1.2, aiThinkS: 0.9, aiStepS: 0.35, missMercyS: 0.4,
  pickSlopPx: 30, pickSlopTouchPx: 46, hitStopS: 0.06, shakeBad: 0.3, popS: 0.33, easePerS: 12,
  stepS: 0.26, burnS: 0.7, genS: 1.0, driftUnits: 22, dialRepeatS: 0.12, dialHoldS: 0.4,
  // timing checks
  beatPeriodS: 1.5, beatGoodS: 0.17, beatPerfectS: 0.075, beatGraceS: 0.05, stopS: 1.3, holdS: 1.1, holdZone: 0.16, longPressS: 0.28, beatRestS: 0.35, beatLeadS: 0.6,
  easyZoneMul: 1.6, hardZoneMul: 0.8, assistPerMiss: 0.12, assistMax: 0.5,
  // interface
  toastS: 3.2, hintAfterS: 22, hintRelaxedS: 10, noteS: 5, resultGuardS: 0.4,
  // network
  retryMs: 1000, retryMaxMs: 20000, resendS: 1.5,
};

export const FEEL = { buffer: true, hitStop: true, hints: true, reveal: true, assist: true, mercy: true, grace: true, barks: true };
