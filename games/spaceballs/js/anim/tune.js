// Tuning for bodies in motion. Units are in the names.
export const A = {
  // blending
  fadeS: 0.25, fadeFastS: 0.08, fadeSlowS: 0.45, actInS: 0.12, actOutS: 0.22, gestureFadeS: 0.35,
  inertiaK: 5.5, inertiaCarry: 0.6, inertiaMaxRadS: 8, inertiaMaxMps: 2,   // spring rate per fade, share of momentum kept
  // performed motion (takes.js)
  gestOverK: 1, phraseK: 0.3,
  // seated takes: share of steady lean kept, most lean (sine), how far the pelvis is levelled, how far feet reach down, room beside the shoulders
  seatLeanK: 0.35, seatLean: 0.2, seatLevelK: 0.6, seatDropM: 0.07, seatReachM: 0.14,
  // locomotion
  speedPerS: 12, moveInPerS: 12, moveFromMps: 0.1, moveFullMps: 0.6, maxCadence: 2.2,
  leanPerMps2: 0.03, leanMaxRad: 0.14, bankPerRadS: 0.035, bankMaxRad: 0.15,
  strafeMaxRad: 1.1, turnStepRadS: 1.5,
  // grounding
  groundMaxM: 0.4, groundPerS: 14, groundFarM: 20,
  // looking
  lookPerS: 6, lookMaxRad: 1.35, lookSpine: 0.25, lookNeck: 0.3, pitchMaxRad: 0.5, noticeM: 6,
  chinUpRad: 0.16, chinDownRad: 0.24, chatYawRad: 0.4,   // how far the head strays in conversation
  // talking
  talkPerS: 5, hearPerS: 3, nodRad: 0.07, gestureK: 0.85, gestureEveryS: 3.2, hearK: 0.45,
  // idling
  breathHz: 0.27, breathRad: 0.012, ticEveryS: 9, ticS: 2.2,
  // face
  mouthK: 0.95, mouthOpenPerS: 38, mouthClosePerS: 26, tonePerS: 25, blinkS: 0.15, blinkEveryS: 3.6, feelK: 1.1, feelPerS: 8, dartPerS: 22,
  // performance (perform.js)
  lipK: 1.0, lipOpenPerS: 45, lipClosePerS: 32, lipShutPerS: 70, coartS: 0.16, jawMax: 0.9, richK: 1.15, onsetK: 0.25,
  beatLeadS: 0.16, beatTailS: 0.45, beatNodRad: 0.07, beatTurnRad: 0.06, beatBrowK: 0.6, pitchTiltRad: 0.025,
  listenReactK: 0.6, listenNodRad: 0.07,
  // secondary motion
  clothTrail: 0.035, springHz: 3.2, springDamp: 0.35, wagHz: 3.2, wagRad: 0.5, flinchPerS: 9,
  // crowds
  crowdFarM: 14, crowdSkip: 2,
};
// Switches for each layer.
export const ON = { ground: true, look: true, tics: true, gestures: true, springs: true, squash: true, notice: true, strafe: true, delivery: true, level: true, inertia: true, takes: true };
