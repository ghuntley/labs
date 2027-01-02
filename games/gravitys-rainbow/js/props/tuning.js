// Feel of the props. Units are in the names; rates are per second.
export const PT = {
  // level of detail: switch when the prop's radius covers less than this share of the view height
  lod1Screen: 0.16, lod2Screen: 0.05, lodHyst: 0.15,
  lodBias: [3, 1.8, 1.3, 1, 0.8],          // per tier
  minLod: [2, 1, 0, 0, 0],
  texCap: [256, 512, 1024, 2048, 2048],
  teleportM: 6,

  // octopus
  octoBlendK: 5, octoWarnK: 9, octoGrabK: 22, octoRecoverK: 3,
  octoArmStiffHz: 3.2, octoArmTipStiff: 0.35, octoArmDamp: 0.55, octoArmGravity: 2.5,
  octoBreathHz: 0.45, octoBreathAmp: 0.06, octoStrideM: 1.5, octoBodyLagHz: 2.2, octoBodyDamp: 0.45,
  octoRearM: 0.3, octoChromaK: 2.5, octoReachK: 4, octoBlinkS: 0.25, octoIdleEveryS: 6,

  // crab
  crabKickHz: 7, crabSwingHz: 1.6, crabSwingDamp: 0.12,

  // balloon
  burnUpK: 10, burnDownK: 4, burnFlameM: 3.4, burnFlameK: 6, burnLight: 20, swayHz: 0.25, swayRad: 0.012,

  // plane
  propRadS: 55, aileronRad: 0.35, ctlK: 6, splatPopS: 0.25, hitWobbleS: 0.8, hitWobbleRad: 0.12,

  // cart
  cartIdleMps: 8, cartRattleM: 0.006, cartRattleHz: 13, cartLeanK: 0.02,

  // bulb
  bulbWarmK: 8, bulbTalkK: 28, bulbFlickerPerS: 0.7, bulbFlickerDepth: 0.35, bulbBobM: 0.012, bulbBobHz: 0.7,
  bulbSpringHz: 3.5, bulbSpringDamp: 0.3, bulbTalkStretch: 0.06, bulbLeanK: 0.03, bulbGlow: 14, bulbLight: 6,
  bulbGridScale: 1,

  // inspector
  inspNeedleHz: 5, inspJawK: 10, inspSpinRadS: 9, inspBlinkHz: 1.5,

  // node
  nodeOnK: 5, nodeMastS: 1.2, nodePulseHz: 1.2,

  // small things
  paperFlutterHz: 2.2, paperFlutterM: 0.03, pieWobbleHz: 9, splatGrowS: 0.18, projectorRadS: 6, ringHz: 18,
};
