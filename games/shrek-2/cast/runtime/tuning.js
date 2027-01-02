// Feel and timing of faces, secondary motion and level of detail.
export const TUNE = {
  // face
  faceInRate: 14,          // 1/s exponential approach toward a new expression
  faceOutRate: 9,
  mouthOpenRate: 38, mouthCloseRate: 26, visemeRate: 24,
  mouthGain: 0.85,         // jaw travel at mouth(1)
  talkDuck: 0.55,          // how much held mouth poses yield to speech
  blendRate: 60,           // 1/s, light smoothing of pre-blended viseme weights
  blendJaw: 1.0,           // jaw travel for blended weights
  carry: 0.35, carryRate: 9,   // rounding carried over from the previous viseme, and its decay in 1/s
  stressInRate: 16, stressOutRate: 5, stressBrow: 0.4,
  faceAsym: 0.08,          // share by which one side of the face leads
  blinkEverySec: [2.2, 5.5], blinkCloseSec: 0.07, blinkHoldSec: 0.04, blinkOpenSec: 0.13, doubleBlinkChance: 0.18,
  dartEverySec: [0.5, 2.4], dartRad: 0.07, dartRate: 40, microDartRad: 0.012,
  gazeMaxYaw: 0.6, gazeMaxPitch: 0.4, gazeRate: 18,
  lidFollow: 0.5,
  // life
  breathHz: 0.27, breathAmt: 1, earTwitchEverySec: [3, 9],
  // secondary motion
  simStepSec: 1 / 90, simMaxSteps: 4, teleportM: 1.5, maxSpeed: 14,
  windMps: 1.5,
  swayMax: 0.012, swayGain: 0.5, swayK: 160, swayDamp: 9, swayAir: 0.12,   // loose hair ends: reach (m), share of head motion, spring 1/s^2, damping 1/s, idle stir
  // springs per kind: [stiffness 1/s^2, damping ratio, gravity 0..1, drag, max angle rad]
  springs: {
    ear: [260, 0.28, 0.0, 0.02, 0.5], longEar: [120, 0.3, 0.15, 0.05, 0.7], belly: [180, 0.22, 0.0, 0.0, 0.25], jowl: [220, 0.3, 0, 0, 0.3],
    hair: [90, 0.35, 0.35, 0.10, 0.8], braid: [45, 0.3, 0.7, 0.10, 1.2], tail: [60, 0.35, 0.3, 0.08, 1.0], mane: [70, 0.3, 0.5, 0.14, 0.9],
    skirt: [70, 0.45, 0.5, 0.10, 0.9], cape: [28, 0.4, 0.9, 0.22, 1.5], cloth: [60, 0.4, 0.6, 0.14, 1.0], plume: [80, 0.22, 0.1, 0.16, 0.8],
    hat: [160, 0.35, 0.05, 0.05, 0.35], stiff: [300, 0.5, 0.1, 0.03, 0.3], tassel: [40, 0.25, 0.9, 0.1, 1.3],
  },
  // long skirts. Striding: share of leg swing taken by the front, the back and the far side, how far the hem falls,
  // and the leg angles (rad) where the cloth eases off and stops. Sitting starts between seatFrom and seatTo (rad);
  // seatBack is the share taken by the back, seatLift (rad) raises the lap, seatSpread follows the knees sideways.
  // Hidden legs draw their knees in (tuck, tuckKnee, tuckTop, tuckSlim) and come out between kickFrom and kickTo (rad).
  gown: { stride: 0.95, strideBack: 0.7, farSide: 0.65, fall: 0.3, strideSoft: 1.0, strideMax: 1.3,
    seatFrom: 0.3, seatTo: 0.8, seatBack: 0.5, seatLift: 0.08, seatSpread: 1.1,
    tuck: 1, tuckKnee: 0.75, tuckTop: 0.8, tuckSlim: 0.5, kickFrom: 1.3, kickTo: 1.7 }, gownSwingRad: 0.18,
  // wings
  wingHz: 7, wingAmpRad: 0.45, wingIdleHz: 2.2,
  hatRate: 7,              // 1/s approach when a hat comes off
  // effects
  fxRate: 10, flashDecay: 0,
  // level of detail: switch when the figure covers less than this fraction of the screen height
  lod1: 0.28, lod2: 0.10, faceCullFrac: 0.06, simCullFrac: 0.08, furCullFrac: 0.25,
  furShells: [0, 4, 6, 10, 14],
};
