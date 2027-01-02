// Feel values for the core engine. Gameplay keeps its own in play/tuning.js.
export const TUNE = {
  stepSec: 1 / 60,
  maxCatchUpSteps: 5,
  gravityMps2: 20,
  walkMps: 1.7, jogMps: 3.8, runMps: 6, sprintMps: 8.5, sneakMps: 1.6,
  npcAccelSec: 0.25, npcTurnRadps: 9,
  stepUpM: 0.45, bodyRadiusM: 0.32,
  useRadiusM: 2.2, reachRadiusM: 1.6,
  followGapM: 2.2, followSnapM: 35,
  camDistM: 4.2, camHeightFrac: 0.82, camShoulderM: 0.35, camFovDeg: 55, camFollowRate: 12, camLookRadPerPx: 0.0028,
  camPitchMin: -1.15, camPitchMax: 0.7, camPitchRest: -0.2, camAutoAlignRate: 1.2, camAutoAlignDelaySec: 1.2,
  shakeDecayPerSec: 1.8, shakeMaxM: 0.14, shakeMaxRad: 0.03,
  charsPerSec: 14, lineMinSec: 1.3, linePadSec: 0.4, lineGapSec: 0.25,
  promptWindowSec: 1.8, promptPerfectSec: 0.22, promptMashCount: 8, promptHoldSec: 1,
  hintDelaySec: 50, skipHoldSec: 0.6, timeEaseRate: 10,
  coinValue: 10, coinMagnetM: 2.5, coinPickM: 0.9,
};
// Movement and camera scale for bodies far from human size.
export const sizeScale = h => (h < 1.2 ? Math.max(0.35, h / 1.2) : h > 3 ? h / 2.2 : 1);
