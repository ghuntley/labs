// Feel of movement and faces. Units are in the names.
export const TUNE = {
  // blending between poses
  poseFadeSec: 0.35, sitFadeSec: 0.6, lieFadeSec: 0.8, sleepFadeSec: 1.4, wakeFadeSec: 0.5,
  actInSec: 0.12, actOutSec: 0.25, overlayFadeSec: 0.25,
  // locomotion
  moveStartMps: 0.08, moveBlendPerSec: 10, speedDampPerSec: 12, minStrideMps: 0.35, maxCadence: 1.8, jogFromMps: 2.5,
  leanPerMps2: 0.012, leanMaxRad: 0.12, turnLeanPerRad: 0.05, turnLeanMaxRad: 0.14,
  // gaze
  lookBlendPerSec: 5, lookMaxYawRad: 1.25, lookMaxPitchRad: 0.55, lookGiveUpRad: 2.2, chestShare: 0.18,
  gazePerSec: 40, gazeMaxRad: 0.42, glanceRad: 0.05, glanceEverySec: 1.6, saccadeRad: 0.03,
  headLagSec: 0.12, headShare: 0.8, headPerSec: 7, avertHead: 0.45, lookHoldSec: 1.2, hearNearM: 4, hearFarM: 9,
  // face
  faceGain: 0.85, richGain: 1, moodRest: 0.85, facePerSec: 7, blinkEverySec: 3.6, blinkSec: 0.2, lidRest: 0.16,
  faceAsym: 0.16, faceDrift: 0.07, tintK: 0.4, afterglow: 0.6, afterglowSec: 8, browBeat: 0.9, listenK: 1.5, speechCheek: 0.12, headGain: 1, alienSpeech: 0.8,
  jawGain: 0.85, lipRound: 0.9, lipWide: 0.8, lipPerSec: 32, nodRad: 0.05,
  faceM: 16,
  // aligned speech
  speechGain: 1, speechMax: 1.15, speechRest: 0.2, speechSmooth: 1, speechLeadSec: 0.03, sealHoldSec: 0.04, sealRampSec: 0.04,
  visemeGain: 0.85, legacyGain: 1,
  // life
  breathHz: 0.26, breathRad: 0.012, trembleRad: 0.02, trembleHz: 11,
  // fitting into places
  embraceGapM: 0.37, embraceReachM: 0.9, embraceStepM: 0.2,
  captorReachM: 0.9, captorGapM: 0.3, captorSideM: 0.16, captorStepM: 0.35, captorPerSec: 6,
  // body acting
  bodyGain: 1, carryGain: 1, bodyPerSec: 4, bodyM: 22, weightShiftM: 0.03,
  gestRate: 1, gestSize: 1, gestCloseK: 0.8, gestGapSec: 1.1, gestLeadSec: 0.06, gestPreSec: 0.45, gestPostSec: 0.6, handPerSec: 16, restSec: 0.9,
  actCloseK: 0.7, talkHoldSec: 6, frameWideM: 2.4, frameCloseM: 0.7,
  musicBpm: 96,
  // contact
  seatM: 0.45, touchSec: 0.4, fitPerSec: 10, rescanSec: 6, reachLeanRad: 0.45,
  autoFit: 1, fitM: 30, fitsPerFrame: 2, measureMs: 80, seatSinkM: 0.005, seatShiftM: 0.12, palmM: 0.012, tableNearM: 0.5, tableRest: 1, reachStepM: 0.3, guessReachM: 1.1, pickUpM: 0.9, poundLeanRad: 0.22,
  // feet
  footLock: 1, groundFit: 1, feetM: 14, footSlipM: 0.16, footFreePerSec: 14, stepAfterM: 0.1, stepAfterRad: 0.6, stepSec: 0.26, stepLiftM: 0.06, footRiseM: 0.28, footDropM: 0.25,
};
