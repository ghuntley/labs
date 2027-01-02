// Feel and pacing values for the finale chapters. Units are in the names.
export const T = {
  // presentation
  quickWaitSec: 0.05, quickScale: 0.1, cutBlendSec: 0.5, pushFrac: 0.08,
  hitStopLightSec: 0.05, hitStopHeavySec: 0.14, shakeLight: 0.2, shakeHeavy: 0.5, slowScale: 0.3, slowSec: 0.6,
  pitchJitter: 0.08, morphSec: 1.2, jackSec: 1.3,

  // boss phases
  duelDps: 22, phaseMaxSec: 50,

  // pursuit
  chaseNearM: 5, chaseFarM: 16, chaseCatchM: 1.3, chaseSlowMps: 4.0, chaseFastMps: 7.0, chaseGraceSec: 2.5,
  chaseShotEverySec: 1.6, chaseShotRangeM: 30, chaseMissShots: 2, chaseShotDmg: 6, chaseHitDmg: 22, chaseHitCoolSec: 2.2,
  chaseRegenPerSec: 3, chaseRegenDelaySec: 4, chaseRubber: 0.08, chaseLeadM: 9, chaseFovKick: 8, chaseSpeedMul: 1.65,
  routeReachM: 3, crumbStepM: 0.8, stumbleSec: 0.5, stumbleSlow: 0.55,

  // activities
  inputBufferSec: 0.15, assistAfterSec: 20, giveUpSec: 45,
  struggleGain: 0.07, struggleDrainPerSec: 0.16,
  holdFillSec: 1.2, holdDrainSec: 0.8,
  parryWindowSec: 0.75, parryPerfectSec: 0.18, parryGapSec: 1.0,
  aimRadius: 0.16, aimLockSec: 0.5,
  beatPeriodSec: 1.0, beatWindowSec: 0.22,

  // flight
  flyCruiseMps: 38, flyBoostMps: 75, flyMinMps: 14, flyAccel: 1.6, flyTurnRad: 1.5, flyPitchRad: 1.1, flyMaxPitch: 1.2,
  flyBank: 0.7, flyCamDistM: 7, flyCamUpM: 2.2, flyFov: 62, flyFovBoost: 14, flyRingM: 16, flyCeilM: 600, flyFloorM: 6, flyAssist: 0.9,
};
