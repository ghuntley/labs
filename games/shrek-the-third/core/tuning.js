// Feel tuning for the core engine. Gameplay keeps its own values in play/tuning.js.
// Units: Sec, Ms, M (metres), Mps (m/s), Rad, K (damping rate per second), Frac (0..1).
export const T = {
  stepSec: 1 / 60, maxStepsPerFrame: 5,
  gravityMps2: 20,
  walkMps: 1.8, jogMps: 4.2, runMps: 6.2, sprintMps: 8.2, sneakMps: 1.7,
  accelSec: 0.1, decelSec: 0.08, turnRadPerSec: 13,
  jumpHeightM: 1.4, jumpApexSec: 0.38, fallGravityMul: 1.6, coyoteMs: 110, jumpBufferMs: 130,
  stepUpM: 0.45, snapDownM: 0.45,
  useRadiusM: 2.2, reachRadiusM: 1.6,
  camDistM: 5.2, camHeightFrac: 0.8, camFov: 55, camFollowK: 12, camSens: 0.0028, camPitch: -0.22, camMinPitch: -1.2, camMaxPitch: 0.6,
  camAutoK: 1.6, camAutoDelaySec: 1.2,
  coverPushFrac: 0.06, coverHeadTurnRad: 0.9, coverReactMinSec: 4.5, coverReactAtFrac: 0.62,
  followBiasM: 0.06, followDeadM: 0.05, followMaxM: 0.4, followK: 5,
  shakeDecay: 1.7, shakeMaxM: 0.16, shakeMaxRad: 0.03,
  lineCharsPerSec: 15, lineMinSec: 1.3, linePadSec: 0.35, lineGapSec: 0.22,
  promptWindowSec: 1.8, promptPerfectSec: 0.22,
  hintAfterSec: 50, skipHoldSec: 0.6, slowEaseK: 10,
  subMinSec: 1.3, subReadCps: 18, subLingerSec: 0.3,
  captionSec: 2.6, captionGapSec: 3, captionRangeM: 40,
  coinValue: 10, secretValue: 250, pickupRadiusM: 1.3,
};
