// Feel values for hand props and crowds. Units are in the names.
export const TUNE = {
  // props
  propRefHeightM: 1.75, propScaleExp: 0.8, propScaleMin: 0.15, propScaleMax: 1.35,
  propSettleRate: 12,        // 1/s for props easing between placements
  propReachMaxM: 1.3,        // hands further apart than this (at scale 1) no longer share a two-handed prop
  propReadTilt: 0.35,        // how far a page leans back from upright toward the eyes
  // crowds
  crowdBlendSec: 0.45, crowdStaggerSec: 0.35,
  crowdSeatM: 0.48, crowdStepM: 0.45, crowdScaleJitter: 0.06, crowdYawJitterRad: 0.18,
  crowdLod1M: 12, crowdLod2M: 26, crowdNearMax: 48, crowdNearCrowdMax: 240, crowdGapM: 0.8, crowdCullPadM: 2.5, crowdResortSec: 0.25,
  crowdCheerHz: 2.2, crowdClapHz: 3.2, crowdDanceHz: 1.1, crowdWalkHz: 0.95, crowdHopM: 0.12,
};
