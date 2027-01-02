// Tuning for Rorschach and the scramblers.
export const BEAST = {
  // springs along each arm: stiffness at the root and at the tip, damping ratio
  rootHz: 5.5, tipHz: 2.2, damping: 0.55, maxStepS: 1 / 30,
  idleHz: 0.32, idleBendRad: 0.16, idleSwayRad: 0.13,
  rageHz: 1.5, rageBendRad: 0.2, rageSwayRad: 0.16,
  twitchEveryS: 1.6, twitchRad: 0.32, twitchHoldS: 0.5,
  poseBlendPerS: 5, spinRadS: 0.12,
  // crawling
  crawlFromMps: 0.4, crawlFullMps: 1.6, strideM: 0.75, crawlLiftRad: 0.35, crawlReachRad: 0.3,
  wallGapM: 0.32, wallReachM: 3.2, wallMaxShiftM: 1.5, wallBlendPerS: 3.5,
  // lunging
  lungeWindS: 0.38, lungeStrikeS: 0.12, lungeHoldS: 0.18, lungeBackS: 0.6, lungeM: 0.55, lungeRangeM: 5, lungeEveryS: 2.2,
  staggerS: 0.7, dieS: 1.6,
  // skin
  rippleHz: 0.35, rippleRageHz: 1.6, breathHz: 0.4, plumpM: 0.035, breathM: 0.008,
  // levels of detail, as distance over scale
  lod1M: 7, lod2M: 16,
};

export const GUT = {
  tileM: 3.0, flashRolloff: 1.5, reliefNearM: 7, reliefFarM: 14, breathM: 0.05,
  chunkM: 16, farM: 48, lodM: 18, growFarM: 22,
  torchBounce: 0.08,
  dashGain: 1.3, dashLenM: 0.1, dashRadM: 0.02,
  mistAlpha: 0.025, mistDriftMps: 0.12,
  septumCloseS: 0.12,
};
