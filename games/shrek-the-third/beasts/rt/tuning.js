// Feel tuning for character animation. Units in the names: Sec, Ms, K (damping per second), Rad, Frac, M.
export const TUNE = {
  on: { look: true, blink: true, fidget: true, springs: true, footIK: true, lean: true, talkGestures: true, breath: true, autoAir: true, notice: true },
  // blending
  baseFadeSec: 0.22, actFadeSec: 0.1, actOutSec: 0.16, attackFadeSec: 0.04, locoFadeK: 14, airFadeK: 16,
  // gait
  walkStride: 1.55,      // stride (two steps) in leg lengths at an easy walk
  runStride: 3.4, strideExp: 0.55, minCadenceHz: 0.7, maxCadenceHz: 4.2,
  runAt: 2.6,            // leg lengths per second where walk turns to run
  dutyWalk: 0.6, dutyRun: 0.36, stepH: 0.16, runStepH: 0.42, bobWalk: 0.035, bobRun: 0.07,
  armSwing: 0.42, hipSway: 0.03, hipTwist: 0.12,
  leanPerAcc: 0.012, leanMaxRad: 0.22, turnLeanK: 0.035, turnLeanMaxRad: 0.2, leanK: 8,
  turnStepRad: 0.7, turnStepSec: 0.28, stopSettleK: 10,
  landDipK: 0.02, landRecoverK: 9,
  // look
  lookK: 9, eyeK: 28, lookYawMax: 1.25, lookPitchMax: 0.6, eyeYawMax: 0.5, eyePitchMax: 0.35, headShare: 0.75, noticeM: 5,
  // face
  faceK: 12, mouthK: 30, blinkSec: 0.16, blinkGapSec: [2.2, 5.5], dartGapSec: [0.5, 2.2], dartRad: 0.09,
  // idle
  breathHz: 0.27, fidgetGapSec: [6, 12],
  // reactions
  flinchK: 160, flinchD: 16, flinchRad: 0.35, squashAmt: 0.22, squashK: 260, squashD: 14,
  // springs
  springStepSec: 1 / 60, windK: 1.0,
  // level of detail: distance in body heights
  lod1: 9, lod2: 22, furDist: 7,
  busyFrom: 12, busyMin: 0.55, // beyond this many figures on stage, background figures drop detail sooner
  furMax: 3,                   // figures wearing shell fur at once
  ikK: 14,
};
