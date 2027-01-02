// Feel tuning. Units are in the names; times drive dt-based motion.
export const T = {
  // camera
  camFovDeg: 22, camPitchDeg: 42, boardPitchDeg: 50, camFollowPerS: 7, camZoomStep: 1.15, camTurnDeg: 60,
  dragStartPx: 8, shakeDecayPerS: 1.6, shakeFrac: 0.05, fadePerS: 4, revealS: 1.6, followWeight: 0.35, idleOrbitRadPerS: 0.05,
  boardMinFrac: 0.5, boardPadPx: 18,
  // story camera
  storyFovDeg: 38, shotPitchDeg: 13, shotPitchOutDeg: 9, shotSizeM: 1.5, shotLines: 4, storyFollowPerS: 1.6, driftRad: 0.07,
  // board
  hexStepS: 0.16, hopHeightM: 0.18, lungeS: 0.32, hitStopS: 0.07, hitStopHeavyS: 0.13, hitFlashS: 0.12,
  dieS: 0.5, spawnS: 0.4, selectLiftM: 0.12, selectEasePerS: 16, pickSlopM: 0.35,
  aiThinkS: 0.45, aiGapS: 0.25, fastMul: 2.6, slowMoScale: 0.35, slowMoS: 0.6,
  shakeHit: 0.25, shakeTake: 0.4, shakePremise: 0.8, bufferS: 0.6, undoLimit: 3, autoEndS: 0.5, endHoldS: 1.4,
  // tactics and lesser games
  tacHexPx: 46, tacCloseMax: 1.45, tacLeanFrac: 0.4, tacEdgePx: 18,
  tacStepS: 0.2, tacGapS: 0.12, lesserThinkS: 0.6, lesserMoveS: 0.28, flipGapS: 0.08, revealHoldS: 2.2,
  // people
  walkMps: 1.7, turnPerS: 10,
  // dialogue
  charsPerS: 70, autoAdvanceS: 1.6, lineGuardS: 0.12, chapterCardS: 2.6, logLines: 60,
  // voices
  voiceWaitS: 2.5, voiceLoadS: 6, voiceGapS: 0.55, voiceCutS: 0.08, voiceDuck: 0.4, voiceDuckS: 0.15, voiceReleaseS: 0.6, voiceHoldS: 1.0, voiceGain: 1.25, lipEasePerS: 22,
  // interface
  toastS: 3.2, hintAfterS: 25, floatS: 3.2, resultGuardS: 0.4,
  // network
  retryMs: 1000, retryMaxMs: 20000, resendS: 1.5,
};

export const FEEL = { hitStop: true, slowMo: true, idle: true, undo: true, hints: true, follow: true, reveal: true, buffer: true };
