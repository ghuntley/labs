// Feel values for performance: mouths, faces, bodies and contact. Units are in the names.
export const M = {
  // mouths
  lipLeadSec: 0.025,          // the mouth shapes a sound a little before it is heard
  jawGain: 1, jawMax: 0.62, jawShout: 1.35, jawWhisper: 0.75, jawSoft: 0.88, jawRush: 0.9,
  jawLeadSec: 0.045, jawLagSec: 0.05,          // how far a sound's hold on the jaw reaches before and after it
  roundLeadSec: 0.13, roundLagSec: 0.07,       // rounding starts well ahead
  shapeLeadSec: 0.06, shapeLagSec: 0.05,
  sealMinSec: 0.05, sealEdgeSec: 0.035,        // lips meet on every M, B and P
  biteMinSec: 0.06, biteJaw: 0.07,
  sealJaw: 0.08,                               // the jaw stays a little open behind sealed lips
  mouthReleasePerSec: 22, mouthFollowPerSec: 60,
  textPhonesPerSec: 13, textPauseSec: 0.28,
  legacyJaw: 1.8, legacyRound: 0.95, legacyWide: 1.1, legacyJawMax: 0.75,

  // beats
  beatLeadSec: 0.12, beatFallSec: 0.4,
  nodRad: 0.085, nodTurnRad: 0.06, headDriftRad: 0.03, browBeat: 0.4,

  // faces
  faceGain: 1, faceSettle: 0.88, faceSettleSec: 3, facePeak: 1.12,
  browPerSec: 9, eyePerSec: 8, cheekPerSec: 5.5, lipPerSec: 6,
  asym: 0.12, lifeAmt: 0.06,
  lidRest: 0.1, blinkCloseSec: 0.07, blinkHoldSec: 0.03, blinkOpenSec: 0.14, blinkEverySec: 3.4, blinkDouble: 0.12,
  saccadeMinSec: 0.35, saccadeMaxSec: 1.8, saccadePerSec: 45, scanRad: 0.035, wanderRad: 0.16,
  avertRad: 0.2, avertSec: 0.7, gazeMaxRad: 0.3, gazeMaxLegacyRad: 0.24,
  listenDelaySec: 0.45, listenK: 0.45, listenM: 6, listenNodChance: 0.35,

  // contact
  touchSec: 0.3, touchFarM: 1.6, reachLeanRad: 0.7, reachTwistRad: 0.6, reachStepM: 0.25, reachDipM: 0.5,
  pairSec: 0.45, pairFarM: 2.6, pairShiftM: 0.6, pairGapM: 0.03,
  autoSeat: false, seatUnderM: 0.11, seatMinM: 0.22, seatMaxM: 0.95, seatAutoM: 0.22, seatDeadM: 0.025, lieAutoM: 0.3,
  tableReachM: 0.12,
};
