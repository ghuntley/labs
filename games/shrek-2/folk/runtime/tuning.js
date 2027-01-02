// Feel and timing of faces, secondary motion and level of detail.
export const TUNE = {
  // face
  faceInRate: 14,          // 1/s exponential approach toward a new expression
  faceOutRate: 9,
  mouthOpenRate: 38, mouthCloseRate: 26, visemeRate: 24,
  mouthGain: 0.85,         // jaw travel at mouth(1)
  talkDuck: 0.55,          // how much held mouth poses yield to speech
  blinkEverySec: [2.2, 5.5], blinkCloseSec: 0.07, blinkHoldSec: 0.04, blinkOpenSec: 0.13, doubleBlinkChance: 0.18,
  dartEverySec: [0.5, 2.4], dartRad: 0.07, dartRate: 40, microDartRad: 0.012,
  gazeMaxYaw: 0.6, gazeMaxPitch: 0.4, gazeRate: 18,
  lidFollow: 0.5,
  // life
  breathHz: 0.27, breathAmt: 1, earTwitchEverySec: [3, 9],
  // secondary motion
  simStepSec: 1 / 90, simMaxSteps: 4, teleportM: 1.5, maxSpeed: 14,
  windMps: 1.5,
  // springs per kind: [stiffness 1/s^2, damping ratio, gravity 0..1, drag, max angle rad]
  springs: {
    ear: [260, 0.28, 0.0, 0.02, 0.5], longEar: [120, 0.3, 0.15, 0.05, 0.7], belly: [180, 0.22, 0.0, 0.0, 0.25], jowl: [220, 0.3, 0, 0, 0.3],
    hair: [90, 0.35, 0.35, 0.10, 0.8], braid: [45, 0.3, 0.7, 0.10, 1.2], tail: [60, 0.35, 0.3, 0.08, 1.0], mane: [70, 0.3, 0.5, 0.14, 0.9],
    skirt: [70, 0.45, 0.5, 0.10, 0.9], cape: [28, 0.4, 0.9, 0.22, 1.5], cloth: [60, 0.4, 0.6, 0.14, 1.0], plume: [80, 0.22, 0.1, 0.16, 0.8],
    hat: [160, 0.35, 0.05, 0.05, 0.35], stiff: [300, 0.5, 0.1, 0.03, 0.3], tassel: [40, 0.25, 0.9, 0.1, 1.3],
  },
  // wings
  wingHz: 7, wingAmpRad: 0.45, wingIdleHz: 2.2,
  hatRate: 7,              // 1/s approach when a hat comes off
  // effects
  fxRate: 10, flashDecay: 0,
  // level of detail: switch when the figure covers less than this fraction of the screen height
  // full detail is kept for close-ups; play distance mostly sees the middle level
  lod1: 0.6, lod2: 0.22, faceCullFrac: 0.08, simCullFrac: 0.16, furCullFrac: 0.35,
  faceFullFrac: 0.4, faceFarSec: 1 / 20, eyeCullFrac: 0.07,
  furShells: [0, 0, 4, 6, 8],
  // crowds
  crowdBlendSec: 0.45, crowdWalkMps: 1.1, crowdRunMps: 3.2, crowdShadowLevel: 2,
};
