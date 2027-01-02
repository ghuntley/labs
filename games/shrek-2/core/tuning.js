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
  // results
  clearBonus: 500, cleanBonus: 250, starMaxFails: 2, starCoins: 10, starScore: 1500,
  resultDelaySec: 0.8, failDelaySec: 0.6, countUpSec: 0.8, starGapSec: 0.28, hpLagDelaySec: 0.4, hpLagPerSec: 1.6, resultGuardMs: 450,
  // live play
  sendHz: 10, idleSendHz: 3, eventGapSec: 0.15, retryMs: 1500, retryMaxMs: 30000, peerSmoothRate: 12, peerSnapM: 8, peerLeadSec: 0.12,
  dustDealtMul: 1.4, dustTakenMul: 0.5, dustWarnSec: 3, cheerHealFrac: 0.2, rescueWaitSec: 8, rescueHealFrac: 0.6, rescuesPerScene: 2,
  deedKo: 2, deedPerfect: 2, deedSecret: 4, deedScene: 3, deedCoins: 5, sharedHitMul: 1,
  // rumble
  rumbleRadiusM: 11, rumbleLives: 3, rumbleDownSec: 6, rumbleWaveHealFrac: 0.35, rumbleWaveBonus: 200, rumbleKoScore: 100, rumbleBossScore: 1000, rumbleMercySec: 2.5,
};
// Movement and camera scale for bodies far from human size.
export const sizeScale = h => (h < 1.2 ? Math.max(0.35, h / 1.2) : h > 3 ? h / 2.2 : 1);
