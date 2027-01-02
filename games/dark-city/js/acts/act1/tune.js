// Numbers that shape how the act 1 sets move and how their shots are framed.
export const T = {
  // the swinging bulb in room 614
  swingRad: 0.2, swingPeriodSec: 3.1, swingKickRad: 0.16, swingSettleSec: 9,
  // goldfish
  fishSwimRadPerSec: 0.7, fishFlopHz: 2.2, fishHopM: 0.035,
  // lamps that stutter when someone tunes
  strainJitterM: 0.006, strainHz: 23, strainDip: 0.55,
  // neon and signs
  chaseHz: 1.6, neonBreathHz: 0.35, signSwapSec: 2.4,
  // machinery
  armIdleRadPerSec: 1.3, armIdleRad: 0.16, armDrivenRadPerSec: 6, armDriveMidRad: 0.55, armDrivenRad: 0.75, armStrikeRad: 1.72, gearRadPerSec: 0.7, plankFallSec: 0.7,
  fanRadPerSec: 5, clockTickSec: 1,
  // cloth and beads
  beadSwingRad: 0.5, beadReachM: 0.7, beadDampPerSec: 2.5, drapeSwayM: 0.012,
  // steam, smoke and drifting things
  driftMps: 0.25, trainEverySec: 40, trainMps: 14,
  // camera
  pushMps: 0.06, pushMaxFrac: 0.18, handM: 0.006, handHz: 0.4, tiltRad: 0.07, tiltHardRad: 0.13,
  closeM: 1.25, midM: 2.1, fullM: 3.3, overBackM: 0.8, overSideM: 0.45,
  apClose: 0.5, apMid: 0.35, apWide: 0.2,
  // pacing of staged moments
  beatSec: 0.5, holdSec: 1.2, insertSec: 1.6,
  // how much small dressing each quality tier keeps
  detail: [0, 0.45, 1, 1.15, 1.3],
};
