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
  // hand props: scale = (holder height / reference height) ^ propFit
  propFit: 0.7, propMin: 0.3, propMax: 1.6,
  // wings
  wingHz: 7, wingAmpRad: 0.45, wingIdleHz: 2.2,
  hatRate: 7,              // 1/s approach when a hat comes off
  // effects
  fxRate: 10, flashDecay: 0, noseGrow: 5,   // extra lengths of Pinocchio's nose at full effect
  // level of detail: switch when the figure covers less than this fraction of the screen height
  lod1: 0.28, lod2: 0.10, faceCullFrac: 0.06, simCullFrac: 0.08, furCullFrac: 0.25,
  furShells: [0, 4, 6, 10, 14],
};

// Motion of the self-animating creatures (beasts/anim). Lengths are in body heights.
export const MOVE = {
  blendRate: 8,            // 1/s approach between poses
  flyRate: 4,              // 1/s approach into and out of flight
  speedRate: 10,           // 1/s smoothing of measured speed
  teleportBodies: 4,       // a jump further than this in one frame is a cut
  moveMinBodies: 0.15,     // body heights per second before locomotion starts
  airMinBodies: 0.8,       // vertical speed that counts as airborne
  gazeRate: 5, gazeMaxYawRad: 0.9, gazeMaxPitchRad: 0.45, gazeGiveUpRad: 2.2, noticeBodies: 5,
  glanceEverySec: [2.5, 6], glanceRad: 0.45,
  talkRate: 8, talkNodRad: 0.08,
  moveInSec: 0.12, moveOutSec: 0.2,
  landSquash: 0.18, squashHz: 5, squashDamp: 0.35,
  breathSec: 1.1,          // how long a dronkey holds its mouth open for a puff of fire
  dragon: { flapHz: 0.75, flapRad: 0.6, breathHz: 0.22, strideBodies: 0.35, tailHz: 0.25, tailRad: 0.08, nodRad: 0.4, restNodRad: 0.1, bobBodies: 0.03 },
  dronkey: { flapHz: 3.2, flapRad: 0.75, breathHz: 0.6, strideBodies: 0.7, tailHz: 1.6, tailRad: 0.25, nodRad: 0.35, restNodRad: 0, bobBodies: 0.06, hoverPitchRad: -0.45 },
  dove: { flapHz: 5, flapRad: 0.85, breathHz: 0.7, strideBodies: 0.5, tailHz: 0.8, tailRad: 0.08, nodRad: 0.5, restNodRad: 0, bobBodies: 0.06, hoverPitchRad: -0.25 },
  frog: { hopSec: 0.5, hopBodies: 0.5, jumpBodies: 0.8, breathHz: 0.5, croakEverySec: [3, 7], croakSec: 0.5, nodRad: 0.3 },
  mermaid: { breathHz: 0.3, tailHz: 0.5, tailRad: 0.12, nodRad: 0.3, swimHz: 1.2 },
};
