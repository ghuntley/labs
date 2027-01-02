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
    hat: [160, 0.35, 0.05, 0.05, 0.35], stiff: [300, 0.5, 0.1, 0.03, 0.3], tassel: [40, 0.25, 0.9, 0.1, 1.3], chain: [50, 0.3, 0, 0.02, 0.8],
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
  hatRate: 14,             // 1/s approach when a hat comes off
  // level of detail, per quality tier (min .. ultra): coarsest allowed finest level, and fur shells
  minLod: [2, 1, 0, 0, 0],
  furShells: [0, 4, 6, 10, 12],
  texCap: [512, 1024, 1024, 2048, 2048],   // largest texture edge kept per tier, pixels
  // skin: reach of scattering, specular gain, depth of micro relief, micro tiles per metre
  skin: { scatter: 1, spec: 1, relief: 1, tiles: 22 },
  // strands: highlight gain, per-strand jitter of the highlight, diffuse wrap, darkening inside a clump
  hair: { gloss: 1, shift: 0.4, wrap: 0.6, shadow: 1 },
  brow: { gloss: 0.5, shift: 0.5, wrap: 0.6, shadow: 0.6 },
  // real strands grown over grooms in close-up: hairs per groom by tier, segments each, share that stray, spread in depth,
  // variation in tone, and the distance (in body heights at a 45 degree lens) where they start to thin and where they are gone
  fibres: { count: [0, 0, 0, 1600, 2600], segments: 16, fly: 0.04, depth: 1, tone: 0.14, near: 1.2, far: 2.0 },
  lodK: 0.7,               // hero meshes are denser than generated ones, so they step down sooner
  busyLod: 24,             // with more figures than this on stage, everyone but the player drops a level
  busyFur: 0.5,            // share of fur shells kept in a busy scene
  chestShare: 0,           // share of chest rotation taken by the lower chest bone
  indexK: 0.85,            // index finger curl relative to the solver's
  thumb2K: 0.7,
  earK: 0.5,
};
