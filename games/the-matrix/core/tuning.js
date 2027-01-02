// Feel tuning for the core engine. Combat keeps its own values in combat/tuning.js.
export const T = {
  stepSec: 1 / 60,
  maxStepsPerFrame: 4,
  gravity: 18,
  walkSpeed: 1.6, jogSpeed: 3.6, runSpeed: 5.6, sprintSpeed: 8, crouchSpeed: 1.5,
  accelSec: 0.12, decelSec: 0.1, turnRate: 14,
  jumpHeightM: 1.1, jumpApexSec: 0.36, fallGravityMul: 1.5, coyoteMs: 100, jumpBufferMs: 120,
  stepUpM: 0.4, actorRadiusM: 0.3,
  interactRadiusM: 2.0, gotoRadiusM: 1.5,
  camDistM: 3.4, camHeightM: 1.55, camShoulderM: 0.45, camFov: 55, camFollowK: 14, camSens: 0.0026, camMinPitch: -1.1, camMaxPitch: 0.9,
  shakeDecay: 1.6, shakeMaxM: 0.12, shakeMaxRad: 0.03,
  lineCharsPerSec: 15, lineMinSec: 1.4, linePadSec: 0.35, lineGapSec: 0.25,
  qteWindowSec: 1.6, qtePerfectSec: 0.25,
  hintAfterSec: 45,
  skipHoldSec: 0.6,
  slowEaseK: 10,
};
